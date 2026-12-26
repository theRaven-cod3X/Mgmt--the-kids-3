#!/bin/bash
# Begins a new practice chain with the version that came with this script: test coins only, no administrator password.
# The chain that runs now is put aside whole. The same wallets are members of the new one, and this computer's validator
# signs from the first block, so nobody has to vote. It is the only one that signs: machines that signed the old chain
# mine for the new one instead (dukat-miners.sh). It takes a few minutes.
#
#   bash dukat-fresh.sh            say what is lost and what stays, ask, and begin
#
# If anything fails before the new chain makes blocks, the old one comes back as it was. After that its keys are put
# away, so it cannot sign again. This script needs no passphrase and never touches a wallet.

if [ -z "${BASH_VERSION:-}" ]; then echo "Please run this with bash." >&2; exit 1; fi
set -Eeuo pipefail
umask 077

HERE="$(dirname "$(realpath "${BASH_SOURCE[0]}")")"
SOURCE="$HERE/../tools/dukat-chain"
LAPTOP="$HOME/.local/share/dukat-laptop"
MACHINES="$HOME/.local/share/dukat-machines"
MINERS="$HOME/.local/share/dukat-miners"
BEGUN="$LAPTOP/fresh-from" # where the old chain lies while the new one does not stand yet
LOG="$LAPTOP/fresh.log"
NEEDED=2048 # MB of free memory
DISK=21     # GB. dukat-laptop starts no node with less than 20, and the new chain takes a part of one
MOST=50     # members without a validator in a first block

say() { printf '%s\n' "$*"; }
die() { printf '\nSTOPPED: %s\n' "$*" >&2; exit 1; }
[ "$(id -u)" != 0 ] || die "Run this as yourself, without sudo."

exec 3>&1 4>&2 # the window, also where a step writes into the log

# Neither keeps this script's lock (9) for something that it starts.
laptop() { bash "$HERE/dukat-laptop.sh" "$@" 3>&- 4>&- 9>&-; }
machines() { bash "$HERE/dukat-machines.sh" "$@" 3>&- 4>&- 9>&-; }
miners() { bash "$HERE/dukat-miners.sh" "$@" 3>&- 4>&- 9>&-; }
have_machines() { compgen -G "$1/machine-*/card.json" > /dev/null; }
field() { python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))[sys.argv[2]])' "$1" "$2"; }
gb_free() { printf %s $(($(df --output=avail -k "$HOME" | tail -n 1) / 1048576)); }
mb_free() { printf %s $(($(awk '/^MemAvailable/ {print $2}' /proc/meminfo) / 1024)); }

stop_all() {
  local at
  for at in "$MACHINES"/machine-*/; do
    if [ -d "$at" ]; then systemctl --user stop "dukat-$(basename "$at").service" 2> /dev/null || true; fi
  done
  laptop stop > /dev/null
}

start_all() {
  local pid
  # The first node looks for free memory and ports before it starts, so it goes first. Alone it makes no block.
  laptop start > "$LOG" 2>&1 &
  pid=$!
  if have_machines "$MACHINES"; then
    for _ in $(seq 1 30); do
      if systemctl --user is-active --quiet dukat-laptop.service || ! kill -0 "$pid" 2> /dev/null; then break; fi
      sleep 1
    done
    machines start >> "$LOG" 2>&1 || { wait "$pid" || true; return 1; }
  fi
  wait "$pid"
}

height() {
  python3 -I -c '
import json, urllib.request
door = urllib.request.build_opener(urllib.request.ProxyHandler({}))
print(json.load(door.open("http://127.0.0.1:26657/status", timeout=5))["result"]["sync_info"]["latest_block_height"])' 2> /dev/null || printf 0
}

# back undoes everything as long as the old chain lies where BEGUN says. What it deletes was made by this script a
# moment ago, and is never the only copy of anything.
back() {
  local old at name
  [ -f "$BEGUN" ] || return 0
  old="$(cat "$BEGUN")"
  say "Putting the old chain back."
  stop_all
  if [ -e "$old/next" ]; then mv "$old/next" "$LAPTOP/next"; fi
  if [ -d "$old/chain" ]; then rm -rf "$LAPTOP/chain"; mv "$old/chain" "$LAPTOP/chain"; fi
  if [ -f "$old/dukatd" ]; then mkdir -p "$LAPTOP/bin"; mv "$old/dukatd" "$LAPTOP/bin/dukatd"; fi
  if [ -d "$old/machines" ]; then
    for at in "$MACHINES"/machine-*/; do
      name="$(basename "$at")"
      # One that is not in the old place yet is still the old one.
      if [ -d "$old/machines/$name" ]; then rm -rf "$at"; fi
    done
    for at in "$old"/machines/machine-*/; do if [ -d "$at" ]; then mv "$at" "$MACHINES/$(basename "$at")"; fi; done
    if [ -f "$old/machines/chain" ]; then mv "$old/machines/chain" "$MACHINES/chain"; fi
    rmdir "$old/machines"
  fi
  rm -f "$old/carried.json"
  rmdir "$old"
  rm "$BEGUN"
  if start_all; then say "The old chain runs again as before. Nothing is lost."; else say "The old chain is in its place again. To start it: dukat-laptop start"; fi
}

