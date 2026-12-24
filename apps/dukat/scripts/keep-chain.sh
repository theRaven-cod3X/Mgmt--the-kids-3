#!/usr/bin/env bash
# Makes a .tar.gz of a new app for a chain that goes on with an older dukatd. The window is the new one, and everything
# that touches the chain (dukatd, dukat-wallet, dukat-laptop.sh) is byte for byte that of the older package. So the app
# does not offer to begin the chain again.
#
#   bash scripts/keep-chain.sh NEW.tar.gz OLD.tar.gz
set -euo pipefail
[ "$#" = 2 ] || { sed -n '2,6p' "$0"; exit 2; }
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir "$work/new" "$work/old"
tar -C "$work/new" -xzf "$1"
tar -C "$work/old" -xzf "$2"
new=("$work"/new/dukat-desktop-*) old=("$work"/old/dukat-desktop-*)
chain=lib/Dukat/tools/dukat-chain
(cd "${old[0]}/$chain" && sha256sum --check --quiet dukatd.sha256)
rm -r "${new[0]:?}/lib/Dukat"
cp -r "${old[0]}/lib/Dukat" "${new[0]}/lib/"
name="$(basename "${new[0]}")-keeps-$(cut -c 1-8 "${old[0]}/$chain/dukatd.sha256")"
mv "${new[0]}" "$work/new/$name"
out="$(dirname "$(realpath "$1")")/$name.tar.gz"
tar -C "$work/new" --owner=0 --group=0 -czf "$out" "$name"
sha256sum "$out"
