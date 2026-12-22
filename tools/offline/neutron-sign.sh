#!/usr/bin/env bash
# neutron-sign: signs Neutron transactions on the AIR-GAPPED machine with neutrond, so the Founder's key never touches
# a computer with a network. The road has three halves:
#
#   online   node scripts/dao-deploy.mjs plan …  or  node scripts/book-mint.mjs plan …   → the unsigned tx files
#   online   node scripts/neutron-account.mjs --rest $REST --address <neutron1…> --chain-id $CHAIN_ID --out account.json
#            (the account's number and sequence: public data the offline machine cannot ask for)
#   OFFLINE  this script: show what each transaction does, then sign it                  → signed-*.json
#   online   neutrond tx broadcast signed-….json --node $RPC   (one by one, each in a block before the next)
#
#   bash neutron-sign.sh key founder --account 0       put the key into a keyring in RAM: neutrond asks for the 24
#                                                      words itself (or --ledger: the key stays on the Ledger)
#   bash neutron-sign.sh address founder               its neutron1… address (public)
#   bash neutron-sign.sh show tx.json                  what a transaction does, without signing it
#   bash neutron-sign.sh sign founder account.json /media/public tx-1.json [tx-2.json …]
#                                                      shows each, asks, signs it; the sequence counts up per file.
#                                                      A kind of message it cannot explain in full is refused
#   bash neutron-sign.sh forget                        deletes the RAM keyring (powering off does it too)
#
# The keyring lives in RAM (/dev/shm or $XDG_RUNTIME_DIR, mode 0700) and nowhere else; the script refuses a keyring
# on a disk. The words are typed into neutrond only, never into this script, and nothing is printed but addresses,
# summaries and file names. No network: every neutrond call here is --offline, and the machine must have no
# network interface up. Which account to use: docs/NEUTRON.md, "1. Addresses" (account N of the founder vault is
# the same key as `keys add --account N`; the cosmos1… address in the manifest equals this neutron1… one).
set -euo pipefail
umask 077
set +o history 2>/dev/null || true
unset HISTFILE
ulimit -c 0 2>/dev/null || true

HERE="$(cd "$(dirname "$0")" && pwd)"
NEUTROND="${NEUTROND:-}"
if [ -z "$NEUTROND" ]; then
  if [ -x "$HERE/bin/neutrond" ]; then NEUTROND="$HERE/bin/neutrond"; else NEUTROND="$(command -v neutrond || true)"; fi
fi
RAM="${XDG_RUNTIME_DIR:-/dev/shm}"
KEYRING="${NEUTRON_KEYRING:-$RAM/neutron-keyring}"

say() { printf '%s\n' "$*"; }
die() { printf 'STOP: %s\n' "$*" >&2; exit 1; }

offline() {
  local d name state up=""
  for d in /sys/class/net/*; do
    [ -e "$d" ] || continue
    name="${d##*/}"; [ "$name" = lo ] && continue
    state="$(cat "$d/operstate" 2>/dev/null || echo unknown)"
    case "$state" in up|unknown) up="$up $name" ;; esac
  done
  [ -z "$up" ] || die "a network connection is up:$up. This script runs only on a machine with no network."
  if [ -e /etc/game ]; then die "this looks like the game server. Keys are never used there."; fi
  if [ -f "$HERE/SHA256SUMS" ]; then
    ( cd "$HERE" && sha256sum --quiet --strict -c SHA256SUMS ) || die "a file on the kit differs from SHA256SUMS."
  fi
}

need_neutrond() { [ -n "$NEUTROND" ] && [ -x "$NEUTROND" ] || die "neutrond not found: put it on the kit (make-kit.sh --neutrond) or on PATH."; }

in_ram() {
  local fs
  mkdir -p -- "$KEYRING"; chmod 0700 "$KEYRING"
  fs="$(df --output=fstype -- "$KEYRING" 2>/dev/null | tail -n 1 | tr -d ' ')"
  case "$fs" in tmpfs|ramfs) ;; *) die "the keyring folder $KEYRING is on '$fs', not in RAM. Set NEUTRON_KEYRING to a folder under /dev/shm." ;; esac
}

KR=(--keyring-backend file --keyring-dir "$KEYRING")
name_ok() { [[ "${1:-}" =~ ^[a-z][a-z0-9_-]{0,31}$ ]] || die "a key name is lower-case letters, digits, - and _ (for example founder)."; }