failed() { # [closed]
  [ "$BASH_SUBSHELL" = 0 ] || exit 1 # the script itself hears of it next
  trap - ERR
  trap '' INT TERM HUP # it takes some seconds, and half of it would help nobody
  if [ "${1:-}" = closed ]; then exec >> "$LOG" 2>&1; else exec >&3 2>&4; fi # a window that was closed takes no more lines
  if [ -s "$LOG" ] && [ "${1:-}" != closed ]; then tail -n 15 "$LOG" >&2 || true; fi
  printf '\nThe new chain could not begin.\n' >&2
  back
  exit 1
}

# members prints who was a member of the old chain and runs no validator on the new one.
members() { # OLD
  python3 -I - "$MOST" "$1/carried.json" "$1/chain/card.json" << 'PY'
import json, sys
key = lambda at: at.split("1", 1)[1][:-6]  # one wallet has two spellings, which differ in the rest
most, carried, *cards = sys.argv[1:]
taken = {key(json.load(open(p))["operator"]) for p in cards}
moved = json.load(open(carried)).get("assembly") or {}
more = [m["addr"] for m in moved.get("members") or [] if key(m["addr"]) not in taken]
if len(more) > int(most):
    sys.exit(f"The old chain has {len(more)} members without a validator, and a new one begins with {most} at the most.")
print(" ".join(more))
PY
}

retire() { # A CHAIN'S OR MACHINE'S FOLDER
  mv "$1/config/priv_validator_key.json" "$1/config/priv_validator_key.json.retired"
  chmod 0400 "$1/config/priv_validator_key.json.retired"
}

