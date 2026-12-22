#!/bin/bash
# Prepares and runs the first validator of the dukát workshop chain beside the live sites.
# The guide that goes with it is docs/FIRST-VALIDATOR.md. Run it as root from a verified checkout
# (deploy/HOSTINGER.md#verified-setup), and read it first.
#
#   bash deploy/dukat-node.sh check                      look only, change nothing
#   bash deploy/dukat-node.sh build                      build the program and compare its checksum
#   CHAIN_ID=dukat-workshop-... bash deploy/dukat-node.sh install NAME ADDRESS
#                                                        make the signing key and the genesis, start nothing
#   bash deploy/dukat-node.sh start | status | stop
#   bash deploy/dukat-node.sh remove                     take the service and the program away, keep the data
#   bash deploy/dukat-node.sh carry FOLDER FILE          write to a file what moves to a new chain from one put aside
#   bash deploy/dukat-node.sh backup                     stop for a moment and copy the whole chain to a private file
#   bash deploy/dukat-node.sh restore FILE               put a lost chain of one validator back, start nothing
#
# For a network of several machines, in place of "install" (docs/FIRST-VALIDATOR.md, "From one to four"):
#
#   bash deploy/dukat-node.sh card NAME ADDRESS IP       make the signing key and this machine's public card
#   CHAIN_ID=... bash deploy/dukat-node.sh join TIME CARD...
#                                                        write the genesis from everybody's cards, start nothing
#
# With CARRY=FILE in front, "install" and "join" begin the new chain with what "carry" wrote.
#
# It never touches Caddy, the firewall, the game, its database or its timers. A node on its own listens on this
# machine only, and systemd blocks it from every other address. A node in a network reaches the machines on the
# cards and no others.

if [ -z "${BASH_VERSION:-}" ]; then echo "Please run this with bash." >&2; exit 1; fi
set -Eeuo pipefail
umask 022

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SOURCE="$REPO/tools/dukat-chain"
PROGRAM=/opt/dukat/bin/dukatd
NODE_HOME=/var/lib/dukat
UNIT=dukat-node.service
UNIT_FILE=/etc/systemd/system/$UNIT
PEERS="$NODE_HOME/peers" # the other machines of a network, one IP address a line
MADE_WITH="$NODE_HOME/program.sha256" # the program that wrote this chain's first block
LOW_DISK=20 # GB: below this, status says so, because the live sites share the disk
BUILD_SOURCE=/var/cache/dukat-source
BUILD_CACHE=/var/cache/private/dukat-build
CARRIED="$NODE_HOME/carried.json"
BACKUPS=/var/backups/dukat

say() { printf '%s\n' "$*"; }
die() { printf '\nSTOPPED: %s\n' "$*" >&2; exit 1; }
trap 'printf "\nSTOPPED at line %s. The live sites were not touched.\n" "$LINENO" >&2' ERR

[ "$(id -u)" = 0 ] || die "Run this as root."

node() { runuser -u dukat -- env -i PATH=/usr/bin:/bin HOME="$NODE_HOME" "$PROGRAM" "$@" --home "$NODE_HOME"; }
field() { python3 -I -c 'import json,sys; print(json.load(sys.stdin)["sync_info"][sys.argv[1]])' "$1"; }
height() { node status 2> /dev/null | field latest_block_height 2> /dev/null || printf 0; }
running() { systemctl is-active --quiet "$UNIT"; }
connected() {
  python3 -I -c 'import json,urllib.request as u; print(json.load(u.build_opener(u.ProxyHandler({})).open("http://127.0.0.1:26657/net_info", timeout=5))["result"]["n_peers"])' 2> /dev/null || printf 0
}

gb_free() { printf %s $(($(df --output=avail -k /var | tail -n 1) / 1048576)); }

remember_program() { sha256sum "$PROGRAM" | cut -d ' ' -f 1 > "$MADE_WITH"; }

# A chain goes on only with the program that began it. Other rules would give other results from the same blocks.
same_program() {
  [ -f "$NODE_HOME/config/genesis.json" ] || return 0
  if [ -f "$MADE_WITH" ] && [ "$(cat "$MADE_WITH")" = "$1" ]; then return 0; fi
  say "The chain in $NODE_HOME was begun with another version of the program, and cannot change to this one."
  say "Nothing was changed. To begin a new workshop with this version, see \"When the program changes\" in"
  say "docs/FIRST-VALIDATOR.md."
  die "This version does not belong to the chain on this server."
}

