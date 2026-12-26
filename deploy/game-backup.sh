#!/bin/bash
# game-backup: saves a copy of the game's databases once a day.
#
# deploy/vps-setup.sh installs this file as /usr/local/sbin/game-backup, and a systemd timer runs it every
# night as root. Two databases:
#   life.db    games, accounts and the DAO: only when the game keeps its data in SQLite (STORAGE=sqlite, the default)
#   office.db  the back office, always a file here (OFFICE_DB_PATH): the name-and-password sign-ins, book NFT
#              requests, forum erasures still to do, and the month's spending on ChatGPT. Without it, players who
#              sign in with a name could never sign in again.
# Kids' postcards are never copied: they must be gone within 90 days.
#
# The copies are /var/backups/game/life-YYYY-MM-DD.db.gz and office-YYYY-MM-DD.db.gz (the day in UTC). Only root
# can read them: they hold players' games and sign-ins. Of each, the newest 14 are kept, and nothing older than 14 days. The same age limit is applied to the
# copies game-deploy makes before each deploy. Why a limit: a player who erased their games must be gone from
# every copy too, after two weeks at the latest.
#
#   game-backup      make today's copy now (a second run on the same day replaces the first)
set -euo pipefail
umask 077

# Each setting can be replaced through the environment, which is how test/deploy.test.js runs this without root.
ENV_FILE="${ENV_FILE:-/etc/game/game.env}"          # read only for STORAGE, SQLITE_PATH and OFFICE_DB_PATH
DATA_DIR="${DATA_DIR:-/var/lib/game}"               # where the game keeps its database
BACKUP_DIR="${BACKUP_DIR:-/var/backups/game}"       # where the daily copies go
STATE_DIR="${STATE_DIR:-/var/lib/game-deploy}"      # where game-deploy keeps its own copies
SQLITE3="${SQLITE3:-sqlite3}"
KEEP_BACKUPS="${KEEP_BACKUPS:-14}"                  # daily copies to keep
MAX_AGE_DAYS="${MAX_AGE_DAYS:-14}"                  # no copy may be older than this

say() { printf '%s\n' "$*"; }
fail() { printf '%s\n' "$*" >&2; exit 1; }

# The installed service requires both SQLite files, or just office on Firestore.
# A non-production environment file can still use the original first-run behavior.
required="${PIP_REQUIRE_DATABASES:-}"
if [ -z "$required" ]; then
  required=0
  if [ "$ENV_FILE" = /etc/game/game.env ]; then required=1; fi
fi
[[ "$required" == 0 || "$required" == 1 ]] || fail "Invalid PIP_REQUIRE_DATABASES."

[[ "$KEEP_BACKUPS" =~ ^[0-9]+$ ]] || KEEP_BACKUPS=14
[[ "$MAX_AGE_DAYS" =~ ^[0-9]+$ ]] || MAX_AGE_DAYS=14

# Reads one setting from a file of KEY=VALUE lines, without running the file as a script.
# (The same small reader as in game-deploy.sh: each script is one file that stands alone.)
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

# Deletes the copies that are too old: the daily ones here, and the ones game-deploy made before deploys.
delete_old() {
  local days=$((MAX_AGE_DAYS - 1))
  if [ "$days" -lt 0 ]; then days=0; fi
  if [ -d "$BACKUP_DIR" ]; then
    find "$BACKUP_DIR" -maxdepth 1 -type f \( -name 'life-*.db.gz' -o -name 'office-*.db.gz' -o -name 'pair-????-??-??.sha256' \) -mtime "+$days" -delete || {
      [ "$required" = 0 ] || fail "Could not enforce backup retention."
    }
  fi
  if [ -d "$STATE_DIR" ]; then
    find "$STATE_DIR" -maxdepth 1 -type f \( -name 'pre-deploy-*.db' -o -name 'office-pre-deploy-*.db' \) -mtime "+$days" -delete || {
      [ "$required" = 0 ] || fail "Could not enforce backup retention."
    }
  fi
}

