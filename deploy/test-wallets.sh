#!/usr/bin/env bash
# Makes the extra test wallets that are to vote on a new practice chain, beside the ones you have. You run it yourself:
#
#   bash test-wallets.sh                  makes test-1, test-2 and test-3
#   bash test-wallets.sh NAME NAME ...    makes these instead
#
# "dukat-wallet" does the work. It shows the 24 words of each wallet once, on your screen only, and asks for three of
# them. This script does not see them or your passphrase. It writes the public addresses, and nothing else, to
# dukat-members.txt in your folder for downloads. A wallet that is there already stays as it is, so you can stop at any
# time and run it again.
set -euo pipefail

die() { printf '\nSTOPPED: %s\n' "$*" >&2; exit 1; }
[ "$(id -u)" != 0 ] || die "Run this as yourself, not as root."
[ -t 0 ] && [ -t 1 ] || die "Run this in a terminal window. The words must reach your eyes only."

here="$(dirname "$(realpath "$0")")"
wallet=
for at in "$HOME/.local/opt/dukat-desktop/lib/Dukat/bin/dukat-wallet" /usr/lib/Dukat/bin/dukat-wallet "$here/../bin/dukat-wallet" "$(command -v dukat-wallet || true)"; do
  if [ -n "$at" ] && [ -x "$at" ]; then wallet="$at"; break; fi
done
[ -n "$wallet" ] || die "dukat-wallet is not on this computer. Install the Dukát app first."

[ "$#" -gt 0 ] || set -- test-1 test-2 test-3
address() { "$wallet" list | awk -v name="$1" '$1 == name { print $2 }'; }

number=0
for name in "$@"; do
  number=$((number + 1))
  printf '\n=== Wallet %s of %s: %s ===\n\n' "$number" "$#" "$name"
  if [ -n "$(address "$name")" ]; then echo "It is there already and stays as it is."; continue; fi
  "$wallet" create "$name" || die "$name was not made. Run this script again to go on from here."
done

folder="$(xdg-user-dir DOWNLOAD 2> /dev/null || true)"
[ -d "$folder" ] || folder="$HOME"
for name in "$@"; do printf '%s %s\n' "$name" "$(address "$name")"; done > "$folder/dukat-members.txt"
printf '\nAll %s wallets are ready. Their public addresses, which anyone may know, are in %s:\n\n' "$#" "$folder/dukat-members.txt"
cat "$folder/dukat-members.txt"