chain_of() { python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["chain_id"])' "$1"; }

# A payment signed for one chain is also valid on any other chain with the same name, so a name is used once.
# This sees the chains on this server only. Whoever types the name has to know about the others.
new_name() {
  local genesis
  [ -n "$1" ] || die "Give the new chain a name that no chain of yours ever had, for example: CHAIN_ID=dukat-workshop-2 bash deploy/dukat-node.sh ..."
  [[ "$1" =~ ^dukat-workshop-[a-z0-9-]{1,30}$ ]] || die "A workshop's name is dukat-workshop- and then small letters, digits or dashes."
  for genesis in "$NODE_HOME"*/config/genesis.json; do
    [ -f "$genesis" ] || continue
    [ "$(chain_of "$genesis")" != "$1" ] || die "$1 is already the name of the chain in ${genesis%/config/genesis.json}. A new chain needs a new name."
  done
}

check() {
  local free memory port ok=1
  say "Looking at this server. Nothing is changed."
  [ "$(uname -m)" = x86_64 ] || { say "  no   this program is built for x86_64"; ok=0; }
  free="$(gb_free)"
  memory=$(($(awk '/^MemAvailable/ {print $2}' /proc/meminfo) / 1048576))
  if [ "$free" -ge 40 ]; then say "  yes  $free GB of disk free"; else say "  no   $free GB of disk free, 40 needed"; ok=0; fi
  if [ "$memory" -ge 6 ]; then say "  yes  $memory GB of memory free"; else say "  no   $memory GB of memory free, 6 needed"; ok=0; fi
  if ! running; then
    for port in 26656 26657; do
      if [ -n "$(ss -Hltn "sport = :$port")" ]; then say "  no   port $port is taken"; ok=0; else say "  yes  port $port is free"; fi
    done
  fi
  if systemctl cat game.service > /dev/null 2>&1; then
    if systemctl is-active --quiet game; then say "  yes  the game is running"; else say "  no   the game is not running: look at that first"; ok=0; fi
  fi
  [ "$ok" = 1 ] || die "Something above says no."
}

build() {
  local expected actual
  check
  expected="$(cut -d ' ' -f 1 "$SOURCE/dukatd.sha256")"
  [[ "$expected" =~ ^[0-9a-f]{64}$ ]] || die "tools/dukat-chain/dukatd.sha256 is not readable."
  same_program "$expected"
  command -v go > /dev/null || apt-get install -y --no-install-recommends golang-go
  command -v curl > /dev/null || apt-get install -y --no-install-recommends curl ca-certificates
  rm -rf "$BUILD_SOURCE"
  install -d -m 0755 "$BUILD_SOURCE"
  cp -R "$REPO/tools/worldchain" "$SOURCE" "$BUILD_SOURCE/"
  chmod -R a+rX "$BUILD_SOURCE"
  say "Building. This takes 10 to 25 minutes, at low priority, so the sites stay fast."
  # A user that exists only for this build, with no rights, at most one and a half processors and 5 GB.
  systemd-run --quiet --wait --pipe --collect --unit=dukat-build \
    -p DynamicUser=yes -p CacheDirectory=dukat-build -p ProtectHome=yes -p ProtectSystem=strict -p PrivateDevices=yes \
    -p Nice=19 -p IOSchedulingClass=idle -p CPUQuota=150% -p MemoryMax=5G -p MemorySwapMax=0 \
    -p WorkingDirectory="$BUILD_SOURCE/dukat-chain" \
    -E HOME=/var/cache/dukat-build -E GOPATH=/var/cache/dukat-build/go -E GOCACHE=/var/cache/dukat-build/cache \
    -E GOPROXY=https://proxy.golang.org -E GOSUMDB=sum.golang.org -E GOFLAGS=-p=2 -E TOOLS=/var/cache/dukat-build/tools \
    -- /bin/bash ./build.sh /var/cache/dukat-build/dukatd
  actual="$(sha256sum "$BUILD_CACHE/dukatd" | cut -d ' ' -f 1)"
  say "expected $expected"
  say "built    $actual"
  [ "$actual" = "$expected" ] || die "The checksums differ. Do not use this program. Ask before going on."
  install -D -m 0755 -o root -g root "$BUILD_CACHE/dukatd" "$PROGRAM"
  rm -rf "$BUILD_SOURCE" "$BUILD_CACHE" /var/cache/dukat-build
  say "The program is ready: $PROGRAM"
}