day="${DAY:-$(date -u +%F)}" # today in UTC; the tests give a fixed day
[[ "$day" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || fail "DAY must look like 2026-12-13."
part=""
staging=""
# Only the backup writer creates this marker, inside an owner-only staging directory.
# A power loss can bypass EXIT. The next writer holds the directory lock before recovery.
clear_staging() {
  local dir="$1"
  rm -f -- "$dir"/{office,life}.db{,.gz,-journal,-wal,-shm}
  rm -f -- "$dir/completed" "$dir/in-progress"
  rmdir -- "$dir"
}
clear_interrupted() {
  local dir
  for dir in "$BACKUP_DIR"/.pair.????????; do
    [[ "${dir##*/}" =~ ^[.]pair[.][a-zA-Z0-9]{8}$ ]] || continue
    [[ -d "$dir" && ! -L "$dir" ]] || continue
    [ "$(stat -c %u:%a "$dir")" = "$EUID:700" ] || continue
    [[ -f "$dir/in-progress" && ! -L "$dir/in-progress" ]] || continue
    [ "$(cat -- "$dir/in-progress")" = pip-sqlite-stage-v1 ] || continue
    clear_staging "$dir"
  done
}
cleanup_backup() {
  if [ -n "$part" ]; then rm -f -- "$part" "$part.gz"; fi
  if [ -n "$staging" ]; then clear_staging "$staging"; fi
}
trap cleanup_backup EXIT

# Copies one database to $BACKUP_DIR/<name>-<day>.db.gz and keeps the newest $KEEP_BACKUPS of that name.
# sqlite3's ".backup" makes a correct copy even while the game is writing. A plain "cp" could catch the file
# half way through a change. "-readonly" means this can never change the live file, and ".timeout" waits up
# to 10 seconds if the game holds the file at that moment.
copy_db() {
  local name="$1" db="$2" out
  command -v "$SQLITE3" >/dev/null 2>&1 || fail "sqlite3 is not installed, so no backup was made. Install it: apt-get install sqlite3"
  mkdir -p "$BACKUP_DIR"
  out="$BACKUP_DIR/$name-$day.db.gz"
  part="$BACKUP_DIR/.$name-$day.db.part"
  if [ -n "$staging" ]; then
    part="$staging/$name.db"
    out="$staging/$name.db.gz"
  fi
  rm -f -- "$part" "$part.gz"
  [ -L "$db" ] && fail "The database path $db is a link, not a file. No backup was made."
  "$SQLITE3" -readonly "$db" ".timeout 10000" ".backup '$part'" || fail "sqlite3 could not copy $db. No backup was made today."
  [ -s "$part" ] || fail "The copy of $db came out empty. No backup was made today."
  if [ "$required" = 1 ]; then
    local table
    case "$name" in office) table=ai_calls ;; life) table=mosaics ;; *) fail "Unknown database." ;; esac
    [ "$("$SQLITE3" -readonly "$part" "PRAGMA trusted_schema=OFF; SELECT count(*) FROM sqlite_schema WHERE type='table' AND name='$table'; PRAGMA integrity_check;")" = $'1\nok' ] || fail "Invalid $name schema or SQLite integrity."
  fi
  gzip -c -- "$part" > "$part.gz"
  gzip -dc -- "$part.gz" | cmp -s -- "$part" - || fail "Compressed backup did not restore exactly."
  if [ "$part.gz" != "$out" ]; then mv -- "$part.gz" "$out"; fi
  rm -f -- "$part"
  part=""
  if [ -z "$staging" ]; then report_archive "$name"; fi
}

