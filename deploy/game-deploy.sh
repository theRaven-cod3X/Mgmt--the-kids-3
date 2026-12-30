#!/bin/bash
# game-deploy: makes the newest commit on GitHub the live game, safely.
#
# deploy/vps-setup.sh installs this file as /usr/local/sbin/game-deploy. A systemd timer runs it every 5 minutes
# as root, and you can run it by hand. One run does this:
#   1. Fetch the branch from GitHub into a private copy on this server (the "mirror").
#   2. Nothing new? Stop, and say nothing.
#   3. Require the commit SSH signature, a separate signed DAO adoption of this commit and the Charter's
#      wait (docs/CHANGES-BY-VOTE.md). Only then unpack it into a directory of its own (a "release").
#   4. Does deploy/web-screens.txt in that commit name new screens? Build them from apps/web as the powerless user
#      "nobody", and keep only the screens on the list. If that fails, stop: the live game is untouched.
#   5. Run its tests as "nobody" too. If they fail, stop.
#   6. Save a copy of the database.
#   7. Point "current" at the new release, restart the game, and ask it three times whether it is well.
#   8. Not well? Point "current" back at the release before, restart, and put the bad commit on hold.
#
# The rule behind it: nothing that a push brings in ever runs as root. Root only downloads and unpacks files.
# The build and the tests run as "nobody" and the game runs as "game". For the same reason a push never updates this script:
# to update it, run deploy/vps-setup.sh again by hand, after reading what changed.
#
#   game-deploy              make the newest commit live
#   game-deploy --status     show what is live
#   game-deploy --rollback   go back to the release before this one
#   game-deploy --force --expect=SHA  retry a held commit or accept reviewed history
set -euo pipefail
umask 022

# Tools such as runuser live in the sbin directories, which a plain shell does not always search.
# Added at the end, so the usual order (and the tests' stand-ins at the front) still wins.
PATH="$PATH:/usr/local/sbin:/usr/sbin:/sbin"

# ---------- Settings ----------
# Runtime paths can be replaced for test/deploy.test.js. Trust anchors are fixed in the installed tool.
GAME_ROOT="${GAME_ROOT:-/opt/game}"                 # the mirror, the releases and the "current" link
STATE_DIR="${STATE_DIR:-/var/lib/game-deploy}"      # what happened last time, and database copies
DATA_DIR="${DATA_DIR:-/var/lib/game}"               # where the game keeps its database
ENV_FILE="${ENV_FILE:-/etc/game/game.env}"          # the game's settings (read here only for PORT, STORAGE, SQLITE_PATH)
CONF_FILE="${CONF_FILE:-/etc/game/deploy.conf}"     # REPO_URL, BRANCH, KEEP_RELEASES, RUN_TESTS, OWNER_RELEASES
readonly TRUST_DIR=/etc/game
readonly SIGNERS_FILE="$TRUST_DIR/allowed_signers"
readonly APPROVERS_FILE="$TRUST_DIR/dao_approvers"
SERVICE="${SERVICE:-game}"                          # the systemd service to restart
TIMER="${TIMER:-game-deploy.timer}"                 # the timer that runs this script
SYSTEMCTL="${SYSTEMCTL:-systemctl}"
readonly GIT=/usr/bin/git
unset GIT_CONFIG_PARAMETERS GIT_CONFIG_COUNT GIT_DIR GIT_WORK_TREE GIT_OBJECT_DIRECTORY GIT_ALTERNATE_OBJECT_DIRECTORIES
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_NO_REPLACE_OBJECTS=1
CURL="${CURL:-curl}"
SQLITE3="${SQLITE3:-sqlite3}"
NODE_BIN="${NODE_BIN:-/usr/bin/node}"               # the same Node the service uses, so the tests test what will run
# The command put in front of the tests so they run as a user with no rights. An empty value runs them directly.
RUN_AS_TEST_USER="${RUN_AS_TEST_USER-runuser -u nobody --}"
TEST_TIMEOUT="${TEST_TIMEOUT:-600}"                 # seconds the tests may take: 10 minutes
NPM_BIN="${NPM_BIN:-/usr/bin/npm}"                  # downloads the packages of apps/web and starts its build
WEB_TIMEOUT="${WEB_TIMEOUT:-600}"                   # seconds the packages and the build may take together
FETCH_TIMEOUT="${FETCH_TIMEOUT:-300}"               # seconds one download from GitHub may take
HEALTH_SECONDS="${HEALTH_SECONDS:-30}"              # how long a restarted game gets to answer
HEALTH_ANSWERS="${HEALTH_ANSWERS:-3}"               # good answers in a row that count as "well"
HEALTH_PAUSE="${HEALTH_PAUSE:-1}"                   # seconds between two questions
LOCK_WAIT="${LOCK_WAIT:-900}"                       # seconds to wait for another run to finish
KEEP_SNAPSHOTS="${KEEP_SNAPSHOTS:-5}"               # database copies made before deploys

REPO_DIR="$GAME_ROOT/repo.git"
RELEASES_DIR="$GAME_ROOT/releases"
CURRENT="$GAME_ROOT/current"      # link to the live release
PREVIOUS="$GAME_ROOT/previous"    # link to the release that was live before it: where --rollback goes
LOCK_FILE="$STATE_DIR/lock"
HOLD_FILE="$STATE_DIR/failed"
TEST_LOG="$STATE_DIR/last-test.log"
WEB_LOG="$STATE_DIR/last-web-build.log"

say() { printf '%s\n' "$*"; }
fail() { printf '%s\n' "$*" >&2; exit 1; }
now() { date -u +%Y-%m-%dT%H:%M:%SZ; }
short() { printf '%s' "${1:0:8}"; }

usage() {
  cat <<'EOF'
game-deploy: makes the newest commit on GitHub the live game.

  game-deploy              Fetch the newest commit, test it, and make it live.
  game-deploy --status     Show which commit is live, the one before, and the last result.
  game-deploy --rollback   Go back to the release that was live before this one.
  game-deploy --force --expect=SHA  Retry this held commit or accept its rewritten history.
  game-deploy --expect=SHA Require the branch tip to match this full reviewed ID.
  game-deploy --check-trust  Check the two SSH key lists without fetching or changing anything.
  game-deploy --help       Show this text.

Logs:      journalctl -u game-deploy -n 50     (the deploys)
           journalctl -u game -n 50            (the game itself)
Settings:  /etc/game/deploy.conf
EOF
}

