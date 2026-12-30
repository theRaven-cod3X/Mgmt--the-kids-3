#!/bin/bash
# Runs the dukát workshop chain with one validator on your own Linux computer: test coins only, no administrator
# password, and nothing outside this computer can reach it. The guide is docs/LAPTOP-CHAIN.md.
# For the project's server use deploy/dukat-node.sh instead.
#
#   bash deploy/dukat-laptop.sh check                    look only, change nothing
#   bash deploy/dukat-laptop.sh build                    build the program and compare its checksum
#   bash deploy/dukat-laptop.sh install NAME ADDRESS     make the signing key and the first block, start nothing
#
#   bash deploy/dukat-laptop.sh upgrade                  go on with this version on the same chain, once its members voted for it
#   bash deploy/dukat-laptop.sh renew                    begin a new chain with this version, worlds and licences included
#
# After "build" the same commands work from any folder as "dukat-laptop":
#
#   dukat-laptop start | stop | status | logs
#   dukat-laptop backup                    stop for a moment and write the whole chain to a private file
#   dukat-laptop restore FILE              put a backup in the place of a stopped chain, which is put aside
#   dukat-laptop carry FILE                write a stopped chain's worlds and licences to a file, for a new chain
#   dukat-laptop query ...                 ask the running chain, for example: query bank balances ADDRESS
#   dukat-laptop aside                     stop this chain for good and put it away, to join or begin another
#   dukat-laptop next-key                  make the next signing key and print its card, for "dukat-wallet new-key"
#   dukat-laptop swap-key                  sign with that key from now on, once the chain no longer counts the old one
#   dukat-laptop keep-version              refuse the version this stopped chain waits for, and go on with the present one
#   dukat-laptop remove                    take the service and the program away, keep the chain and its key
#
# To run one chain on several computers of one private network (docs/DESKTOP-APP.md):
#
#   dukat-laptop open IP                   let the computers you name reach this one at its private address
#   dukat-laptop open 127.0.0.1            let only containers on this computer in (docs/MACHINES.md)
#   dukat-laptop let-in CARD FILE          let the computer on this card in, and write an invitation for it. On a chain
#                                          that has gone on with a newer version, it holds a copy of the blocks
#   dukat-laptop close                     let no other computer reach this one
#   dukat-laptop card NAME ADDRESS IP      on the new computer: make the signing key and the public card
#   dukat-laptop accept INVITATION         on the new computer: take the chain on the invitation, start nothing
#
# With CARRY=FILE in front, "install" begins the new chain with what "carry" wrote.
# With FIRST=FILE instead, only the first planet of that chain moves, and who has a world and a mined board.
# With MEMBERS="ADDRESS ADDRESS" in front, "install" and "renew" let more wallets vote from the first block, if this
# version of the program can.
# deploy/dukat-fresh.sh puts this chain and its machines aside and begins a new one with the same wallets, in one step.
# ADDRESS is a public address (cosmos1... or dukat1...). No step here asks for recovery words or a wallet key.

if [ -z "${BASH_VERSION:-}" ]; then echo "Please run this with bash." >&2; exit 1; fi
set -Eeuo pipefail
umask 077

SELF="$(realpath "${BASH_SOURCE[0]}")"
SOURCE="$(dirname "$SELF")/../tools/dukat-chain" # only "build" needs the repository
BASE="$HOME/.local/share/dukat-laptop"
PROGRAM="$BASE/bin/dukatd"
NODE_HOME="$BASE/chain"
BACKUPS="$BASE/backups"
MADE_WITH="$NODE_HOME/program.sha256" # the program that wrote this chain's first block
NEXT="$BASE/next" # the next signing key, until it takes the place of the old one
SHARED="shared" # in a chain's folder: other computers have it too, so its blocks cannot be signed again
NEW_PROGRAM="$BASE/new-program" # the next version, until the chain asks for it
VERSIONS="$NODE_HOME/versions" # the newer versions this chain has gone on with, one a line
SKIP="$NODE_HOME/kept-version" # the block at which this chain refused a new version
USED="$BASE/used-names" # every chain name this computer has had, one a line
COMMAND="$HOME/.local/bin/dukat-laptop"
UNIT=dukat-laptop.service
UNIT_FILE="$HOME/.config/systemd/user/$UNIT"
RPC=127.0.0.1:26657
LOW_DISK=20 # GB

say() { printf '%s\n' "$*"; }
die() { printf '\nSTOPPED: %s\n' "$*" >&2; exit 1; }
trap 'printf "\nSTOPPED at line %s.\n" "$LINENO" >&2' ERR

[ "$(id -u)" != 0 ] || die "Run this as yourself, without sudo."

node() { env -i PATH=/usr/bin:/bin HOME="$NODE_HOME" "$PROGRAM" "$@" --home "$NODE_HOME"; }
running() { systemctl --user is-active --quiet "$UNIT"; }
restarts() { systemctl --user show -p NRestarts --value "$UNIT"; }
sum() { sha256sum "$1" | cut -d ' ' -f 1; }
gb_free() { printf %s $(($(df --output=avail -k "$HOME" | tail -n 1) / 1048576)); }
height() {
  node status 2> /dev/null | python3 -I -c 'import json,sys; print(json.load(sys.stdin)["sync_info"]["latest_block_height"])' 2> /dev/null || printf 0
}

# A chain goes on only with the program it has. Other rules would give other results from the same blocks. "upgrade" moves
# it to a newer one, at the block its members chose.
same_program() {
  [ -f "$NODE_HOME/config/genesis.json" ] || return 0
  if [ -f "$MADE_WITH" ] && [ "$(cat "$MADE_WITH")" = "$1" ]; then return 0; fi
  die "The chain in $NODE_HOME runs with another version of the program. Nothing was changed. See \"When the program changes\" in docs/LAPTOP-CHAIN.md."
}

# plan prints the name, the block and the checksum of the version this chain has stopped for, and nothing if it has not.
# The program writes them down when it stops.
plan() {
  [ -f "$MADE_WITH" ] && [ -f "$NODE_HOME/data/upgrade-info.json" ] || return 0
  python3 -I - "$NODE_HOME/data/upgrade-info.json" "$(cat "$MADE_WITH")" "$(cat "$SKIP" 2> /dev/null || true)" << 'PY'
import json, sys
p = json.load(open(sys.argv[1], encoding="utf-8"))
if p["info"] != sys.argv[2] and str(p["height"]) != sys.argv[3]:
    print(p["name"], p["height"], p["info"])
PY
}

