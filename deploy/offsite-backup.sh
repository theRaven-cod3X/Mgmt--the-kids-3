#!/bin/bash
# offsite-backup: sends an encrypted copy of last night's backups to a storage place outside this server.
# The guide is deploy/SERVER-SAFETY.md. Run it as root, on the server.
#
#   bash deploy/offsite-backup.sh setup backup-key.asc sftp://NAME@HOST[:PORT]/FOLDER
#                                        FOLDER is inside the folder the storage opens in.
#                                        first time: prints this server's upload key and the storage's own key
#   HOST_KEY=SHA256:... bash deploy/offsite-backup.sh setup ...
#                                        after you compared the storage's key: tries it and starts every night
#   offsite-backup now | status | off
#
# backup-key.asc is the PUBLIC half of a key you made on your own computer. This server can lock a copy with
# it and cannot open one. Kids' postcards are in no backup. Copies older than 13 days are deleted from the
# storage at every run, because a player who erased their games must be gone from every copy after two weeks.
set -euo pipefail
umask 077

ROOT="${OFFSITE_ROOT:-}" # only the tests set this
HOME_DIR="$ROOT/etc/game/offsite"
CONF="$HOME_DIR/target"
STATE="$ROOT/var/lib/game-offsite"
GAME="$ROOT/var/backups/game"
WIKI="$ROOT/var/backups/community"
FORUM="$ROOT/var/discourse/shared/standalone/backups/default"
TOOL="$ROOT/usr/local/sbin/offsite-backup"
UNITS="$ROOT/etc/systemd/system"
KEEP_DAYS=13

say() { printf '%s\n' "$*"; }
fail() { printf '%s\n' "$*" >&2; exit 1; }
locked_gpg() { gpg --homedir "$HOME_DIR/gnupg" --batch --quiet --no-tty "$@"; }

