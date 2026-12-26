#!/bin/bash
# Runs machines that only mine for your practice chain, each in a Linux container of its own: test coins only, no
# administrator password. They sign no blocks. They join a validator's node, look for the bigger boards that owners ask
# for, and send what they earn to your wallet. The guide is docs/MINERS.md.
#
#   bash dukat-miners.sh up HOW-MANY [WALLET]    make them, up to nine in all, and start them. What they earn goes to
#                                                WALLET, which is your validator's wallet if you name none
#   bash dukat-miners.sh status                  every machine: what it does, its address, what it found and earned
#   bash dukat-miners.sh stop miner-1            let one stand still, also after a restart
#   bash dukat-miners.sh start [miner-1]         let it go on, or all of them
#   bash dukat-miners.sh back miner-1            stop mining, and send all of its coins back to your wallet
#   bash dukat-miners.sh logs miner-1
#   bash dukat-miners.sh remove miner-1          take a machine away for good. Its folder is put aside, not deleted
#
# Each machine needs 2 test DUKT once, for a stake behind the board it looks for and for the fees. Your desktop app sends
# them to all machines with one signature, or: dukat-wallet send WALLET ADDRESS 2
#
# WALLET is the name of a wallet in dukat-wallet on this computer, or a public address. No key of yours goes into a
# machine. It makes a small wallet of its own there, whose key lies open in its folder.

if [ -z "${BASH_VERSION:-}" ]; then echo "Please run this with bash." >&2; exit 1; fi
set -Eeuo pipefail
umask 077

HERE="$(dirname "$(realpath "${BASH_SOURCE[0]}")")"
LAPTOP="$HOME/.local/share/dukat-laptop"
BASE="$HOME/.local/share/dukat-miners"
UNITS="$HOME/.config/containers/systemd"
WALLETS="$HOME/.dukat-wallet"
NODE="${DUKAT_NODE:-http://127.0.0.1:26657}" # the validator's node that new machines join
MOST=9
MEMORY=1024 # MB, the most one machine gets

say() { printf '%s\n' "$*"; }
die() { printf '\nSTOPPED: %s\n' "$*" >&2; exit 1; }
trap 'printf "\nSTOPPED at line %s.\n" "$LINENO" >&2' ERR
[ "$(id -u)" != 0 ] || die "Run this as yourself, without sudo."

miners() { local n; for n in $(seq 1 "$MOST"); do [ ! -f "$BASE/miner-$n/owner" ] || echo "miner-$n"; done; }
known() { [[ "$1" =~ ^miner-[1-9]$ ]] && [ -f "$BASE/$1/owner" ] || die "There is no machine called \"$1\". See: status"; }
running() { systemctl --user is-active --quiet "dukat-$1.service"; }
image_for() { printf 'localhost/dukat-miner:%s' "$(sha256sum "$1" | cut -c 1-16)"; }

wallet() {
  local at
  for at in "$HERE/dukat-wallet" "$HERE/../bin/dukat-wallet" "$HOME/.local/opt/dukat-desktop/lib/Dukat/bin/dukat-wallet" /usr/lib/Dukat/bin/dukat-wallet "$(command -v dukat-wallet || true)"; do
    if [ -n "$at" ] && [ -x "$at" ] && "$at" miner --help > /dev/null 2>&1; then realpath "$at"; return; fi
  done
  die "dukat-wallet is missing, or too old for this. Use the one that came with this script."
}

check() {
  command -v podman > /dev/null || die "Podman runs the containers, and it is not installed. It needs your administrator password once: sudo apt install podman"
  podman info > /dev/null 2>&1 || die "Podman is installed but does not work for this user. \"podman info\" says why."
  [ -x /usr/lib/systemd/user-generators/podman-user-generator ] || die "This Podman cannot run containers as services. It has to be 4.6 or newer."
  systemctl --user show-environment > /dev/null 2>&1 || die "systemd does not run services for this user."
}

