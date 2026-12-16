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
    find "$BACKUP_DIR" -maxdepth 1 -type f \( -name 'life-*.db.gz' -o -name 'office-*.db.gz' \) -mtime "+$days" -delete 2>/dev/null || true
  fi
  if [ -d "$STATE_DIR" ]; then
    find "$STATE_DIR" -maxdepth 1 -type f \( -name 'pre-deploy-*.db' -o -name 'office-pre-deploy-*.db' \) -mtime "+$days" -delete 2>/dev/null || true
  fi
}

day="${DAY:-$(date -u +%F)}" # today in UTC; the tests give a fixed day
[[ "$day" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || fail "DAY must look like 2026-12-13."
part=""
trap 'if [ -n "$part" ]; then rm -f -- "$part" "$part.gz"; fi' EXIT

# Copies one database to $BACKUP_DIR/<name>-<day>.db.gz and keeps the newest $KEEP_BACKUPS of that name.
# sqlite3's ".backup" makes a correct copy even while the game is writing. A plain "cp" could catch the file
# half way through a change. "-readonly" means this can never change the live file, and ".timeout" waits up
# to 10 seconds if the game holds the file at that moment.
copy_db() {
  local name="$1" db="$2" out extra i
  local -a copies=()
  command -v "$SQLITE3" >/dev/null 2>&1 || fail "sqlite3 is not installed, so no backup was made. Install it: apt-get install sqlite3"
  mkdir -p "$BACKUP_DIR"
  out="$BACKUP_DIR/$name-$day.db.gz"
  part="$BACKUP_DIR/.$name-$day.db.part"
  rm -f -- "$part" "$part.gz"
  [ -L "$db" ] && fail "The database path $db is a link, not a file. No backup was made."
  "$SQLITE3" -readonly "$db" ".timeout 10000" ".backup '$part'" || fail "sqlite3 could not copy $db. No backup was made today."
  [ -s "$part" ] || fail "The copy of $db came out empty. No backup was made today."
  gzip -c -- "$part" > "$part.gz"
  mv -- "$part.gz" "$out"
  rm -f -- "$part"
  part=""
  # The names sort by day, so the first ones in the list are the oldest.
  copies=("$BACKUP_DIR/$name"-????-??-??.db.gz)
  extra=$((${#copies[@]} - KEEP_BACKUPS))
  for ((i = 0; i < extra; i++)); do rm -f -- "${copies[i]}"; done
  say "Backup saved: $out ($(du -h -- "$out" | cut -f1)). The newest $KEEP_BACKUPS are kept, and none older than $MAX_AGE_DAYS days."
}

# The back office first: it is a file on this server whatever STORAGE says.
office="$(read_setting "$ENV_FILE" OFFICE_DB_PATH)"
office="${office:-$DATA_DIR/office.db}"
if [ -f "$office" ] || [ -L "$office" ]; then copy_db office "$office"; fi

storage="$(read_setting "$ENV_FILE" STORAGE)"
if [ -n "$storage" ] && [ "${storage,,}" != sqlite ]; then
  delete_old
  say "STORAGE is '$storage', not sqlite: the games are not in a file on this server, so only the back office was copied."
  exit 0
fi

db="$(read_setting "$ENV_FILE" SQLITE_PATH)"
db="${db:-$DATA_DIR/life.db}"
if [ ! -f "$db" ] && [ ! -L "$db" ]; then
  delete_old
  say "No games database yet at $db: nothing to copy."
  exit 0
fi
copy_db life "$db"
delete_old
