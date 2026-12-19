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
#   DEST          where the copies go (default: ~/game-backups)
#   KNOWN_HOSTS   a known_hosts file that already holds the server's checked key (default: your own)
#   PORT          the server's SSH port (default: 22)
set -euo pipefail
umask 077

fail() { printf '%s\n' "$*" >&2; exit 1; }
[ $# = 1 ] && [[ "$1" =~ ^[A-Za-z0-9._-]+@[A-Za-z0-9.:-]+$ ]] || fail "Use: bash fetch-backup.sh root@YOUR_SERVER_IP"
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

# Runs on the server. It only reads.
remote='set -eu
cd /var/backups/game
life=$(ls -1 life-????-??-??.db.gz 2> /dev/null | tail -n 1)
office=$(ls -1 office-????-??-??.db.gz 2> /dev/null | tail -n 1)
[ -n "$life$office" ] || { echo "There is no backup on the server." >&2; exit 1; }
tar -cf - $life $office'
ssh "${options[@]}" "$1" "$remote" > "$work/copy.tar" || fail "Could not fetch the backup. Nothing was saved."

names="$(tar -tf "$work/copy.tar")" || fail "The copy arrived damaged. Nothing was saved."
limit="$(date -u -d '2 days ago' +%F)"
mkdir "$work/check"
tar -xf "$work/copy.tar" -C "$work/check"
day=""
for name in $names; do
  [[ "$name" =~ ^(life|office)-([0-9]{4}-[0-9]{2}-[0-9]{2})\.db\.gz$ ]] || fail "Unexpected file in the copy: $name"
  day="${BASH_REMATCH[2]}"
  [[ ! "$day" < "$limit" ]] || fail "The newest ${BASH_REMATCH[1]} backup on the server is from $day. The nightly backup has stopped: journalctl -u game-backup -n 20"
  gzip -t "$work/check/$name" || fail "$name is damaged. Nothing was saved."
done
[[ "$names" == *life-* ]] || printf 'Note: there is no games database in this backup, only the back office.\n' >&2

out="$DEST/game-$day.tar.gpg"
gpg --quiet --symmetric --cipher-algo AES256 --no-symkey-cache --output "$work/copy.gpg" "$work/copy.tar" || fail "Not encrypted, so nothing was saved."
mv -- "$work/copy.gpg" "$out"
printf 'Saved: %s\nIt holds: %s\n' "$out" "$(printf '%s' "$names" | tr '\n' ' ')"
