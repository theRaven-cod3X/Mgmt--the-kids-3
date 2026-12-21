#!/usr/bin/env bash
# ceremony: the key ceremony on the AIR-GAPPED machine, one step at a time, around tools/wallets (docs/WALLETS.md).
# Run it from the kit that tools/offline/make-kit.sh wrote, in a terminal, as yourself (not root).
#
#   bash ceremony.sh check KIT-LINE         the kit is the one you made (the line you wrote on paper), the machine is
#                                           offline, has no swap, is not the game server; then the tool's self-test
#   bash ceremony.sh make /media/public     both vaults: 24 words and 2-of-3 shares each, shown on screen ONCE;
#                                           only the public manifest goes to /media/public
#   bash ceremony.sh restore /media/public  type the words back from paper, then two shares per vault: both must
#                                           rebuild the manifest exactly
#   bash ceremony.sh verify /media/public   the manifest's shape, addresses and proofs, and its SHA-256 to pin
#   bash ceremony.sh addresses /media/public [prefix]
#                                           the same Cosmos keys with another prefix (default neutron): public only
#
# What this script never does: print, store, log or send a seed word, share, passphrase or key. The words appear only
# on this screen, drawn by tools/wallets, which refuses to print them into a file or a pipe. This script makes no
# network connection of its own; tools/wallets refuses to run while a network is up (it tries to reach four public
# DNS servers once, as a guard rail, and stops if one answers). Do not run this under `script`, `tee`, a screen
# recorder or a terminal that logs: those would keep what the screen shows.
set -euo pipefail
umask 077
set +o history 2>/dev/null || true
unset HISTFILE
export PYTHONDONTWRITEBYTECODE=1   # no __pycache__ on the kit (-B too: -I ignores this)
ulimit -c 0 2>/dev/null || true    # no core dumps

KIT="$(cd "$(dirname "$0")" && pwd)"
TOOL=("python3" "-I" "-B" "$KIT/wallets/wallets.py")
MANIFEST_NAME="wallets-public.json"
WORDLIST_SHA=2f5eed53a4727b4bf8880d8f3f199efc90e58503646d9ff8eff3a2ed3b24dbda

say() { printf '%s\n' "$*"; }
die() { printf 'STOP: %s\n' "$*" >&2; exit 1; }
ok() { printf '  ok   %s\n' "$*"; }

# The kit's files are exactly the ones listed, with the listed checksums.
kit_files() {
  [ -f "$KIT/SHA256SUMS" ] || die "no SHA256SUMS next to this script: this is not a kit from make-kit.sh."
  ( cd "$KIT" && sha256sum --quiet --strict -c SHA256SUMS ) || die "a file on the kit differs from SHA256SUMS. Do not use this kit; make a new one."
  local listed actual
  listed="$(cd "$KIT" && sed -E 's/^[0-9a-f]{64}  //' SHA256SUMS | LC_ALL=C sort)"
  actual="$(cd "$KIT" && find . -type f ! -name SHA256SUMS ! -path './__pycache__/*' ! -path './wallets/__pycache__/*' | LC_ALL=C sort)"
  [ "$listed" = "$actual" ] || die "the kit holds files that SHA256SUMS does not list (or misses some). Do not use it."
  [ "$(sha256sum < "$KIT/wallets/bip39-english.txt" | cut -d' ' -f1)" = "$WORDLIST_SHA" ] || die "the BIP-39 word list is not the published one."
  ok "every file on the kit matches SHA256SUMS"
}

# Network interfaces other than loopback that are up. Read from /sys, so nothing is sent and no tool is needed.
links_up() {
  local d name state
  for d in /sys/class/net/*; do
    [ -e "$d" ] || continue
    name="${d##*/}"
    [ "$name" = lo ] && continue
    state="$(cat "$d/operstate" 2>/dev/null || echo unknown)"
    case "$state" in up|unknown) printf '%s ' "$name" ;; esac
  done
}

machine() {
  [ -t 0 ] && [ -t 1 ] || die "run this in a terminal, not through a pipe or into a file."
  [ "$(id -u)" != 0 ] || die "run this as an ordinary user, not root."
  if [ -e /etc/game ] || [[ "$(hostname 2>/dev/null | tr "[:upper:]" "[:lower:]")" =~ ^srv[0-9]+|hstgr|gameoflife|violent-?night ]]; then die "this looks like the game server. Keys are never made there."; fi
  local up; up="$(links_up)"
  [ -z "$up" ] || die "a network connection is up ($up). Take the cable out, turn Wi-Fi and Bluetooth off (or 'sudo ip link set <name> down'), or better, boot a live system with no network."
  ok "no network interface is up"
  if [ -r /proc/swaps ] && [ "$(wc -l < /proc/swaps)" -gt 1 ]; then
    die "this machine has swap turned on, so the words could be written to a disk. Run 'sudo swapoff -a' first, or boot a live system (Tails, Debian live)."
  fi
  ok "no swap"
  python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)' 2>/dev/null || die "python3 3.9 or newer is needed."
  ok "python3 $(python3 -c 'import platform; print(platform.python_version())')"
}