begin() {
  local id old next name operator who sure at free said=0 began now count=0 mining
  id="$(field "$LAPTOP/chain/config/genesis.json" chain_id)"
  [[ "$id" =~ ^(dukat-workshop-.*-)([0-9]+)$ ]] || die "$id is not a practice chain with a number at its end."
  old="$LAPTOP/old/$id"
  [ ! -e "$old" ] || die "$old is already there. It stays as it is."
  next="${BASH_REMATCH[1]}$((10#${BASH_REMATCH[2]} + 1))"
  while grep -qxF -- "$next" "$LAPTOP/used-names" 2> /dev/null; do next="${next%-*}-$((${next##*-} + 1))"; done
  for at in "$MACHINES"/machine-*/; do if [ -f "$at/card.json" ]; then count=$((count + 1)); fi; done
  mining="$(compgen -G "$MINERS/miner-*/owner" | wc -l || true)"
  if [ "$((count + mining))" -gt 0 ] && ! podman info > /dev/null 2>&1; then die "Podman does not work for this user, and the machines need it. Nothing was changed."; fi
  # Asked before anything stops: with less, neither the new chain nor the old one would start.
  [ "$(gb_free)" -ge "$DISK" ] || die "Only $(gb_free) GB of disk are free, and a new chain needs $DISK. Chains that were put aside take $(du -csm "$LAPTOP/old" "$MACHINES/old" 2> /dev/null | tail -n 1 | cut -f 1) MB. Nothing was changed, and your chain goes on."

  say "This ends $id and begins $next, a new practice chain."
  say
  say "What begins again:"
  say "  - every world, planet, animal, ship and licence, the big world and the days before"
  say "  - test coins and stake. Every member gets 100 test DUKT, and your validator 1,000 at stake"
  say "  - votes, the Senate, honours and juries. The founding term runs again, 2 hours and 10 minutes"
  say "What stays:"
  say "  - your wallets, their addresses and passphrases, and the practice members"
  say "  - who is a member, and which wallet runs this computer's validator"
  say "  - everything the app or the browser keeps by itself"
  say "  - the old chain, whole, in $old. It never signs again"
  if [ "$count" -gt 0 ]; then
    say "What changes:"
    say "  - $count more validators in containers signed the old chain. They become machines that mine, and join your"
    say "    validator's node. Then your validator alone signs, and the chain stands still while this computer sleeps"
  fi
  say
  read -r -p "To begin, type new chain: " sure || true
  [ "$sure" = "new chain" ] || die "Nothing was changed."
  began="$(date +%s)"

  name="$(field "$LAPTOP/chain/card.json" name)"
  operator="$(field "$LAPTOP/chain/card.json" operator)"
  : > "$LOG"
  mkdir -p "$old"
  trap failed ERR INT TERM
  trap "failed closed" HUP
  printf '%s\n' "$old" > "$BEGUN"
  say "Stopping the old chain."
  stop_all
  laptop carry "$old/carried.json" >> "$LOG" 2>&1
  cp "$LAPTOP/bin/dukatd" "$old/dukatd.part"
  mv "$old/dukatd.part" "$old/dukatd"
  mkdir "$old/machines"
  if [ -f "$MACHINES/chain" ]; then cp "$MACHINES/chain" "$old/machines/chain"; fi
  mv "$LAPTOP/chain" "$old/chain"
  if [ -e "$LAPTOP/next" ]; then mv "$LAPTOP/next" "$old/next"; fi # a signing key made for the old chain
  if have_machines "$MACHINES"; then for at in "$MACHINES"/machine-*/; do mv "$at" "$old/machines/$(basename "$at")"; done; fi

  while free="$(mb_free)"; [ "$free" -lt "$NEEDED" ]; do
    if [ "$said" = 0 ]; then say "Only $free MB of memory are free, and a node needs $NEEDED MB to start. Close some other programs. This goes on by itself then."; said=1; fi
    sleep 5
  done
  say "Making the first block of $next."
  laptop build >> "$LOG" 2>&1
  who="$(members "$old" 2>> "$LOG")"
  FIRST="$old/carried.json" CHAIN_ID="$next" MEMBERS="$who" laptop install "$name" "$operator" >> "$LOG" 2>&1

  say "Starting it."
  start_all
  for _ in $(seq 1 30); do
    now="$(height)"
    if [ "$now" -ge 2 ]; then break; fi
    sleep 2
  done
  [ "$now" -ge 2 ] || failed
  # It stands. From here on nothing goes back.
  trap - ERR INT TERM HUP
  rm "$BEGUN"
  retire "$old/chain"
  for at in "$old"/machines/machine-*/; do if [ -d "$at" ]; then retire "$at"; fi; done

  # The old machines' services ran a program and a key that are put aside now.
  for at in "$old"/machines/machine-*/; do if [ -d "$at" ]; then rm -f "$HOME/.config/containers/systemd/dukat-$(basename "$at").container"; fi; done
  systemctl --user daemon-reload
  if [ "$((count + mining))" -gt 0 ]; then
    said=""
    if [ "$count" -gt "$mining" ]; then miners up "$count" >> "$LOG" 2>&1 || said=1; else miners start >> "$LOG" 2>&1 || said=1; fi
    if [ -n "$said" ]; then
      tail -n 5 "$LOG"
      die "The new chain runs and your validator signs, but the machines that mine did not start. Try again: bash $HERE/dukat-miners.sh up $((count > mining ? count : mining))"
    fi
  fi
  say
  laptop status
  if [ "$((count + mining))" -gt 0 ]; then
    say
    miners status
    say "Each machine that mines needs 2 test DUKT once. The app gives them to all with one signature: My validator, Machines and backups."
  fi
  say
  say "The chain is called $next. In Keplr, connect to the page again so that it learns the new name."
  if grep -q '"first_planet"' "$old/carried.json"; then
    say "Slovjacko has the land you made before."
  else
    say "Slovjacko waits for you: the land of the first six boards you play with $operator becomes this chain's first planet. Until then nobody can walk there."
  fi
  say "A validator signs at once. It earns after its own wallet has recorded a world (six boards) and mined one board, once for all later chains."
  say "All chains that were put aside take $(du -sm "$LAPTOP/old" | cut -f 1) MB: $LAPTOP/old"
  say "The new practice chain runs. It took $(($(date +%s) - began)) seconds."
}

[ "$#" = 0 ] || { sed -n '2,11p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 2; }
[ -f "$SOURCE/dukatd.sha256" ] && [ -f "$HERE/dukat-laptop.sh" ] && [ -f "$HERE/dukat-machines.sh" ] && [ -f "$HERE/dukat-miners.sh" ] || die "Some files are missing beside this script. Use the whole folder it came in."
[ -d "$LAPTOP" ] || die "There is no practice chain on this computer. To make the first one: docs/LAPTOP-CHAIN.md"
# The same lock as dukat-upgrade.sh, because both take the program from under the other.
exec 9> "$LAPTOP/upgrade.lock"
flock -n 9 || die "A new version or a new chain is being made in another window already. Go on there."
if [ -f "$BEGUN" ]; then say "The last try was interrupted."; back; fi
[ -f "$LAPTOP/chain/program.sha256" ] || die "There is no practice chain on this computer. To make the first one: docs/LAPTOP-CHAIN.md"
begin