# Reads one setting from a file of KEY=VALUE lines, without running the file as a script.
# The last line for the key wins, and one pair of quotes around the value is dropped: the way systemd reads it.
read_setting() {
  local file="$1" key="$2" line value=""
  [ -r "$file" ] || return 0
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line#"${line%%[![:space:]]*}"}"
    case "$line" in "$key="*) value="${line#*=}" ;; esac
  done < "$file"
  value="${value%$'\r'}"
  value="${value#"${value%%[![:space:]]*}"}"
  value="${value%"${value##*[![:space:]]}"}"
  case "$value" in
    \"*\") value="${value#\"}"; value="${value%\"}" ;;
    \'*\') value="${value#\'}"; value="${value%\'}" ;;
  esac
  printf '%s' "$value"
}

# The commit a link points at, or nothing when the link or its release is missing.
sha_of_link() {
  local target
  target="$(readlink "$1" 2>/dev/null)" || return 0
  target="${target##*/}"
  if [ -n "$target" ] && [ -d "$RELEASES_DIR/$target" ]; then printf '%s' "$target"; fi
  return 0
}

# Points a link at a release in one step: the new link is made beside the old one, then moved over it.
# So there is never a moment when "current" is missing or half written.
point_link() {
  ln -sfn "releases/$2" "$1.new"
  mv -T "$1.new" "$1"
}

record_last() { printf '%s %s %s\n' "$1" "$(now)" "$2" > "$STATE_DIR/last"; }

# Both roles need distinct keys before even the first fetch. Only the administrator may change the
# directory or either file. Use the simple allowed-signers layout documented in deploy/HOSTINGER.md.
trust_ready() {
  local item
  for item in "$TRUST_DIR" "$SIGNERS_FILE" "$APPROVERS_FILE"; do
    [[ ! -L "$item" && -O "$item" && -r "$item" ]] || return 1
    [[ "$(stat -c %a "$item")" =~ ^[0-7]*[0145][0145]$ ]] || return 1
  done
  [[ -f "$SIGNERS_FILE" && -f "$APPROVERS_FILE" ]] || return 1
  local file role namespace type blob comment fingerprint approved=0
  local -A commits=()
  for file in "$SIGNERS_FILE" "$APPROVERS_FILE"; do
    while read -r role namespace type blob comment || [[ -n "$role" ]]; do
      [[ -n "$role" && "$role" != \#* ]] || continue
      [[ "$namespace" == 'namespaces="git"' && "$blob" =~ ^AAAA[A-Za-z0-9+/]+=*$ ]] || return 1
      fingerprint="$(/usr/bin/ssh-keygen -lf - <<< "$type $blob" 2>/dev/null | awk '{print $2}')" || return 1
      [[ "$fingerprint" == SHA256:* ]] || return 1
      if [[ "$file" == "$SIGNERS_FILE" ]]; then
        commits["$fingerprint"]=1
      else
        [[ -z "${commits[$fingerprint]:-}" ]] || return 1
        approved=1
      fi
    done < "$file"
  done
  [[ ${#commits[@]} -gt 0 && "$approved" == 1 ]]
}

# Git auto-detects the signature format on verification. Refuse other trust stores, including GitHub's
# web-flow OpenPGP signature. A successful verification must use the SSH list for this role.
verify_ssh() {
  "$GIT" --git-dir="$REPO_DIR" -c gpg.format=ssh -c gpg.ssh.program=/usr/bin/ssh-keygen \
    -c gpg.openpgp.program=/bin/false -c gpg.x509.program=/bin/false -c gpg.ssh.allowedSignersFile="$1" \
    "$2" "$3" >/dev/null 2>&1
}

# ---------- changes by vote ----------
# Days the Charter waits between counting a vote and carrying it out (executionDelayDays in public/governance.js).
# Only these two kinds can change the code: an ordinary decision, or a change to the Charter.
delay_days_for() { case "$1" in ordinary) printf '3' ;; charter) printf '14' ;; *) return 1 ;; esac; }
epoch_now() { /usr/bin/date -u +%s; }
# Before the DAO exists there is nobody to vote, so the owner's own signature is the approval. That holds only when
# both say so: the administrator wrote OWNER_RELEASES=1 in $CONF_FILE (read from that file only, never from the
# environment), and the commit itself still declares "export const DAO_LIVE = false;" in public/config.js. The first
# commit that sets DAO_LIVE to true needs a DAO approval and the Charter's wait again, with no change on the server.
# The commit must still be signed by a key in $SIGNERS_FILE: that check comes first and is not skipped.
owner_release() {
  local sha="$1" config
  [ "$OWNER_RELEASES" = 1 ] || return 1
  # The whole file first, then the search. In a pipe, grep -q stops at the line, git is cut off while it still writes,
  # and "pipefail" would call that a "no": a release that then waits for a vote nobody has to hold.
  config="$("$GIT" --git-dir="$REPO_DIR" cat-file blob "$sha:public/config.js" 2>/dev/null)" || return 1
  grep -qx 'export const DAO_LIVE = false;' <<< "$config"
}

# The approval of a commit: "<ready> <tag> <kind>", where ready is the moment (seconds) it may go live, or nothing
# when no valid approval names it. Of several, the one that is ready first counts.
# The wait counts from the later of two moments: when the vote was counted (the tag says), and when this server first
# saw the tag. So a tag cannot be dated back to skip the wait: it is public on GitHub for the whole wait.
approval_for() {
  local sha="$1" ref name body proposal kind counted delay counted_s object seen_file seen start ready best="" best_name="" best_kind=""
  local -a fields
  mkdir -p "$STATE_DIR/approvals" || return 1
  while read -r ref; do
    [ -n "$ref" ] || continue
    name="${ref#refs/tags/}"
    verify_ssh "$APPROVERS_FILE" verify-tag "$ref" || continue
    body="$("$GIT" --git-dir="$REPO_DIR" cat-file tag "$ref" 2>/dev/null)" || continue
    [[ "$body" == "object $sha"$'\ntype commit\ntag '"$name"$'\n'* ]] || continue
    # Match the signed message, with exactly one of each field and an affirmative result.
    body="${body#*$'\n\n'}"
    mapfile -t fields <<< "${body%%$'\n-----BEGIN SSH SIGNATURE-----'*}"
    [[ ${#fields[@]} == 6 && ${fields[0]} == violent-night/approval/v1 && -z ${fields[1]} ]] || continue
    proposal="${name#dao/}"
    [[ "$proposal" =~ ^[A-Za-z0-9._-]{1,64}$ && ${fields[2]} == "Proposal: $proposal" ]] || continue
    [[ ${fields[3]} == "Kind: "* && ${fields[4]} == "Counted: "* ]] || continue
    [[ ${fields[5]} == "Result: adopted" || ${fields[5]} == "Result: adopted, "* ]] || continue
    kind="${fields[3]#Kind: }"
    counted="${fields[4]#Counted: }"
    delay="$(delay_days_for "$kind")" || continue
    [[ "$counted" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$ ]] || continue
    counted_s="$(date -u -d "$counted" +%s 2>/dev/null)" || continue
    object="$("$GIT" --git-dir="$REPO_DIR" rev-parse "$ref" 2>/dev/null)" || continue
    seen_file="$STATE_DIR/approvals/$proposal.$object"
    [ -s "$seen_file" ] || epoch_now > "$seen_file" || continue
    seen="$(cat "$seen_file")" || continue
    [[ "$seen" =~ ^[1-9][0-9]{0,11}$ ]] || continue
    start="$counted_s"; [ "$seen" -gt "$start" ] && start="$seen"
    ready=$((start + delay * 86400))
    if [ -z "$best" ] || [ "$ready" -lt "$best" ]; then best="$ready"; best_name="$name"; best_kind="$kind"; fi
  done < <("$GIT" --git-dir="$REPO_DIR" for-each-ref --points-at "$sha" --format='%(refname)' refs/tags/dao/ 2>/dev/null)
  [ -n "$best" ] || return 1
  printf '%s %s %s\n' "$best" "$best_name" "$best_kind"
}
# Says why a commit waits, only when that changed (the timer comes every 5 minutes) or a person is at a terminal.
say_waiting() {
  if [ -t 1 ] || [ "$(cat "$STATE_DIR/waiting" 2>/dev/null)" != "$1" ]; then say "$1"; fi
  printf '%s\n' "$1" > "$STATE_DIR/waiting"
}

# A commit "on hold" is not tried again by the timer. Without this, a broken commit would be tested, or even
# made live and taken back, every 5 minutes for ever. The file is called "failed". It has one line for each
# commit on hold: the commit, since when, and why. A deploy that works empties it.
put_on_hold() {
  take_off_hold "$1"
  printf '%s %s %s\n' "$1" "$(now)" "$2" >> "$HOLD_FILE"
}
take_off_hold() {
  [ -f "$HOLD_FILE" ] || return 0
  grep -v "^$1 " "$HOLD_FILE" > "$HOLD_FILE.new" || true
  if [ -s "$HOLD_FILE.new" ]; then mv -- "$HOLD_FILE.new" "$HOLD_FILE"; else rm -f -- "$HOLD_FILE" "$HOLD_FILE.new"; fi
}
# Prints why a commit is on hold. "No" (1) when it is not on hold.
hold_reason() {
  local sha when why
  [ -r "$HOLD_FILE" ] || return 1
  while read -r sha when why; do
    if [ "$sha" = "$1" ]; then
      printf '%s' "$why"
      return 0
    fi
  done < "$HOLD_FILE"
  return 1
}

restart_game() {
  # Clears systemd's "too many restarts" counter first, so a restart is never refused.
  "$SYSTEMCTL" reset-failed "$SERVICE" >/dev/null 2>&1 || true
  "$SYSTEMCTL" restart "$SERVICE"
}

# Asks the game for a small public page until it has answered well a few times in a row.
# One good answer is not enough: a server that starts and falls over a moment later must not count as well.
# "--noproxy": the game is on this machine, so the question never goes through a proxy, even if one is set.
healthy() {
  local deadline=$((SECONDS + ${1:-$HEALTH_SECONDS})) good=0
  while [ "$SECONDS" -lt "$deadline" ]; do
    if "$CURL" -fsS -o /dev/null --max-time 5 --noproxy '*' "$HEALTH_URL" 2>/dev/null; then
      good=$((good + 1))
      if [ "$good" -ge "$HEALTH_ANSWERS" ]; then return 0; fi
    else
      good=0
    fi
    sleep "$HEALTH_PAUSE"
  done
  return 1
}

# Saves a copy of the databases before the code changes. If a new release damages the data, this copy is the
# way back. sqlite3's ".backup" is safe while the game is running, and "-readonly" means this can never
# change the live file. Two databases: life.db (games and accounts, only with STORAGE=sqlite) and office.db
# (the back office, always a file here: the name-and-password sign-ins live in it).
# Returns 1 only when a copy was due and could not be made.
snapshot_db() {
  local storage db office
  if ! command -v "$SQLITE3" >/dev/null 2>&1; then
    say "sqlite3 is not installed, so no copy of the database was made first. Install it: apt-get install sqlite3"
    return 0
  fi
  office="$(read_setting "$ENV_FILE" OFFICE_DB_PATH)"
  office="${office:-$DATA_DIR/office.db}"
  if [ -f "$office" ] || [ -L "$office" ]; then snapshot_one "$office" "$STATE_DIR/office-pre-deploy" "$1" || return 1; fi
  storage="$(read_setting "$ENV_FILE" STORAGE)"
  if [ -n "$storage" ] && [ "${storage,,}" != sqlite ]; then return 0; fi
  db="$(read_setting "$ENV_FILE" SQLITE_PATH)"
  db="${db:-$DATA_DIR/life.db}"
  if [ -f "$db" ] || [ -L "$db" ]; then snapshot_one "$db" "$STATE_DIR/pre-deploy" "$1" || return 1; fi
  return 0
}

# One database copied to <prefix>-<time>-<commit>.db, keeping the newest few with that prefix.
snapshot_one() {
  local db="$1" prefix="$2" out extra i
  local -a copies=()
  # The time comes first in the name, so the copies sort from oldest to newest.
  out="$prefix-$(date -u +%Y%m%dT%H%M%SZ)-$(short "$3").db"
  [ -L "$db" ] && { say "The database path $db is a link, not a file. Refusing to copy it."; return 1; }
  if ! (umask 077 && "$SQLITE3" -readonly "$db" ".timeout 10000" ".backup '$out.part'") || [ ! -s "$out.part" ]; then
    rm -f -- "$out.part"
    return 1
  fi
  mv -- "$out.part" "$out" || return 1
  say "Saved a copy of the database: $out"
  # Keep the newest few. The daily backup job also deletes the ones older than two weeks.
  copies=("$prefix"-????????T??????Z-*.db)
  extra=$((${#copies[@]} - KEEP_SNAPSHOTS))
  for ((i = 0; i < extra; i++)); do rm -f -- "${copies[i]}"; done
  return 0
}

# Tests can leave helpers behind: a test server that was never closed, or whatever was still running when the
# time limit hit. They would live on as "nobody" for ever. Every process the tests start inherits a marker in
# its environment, so the leftovers can be found by that marker and stopped.
stop_leftovers() {
  local marker="$1" file
  local -a found=() pids=()
  mapfile -t found < <(grep -lsaF -- "GAME_DEPLOY_TEST_RUN=$marker" /proc/[0-9]*/environ 2>/dev/null || true)
  for file in "${found[@]}"; do
    file="${file#/proc/}"
    pids+=("${file%/environ}")
  done
  [ "${#pids[@]}" -gt 0 ] || return 0
  kill -TERM "${pids[@]}" 2>/dev/null || true
  sleep 1
  kill -KILL "${pids[@]}" 2>/dev/null || true
  say "Stopped ${#pids[@]} helper process(es) that the tests left running."
}

# Can the test user run Node in this directory at all? If not, the server is set up wrongly (Node is missing,
# or the release cannot be read). That is not the commit's fault, so the commit must not be put on hold for it.
can_run_tests() {
  local -a as_user=()
  read -r -a as_user <<< "$RUN_AS_TEST_USER"
  (
    cd "$1" || exit 1
    exec "${as_user[@]}" setsid --wait env -i PATH=/usr/bin:/bin HOME=/nonexistent "$NODE_BIN" -e "require('node:fs').readdirSync('.')"
  ) < /dev/null > "$TEST_LOG" 2>&1
}

# Runs the release's tests the way "npm test" does (node --test), but as a user who can change nothing here,
# and with an empty environment: no secrets, none of root's settings.
# "--foreground" lets Ctrl-C stop the run when a person starts this by hand. "setsid" gives the tests a session of
# their own, so they can never read from, or type into, the terminal of the person (root) who started the deploy.
run_tests() {
  local dir="$1" rc=0
  local -a as_user=() library=()
  # Only hosts serving the garden need the independently staged, hash-checked public cache.
  if [ -n "$(read_setting "$CONF_FILE" KIDS)" ]; then
    library=(PIP_DOWNLOADS=/var/lib/game-library/published/books)
  fi
  TEST_MARKER="$(short "$NEW")-$$-$RANDOM"
  read -r -a as_user <<< "$RUN_AS_TEST_USER"
  (
    cd "$dir" || exit 1
    exec timeout --foreground --kill-after=15 "$TEST_TIMEOUT" "${as_user[@]}" setsid --wait \
      env -i PATH=/usr/bin:/bin HOME=/nonexistent "${library[@]}" "GAME_DEPLOY_TEST_RUN=$TEST_MARKER" "$NODE_BIN" --test
  ) < /dev/null > "$TEST_LOG" 2>&1 || rc=$?
  stop_leftovers "$TEST_MARKER"
  TEST_MARKER=""
  return "$rc"
}

# ---------- the new screens (apps/web) ----------
# The screens on the commit's own list, one address on each line. "No" (1) when a line is not an address.
web_screens() {
  local file="$1/deploy/web-screens.txt" line
  # A commit from before the list, or a link in its place: no new screens.
  [ -f "$file" ] && [ ! -L "$file" ] || return 0
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line%%#*}"
    line="${line//[[:space:]]/}"
    [ -n "$line" ] || continue
    [[ "$line" =~ ^/([a-z0-9][a-z0-9-]*/)*$ ]] || return 1
    printf '%s\n' "$line"
  done < "$file"
}

# Runs one command in the build's work directory as the test user: a time limit, no terminal, and an empty
# environment, so no secrets. HOME is inside the work directory, which is deleted afterwards.
# The live game shares this machine: the build waits for it, and goes first if the memory runs out.
in_web_build() {
  local work="$1" rc=0 left=$((WEB_DEADLINE - SECONDS))
  shift
  local -a as_user=()
  read -r -a as_user <<< "$RUN_AS_TEST_USER"
  TEST_MARKER="$(short "$NEW")-web-$$-$RANDOM"
  (
    cd "$work/files/apps/web" || exit 1
    [ "$left" -gt 0 ] || exit 124
    echo 900 2> /dev/null > /proc/self/oom_score_adj || true
    exec nice -n 10 timeout --foreground --kill-after=15 "$left" "${as_user[@]}" setsid --wait \
      env -i "PATH=$(dirname "$NODE_BIN"):/usr/bin:/bin" "HOME=$work/files/.home" CI=1 npm_config_update_notifier=false \
      "GAME_DEPLOY_TEST_RUN=$TEST_MARKER" "$@"
  ) < /dev/null || rc=$?
  stop_leftovers "$TEST_MARKER" >&2
  TEST_MARKER=""
  return "$rc"
}

# Builds apps/web and puts the listed screens in "$1/.web", from where Caddy serves them beside the plain pages.
# The build works on a copy that belongs to "nobody": the release itself stays root's. Root then takes over
# plain files only, never a link, and only the listed screens and the scripts they share.
# Returns 0 when done, 1 when the commit is at fault (WEB_WHY says why), and 2 when a later run may succeed.
WEB_WHY=""
WEB_DEADLINE=0
# Did the last step fail because of this server (no space, no memory, stopped from outside) and not because of the commit?
web_server_fault() {
  [ "$SECONDS" -lt "$WEB_DEADLINE" ] || return 1
  if [ "$1" -gt 128 ]; then WEB_WHY="the build was stopped from outside, perhaps because the memory ran out"; return 0; fi
  if grep -qE 'ENOSPC|ENOMEM|EMFILE|[Nn]o space left on device|Cannot allocate memory' "$WEB_LOG"; then
    WEB_WHY="this server ran out of disk space or memory"
    return 0
  fi
  return 1
}
build_web() {
  local dir="$1" work out lang screen from rc=0 script
  shift
  local -a langs=()
  WEB_WHY="the work directory could not be made"
  work="$RELEASES_DIR/.build-web-$NEW"
  out="$work/out"
  WEB_WORK="$work"
  WEB_DEADLINE=$((SECONDS + WEB_TIMEOUT))
  mkdir -p "$work/files" "$out" || return 2
  : > "$WEB_LOG"
  # What the build reads: its own folder, the rules it shares with the server, and the package.json above them.
  for script in apps/web/package-lock.json packages public package.json; do
    "$GIT" --git-dir="$REPO_DIR" cat-file -e "$NEW:$script" 2>> "$WEB_LOG" \
      || { WEB_WHY="it lists new screens but has no $script"; return 1; }
  done
  WEB_WHY="the work directory could not be filled"
  "$GIT" --git-dir="$REPO_DIR" archive --format=tar "$NEW" apps/web packages public package.json 2>> "$WEB_LOG" \
    | tar -x -f - --no-same-owner --no-same-permissions -C "$work/files" 2>> "$WEB_LOG" || return 2
  mkdir -p "$work/files/.home" || return 2
  if [ "$(id -u)" = 0 ]; then chown -R -h nobody "$work/files" || return 2; fi

  if ! in_web_build "$work" "$NPM_BIN" --version >> "$WEB_LOG" 2>&1; then
    WEB_WHY="npm ($NPM_BIN) does not run on this server: run deploy/vps-setup.sh again"
    return 2
  fi
  # Exactly the packages in package-lock.json, checked against their checksums. None of them may run an install script.
  if ! in_web_build "$work" "$NPM_BIN" ci --ignore-scripts --no-audit --no-fund >> "$WEB_LOG" 2>&1; then
    # A lock file that does not fit is the commit's fault. A registry that does not answer is not.
    if grep -qE 'npm (ERR!|error) code (EUSAGE|EINTEGRITY|EJSONPARSE)' "$WEB_LOG"; then
      WEB_WHY="its package-lock.json does not fit"
      return 1
    fi
    WEB_WHY="the packages could not be downloaded"
    return 2
  fi
  for script in build build:check; do
    in_web_build "$work" "$NPM_BIN" run "$script" >> "$WEB_LOG" 2>&1 || rc=$?
    if [ "$rc" -ne 0 ]; then
      if web_server_fault "$rc"; then return 2; fi
      WEB_WHY="npm run $script failed"
      if [ "$SECONDS" -ge "$WEB_DEADLINE" ]; then WEB_WHY="it did not finish in $WEB_TIMEOUT seconds"; fi
      return 1
    fi
  done

  # Finish the bounded copy before extracting. A reader can reach tar's end marker
  # while the writer still has padding to send. Keep the archive outside files/,
  # beyond the build user's reach, and read one extra byte to detect overflow.
  local archive="$work/screens.tar" limit=$((256 * 1024 * 1024))
  if ! in_web_build "$work" tar -c -f - -C build . 2>> "$WEB_LOG" \
    | (umask 077 && head -c "$((limit + 1))" > "$archive") 2>> "$WEB_LOG"; then
    printf 'Archive writer and copy exit codes: %s\n' "${PIPESTATUS[*]}" >> "$WEB_LOG"
    if web_server_fault 0; then return 2; fi
    WEB_WHY="its build could not be copied"
    return 1
  fi
  if ! [ "$(stat -c %s "$archive")" -le "$limit" ]; then
    WEB_WHY="its build archive exceeds 256 MiB or has no readable size"
    return 1
  fi
  if ! tar -x -f - --no-same-owner --no-same-permissions -C "$out" < "$archive" 2>> "$WEB_LOG"; then
    if web_server_fault 0; then return 2; fi
    WEB_WHY="its build could not be read"
    return 1
  fi
  if [ -n "$(find "$out" ! -type f ! -type d -print -quit)" ]; then
    WEB_WHY="its build holds something other than plain files"
    return 1
  fi
  WEB_WHY="the files could not be put in place"
  chmod -R u=rwX,go=rX "$out" || return 2
  # The languages are the commit's own word lists. Other folders in the build (pictures, say) are not languages.
  mapfile -t langs < <(find "$dir/apps/web/src/locales" -maxdepth 1 -type f -name '*.po' -printf '%f\n' 2>> "$WEB_LOG" | sed 's/\.po$//' | grep -xE '[a-z]{2,8}' | sort)
  if [ "${#langs[@]}" -eq 0 ] || [ ! -d "$out/_app" ]; then
    WEB_WHY="it has no languages (src/locales/*.po) or its build has no scripts"
    return 1
  fi
  mkdir "$dir/.web" || return 2
  mv -- "$out/_app" "$dir/.web/_app" || return 2
  for screen in "$@"; do
    for lang in "${langs[@]}"; do
      from="$out/$lang$screen"
      if [ ! -f "${from}index.html" ]; then
        WEB_WHY="the listed screen $screen was not built in '$lang'"
        return 1
      fi
      mkdir -p "$dir/.web/$lang$screen" || return 2
      # The files of this screen only. A folder inside it is another screen, with its own line on the list.
      find "$from" -mindepth 1 -maxdepth 1 -type f -exec cp -p -t "$dir/.web/$lang$screen" -- {} + || return 2
    done
  done
  rm -rf -- "$work"
  WEB_WORK=""
  WEB_WHY=""
}

# Deletes old releases. The live one and the one before it always stay, whatever their age.
prune_releases() {
  local live prev name n=0
  live="$(sha_of_link "$CURRENT")"
  prev="$(sha_of_link "$PREVIOUS")"
  while IFS= read -r name; do
    [[ "$name" =~ ^[0-9a-f]{40,64}$ ]] || continue
    n=$((n + 1))
    if [ "$n" -le "$KEEP_RELEASES" ] || [ "$name" = "$live" ] || [ "$name" = "$prev" ]; then continue; fi
    rm -rf -- "${RELEASES_DIR:?}/$name"
  done < <(find "$RELEASES_DIR" -mindepth 1 -maxdepth 1 -type d -printf '%T@ %f\n' 2>/dev/null | sort -rn | cut -d' ' -f2)
}

# ---------- --status ----------
show_status() {
  local live prev sha when result answer
  live="$(sha_of_link "$CURRENT")"
  prev="$(sha_of_link "$PREVIOUS")"
  if [ -z "$live" ]; then
    say "Live:        nothing yet. Run: game-deploy"
  else
    when="$(date -u -d "@$(stat -c %Y "$CURRENT")" '+%Y-%m-%d %H:%M UTC' 2>/dev/null || true)"
    say "Live:        $live"
    say "             live since ${when:-an unknown time}"
    # The first line of the commit message, to recognise the version. Never the author: no names in the logs.
    answer="$("$GIT" --git-dir="$REPO_DIR" log -1 --format='%cs  %s' "$live" 2>/dev/null || true)"
    if [ -n "$answer" ]; then say "             commit of ${answer:0:90}"; fi
    if [ -d "$RELEASES_DIR/$live/.web" ]; then
      say "New screens: $(web_screens "$RELEASES_DIR/$live" | tr '\n' ' ')"
    else
      say "New screens: none (deploy/web-screens.txt)"
    fi
  fi
  say "Before it:   ${prev:-none (nothing to roll back to)}"
  if [ -r "$STATE_DIR/last" ] && read -r sha when result < "$STATE_DIR/last"; then
    say "Last deploy: $(short "$sha") at $when: $result"
  else
    say "Last deploy: none yet"
  fi
  if [ -r "$HOLD_FILE" ]; then
    while read -r sha when result; do
      say "On hold:     $(short "$sha") since $when ($result)"
    done < "$HOLD_FILE"
    say "             A commit on hold is not tried again. Push a new commit, or retry after review with game-deploy --force --expect=FULL_REVIEWED_SHA"
  fi
  if [ -r "$STATE_DIR/checked" ] && read -r when result < "$STATE_DIR/checked"; then
    say "Last look at GitHub: $when ($result)"
  fi
  say "Signatures:  required. Commit keys in $SIGNERS_FILE."
  if [ "$OWNER_RELEASES" = 1 ]; then
    say "DAO votes:   not required while a commit says DAO_LIVE = false (OWNER_RELEASES=1 in $CONF_FILE). Otherwise required."
  else
    say "DAO votes:   required. Approval keys in $APPROVERS_FILE, then the Charter's wait."
  fi
  if ! trust_ready; then say "BLOCKED:     check the ownership, permissions and distinct keys of both trust files."; fi
  if [ -r "$STATE_DIR/waiting" ]; then say "             $(cat "$STATE_DIR/waiting")"; fi
  if "$SYSTEMCTL" is-enabled "$TIMER" >/dev/null 2>&1 && "$SYSTEMCTL" is-active "$TIMER" >/dev/null 2>&1; then
    say "Auto-deploy: on. Checks for an eligible release every 5 minutes."
  else
    say "Auto-deploy: off. After a push, run: game-deploy    (to turn it on: systemctl enable --now $TIMER)"
  fi
  if "$SYSTEMCTL" is-active "$SERVICE" >/dev/null 2>&1; then
    say "The game:    running"
  else
    say "The game:    NOT running. Read: journalctl -u $SERVICE -n 50"
  fi
  if "$CURL" -fsS -o /dev/null --max-time 5 --noproxy '*' "$HEALTH_URL" 2>/dev/null; then
    say "It answers:  yes ($HEALTH_URL)"
  else
    say "It answers:  NO ($HEALTH_URL)"
  fi
  if [ -e /var/run/reboot-required ]; then
    say "Note: the server wants a restart to finish installing its updates. At a quiet moment, run: reboot"
  fi
}

# ---------- --rollback ----------
rollback() {
  local live prev
  live="$(sha_of_link "$CURRENT")"
  prev="$(sha_of_link "$PREVIOUS")"
  if [ -z "$prev" ] || [ "$prev" = "$live" ]; then fail "There is no earlier release to go back to."; fi
  # No network needed for an emergency rollback. Check the last fetched evidence before moving the link,
  # including for releases installed before these checks became mandatory.
  local approval ready
  [[ "$prev" =~ ^[0-9a-f]{40}$ ]] && verify_ssh "$SIGNERS_FILE" verify-commit "$prev" \
    || fail "Rollback blocked: previous release lacks an allowed signature."
  if ! owner_release "$prev"; then
    approval="$(approval_for "$prev")" || fail "Rollback blocked: previous release lacks a verified DAO approval."
    ready="${approval%% *}"
    [ "$(epoch_now)" -ge "$ready" ] || fail "Rollback blocked: the Charter's wait has not passed."
  fi
  say "Going back from $(short "${live:-nothing}") to $(short "$prev")."
  if ! snapshot_db "$prev"; then
    fail "Could not save a copy of the database first, so nothing was changed. Try again in a minute."
  fi
  # The commit just left goes on hold, or the timer would make it live again within 5 minutes.
  # Going forward again (a second --rollback) takes that commit off hold instead.
  if hold_reason "$prev" > /dev/null; then
    take_off_hold "$prev"
  elif [ -n "$live" ]; then
    put_on_hold "$live" "rolled back by hand"
  fi
  point_link "$CURRENT" "$prev"
  if [ -n "$live" ]; then point_link "$PREVIOUS" "$live"; fi
  if restart_game && healthy; then
    record_last "$prev" "ok, switched by hand from $(short "${live:-nothing}") with --rollback"
    say "Live now: $(short "$prev"). The game answers."
    say "It stays on this release until you push a new commit, or retry after review with game-deploy --force --expect=FULL_REVIEWED_SHA"
  else
    record_last "$prev" "rolled back by hand, but the game does not answer"
    fail "Went back to $(short "$prev"), but the game does not answer. Read: journalctl -u $SERVICE -n 50"
  fi
}

# ---------- the deploy itself ----------
NEW=""
BUILD=""        # the release being built, until it is moved into place
WEB_WORK=""     # the work directory of the new screens, until they are built
TEST_MARKER=""  # set while the tests run
# Runs whenever the script ends, also when it is interrupted: nothing half-built and no test helper stays behind.
clean_up() {
  if [ -n "$TEST_MARKER" ]; then stop_leftovers "$TEST_MARKER"; fi
  if [ -n "$WEB_WORK" ]; then rm -rf -- "$WEB_WORK"; fi
  if [ -n "$BUILD" ]; then rm -rf -- "$BUILD"; fi
}

deploy() {
  local live before rc why screens
  local -a screen_list=()

  # The mirror: a bare copy of the repository that only this script touches.
  if ! "$GIT" --git-dir="$REPO_DIR" rev-parse --is-bare-repository >/dev/null 2>&1; then
    rm -rf -- "$REPO_DIR"
    "$GIT" init --quiet --bare --initial-branch="$BRANCH" "$REPO_DIR"
  fi
  "$GIT" --git-dir="$REPO_DIR" config remote.origin.url "$REPO_URL"
  # Git never asks for a password here (it would wait for ever), and a stalled download is cut off.
  # The "+" lets the mirror follow a rewritten history; whether to deploy one is decided further down.
  # Prune withdrawn approval tags too.
  local refspecs=("+refs/heads/$BRANCH:refs/heads/$BRANCH" "+refs/tags/dao/*:refs/tags/dao/*")
  if ! GIT_TERMINAL_PROMPT=0 timeout "$FETCH_TIMEOUT" "$GIT" --git-dir="$REPO_DIR" \
    -c credential.helper= -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=60 \
    fetch --quiet --prune --no-tags origin "${refspecs[@]}"; then
    printf '%s %s\n' "$(now)" "could not reach the repository" > "$STATE_DIR/checked"
    fail "Could not fetch '$BRANCH' from $REPO_URL. The live game is untouched. The next run tries again."
  fi
  printf '%s %s\n' "$(now)" "ok" > "$STATE_DIR/checked"
  NEW="$("$GIT" --git-dir="$REPO_DIR" rev-parse --verify --quiet "refs/heads/$BRANCH^{commit}")" \
    || fail "The branch '$BRANCH' was fetched but has no commit. Check BRANCH in $CONF_FILE."
  if [ -n "$EXPECTED" ] && [ "$NEW" != "$EXPECTED" ]; then
    fail "Deployment blocked. The fetched branch tip differs from the reviewed commit. The live game is untouched."
  fi
  live="$(sha_of_link "$CURRENT")"

  if [ "$NEW" = "$live" ]; then
    # The timer comes by every 5 minutes: say nothing then. A person at a terminal gets an answer.
    if [ -t 1 ]; then say "Nothing new: $(short "$NEW") is already live."; fi
    return 0
  fi

  if [ "$FORCE" != 1 ] && why="$(hold_reason "$NEW")"; then
    say "Commit $(short "$NEW") is on hold ($why). Push a new commit, or retry after review with game-deploy --force --expect=FULL_REVIEWED_SHA"
    return 0
  fi

  # The new commit must contain the live one. If it does not, the history on GitHub was rewritten, or reset
  # to something older. That can be a mistake or an attack, so a person has to say yes to it.
  if [ -n "$live" ] && [ "$FORCE" != 1 ] && ! "$GIT" --git-dir="$REPO_DIR" merge-base --is-ancestor "$live" "$NEW" 2>/dev/null; then
    put_on_hold "$NEW" "refused: it does not continue from the live commit"
    record_last "$NEW" "refused: the history was rewritten"
    fail "Commit $(short "$NEW") does not continue from the live commit $(short "$live"): the history on GitHub was rewritten. Release held. See deploy/HOSTINGER.md before accepting a new history."
  fi

  # Signed by an allowed key, or not made live. --force does not change this: it is about holds and history only.
  if ! verify_ssh "$SIGNERS_FILE" verify-commit "$NEW"; then
    put_on_hold "$NEW" "refused: not signed by a key in $SIGNERS_FILE"
    record_last "$NEW" "refused: not signed by an allowed key"
    fail "Commit $(short "$NEW") is not signed by a key in $SIGNERS_FILE, so it was NOT made live. The game is untouched. Sign it (git commit -S, or a signed merge commit) and push again."
  fi

  # An owner release before the DAO is live (owner_release above), or else:
  # Approved by the DAO, and the wait after the vote is over, or not made live. Not put on hold: the approval, or
  # the end of the wait, may come later, and then the next run goes on by itself. --force does not change this.
  local approval ready tag kind current_epoch
  if owner_release "$NEW"; then
    rm -f -- "$STATE_DIR/waiting"
    say "Commit $(short "$NEW") is signed by an allowed key."
    say "Commit $(short "$NEW") is an owner release: the DAO is not live yet (DAO_LIVE is false), and OWNER_RELEASES=1 is set."
  else
    if ! approval="$(approval_for "$NEW")"; then
      record_last "$NEW" "waiting: no DAO approval names it"
      say_waiting "Commit $(short "$NEW") waits for a DAO approval (a tag dao/<proposal> signed by a key in $APPROVERS_FILE). The game is untouched."
      return 0
    fi
    read -r ready tag kind <<< "$approval"
    current_epoch="$(epoch_now)" || fail "Could not check the Charter's wait."
    [[ "$current_epoch" =~ ^[1-9][0-9]{0,11}$ ]] || fail "Could not check the Charter's wait."
    if [ "$current_epoch" -lt "$ready" ]; then
      record_last "$NEW" "waiting: approved by $tag, live after the Charter's wait"
      say_waiting "Commit $(short "$NEW") is approved by $tag ($kind). It goes live after the Charter's wait, at $(date -u -d "@$ready" '+%Y-%m-%d %H:%M UTC'). The game is untouched."
      return 0
    fi
    rm -f -- "$STATE_DIR/waiting"
    say "Commit $(short "$NEW") is signed by an allowed key."
    say "Commit $(short "$NEW") is approved by $tag ($kind), and the wait after the vote is over."
  fi

  say "New commit $(short "$NEW") on '$BRANCH'. Unpacking it."
  mkdir -p "$RELEASES_DIR"
  rm -rf -- "$RELEASES_DIR"/.build-* # leftovers of a run that was cut off
  BUILD="$RELEASES_DIR/.build-$NEW"
  mkdir "$BUILD"
  # "git archive" hands over the files of exactly this commit, and tar writes them out owned by root.
  # No script from the repository runs here. Everyone may read a release; only root may change it.
  "$GIT" --git-dir="$REPO_DIR" archive --format=tar "$NEW" | tar -x -f - --no-same-owner --no-same-permissions -C "$BUILD"
  # A commit could carry its own ".release" or ".web", even as a link that points at another file. Remove whatever
  # came with the commit first, so that root only ever writes fresh, plain files here.
  rm -rf -- "$BUILD/.release" "$BUILD/.web"
  printf '%s\n' "$NEW" > "$BUILD/.release"

  if ! screens="$(web_screens "$BUILD")"; then
    put_on_hold "$NEW" "deploy/web-screens.txt has a line that is not an address"
    record_last "$NEW" "the list of new screens is wrong"
    fail "deploy/web-screens.txt in $(short "$NEW") has a line that is not an address such as /games/. It was NOT made live. The game is untouched."
  fi
  if [ -n "$screens" ]; then
    mapfile -t screen_list <<< "$screens"
    say "Building its new screens as an unprivileged user: ${screen_list[*]}"
    rc=0
    build_web "$BUILD" "${screen_list[@]}" || rc=$?
    if [ "$rc" -ne 0 ]; then
      say "---------- the last lines of the build output ----------"
      tail -n 30 "$WEB_LOG" || true
      say "---------- the whole output: $WEB_LOG ----------"
      if [ "$rc" -eq 1 ]; then
        put_on_hold "$NEW" "its new screens were not built: $WEB_WHY"
        record_last "$NEW" "the new screens were not built"
        fail "The new screens of $(short "$NEW") were not built: $WEB_WHY. It was NOT made live. The game is untouched. Push a fix and it is tried again."
      fi
      record_last "$NEW" "the new screens could not be built yet"
      fail "The new screens of $(short "$NEW") could not be built yet: $WEB_WHY. Nothing was changed. The next run tries again."
    fi
    say "The new screens are built."
  fi

  if [ "$RUN_TESTS" = 1 ]; then
    if ! can_run_tests "$BUILD"; then
      tail -n 10 "$TEST_LOG" || true
      fail "Cannot run Node ($NODE_BIN) as the test user in $BUILD, so the tests could not start. Nothing was changed. This is a problem with the server, not with the commit: run deploy/vps-setup.sh again."
    fi
    say "Running its tests as an unprivileged user (limit: $TEST_TIMEOUT seconds)."
    rc=0
    run_tests "$BUILD" || rc=$?
    if [ "$rc" -ne 0 ]; then
      say "---------- the last lines of the test output ----------"
      tail -n 40 "$TEST_LOG" || true
      say "---------- the whole output: $TEST_LOG ----------"
      if [ "$rc" -eq 124 ] || [ "$rc" -eq 137 ]; then
        put_on_hold "$NEW" "its tests did not finish in $TEST_TIMEOUT seconds"
        record_last "$NEW" "tests did not finish in time"
        fail "The tests of $(short "$NEW") did not finish in $TEST_TIMEOUT seconds and were stopped. It was NOT made live. The game is untouched."
      fi
      put_on_hold "$NEW" "its tests failed"
      record_last "$NEW" "tests failed"
      fail "The tests of $(short "$NEW") failed. It was NOT made live. The game is untouched. Push a fix and it is tried again."
    fi
    say "The tests passed."
  else
    say "RUN_TESTS is not 1, so the tests were skipped."
  fi

  # Not put on hold when this fails: the commit itself is fine, so the next run simply tries again.
  if ! snapshot_db "$NEW"; then
    fail "Could not save a copy of the database, so nothing was changed. The next run tries again."
  fi

  rm -rf -- "${RELEASES_DIR:?}/${NEW:?}"
  mv -T -- "$BUILD" "$RELEASES_DIR/$NEW"
  BUILD=""
  # Both links move before the restart. If the server loses power right now, "current" and "previous"
  # still tell the truth afterwards.
  before="$(sha_of_link "$PREVIOUS")"
  point_link "$CURRENT" "$NEW"
  if [ -n "$live" ]; then point_link "$PREVIOUS" "$live"; fi
  say "Restarting the game on $(short "$NEW")."

  if restart_game && healthy; then
    rm -f -- "$HOLD_FILE"
    record_last "$NEW" "ok"
    prune_releases
    say "Live now: $(short "$NEW"). The game answers."
    return 0
  fi

  if [ -z "$live" ]; then
    record_last "$NEW" "the game does not answer (first release, left in place)"
    fail "The game does not answer on $HEALTH_URL. This is the first release, so there is nothing to go back to and it was left in place. Read: journalctl -u $SERVICE -n 50"
  fi

  say "The game did not answer within $HEALTH_SECONDS seconds on $(short "$NEW"). Going back to $(short "$live")."
  point_link "$CURRENT" "$live"
  if [ -n "$before" ] && [ "$before" != "$NEW" ]; then point_link "$PREVIOUS" "$before"; else rm -f -- "$PREVIOUS"; fi
  rm -rf -- "${RELEASES_DIR:?}/${NEW:?}"
  put_on_hold "$NEW" "the game did not answer after the restart"
  # The release before was fine a minute ago, so it gets twice as long to come back.
  if restart_game && healthy "$((HEALTH_SECONDS * 2))"; then
    record_last "$NEW" "did not answer, went back to $(short "$live")"
    fail "Back on $(short "$live") and the game answers. Commit $(short "$NEW") is on hold. Why it failed: journalctl -u $SERVICE -n 80"
  fi
  record_last "$NEW" "did not answer, and neither does $(short "$live") after going back"
  fail "Went back to $(short "$live"), but the game still does not answer. Read: journalctl -u $SERVICE -n 80"
}

# ---------- start here ----------
if [[ $# == 1 && "$1" == --check-trust ]]; then
  trust_ready || fail "Deployment blocked. Check both SSH lists and their permissions in $TRUST_DIR."
  say "Both SSH lists are ready, with separate keys."
  exit 0
fi
MODE=deploy
FORCE=0
EXPECTED=""
for arg in "$@"; do
  case "$arg" in
    --status) MODE=status ;;
    --rollback) MODE=rollback ;;
    --force) FORCE=1 ;;
    --expect=*)
      [[ -z "$EXPECTED" && "${arg#--expect=}" =~ ^[0-9a-f]{40}$ ]] || fail "Specify one full reviewed commit ID."
      EXPECTED="${arg#--expect=}"
      ;;
    --help | -h)
      usage
      exit 0
      ;;
    *)
      printf 'Unknown option: %s\n\n' "$arg" >&2
      usage >&2
      exit 2
      ;;
  esac
done
[[ "$FORCE" == 0 || ( -n "$EXPECTED" && "$MODE" == deploy ) ]] || fail "Deployment blocked. A forced retry requires --expect with the full reviewed commit ID."
[[ -z "$EXPECTED" || "$MODE" == deploy ]] || fail "--expect applies only to a deployment."

# What to deploy. A value given in the environment wins over the file, and the file over the built-in default.
REPO_URL="${REPO_URL:-$(read_setting "$CONF_FILE" REPO_URL)}"
BRANCH="${BRANCH:-$(read_setting "$CONF_FILE" BRANCH)}"
BRANCH="${BRANCH:-main}"
KEEP_RELEASES="${KEEP_RELEASES:-$(read_setting "$CONF_FILE" KEEP_RELEASES)}"
RUN_TESTS="${RUN_TESTS:-$(read_setting "$CONF_FILE" RUN_TESTS)}"
RUN_TESTS="${RUN_TESTS:-1}"
OWNER_RELEASES="$(read_setting "$CONF_FILE" OWNER_RELEASES)"
[[ "$KEEP_RELEASES" =~ ^[0-9]+$ ]] || KEEP_RELEASES=5
[[ "$BRANCH" =~ ^[A-Za-z0-9][A-Za-z0-9._/-]*$ ]] || fail "BRANCH '$BRANCH' is not a branch name. Check $CONF_FILE."

PORT="$(read_setting "$ENV_FILE" PORT)"
[[ "$PORT" =~ ^[0-9]+$ ]] || PORT=8080
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:$PORT/api/config}"

if [ "$MODE" = status ]; then
  [ -r "$GAME_ROOT" ] || fail "Cannot read $GAME_ROOT. Run this as root, after deploy/vps-setup.sh."
  show_status
  exit 0
fi

mkdir -p "$STATE_DIR" 2>/dev/null || true
[ -w "$STATE_DIR" ] || fail "Cannot write to $STATE_DIR. Run this as root: sudo game-deploy"
[ -d "$GAME_ROOT" ] || fail "$GAME_ROOT does not exist. Run deploy/vps-setup.sh first."
for tool in "$GIT" "$CURL" tar timeout flock; do
  command -v "$tool" >/dev/null 2>&1 || fail "'$tool' is not installed. Run deploy/vps-setup.sh again, or: apt-get install git curl"
done

# Only one run at a time. The script starts itself again under "flock", which holds a lock file until that
# run ends. "--close" keeps the lock away from everything the run starts, so a helper that is left behind
# can never hold the lock and block every later deploy.
if [ "${GAME_DEPLOY_LOCKED:-}" != "$LOCK_FILE" ]; then
  if ! flock --nonblock "$LOCK_FILE" true; then
    say "Another deploy is running. Waiting for it to finish (at most $((LOCK_WAIT / 60)) minutes)."
  fi
  rc=0
  GAME_DEPLOY_LOCKED="$LOCK_FILE" flock --close --timeout "$LOCK_WAIT" --conflict-exit-code 75 "$LOCK_FILE" "$BASH" "$0" "$@" || rc=$?
  if [ "$rc" -eq 75 ]; then fail "The other deploy was still running after $((LOCK_WAIT / 60)) minutes. Gave up. Read: journalctl -u game-deploy -n 50"; fi
  exit "$rc"
fi

trap clean_up EXIT
# Stopped half way (Ctrl-C, or the server shutting down): leave quietly. Nothing is put on hold, so the
# next run starts again from the top.
trap 'say "Interrupted. Run game-deploy --status to see what is live."; exit 130' INT TERM

trust_ready || fail "Deployment blocked. Install separate, protected SSH lists in $SIGNERS_FILE and $APPROVERS_FILE. See deploy/HOSTINGER.md."
if [ "$MODE" = rollback ]; then
  rollback
  exit 0
fi

case "$REPO_URL" in
  "") fail "REPO_URL is not set. Put it in $CONF_FILE, for example: REPO_URL=https://github.com/theRaven-cod3X/mgmt--the-kids-3" ;;
  -*) fail "REPO_URL '$REPO_URL' is not an address. Check $CONF_FILE." ;;
esac
deploy
