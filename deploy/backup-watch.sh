#!/bin/bash
# backup-watch: looks at every backup once a day and says so when one is missing, too old or broken.
# The guide is deploy/SERVER-SAFETY.md. Run it as root, on the server.
#
#   bash deploy/backup-watch.sh setup           looks every morning, and shows a problem when you log in
#   bash deploy/backup-watch.sh setup https://CHECK-IN-ADDRESS
#                                               also tells a check-in service, which mails you when a day is missed
#   backup-watch now | status | off
#
# With an address, the server only opens it: the address alone when all is well, the address with /fail when not.
# No name, no file name and no reason is sent. A server that is down opens nothing, and that silence is the alarm.
set -euo pipefail
umask 077

ROOT="${WATCH_ROOT:-}" # only the tests set this
CONF="$ROOT/etc/game/backup-watch"
STATE="$ROOT/var/lib/game-backup-watch"
ENV_FILE="$ROOT/etc/game/game.env"
TOOL="$ROOT/usr/local/sbin/backup-watch"
UNITS="$ROOT/etc/systemd/system"
LOGIN="$ROOT/etc/update-motd.d/99-backup-watch"
MAX_AGE_MIN=2160 # a day and a half: one missed night is a problem the next morning
PROBLEMS=()

say() { printf '%s\n' "$*"; }
fail() { printf '%s\n' "$*" >&2; exit 1; }

# One setting from the game's file of KEY=VALUE lines, without running the file as a script.
setting() {
  [ -r "$ENV_FILE" ] || return 0
  sed -n "s/^[[:space:]]*$1=//p" "$ENV_FILE" | tail -n 1 | tr -d "\"'\r" | sed 's/[[:space:]]*$//'
}

# The newest file of one kind must be fresh, not empty, and a whole gzip file.
look() {
  local what="$1" dir="$2" pattern="$3" file
  file="$(find "$dir" -maxdepth 1 -type f -name "$pattern" -printf '%T@ %p\n' 2> /dev/null | sort -n | tail -n 1 | cut -d ' ' -f 2-)" || true
  if [ -z "$file" ]; then PROBLEMS+=("$what: there is no backup at all.")
  elif [ -z "$(find "$file" -mmin "-$MAX_AGE_MIN")" ]; then PROBLEMS+=("$what: the newest backup is from $(date -u -r "$file" +%F). The nightly backup has stopped.")
  elif ! gzip -t -- "$file" 2> /dev/null; then PROBLEMS+=("$what: the newest backup, ${file##*/}, is damaged.")
  fi
}

check() {
  local storage office life at age
  office="$(setting OFFICE_DB_PATH)" life="$(setting SQLITE_PATH)" storage="$(setting STORAGE)"
  if [ -e "$ROOT${office:-/var/lib/game/office.db}" ]; then look "Back office" "$ROOT/var/backups/game" 'office-*.db.gz'; fi
  if [ -z "$storage" ] || [ "${storage,,}" = sqlite ]; then
    if [ -e "$ROOT${life:-/var/lib/game/life.db}" ]; then look "Games" "$ROOT/var/backups/game" 'life-*.db.gz'
    else PROBLEMS+=("Games: the database is not where the settings say."); fi
  fi
  if [ -n "$(find "$ROOT/var/lib/wiki/data" -maxdepth 1 -name '*.sqlite' 2> /dev/null | head -n 1)" ]; then
    look "Wiki" "$ROOT/var/backups/community" '*.sqlite.gz'
  fi
  if [ -d "$ROOT/var/discourse/shared/standalone" ]; then look "Forum" "$ROOT/var/discourse/shared/standalone/backups/default" '*.tar.gz'; fi
  if [ -f "$ROOT/etc/game/offsite/target" ]; then
    at="$(cut -d ' ' -f 1 "$ROOT/var/lib/game-offsite/last" 2> /dev/null)" || at=""
    age="$(date -u -d "${at:-1970-01-01}" +%s 2> /dev/null)" || age=0
    if [ "$age" -lt "$(($(date -u +%s) - MAX_AGE_MIN * 60))" ]; then
      PROBLEMS+=("Copy outside the server: the last one arrived ${at:-never}. See: journalctl -u game-offsite -n 20")
    fi
  fi
}

# Opens the check-in address. It goes in on stdin, so it is in no list of running programs.
check_in() {
  local url
  [ -s "$CONF" ] || return 0
  url="$(cat "$CONF")"
  printf 'url = "%s"\n' "$url$1" | curl --config - --silent --show-error --fail --proto '=https' --max-time 20 --retry 3 --output /dev/null
}

