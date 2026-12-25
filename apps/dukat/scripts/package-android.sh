#!/usr/bin/env bash
# Makes the app for Android phones (arm64) as one .apk file. It needs ANDROID_HOME with a platform and build tools, NDK_HOME,
# Java 17 or newer, and the Rust target aarch64-linux-android. The file is signed with this machine's test key: another
# machine's cannot replace it on a phone without removing the app and its wallets first. Nothing here is published.
set -euo pipefail
cd "$(dirname "$(realpath "$0")")/.."
: "${ANDROID_HOME:?}" "${NDK_HOME:?}"
[ -d node_modules ] || npm ci
[ -d src-tauri/gen/android ] || npx tauri android init --ci --skip-targets-install
app=src-tauri/gen/android/app
libs="$PWD/$app/src/main/jniLibs/arm64-v8a"
mkdir -p "$libs"
# Go's linker refuses a name that one of the wallet's parts takes from Go itself on Android.
build() { CGO_ENABLED=0 GOOS=android GOARCH=arm64 go build -trimpath -buildvcs=false -ldflags '-s -w -checklinkname=0' -o "$libs/$1" "$2"; }
(cd ../../tools/dukat-chain && GOTOOLCHAIN=go1.26.12 build libdukat_wallet.so ./cmd/dukat-wallet)
(cd ../../tools/dukat-net && GOTOOLCHAIN=auto build libdukat_net.so .)
# The two programs have to lie on the phone as files, and stay as they were built.
if ! grep -q useLegacyPackaging "$app/build.gradle.kts"; then
  printf '\nandroid { packaging { jniLibs { useLegacyPackaging = true; keepDebugSymbols += "**/libdukat_*.so" } } }\n' >> "$app/build.gradle.kts"
fi
npx tauri android build --debug --apk --target aarch64 --ci
find "$app/build/outputs/apk" -name '*.apk' -exec sha256sum {} +