write_unit() {
  cat > "$UNIT_FILE" << 'UNIT'
# Written by deploy/dukat-node.sh. The first validator of the dukát workshop chain: test coins only.
[Unit]
Description=dukat workshop validator
After=network.target
StartLimitIntervalSec=300
StartLimitBurst=5

[Service]
User=dukat
Group=dukat
ExecStart=/opt/dukat/bin/dukatd start --home /var/lib/dukat --log_no_color --log_level warn
Restart=on-failure
RestartSec=10
TimeoutStopSec=60
StateDirectory=dukat
StateDirectoryMode=0700
UMask=0077

# The live sites come first. This node may use half a processor and 2 GB, and is stopped before they are.
Nice=10
CPUWeight=20
CPUQuota=50%
IOWeight=20
MemoryHigh=1500M
MemoryMax=2G
MemorySwapMax=0
OOMScoreAdjust=800
Environment=GOMEMLIMIT=1200MiB
LimitNOFILE=8192

# This machine only, whatever the node's own settings say. A network adds the machines on its cards.
IPAddressDeny=any
IPAddressAllow=localhost

NoNewPrivileges=true
PrivateTmp=true
PrivateDevices=true
ProtectSystem=strict
ProtectHome=true
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectKernelLogs=true
ProtectControlGroups=true
ProtectClock=true
ProtectHostname=true
ProtectProc=invisible
InaccessiblePaths=-/etc/game -/var/lib/game -/opt/game
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
RestrictNamespaces=true
RestrictRealtime=true
RestrictSUIDSGID=true
LockPersonality=true
# MemoryDenyWriteExecute is left out on purpose: a library in the program makes machine code while it starts.
CapabilityBoundingSet=
SystemCallArchitectures=native
SystemCallFilter=@system-service

[Install]
WantedBy=multi-user.target
UNIT
  if [ -f "$PEERS" ]; then
    while read -r peer; do sed -i "/^IPAddressAllow=localhost$/a IPAddressAllow=$peer" "$UNIT_FILE"; done < "$PEERS"
  fi
  chmod 0644 "$UNIT_FILE"
  systemctl daemon-reload
}

prepare_home() {
  [ -x "$PROGRAM" ] || die "Build the program first: bash deploy/dukat-node.sh build"
  if [ -e "$NODE_HOME/config/priv_validator_key.json" ]; then die "This server already has a signing key in $NODE_HOME. It stays as it is."; fi
  check
  id -u dukat > /dev/null 2>&1 || useradd --system --user-group --home-dir "$NODE_HOME" --no-create-home --shell /usr/sbin/nologin dukat
  install -d -m 0700 -o dukat -g dukat "$NODE_HOME"
}

# take_carried readies the options that begin a chain with what an earlier one hands over. The node's own user
# has to be able to read the file.
FROM=()
take_carried() {
  [ -n "${CARRY:-}" ] || return 0
  install -m 0600 -o dukat -g dukat "$CARRY" "$CARRIED"
  FROM=(--carry "$CARRIED")
}

