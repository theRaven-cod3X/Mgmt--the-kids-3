#!/usr/bin/env bash
# Makes the installer for Windows (x86_64), on Linux. It needs mingw-w64, nsis, and the Rust target x86_64-pc-windows-gnu.
# It installs for one person and asks for no administrator password. Nothing here is signed or published, so Windows warns
# about an unknown publisher. GODOT=PROGRAM also brings the world drawn with Godot, as in parts.sh.
set -euo pipefail
cd "$(dirname "$(realpath "$0")")/.."
parts="$PWD/src-tauri/parts" target=x86_64-pc-windows-gnu
mkdir -p "$parts"
build() { CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -buildvcs=false -ldflags '-s -w' -o "$parts/$1.exe" "$2"; }
(cd ../../tools/dukat-chain && GOTOOLCHAIN=go1.26.12 build dukat-wallet ./cmd/dukat-wallet)
(cd ../../tools/dukat-net && GOTOOLCHAIN=auto build dukat-net .)
if [ -n "${GODOT:-}" ]; then
  rm -rf "$parts/world"
  mkdir "$parts/world"
  bash godot/world/export.sh "$parts/world"
elif [ ! -f "$parts/world/index.html" ]; then
  mkdir -p "$parts/world"
  echo "This package was made without Godot." > "$parts/world/note.txt"
fi
[ -d node_modules ] || npm ci
npx tauri build --target "$target" --bundles nsis
cd "src-tauri/target/$target/release/bundle/nsis"
sha256sum ./*.exe | tee sha256.txt
