#!/usr/bin/env bash
# Makes the packages for Linux x86_64: a .deb, an AppImage, and a .tar.gz that needs no administrator password.
# They run on systems at least as new as the one they are built on. Nothing here is signed or published.
set -euo pipefail
cd "$(dirname "$(realpath "$0")")/.."
bash scripts/parts.sh
[ -d node_modules ] || npm ci
# "strip" would change dukatd, and then its checksum is no longer that of the tested program.
NO_STRIP=1 APPIMAGE_EXTRACT_AND_RUN=1 npx tauri build --bundles "${BUNDLES:-deb,appimage}"

out=src-tauri/target/release/bundle expected="$(cut -d ' ' -f 1 ../../tools/dukat-chain/dukatd.sha256)"
version="$(node -p 'require("./src-tauri/tauri.conf.json").version')"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
dpkg-deb -x "$out"/deb/*_"$version"_amd64.deb "$work/deb"
actual="$(sha256sum "$work/deb/usr/lib/Dukat/tools/dukat-chain/dukatd" | cut -d ' ' -f 1)"
[ "$actual" = "$expected" ] || { echo "The package changed dukatd" >&2; exit 1; }

# The same files for one person's own folder.
home="$work/dukat-desktop-$version"
mkdir -p "$home" "$out/home"
cp -r "$work/deb/usr/bin" "$work/deb/usr/lib" "$home/"
cp src-tauri/icons/icon.png scripts/install-home.sh "$home/"
mv "$home/install-home.sh" "$home/install.sh"
tar -C "$work" --owner=0 --group=0 -czf "$out/home/dukat-desktop-$version.tar.gz" "$(basename "$home")"
(cd "$out" && sha256sum deb/*.deb appimage/*.AppImage home/*.tar.gz 2> /dev/null) | tee "$out/sha256.txt"
