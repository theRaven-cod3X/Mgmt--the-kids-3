#!/usr/bin/env bash
# Makes the app for Android phones (arm64) as one .apk file. It needs ANDROID_HOME with a platform and build tools, NDK_HOME,
# Java 17 or newer, and the Rust target aarch64-linux-android. PHONE=x86_64 makes it for an emulator instead.
# The file is signed with this machine's test key (~/.android/debug.keystore, made when missing): another machine's cannot
# replace it on a phone without removing the app and its wallets first. Nothing here is published.
set -euo pipefail
cd "$(dirname "$(realpath "$0")")/.."
: "${ANDROID_HOME:?}" "${NDK_HOME:?}"
case "${PHONE:-arm64}" in
  arm64) target=aarch64 abi=arm64-v8a arch=arm64 ;;
  x86_64) target=x86_64 abi=x86_64 arch=amd64 ;;
  *) echo "PHONE is arm64 or x86_64" >&2; exit 1 ;;
esac
[ -d node_modules ] || npm ci
[ -d src-tauri/gen/android ] || npx tauri android init --ci --skip-targets-install
app="$PWD/src-tauri/gen/android/app"
# Only this build's programs belong in the package.
rm -rf "$app/src/main/jniLibs" "$app/build/outputs/apk"
libs="$app/src/main/jniLibs/$abi"
mkdir -p "$libs"
# Android links x86_64 programs only from outside Go, so that one takes the kit's compiler.
cgo=0
if [ "$arch" = amd64 ]; then cgo=1; CC="$(echo "$NDK_HOME"/toolchains/llvm/prebuilt/*/bin/x86_64-linux-android29-clang)"; export CC; fi
# The tag leaves out the chain's contract engine, as a build without the kit's compiler does by itself: a wallet has no use for it.
# Go's linker refuses a name that one of the wallet's parts takes from Go itself on Android.
build() { CGO_ENABLED=$cgo GOOS=android GOARCH=$arch go build -tags nolink_libwasmvm -trimpath -buildvcs=false -ldflags '-s -w -checklinkname=0' -o "$libs/$1" "$2"; }
(cd ../../tools/dukat-chain && GOTOOLCHAIN=go1.26.12 build libdukat_wallet.so ./cmd/dukat-wallet)
(cd ../../tools/dukat-net && GOTOOLCHAIN=auto build libdukat_net.so .)
# The two programs have to lie on the phone as files, and stay as they were built.
if ! grep -q useLegacyPackaging "$app/build.gradle.kts"; then
  printf '\nandroid { packaging { jniLibs { useLegacyPackaging = true; keepDebugSymbols += "**/libdukat_*.so" } } }\n' >> "$app/build.gradle.kts"
fi
# Android copies an app's files to the owner's Google account and to a new phone by itself. These hold wallets, so they stay.
manifest="$app/src/main/AndroidManifest.xml"
cat > "$app/src/main/res/xml/stay_here.xml" <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
    <cloud-backup><exclude domain="root" /><exclude domain="file" /><exclude domain="database" /><exclude domain="sharedpref" /><exclude domain="external" /></cloud-backup>
    <device-transfer><exclude domain="root" /><exclude domain="file" /><exclude domain="database" /><exclude domain="sharedpref" /><exclude domain="external" /></device-transfer>
</data-extraction-rules>
XML
if ! grep -q stay_here "$manifest"; then
  sed -i 's|<application$|<application\n        android:allowBackup="false"\n        android:dataExtractionRules="@xml/stay_here"|' "$manifest"
fi
grep -q 'allowBackup="false"' "$manifest" || { echo "backups are not switched off in $manifest" >&2; exit 1; }
# Not a debug build: a computer on the cable could read the wallets of one.
npx tauri android build --apk --target "$target" --ci
key="$HOME/.android/debug.keystore"
if [ ! -f "$key" ]; then
  mkdir -p "$HOME/.android"
  keytool -genkeypair -keystore "$key" -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=Android Debug,O=Android,C=US'
fi
version="$(node -p 'require("./src-tauri/tauri.conf.json").version')"
out="$PWD/src-tauri/target/Dukat-$version-android-${PHONE:-arm64}.apk"
unsigned="$(find "$app/build/outputs/apk" -name '*-release-unsigned.apk')"
signer="$(find "$ANDROID_HOME/build-tools" -name apksigner | sort -V | tail -1)"
"$signer" sign --ks "$key" --ks-pass pass:android --out "$out" "$unsigned"
rm -f "$out.idsig"
sha256sum "$out"