# coming prints the same for a version the members decided on and the running chain has not reached yet.
coming() {
  node query upgrade plan --output json --node "tcp://$RPC" 2> /dev/null | python3 -I -c '
import json, sys
p = json.load(sys.stdin).get("plan")
if p:
    print(p["name"], p["height"], p["info"])' 2> /dev/null || true
}

# A payment signed for one chain is good on every other chain with the same name and wallet, so no name comes twice.
used() { [ -f "$USED" ] && grep -qxF -- "$1" "$USED"; }
unused_from() { # PREFIX NUMBER
  local n="$2"
  while used "$1$n"; do n=$((n + 1)); done
  printf %s "$1$n"
}

check() {
  local free memory port ok=1
  [ "$(uname -m)" = x86_64 ] || { say "  no   this program is built for x86_64"; ok=0; }
  free="$(gb_free)"
  memory=$(($(awk '/^MemAvailable/ {print $2}' /proc/meminfo) / 1024))
  if [ "$free" -ge "$LOW_DISK" ]; then say "  yes  $free GB of disk free"; else say "  no   $free GB of disk free, $LOW_DISK needed"; ok=0; fi
  if [ "$memory" -ge 2048 ]; then say "  yes  $memory MB of memory free"; else say "  no   $memory MB of memory free, 2048 needed"; ok=0; fi
  if systemctl --user show-environment > /dev/null 2>&1; then say "  yes  background services work for this user"; else say "  no   systemd does not run services for this user"; ok=0; fi
  if ! running; then
    for port in 26656 26657; do
      if [ -n "$(ss -Hltn "sport = :$port")" ]; then say "  no   port $port is taken"; ok=0; else say "  yes  port $port is free"; fi
    done
  fi
  [ "$ok" = 1 ] || die "Something above says no."
}

find_go() {
  local go
  for go in "$(command -v go || true)" "$HOME"/.local/opt/go*/bin/go /usr/local/go/bin/go; do
    if [ -x "$go" ]; then dirname "$go"; return; fi
  done
  return 1
}

expected() {
  local sum
  sum="$(cut -d ' ' -f 1 "$SOURCE/dukatd.sha256")"
  [[ "$sum" =~ ^[0-9a-f]{64}$ ]] || die "tools/dukat-chain/dukatd.sha256 is not readable."
  printf %s "$sum"
}

# make_program builds this repository's version into a file, or throws it away if its checksum is not the tested one.
make_program() { # FILE
  local want actual gobin cache="$HOME/.cache/dukat-tools"
  want="$(expected)" || exit 1
  if [ -f "$1" ] && [ "$(sum "$1")" = "$want" ]; then return; fi
  mkdir -p "$(dirname "$1")"
  if [ -f "$SOURCE/dukatd" ]; then # the desktop app brings a finished one. Its checksum is compared all the same
    cp "$SOURCE/dukatd" "$1.new"
  else
    gobin="$(find_go)" || die "Go is missing. Get it from https://go.dev/dl/ and unpack it to ~/.local/opt/go"
    say "Building. This takes a few minutes and downloads about 1 GB the first time."
    PATH="$gobin:$PATH" GOPATH="$cache/go" GOCACHE="$cache/gocache" TOOLS="$cache" \
      GOPROXY=https://proxy.golang.org GOSUMDB=sum.golang.org nice -n 19 bash "$SOURCE/build.sh" "$1.new"
  fi
  actual="$(sum "$1.new")"
  say "expected $want"
  say "built    $actual"
  [ "$actual" = "$want" ] || { rm -f "$1.new"; die "The checksums differ. This program was thrown away."; }
  chmod 0755 "$1.new"
  mv "$1.new" "$1"
}

build() {
  local want
  [ -f "$SOURCE/dukatd.sha256" ] || die "Run \"build\" from the repository: bash deploy/dukat-laptop.sh build"
  # The same version is already here, so a running chain can go on.
  if running && [ -f "$PROGRAM" ] && [ "$(sum "$PROGRAM")" = "$(cut -d ' ' -f 1 "$SOURCE/dukatd.sha256")" ]; then place_command; return; fi
  running && die "Stop the chain first: dukat-laptop stop"
  check
  want="$(expected)" || exit 1
  same_program "$want"
  make_program "$PROGRAM"
  place_command
}

place_command() {
  mkdir -p "$(dirname "$COMMAND")"
  if [ "$SELF" != "$COMMAND" ]; then install -m 0755 "$SELF" "$COMMAND"; fi
  say "The program is ready: $PROGRAM"
  say "The command is ready: $COMMAND"
}

write_unit() {
  local kept=
  if [ -f "$SKIP" ]; then kept=" --unsafe-skip-upgrades $(cat "$SKIP")"; fi
  mkdir -p "$(dirname "$UNIT_FILE")"
  cat > "$UNIT_FILE" << UNIT
# Written by deploy/dukat-laptop.sh. The dukat workshop chain on this computer: test coins only.
[Unit]
Description=dukat workshop chain (test coins)
StartLimitIntervalSec=300
StartLimitBurst=5

[Service]
ExecStart=%h/.local/share/dukat-laptop/bin/dukatd start --home %h/.local/share/dukat-laptop/chain --log_no_color --log_level warn --rpc.laddr tcp://$RPC$kept
Restart=on-failure
RestartSec=10
TimeoutStopSec=60
UMask=0077

# Your own work comes first.
Nice=10
CPUWeight=20
CPUQuota=100%
MemoryHigh=1500M
MemoryMax=2G
Environment=GOMEMLIMIT=1200MiB
LimitNOFILE=8192

# The program sees its own folder and nothing else of yours.
PrivateUsers=true
ProtectSystem=strict
ProtectHome=tmpfs
BindReadOnlyPaths=%h/.local/share/dukat-laptop/bin
BindPaths=%h/.local/share/dukat-laptop/chain
PrivateTmp=true
PrivateDevices=true
NoNewPrivileges=true
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
RestrictRealtime=true
RestrictSUIDSGID=true
LockPersonality=true
SystemCallArchitectures=native
SystemCallFilter=@system-service

[Install]
WantedBy=default.target
UNIT
  systemctl --user daemon-reload
}