report_archive() {
  local name="$1" out="$BACKUP_DIR/$1-$day.db.gz" extra i
  local -a copies=()
  # The names sort by day, so the first ones in the list are the oldest.
  copies=("$BACKUP_DIR/$name"-????-??-??.db.gz)
  extra=$((${#copies[@]} - KEEP_BACKUPS))
  for ((i = 0; i < extra; i++)); do rm -f -- "${copies[i]}"; done
  say "Backup saved: $out ($(du -h -- "$out" | cut -f1)). The newest $KEEP_BACKUPS are kept, and none older than $MAX_AGE_DAYS days."
}

# Age limits still apply when a source or setting is missing.
if [ "$required" = 1 ]; then
  (( 10#$KEEP_BACKUPS >= 1 && 10#$KEEP_BACKUPS <= 14 && 10#$MAX_AGE_DAYS >= 1 && 10#$MAX_AGE_DAYS <= 14 )) || fail "Production retention must be 1 to 14 days."
  KEEP_BACKUPS=$((10#$KEEP_BACKUPS))
  MAX_AGE_DAYS=$((10#$MAX_AGE_DAYS))
  mkdir -p "$BACKUP_DIR"
  [ ! -L "$BACKUP_DIR" ] || fail "Backup destination is a link."
  BACKUP_DIR="$(cd "$BACKUP_DIR" && pwd -P)"
  [[ "$BACKUP_DIR" != *"'"* && "$BACKUP_DIR" != *$'\n'* ]] || fail "Unsupported backup directory name."
  [ "$(stat -c %u "$BACKUP_DIR")" = "$EUID" ] || fail "Backup directory owner differs."
  (( (8#$(stat -c %a "$BACKUP_DIR") & 0022) == 0 )) || fail "Backup directory is writable by other users."
  exec 9<"$BACKUP_DIR"
  flock -n 9 || fail "Backup already in progress."
  delete_old
  clear_interrupted
  [[ -r "$ENV_FILE" && -f "$ENV_FILE" && ! -L "$ENV_FILE" ]] || fail "Backup settings unavailable."
fi

# The back office first: it is a file on this server whatever STORAGE says.
office="$(read_setting "$ENV_FILE" OFFICE_DB_PATH)"
office="${office:-$DATA_DIR/office.db}"
storage="$(read_setting "$ENV_FILE" STORAGE)"
db="$(read_setting "$ENV_FILE" SQLITE_PATH)"
db="${db:-$DATA_DIR/life.db}"
if [ "$required" = 1 ]; then
  [[ -f "$office" && -s "$office" && ! -L "$office" ]] || fail "Required office database missing or unsafe."
  case "${storage,,}" in
    ""|sqlite)
      [[ -f "$db" && -s "$db" && ! -L "$db" && ! "$db" -ef "$office" ]] || fail "Required games database missing or unsafe."
      say "Expected archives for $day UTC: office life." ;;
    firestore) say "Expected archive for $day UTC: office. Firestore is separate." ;;
    *) fail "Unknown storage mode." ;;
  esac
  staging="$(mktemp -d "$BACKUP_DIR/.pair.XXXXXXXX")"
  printf '%s\n' pip-sqlite-stage-v1 > "$staging/in-progress"
  # The pair manifest is the commit point. Readers hold a shared lock on this directory.
  marker="$BACKUP_DIR/pair-$day.sha256"
  [[ ! -L "$marker" && ( ! -e "$marker" || -f "$marker" ) ]] || fail "Unexpected manifest destination."
  names=(office)
  if [ "${storage,,}" != firestore ]; then names+=(life); fi
  for name in "${names[@]}"; do
    dest="$BACKUP_DIR/$name-$day.db.gz"
    [[ ! -L "$dest" && ( ! -e "$dest" || -f "$dest" ) ]] || fail "Unexpected archive destination."
  done
  copy_db office "$office"
  if [ "${storage,,}" != firestore ]; then copy_db life "$db"; fi
  for name in "${names[@]}"; do
    sum="$(sha256sum < "$staging/$name.db.gz")"
    printf '%s  %s-%s.db.gz\n' "${sum%% *}" "$name" "$day"
  done > "$staging/completed"
  [ -n "${DAY:-}" ] || [ "$day" = "$(date -u +%F)" ] || fail "The UTC day changed. Run again."
  for name in "${names[@]}"; do
    mv -T -- "$staging/$name.db.gz" "$BACKUP_DIR/$name-$day.db.gz"
  done
  (cd "$BACKUP_DIR" && sha256sum --strict --status -c "$staging/completed") || fail "Published backup readback failed."
  [ -n "${DAY:-}" ] || [ "$day" = "$(date -u +%F)" ] || fail "The UTC day changed. Run again."
  mv -T -- "$staging/completed" "$marker"
  for name in "${names[@]}"; do report_archive "$name"; done
  records=("$BACKUP_DIR"/pair-????-??-??.sha256)
  for ((i = 0; i < ${#records[@]} - KEEP_BACKUPS; i++)); do rm -f -- "${records[i]}"; done
  say "Verified archives for $day UTC: ${names[*]}."
  exit 0
fi
if [ -f "$office" ] || [ -L "$office" ]; then copy_db office "$office"; fi
if [ -n "$storage" ] && [ "${storage,,}" != sqlite ]; then
  delete_old
  say "STORAGE is '$storage', not sqlite: the games are not in a file on this server, so only the back office was copied."
  exit 0
fi

if [ ! -f "$db" ] && [ ! -L "$db" ]; then
  delete_old
  say "No games database yet at $db: nothing to copy."
  exit 0
fi
copy_db life "$db"
delete_old
