#!/usr/bin/env bash
# Makes the web build: export.sh FOLDER. Needs Godot 4.8 with its web export templates (GODOT names the program).
# Then: dukat-wallet page --game FOLDER, and open http://127.0.0.1:8119/shell/
set -euo pipefail
[ $# = 1 ] || { echo "export.sh FOLDER" >&2; exit 2; }
mkdir -p "$1"
out="$(realpath "$1")" godot="${GODOT:-godot}"
cd "$(dirname "$(realpath "$0")")"
"$godot" --headless --import
"$godot" --headless --export-release Web "$out/index.html" 2>&1 | tee "$out/export.log"
# Godot says that all is well even when a script does not run.
if grep -q ERROR "$out/export.log"; then exit 1; fi
rm "$out/export.log"
cp shell/shell.js shell/day.js shell/shell.css "$out/"