# A chain that was put aside must never sign again, also when someone starts it by hand. Without its key it cannot. The
# key stays beside it under another name, because only you should ever delete one.
retire() {
  mv "$1/config/priv_validator_key.json" "$1/config/priv_validator_key.json.retired"
  chmod 0400 "$1/config/priv_validator_key.json.retired"
}

# more_members fills MORE with the options for the wallets in MEMBERS.
MORE=()
more_members() {
  local help who all
  [ -n "${MEMBERS:-}" ] || return 0
  help="$(node workshop genesis --help 2>&1)" || true
  [[ "$help" == *--member* ]] || die "This version of the program cannot begin a chain with extra members. Leave MEMBERS out, or use a newer version of the repository. Nothing was made."
  read -r -d '' -a all <<< "$MEMBERS" || true
  for who in "${all[@]}"; do MORE+=(--member "$who"); done
}

# others prints the cards in CARDS, one file a line, without their addresses: the program takes no address inside this
# computer. "meet" then tells this node where those machines are.
others() {
  python3 -I -c '
import json, sys
for n, path in enumerate(sys.argv[2:], 1):
    card = json.load(open(path))
    card.pop("address", None)
    json.dump(card, open(f"{sys.argv[1]}/other-{n}.json", "w"), indent=2)
    print(f"other-{n}.json")' "$NODE_HOME" "$@"
}
meet() {
  local card
  peers open 127.0.0.1:26656
  for card in "$@"; do
    peers add "$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["node"])' "$card")" \
      "$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["address"])' "$card")"
  done
  touch "$NODE_HOME/$SHARED"
}

# With CARDS, a file name a line, the containers on this computer with these cards are validators from the first block.
install_chain() {
  local name="$1" address="$2" chain="${CHAIN_ID:-}" from=() cards=() plain=()
  if [ -n "${CARDS:-}" ]; then mapfile -t cards <<< "$CARDS"; fi
  [ -n "$chain" ] || chain="$(unused_from dukat-workshop-laptop- 1)"
  if used "$chain"; then die "There was already a chain named $chain on this computer. Choose a new name."; fi
  if [ -n "${CARRY:-}" ]; then from=(--carry "$(realpath "$CARRY")"); elif [ -n "${FIRST:-}" ]; then from=(--first-from "$(realpath "$FIRST")"); fi
  [ -x "$PROGRAM" ] || die "Build the program first: bash deploy/dukat-laptop.sh build"
  if [ -e "$NODE_HOME/config/priv_validator_key.json" ]; then die "There is already a signing key in $NODE_HOME. It stays as it is."; fi
  check
  [ ! -e "$NODE_HOME" ] || die "There is already something in $NODE_HOME. Move it aside first."
  more_members
  mkdir -p "$NODE_HOME"
  if ! (
    cd "$NODE_HOME" &&
    node workshop identity "$name" "$address" > card.json &&
    if [ "${#cards[@]}" -gt 0 ]; then others "${cards[@]}" > others && mapfile -t plain < others && rm others; fi &&
    node workshop genesis card.json "${plain[@]}" --chain-id "$chain" --time "$(date -u +%Y-%m-%dT%H:%M:00Z)" --quick-days "${from[@]}" "${MORE[@]}"
  ); then
    rm -rf "$NODE_HOME" # made a moment ago, and never signed a block
    die "No chain was made. The line above says why."
  fi
  if [ "${#cards[@]}" -gt 0 ]; then meet "${cards[@]}"; fi
  printf '%s\n' "$chain" >> "$USED"
  sum "$PROGRAM" > "$MADE_WITH"
  say
  say "The public card of this validator:"
  cat "$NODE_HOME/card.json"
  say "Nothing is running yet. To start: dukat-laptop start"
}

start() {
  local first=0 now stopped
  [ -x "$PROGRAM" ] || die "Build the program first: bash deploy/dukat-laptop.sh build"
  [ -f "$MADE_WITH" ] || die "Make the validator first: dukat-laptop install NAME ADDRESS"
  same_program "$(sum "$PROGRAM")"
  read -r -a stopped < <(plan) || true
  if [ -n "${stopped[*]}" ]; then die "At block ${stopped[1]} this chain goes on with version ${stopped[0]}, as its members decided. $(how_to_go_on)"; fi
  if running; then status; return; fi
  check
  write_unit
  systemctl --user reset-failed "$UNIT" 2> /dev/null || true
  systemctl --user enable --quiet "$UNIT"
  systemctl --user start "$UNIT" || true
  say "Waiting for new blocks."
  for _ in $(seq 1 45); do
    sleep 2
    if [ "$(restarts)" -ge 2 ] || systemctl --user is-failed --quiet "$UNIT"; then break; fi
    now="$(height)"
    if [ "$first" = 0 ]; then first="$now"; fi
    if [ "$first" -gt 0 ] && [ "$now" -ge $((first + 2)) ]; then status; return; fi
  done
  if [ -f "$NODE_HOME/$SHARED" ] && running && [ "$(restarts)" -lt 2 ]; then
    say "The node runs and waits. New blocks need more than two thirds of all the stake to be there. See: dukat-laptop status"
    return
  fi
  logs
  systemctl --user disable --quiet --now "$UNIT"
  die "The chain made no new blocks, so it is stopped again."
}

how_to_go_on() { printf 'Get the newest repository or desktop app, then: bash deploy/dukat-laptop.sh upgrade'; }

status() {
  local memory free next
  read -r -a next < <(plan) || true
  if [ -n "${next[*]}" ]; then
    say "The chain waits at block ${next[1]} for version ${next[0]}, as its members decided. Nothing is lost."
    say "  $(how_to_go_on)"
    return
  fi
  if ! running; then say "The chain is not running."; return; fi
  memory="$(systemctl --user show -p MemoryCurrent --value "$UNIT")"
  [[ "$memory" =~ ^[0-9]+$ ]] || memory=0
  free="$(gb_free)"
  say "The chain is running."
  say "  block    $(height)"
  say "  memory   $((memory / 1048576)) MB of 2048"
  say "  disk     $(du -sm "$NODE_HOME" | cut -f 1) MB used, $free GB free"
  say "  wallets  RPC http://$RPC, from this computer only"
  read -r -a next < <(coming) || true
  if [ -n "${next[*]}" ]; then say "  version  ${next[0]} begins at block ${next[1]}. The chain stops there and waits for it"; fi
  if [ "$free" -lt "$LOW_DISK" ]; then say "LOW DISK: under $LOW_DISK GB are free. Stop the chain until there is more: dukat-laptop stop"; fi
}

