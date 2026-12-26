#!/bin/bash
# Runs more validators of your practice chain on this same computer, each in a Linux container of its own: test coins
# only, no administrator password, and no other computer can reach them. The guide is docs/MACHINES.md.
# The chain itself is the one that dukat-laptop runs, and it has to run already.
#
#   bash dukat-machines.sh check                 look only, change nothing
#   bash dukat-machines.sh up WALLET...          one machine for each wallet: make it, join the chain, start it
#   bash dukat-machines.sh next                  do the next step to a validator, or say when to come back. Run it again
#                                                until it says that every machine signs
#   bash dukat-machines.sh status                every machine: running, block, memory, signing
#   bash dukat-machines.sh stop machine-1        let one stand still, also after a restart
#   bash dukat-machines.sh start [machine-1]     let it go on, or all of them
#   bash dukat-machines.sh logs machine-1
#   bash dukat-machines.sh upgrade               after "dukat-laptop upgrade": the machines go on with the same version
#   bash dukat-machines.sh remove machine-1      take a machine away for good. Its folder is put aside, not deleted
#
# WALLET is the name of a wallet in dukat-wallet on this computer, or a public address. The key that signs blocks is
# made inside each machine. The wallet's key stays in dukat-wallet, which asks you for the passphrase itself and shows
# what you sign. This script sees neither.

if [ -z "${BASH_VERSION:-}" ]; then echo "Please run this with bash." >&2; exit 1; fi
set -Eeuo pipefail
umask 077

HERE="$(dirname "$(realpath "${BASH_SOURCE[0]}")")"
LAPTOP="$HOME/.local/share/dukat-laptop"
BASE="$HOME/.local/share/dukat-machines"
UNITS="$HOME/.config/containers/systemd"
WALLETS="$HOME/.dukat-wallet"
MOST=6
MEMORY=1024 # MB, the most one machine gets
NEEDS=600   # MB of free memory to have for each new machine
LOW_DISK=20 # GB

say() { printf '%s\n' "$*"; }
die() { printf '\nSTOPPED: %s\n' "$*" >&2; exit 1; }
trap 'printf "\nSTOPPED at line %s.\n" "$LINENO" >&2' ERR
[ "$(id -u)" != 0 ] || die "Run this as yourself, without sudo."

