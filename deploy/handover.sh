#!/usr/bin/env bash
# Follow deploy/HOSTINGER.md#verified-setup from a trusted copy before every run.
# See meta/hosting/README.md for the prerequisites and release approvals.
#
#   bash deploy/handover.sh names    lists all configured names without contacting the network
#   bash deploy/handover.sh raven    prints only the six Raven Caddy blocks for review, changes nothing
#   bash deploy/handover.sh dao      prints only the adult DAO redirect for review, changes nothing
#   bash deploy/handover.sh check    looks at the server and the DNS, changes nothing
#   bash deploy/handover.sh plan     the whole setup as a dry run: every step, nothing changed
#   bash deploy/handover.sh go       the real setup (as root), then the checks again
#
# The names come from deploy/hosting.json (public names only). Optional, if the owner has handed them over:
#   WALLETS=/root/wallets-public.json      the DAO's PUBLIC wallet file (never words, never keys)
#   plan and go accept --install-owner-wallets to use the root-only /etc/game/owner-wallets file.
# Secrets (OpenAI, Google, SMTP) are never passed here: the owner puts them into /etc/game/*.env himself.
set -euo pipefail
say() { printf '%s\n' "$*"; }
die() { say "STOP: $*" >&2; exit 1; }

if [[ -v OWNER_WALLETS || -v OFFICE_OWNER_WALLETS ]]; then
  die "Keep back-office addresses out of the environment. See meta/hosting/README.md."
fi
cd "$(dirname "$0")/.."
CONFIG=deploy/hosting.json

names() { python3 deploy/setup.py --config "$CONFIG" --list-hosts; }

local_ipv4() {
  # Ask the kernel which local address it would use. No packet leaves the VPS.
  local src
  src="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for (i=1; i<NF; i++) if ($i=="src") {print $(i+1); exit}}')" || src=''
  if [[ -z "$src" ]]; then
    src="$(hostname -I 2>/dev/null | awk '{for (i=1; i<=NF; i++) if ($i ~ /^[0-9]+\./ && $i !~ /^127\./) {print $i; exit}}')" || src=''
  fi
  printf '%s\n' "$src"
}

check() {
  say "== The server"
  [ -f /etc/os-release ] && grep -E '^PRETTY_NAME=' /etc/os-release | cut -d= -f2
  say "memory: $(awk '/MemTotal/ {printf "%.1f GB", $2/1048576}' /proc/meminfo) (the forum wants about 4 GB)"
  say "disk free: $(df -h / | awk 'NR==2 {print $4}')"
  local mine
  mine="$(local_ipv4)"
  say ""
  say "== DNS (compare configured hosts with the local IPv4 address)"
  local name got hosts bad=0
  hosts="$(names)"
  for name in $hosts; do
    got="$(getent ahostsv4 "$name" 2>/dev/null | awk '!seen[$1]++ {print $1}')" || got=''
    if [[ -n "$mine" && "$got" = "$mine" ]]; then say "  ok    $name"; else say "  CHECK $name"; bad=1; fi
  done
  [ "$bad" = 0 ] || say "Compare DNS with the public IPv4 in hPanel. NAT or multiple addresses may require manual verification."
  say ""
  say "== What only the owner can give (not needed for the sites to come up)"
  [ -n "${WALLETS:-}" ] && say "  DAO wallet file: supplied" || say "  DAO wallet file: not supplied"
  for key in OFFICE_OWNER_WALLETS OPENAI_API_KEY GOOGLE_CLIENT_ID; do
    if [ -r /etc/game/game.env ] && grep -q "^$key=." /etc/game/game.env; then say "  $key: set"; else say "  $key: not set (owner)"; fi
  done
}

args=(--config "$CONFIG")
if [[ -n "${WALLETS:-}" ]]; then args+=(--wallets "$WALLETS"); fi
if (( $# > 1 )); then
  [[ $# = 2 && ($1 = plan || $1 = go) && $2 = --install-owner-wallets ]] || die "Unexpected arguments. See meta/hosting/README.md."
  args+=(--install-owner-wallets)
fi

case "${1:-}" in
  names) names ;;
  dao) (source deploy/vps-setup.sh; render_dao_alias) ;;
  raven) (source deploy/vps-setup.sh; render_raven_hosts) ;;
  check) check ;;
  plan) python3 deploy/setup.py --dry-run "${args[@]}" ;;
  go)
    [ "$(id -u)" = 0 ] || die "run it as root: sudo bash deploy/handover.sh go"
    python3 deploy/setup.py "${args[@]}"
    say ""; check ;;
  *) say "usage: bash deploy/handover.sh names | dao | raven | check | {plan,go} [--install-owner-wallets]   (read meta/hosting/README.md first)"; exit 2 ;;
esac