logs() { journalctl --user -u "$UNIT" -n "${1:-30}" --no-pager; }

stop() {
  if [ -f "$UNIT_FILE" ]; then systemctl --user disable --quiet --now "$UNIT"; fi
  say "The chain is stopped. Its key and its blocks are still in $NODE_HOME."
}

backup() {
  local file was=0
  [ -f "$MADE_WITH" ] || die "There is no chain here to back up."
  file="$BACKUPS/dukat-$(date -u +%Y%m%dT%H%M%SZ).tar.gz"
  mkdir -p "$BACKUPS"
  if running; then was=1; systemctl --user stop "$UNIT"; fi
  if ! tar -C "$BASE" -czf "$file.part" chain; then
    rm -f "$file.part"
    if [ "$was" = 1 ]; then systemctl --user start "$UNIT"; fi
    die "No backup was written."
  fi
  mv "$file.part" "$file"
  if [ "$was" = 1 ]; then systemctl --user start "$UNIT"; fi
  say "Written: $file ($(du -m "$file" | cut -f 1) MB)"
  say "It holds the key that signs blocks. Keep it private, and never run it on a second computer."
}

restore() {
  local new="$BASE/restoring" aside
  [ -f "$1" ] || die "There is no file $1."
  if running; then die "Stop the chain first: dukat-laptop stop"; fi
  if [ -f "$NODE_HOME/$SHARED" ]; then die "Other computers have this chain too and still know the later blocks. A restored key would sign some of them twice, which costs 5% and the licence. Nothing was changed."; fi
  [ -x "$PROGRAM" ] || die "Build the program first: bash deploy/dukat-laptop.sh build"
  rm -rf "$new"
  mkdir -p "$new"
  if ! tar -C "$new" -xzf "$1" chain || [ ! -f "$new/chain/program.sha256" ] || [ ! -f "$new/chain/config/genesis.json" ]; then
    rm -rf "$new"
    die "$1 is not a whole backup. Nothing was changed."
  fi
  if [ -f "$new/chain/$SHARED" ]; then
    rm -rf "$new"
    die "This backup is from a chain that other computers have too. A restored key would sign blocks twice, which costs 5% and the licence. Nothing was changed."
  fi
  if [ "$(cat "$new/chain/program.sha256")" != "$(sum "$PROGRAM")" ]; then
    rm -rf "$new"
    die "This backup belongs to another version of the program. Nothing was changed."
  fi
  if [ -e "$NODE_HOME" ]; then
    aside="$BASE/old/replaced-$(date -u +%Y%m%dT%H%M%SZ)"
    mkdir -p "$BASE/old"
    mv "$NODE_HOME" "$aside"
    retire "$aside"
    say "The chain that was here is in $aside. Its key is put away, so it cannot sign again."
  fi
  mv "$new/chain" "$NODE_HOME"
  rmdir "$new"
  say "The backup is in place. To start: dukat-laptop start"
}

carried() {
  python3 -I -c 'import json,sys; c=json.load(open(sys.argv[1])); m=(c.get("assembly") or c).get("members"); n=lambda k: len(c.get(k) or []); print("From %s, block %s: %d worlds, %d licences, %s." % (c["chain_id"], c["height"], n("worlds"), n("licences"), "no members" if m is None else "%d members" % len(m)))' "$1"
}

carry() {
  [ -x "$PROGRAM" ] && [ -f "$MADE_WITH" ] || die "There is no chain here to carry anything from."
  if running; then die "Stop the chain first: dukat-laptop stop"; fi
  same_program "$(sum "$PROGRAM")"
  [ ! -e "$1" ] || die "$1 is already there. It stays as it is."
  node workshop carry > "$1.part" || { rm -f "$1.part"; die "Nothing was written."; }
  mv "$1.part" "$1"
  carried "$1"
  say "sha256 $(sum "$1")"
}

# ---------- one chain on several computers ----------

# address_of checks that an address is this network's own, or this computer's for containers on it. Nobody on the
# internet may reach a chain with test coins.
address_of() { # IP or IP:PORT
  python3 -I - "$1" << 'PY' || die "$1 is not a private address, such as 192.168.1.20. This chain is never opened to the internet."
import ipaddress, sys
text, port = sys.argv[1], 26656
if text.count(":") == 1:
    text, port = text.split(":")
try:
    ip, port = ipaddress.IPv4Address(text), int(port)
except ValueError:
    sys.exit(1)
nets = ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "100.64.0.0/10", "127.0.0.0/8"] # the last two are what Tailscale gives, and this computer alone
if not any(ip in ipaddress.ip_network(n) for n in nets) or not 1024 <= port <= 65535:
    sys.exit(1)
print(f"{ip}:{port}")
PY
}

only_here() { [[ "$1" == 127.* ]]; }

here() { grep -qF " ${1%%:*}/" <<< "$(ip -4 -o addr show 2> /dev/null)"; } # not a pipe: grep -q would cut ip off, and pipefail call that a no

# peers changes how this node meets others in config.toml: "open ADDRESS", "add NODE ADDRESS" or "close".
peers() {
  python3 -I - "$NODE_HOME/config/config.toml" "$@" << 'PY'
import os, re, sys
path, do, *rest = sys.argv[1:]
text = open(path, encoding="utf-8").read()
start = text.index("\n[p2p]\n")
end = text.index("\n[", start + 6)
part = text[start:end]
def get(name):
    return re.search(rf'^{name} = "?(.*?)"?$', part, re.M).group(1)
def put(name, value):
    global part
    part, n = re.subn(rf"^{name} = .*$", lambda _: f"{name} = {value}", part, flags=re.M)
    if n != 1:
        sys.exit(f"{name} is not in {path}")
def q(value):
    return f'"{value}"'
if do == "open":
    put("laddr", q("tcp://" + rest[0]))
    put("external_address", q(rest[0]))
    put("addr_book_strict", "false") # private addresses are the only ones here
    put("max_num_inbound_peers", 0)  # no seat for a stranger
    put("max_num_outbound_peers", 0)
    put("allow_duplicate_ip", "true" if rest[0].startswith("127.") else "false") # containers here share one address
elif do == "add":
    node, address = rest
    others = [p for p in get("persistent_peers").split(",") if p and not p.startswith(node + "@")] + [f"{node}@{address}"]
    put("persistent_peers", q(",".join(others)))
    put("unconditional_peer_ids", q(",".join(p.split("@")[0] for p in others)))
else:
    put("laddr", q("tcp://127.0.0.1:26656"))
    for name in ("external_address", "persistent_peers", "unconditional_peer_ids"):
        put(name, q(""))
with open(path + ".new", "w", encoding="utf-8") as f:
    f.write(text[:start] + part + text[end:])
os.replace(path + ".new", path)
PY
}