# The image holds the wallet program and nothing else: no shell, no other files, nothing downloaded.
make_image() { # PROGRAM
  local image part
  image="$(image_for "$1")"
  if podman image exists "$image"; then return; fi
  say "Making the machines' image from the program that is here."
  mkdir -p "$BASE"
  part="$(mktemp -d "$BASE/image.XXXX")"
  cp "$1" "$part/dukat-wallet"
  chmod 0755 "$part/dukat-wallet"
  printf 'FROM scratch\nCOPY dukat-wallet /dukat-wallet\nENTRYPOINT ["/dukat-wallet"]\n' > "$part/Containerfile"
  podman build --quiet --network none --tag "$image" "$part" > /dev/null
  rm -rf "$part" # a copy made a moment ago
}

# Systemd reads this through Podman's own generator (Quadlet). "off" leaves out the part that starts it at login.
write_unit() { # MACHINE PROGRAM on|off [--back]
  local memory=$((MEMORY * 1048576))
  mkdir -p "$UNITS"
  cat > "$UNITS/dukat-$1.container" << UNIT
# Written by deploy/dukat-miners.sh. A machine that mines for the practice chain in a container: test coins only.
[Unit]
Description=dukat practice chain, $1 mines (test coins)

[Container]
Image=$(image_for "$2")
Pull=never
ContainerName=dukat-$1
Exec=miner $(cat "$BASE/$1/owner") --home /home --node $(cat "$BASE/$1/node") ${4:-}
Volume=$BASE/$1:/home
Environment=GOMEMLIMIT=$((MEMORY * 6 / 10))MiB
# The validator's node listens only inside this computer (127.0.0.1).
Network=host
ReadOnly=true
DropCapability=all
NoNewPrivileges=true
PodmanArgs=--stop-timeout=20

[Service]
Restart=on-failure
RestartSec=10
TimeoutStopSec=40
# The validator and your own work come first.
Nice=19
CPUWeight=5
CPUQuota=100%
MemoryHigh=$((memory * 8 / 10))
MemoryMax=$memory
UNIT
  if [ "$3" = on ]; then printf '\n[Install]\nWantedBy=default.target\n' >> "$UNITS/dukat-$1.container"; fi
  systemctl --user daemon-reload
}

address_of() { # WALLET
  python3 -I - "$WALLETS/addresses.json" "$1" << 'PY' || die "There is no wallet called \"$1\" in dukat-wallet on this computer, and it is no address. See: dukat-wallet list"
import json, re, sys
try:
    known = json.load(open(sys.argv[1]))
except OSError:
    known = {}
at = known.get(sys.argv[2], sys.argv[2])
if not re.fullmatch("(dukat|cosmos)1[0-9a-z]{38}", at):
    sys.exit(1)
print(at)
PY
}

journal() { journalctl --user -u "dukat-$1.service" -n 30 --no-pager; }

go_on() { # PROGRAM on|off MACHINE [--back]
  write_unit "$3" "$1" "$2" "${4:-}"
  systemctl --user reset-failed "dukat-$3.service" 2> /dev/null || true
  # A restart, because the program or what it has to do may be another one now.
  if ! systemctl --user restart "dukat-$3.service"; then
    journal "$3"
    die "$3 did not start. The lines above say why. Nothing is lost. Try again: bash $0 start $3"
  fi
}

start() {
  local program name
  [ -n "$(miners)" ] || die "There are no machines yet. First: up 3"
  check
  program="$(wallet)" || exit 1
  make_image "$program"
  for name in ${1:-$(miners)}; do go_on "$program" on "$name"; say "$name runs."; done
}