parse() {
  [[ "$1" =~ ^sftp://([A-Za-z0-9._-]+)@([A-Za-z0-9.-]+)(:([0-9]{1,5}))?/([A-Za-z0-9._/-]+)$ ]] ||
    fail "The storage looks like sftp://NAME@HOST/FOLDER"
  NAME="${BASH_REMATCH[1]}" HOST="${BASH_REMATCH[2]}" PORT="${BASH_REMATCH[4]:-22}" FOLDER="${BASH_REMATCH[5]%/}"
  [[ "/$FOLDER/" != */../* && "$HOST" != -* && "$NAME" != -* && "$FOLDER" != -* ]] || fail "That address is not usable."
}

# Runs the commands on stdin at the storage. The first one that fails stops the rest.
storage() {
  sftp -q -b - -P "$PORT" -i "$HOME_DIR/upload" -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes \
    -o UserKnownHostsFile="$HOME_DIR/known_hosts" -o GlobalKnownHostsFile=/dev/null -o ConnectTimeout=20 "$NAME@$HOST"
}

setup() {
  local key="$1" target="$2" ids seen chosen
  parse "$target"
  [ -f "$key" ] || fail "There is no file $key."
  ! grep -q 'PRIVATE KEY' "$key" || fail "That file holds a PRIVATE key. Delete it from this server and export only the public half: gpg --armor --export"
  install -d -m 700 "$HOME_DIR" "$STATE"
  rm -rf -- "$HOME_DIR/gnupg"
  install -d -m 700 "$HOME_DIR/gnupg"
  locked_gpg --import "$key" 2> /dev/null || fail "$key is not a public key."
  ids="$(locked_gpg --with-colons --list-keys | awk -F: '$1 == "pub" {want = 1} $1 == "fpr" && want {print $10; want = 0}')"
  [[ "$ids" =~ ^[0-9A-F]{40,64}$ ]] || fail "$key must hold exactly one public key."
  printf 'test' | locked_gpg --trust-model always --recipient "$ids" --encrypt > /dev/null || fail "This key cannot encrypt. Make one as in the guide."
  [ -f "$HOME_DIR/upload" ] || ssh-keygen -q -t ed25519 -N '' -C game-backup-upload -f "$HOME_DIR/upload"

  seen="$(ssh-keyscan -T 15 -p "$PORT" "$HOST" 2> /dev/null)" || true
  [ -n "$seen" ] || fail "$HOST does not answer on port $PORT."
  if [ -z "${HOST_KEY:-}" ]; then
    say "1. Give the storage this server's upload key. It is a public key:"
    cat "$HOME_DIR/upload.pub"
    say
    say "2. The storage at $HOST shows these keys. Compare one with what your provider publishes:"
    ssh-keygen -lf - <<< "$seen" | awk '{print "   " $2, $NF}'
    say
    say "3. Run the same command again with that key in front:  HOST_KEY=SHA256:... "
    say "Nothing is sent yet."
    return
  fi
  chosen="$(while IFS= read -r line; do
    [ "$(ssh-keygen -lf - <<< "$line" 2> /dev/null | awk '{print $2}')" != "$HOST_KEY" ] || printf '%s\n' "$line"
  done <<< "$seen")"
  [ -n "$chosen" ] || fail "The storage does not show the key $HOST_KEY. Nothing is sent. Check the address, or ask your provider."
  printf '%s\n' "$chosen" > "$HOME_DIR/known_hosts"
  printf 'TARGET=%s\nRECIPIENT=%s\n' "$target" "$ids" > "$CONF"
  if ! printf 'cd "%s"\n' "$FOLDER" | storage > /dev/null 2>&1; then
    printf -- '-mkdir "%s"\ncd "%s"\n' "$FOLDER" "$FOLDER" | storage > /dev/null 2>&1 ||
      { rm -f "$CONF"; fail "The storage did not let this server in, or the folder $FOLDER cannot be made. Did you give it the upload key?"; }
  fi
  now
  install -m 755 "${BASH_SOURCE[0]}" "$TOOL"
  cat > "$UNITS/game-offsite.service" << 'EOF'
# Sends last night's backups, encrypted, to the storage in /etc/game/offsite. Written by deploy/offsite-backup.sh.
[Unit]
Description=Send an encrypted copy of the backups off this server
After=network-online.target game-backup.service community-backup.service
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/offsite-backup now
Nice=10
IOSchedulingClass=idle
PrivateTmp=true
EOF
  cat > "$UNITS/game-offsite.timer" << 'EOF'
# Every night, an hour after the backups are made. Written by deploy/offsite-backup.sh.
[Unit]
Description=Send an encrypted copy of the backups off this server every night

[Timer]
OnCalendar=*-*-* 04:40:00
RandomizedDelaySec=20min
Persistent=true

[Install]
WantedBy=timers.target
EOF
  chmod 644 "$UNITS/game-offsite.service" "$UNITS/game-offsite.timer"
  systemctl daemon-reload
  systemctl enable --quiet --now game-offsite.timer
  say "From now on a copy goes there every night."
}

read_target() {
  [ -f "$CONF" ] || fail "Not set up yet. See deploy/SERVER-SAFETY.md."
  parse "$(sed -n 's/^TARGET=//p' "$CONF")"
  RECIPIENT="$(sed -n 's/^RECIPIENT=//p' "$CONF")"
}

# The newest file of one kind. One that is more than two days old means its own backup has stopped. It is not
# sent: under a new date it would keep what a player erased for longer than two weeks.
newest() {
  local file
  file="$(find "$1" -maxdepth 1 -type f -name "$2" -printf '%T@ %p\n' 2> /dev/null | sort -n | tail -n 1 | cut -d ' ' -f 2-)" || true
  [ -n "$file" ] || return 0
  if [ -z "$(find "$file" -mmin -2880)" ]; then
    printf 'WARNING: the newest %s is more than two days old, so it was not sent. Its backup has stopped.\n' "$2" >&2
    LATE=1
    return 0
  fi
  FILES+=("${file#"$ROOT"/}")
}

now() {
  local day work name oldest list
  read_target
  FILES=() LATE=0
  newest "$GAME" 'life-*.db.gz'
  newest "$GAME" 'office-*.db.gz'
  newest "$WIKI" 'wiki-*.sqlite.gz'
  newest "$FORUM" '*.tar.gz'
  [ "${#FILES[@]}" -gt 0 ] || fail "There is no fresh backup on this server. Run game-backup first."
  day="$(date -u +%F)"
  name="game-$day.tar.gpg"
  work="$(mktemp -d "$STATE/send.XXXXXX")"
  # shellcheck disable=SC2064
  trap "rm -rf -- '$work'" EXIT
  # tar goes straight into gpg, so no second open copy is made.
  tar -C "$ROOT/" -cf - -- "${FILES[@]}" | locked_gpg --trust-model always --recipient "$RECIPIENT" --compress-algo none --encrypt > "$work/$name"
  # Under another name until it is whole, so a cut line never leaves half a copy that looks fine.
  printf 'cd "%s"\nput "%s" "%s.part"\n' "$FOLDER" "$work/$name" "$name" | storage > /dev/null ||
    fail "The copy did not arrive. Copies already there are untouched."
  printf 'cd "%s"\nrm "%s"\n' "$FOLDER" "$name" | storage > /dev/null 2>&1 || true # today's earlier copy, if any
  printf 'cd "%s"\nrename "%s.part" "%s"\n' "$FOLDER" "$name" "$name" | storage > /dev/null || fail "The copy arrived and could not get its name."
  oldest="$(date -u -d "$KEEP_DAYS days ago" +%F)"
  list="$(printf 'cd "%s"\nls -1\n' "$FOLDER" | storage | tr -d '\r')" || fail "Sent, but the list of old copies could not be read."
  grep -Fxq -- "$name" <<< "$list" || fail "The storage does not list the copy that was just sent."
  while IFS= read -r file; do
    [[ "$file" =~ ^game-([0-9]{4}-[0-9]{2}-[0-9]{2})\.tar\.gpg(\.part)?$ && "${BASH_REMATCH[1]}" < "$oldest" ]] || continue
    printf 'cd "%s"\nrm "%s"\n' "$FOLDER" "$file" | storage > /dev/null || fail "Sent, but $file is too old and could not be deleted. Delete it by hand."
  done <<< "$list"
  printf '%s %s\n' "$(date -u +%FT%H:%MZ)" "$(stat -c %s "$work/$name")" > "$STATE/last"
  say "Sent: $name, $(du -h "$work/$name" | cut -f 1), locked for ${RECIPIENT: -16}. It holds:"
  printf '  %s\n' "${FILES[@]##*/}"
  rm -rf -- "$work"
  trap - EXIT
  [ "$LATE" = 0 ] || fail "Sent, with the warning above."
}

status() {
  local at size
  read_target
  say "To:    $HOST, folder $FOLDER"
  if read -r at size < "$STATE/last" 2> /dev/null; then say "Last:  $at, $((size / 1024)) KB"; else say "Last:  never"; fi
  if systemctl is-enabled --quiet game-offsite.timer; then say "Every night: yes"; else say "Every night: NO"; fi
}

off() {
  systemctl disable --quiet --now game-offsite.timer || true
  rm -f -- "$UNITS/game-offsite.service" "$UNITS/game-offsite.timer" "$TOOL"
  systemctl daemon-reload
  say "No more copies are sent. The ones already at the storage stay there: delete them there within two weeks."
}

[ "$(id -u)" = 0 ] || [ -n "$ROOT" ] || fail "Run this as root, on the server."
case "${1:-}:$#" in
  setup:3) setup "$2" "$3" ;;
  now:1) now ;;
  status:1) status ;;
  off:1) off ;;
  *) sed -n '2,15p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