setting() { sed -n '/^\[p2p\]$/,/^\[/s/^'"$1"' = "\(.*\)"$/\1/p' "$NODE_HOME/config/config.toml"; }

# Each computer that is let in restarts the node. Systemd takes many restarts for a fault, so its count begins anew.
again() { if running; then systemctl --user reset-failed "$UNIT"; systemctl --user restart "$UNIT"; say "The node started again with the new setting."; fi; }

open_door() {
  local at
  [ -f "$MADE_WITH" ] || die "There is no chain here yet."
  at="$(address_of "$1")" || exit 1
  here "$at" || die "This computer does not have the address ${at%%:*}."
  peers open "$at"
  touch "$NODE_HOME/$SHARED"
  again
  if only_here "$at"; then say "Only containers on this computer that you let in reach the chain. No other computer does."; return; fi
  say "Computers you let in reach this one at $at. A stranger is turned away."
}

close_door() {
  [ -f "$MADE_WITH" ] || die "There is no chain here."
  peers close
  again
  say "No other computer reaches this one now."
}

card() {
  local at
  [ -x "$PROGRAM" ] || die "Build the program first: bash deploy/dukat-laptop.sh build"
  [ ! -e "$NODE_HOME" ] || die "There is already a chain on this computer. Put it aside first: dukat-laptop aside"
  at="$(address_of "$3")" || exit 1
  if only_here "$at"; then die "No other computer can reach ${at%%:*}. Use this computer's address in your private network."; fi
  here "$at" || die "This computer does not have the address ${at%%:*}."
  check
  mkdir -p "$NODE_HOME"
  if ! (cd "$NODE_HOME" && node workshop identity "$1" "$2" --address "$at" > card.json); then
    rm -rf "$NODE_HOME" # made a moment ago, and never signed a block
    die "No card was made. The line above says why."
  fi
  say "The public card of this computer. Give it to whoever lets you in:"
  cat "$NODE_HOME/card.json"
}

# An invitation holds what every node of the chain knows: the first block, the program's checksum and where this node is.
copied() { # COPY UNFINISHED-FILE WAS-RUNNING
  rm -rf "$1" "$2"
  if [ "$3" = 1 ] && ! running; then systemctl --user reset-failed "$UNIT" || true; systemctl --user start "$UNIT"; fi
}

let_in() {
  local own node address id copy="" was=0 with_copy=0
  [ -f "$MADE_WITH" ] || die "There is no chain here yet."
  own="$(setting external_address)"
  [ -n "$own" ] || die "Open this computer first: dukat-laptop open IP"
  [ -f "$1" ] || die "There is no file $1."
  [ ! -e "$2" ] || die "$2 is already there. It stays as it is."
  if [ -n "$(plan)" ]; then die "This chain waits for a new version. Go on with that first. Nothing was changed."; fi
  read -r node address < <(python3 -I - "$1" << 'PY'
import json, re, sys
try:
    c = json.load(open(sys.argv[1]))
    if re.fullmatch("[0-9a-f]{40}", c["node"]) and re.fullmatch(r"[0-9.]+:[0-9]+", c["address"]):
        print(c["node"], c["address"])
except (ValueError, KeyError, TypeError):
    pass
PY
  ) || true
  [ -n "${node:-}" ] || die "$1 is not the card of a computer with an address."
  address="$(address_of "$address")" || exit 1
  [ "$address" != "$own" ] || die "This card names this computer's own address."
  if only_here "$own" && ! only_here "$address"; then die "This chain is open to containers on this computer only. For another computer, open your private address first: dukat-laptop open IP. Containers you let in before stay. Nothing was changed."; fi
  id="$(node_id)"
  if [ -f "$VERSIONS" ]; then with_copy=1; fi
  if [ "$with_copy" = 1 ]; then
    [ "$(gb_free)" -gt "$(($(du -sm "$NODE_HOME/data" | cut -f 1) / 512 + 1))" ] || die "There is too little free disk for the blocks of the chain. Nothing was changed."
    copy="$BASE/copy-for-$$"
    # Whatever ends this, also Ctrl-C or a closed window, the copy goes and the node runs as before.
    if running; then was=1; fi
    trap "copied $(printf "%q %q" "$copy" "$2.part") $was" EXIT
    if [ "$was" = 1 ]; then systemctl --user stop "$UNIT"; fi
  fi
  peers add "$node" "$address"
  if [ "$with_copy" = 1 ]; then
    # Quick, because the node stands still. The big file is packed after it runs again.
    if ! { mkdir -p "$copy" && cp -a --reflink=auto "$NODE_HOME/data" "$NODE_HOME/wasm" "$VERSIONS" "$copy/"; }; then die "The blocks could not be copied. No invitation was written."; fi
    if [ "$was" = 1 ]; then systemctl --user reset-failed "$UNIT" || true; systemctl --user start "$UNIT"; say "The node stood still for a moment and runs again."; fi
  fi
  if ! invite "$NODE_HOME/config/genesis.json" "$(cat "$MADE_WITH")" "$id@$own" "$copy" "$2.part"; then
    rm -f "$2.part"
    die "No invitation was written."
  fi
  mv "$2.part" "$2"
  if [ "$with_copy" = 1 ]; then
    say "Written: $2 ($(du -m "$2" | cut -f 1) MB). It holds a copy of the chain's blocks, and no key. Give it to the owner of the card soon: the older it is, the longer the way to the newest block."
  else
    again
    say "Written: $2. It holds no secret. Give it to the owner of the card."
  fi
}

