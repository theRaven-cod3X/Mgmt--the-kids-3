#!/bin/bash
# server-secrets: looks at the server's settings and secrets, takes in new ones and saves a locked copy.
# The list of every secret, who makes it and where it lives is deploy/SECRETS.md. Run it as root, on the
# server, from a verified checkout (deploy/HOSTINGER.md#verified-setup).
#
#   bash deploy/server-secrets.sh check             look only: what is set, what is missing, what looks wrong
#   bash deploy/server-secrets.sh set NAME          asks for the value here. A secret is not shown while you paste it
#   bash deploy/server-secrets.sh off NAME          empties one setting, which switches off what needs it
#   bash deploy/server-secrets.sh renew NAME        makes a new random value for one the server made itself
#   bash deploy/server-secrets.sh save KEY.asc FILE locks a copy of all secrets with your PUBLIC gpg key
#   bash deploy/server-secrets.sh restore           on a new server: takes the opened copy from the pipe
#
# It never prints a value, and it restarts nothing. Its copy leaves out the chain's signing key: two
# machines with one key sign twice (docs/FIRST-VALIDATOR.md).

if [ -z "${BASH_VERSION:-}" ]; then echo "Please run this with bash." >&2; exit 1; fi
# read_setting, say and die are the ones the setup uses.
# shellcheck source=deploy/vps-setup.sh
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/vps-setup.sh"
trap - ERR
umask 077

ROOT="${SERVER_SECRETS_ROOT:-}" # only the tests set this
HERE="$ROOT/etc/game"
GAME_FILE="$HERE/game.env"
COMMUNITY_FILE="$HERE/community.env"

# Every secret that is one line in a settings file: its name, its file, and what a right value looks like.
# deploy/SECRETS.md says who makes each one. test/server-secrets.test.js keeps the two lists the same.
SECRETS='
ACCOUNT_SECRET game ^([^v].{31,}|v[^2].{30,}|v2[^:].{29,}|v2:.{32,})$
ACCOUNT_SECRET_OLD game ^[^,]{32,}(,[^,]{32,})*$
FORUM_ID_SECRET game ^.{32,}$
CHAMBER_SECRET game ^.{32,}$
ADMIN_TOKEN game ^.{24,}$
NICKNAME_SECRET game ^.{32,}$
OPENAI_API_KEY game ^sk-[A-Za-z0-9_-]{20,}$
TURNSTILE_SECRET_KEY game ^[A-Za-z0-9_-]{20,}$
FIREBASE_AUTH_SERVER_API_KEY game ^[A-Za-z0-9_-]{20,}$
COMMUNITY_HOOK_SECRET game ^.{32,}$
FORUM_API_KEY game ^[A-Za-z0-9]{32,}$
FORUM_ERASE_API_KEY game ^[A-Za-z0-9]{32,}$
OIDC_CLIENTS game ^\[.+\]$
DAO_AUTHOR_BINDING game ^.{8,}$
SMTP_PASSWORD community ^.+$
WIKI_SECRET_KEY community ^.{32,}$
WIKI_UPGRADE_KEY community ^.{16,}$
WIKI_ADMIN_PASSWORD community ^.{12,}$
OIDC_FORUM_SECRET community ^.{32,}$
OIDC_WIKI_SECRET community ^.{32,}$
'
# The game cannot do without these three. The setup makes them.
NEEDED="ACCOUNT_SECRET ADMIN_TOKEN NICKNAME_SECRET"
# Made on the server by a script, so nobody has to type them.
MADE_HERE="ACCOUNT_SECRET ACCOUNT_SECRET_OLD FORUM_ID_SECRET CHAMBER_SECRET ADMIN_TOKEN NICKNAME_SECRET OIDC_CLIENTS WIKI_SECRET_KEY WIKI_UPGRADE_KEY WIKI_ADMIN_PASSWORD OIDC_FORUM_SECRET OIDC_WIKI_SECRET"
# Two lasting keys that come from the first ACCOUNT_SECRET (server/keys.js). Without them, the forum, the wiki and
# the members' chamber would no longer know anybody once that secret is taken away.
LASTING="FORUM_ID_SECRET CHAMBER_SECRET"
RENEWABLE="ACCOUNT_SECRET ADMIN_TOKEN NICKNAME_SECRET COMMUNITY_HOOK_SECRET"
# Settings that only work together. A half-filled line of these is the usual reason that something stays off.
TOGETHER='
OPENAI_API_KEY OPENAI_MODEL
TURNSTILE_SITE_KEY TURNSTILE_SECRET_KEY
FIREBASE_AUTH_PROJECT_ID FIREBASE_AUTH_APP_ID FIREBASE_AUTH_WEB_API_KEY
PIP_MEMORY_PROJECT_ID PIP_MEMORY_DATABASE PIP_MEMORY_CREDENTIALS
COMMUNITY_HOOK_SECRET FORUM_URL FORUM_API_KEY
OIDC_KEY_FILE OIDC_CLIENTS
SMTP_ADDRESS SMTP_USER_NAME SMTP_PASSWORD FORUM_ADMIN_EMAIL
'
# The game reads these too, but the example file does not list them.
ALSO="BOOKS_DIR BOOK_PASSES_FILE DAO_ADDRESSES_FILE DAO_AUTHOR_BINDING DAO_PILOT_DB DAO_POOL_REPORT_FILE DAO_POOL_REPORT_SHA256 DAO_REHEARSAL DAO_REST_URL FIRESTORE_ALLOW_LOCATION FIRESTORE_BASE_URL GUARDIAN_MODEL KIDS_POSTCARDS PIP_OPENBANK_ENABLED PIP_OPENBANK_IBAN PIP_OPENBANK_RECIPIENT PIP_OPENBANK_REVIEW WALLETS_FILE OIDC_FORUM_SECRET OIDC_WIKI_SECRET"
# Settings whose value is the path of a file with a secret or a protected list in it.
POINTERS="OIDC_KEY_FILE PIP_MEMORY_CREDENTIALS FIREBASE_CREDENTIALS_FILE CHAIN_OPERATOR_KEY_FILE WALLETS_FILE"
# What "save" takes along and "restore" accepts, all inside /etc/game. Nothing else.
COPIED="game.env community.env oidc-key.pem pip-memory.json firebase-service-account.json chain-operator.key wallets.json owner-wallets book_passes"

