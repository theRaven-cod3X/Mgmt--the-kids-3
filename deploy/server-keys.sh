#!/bin/bash
# server-keys: who may log in to this server, and whose key approves a release for the DAO.
# The guide is deploy/SERVER-SAFETY.md. Run it as root, on the server, from a verified checkout.
#
#   bash deploy/server-keys.sh check                look only, change nothing
#   bash deploy/server-keys.sh keys-only            switch password logins off, for ten minutes at first
#   bash deploy/server-keys.sh keep                 a new login worked: leave them off
#   bash deploy/server-keys.sh undo                 passwords work again
#   bash deploy/server-keys.sh approver "ssh-ed25519 AAAA..."
#                                                   make this public key the only one that approves releases
#
# It never makes, asks for or prints a private key.

if [ -z "${BASH_VERSION:-}" ]; then echo "Please run this with bash." >&2; exit 1; fi
# The checks for keys and for sshd's settings are the ones the setup uses.
# shellcheck source=deploy/vps-setup.sh
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/vps-setup.sh"
trap - ERR

# Only the tests put something in front of these paths.
ROOT="${SERVER_KEYS_ROOT:-}"
LOGIN_KEYS="$ROOT/root/.ssh/authorized_keys"
LOGIN_RULES="$ROOT/etc/ssh/sshd_config.d/00-game-hardening.conf"
TRUST="$ROOT/etc/game"
SPARE_KEY="$ROOT/root/.ssh/pip_dao_approver" # the stand-in made when the server was set up
CHECK_TRUST="${CHECK_TRUST:-/usr/local/sbin/game-deploy}"
UNDO="game-login-undo"
MINUTES=10

reload_ssh() { systemctl reload ssh 2> /dev/null || systemctl reload sshd; }
settings() { mkdir -p "$ROOT/run/sshd"; sshd -T 2> /dev/null; }
passwords_off() {
  grep -qi '^passwordauthentication no$' <<< "$1" && grep -qi '^kbdinteractiveauthentication no$' <<< "$1" &&
    grep -Eqi '^permitrootlogin (without-password|prohibit-password|no)$' <<< "$1"
}
undo_planned() { systemctl is-active --quiet "$UNDO.timer"; }

# The SHA256 name of a public key, given as "type blob". Nothing when it is not a key.
fingerprint() { ssh-keygen -lf - <<< "$1" 2> /dev/null | awk 'NR == 1 {print $2}' || true; }
# The names of every key in a trust file ("role namespaces="git" type blob").
trusted() {
  local type blob
  while read -r _ _ type blob _; do [ -z "$blob" ] || fingerprint "$type $blob"; done < <(grep -v '^[[:space:]]*#' "$1" 2> /dev/null)
}
login_fingerprints() { ssh-keygen -lf "$LOGIN_KEYS" 2> /dev/null | awk '{print $2}' || true; }
spare_fingerprint() { [ ! -f "$SPARE_KEY.pub" ] || fingerprint "$(cut -d ' ' -f 1,2 "$SPARE_KEY.pub")"; }

check() {
  local now name spare
  now="$(settings)" || true
  if [ -z "$now" ]; then say "Login:     could not read sshd's settings"
  elif passwords_off "$now"; then
    if undo_planned; then say "Login:     keys only, but passwords come back by themselves unless you run: keep"
    else say "Login:     keys only"; fi
  else say "Login:     PASSWORDS STILL WORK"; fi
  say "           $(own_ssh_keys "$LOGIN_KEYS") login key(s) of your own on this server"
  spare="$(spare_fingerprint)"
  while read -r name; do
    if [ "$name" = "$spare" ]; then say "Approver:  THE STAND-IN KEY $name"; else say "Approver:  $name"; fi
  done < <(trusted "$TRUST/dao_approvers")
  if [ -e "$SPARE_KEY" ]; then say "           the stand-in's private half is still on this server"; fi
}

