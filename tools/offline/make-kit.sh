#!/usr/bin/env bash
# make-kit: on your ONLINE computer, puts everything the air-gapped machine needs onto one folder (a USB stick),
# with a checksum list. Nothing secret is made, read or written here, and nothing goes over the network.
#
#   bash tools/offline/make-kit.sh /media/kit
#   bash tools/offline/make-kit.sh /media/kit --neutrond ~/Downloads/neutrond-linux-amd64 --neutrond-sha256 <64 hex>
#
# What goes onto the kit:
#   wallets/          the offline wallet tool (tools/wallets: Python 3.9+, standard library only)
#   ceremony.sh       the key ceremony, step by step (checks, make, restore test, verify)
#   neutron-sign.sh   signing Neutron transactions offline with neutrond (optional: only with --neutrond)
#   README.md         tools/offline/README.md
#   KIT-INFO.txt      the commit it came from, whether that commit is signed, the date
#   SHA256SUMS        a checksum of every file above
# At the end it prints ONE line, the SHA-256 of SHA256SUMS. Write it on paper: the offline machine checks it before
# anything runs, so a stick changed on the way is noticed.
#
# The neutrond binary is optional and never downloaded here: fetch it yourself from Neutron's own release page,
# and give the checksum that page publishes with --neutrond-sha256. The kit refuses a binary that does not match.
set -euo pipefail
umask 022
cd "$(dirname "$0")/../.."

say() { printf '%s\n' "$*"; }
die() { printf 'STOP: %s\n' "$*" >&2; exit 1; }

out="" neutrond="" neutrond_sha=""
while [ $# -gt 0 ]; do
  case "$1" in
    --neutrond) neutrond="${2:-}"; shift 2 ;;
    --neutrond-sha256) neutrond_sha="${2:-}"; shift 2 ;;
    -h|--help) sed -n '2,22p' "$0"; exit 0 ;;
    -*) die "unknown option $1 (see --help)" ;;
    *) [ -z "$out" ] || die "one folder only"; out="$1"; shift ;;
  esac
done
[ -n "$out" ] || die "which folder? bash tools/offline/make-kit.sh /media/kit"
command -v sha256sum >/dev/null || die "sha256sum is missing (coreutils)."

# Only files that are committed go onto the kit, so the kit is exactly one commit that anyone can look at.
commit="unknown" signed="unknown (no git here)"
if command -v git >/dev/null && git rev-parse --git-dir >/dev/null 2>&1; then
  if [ -n "$(git status --porcelain -- tools/wallets tools/offline)" ]; then
    die "tools/wallets or tools/offline has changes that are not committed. Commit them, or take a clean copy."
  fi
  commit="$(git rev-parse HEAD)"
  if git cat-file commit HEAD | grep -q '^gpgsig'; then signed="yes (check it: git verify-commit HEAD)"; else signed="NO: this commit carries no signature"; fi
fi

if [ -e "$out" ] && [ -n "$(ls -A -- "$out" 2>/dev/null)" ]; then die "$out is not empty. Use an empty folder, so nothing old rides along."; fi
mkdir -p -- "$out/wallets"

cp -- tools/wallets/*.py tools/wallets/bip39-english.txt "$out/wallets/"
cp -- tools/offline/ceremony.sh tools/offline/README.md "$out/"
if [ -n "$neutrond" ]; then
  [ -f "$neutrond" ] || die "no file at $neutrond"
  [[ "$neutrond_sha" =~ ^[0-9a-f]{64}$ ]] || die "--neutrond-sha256 must be the 64 hex characters Neutron's release page publishes for this file."
  got="$(sha256sum -- "$neutrond" | cut -d' ' -f1)"
  [ "$got" = "$neutrond_sha" ] || die "neutrond's checksum is $got, not $neutrond_sha. Download it again from Neutron's own release page."
  mkdir -p -- "$out/bin"
  cp -- "$neutrond" "$out/bin/neutrond"
  chmod 0755 "$out/bin/neutrond"
  cp -- tools/offline/neutron-sign.sh "$out/"
fi

{
  say "Offline kit for the Game of Life DAO's wallets and Neutron signing."
  say "made:    $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  say "commit:  $commit"
  say "signed:  $signed"
  [ -n "$neutrond" ] && say "neutrond sha256: $neutrond_sha (as published by Neutron)"
  say "BIP-39 list sha256 must be 2f5eed53a4727b4bf8880d8f3f199efc90e58503646d9ff8eff3a2ed3b24dbda"
} > "$out/KIT-INFO.txt"

( cd "$out" && find . -type f ! -name SHA256SUMS -print0 | LC_ALL=C sort -z | xargs -0 sha256sum > SHA256SUMS )
grep -q ' ./wallets/bip39-english.txt$' "$out/SHA256SUMS" || die "the word list is missing from the kit"
grep -q '^2f5eed53a4727b4bf8880d8f3f199efc90e58503646d9ff8eff3a2ed3b24dbda ' "$out/SHA256SUMS" || die "tools/wallets/bip39-english.txt is not the published BIP-39 list"

sync
say "The kit is in $out ($(wc -l < "$out/SHA256SUMS") files), from commit $commit."
say "Signed commit: $signed"
say ""
say "Write this line on paper. The offline machine checks it first:"
say "  KIT $(sha256sum -- "$out/SHA256SUMS" | cut -d' ' -f1)"