sum() { sha256sum "$1" | cut -d ' ' -f 1; }
gb_free() { printf %s $(($(df --output=avail -k "$HOME" | tail -n 1) / 1048576)); }
mb_free() { printf %s $(($(awk '/^MemAvailable/ {print $2}' /proc/meminfo) / 1024)); }
machines() { local d; for d in "$BASE"/machine-*/; do [ ! -f "$d/card.json" ] || basename "$d"; done; }
ip_of() { printf '127.0.0.%s' $((10 + ${1#machine-})); }
field() { python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))[sys.argv[2]])' "$1" "$2"; }
running() { systemctl --user is-active --quiet "dukat-$1.service"; }
image_for() { printf 'localhost/dukat-node:%s' "${1:0:16}"; }
known() { [[ "$1" =~ ^machine-[1-9]$ ]] && [ -f "$BASE/$1/card.json" ] || die "There is no machine called \"$1\". See: status"; }
laptop() {
  local at
  for at in "$HERE/dukat-laptop.sh" "$HOME/.local/bin/dukat-laptop"; do
    if [ -f "$at" ]; then bash "$at" "$@"; return; fi
  done
  die "dukat-laptop.sh is missing. It belongs beside this script."
}
laptop_setting() { sed -n '/^\[p2p\]$/,/^\[/s/^'"$1"' = "\(.*\)"$/\1/p' "$LAPTOP/chain/config/config.toml"; }

wallet() {
  local at
  for at in "$HERE/dukat-wallet" "$HOME/.local/opt/dukat-desktop/lib/Dukat/bin/dukat-wallet" /usr/lib/Dukat/bin/dukat-wallet "$(command -v dukat-wallet || true)"; do
    if [ -n "$at" ] && [ -x "$at" ] && "$at" validator --help > /dev/null 2>&1; then printf %s "$at"; return; fi
  done
  die "dukat-wallet is missing, or too old for this. Use the one that came with this script."
}

# ask puts a question to a node: status, or any other of its public pages. The machines have ports of their own, so that
# dukat-laptop finds its own ones free.
ask() { # IP PAGE
  python3 -I -c '
import sys, urllib.request
door = urllib.request.build_opener(urllib.request.ProxyHandler({}))
sys.stdout.write(door.open(f"http://{sys.argv[1]}:{sys.argv[2]}/{sys.argv[3]}", timeout=5).read().decode())' "$1" "$([ "$1" = 127.0.0.1 ] && echo 26657 || echo 26667)" "$2" 2> /dev/null
}
# state prints a node's block, whether it still catches up, and its power as a validator.
state() { ask "$1" status | python3 -I -c '
import json, sys
s = json.load(sys.stdin)["result"]
print(s["sync_info"]["latest_block_height"], str(s["sync_info"]["catching_up"]).lower(), s["validator_info"]["voting_power"])' 2> /dev/null || true; }

check() { # HOW MANY
  local ok=1 free
  yes() { say "  yes  $*"; }
  no() { say "  no   $*"; ok=0; }
  if ! command -v podman > /dev/null; then
    no "Podman runs the containers, and it is not installed. It needs your administrator password once: sudo apt install podman"
  elif ! podman info > /dev/null 2>&1; then
    no "Podman is installed but does not work for this user. \"podman info\" says why"
  else
    yes "$(podman --version), without administrator rights"
    if [ -x /usr/lib/systemd/user-generators/podman-user-generator ]; then yes "it can run containers as services"; else no "this Podman cannot run containers as services. It has to be 4.6 or newer"; fi
  fi
  if systemctl --user show-environment > /dev/null 2>&1; then yes "background services work for this user"; else no "systemd does not run services for this user"; fi
  if [ -f "$LAPTOP/chain/program.sha256" ] && [ -n "$(state 127.0.0.1)" ]; then yes "the chain runs on this computer"; else no "there is no running chain on this computer. Start it first: dukat-laptop start"; fi
  if [ -f "$LAPTOP/chain/config/genesis.json" ] && ! grep -qE '"chain_id": ?"dukat-workshop-' "$LAPTOP/chain/config/genesis.json"; then no "this is not a practice chain"; fi
  free="$(gb_free)"
  if [ "$free" -ge "$LOW_DISK" ]; then yes "$free GB of disk free"; else no "$free GB of disk free, $LOW_DISK needed"; fi
  free="$(mb_free)"
  if [ "$free" -ge $((NEEDS * $1)) ]; then yes "$free MB of memory free, $((NEEDS * $1)) wanted for $1 new machines"; else no "$free MB of memory free, $((NEEDS * $1)) wanted for $1 new machines. Close something, or begin with fewer"; fi
  [ "$ok" = 1 ] || die "Something above says no. Nothing was changed."
}

# The image holds the node program and nothing else: no shell, no other files, nothing downloaded. It is the very
# program that this chain runs with.
make_image() { # PROGRAM
  local image part
  image="$(image_for "$(sum "$1")")"
  if podman image exists "$image"; then return; fi
  say "Making the machines' image from the program that this chain runs."
  part="$(mktemp -d "$BASE/image.XXXX")"
  cp "$1" "$part/dukatd"
  chmod 0755 "$part/dukatd"
  printf 'FROM scratch\nCOPY dukatd /dukatd\nENTRYPOINT ["/dukatd"]\n' > "$part/Containerfile"
  podman build --quiet --network none --tag "$image" "$part" > /dev/null
  rm -rf "$part" # a copy made a moment ago
}

# Systemd reads this through Podman's own generator (Quadlet). "off" leaves out the part that starts it at login.
write_unit() { # MACHINE on|off
  local memory=$((MEMORY * 1048576))
  mkdir -p "$UNITS"
  cat > "$UNITS/dukat-$1.container" << UNIT
# Written by deploy/dukat-machines.sh. A validator of the practice chain in a container: test coins only.
[Unit]
Description=dukat practice chain, $1 (test coins)
StartLimitIntervalSec=300
StartLimitBurst=5

[Container]
Image=$(image_for "$(cat "$BASE/$1/program.sha256")")
Pull=never
ContainerName=dukat-$1
Exec=start --home /home --log_no_color --log_level warn
Volume=$BASE/$1:/home
Environment=GOMEMLIMIT=$((MEMORY * 6 / 10))MiB
# The nodes meet on addresses that exist only inside this computer (127.0.0.x).
Network=host
ReadOnly=true
DropCapability=all
NoNewPrivileges=true
PodmanArgs=--stop-timeout=50

[Service]
Restart=always
RestartSec=10
TimeoutStopSec=70
# Your own work comes first.
Nice=10
CPUWeight=20
CPUQuota=100%
MemoryHigh=$((memory * 8 / 10))
MemoryMax=$memory
UNIT
  if [ "$2" = on ]; then printf '\n[Install]\nWantedBy=default.target\n' >> "$UNITS/dukat-$1.container"; fi
  systemctl --user daemon-reload
}

# wire writes into each machine's settings where it listens and whom it knows: the chain's first node and every other
# machine. A stranger gets no seat. It prints the machines whose settings changed.
wire() {
  python3 -I - "$BASE" "$(field "$LAPTOP/chain/card.json" node)@$(laptop_setting external_address)" << 'PY'
import glob, json, os, re, sys
base, first = sys.argv[1:]
cards = {os.path.basename(os.path.dirname(p)): json.load(open(p)) for p in sorted(glob.glob(base + "/machine-*/card.json"))}
for name, card in cards.items():
    path = f"{base}/{name}/config/config.toml"
    old = open(path, encoding="utf-8").read()
    peers = [first] + [f'{c["node"]}@{c["address"]}' for n, c in cards.items() if n != name]
    ip = card["address"].split(":")[0]
    want = {
        "rpc": {"laddr": f'"tcp://{ip}:26667"'},
        "p2p": {
            "laddr": f'"tcp://{card["address"]}"', "external_address": f'"{card["address"]}"',
            "persistent_peers": '"%s"' % ",".join(peers), "unconditional_peer_ids": '"%s"' % ",".join(p.split("@")[0] for p in peers),
            "addr_book_strict": "false", "allow_duplicate_ip": "true", "max_num_inbound_peers": "0", "max_num_outbound_peers": "0",
        },
    }
    text = old
    for part, settings in want.items():
        start = text.index(f"\n[{part}]\n")
        end = text.index("\n[", start + 6)
        lines = text[start:end]
        for key, value in settings.items():
            lines, n = re.subn(rf"^{key} = .*$", lambda _: f"{key} = {value}", lines, flags=re.M)
            if n != 1:
                sys.exit(f"{key} is not in {path}")
        text = text[:start] + lines + text[end:]
    if text != old:
        with open(path + ".new", "w", encoding="utf-8") as f:
            f.write(text)
        os.replace(path + ".new", path)
        print(name)
PY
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

# same tells whether two addresses name one wallet: only the word in front and the last six letters differ.
key_in() { local x="${1#*1}"; printf %s "${x%??????}"; }

# make_card lets the new machine make its signing key and its public card. No network is needed for that.
make_card() { # MACHINE ADDRESS
  local ip dir="$BASE/$1"
  ip="$(ip_of "$1")"
  mkdir -p "$dir"
  sum "$LAPTOP/bin/dukatd" > "$dir/program.sha256"
  if ! podman run --rm --network none --read-only --cap-drop all --security-opt no-new-privileges --volume "$dir:/home" \
    "$(image_for "$(cat "$dir/program.sha256")")" workshop identity "$1" "$2" --home /home > "$dir/card.part"; then
    rm -rf "$dir" # made a moment ago, and never signed a block
    die "No machine was made. The line above says why."
  fi
  python3 -I -c 'import json,sys; c=json.load(open(sys.argv[1])); c["address"]=sys.argv[2]; json.dump(c,open(sys.argv[3],"w"),indent=2)' "$dir/card.part" "$ip:26666" "$dir/card.json"
  rm "$dir/card.part"
}

# join lets every machine that has no first block yet into the chain. If it is interrupted, "start" goes on with it.
join() {
  local name
  if [ -z "$(laptop_setting external_address)" ]; then laptop open 127.0.0.1; fi
  for name in $(machines); do
    if [ -f "$BASE/$name/config/genesis.json" ]; then continue; fi
    if [ ! -f "$BASE/$name/invitation.json" ]; then laptop let-in "$BASE/$name/card.json" "$BASE/$name/invitation.json" > /dev/null; fi
    laptop take-in "$BASE/$name/invitation.json" "$BASE/$name"
    say "$name was let in."
  done
  for name in $(wire); do
    if running "$name"; then systemctl --user restart "dukat-$name.service"; fi
  done
}

up() {
  local who address name sure taken now new=() n=0
  check "$#"
  [ "$(sum "$LAPTOP/bin/dukatd")" = "$(cat "$LAPTOP/chain/program.sha256")" ] || die "The program on this computer is not the one its chain runs."
  if [ "$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["chain_id"])' "$LAPTOP/chain/config/genesis.json")" != "$(cat "$BASE/chain" 2> /dev/null || true)" ] && [ -n "$(machines)" ]; then
    die "The machines here belong to another chain, $(cat "$BASE/chain"). Take them away first: remove"
  fi
  taken=" $(key_in "$(field "$LAPTOP/chain/card.json" operator)") "
  for name in $(machines); do taken+="$(key_in "$(field "$BASE/$name/card.json" operator)") "; done
  local addresses=()
  for who in "$@"; do
    address="$(address_of "$who")" || exit 1
    [[ "$taken" != *" $(key_in "$address") "* ]] || die "\"$who\" runs a validator already. Each machine needs a wallet of its own. Nothing was changed."
    taken+="$(key_in "$address") "
    addresses+=("$address")
  done
  for address in "${addresses[@]}"; do
    while n=$((n + 1)); [ -e "$BASE/machine-$n" ]; do :; done
    [ "$n" -le "$MOST" ] || die "More than $MOST machines are too many for one computer. Nothing was changed."
    if [ -n "$(ss -Hltn "src $(ip_of "machine-$n")")" ]; then die "Something else listens on $(ip_of "machine-$n"). Nothing was changed."; fi
    new+=("machine-$n")
  done
  if [ -t 0 ]; then
    say
    say "This makes ${new[*]} and lets them read the chain. The chain on this computer restarts a few times for that,"
    read -r -p "for some seconds each. They are no validators yet. Go on? Type yes: " sure
    [ "$sure" = yes ] || die "Nothing was changed."
  fi

  mkdir -p "$BASE"
  python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["chain_id"])' "$LAPTOP/chain/config/genesis.json" > "$BASE/chain"
  make_image "$LAPTOP/bin/dukatd"
  n=0
  for name in "${new[@]}"; do make_card "$name" "${addresses[$n]}"; n=$((n + 1)); done
  for name in "${new[@]}"; do write_unit "$name" on; done
  start
  say "Waiting until every machine has the chain's blocks."
  for _ in $(seq 1 120); do
    sleep 5
    n=0
    for name in "${new[@]}"; do
      read -r -a now < <(state "$(ip_of "$name")") || true
      if [ "${now[1]:-}" = false ] && [ "${now[0]}" -gt 1 ]; then n=$((n + 1)); fi
    done
    if [ "$n" = "${#new[@]}" ]; then break; fi
  done
  status
  say
  if [ "$n" = "${#new[@]}" ]; then
    say "Every new machine follows the chain. The members decide whether they may sign: bash $0 next"
  else
    say "They still fetch blocks. That can take a while on an older chain. Look again with: bash $0 status"
  fi
}

# again makes a new machine for each one that was put aside in FOLDER, with a new signing key and the same wallet.
# first_block gives all of them the first block of the chain that this computer's own node begins with them. Both are
# for deploy/dukat-fresh.sh.
again() { # FOLDER
  local at
  make_image "$LAPTOP/bin/dukatd"
  for at in "$1"/machine-*/; do make_card "$(basename "$at")" "$(field "$at/card.json" operator)"; done
}
first_block() {
  local name
  python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["chain_id"])' "$LAPTOP/chain/config/genesis.json" > "$BASE/chain"
  for name in $(machines); do cp "$LAPTOP/chain/config/genesis.json" "$BASE/$name/config/genesis.json"; done
  wire > /dev/null
}

# stopped_for prints the checksum of the version a node has stopped for, and nothing if it has not.
stopped_for() { # FOLDER
  [ -f "$1/data/upgrade-info.json" ] || return 0
  python3 -I -c '
import json, sys
p = json.load(open(sys.argv[1]))["info"]
if p != open(sys.argv[2]).read().strip(): print(p)' "$1/data/upgrade-info.json" "$1/program.sha256"
}

status() {
  local name now memory signs away=() line
  read -r -a now < <(state 127.0.0.1) || true
  if [ -z "${now[*]}" ]; then
    say "This computer's own node does not answer. See: dukat-laptop status"
  elif [ -n "$(stopped_for "$LAPTOP/chain")" ]; then
    say "This computer's own node waits for the chain's new version: dukat-laptop status"
  else
    say "This computer's own node: block ${now[0]}, $([ "${now[2]}" != 0 ] && echo "signs with ${now[2]} DUKT" || echo "signs nothing")"
  fi
  if [ -z "$(machines)" ]; then say "There are no machines yet."; return; fi
  for name in $(machines); do
    if [ -n "$(stopped_for "$BASE/$name")" ]; then say "$name waits for the chain's new version: bash $0 upgrade"; away+=("$name"); continue; fi
    case "$(systemctl --user is-active "dukat-$name.service" || true)" in
      activating | failed) say "$name stops again and again. See: bash $0 logs $name"; away+=("$name"); continue ;;
    esac
    if ! running "$name"; then say "$name stands still. To go on: bash $0 start $name"; away+=("$name"); continue; fi
    read -r -a now < <(state "$(ip_of "$name")") || true
    if [ -z "${now[*]}" ]; then say "$name has started and does not answer yet"; away+=("$name"); continue; fi
    memory="$(systemctl --user show -p MemoryCurrent --value "dukat-$name.service")"
    [[ "$memory" =~ ^[0-9]{1,15}$ ]] && memory="$((memory / 1048576)) of $MEMORY MB" || memory="unknown"
    if [ "${now[1]}" = true ] || [ "${now[0]}" = 0 ]; then signs="still fetches blocks"; away+=("$name"); elif [ "${now[2]}" != 0 ]; then signs="signs with ${now[2]} DUKT"; else signs="follows the chain and signs nothing"; fi
    say "$name: block ${now[0]}, $signs, memory $memory, $(du -sm "$BASE/$name" | cut -f 1) MB on disk"
  done
  line="$(for name in "${away[@]}"; do field "$BASE/$name/card.json" signer; done | python3 -I -c '
import json, sys
away = set(sys.stdin.read().split())
all = [(int(v["voting_power"]), v["pub_key"]["value"] in away) for v in json.loads(sys.argv[1])["result"]["validators"]]
total, gone = sum(p for p, _ in all), sum(p for p, a in all if a)
there = [p for p, a in all if not a]
n = len(all) - len(there)
who = f"{len(all)} validators, {n} of them away." if n else f"{len(all)} validator{chr(115) * (len(all) > 1)}, all there."
if 3 * (total - gone) <= 2 * total:
    print(who, "The chain waits until more than two thirds of the stake are back.")
elif 3 * (total - gone - max(there)) > 2 * total:
    print(who, "Any one more may be missing, and the chain goes on." if n else "Any one of them may be missing, and the chain goes on.")
else:
    print(who, "The chain goes on. If the largest one there is missing too, the chain waits for it." if n else "If the largest one is missing, the chain waits for it.")
' "$(ask 127.0.0.1 'validators?per_page=100')" 2> /dev/null || true)"
  [ -z "$line" ] || say "$line"
}

# next finds out from the chain what is missing, and lets dukat-wallet do it. Every signature is yours: dukat-wallet
# shows what it does and asks for the passphrase, and this script hears neither.
next() {
  local tool plan todo a b c
  [ -n "$(machines)" ] || die "There are no machines yet. First: up"
  tool="$(wallet)" || exit 1
  plan="$(python3 -I - "$tool" "$WALLETS" "$BASE" "$LAPTOP/chain/card.json" << 'PY'
import glob, json, os, subprocess, sys, time

tool, wallets, base, own = sys.argv[1:]
key = lambda at: at.split("1", 1)[1][:-6]  # the same wallet has several addresses, which differ in the rest
try:
    names = {key(a): n for n, a in json.load(open(wallets + "/addresses.json")).items()}
    spelled = {key(a): a for a in json.load(open(wallets + "/addresses.json")).values()}
except OSError:
    names, spelled = {}, {}
desk = subprocess.Popen([tool, "desktop"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
def ask(do, **what):
    desk.stdin.write(json.dumps({"id": 1, "do": do, "with": what}) + "\n")
    desk.stdin.flush()
    answer = json.loads(desk.stdout.readline())
    if "error" in answer:
        sys.exit(answer["error"])
    return answer["out"]
def out(*line):
    print("\t".join(str(x) for x in line))
at = lambda s: time.strftime("%H:%M", time.localtime(int(s) + 59))  # never too early

cards = {}
for path in sorted(glob.glob(base + "/machine-*/card.json")):
    cards[os.path.basename(os.path.dirname(path))] = json.load(open(path))
founder = key(json.load(open(own))["operator"])
seats = {key(s["account"]): s for s in ask("network")["seats"]}
now = time.time()
def licensed(k):
    s = seats.get(k)
    return bool(s) and not s["revoked"] and s["until"] > now
who = {name: key(c["operator"]) for name, c in cards.items()}
for name, k in who.items():
    if k not in names:
        out("say", f'{name} belongs to the wallet {cards[name]["operator"]}, which is not in dukat-wallet on this computer. Its steps have to be signed where that wallet is.')
begin = [n for n, k in who.items() if licensed(k) and not seats[k].get("name") and k in names]
for name in begin:
    out("begin", names[who[name]], name)
missing = {n: k for n, k in who.items() if not licensed(k)}
if missing and not begin:
    look = ask("look", address=json.load(open(own))["operator"])
    # In the founding term only the chain's first wallet may propose this and hand it on. It may be in Keplr alone.
    # After it a senator proposes, and any wallet hands on what has passed.
    keplr = look["founding"] and founder not in names
    first = names.get(founder)
    if not look["founding"]:
        first = first or next(names[k] for k in who.values() if k in names)
    def about(p):
        # the wallets this proposal brings closer to a licence
        found = set()
        for a in p["actions"]:
            if "grant_licence" in a:
                found.add(key(a["grant_licence"]["operator"]))
            found |= {key(x) for x in a.get("update_members", {}).get("add", [])}
        return found
    open_now = [p for p in look["proposals"] if about(p) & set(missing.values()) and p["state"] not in ("rejected", "stopped") and not (p.get("wait") or {}).get("done")]
    if not open_now:
        wanted = [names[k] for k in missing.values() if k in names]
        if wanted:
            strangers = [k for k in missing.values() if k in names and not ask("look", address=spelled[k])["member"]]
            ready = [names[k] for k in strangers] or wanted
            title = "Make them members" if strangers else "Let them run validators"
            if not look["founding"]:
                first = next((n for k, n in names.items() if ((ask("look", address=spelled[k]).get("senate") or {}).get("seat"))), None)
            if not first and not keplr:
                out("say", "The founding term of this chain is over, so only a senator can propose this, and none of your wallets has a seat. Win one at the next election (dukat-wallet senate --help), then run \"next\" again. The machines follow the chain until then.")
            elif keplr:
                out("show", json.load(open(own))["operator"], ",".join(ready), title)
            else:
                out("propose", first, ",".join(ready), title)
    for p in open_now:
        i, state = p["id"], p["state"]
        if state == "deliberation":
            out("say", f'Proposal {i} is being discussed. The vote opens at {at(p["rounds"][0]["opens"])}. Run "next" again then.')
        elif state == "voting":
            closes, voted = at(p["rounds"][p["round"] - 1]["closes"]), 0
            for k in dict.fromkeys([founder, *who.values()]):
                if k in names:
                    v = ask("look", address=spelled[k])
                    mine = next(x for x in v["proposals"] if x["id"] == i).get("mine")
                    voted += bool(mine)
                    if v["votes"] and not mine:
                        out("vote", names[k], i, closes)
            if keplr and not next(x for x in look["proposals"] if x["id"] == i).get("mine"):
                out("say", f'Your first wallet is in Keplr and can vote too: dukat-wallet page, proposal {i}.')
            out("say", f'The vote on proposal {i} is open until {closes}. Run "next" again after that.')
        elif state == "passed" and keplr:
            out("say", f'Proposal {i} has passed. Hand it on with your first wallet in Keplr (dukat-wallet page, then the button at proposal {i}), and run "next" again.')
        elif state == "passed":
            out("queue", first, i)
        elif state == "queued" and p.get("wait"):
            if look["time"] < p["wait"]["ready_at"]:
                out("say", f'Proposal {i} has passed and waits until {at(p["wait"]["ready_at"])}. Run "next" again then.')
            else:
                out("carry", names.get(founder) or next(names[k] for k in who.values() if k in names), i)
        else:
            out("say", f'Proposal {i} stands at "{state}". See: dukat-wallet proposals')
if not begin and not missing:
    out("done")
desk.stdin.close()
PY
  )" || die "The chain could not be asked. See: dukat-laptop status"
  while IFS=$'\t' read -r todo a b c <&3; do
    case "$todo" in
      say) say "$a" ;;
      propose)
        say "$a proposes: $c"
        "$tool" propose "$a" --title "$c: ${b//,/, }" --let-in "$b" \
          --summary "These wallets run validators in containers on the same computer as the first one. With four validators the practice chain goes on when one of them is missing. It is a rehearsal with test coins."
        say "The members now talk about it for 21 of the chain's days, which are minutes on a quick chain. Run \"next\" again after that."
        ;;
      show)
        say "The chain's first wallet has to propose this, and it is not in dukat-wallet on this computer. If it is in Keplr:"
        say "  1. Open the page with \"dukat-wallet page\" and connect that wallet"
        say "  2. Under Propose choose \"A rule changes\", give it the title \"$c\", and paste this one line as the change:"
        "$tool" propose "$a" --title "$c" --let-in "$b" --show
        say "Then run \"next\" again."
        ;;
      vote) say "$a votes yes on proposal $b."; "$tool" vote "$a" "$b" yes ;;
      queue) say "$a hands proposal $b to the timelock."; "$tool" queue "$a" "$b"; say "It waits 7 of the chain's days there. Run \"next\" again after that." ;;
      carry) say "$a carries out proposal $b."; "$tool" carry-out "$a" "$b"; say "Run \"next\" again to go on." ;;
      begin)
        read -r -a c < <(state "$(ip_of "$b")") || true
        if [ "${c[1]:-true}" != false ]; then say "$b does not have every block yet, so its validator waits. See: status"; continue; fi
        say "$a begins the validator $b."
        "$tool" validator "$a" "$BASE/$b/card.json"
        say "$b signs from the next block but one."
        ;;
      done) status ;;
    esac
  done 3<<< "$plan"
}

