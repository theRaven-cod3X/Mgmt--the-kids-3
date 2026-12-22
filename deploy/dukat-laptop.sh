#!/bin/bash
# Runs the dukát workshop chain with one validator on your own Linux computer: test coins only, no administrator
# password, and nothing outside this computer can reach it. The guide is docs/LAPTOP-CHAIN.md.
# For the project's server use deploy/dukat-node.sh instead.
#
#   bash deploy/dukat-laptop.sh check                    look only, change nothing
#   bash deploy/dukat-laptop.sh build                    build the program and compare its checksum
#   bash deploy/dukat-laptop.sh install NAME ADDRESS     make the signing key and the first block, start nothing
#
#   bash deploy/dukat-laptop.sh renew                    begin a new chain with this version, worlds and licences included
#
# After "build" the same commands work from any folder as "dukat-laptop":
#
#   dukat-laptop start | stop | status | logs
#   dukat-laptop backup                    stop for a moment and write the whole chain to a private file
#   dukat-laptop restore FILE              put a backup in the place of a stopped chain, which is put aside
#   dukat-laptop carry FILE                write a stopped chain's worlds and licences to a file, for a new chain
#   dukat-laptop query ...                 ask the running chain, for example: query bank balances ADDRESS
#   dukat-laptop remove                    take the service and the program away, keep the chain and its key
#
# With CARRY=FILE in front, "install" begins the new chain with what "carry" wrote.
# With MEMBERS="ADDRESS ADDRESS" in front, "install" and "renew" let more wallets vote from the first block, if this
# version of the program can.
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