public_dir() {
  local dir="${1:-}"
  [ -n "$dir" ] || die "which folder for the public files? For example /media/public (a second, empty stick)."
  [ -d "$dir" ] || die "$dir is not a folder. Mount the public stick first."
  [ -w "$dir" ] || die "$dir cannot be written."
  printf '%s' "$(cd "$dir" && pwd)"
}

step="${1:-}"; shift || true
case "$step" in
  check)
    line="${1:-}"; line="${line#KIT }"
    [[ "$line" =~ ^[0-9a-f]{64}$ ]] || die "give the KIT line you wrote on paper: bash ceremony.sh check <64 hex>"
    say "== The kit"
    [ "$(sha256sum < "$KIT/SHA256SUMS" | cut -d' ' -f1)" = "$line" ] || die "SHA256SUMS is not the one you wrote down. The kit changed on the way: do not use it."
    ok "SHA256SUMS is the one you wrote on paper"
    kit_files
    sed -n 's/^/       /p' "$KIT/KIT-INFO.txt"
    say "== The machine"
    machine
    say "== The tool's self-test (published vectors)"
    "${TOOL[@]}" selftest
    say ""
    say "Ready. Next: bash ceremony.sh make /media/public"
    ;;

  make)
    out="$(public_dir "${1:-}")"
    [ ! -e "$out/$MANIFEST_NAME" ] || die "$out already holds $MANIFEST_NAME. Use an empty stick: a ceremony never overwrites one."
    kit_files; machine
    say ""
    say "Have ready: paper and a pen for 2 x 24 words and 2 x 3 shares, and a fair die (about 100 rolls per vault)."
    say "Nobody else in the room, no camera, no phone. Each vault's words show once; then the screen is cleared."
    read -r -p "Press Enter to begin, or Ctrl-C to stop. " _
    # --prefix dukat as docs/WALLETS.md says (server/wallets.js accepts cosmos1 and dukat1). Not neutron: the server
    # refuses that prefix; the Neutron addresses of the same keys come from 'addresses' below, from public data.
    "${TOOL[@]}" make --dice --shares 2-of-3 --prefix dukat --out "$out" "${@:2}"
    sync
    say ""
    say "Done. On $out: $MANIFEST_NAME and a draft genesis-allocations.json (public only)."
    say "Next, before anything is funded: bash ceremony.sh restore $out"
    ;;

  restore)
    out="$(public_dir "${1:-}")"
    [ -f "$out/$MANIFEST_NAME" ] || die "no $MANIFEST_NAME in $out."
    kit_files; machine
    say "== 1 of 2: from the 24 words on paper (not from memory)"
    "${TOOL[@]}" show-public --check "$out/$MANIFEST_NAME" "${@:2}"
    say "== 2 of 2: from two shares per vault"
    "${TOOL[@]}" show-public --from-shares --check "$out/$MANIFEST_NAME" "${@:2}"
    say ""
    say "Both rebuilt the manifest. Power the machine off now: a live system forgets everything."
    ;;

  verify)
    out="$(public_dir "${1:-}")"
    [ -f "$out/$MANIFEST_NAME" ] || die "no $MANIFEST_NAME in $out."
    "${TOOL[@]}" verify "$out/$MANIFEST_NAME" "${@:2}"
    say ""
    say "Write the SHA-256 above on paper. Publishing it: docs/WALLETS.md step 8 (both readers with --expected-sha256)."
    ;;

  addresses)
    out="$(public_dir "${1:-}")"
    prefix="${2:-neutron}"
    [[ "$prefix" =~ ^[a-z][a-z0-9]*$ ]] || die "a bech32 prefix is lower-case letters and digits."
    [ -f "$out/$MANIFEST_NAME" ] || die "no $MANIFEST_NAME in $out."
    # Public data only: the same 20 address bytes with another prefix. No key is read or derived.
    python3 -I -B - "$KIT" "$out/$MANIFEST_NAME" "$prefix" <<'PY'
import json, sys
sys.path.insert(0, sys.argv[1])
from wallets.chains import with_prefix
data = json.load(open(sys.argv[2], encoding="utf-8"))
for w in data["wallets"]:
    if w["chain"] == "cosmos" and w["address"].startswith("cosmos1"):
        print(f'{w["vault"]:<10} {w["role"]:<11} {w["path"]:<20} {with_prefix(w["address"], sys.argv[3])}')
PY
    ;;

  *)
    sed -n '2,22p' "$0"
    [ -z "$step" ] || exit 2
    ;;
esac
