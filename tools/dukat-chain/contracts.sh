#!/usr/bin/env bash
# Compiles the Assembly's six contracts from ../../contracts into app/wasm, where the program takes them from.
# The same source gives the same bytes in any folder. Needs rustup with
#   rustup toolchain install 1.81 --profile minimal --target wasm32-unknown-unknown
#
#   ./contracts.sh          writes them
#   ./contracts.sh --check  only compares them with the ones in app/wasm
set -euo pipefail
cd "$(dirname "$0")"
wasm="$PWD/app/wasm"
cd ../../contracts
export RUSTFLAGS="-C link-arg=-s --remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}=/cargo --remap-path-prefix=$PWD=/contracts"
out="$PWD/target/dukat"
for p in dao-members dao-assembly dao-timelock dao-jury dao-senate dao-civic; do # one at a time: each its own features
  cargo +1.81 build --release --locked --lib -p "$p" --target wasm32-unknown-unknown --target-dir "$out"
  file="${p//-/_}.wasm"
  if [ "${1:-}" = --check ]; then
    cmp "$out/wasm32-unknown-unknown/release/$file" "$wasm/$file"
  else
    install -D -m 0644 "$out/wasm32-unknown-unknown/release/$file" "$wasm/$file"
  fi
done
