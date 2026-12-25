#!/usr/bin/env bash
# Makes the programs the app brings: dukat-wallet, dukat-net, and dukatd with the checksum of the tested one.
# GODOT=PROGRAM (Godot 4.8 with its web export templates) also makes the world drawn with Godot. Without it the package leaves that out.
# DUKATD=FILE takes a finished dukatd instead of building it, which needs about 1 GB of downloads. It is compared too.
set -euo pipefail
cd "$(dirname "$(realpath "$0")")/.."
parts="$PWD/src-tauri/parts" chain="$PWD/../../tools/dukat-chain"
mkdir -p "$parts"
expected="$(cut -d ' ' -f 1 "$chain/dukatd.sha256")"
same() { [ -f "$1" ] && [ "$(sha256sum "$1" | cut -d ' ' -f 1)" = "$expected" ]; }
if ! same "$parts/dukatd"; then
  if [ -n "${DUKATD:-}" ]; then cp "$DUKATD" "$parts/dukatd"; else bash "$chain/build.sh" "$parts/dukatd"; fi
  same "$parts/dukatd" || { rm -f "$parts/dukatd"; echo "dukatd differs from tools/dukat-chain/dukatd.sha256" >&2; exit 1; }
fi
(cd "$chain" && GOTOOLCHAIN=go1.26.12 CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -buildvcs=false -ldflags '-s -w' -o "$parts/dukat-wallet" ./cmd/dukat-wallet)
(cd ../../tools/dukat-net && GOTOOLCHAIN=auto CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -buildvcs=false -ldflags '-s -w' -o "$parts/dukat-net" .)
rm -rf "$parts/world"
mkdir "$parts/world"
if [ -n "${GODOT:-}" ]; then bash godot/world/export.sh "$parts/world"; else echo "This package was made without Godot." > "$parts/world/note.txt"; fi
chmod 0755 "$parts/dukatd" "$parts/dukat-wallet" "$parts/dukat-net"
echo "The parts are ready: $parts"
