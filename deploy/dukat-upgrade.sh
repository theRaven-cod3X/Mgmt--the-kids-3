#!/bin/bash
# Takes your practice chain to the version that came with this script: test coins only, no administrator password.
# It finds out what comes next, says at what time, and does it. Stop it whenever you like and run it again.
#
#   bash dukat-upgrade.sh            go on from where it stands, to the end
#   bash dukat-upgrade.sh status     look only: what comes next, and when
#
# New code takes two votes of the members, and two thirds of the votes each time. dukat-wallet asks you for the
# passphrase itself, once, and says before that what it will sign. This script does not see the passphrase.
# Then the chain stops by itself, and dukat-laptop and dukat-machines, which this script calls, start the new program.

if [ -z "${BASH_VERSION:-}" ]; then echo "Please run this with bash." >&2; exit 1; fi
set -Eeuo pipefail
umask 077

SELF="$(realpath "${BASH_SOURCE[0]}")"
HERE="$(dirname "$SELF")"
SOURCE="$HERE/../tools/dukat-chain"
LAPTOP="$HOME/.local/share/dukat-laptop"
MACHINES="$HOME/.local/share/dukat-machines"
NEEDED=2048 # MB of free memory

say() { printf '%s\n' "$*"; }
die() { printf '\nSTOPPED: %s\n' "$*" >&2; exit 1; }
trap 'printf "\nSTOPPED at line %s. Run the same command again to go on.\n" "$LINENO" >&2' ERR
[ "$(id -u)" != 0 ] || die "Run this as yourself, without sudo."

# Neither keeps this script's lock (9) for something that it starts.
laptop() { bash "$HERE/dukat-laptop.sh" "$@" 9>&-; }
machines() { if compgen -G "$MACHINES/machine-*/card.json" > /dev/null; then bash "$HERE/dukat-machines.sh" "$@" 9>&-; fi; }
runs() { cat "$LAPTOP/chain/program.sha256"; } # the program this computer's chain runs

wallet() {
  local at
  for at in "$HERE/dukat-wallet" "$HERE/../bin/dukat-wallet" "$HOME/.local/opt/dukat-desktop/lib/Dukat/bin/dukat-wallet" /usr/lib/Dukat/bin/dukat-wallet "$(command -v dukat-wallet || true)"; do
    if [ -n "$at" ] && [ -x "$at" ] && "$at" new-version --help > /dev/null 2>&1; then printf %s "$at"; return; fi
  done
  die "dukat-wallet is missing, or too old for this. Use the one that came with this script."
}

# stopped tells whether the chain has reached the block of a version that it does not run yet.
stopped() {
  [ -f "$LAPTOP/chain/data/upgrade-info.json" ] || return 1
  python3 -I -c '
import json, os, sys
home = sys.argv[1]
plan = json.load(open(home + "/data/upgrade-info.json"))
kept = open(home + "/kept-version").read().strip() if os.path.exists(home + "/kept-version") else ""
sys.exit(plan["info"] == open(home + "/program.sha256").read().strip() or str(plan["height"]) == kept)' "$LAPTOP/chain"
}

# behind names the machines that do not run this computer's program yet.
behind() {
  local at
  for at in "$MACHINES"/machine-*/; do
    if [ -f "$at/card.json" ] && [ "$(cat "$at/program.sha256")" != "$(runs)" ]; then basename "$at"; fi
  done
}

# new_program prints the version and the checksum of the program that came with this script.
new_program() {
  local name program="$LAPTOP/new-program/dukatd"
  name="$(env -i PATH=/usr/bin:/bin HOME="$LAPTOP/new-program" "$program" workshop versions --home "$LAPTOP/new-program/home" | tail -n 1)"
  rm -rf "$LAPTOP/new-program/home"
  printf '%s\n' "$name"
}

mb_free() { printf %s $(($(awk '/^MemAvailable/ {print $2}' /proc/meminfo) / 1024)); }

# room waits for the memory that dukat-laptop asks for before it starts a node (check). The stopped chain can wait.
room() {
  local free said=0
  while free="$(mb_free)"; [ "$free" -lt "$NEEDED" ]; do
    if [ "$said" = 0 ]; then say "Only $free MB of memory are free, and the new program needs $NEEDED MB to start. Close some other programs. This goes on by itself then."; said=1; fi
    sleep 5
  done
}