# carry reads the folder of a stopped chain that was put aside. The program that is here now does it, because an
# older one does not know everything that moves. It works on a copy, so the old folder stays as it is.
carry() {
  local old="$1" file="$2" copy="$BUILD_SOURCE-carry" need
  [ -x "$PROGRAM" ] || die "Build the program first: bash deploy/dukat-node.sh build"
  if running; then die "Stop the validator first: bash deploy/dukat-node.sh stop"; fi
  [ -d "$old/data/application.db" ] && [ -f "$old/config/genesis.json" ] || die "There is no chain in $old."
  [ "$(realpath "$old")" != "$NODE_HOME" ] || die "Put the old chain aside first: mv $NODE_HOME $NODE_HOME-old"
  [ ! -e "$file" ] || die "$file is already there. It stays as it is."
  need=$(($(du -sk "$old/data/application.db" | cut -f 1) / 1048576 + 1))
  [ "$(gb_free)" -gt "$need" ] || die "A copy of the chain needs $need GB of free disk."
  trap "rm -rf ${copy@Q} ${file@Q}.part" EXIT
  umask 077
  rm -rf "$copy"
  mkdir -p "$copy/data" "$copy/config"
  # The signing key is not among these.
  cp -a "$old/data/application.db" "$copy/data/"
  cp "$old/config/genesis.json" "$copy/config/"
  if [ -d "$old/wasm" ]; then cp -a "$old/wasm" "$copy/"; fi
  chown -R dukat:dukat "$copy"
  (cd "$copy" && runuser -u dukat -- env -i PATH=/usr/bin:/bin HOME="$copy" "$PROGRAM" workshop carry --home "$copy") > "$file.part" || die "Nothing was written."
  python3 -I -c 'import json,sys; c=json.load(open(sys.argv[1])); a=c.get("assembly") or {}; print("From %s, block %s: %d worlds, %d licences, %d members and %d verdicts of juries." % (c["chain_id"], c["height"], len(c["worlds"] or []), len(c["licences"] or []), len(a.get("members") or []), len(a.get("facts") or [])))' "$file.part"
  mv "$file.part" "$file"
  say "sha256 $(sha256sum "$file" | cut -d ' ' -f 1)"
}

# The signing key and the record of what it signed last are only ever copied together, with the node stopped.
backup() {
  local was=0 file ok=1
  [ -f "$NODE_HOME/config/genesis.json" ] && [ -f "$MADE_WITH" ] || die "There is no chain here to back up."
  file="$BACKUPS/$(chain_of "$NODE_HOME/config/genesis.json")-$(date -u +%Y%m%dT%H%M%SZ).tar.gz"
  install -d -m 0700 -o root -g root "$BACKUPS"
  [ ! -e "$file" ] || die "$file is already there. It stays as it is."
  if running; then was=1; systemctl stop "$UNIT"; fi
  (umask 077; tar -C "$NODE_HOME" -czf "$file.part" .) || ok=0
  if [ "$was" = 1 ]; then systemctl start "$UNIT"; fi
  [ "$ok" = 1 ] || { rm -f "$file.part"; die "No backup was written."; }
  mv "$file.part" "$file"
  say "Written: $file ($(du -m "$file" | cut -f 1) MB)"
  say "sha256 $(sha256sum "$file" | cut -d ' ' -f 1)"
  say "It holds the key that signs blocks. Keep it private, and never run it while the chain it came from still runs."
}