# Everything a transaction does, from its JSON only: no key, no chain. With an address, that address has to be the
# sender. It knows three kinds of message, field by field, and refuses the rest: what cannot be shown is not signed.
show() {
  python3 -I - "$1" "${2:-}" <<'PY'
import json, sys

path, signer = sys.argv[1:3]


def stop(why):
    sys.exit(f"STOP: {path}: {why} Nothing in it is signed.")


def once(pairs):
    # Two values under one name: this script would show one and neutrond could sign the other.
    if len({k for k, _ in pairs}) != len(pairs):
        stop("a name appears twice in one place.")
    return dict(pairs)


def text(v):
    # JSON in plain ASCII, so nothing in the file can move the cursor, hide a line or look like another letter.
    return json.dumps(v, ensure_ascii=True)


def fields(row, allowed, where):
    if not isinstance(row, dict):
        stop(f"{where} is not what it should be.")
    extra = sorted(set(row) - set(allowed))
    if extra:
        stop(f"{where} has something this script does not know: {text(extra[0])}.")
    return row


def coins(rows, where):
    if rows is None:
        return []
    if not isinstance(rows, list):
        stop(f"{where} is not a list of coins.")
    for c in rows:
        fields(c, ("denom", "amount"), where)
        if not isinstance(c.get("denom"), str) or not isinstance(c.get("amount"), str) or not c["amount"].isascii() or not c["amount"].isdigit():
            stop(f"{where} has a coin without a plain amount.")
    return [f"{c['amount']} {text(c['denom'])[1:-1]}" for c in rows]


SEND, EXECUTE, MAKE = "/cosmos.bank.v1beta1.MsgSend", "/cosmwasm.wasm.v1.MsgExecuteContract", "/cosmwasm.wasm.v1.MsgInstantiateContract2"
KNOWN = {
    SEND: ("from_address", "to_address", "amount"),
    EXECUTE: ("sender", "contract", "msg", "funds"),
    MAKE: ("sender", "admin", "code_id", "label", "msg", "funds", "salt", "fix_msg"),
}

try:
    with open(path, encoding="utf-8") as f:
        tx = json.load(f, object_pairs_hook=once)
except (OSError, ValueError, RecursionError):
    stop("this is not a readable transaction.")
fields(tx, ("body", "auth_info", "signatures"), "the transaction")
if tx.get("signatures"):
    stop("it already has a signature.")
body = fields(tx.get("body"), ("messages", "memo", "timeout_height", "extension_options", "non_critical_extension_options"), "the body")
auth = fields(tx.get("auth_info"), ("signer_infos", "fee"), "the fee part")
fee = fields(auth.get("fee"), ("amount", "gas_limit", "payer", "granter"), "the fee")
if body.get("extension_options") or body.get("non_critical_extension_options"):
    stop("it has extension options, which this script does not know.")
if auth.get("signer_infos"):
    stop("it already names its signers.")
msgs = body.get("messages")
if not isinstance(msgs, list) or not msgs:
    stop("it has no messages.")

print(f"  file:    {text(path)[1:-1]}")
print(f"  memo:    {text(body.get('memo', ''))}")
print(f"  fee:     {', '.join(c.replace(' ', '', 1) for c in coins(fee.get('amount'), 'the fee')) or 'none'}, gas {text(fee.get('gas_limit', '?'))}")
for name in ("payer", "granter"):
    if fee.get(name):
        print(f"  fee {name}: {text(fee[name])}")
if body.get("timeout_height") not in (None, "0", 0):
    print(f"  only up to block {text(body['timeout_height'])}")
print(f"  {len(msgs)} message(s):")
for i, m in enumerate(msgs, 1):
    kind = m.get("@type") if isinstance(m, dict) else None
    if not isinstance(kind, str) or kind not in KNOWN:
        stop(f"message {i} is of a kind this script cannot explain: {text(kind)}.")
    fields(m, ("@type",) + KNOWN[kind], f"message {i}")
    who = m.get("from_address" if kind == SEND else "sender")
    if signer and who != signer:
        stop(f"message {i} acts for {text(who)}, not for the key that signs.")
    print(f"   {i}. {kind.rsplit('.', 1)[-1]} from {text(who)[1:-1]}")
    for k in KNOWN[kind]:
        if k in ("from_address", "sender", "amount", "funds", "msg") or m.get(k) in (None, ""):
            continue
        print(f"      {k}: {m[k] if k == 'code_id' and str(m[k]).isdigit() else text(m[k]).strip(chr(34))}")
    for c in coins(m.get("amount" if kind == SEND else "funds"), f"message {i}"):
        print(f"      sends: {c}")
    if kind != SEND:
        if not isinstance(m.get("msg"), dict):
            stop(f"message {i} hides what it tells the contract.")
        print(f"      does:  {', '.join(text(k)[1:-1] for k in m['msg'])}")
        print(f"      msg:   {text(m['msg'])}")
PY
}