start() {
  local name
  for name in $(machines); do
    if [ ! -f "$BASE/$name/config/genesis.json" ]; then join; break; fi
  done
  for name in ${1:-$(machines)}; do
    if [ -n "$(stopped_for "$BASE/$name")" ]; then say "$name waits for the chain's new version: bash $0 upgrade"; continue; fi
    write_unit "$name" on
    systemctl --user reset-failed "dukat-$name.service" 2> /dev/null || true
    if ! systemctl --user start "dukat-$name.service"; then
      journal "$name"
      die "$name did not start. The lines above say why. Nothing is lost. Try again: bash $0 start $name"
    fi
    say "$name runs."
  done
}

journal() { journalctl --user -u "dukat-$1.service" -n 30 --no-pager; }

stop() {
  systemctl --user stop "dukat-$1.service"
  write_unit "$1" off
  say "$1 stands still, and stays so after a restart. Its key and its blocks are in $BASE/$1."
  say "A validator that is away for long loses no stake, but it has to be put back with \"dukat-wallet return\"."
}

upgrade() {
  local name new old
  new="$(cat "$LAPTOP/chain/program.sha256")"
  [ "$(sum "$LAPTOP/bin/dukatd")" = "$new" ] || die "The program on this computer is not the one its chain runs."
  for name in $(machines); do
    old="$(stopped_for "$BASE/$name")"
    if [ -z "$old" ]; then
      if [ "$(cat "$BASE/$name/program.sha256")" = "$new" ]; then say "$name runs this version already."; else say "$name has not reached the block of the new version yet."; fi
      continue
    fi
    [ "$old" = "$new" ] || die "The members decided for another program than the one this computer has. First: dukat-laptop upgrade. Nothing was changed."
    make_image "$LAPTOP/bin/dukatd"
    systemctl --user stop "dukat-$name.service"
    cp "$BASE/$name/program.sha256" "$BASE/$name/program-before.sha256"
    printf '%s\n' "$new" > "$BASE/$name/program.sha256"
    start "$name"
  done
  say "New blocks need more than two thirds of the stake on the new version. See: bash $0 status"
}