# Only for a chain of one validator. In a network the others remember what this key signed after the backup, and
# signing those blocks again costs a part of the stake and the licence.
restore() {
  local new="$NODE_HOME.restoring" answer
  [ -f "$1" ] || die "There is no file $1."
  [ -x "$PROGRAM" ] || die "Build the program first: bash deploy/dukat-node.sh build"
  if running; then die "Stop the validator first: bash deploy/dukat-node.sh stop"; fi
  [ ! -e "$NODE_HOME" ] || die "$NODE_HOME is already there. It stays as it is."
  [ ! -e "$new" ] || die "$new is left from an earlier try. Look at it, and take it away first."
  python3 -I - "$1" << 'PY' || die "This file is not a whole backup of a chain of one validator. Nothing was changed."
import sys, tarfile
need = {"config/genesis.json", "config/priv_validator_key.json", "data/priv_validator_state.json", "program.sha256"}
seen = set()
try:
    with tarfile.open(sys.argv[1], "r:gz") as t:
        for m in t:
            name = m.name.removeprefix("./")
            if name.startswith("/") or ".." in name.split("/") or not (m.isfile() or m.isdir()) or (m.isfile() and name in seen):
                sys.exit("It holds something that no backup has.")
            if m.isfile():
                seen.add(name)
except (tarfile.TarError, OSError, EOFError):
    sys.exit("It cannot be read to its end.")
if "peers" in seen:
    sys.exit("It comes from a network of several validators. Going back to an old record there means signing twice.")
if need - seen:
    sys.exit("The signing key, its record, the genesis or the program's checksum is missing.")
PY
  say "The key in this backup may sign on one machine only. If the chain it came from still runs anywhere, stop here."
  read -r -p "Type \"the old one is gone\" to go on: " answer || answer=""
  [ "$answer" = "the old one is gone" ] || die "Nothing was changed."
  id -u dukat > /dev/null 2>&1 || useradd --system --user-group --home-dir "$NODE_HOME" --no-create-home --shell /usr/sbin/nologin dukat
  install -d -m 0700 -o root -g root "$new"
  if ! tar -C "$new" --no-same-owner -xzf "$1"; then rm -rf "$new"; die "The backup could not be unpacked. Nothing was changed."; fi
  if [ "$(cat "$new/program.sha256")" != "$(sha256sum "$PROGRAM" | cut -d ' ' -f 1)" ]; then
    rm -rf "$new"
    die "The chain in this backup was begun with another version of the program. Nothing was changed."
  fi
  chown -R dukat:dukat "$new"
  chmod 0700 "$new"
  mv "$new" "$NODE_HOME"
  say "$(chain_of "$NODE_HOME/config/genesis.json") is back in $NODE_HOME, as it was when the backup was made. What happened later is lost."
  say "Nothing is running yet. To start: bash deploy/dukat-node.sh start"
}

card() {
  prepare_home
  (
    umask 077
    cd "$NODE_HOME"
    node workshop identity "$1" "$2" --address "$3:26656" > "$NODE_HOME/card.json" || { rm -f "$NODE_HOME/card.json"; exit 1; }
    chown dukat:dukat "$NODE_HOME/card.json"
  )
  say "Send this card to the others. Everything on it is public:"
  cat "$NODE_HOME/card.json"
  say "Send nothing else from $NODE_HOME, ever. When you have everybody's card, use \"join\"."
}

join() {
  local at="$1" chain="${CHAIN_ID:-}" n=0 path cards=()
  shift
  [ -f "$NODE_HOME/card.json" ] || die "Make this machine's card first: bash deploy/dukat-node.sh card NAME ADDRESS IP"
  [ ! -e "$NODE_HOME/config/genesis.json" ] || die "This node already belongs to a chain. It stays as it is."
  new_name "$chain"
  [ "$#" -ge 4 ] || die "A network has at least four validators. With fewer, one failure stops it."
  install -d -m 0700 -o dukat -g dukat "$NODE_HOME/cards"
  for path in "$@"; do
    n=$((n + 1))
    install -m 0600 -o dukat -g dukat "$path" "$NODE_HOME/cards/$n.json"
    cards+=("$NODE_HOME/cards/$n.json")
  done
  take_carried
  (
    cd "$NODE_HOME"
    node workshop genesis "${cards[@]}" --chain-id "$chain" --time "$at" --quick-days "${FROM[@]}"
  )
  remember_program
  python3 -I - "$NODE_HOME/card.json" "${cards[@]}" > "$PEERS" << 'PY'
import ipaddress, json, sys
own, *cards = [json.load(open(p)) for p in sys.argv[1:]]
for c in cards:
    if c["node"] != own["node"]:
        print(ipaddress.ip_address(c["address"].rsplit(":", 1)[0].strip("[]")))
PY
  say
  say "Compare the sha256 above with the others. If one differs, nobody starts."
  say "This script leaves the firewall alone. If this machine has ufw, let the others in yourself:"
  while read -r path; do say "  ufw allow proto tcp from $path to any port 26656"; done < "$PEERS"
  say "Nothing is running yet. To start: bash deploy/dukat-node.sh start"
}

install_node() {
  local name="$1" address="$2" chain="${CHAIN_ID:-}"
  new_name "$chain"
  prepare_home
  take_carried
  (
    umask 077
    cd "$NODE_HOME"
    node workshop identity "$name" "$address" > "$NODE_HOME/card.json"
    chown dukat:dukat "$NODE_HOME/card.json"
    node workshop genesis "$NODE_HOME/card.json" --chain-id "$chain" --time "$(date -u +%Y-%m-%dT%H:%M:00Z)" --quick-days "${FROM[@]}"
  )
  remember_program
  say
  say "The public card of this validator:"
  cat "$NODE_HOME/card.json"
  say "Nothing is running yet. To start: bash deploy/dukat-node.sh start"
}