# invite writes an invitation. With a copy of the blocks it is an archive. The signing record stays out of it, and so do
# the compiled contracts, which every node makes for itself, and the name of whoever packed it.
invite() { # GENESIS PROGRAM PEER COPY FILE
  python3 -I - "$@" << 'PY'
import io, json, os, sys, tarfile
genesis, program, peer, copy, out = sys.argv[1:]
genesis = open(genesis, encoding="utf-8").read()
text = json.dumps({"dukat_invitation": 1, "chain_id": json.loads(genesis)["chain_id"], "program_sha256": program, "peers": [peer], "genesis": genesis})
if not copy:
    open(out, "w", encoding="utf-8").write(text)
    sys.exit()
def plain(member):
    member.uid = member.gid = member.mtime = 0
    member.uname = member.gname = ""
    leave = member.name in ("data/priv_validator_state.json", "data/cs.wal", "data/snapshots", "wasm/wasm/cache") or member.name.endswith((".lock", "/LOCK"))
    return None if leave or not (member.isreg() or member.isdir()) else member
with tarfile.open(out, "w:gz", compresslevel=3) as tar:
    first = tarfile.TarInfo("invitation.json")
    first.size = len(text.encode())
    tar.addfile(first, io.BytesIO(text.encode()))
    for name in ("versions", "data", "wasm"):
        tar.add(os.path.join(copy, name), name, filter=plain)
PY
}

# read_invitation checks an invitation and puts what it brings beside this chain's folder, not yet in its place. It
# prints "ok", the chain's name and the computers to meet. The file comes from somebody else, so it names every path.
read_invitation() { # FILE PROGRAM HOME
  python3 -I - "$@" << 'PY'
import json, os, re, shutil, sys, tarfile
path, program, home = sys.argv[1:]
part, copy = home + "/config/genesis.json.part", home + "/copy.part"
def no(why):
    shutil.rmtree(copy, ignore_errors=True)
    if os.path.exists(part):
        os.remove(part)
    print(why)
    sys.exit()
shutil.rmtree(copy, ignore_errors=True)
try:
    with open(path, "rb") as f:
        packed = f.read(2) == b"\x1f\x8b"
    if packed:
        tar = tarfile.open(path, "r|gz")
        first = tar.next()
        if first is None or first.name != "invitation.json" or not first.isreg() or first.size > 32 << 20:
            no("not an invitation")
        i = json.load(tar.extractfile(first))
    else:
        i = json.load(open(path, encoding="utf-8"))
    genesis = i["genesis"]
    ok = i["dukat_invitation"] == 1 and json.loads(genesis)["chain_id"] == i["chain_id"] and re.fullmatch("dukat-workshop-[a-z0-9-]{1,30}", i["chain_id"])
    ok = ok and i["peers"] and all(re.fullmatch(r"[0-9a-f]{40}@[0-9.]+:[0-9]+", p) for p in i["peers"])
except (OSError, EOFError, ValueError, KeyError, TypeError, AttributeError, tarfile.TarError):
    ok = False
if not ok:
    no("not an invitation")
if i["program_sha256"] != program:
    no("another program")
if packed:
    names = re.compile(r"versions|data(/[A-Za-z0-9_][A-Za-z0-9_.-]*){0,3}|wasm(/(wasm|state|[0-9a-f]{64}(\.wasm)?)){0,4}")
    free, size = shutil.disk_usage(home).free, 0
    os.mkdir(copy, 0o700)
    try:
        while m := tar.next():
            to = os.path.join(copy, m.name)
            size += m.size
            if not names.fullmatch(m.name) or m.name.startswith(("data/priv", "data/cs.wal", "wasm/wasm/cache")) or not (m.isreg() or m.isdir()):
                no("not an invitation")
            if size > free // 2:
                no("no room")
            if m.isdir():
                os.mkdir(to, 0o700)
                continue
            with os.fdopen(os.open(to, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as f:
                shutil.copyfileobj(tar.extractfile(m), f)
        lines = open(copy + "/versions", encoding="utf-8").read()
        if not re.fullmatch(r"([a-z0-9-]{1,30} [0-9]+\n)+", lines) or not os.path.isdir(copy + "/data/application.db") or not os.path.isdir(copy + "/wasm/wasm/state"):
            no("not an invitation")
    except (OSError, EOFError, ValueError, tarfile.TarError):
        no("not an invitation")
with open(part, "w", encoding="utf-8") as f:
    f.write(genesis)
print("ok", i["chain_id"], *i["peers"], sep="\n")
PY
}

# move_in puts what read_invitation brought in its place. This computer's own signing record stays.
move_in() { # HOME
  if [ -d "$1/copy.part" ]; then
    mv "$1/data/priv_validator_state.json" "$1/copy.part/data/"
    rm -rf "${1:?}/data" "${1:?}/wasm" # made with the card, and empty
    mv "$1/copy.part/data" "$1/copy.part/wasm" "$1/copy.part/versions" "$1/"
    rmdir "$1/copy.part"
  fi
  mv "$1/config/genesis.json.part" "$1/config/genesis.json"
}

# take_in is for the machines in containers (deploy/dukat-machines.sh), which have a folder each.
take_in() { # FILE HOME
  local lines
  mapfile -t lines < <(read_invitation "$1" "$(cat "$2/program.sha256")" "$2")
  [ "${lines[0]:-}" = ok ] || die "The invitation in $2 does not fit: ${lines[0]:-it cannot be read}."
  move_in "$2"
}

node_id() { node status 2> /dev/null | python3 -I -c 'import json,sys; print(json.load(sys.stdin)["node_info"]["id"])' 2> /dev/null || python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["node"])' "$NODE_HOME/card.json"; }

accept() {
  local chain peer
  [ -f "$NODE_HOME/card.json" ] && [ ! -e "$NODE_HOME/config/genesis.json" ] || die "Make this computer's card first: dukat-laptop card NAME ADDRESS IP"
  [ -f "$1" ] || die "There is no file $1."
  mapfile -t lines < <(read_invitation "$1" "$(sum "$PROGRAM")" "$NODE_HOME")
  case "${lines[0]:-}" in
    ok) ;;
    "another program") die "That chain runs another version of the program. Both computers need the same version. Nothing was changed." ;;
    "no room") die "There is too little free disk for the blocks of the chain. Nothing was changed." ;;
    *) die "$1 is not an invitation to a practice chain. Nothing was changed." ;;
  esac
  chain="${lines[1]}"
  if used "$chain"; then
    rm -rf "$NODE_HOME/config/genesis.json.part" "$NODE_HOME/copy.part"
    die "This computer already had another chain with the name $chain. A payment signed for one would be good on both, so it cannot join. The other chain needs a name of its own."
  fi
  for peer in "${lines[@]:2}"; do
    address_of "${peer#*@}" > /dev/null || exit 1
    if only_here "${peer#*@}"; then die "This invitation is for a container on the computer that wrote it. Nothing was changed."; fi
  done
  peers open "$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["address"])' "$NODE_HOME/card.json")"
  for peer in "${lines[@]:2}"; do peers add "${peer%%@*}" "${peer#*@}"; done
  touch "$NODE_HOME/$SHARED"
  move_in "$NODE_HOME"
  printf '%s\n' "$chain" >> "$USED"
  sum "$PROGRAM" > "$MADE_WITH"
  say "This computer belongs to $chain now. To start: dukat-laptop start"
}