listed() { [[ " $2 " = *" $1 "* ]]; }
secret_line() { awk -v n="$1" '$1 == n' <<< "$SECRETS"; }
names_in() { sed -nE 's/^#? ?([A-Z][A-Z0-9_]+)=.*/\1/p' "$1"; }
# The file a setting belongs in: the one whose example names it.
home_of() {
  if names_in "$SRC/community.env.example" | grep -Fxq -- "$1" || [[ "$1" = OIDC_FORUM_SECRET || "$1" = OIDC_WIKI_SECRET ]]; then printf %s "$COMMUNITY_FILE"
  elif names_in "$SRC/game.env.example" | grep -Fxq -- "$1" || listed "$1" "$ALSO"; then printf %s "$GAME_FILE"
  fi
}
value_of() { read_setting "$(home_of "$1")" "$1"; }

BAD=0
bad() { printf '  WRONG  %s\n' "$*"; BAD=$((BAD + 1)); }

look_at_file() {
  local file="$1" line name number=0 seen=" "
  [ -e "$file" ] || return 0
  if [ -L "$file" ] || [ ! -f "$file" ]; then bad "$file is not an ordinary file"; return; fi
  [ "$(stat -c %a "$file")" = 600 ] || bad "$file can be opened by others. Close it: chmod 600 $file"
  [ -n "$ROOT" ] || [ "$(stat -c %U "$file")" = root ] || bad "$file does not belong to root. Repair it: chown root:root $file"
  while IFS= read -r line || [ -n "$line" ]; do
    number=$((number + 1))
    line="${line%$'\r'}"
    [[ "$line" =~ ^[[:space:]]*(#.*)?$ ]] && continue
    # Only the number of a broken line is shown: part of a secret may be on it.
    if ! [[ "$line" =~ ^([A-Z][A-Z0-9_]*)= ]]; then bad "line $number of $file is not NAME=value"; continue; fi
    name="${BASH_REMATCH[1]}"
    if [[ "$seen" = *" $name "* ]]; then bad "$name is in $file twice. Only the last one counts"; fi
    seen+="$name "
    [ "$(home_of "$name")" = "$file" ] || bad "$name in $file is a name nothing reads there. A typing mistake?"
  done < "$file"
}

check() {
  local name where shape value group some none file mode key before
  say "The settings files"
  [ -f "$GAME_FILE" ] || die "There is no $GAME_FILE yet. deploy/vps-setup.sh makes it."
  look_at_file "$GAME_FILE"
  look_at_file "$COMMUNITY_FILE"
  [ "$BAD" != 0 ] || say "  fine   closed to others, every line readable"
  say
  say "The secrets, by name only"
  while read -r name where shape; do
    [ -n "$name" ] || continue
    if [ "$where" = community ] && [ ! -e "$COMMUNITY_FILE" ]; then continue; fi
    value="$(value_of "$name")"
    if [ -z "$value" ]; then
      if listed "$name" "$NEEDED"; then bad "$name is missing, and the game needs it"; else say "  off    $name"; fi
    elif [[ "$value" =~ $shape ]]; then say "  set    $name"
    else bad "$name is set, and does not look like one"; fi
  done <<< "$SECRETS"
  [ -e "$COMMUNITY_FILE" ] || say "  off    the forum and the wiki (no community.env)"
  say
  say "What belongs together, and the files"
  before="$BAD"
  while read -r group; do
    [ -n "$group" ] || continue
    some="" none=""
    for name in $group; do if [ -n "$(value_of "$name")" ]; then some+=" $name"; else none+=" $name"; fi; done
    if [ -n "$some" ] && [ -n "$none" ]; then bad "set:$some. Still missing:$none"; fi
  done <<< "$TOGETHER"
  if [ -n "$(value_of ACCOUNT_SECRET_OLD)" ]; then
    if [[ ",$(value_of ACCOUNT_SECRET_OLD)," = *",$(value_of ACCOUNT_SECRET),"* ]]; then bad "ACCOUNT_SECRET_OLD holds the current secret too, and the game does not start like that"; fi
    for name in $LASTING; do [ -n "$(value_of "$name")" ] || bad "$name is missing, and ACCOUNT_SECRET_OLD must not go before it is there"; done
    say "  note   an earlier ACCOUNT_SECRET is still accepted (deploy/SECRETS.md, \"A new ACCOUNT_SECRET\")"
  fi
  for name in $POINTERS; do
    file="$(value_of "$name")"
    [ -n "$file" ] || continue
    if [ ! -f "$ROOT$file" ]; then bad "$name names a file that is not there: $file"; continue; fi
    mode="$(stat -c %a "$ROOT$file")"
    [[ "$mode" =~ ^[0-7]?[4-7][0-7]0$ ]] || bad "$file can be opened by others. Close it: chmod 640 $file"
    if [ -z "$ROOT" ] && id -u game > /dev/null 2>&1 && ! runuser -u game -- test -r "$file"; then
      bad "the game cannot read $file. Repair it: chown root:game $file && chmod 640 $file"
    fi
  done
  [ "$BAD" != "$before" ] || say "  fine   nothing is half filled in"
  if [ -e "$ROOT/root/.ssh/pip_dao_approver" ]; then say "  note   the stand-in approver key is still here (deploy/SERVER-SAFETY.md, part 2)"; fi
  key="$ROOT/var/lib/dukat/config/priv_validator_key.json"
  if [ -e "$key" ]; then say "  note   a validator's signing key is on this server. It is not in the copy that save makes"; fi
  say
  if [ "$BAD" = 0 ]; then say "Nothing is wrong. \"off\" only means that a part is not switched on."; else die "$BAD thing(s) above are wrong. Nothing was changed."; fi
}

# Writes one line of a settings file and keeps every other line. An empty value turns the line into a comment.
# Plain bash, because a value handed to another program can be seen in the list of running programs.
write_setting() {
  local file="$1" name="$2" value="$3" tmp line done=0 active=0
  if grep -q "^$name=" "$file"; then active=1; fi
  tmp="$(mktemp "$HERE/.$(basename "$file").XXXXXX")"
  while IFS= read -r line || [ -n "$line" ]; do
    if [[ "$line" = "$name="* ]] || { [ "$active" = 0 ] && [[ "$line" = "# $name="* ]]; }; then
      if [ "$done" = 0 ]; then
        if [ -n "$value" ]; then printf '%s=%s\n' "$name" "$value"; else printf '# %s=\n' "$name"; fi
        done=1
      fi
    else printf '%s\n' "$line"; fi
  done < "$file" > "$tmp"
  if [ "$done" = 0 ] && [ -n "$value" ]; then printf '%s=%s\n' "$name" "$value" >> "$tmp"; fi
  chown --reference="$file" "$tmp"
  chmod 600 "$tmp"
  mv "$tmp" "$file"
}

# systemd reads game.env and gives some characters a meaning of their own. Single quotes switch that off.
quoted() { if [[ "$1" =~ [^A-Za-z0-9_./:@,+=-] ]]; then printf "'%s'" "$1"; else printf %s "$1"; fi; }

after_change() {
  if [ "$1" = "$GAME_FILE" ]; then say "To use it:  bash deploy/server-secrets.sh check  and then  systemctl restart game"
  else say "To use it:  bash deploy/community-setup.sh"; fi
}

known() {
  [[ "$1" =~ ^[A-Z][A-Z0-9_]*$ ]] || die "Say only the NAME of the setting. A value on this line would stay in the terminal's history."
  FILE="$(home_of "$1")"
  [ -n "$FILE" ] || die "$1 is not a setting this server knows. deploy/SECRETS.md has the list."
  [ -f "$FILE" ] || die "There is no $FILE yet. deploy/$([ "$FILE" = "$GAME_FILE" ] && echo vps || echo community)-setup.sh makes it."
}

set_one() {
  local name="$1" value shape line
  known "$name"
  if listed "$name" "$MADE_HERE"; then die "$name is made on the server, never typed. deploy/SECRETS.md says by what."; fi
  line="$(secret_line "$name")"
  if [ -n "$line" ]; then
    printf 'Paste %s and press Enter. Nothing is shown: ' "$name" >&2
    IFS= read -rs value || [ -n "$value" ] || die "Nothing was typed. Nothing was changed."
    printf '\n' >&2
  else
    printf '%s: ' "$name" >&2
    IFS= read -r value || [ -n "$value" ] || die "Nothing was typed. Nothing was changed."
  fi
  value="${value%$'\r'}"
  value="${value#"${value%%[![:space:]]*}"}"
  value="${value%"${value##*[![:space:]]}"}"
  [ -n "$value" ] || die "Nothing was typed. Nothing was changed."
  [[ "$value" != *[[:cntrl:]]* ]] || die "That holds a key press that is no letter. Nothing was changed."
  if [[ "$value" = *"PRIVATE KEY"* ]] || [ "$(wc -w <<< "$value")" -ge 12 ]; then
    die "That looks like a private key or a wallet's recovery words. No setting ever needs those. Nothing was changed."
  fi
  if [ -n "$line" ]; then
    read -r _ _ shape <<< "$line"
    [[ "$value" =~ $shape ]] || die "That does not look like $name (${#value} characters). Nothing was changed."
  fi
  if [[ "$value" = \'*\' ]]; then value="${value#\'}"; value="${value%\'}"; fi
  if [ "$FILE" = "$GAME_FILE" ] && [[ "$value" = *\'* ]]; then die "A value with a ' in it cannot go into $FILE. Nothing was changed."; fi
  write_setting "$FILE" "$name" "$(quoted "$value")"
  say "$name is set. Save a new copy of the secrets when you are done."
  after_change "$FILE"
}

off_one() {
  known "$1"
  if listed "$1" "$NEEDED"; then die "The game needs $1. Nothing was changed."; fi
  if listed "$1" "$LASTING" && [ -n "$(value_of "$1")" ]; then die "$1 is for good: without it, people already known would be strangers. Nothing was changed."; fi
  if [ "$1" = ACCOUNT_SECRET_OLD ] && [ -n "$(value_of "$1")" ]; then retire_old; fi
  write_setting "$FILE" "$1" ""
  say "$1 is off. If it was a key from a company, cancel it there too."
  after_change "$FILE"
}

# Asked before the earlier secret goes, because that cannot be undone for a player who has not come back.
retire_old() {
  local name answer
  for name in $LASTING; do [ -n "$(value_of "$name")" ] || die "$name is not there yet, and the earlier secret stands in for it. Nothing was changed."; done
  say "Every player who has not signed in since the last renewal loses their account for good."
  say "A backup of the database from before then can no longer recognise its players either."
  printf 'Type "take it away" to go on: ' >&2
  read -r answer || answer=""
  [ "$answer" = "take it away" ] || die "Nothing was changed."
}

# A new ACCOUNT_SECRET, with the one before it kept beside it so that nobody is locked out. All four lines
# change in one step, or none does.
renew_account() {
  local now old oldest fresh copy name server="$ROOT/opt/game/current/server/server.js"
  # A game that does not read the earlier secret would take every player for a stranger.
  for name in ACCOUNT_SECRET_OLD $LASTING; do
    grep -Eq "\\benv\\.$name\\b" "$server" 2> /dev/null || die "The game that is live here does not read $name yet, so nobody could sign in afterwards. Release a version that does first. Nothing was changed."
  done
  now="$(value_of ACCOUNT_SECRET)"
  old="$(value_of ACCOUNT_SECRET_OLD)"
  [[ "$now" =~ ^[^,\']{32,}$ ]] || die "The current ACCOUNT_SECRET is missing, too short, or holds a comma or a quote. Nothing was changed."
  [[ ",$old," != *",$now,"* ]] || die "ACCOUNT_SECRET_OLD holds the current secret already. Run check first. Nothing was changed."
  oldest="${old##*,}"
  oldest="${oldest:-$now}"
  fresh="$(openssl rand -hex 32)"
  [[ "$fresh" =~ ^[0-9a-f]{64}$ ]] || die "openssl did not return a random value. Nothing was changed."
  copy="$(mktemp "$HERE/.renew.XXXXXX")"
  # shellcheck disable=SC2064
  trap "rm -f -- '$copy'" EXIT
  cat "$GAME_FILE" > "$copy"
  chown --reference="$GAME_FILE" "$copy"
  for name in $LASTING; do
    [ -z "$(value_of "$name")" ] || continue
    # The game works a key out of a "v2:" secret, and this script does not. The setup never makes one, so the first secret is a plain one.
    [[ "$oldest" != v2:* ]] || die "$name is missing and cannot be made from a secret that starts with v2:. Nothing was changed."
    write_setting "$copy" "$name" "$(quoted "$oldest")"
  done
  write_setting "$copy" ACCOUNT_SECRET_OLD "$(quoted "$now${old:+,$old}")"
  write_setting "$copy" ACCOUNT_SECRET "v2:$fresh"
  mv "$copy" "$GAME_FILE"
  trap - EXIT
  say "ACCOUNT_SECRET has a new value. The one before it is kept in ACCOUNT_SECRET_OLD, so players move over when they next sign in."
  say "Save a new copy of the secrets now, and keep the copy before it for two weeks: older backups need it."
  say "Do not go back to a release that cannot read ACCOUNT_SECRET_OLD."
  after_change "$GAME_FILE"
}

renew() {
  local value
  known "$1"
  if [ "$1" = ACCOUNT_SECRET ]; then renew_account; return; fi
  listed "$1" "$RENEWABLE" || die "$1 is not one this script can make. Nothing was changed."
  value="$(openssl rand -hex 32)"
  [[ "$value" =~ ^[0-9a-f]{64}$ ]] || die "openssl did not return a random value. Nothing was changed."
  write_setting "$FILE" "$1" "$value"
  say "$1 has a new value. It is not shown here: it is in $FILE."
  if [ "$1" = COMMUNITY_HOOK_SECRET ]; then say "Put the same value into the forum's webhook, or Pip hears nothing from it."; fi
  after_change "$FILE"
}

save() {
  local key="$1" target="$2" home ids name files=()
  [ -f "$key" ] || die "There is no file $key."
  ! grep -q 'PRIVATE KEY' "$key" || die "That file holds a PRIVATE key. Delete it from this server and bring only the public half: gpg --armor --export"
  [ ! -e "$target" ] || die "$target is already there. It stays as it is."
  for name in $COPIED; do
    if [ -f "$HERE/$name" ] && [ ! -L "$HERE/$name" ]; then files+=("$name"); fi
  done
  listed game.env "${files[*]}" || die "There is no $GAME_FILE to save."
  home="$(mktemp -d)"
  # shellcheck disable=SC2064
  trap "rm -rf -- '$home' '$target.part'" EXIT
  gpg --homedir "$home" --batch --quiet --no-tty --import "$key" 2> /dev/null || die "$key is not a public key."
  ids="$(gpg --homedir "$home" --batch --with-colons --list-keys 2> /dev/null | awk -F: '$1 == "pub" {want = 1} $1 == "fpr" && want {print $10; want = 0}')"
  [[ "$ids" =~ ^[0-9A-F]{40,64}$ ]] || die "$key must hold exactly one public key."
  tar -C "$HERE" --owner=0 --group=0 --numeric-owner -cf - -- "${files[@]}" |
    gpg --homedir "$home" --batch --quiet --no-tty --trust-model always --recipient "$ids" --encrypt > "$target.part" || die "The copy could not be locked."
  mv "$target.part" "$target"
  say "Saved to $target, locked for the key"
  say "  $ids"
  say "It holds: ${files[*]}"
  say "Bring it to your own computer, open it there once to test it, and delete it here."
}

restore() {
  local work name list
  [ ! -t 0 ] || die "This takes the opened copy from the pipe. deploy/SECRETS.md, \"On a new server\", has the whole line."
  [ -d "$HERE" ] || die "There is no $HERE yet. Follow deploy/HOSTINGER.md#verified-setup first."
  work="$(mktemp -d "$HERE/.restore.XXXXXX")"
  # shellcheck disable=SC2064
  trap "rm -rf -- '$work'" EXIT
  cat > "$work/copy.tar"
  list="$(tar -tf "$work/copy.tar" 2> /dev/null)" || die "That is not an opened copy. Nothing was changed."
  [ -n "$list" ] || die "The copy is empty. Nothing was changed."
  [ -z "$(sort <<< "$list" | uniq -d)" ] || die "The copy holds a file twice. Nothing was changed."
  ! tar -tvf "$work/copy.tar" | grep -qv '^-' || die "The copy holds something that is not an ordinary file. Nothing was changed."
  while IFS= read -r name; do
    listed "$name" "$COPIED" || die "The copy holds a file that does not belong in it. Nothing was changed."
    [ ! -e "$HERE/$name" ] && [ ! -L "$HERE/$name" ] || die "$HERE/$name is already there. Nothing was changed. Restore before the setup, on a server that has no secrets yet."
  done <<< "$list"
  listed game.env "$(tr '\n' ' ' <<< "$list")" || die "The copy has no game.env. Nothing was changed."
  mkdir "$work/open"
  tar -C "$work/open" --no-same-owner --no-same-permissions -xf "$work/copy.tar"
  while IFS= read -r name; do
    chmod 600 "$work/open/$name"
    # The files the game opens itself. Before the setup there is no group "game" yet: "check" says so afterwards.
    if [[ "$name" != *.env && "$name" != owner-wallets ]] && [ -z "$ROOT" ] && getent group game > /dev/null; then
      chown root:game "$work/open/$name"
      chmod 640 "$work/open/$name"
    fi
    mv -n "$work/open/$name" "$HERE/$name"
  done <<< "$list"
  say "Put back: $(tr '\n' ' ' <<< "$list")"
  say "Now run the setup. It keeps these files. Then: bash deploy/server-secrets.sh check"
}

[ "$(id -u)" = 0 ] || [ -n "$ROOT" ] || die "Run this as root, on the server."
case "${1:-}:$#" in
  check:1) check ;;
  set:2) set_one "$2" ;;
  off:2) off_one "$2" ;;
  renew:2) renew "$2" ;;
  save:3) save "$2" "$3" ;;
  restore:1) restore ;;
  set:* | off:* | renew:*) die "Say only the NAME of the setting. A value on this line would stay in the terminal's history." ;;
  *) sed -n '2,15p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