keys_only() {
  local now
  now="$(settings)" || die "Could not read sshd's settings. Nothing was changed."
  if passwords_off "$now"; then say "Passwords are already off."; return; fi
  if [ -e "$LOGIN_RULES" ] || [ -L "$LOGIN_RULES" ]; then die "$LOGIN_RULES exists and passwords still work. Look at it first. Nothing was changed."; fi
  [ "$(own_ssh_keys "$LOGIN_KEYS")" -ge 1 ] || die "Root has no login key of yours yet, so this would lock you out. Nothing was changed. See deploy/SERVER-SAFETY.md, step 2."
  root_key_login_enabled "$now" || die "sshd does not let root log in with a key alone. Nothing was changed."
  install -d -m 755 "$(dirname "$LOGIN_RULES")"
  cat > "$LOGIN_RULES" << 'EOF'
# Written by deploy/server-keys.sh: log in with an SSH key only, never with a password.
# To undo:  rm /etc/ssh/sshd_config.d/00-game-hardening.conf && systemctl reload ssh
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
EOF
  chmod 644 "$LOGIN_RULES"
  now="$(settings)" || now=""
  if ! sshd -t || ! passwords_off "$now" || ! root_key_login_enabled "$now"; then
    rm -f "$LOGIN_RULES"
    die "sshd does not take these settings, so they were removed again. Nothing was changed."
  fi
  # The way back is in place before the change: whoever is locked out only has to wait.
  if ! systemd-run --quiet --collect --unit="$UNDO" --on-active="${MINUTES}min" \
    /bin/sh -c "rm -f '$LOGIN_RULES'; systemctl reload ssh || systemctl reload sshd"; then
    rm -f "$LOGIN_RULES"
    die "Could not plan the way back, so nothing was changed."
  fi
  if ! reload_ssh; then
    rm -f "$LOGIN_RULES"
    systemctl stop "$UNDO.timer" || true
    die "sshd did not reload. The settings were removed again."
  fi
  say "Passwords are off for $MINUTES minutes."
  say "Now, WITHOUT closing this window, open a second one on your computer and log in."
  say "It worked?   bash deploy/server-keys.sh keep"
  say "It did not?  Do nothing. Passwords come back by themselves."
}

keep() {
  local now
  now="$(settings)" || now=""
  passwords_off "$now" || die "Passwords are on. Run keys-only first."
  if ! undo_planned; then say "Already kept: keys only."; return; fi
  systemctl stop "$UNDO.timer"
  say "Kept: this server takes keys only."
}

undo() {
  if undo_planned; then systemctl stop "$UNDO.timer"; fi
  [ -e "$LOGIN_RULES" ] || die "There is nothing to undo: $LOGIN_RULES does not exist."
  rm -f "$LOGIN_RULES"
  reload_ssh || die "The settings are gone, but sshd did not reload. Run: systemctl reload ssh"
  say "Undone. sshd uses the settings from before."
}

approver() {
  local type blob rest name file="$TRUST/dao_approvers" old
  [[ "$1" != *PRIVATE* ]] || die "That is a private key. It must never leave your computer. Make a new one, and give this only the line from the .pub file."
  read -r type blob rest <<< "$1"
  [[ "$type" =~ ^(ssh-ed25519|sk-ssh-ed25519@openssh\.com)$ && "$blob" =~ ^AAAA[A-Za-z0-9+/]+=*$ ]] ||
    die "Give the whole line from the .pub file. It starts with ssh-ed25519 AAAA."
  name="$(fingerprint "$type $blob")"
  [[ "$name" == SHA256:* ]] || die "That is not a complete public key."
  [ "$name" != "$(spare_fingerprint)" ] || die "That is the stand-in key itself. Make a new key on your own computer."
  ! trusted "$TRUST/allowed_signers" | grep -Fxq -- "$name" || die "This key signs the code. The one that approves a release must be another key."
  ! login_fingerprints | grep -Fxq -- "$name" || die "This key logs in to the server. The one that approves a release must be another key."
  if [ ! -f "$file" ] || [ -L "$file" ]; then die "$file is missing or a link."; fi

  old="$(mktemp "$TRUST/.dao_approvers.XXXXXX")"
  cp -p -- "$file" "$old"
  printf 'assembly namespaces="git" %s %s\n' "$type" "$blob" > "$file.new"
  chmod 600 "$file.new"
  mv -T -- "$file.new" "$file"
  if ! "$CHECK_TRUST" --check-trust; then
    mv -T -- "$old" "$file"
    die "The release tool does not accept the new list, so the old one is back."
  fi
  rm -f -- "$old"
  # Its private half was made on this server, so it must never approve anything.
  rm -f -- "$SPARE_KEY" "$SPARE_KEY.pub"
  say "The only key that approves a release is now $name"
  say "Compare it with:  ssh-keygen -lf ~/.ssh/dao_approver.pub   on your own computer."
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  [ "$(id -u)" = 0 ] || [ -n "$ROOT" ] || die "Run this as root, on the server."
  case "${1:-}:$#" in
    check:1) check ;;
    keys-only:1) keys_only ;;
    keep:1) keep ;;
    undo:1) undo ;;
    approver:2) approver "$2" ;;
    *) sed -n '2,13p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 2 ;;
  esac
fi
