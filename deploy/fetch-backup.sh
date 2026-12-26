#!/bin/bash
# fetch-backup: brings the newest nightly copies of the two databases to your own computer, encrypted.
#
# Run it on YOUR computer, never on the server:
#   bash deploy/fetch-backup.sh root@YOUR_SERVER_IP
# It uses your own login to the server and asks for a passphrase to encrypt the copy. It stores neither.
# It changes nothing on the server. It fails when the newest copy there is more than two days old, so it also
# tells you when the nightly backup has stopped.
#
# To open a copy again:  gpg -d game-2026-12-20.tar.gpg | tar -x
#
# Settings:
#   PIP_FETCH_STORAGE  sqlite (both files required) or firestore (office only)
#   DEST          where the copies go (default: ~/game-backups)
#   KNOWN_HOSTS   a known_hosts file that already holds the server's checked key (default: your own)
#   PORT          the server's SSH port (default: 22)
set -euo pipefail
umask 077

fail() { printf '%s\n' "$*" >&2; exit 1; }
[[ $# == 1 && "$1" =~ ^[A-Za-z0-9._-]+@[A-Za-z0-9.:-]+$ ]] || fail "Use: bash fetch-backup.sh root@YOUR_SERVER_IP"
storage="${PIP_FETCH_STORAGE:-sqlite}"
case "$storage" in sqlite|firestore) ;; *) fail "Unknown storage mode." ;; esac
DEST="${DEST:-$HOME/game-backups}"
PORT="${PORT:-22}"
MAX_AGE_DAYS=14 # a player who erased their games must be gone from every copy after two weeks

command -v gpg > /dev/null || fail "gpg is not installed on this computer."
options=(-T -p "$PORT" -o StrictHostKeyChecking=yes -o ForwardAgent=no -o ClearAllForwardings=yes)
[ -z "${KNOWN_HOSTS:-}" ] || options+=(-o "UserKnownHostsFile=$KNOWN_HOSTS")

mkdir -p "$DEST"
chmod 700 "$DEST"
# Old copies go first, so they go even when the server cannot be reached.
find "$DEST" -maxdepth 1 -type f -name 'game-????-??-??.tar.gpg' -mtime "+$((MAX_AGE_DAYS - 1))" -delete

# The unencrypted copy lives in memory where the computer has such a place, and only for a moment.
work="$(mktemp -d -p "${XDG_RUNTIME_DIR:-${TMPDIR:-/tmp}}" game-backup.XXXXXXXX)"
trap 'rm -rf -- "$work"' EXIT

# The single-quoted commands expand on the server. Only the validated storage mode is local.
# shellcheck disable=SC2016
remote="storage=$storage
"'set -eu
cd /var/backups/game
exec 9<.
flock -s -w 20 9 || { echo "Backup in progress. Try again later." >&2; exit 1; }
life=$(ls -1 life-????-??-??.db.gz 2> /dev/null | tail -n 1)
office=$(ls -1 office-????-??-??.db.gz 2> /dev/null | tail -n 1)
[ "$storage" = sqlite ] || life=""
[ -n "$life$office" ] || { echo "There is no backup on the server." >&2; exit 1; }
day=""
limit=$(date -u -d "2 days ago" +%F)
today=$(date -u +%F)
for f in "$life" "$office"; do
  [ -n "$f" ] || continue
  [ -f "$f" ] && [ ! -L "$f" ] && [ -s "$f" ] || { echo "Invalid archive." >&2; exit 1; }
  stamp=${f#*-}
  stamp=${stamp%.db.gz}
  case "$stamp" in [0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]) ;; *) echo "Invalid backup date." >&2; exit 1 ;; esac
  [ "$stamp" = "$(date -u -d "$stamp" +%F)" ] && [ "$stamp" != "" ] || { echo "Invalid backup date." >&2; exit 1; }
  [ "$stamp" = "$(printf "%s\n" "$stamp" "$today" | sort | head -n 1)" ] || { echo "Invalid backup date." >&2; exit 1; }
  [ "$stamp" = "$(printf "%s\n" "$stamp" "$limit" | sort | tail -n 1)" ] || { echo "The nightly backup has stopped." >&2; exit 1; }
  [ -z "$day" ] || [ "$day" = "$stamp" ] || { echo "Backup dates differ." >&2; exit 1; }
  day="$stamp"
  gzip -t -- "$f" || { echo "The backup is damaged." >&2; exit 1; }
done
[ -n "$office" ] || { echo "Required office backup missing." >&2; exit 1; }
[ "$storage" = firestore ] || [ -n "$life" ] || { echo "Required games backup missing." >&2; exit 1; }
marker="pair-$day.sha256"
[ -f "$marker" ] && [ ! -L "$marker" ] || { echo "Missing completed backup manifest." >&2; exit 1; }
expected=$(sha256sum -- "$office" ${life:+"$life"})
[ "$expected" = "$(cat -- "$marker")" ] || { echo "Backup manifest mismatch. Pair incomplete." >&2; exit 1; }
tar -cf - -- ${life:+"$life"} "$office"'
# Pass the fixed read-only command as one SSH argument. It contains no archive names from the client.
# shellcheck disable=SC2029
ssh "${options[@]}" "$1" "$remote" > "$work/copy.tar" || fail "Could not fetch the backup. Nothing was saved."

names="$(tar -tf "$work/copy.tar")" || fail "The copy arrived damaged. Nothing was saved."
limit="$(date -u -d '2 days ago' +%F)"
today="$(date -u +%F)"
day=""
have_life=0
have_office=0
while IFS= read -r name; do
  [[ "$name" =~ ^(life|office)-([0-9]{4}-[0-9]{2}-[0-9]{2})\.db\.gz$ ]] || fail "Unexpected file in the backup."
  kind="${BASH_REMATCH[1]}"
  stamp="${BASH_REMATCH[2]}"
  [[ "$stamp" == "$(date -u -d "$stamp" +%F)" && ! "$stamp" > "$today" ]] || fail "Invalid backup date."
  [[ ! "$stamp" < "$limit" ]] || fail "The newest $kind backup on the server is from $stamp. The nightly backup has stopped: journalctl -u game-backup -n 20"
  [[ -z "$day" || "$stamp" == "$day" ]] || fail "Backup dates differ. Nothing was saved."
  day="$stamp"
  case "$kind" in
    life) [ "$have_life" = 0 ] || fail "Duplicate archive."; have_life=1 ;;
    office) [ "$have_office" = 0 ] || fail "Duplicate archive."; have_office=1 ;;
  esac
  tar -xOf "$work/copy.tar" -- "$name" | gzip -t || fail "$name is damaged. Nothing was saved."
done <<< "$names"
[ "$have_office" = 1 ] || fail "Required office backup missing. Nothing was saved."
if [ "$storage" = sqlite ]; then
  [ "$have_life" = 1 ] || fail "Required games backup missing. Nothing was saved."
else
  [ "$have_life" = 0 ] || fail "Unexpected games backup in Firestore mode."
  printf 'Only the office database is included. Firestore recovery is separate.\n' >&2
fi

out="$DEST/game-$day.tar.gpg"
gpg --quiet --symmetric --cipher-algo AES256 --no-symkey-cache --output "$work/copy.gpg" "$work/copy.tar" || fail "Not encrypted, so nothing was saved."
mv -- "$work/copy.gpg" "$out"
printf 'Saved: %s\nIt holds: %s\n' "$out" "$(printf '%s' "$names" | tr '\n' ' ')"