# Puts the chain away whole. Nothing is deleted, and its key cannot sign again.
aside() {
  local to
  [ -e "$NODE_HOME" ] || die "There is no chain here."
  stop
  to="$BASE/old/aside-$(date -u +%Y%m%dT%H%M%SZ)"
  mkdir -p "$BASE/old"
  mv "$NODE_HOME" "$to"
  if [ -f "$to/config/priv_validator_key.json" ]; then retire "$to"; fi
  if [ -e "$NEXT" ]; then mv "$NEXT" "$to/next"; fi
  say "The chain is in $to. Its key is put away, so it cannot sign again."
}

# ---------- another signing key ----------

next_key() {
  [ -f "$MADE_WITH" ] && [ -f "$NODE_HOME/card.json" ] || die "There is no validator here."
  if [ ! -f "$NEXT/card.json" ]; then
    rm -rf "$NEXT.part"
    mkdir -p "$NEXT.part"
    env -i PATH=/usr/bin:/bin HOME="$NEXT.part" "$PROGRAM" workshop identity "$(field name)" "$(field operator)" --home "$NEXT.part" > "$NEXT.part/card.json" || { rm -rf "$NEXT.part"; die "No key was made."; }
    mv "$NEXT.part" "$NEXT"
  fi
  cat "$NEXT/card.json"
}

field() { python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))[sys.argv[2]])' "$NODE_HOME/card.json" "$1"; }

# counts asks the node whether the key on a card is among those that sign the next block.
counts() {
  python3 -I -c '
import json, sys, urllib.request
door = urllib.request.build_opener(urllib.request.ProxyHandler({}))
signer = json.load(open(sys.argv[1]))["signer"]
answer = json.load(door.open("http://" + sys.argv[2] + "/validators?per_page=100", timeout=10))
sys.exit(all(v["pub_key"]["value"] != signer for v in answer["result"]["validators"]))' "$1" "$RPC" 2> /dev/null
}

# The old key and the record of what it signed go away together, and the new ones come together. While the chain still
# counts the old key, nothing is changed: a block could then lack its signature.
swap_key() {
  local power
  [ -f "$NEXT/config/priv_validator_key.json" ] || die "Make the next key first: dukat-laptop next-key"
  running || die "Start the chain first, to see which key it counts."
  power="$(node status 2> /dev/null | python3 -I -c 'import json,sys; v=json.load(sys.stdin); print((v.get("validator_info") or v["ValidatorInfo"])["voting_power"])' 2> /dev/null || true)"
  [ "$power" = 0 ] || die "The chain still counts the old key. Tell it about the new one with your wallet, and wait two blocks. Nothing was changed."
  counts "$NEXT/card.json" || die "The chain does not count the new key yet. Tell it about the key with your wallet: dukat-wallet new-key. Nothing was changed."
  systemctl --user stop "$UNIT"
  mv "$NODE_HOME/config/priv_validator_key.json" "$NODE_HOME/config/priv_validator_key.json.retired-$(date -u +%Y%m%dT%H%M%SZ)"
  mv "$NODE_HOME/data/priv_validator_state.json" "$NODE_HOME/data/priv_validator_state.json.retired-$(date -u +%Y%m%dT%H%M%SZ)"
  mv "$NEXT/config/priv_validator_key.json" "$NODE_HOME/config/"
  mv "$NEXT/data/priv_validator_state.json" "$NODE_HOME/data/"
  python3 -I -c 'import json,sys; own,new=[json.load(open(p)) for p in sys.argv[1:]]; own["signer"]=new["signer"]; json.dump(own,open(sys.argv[1],"w"),indent=2)' "$NODE_HOME/card.json" "$NEXT/card.json"
  rm -rf "$NEXT" # its key has moved, and only copies of public settings are left
  systemctl --user start "$UNIT"
  say "The validator signs with the new key now."
}

# A newer program may know how to bring more along than the old one, such as the members. It reads a copy, so the old
# chain stays as the old program left it. If it cannot read that chain, what the old program wrote is used.
carry_with_new() {
  local copy="$1/copy"
  if ! cp -a --reflink=auto "$1/chain" "$copy"; then rm -rf "$copy"; return 1; fi
  if env -i PATH=/usr/bin:/bin HOME="$copy" "$PROGRAM" workshop carry --home "$copy" > "$1/new.json" && carried "$1/new.json"; then
    mv "$1/new.json" "$1/carried.json"
  else
    rm -f "$1/new.json"
    say "The new program cannot read the old chain, so only what the old program wrote comes along:"
    carried "$1/carried.json" || return 1
  fi
  rm -rf "$copy"
}

# A new version of the program needs a new chain. The old one is put aside whole, and comes back if anything fails.
renew() {
  local id next name operator old
  [ -f "$SOURCE/dukatd.sha256" ] || die "Run \"renew\" from the repository: bash deploy/dukat-laptop.sh renew"
  [ -f "$MADE_WITH" ] && [ -x "$PROGRAM" ] || die "There is no chain here to renew."
  read -r id < <(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["chain_id"])' "$NODE_HOME/config/genesis.json")
  [[ "$id" =~ ^(.*-)([0-9]+)$ ]] || die "The chain's name $id does not end with a number."
  next="$(unused_from "${BASH_REMATCH[1]}" $((10#${BASH_REMATCH[2]} + 1)))"
  name="$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["name"])' "$NODE_HOME/card.json")"
  operator="$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["operator"])' "$NODE_HOME/card.json")"
  old="$BASE/old/$id"
  [ ! -e "$old" ] || die "$old is already there. It stays as it is."
  stop
  mkdir -p "$old"
  if ! bash "$SELF" carry "$old/carried.json"; then rm -rf "$old"; die "The chain is stopped and unchanged."; fi
  cp "$PROGRAM" "$old/dukatd"
  mv "$NODE_HOME" "$old/chain"
  if ! bash "$SELF" build || ! carry_with_new "$old" || ! CARRY="$old/carried.json" CHAIN_ID="$next" bash "$SELF" install "$name" "$operator"; then
    rm -rf "$NODE_HOME"
    mv "$old/chain" "$NODE_HOME"
    mkdir -p "$BASE/bin"
    mv "$old/dukatd" "$PROGRAM"
    rm -rf "$old"
    die "The new chain could not begin. The old one is back as it was: dukat-laptop start"
  fi
  retire "$old/chain"
  say "The old chain is in $old. Its key is put away, so it cannot sign again."
}

