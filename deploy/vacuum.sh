#!/bin/bash
# vacuum: once, on the VPS, as root: rewrites the game's two databases so that rows erased before secure_delete was
# turned on (16 Dec 2026) are really gone from the files. SQLite leaves deleted rows in free pages until a VACUUM.
#
#   sudo bash deploy/vacuum.sh          stops the game, makes a fresh backup, VACUUMs life.db and office.db,
#                                       checks them, starts the game again (about a minute of downtime)
#   sudo bash deploy/vacuum.sh --check  only says how much free space each file holds; changes nothing
#
# The daily backups made before this still hold the old rows. They are deleted after 14 days (game-backup.sh), so
# two weeks after this run nothing erased remains anywhere. The fresh backup made here still holds the old rows: it
# is the safety copy in case the VACUUM goes wrong, and it ages out the same way.
set -euo pipefail
umask 077

ENV_FILE="${ENV_FILE:-/etc/game/game.env}"
DATA_DIR="${DATA_DIR:-/var/lib/game}"
SQLITE3="${SQLITE3:-sqlite3}"
SERVICE="${SERVICE:-game}"
SYSTEMCTL="${SYSTEMCTL:-systemctl}"
BACKUP="${BACKUP:-/usr/local/sbin/game-backup}"

say() { printf '%s\n' "$*"; }
fail() { printf 'STOP: %s\n' "$*" >&2; exit 1; }

read_setting() { # KEY=VALUE without running the file (as in game-backup.sh)
  local file="$1" key="$2" line value=""
  [ -r "$file" ] || return 0
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line#"${line%%[![:space:]]*}"}"
    case "$line" in "$key="*) value="${line#*=}" ;; esac
  done < "$file"
  value="${value%$'\r'}"; value="${value#\"}"; value="${value%\"}"; value="${value#\'}"; value="${value%\'}"
  printf '%s' "$value"
}

command -v "$SQLITE3" >/dev/null 2>&1 || fail "sqlite3 is not installed: apt-get install sqlite3"
check_only=0
[ "${1:-}" = --check ] && check_only=1

dbs=()
office="$(read_setting "$ENV_FILE" OFFICE_DB_PATH)"; office="${office:-$DATA_DIR/office.db}"
[ -f "$office" ] && dbs+=("$office")
storage="$(read_setting "$ENV_FILE" STORAGE)"
if [ -z "$storage" ] || [ "${storage,,}" = sqlite ]; then
  life="$(read_setting "$ENV_FILE" SQLITE_PATH)"; life="${life:-$DATA_DIR/life.db}"
  [ -f "$life" ] && dbs+=("$life")
fi
[ ${#dbs[@]} -gt 0 ] || { say "No database file found; nothing to do."; exit 0; }

free_pages() { "$SQLITE3" -readonly "$1" 'PRAGMA freelist_count;' 2>/dev/null || echo '?'; }
for db in "${dbs[@]}"; do say "$db: $(du -h -- "$db" | cut -f1), $(free_pages "$db") free page(s)"; done
[ "$check_only" = 0 ] || exit 0

[ "$(id -u)" = 0 ] || [ -n "${VACUUM_TEST:-}" ] || fail "run this as root (sudo)."
if [ -x "$BACKUP" ]; then "$BACKUP"; else say "No $BACKUP here: no fresh backup made (the nightly ones are in /var/backups/game)."; fi

restart() { "$SYSTEMCTL" start "$SERVICE" || say "Could not start $SERVICE: start it by hand ($SYSTEMCTL start $SERVICE)."; }
"$SYSTEMCTL" stop "$SERVICE"
trap restart EXIT
for db in "${dbs[@]}"; do
  [ -L "$db" ] && fail "$db is a link, not a file."
  "$SQLITE3" "$db" '.timeout 10000' 'PRAGMA secure_delete = ON;' 'PRAGMA wal_checkpoint(TRUNCATE);' 'VACUUM;' >/dev/null
  result="$("$SQLITE3" -readonly "$db" 'PRAGMA integrity_check;')"
  [ "$result" = ok ] || fail "integrity_check on $db says: $result. The backup from a minute ago is in /var/backups/game."
  say "$db: VACUUM done, integrity ok, $(du -h -- "$db" | cut -f1), $(free_pages "$db") free page(s)"
done
say "Done. The game starts again now. Backups older than today still hold old rows until they age out (14 days)."
