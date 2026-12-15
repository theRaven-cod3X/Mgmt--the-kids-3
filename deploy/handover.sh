#!/usr/bin/env bash
# The hand-over: everything a hosting assistant (Hostinger's AI assistant, or a person) runs on the VPS to put
# all five sites up, without the owner. Read meta/hosting/README.md first; it says what this needs and why.
#
#   bash deploy/handover.sh check    looks at the server and the DNS, changes nothing
#   bash deploy/handover.sh plan     the whole setup as a dry run: every step, nothing changed
#   bash deploy/handover.sh go       the real setup (as root), then the checks again
#
# The names come from deploy/hosting.json (public names only). Optional, if the owner has handed them over:
#   WALLETS=/root/wallets-public.json      the DAO's PUBLIC wallet file (never words, never keys)
#   OWNER_WALLETS=0x…,cosmos1…             the owner's back-office addresses (public)
# Secrets (OpenAI, Google, SMTP) are never passed here: the owner puts them into /etc/game/*.env himself.
set -euo pipefail
cd "$(dirname "$0")/.."
CONFIG=deploy/hosting.json
say() { printf '%s\n' "$*"; }
die() { say "STOP: $*" >&2; exit 1; }

names() { python3 -c 'import json,sys; c=json.load(open(sys.argv[1])); print(" ".join(" ".join(str(c.get(k,"")).split()) for k in ("domains","crossroads","kids","teens","shop","forum","wiki")))' "$CONFIG"; }

check() {
  say "== The server"
  [ -f /etc/os-release ] && grep -E '^PRETTY_NAME=' /etc/os-release | cut -d= -f2
  say "memory: $(awk '/MemTotal/ {printf "%.1f GB", $2/1048576}' /proc/meminfo) (the forum wants about 4 GB)"
  say "disk free: $(df -h / | awk 'NR==2 {print $4}')"
  local mine; mine="$(curl -fsS4 --max-time 5 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')"
  say "this server's address: $mine"
  say ""
  say "== DNS (each name must point at $mine)"
  local name got bad=0
  for name in $(names) shop.malign.me kids.malign.io seniors.gameoflife.digital; do
    got="$(getent ahostsv4 "$name" 2>/dev/null | awk 'NR==1 {print $1}')"
    if [ "$got" = "$mine" ]; then say "  ok    $name"; else say "  MISSING $name -> ${got:-no record}"; bad=1; fi
  done
  [ "$bad" = 0 ] || say "Add in hPanel → Domains → <domain> → DNS records: A @ and A * pointing to $mine (see meta/hosting/README.md)."
  say ""
  say "== What only the owner can give (not needed for the sites to come up)"
  [ -n "${WALLETS:-}" ] && say "  wallet file: $WALLETS" || say "  wallet file: not given; the DAO's wallets stay unpublished"
  [ -n "${OWNER_WALLETS:-}" ] && say "  back office: $OWNER_WALLETS" || say "  back office: no owner address yet; the back office stays closed"
  for key in OPENAI_API_KEY GOOGLE_CLIENT_ID; do
    if [ -r /etc/game/game.env ] && grep -q "^$key=." /etc/game/game.env; then say "  $key: set"; else say "  $key: not set (owner)"; fi
  done
}

args() {
  local a=(--config "$CONFIG")
  [ -n "${WALLETS:-}" ] && a+=(--wallets "$WALLETS")
  [ -n "${OWNER_WALLETS:-}" ] && a+=(--owner-wallets "$OWNER_WALLETS")
  printf '%s\n' "${a[@]}"
}

case "${1:-}" in
  check) check ;;
  plan) mapfile -t A < <(args); python3 deploy/setup.py --dry-run "${A[@]}" ;;
  go)
    [ "$(id -u)" = 0 ] || die "run it as root: sudo bash deploy/handover.sh go"
    mapfile -t A < <(args)
    python3 deploy/setup.py "${A[@]}"
    say ""; check ;;
  *) say "usage: bash deploy/handover.sh check | plan | go   (read meta/hosting/README.md first)"; exit 2 ;;
esac