finish() {
  local left name
  for _ in $(seq 1 30); do
    machines upgrade
    left="$(behind)"
    if [ -z "$left" ]; then break; fi
    for name in $left; do
      # One that stood still has to follow the chain to that block with its old program first.
      if ! systemctl --user is-active --quiet "dukat-$name.service"; then machines start "$name"; fi
    done
    say "Not on the new version yet: ${left//$'\n'/, }. Looking again in 10 seconds."
    sleep 10
  done
  [ -z "$left" ] || die "Not on the new version yet: ${left//$'\n'/, }. The chain goes on if the others hold more than two thirds of the stake. Run this again to bring the rest along."
  # The new program is there. Whether every node also makes blocks with it shows a moment later.
  for _ in $(seq 1 12); do
    sleep 10
    left="$(machines status | grep -E "stops again|stands still|waits for the chain|does not answer|still fetches|The chain waits until" || true)"
    if [ -z "$left" ]; then break; fi
  done
  say
  laptop status
  machines status
  say
  [ -z "$left" ] || die "The new version is in place, but not every node is well yet. The lines above say which. Look again in a few minutes: bash $SELF"
  say "Everything here runs the new version."
}

go_on() {
  local want name tool
  want="$(cut -d ' ' -f 1 "$SOURCE/dukatd.sha256")"
  if [ "$(runs)" != "$want" ]; then
    if ! stopped; then
      laptop upgrade > "$LAPTOP/upgrade.log" || { cat "$LAPTOP/upgrade.log"; die "Nothing was changed."; }
      name="$(new_program)"
      tool="$(wallet)"
      if [ "$(mb_free)" -lt "$NEEDED" ]; then say "Only $(mb_free) MB of memory are free. The switch at the end needs $NEEDED MB, so close some other programs before then."; fi
      "$tool" new-version "$name" "$want"
      say "Waiting for that block."
      while ! stopped; do
        if ! systemctl --user is-active --quiet dukat-laptop.service; then die "The chain on this computer does not run. Start it and run this again: dukat-laptop start"; fi
        sleep 3
      done
    fi
    say "The chain has stopped for the new version. Nothing is lost while it waits."
    room
    laptop upgrade
  fi
  finish
}

look() {
  local want name tool
  want="$(cut -d ' ' -f 1 "$SOURCE/dukatd.sha256")"
  if [ "$(runs)" = "$want" ]; then
    if [ -z "$(behind)" ]; then say "Everything here runs this version already."; else say "This computer runs the new version. To bring the machines along: bash $SELF"; fi
  elif stopped; then
    say "The chain has stopped for a new version and waits. To go on: bash $SELF"
  else
    laptop upgrade > "$LAPTOP/upgrade.log" || { cat "$LAPTOP/upgrade.log"; die "Nothing was changed."; }
    name="$(new_program)"
    tool="$(wallet)"
    "$tool" new-version "$name" "$want" --look
    say
    say "To go on: bash $SELF"
  fi
}

[ -f "$SOURCE/dukatd.sha256" ] && [ -f "$HERE/dukat-laptop.sh" ] && [ -f "$HERE/dukat-machines.sh" ] || die "Some files are missing beside this script. Use the whole folder it came in."
[ -f "$LAPTOP/chain/program.sha256" ] || die "There is no practice chain on this computer."
case "${1:-}:$#" in
  :0)
    # A computer that falls asleep would miss a vote. While this runs, it stays awake.
    if [ -z "${DUKAT_AWAKE:-}" ] && systemd-inhibit --what=idle:sleep --who=Dukat --why="a vote is open" true 2> /dev/null; then
      DUKAT_AWAKE=1 exec systemd-inhibit --what=idle:sleep --who=Dukat --why="a vote is open" bash "$SELF"
    fi
    # Two of these at the same time would take the program from under each other.
    exec 9> "$LAPTOP/upgrade.lock"
    flock -n 9 || die "This runs in another window already. Go on there."
    go_on
    ;;
  status:1) look ;;
  *) sed -n '2,10p' "$SELF" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