# A chain goes on only with the program that began it. Other rules would give other results from the same blocks.
same_program() {
  [ -f "$NODE_HOME/config/genesis.json" ] || return 0
  if [ -f "$MADE_WITH" ] && [ "$(cat "$MADE_WITH")" = "$1" ]; then return 0; fi
  die "The chain in $NODE_HOME was begun with another version of the program. Nothing was changed. See \"When the program changes\" in docs/LAPTOP-CHAIN.md."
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

build() {
  local expected actual gobin cache="$HOME/.cache/dukat-tools"
  [ -f "$SOURCE/dukatd.sha256" ] || die "Run \"build\" from the repository: bash deploy/dukat-laptop.sh build"
  running && die "Stop the chain first: dukat-laptop stop"
  check
  expected="$(cut -d ' ' -f 1 "$SOURCE/dukatd.sha256")"
  [[ "$expected" =~ ^[0-9a-f]{64}$ ]] || die "tools/dukat-chain/dukatd.sha256 is not readable."
  same_program "$expected"
  if [ ! -f "$PROGRAM" ] || [ "$(sum "$PROGRAM")" != "$expected" ]; then
    gobin="$(find_go)" || die "Go is missing. Get it from https://go.dev/dl/ and unpack it to ~/.local/opt/go"
    say "Building. This takes a few minutes and downloads about 1 GB the first time."
    mkdir -p "$BASE/bin"
    PATH="$gobin:$PATH" GOPATH="$cache/go" GOCACHE="$cache/gocache" TOOLS="$cache" \
      GOPROXY=https://proxy.golang.org GOSUMDB=sum.golang.org nice -n 19 bash "$SOURCE/build.sh" "$PROGRAM.new"
    actual="$(sum "$PROGRAM.new")"
    say "expected $expected"
    say "built    $actual"
    [ "$actual" = "$expected" ] || { rm -f "$PROGRAM.new"; die "The checksums differ. This program was thrown away."; }
    chmod 0755 "$PROGRAM.new"
    mv "$PROGRAM.new" "$PROGRAM"
  fi
  mkdir -p "$(dirname "$COMMAND")"
  if [ "$SELF" != "$COMMAND" ]; then install -m 0755 "$SELF" "$COMMAND"; fi
  say "The program is ready: $PROGRAM"
  say "The command is ready: $COMMAND"
}

write_unit() {
  mkdir -p "$(dirname "$UNIT_FILE")"
  cat > "$UNIT_FILE" << UNIT
# Written by deploy/dukat-laptop.sh. The dukat workshop chain on this computer: test coins only.
[Unit]
Description=dukat workshop chain (test coins)
StartLimitIntervalSec=300
StartLimitBurst=5

[Service]
ExecStart=%h/.local/share/dukat-laptop/bin/dukatd start --home %h/.local/share/dukat-laptop/chain --log_no_color --log_level warn --rpc.laddr tcp://$RPC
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

install_chain() {
  local name="$1" address="$2" chain="${CHAIN_ID:-}" from=()
  [ -n "$chain" ] || chain="$(unused_from dukat-workshop-laptop- 1)"
  if used "$chain"; then die "There was already a chain named $chain on this computer. Choose a new name."; fi
  if [ -n "${CARRY:-}" ]; then from=(--carry "$(realpath "$CARRY")"); fi
  [ -x "$PROGRAM" ] || die "Build the program first: bash deploy/dukat-laptop.sh build"
  if [ -e "$NODE_HOME/config/priv_validator_key.json" ]; then die "There is already a signing key in $NODE_HOME. It stays as it is."; fi
  check
  [ ! -e "$NODE_HOME" ] || die "There is already something in $NODE_HOME. Move it aside first."
  more_members
  mkdir -p "$NODE_HOME"
  if ! (
    cd "$NODE_HOME" &&
    node workshop identity "$name" "$address" > card.json &&
    node workshop genesis card.json --chain-id "$chain" --time "$(date -u +%Y-%m-%dT%H:%M:00Z)" --quick-days "${from[@]}" "${MORE[@]}"
  ); then
    rm -rf "$NODE_HOME" # made a moment ago, and never signed a block
    die "No chain was made. The line above says why."
  fi
  printf '%s\n' "$chain" >> "$USED"
  sum "$PROGRAM" > "$MADE_WITH"
  say
  say "The public card of this validator:"
  cat "$NODE_HOME/card.json"
  say "Nothing is running yet. To start: dukat-laptop start"
}

start() {
  local first=0 now
  [ -x "$PROGRAM" ] || die "Build the program first: bash deploy/dukat-laptop.sh build"
  [ -f "$MADE_WITH" ] || die "Make the validator first: dukat-laptop install NAME ADDRESS"
  same_program "$(sum "$PROGRAM")"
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
  logs
  systemctl --user disable --quiet --now "$UNIT"
  die "The chain made no new blocks, so it is stopped again."
}

status() {
  local memory free
  if ! running; then say "The chain is not running."; return; fi
  memory="$(systemctl --user show -p MemoryCurrent --value "$UNIT")"
  [[ "$memory" =~ ^[0-9]+$ ]] || memory=0
  free="$(gb_free)"
  say "The chain is running."
  say "  block    $(height)"
  say "  memory   $((memory / 1048576)) MB of 2048"
  say "  disk     $(du -sm "$NODE_HOME" | cut -f 1) MB used, $free GB free"
  say "  wallets  RPC http://$RPC, from this computer only"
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
  [ -x "$PROGRAM" ] || die "Build the program first: bash deploy/dukat-laptop.sh build"
  rm -rf "$new"
  mkdir -p "$new"
  if ! tar -C "$new" -xzf "$1" chain || [ ! -f "$new/chain/program.sha256" ] || [ ! -f "$new/chain/config/genesis.json" ]; then
    rm -rf "$new"
    die "$1 is not a whole backup. Nothing was changed."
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
  logs:1) logs ;;
  stop:1) stop ;;
  backup:1) backup ;;
  restore:2) restore "$2" ;;
  carry:2) carry "$2" ;;
  renew:1) renew ;;
  remove:1) remove ;;
  *) sed -n '2,25p' "$SELF" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
