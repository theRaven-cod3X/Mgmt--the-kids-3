#!/usr/bin/env bash
# Builds dukatd for Linux x86_64 as one file that needs nothing else, with the same bytes on every machine.
# The program holds a library in C and Rust that runs contracts, so a C compiler is needed. A server's own would
# give other bytes after every update, so this uses one exact compiler and one exact library, checked by SHA-256.
#
#   ./build.sh dukatd            needs Go, curl and python3; keeps the two downloads in TOOLS (default ~/.cache/dukat-tools)
set -euo pipefail
[ "$#" = 1 ] || { sed -n '2,7p' "$0"; exit 2; }
out="$(realpath -m "$1")"
cd "$(dirname "$(realpath "$0")")"
tools="${TOOLS:-$HOME/.cache/dukat-tools}"
mkdir -p "$tools"

# Zig 0.17.1 is the compiler, as its makers publish it on the Python package index.
zig_url=https://files.pythonhosted.org/packages/59/e3/2a34676370a11c36b7cd04ffb2439c1089c0530cf4b01408c77cf7f8d9c3/ziglang-0.17.1-py3-none-manylinux_2_12_x86_64.manylinux2010_x86_64.musllinux_1_1_x86_64.whl
zig_sum=ea6cc5d87b033cf0aedfbc8f9549a908cae6c50ac31f1698188fa48a74524b54
# The library must be the version in go.mod.
vm=v3.0.10
vm_url=https://github.com/CosmWasm/wasmvm/releases/download/$vm/libwasmvm_muslc.x86_64.a
vm_sum=6b61a55dc23ce9d045faf0e1e36c3b8d78c45e957be9c6be94eb51c9f18a4406
grep -q "github.com/CosmWasm/wasmvm/v3 $vm\$" go.mod || { echo "build.sh and go.mod name different versions of wasmvm" >&2; exit 1; }

get() { # URL SHA256 FILE
  if ! echo "$2  $3" | sha256sum --check --status 2> /dev/null; then
    curl --fail --silent --show-error --location --retry 3 --proto '=https' --output "$3" "$1"
    echo "$2  $3" | sha256sum --check --quiet
  fi
}
get "$vm_url" "$vm_sum" "$tools/libwasmvm_muslc.x86_64.a"
get "$zig_url" "$zig_sum" "$tools/zig.whl"
rm -rf "$tools/zig"
python3 -I -m zipfile -e "$tools/zig.whl" "$tools/zig"
chmod +x "$tools/zig/ziglang/zig"
printf '#!/bin/sh\nexec "%s" cc -target x86_64-linux-musl "$@"\n' "$tools/zig/ziglang/zig" > "$tools/cc"
chmod +x "$tools/cc"

export CC="$tools/cc" CGO_ENABLED=1 CGO_CFLAGS=-O2 CGO_LDFLAGS="-L$tools" GOOS=linux GOARCH=amd64 GOAMD64=v1 GOTOOLCHAIN=go1.26.12
# Gigabytes of parts: not in /tmp, which can be small or in memory.
export TMPDIR="$tools/tmp" GOTMPDIR="$tools/tmp"
mkdir -p "$TMPDIR"
export ZIG_GLOBAL_CACHE_DIR="$tools/zig-cache" ZIG_LOCAL_CACHE_DIR="$tools/zig-cache"
go build -mod=readonly -trimpath -buildvcs=false -tags muslc \
  -ldflags '-s -w -buildid= -linkmode external -extldflags "-static -lunwind"' -o "$out" ./cmd/dukatd