remove() {
  local to name sure power
  read -r -a power < <(state "$(ip_of "$1")") || true
  if [ -t 0 ]; then
    if [ "${power[2]:-0}" != 0 ]; then say "$1 is a validator that the chain counts. Without it the others have to carry on alone until the chain puts it out."; fi
    read -r -p "Take $1 away for good? Its folder is put aside and its key never signs again. Type $1: " sure
    [ "$sure" = "$1" ] || die "Nothing was changed."
  fi
  systemctl --user stop "dukat-$1.service" || true
  rm -f "$UNITS/dukat-$1.container" # written by this script
  systemctl --user daemon-reload
  to="$BASE/old/$1-$(date -u +%Y%m%dT%H%M%SZ)"
  mkdir -p "$BASE/old"
  mv "$BASE/$1" "$to"
  mv "$to/config/priv_validator_key.json" "$to/config/priv_validator_key.json.retired"
  chmod 0400 "$to/config/priv_validator_key.json.retired"
  for name in $(wire); do
    if running "$name"; then systemctl --user restart "dukat-$name.service"; fi
  done
  # Your own node forgets it at its next start.
  python3 -I - "$LAPTOP/chain/config/config.toml" "$(field "$to/card.json" node)" << 'PY'
import os, re, sys
path, node = sys.argv[1:]
def without(line):
    kept = [p for p in line[2].split(",") if p.split("@")[0] != node]
    return f'{line[1]}"{",".join(kept)}"'
old = open(path, encoding="utf-8").read()
text = re.sub(r'^((?:persistent_peers|unconditional_peer_ids) = )"([^"\n]*)"$', without, old, flags=re.M)
if text != old:
    with open(path + ".new", "w", encoding="utf-8") as f:
        f.write(text)
    os.replace(path + ".new", path)
PY
  say "$1 is gone. Its folder is $to."
}

case "${1:-}:$#" in
  check:1) check 3; say "This computer is ready." ;;
  up:1) die "Name the wallets, one for each machine: up test-1 test-2 test-3" ;;
  up:*) shift; up "$@" ;;
  next:1) next ;;
  status:1) status ;;
  start:1) start ;;
  start:2) known "$2"; start "$2" ;;
  stop:2) known "$2"; stop "$2" ;;
  logs:2) known "$2"; journal "$2" ;;
  upgrade:1) upgrade ;;
  again:2) again "$2" ;;
  first-block:1) first_block ;;
  remove:2) known "$2"; remove "$2" ;;
  *) sed -n '2,24p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