start() {
  local first now
  [ -x "$PROGRAM" ] || die "Build the program first: bash deploy/dukat-node.sh build"
  [ -f "$NODE_HOME/config/genesis.json" ] || die "Install the node first."
  same_program "$(sha256sum "$PROGRAM" | cut -d ' ' -f 1)"
  if running; then status; return; fi
  check
  write_unit
  systemctl reset-failed "$UNIT" 2> /dev/null || true
  systemctl enable --quiet "$UNIT"
  systemctl start "$UNIT" || true
  first=0
  say "Waiting for new blocks."
  for _ in $(seq 1 45); do
    sleep 2
    if [ "$(systemctl show -p NRestarts --value "$UNIT")" -ge 2 ] || systemctl is-failed --quiet "$UNIT"; then break; fi
    now="$(height)"
    if [ "$first" = 0 ]; then first="$now"; fi
    if [ "$first" -gt 0 ] && [ "$now" -ge $((first + 3)) ]; then status; return; fi
  done
  if [ -f "$PEERS" ] && running && [ "$(systemctl show -p NRestarts --value "$UNIT")" -lt 2 ]; then
    say "The validator runs and waits. A network makes blocks when more than two thirds of its validators are there"
    say "and its start time has come. Look again with: bash deploy/dukat-node.sh status"
    return
  fi
  journalctl -u "$UNIT" -n 20 --no-pager
  systemctl disable --quiet --now "$UNIT"
  die "The node made no new blocks, so it is stopped again. Send the lines above to whoever helps you."
}

status() {
  local memory free
  if ! running; then say "The validator is not running."; return; fi
  memory="$(systemctl show -p MemoryCurrent --value "$UNIT")"
  [[ "$memory" =~ ^[0-9]+$ ]] || memory=0
  say "The validator is running."
  say "  block    $(height)"
  say "  memory   $((memory / 1048576)) MB of 2048"
  free="$(gb_free)"
  say "  disk     $(du -sm "$NODE_HOME" | cut -f 1) MB used, $free GB free on this server"
  say "  doors    $(ss -Hltnp | awk '/dukatd/ {print $4}' | tr '\n' ' ')"
  if [ -f "$PEERS" ]; then say "  others   $(connected) of $(wc -l < "$PEERS") connected"; fi
  say "  reserve  $(node query dukat reserve | awk -F '"' '/balance/ {printf "%.6f", $2 / 1000000}') test dukáty left to pay validators"
  if [ "$free" -lt "$LOW_DISK" ]; then
    say
    say "LOW DISK: under $LOW_DISK GB are free, and the live sites share this disk. Stop the validator until there is more:"
    say "  bash deploy/dukat-node.sh stop"
  fi
}

stop() { systemctl disable --quiet --now "$UNIT"; say "The validator is stopped. Its key and its blocks are still in $NODE_HOME."; }

remove() {
  if [ -f "$UNIT_FILE" ]; then systemctl disable --quiet --now "$UNIT"; rm -f "$UNIT_FILE"; systemctl daemon-reload; fi
  rm -rf /opt/dukat "$BUILD_SOURCE" "$BUILD_CACHE" /var/cache/dukat-build
  say "The service and the program are gone. The signing key and the blocks are still in $NODE_HOME."
}

if [ "${1:-}" = join ] && [ "$#" -ge 3 ]; then shift; join "$@"; exit; fi
case "${1:-}:$#" in
  check:1) check; say "This server is ready." ;;
  build:1) build ;;
  install:3) install_node "$2" "$3" ;;
  card:4) card "$2" "$3" "$4" ;;
  start:1) start ;;
  status:1) status ;;
  stop:1) stop ;;
  remove:1) remove ;;
  carry:3) carry "$2" "$3" ;;
  backup:1) backup ;;
  restore:2) restore "$2" ;;
  *) sed -n '2,26p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