# ---------- the same chain with a newer program ----------

signed() { python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["height"])' "$NODE_HOME/data/priv_validator_state.json"; }

# upgrade makes the new program ready while the chain still runs, and takes it once the chain has stopped for it. If the
# new one cannot make its first block, nothing it did is kept, and the old one comes back.
upgrade() {
  local want name stopped next old
  [ -f "$SOURCE/dukatd.sha256" ] || die "Run \"upgrade\" from the repository: bash deploy/dukat-laptop.sh upgrade"
  [ -f "$MADE_WITH" ] && [ -x "$PROGRAM" ] || die "There is no chain here."
  want="$(expected)" || exit 1
  if [ "$(cat "$MADE_WITH")" = "$want" ]; then say "This chain runs this version already."; place_command; return; fi
  read -r -a stopped < <(plan) || true
  read -r -a next < <(coming) || true
  if [ -n "${stopped[*]}" ] && [ "${stopped[2]}" != "$want" ]; then
    die "The members decided for version ${stopped[0]}, and this repository has another one. Nothing was changed.
decided ${stopped[2]}
here    $want"
  fi
  make_program "$NEW_PROGRAM/dukatd"
  name="$(env -i PATH=/usr/bin:/bin HOME="$NEW_PROGRAM" "$NEW_PROGRAM/dukatd" workshop versions --home "$NEW_PROGRAM/home" | tail -n 1)" || die "The new program does not run on this computer. Nothing was changed."
  rm -rf "$NEW_PROGRAM/home"
  if [ -z "$name" ]; then die "This version cannot take over a running chain. Only a new chain can begin with it: renew. Nothing was changed."; fi
  if [ -z "${stopped[*]}" ]; then
    say "Version $name is ready, and nothing has changed yet."
    if [ "${next[2]:-}" = "$want" ]; then
      say "The chain stops for it at block ${next[1]} (now $(height)). Then run this command again."
    elif [ -n "${next[*]}" ]; then
      say "But the members decided for another program, version ${next[0]}, from block ${next[1]}."
    else
      say "The members have to decide first, in two votes with two thirds each time. This leads you through it:"
      say "  bash deploy/dukat-upgrade.sh"
      say "Or any member's wallet proposes it:"
      say "  dukat-wallet propose WALLET --title \"Version $name\" --upgrade $name --program $want"
    fi
    return
  fi
  [ "$name" = "${stopped[0]}" ] || die "The members decided for version ${stopped[0]}, and this one calls itself $name. Nothing was changed."
  if running; then systemctl --user stop "$UNIT"; fi
  backup
  old="$BASE/old/program-before-$name"
  mkdir -p "$BASE/old"
  cp "$PROGRAM" "$old"
  mv "$NEW_PROGRAM/dukatd" "$PROGRAM"
  rm -rf "$NEW_PROGRAM"
  printf '%s\n' "$want" > "$MADE_WITH"
  place_command
  if bash "$SELF" start; then printf '%s %s\n' "$name" "${stopped[1]}" >> "$VERSIONS"; say "The chain goes on with version $name. Coins, stake, votes and worlds are as they were."; return; fi
  if [ "$(signed)" -gt "${stopped[1]}" ]; then
    die "Version $name made blocks and then stopped. The chain belongs to it now, so it stays. See the lines above, then: dukat-laptop start"
  fi
  if running; then systemctl --user stop "$UNIT"; fi
  mv "$old" "$PROGRAM"
  sum "$PROGRAM" > "$MADE_WITH"
  die "Version $name could not make its first block, so the old program is back. The chain still waits at block ${stopped[1]}, and nothing is lost. To go on without the new version: dukat-laptop keep-version"
}

# keep_version is for a new version that turns out to be broken. Every validator of the chain has to do the same, or the
# chain does not go on.
keep_version() {
  local stopped
  read -r -a stopped < <(plan) || true
  [ -n "${stopped[*]}" ] || die "This chain waits for no new version."
  if [ "$(signed)" -gt "${stopped[1]}" ]; then die "Blocks after ${stopped[1]} are made already."; fi
  if running; then systemctl --user stop "$UNIT"; fi
  printf '%s\n' "${stopped[1]}" > "$SKIP"
  if [ -f "$NODE_HOME/$SHARED" ]; then say "Every computer of this chain has to do this too. More than two thirds of the stake must choose the same."; fi
  start
}

remove() {
  if [ -f "$UNIT_FILE" ]; then systemctl --user disable --quiet --now "$UNIT"; rm -f "$UNIT_FILE"; systemctl --user daemon-reload; fi
  rm -rf "$BASE/bin"
  rm -f "$COMMAND"
  say "The service and the program are gone. The chain, its key and the backups are still in $BASE."
}

if [ "${1:-}" = query ]; then
  shift
  node query "$@" --node "tcp://$RPC"
  exit
fi
case "${1:-}:$#" in
  check:1) check; say "This computer is ready." ;;
  build:1) build ;;
  install:3) install_chain "$2" "$3" ;;
  start:1) start ;;
  status:1) status ;;
  open:2) open_door "$2" ;;
  close:1) close_door ;;
  card:4) card "$2" "$3" "$4" ;;
  let-in:3) let_in "$2" "$3" ;;
  accept:2) accept "$2" ;;
  take-in:3) take_in "$2" "$3" ;;
  aside:1) aside ;;
  next-key:1) next_key ;;
  swap-key:1) swap_key ;;
  logs:1) logs ;;
  stop:1) stop ;;
  backup:1) backup ;;
  restore:2) restore "$2" ;;
  carry:2) carry "$2" ;;
  upgrade:1) upgrade ;;
  keep-version:1) keep_version ;;
  renew:1) renew ;;
  remove:1) remove ;;
  *) sed -n '2,40p' "$SELF" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