up() { # HOW-MANY [WALLET]
  local program owner have n name
  [[ "$1" =~ ^[1-9]$ ]] || die "Say how many machines you want, from 1 to $MOST."
  [[ "$NODE" =~ ^https?://[0-9A-Za-z.:-]+$ ]] || die "\"$NODE\" is not the address of a node."
  check
  if [ -n "${2:-}" ]; then
    owner="$(address_of "$2")" || exit 1
  else
    [ -f "$LAPTOP/chain/card.json" ] || die "There is no validator on this computer. Name the wallet that gets what the machines earn: up $1 WALLET"
    owner="$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["operator"])' "$LAPTOP/chain/card.json")"
  fi
  program="$(wallet)" || exit 1
  make_image "$program"
  have="$(miners | wc -l)"
  for n in $(seq 1 "$MOST"); do
    [ "$have" -lt "$1" ] || break
    name="miner-$n"
    if [ -e "$BASE/$name" ]; then continue; fi
    mkdir -p "$BASE/$name"
    podman run --rm --network none --read-only --cap-drop all --security-opt no-new-privileges --volume "$BASE/$name:/home" \
      "$(image_for "$program")" miner "$owner" --address --home /home > "$BASE/$name/address"
    printf '%s\n' "$NODE" > "$BASE/$name/node"
    printf '%s\n' "$owner" > "$BASE/$name/owner" # the last one: with it the machine counts
    have=$((have + 1))
  done
  start
}

status() {
  local name
  if [ -z "$(miners)" ]; then say "There are no machines yet."; return; fi
  for name in $(miners); do
    python3 -I - "$name" "$BASE/$name" "$(systemctl --user is-active "dukat-$name.service" || true)" << 'PY'
import json, sys, time
name, at, active = sys.argv[1:]
address = open(at + "/address").read().strip()
try:
    s = json.load(open(at + "/stand.json"))
except (OSError, ValueError):
    s = {}
words = {
    "looking": "looks for a board", "handing": "hands in a board", "nothing": "waits, because nobody asks for a bigger board",
    "coins": "needs test coins: send it 2 DUKT", "battery": "rests, because this computer runs on its battery",
    "trouble": "has trouble: " + s.get("trouble", ""), "off": "sends its coins back",
}
if active in ("activating", "failed"):
    does = "stops again and again"
elif active != "active":
    does = "stands still"
elif time.time() - s.get("at", 0) > 60:
    does = "has started and does not answer yet"
else:
    does = words.get(s.get("state"), "works")
print(f'{name} {does}. It has {s.get("balance") or "0 DUKT"}, found {s.get("found", 0)} boards and earned {s.get("paid") or "0 DUKT"}. Address: {address}')
PY
  done
}

stop() {
  local program
  program="$(wallet)" || exit 1
  systemctl --user stop "dukat-$1.service"
  write_unit "$1" "$program" off
  say "$1 stands still, and stays so after a restart. What it has stays with it. To get it back: bash $0 back $1"
}

back() {
  local program
  check
  program="$(wallet)" || exit 1
  make_image "$program"
  go_on "$program" on "$1" --back
  say "$1 sends its coins back to $(cat "$BASE/$1/owner"). What stood behind a world follows when the chain pays it out, up to 7 days later."
}

remove() {
  local sure to
  if [ -t 0 ]; then
    say "Coins that are still in $1 stay there. To get them first: bash $0 back $1"
    read -r -p "Take $1 away for good? Its folder is put aside. Type $1: " sure
    [ "$sure" = "$1" ] || die "Nothing was changed."
  fi
  systemctl --user stop "dukat-$1.service" || true
  rm -f "$UNITS/dukat-$1.container" # written by this script
  systemctl --user daemon-reload
  to="$BASE/old/$1-$(date -u +%Y%m%dT%H%M%SZ)"
  mkdir -p "$BASE/old"
  mv "$BASE/$1" "$to"
  say "$1 is gone. Its folder is $to."
}

case "${1:-}:$#" in
  up:2 | up:3) up "$2" "${3:-}" ;;
  status:1) status ;;
  start:1) start ;;
  start:2) known "$2"; start "$2" ;;
  stop:2) known "$2"; stop "$2" ;;
  back:2) known "$2"; back "$2" ;;
  logs:2) known "$2"; journal "$2" ;;
  remove:2) known "$2"; remove "$2" ;;
  *) sed -n '2,19p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