now() {
  local result=0
  check
  install -d -m 755 "$STATE"
  if [ "${#PROBLEMS[@]}" -gt 0 ]; then
    result=1
    printf '%s\n' "${PROBLEMS[@]}" > "$STATE/problems"
    printf 'PROBLEM  %s\n' "${PROBLEMS[@]}" >&2
    check_in /fail || say "The check-in address did not answer." >&2
  else
    rm -f -- "$STATE/problems"
    say "Every backup is there, fresh and whole."
    check_in "" || { result=1; printf 'The check-in address did not answer, so nobody would be told of a problem.\n' | tee "$STATE/problems" >&2; }
  fi
  date -u +%FT%H:%MZ > "$STATE/last"
  return "$result"
}

setup() {
  local url="${1:-}"
  [ -z "$url" ] || [[ "$url" =~ ^https://[A-Za-z0-9.-]+(:[0-9]{1,5})?/[A-Za-z0-9._~/-]+$ ]] || fail "The address looks like https://HOST/SOMETHING, without ? or #."
  [ -z "$url" ] || command -v curl > /dev/null || fail "curl is not installed: apt-get install curl"
  install -d -m 755 "$STATE"
  if [ -n "$url" ]; then printf '%s' "${url%/}" > "$CONF"; else rm -f -- "$CONF"; fi
  install -m 755 "${BASH_SOURCE[0]}" "$TOOL"
  cat > "$UNITS/backup-watch.service" << 'EOF'
# Looks at the backups once. Written by deploy/backup-watch.sh.
[Unit]
Description=Check that every backup is there, fresh and whole
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/backup-watch now
Nice=10
EOF
  cat > "$UNITS/backup-watch.timer" << 'EOF'
# Every morning, after the night's backups and the copy outside. Written by deploy/backup-watch.sh.
[Unit]
Description=Check every morning that the backups worked

[Timer]
OnCalendar=*-*-* 06:30:00
Persistent=true

[Install]
WantedBy=timers.target
EOF
  chmod 644 "$UNITS/backup-watch.service" "$UNITS/backup-watch.timer"
  if [ -d "${LOGIN%/*}" ]; then
    printf '#!/bin/sh\n# Shows a backup problem at login. Written by deploy/backup-watch.sh.\nexec /usr/local/sbin/backup-watch login\n' > "$LOGIN"
    chmod 755 "$LOGIN"
  fi
  systemctl daemon-reload
  systemctl enable --quiet --now backup-watch.timer
  say "From now on the backups are checked every morning at 06:30, the server's time."
  [ -n "$url" ] || say "No check-in address: a problem is shown only when you log in here."
  now
}

# What a login shows: nothing when all is well.
login() {
  if [ -s "$STATE/problems" ]; then
    say "*** BACKUP PROBLEM"
    sed 's/^/    /' "$STATE/problems"
  elif [ -z "$(find "$STATE/last" -mmin "-$MAX_AGE_MIN" 2> /dev/null)" ]; then
    say "*** BACKUP PROBLEM: the morning check itself has stopped. Run: backup-watch now"
  fi
}

status() {
  say "Last check:     $(cat "$STATE/last" 2> /dev/null || echo never)"
  if [ -s "$CONF" ]; then say "Check-in:       yes, $(cut -d / -f 3 "$CONF")"; else say "Check-in:       no, only shown at login"; fi
  if systemctl is-enabled --quiet backup-watch.timer; then say "Every morning:  yes"; else say "Every morning:  NO"; fi
  if [ -s "$STATE/problems" ]; then say "Problems:"; sed 's/^/  /' "$STATE/problems"; else say "Problems:       none"; fi
}

off() {
  systemctl disable --quiet --now backup-watch.timer || true
  rm -f -- "$UNITS/backup-watch.service" "$UNITS/backup-watch.timer" "$TOOL" "$LOGIN" "$CONF" "$STATE/problems" "$STATE/last"
  systemctl daemon-reload
  say "The backups are no longer checked. If you used a check-in service, pause it there, or it will mail you."
}

[ "$(id -u)" = 0 ] || [ -n "$ROOT" ] || fail "Run this as root, on the server."
case "${1:-}:$#" in
  setup:1) setup ;;
  setup:2) setup "$2" ;;
  now:1) now ;;
  login:1) login ;;
  status:1) status ;;
  off:1) off ;;
  *) sed -n '2,13p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