step="${1:-}"; shift || true
case "$step" in
  key)
    name_ok "${1:-}"; name="$1"; shift
    account=0 index=0 ledger=()
    while [ $# -gt 0 ]; do
      case "$1" in
        --account) account="${2:-}"; shift 2 ;;
        --index) index="${2:-}"; shift 2 ;;
        --ledger) ledger=(--ledger); shift ;;
        *) die "unknown option $1" ;;
      esac
    done
    [[ "$account" =~ ^[0-9]+$ && "$index" =~ ^[0-9]+$ ]] || die "--account and --index are whole numbers."
    offline; need_neutrond; in_ram
    [ -t 0 ] && [ -t 1 ] || die "run this in a terminal: neutrond asks for the words itself."
    say "neutrond now asks for the 24 words (type them from paper) and a passphrase for this RAM keyring."
    say "Path: m/44'/118'/$account'/0/$index (Keplr's account $account when index is 0)."
    if [ ${#ledger[@]} -gt 0 ]; then
      "$NEUTROND" keys add "$name" "${ledger[@]}" --account "$account" --index "$index" "${KR[@]}" >/dev/null
    else
      # Output goes to /dev/null: a new key would print its words there; with --recover nothing secret is printed,
      # and the address is shown below instead.
      "$NEUTROND" keys add "$name" --recover --coin-type 118 --account "$account" --index "$index" "${KR[@]}" >/dev/null
    fi
    say "Key '$name' is in $KEYRING (RAM). Its address:"
    "$NEUTROND" keys show "$name" -a "${KR[@]}"
    ;;

  address)
    name_ok "${1:-}"; need_neutrond
    "$NEUTROND" keys show "$1" -a "${KR[@]}"
    ;;

  show)
    [ -f "${1:-}" ] || die "which transaction file?"
    show "$1"
    ;;

  sign)
    name_ok "${1:-}"; name="$1"
    account_file="${2:-}"; out="${3:-}"; shift 3 || die "bash neutron-sign.sh sign <key> account.json <out folder> tx.json …"
    [ -f "$account_file" ] || die "no account file $account_file (node scripts/neutron-account.mjs makes it, online)."
    [ -d "$out" ] && [ -w "$out" ] || die "$out is not a folder that can be written."
    [ $# -gt 0 ] || die "which transaction files?"
    offline; need_neutrond; in_ram
    read -r chain number sequence address < <(python3 -I -c '
import json, re, sys
a = json.load(open(sys.argv[1], encoding="utf-8"))
ok = re.fullmatch(r"[a-z0-9-]{1,48}", str(a.get("chain_id", ""))) and str(a.get("account_number", "")).isdigit() and str(a.get("sequence", "")).isdigit()
if not ok or not str(a.get("address", "")).startswith("neutron1"): sys.exit("account.json needs chain_id, address, account_number and sequence")
print(a["chain_id"], a["account_number"], a["sequence"], a["address"])' "$account_file")
    [ -n "${address:-}" ] || die "account.json could not be read."
    mine="$("$NEUTROND" keys show "$name" -a "${KR[@]}")"
    [ "$mine" = "$address" ] || die "key '$name' is $mine, but account.json is for $address. Wrong key or wrong account file."
    [ "$chain" != neutron-1 ] || say "NOTE: chain neutron-1 is Neutron's MAINNET. Coins there have value."
    # All of them first, so a batch never stops half signed over one that cannot be shown.
    for tx in "$@"; do
      [ -f "$tx" ] || die "no file $tx"
      show "$tx" "$address" >/dev/null || die "not signed. Nothing in this batch was signed."
    done
    say "Signing as $address on $chain, account $number, starting at sequence $sequence."
    for tx in "$@"; do
      [ -f "$tx" ] || die "no file $tx"
      say ""; show "$tx" "$address" || die "not signed. Nothing after it was signed either."
      read -r -p "Sign this one with sequence $sequence? Type yes: " answer
      [ "$answer" = yes ] || die "not signed. Nothing after it was signed either."
      base="$(basename -- "$tx" .json)"
      dest="$out/signed-$base.json"
      [ ! -e "$dest" ] || die "$dest exists already; a signed file is never overwritten."
      "$NEUTROND" tx sign "$tx" --offline --from "$name" --chain-id "$chain" \
        --account-number "$number" --sequence "$sequence" "${KR[@]}" --output-document "$dest"
      say "  signed: $dest"
      sequence=$((sequence + 1))
    done
    sync
    say ""
    say "Carry the signed files to the online computer and broadcast them in this order, each in a block first."
    ;;

  forget)
    if [ -d "$KEYRING" ]; then
      find "$KEYRING" -type f -exec shred -u -- {} + 2>/dev/null || true
      rm -rf -- "$KEYRING"
    fi
    say "The RAM keyring is gone. Power the machine off to be sure."
    ;;

  *)
    sed -n '2,24p' "$0"
    [ -z "$step" ] || exit 2
    ;;
esac
