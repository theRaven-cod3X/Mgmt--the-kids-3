#!/usr/bin/env bash
# Puts the 108 approved Pip books on the server. Run as root, from a verified checkout of the release that lists them
# (tools/library/published.json), right after deploy/vps-setup.sh of that release:
#   cd /root/game-setup && bash deploy/install-books.sh /root/pip-books.zip
# It fills two folders: the public downloads, and the game's own copies (BOOKS_DIR) of Pip's three English books,
# which the riddle and the codes open. The game holds back a copy whose fingerprint is not its release's.
# It checks every file's fingerprint first. If one is wrong, missing or extra, nothing changes.
# The books that were there before are kept, for a rollback. Nothing has to restart.
set -euo pipefail
umask 022
zip="${1:?Give the zip with the 108 PDFs}"
base="${LIBRARY_DIR:-/var/lib/game-library}"
live="$base/published/books"
readers="${BOOKS_DIR:-/var/lib/game/books}"
# The game's name for a book (its key in public/config.js) and the approved file it is.
copies=(
  pip-little:The-Little-Book-of-Pip-EN.pdf
  pip-christmas:Pip-and-the-Not-So-Scary-AI-EN.pdf
  pip-pets:Pip-for-Cats-and-Dogs-EN.pdf
)
[ -f tools/library/published.json ] || { echo "Run this from the release's checkout." >&2; exit 1; }
[ -d "$readers" ] || { echo "Stopped: $readers is not there yet. Run deploy/vps-setup.sh first." >&2; exit 1; }
install -d -m 0755 "$base" "$base/published"
new="$(mktemp -d "$base/books-new.XXXXXX")"
staged=""
trap 'rm -rf -- "$new" ${staged:+"$staged"}' EXIT
python3 -I - "$zip" tools/library/published.json "$new" <<'PY'
import hashlib, json, sys
from pathlib import Path
from zipfile import ZipFile
source, listing, target = sys.argv[1:]
expected = json.loads(Path(listing).read_text())
with ZipFile(source) as archive:
    names = [entry.filename for entry in archive.infolist()]
    if sorted(names) != sorted(expected):
        wrong = sorted(set(names) ^ set(expected))[:5]
        sys.exit(f"Stopped: the zip does not hold exactly the {len(expected)} approved files. Look at: {wrong}")
    for entry in archive.infolist():
        if entry.file_size > 16 * 1024 * 1024:
            sys.exit(f"Stopped: {entry.filename} is too large.")
        data = archive.read(entry)
        if hashlib.sha256(data).hexdigest() != expected[entry.filename]:
            sys.exit(f"Stopped: {entry.filename} is not the approved file.")
        (Path(target) / entry.filename).write_bytes(data)
print(f"Checked {len(expected)} approved files.")
PY
chmod 0755 "$new"
chmod 0644 "$new"/*.pdf
# The game's copies wait inside its own folder, so that putting them in place is one rename each.
staged="$(mktemp -d "$readers/.new.XXXXXX")"
for copy in "${copies[@]}"; do
  cp -- "$new/${copy#*:}" "$staged/${copy%%:*}.pdf"
done
chown --reference="$readers" "$staged"/*.pdf
chmod 0640 "$staged"/*.pdf
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
old=""
if [ -e "$live" ]; then
  old="$base/books-before-$stamp"
  mv -- "$live" "$old"
fi
if ! mv -- "$new" "$live"; then
  [ -z "$old" ] || mv -- "$old" "$live"
  echo "Stopped: could not put the new books in place. The books from before are back." >&2
  exit 1
fi
echo "Books installed: $(find "$live" -name '*.pdf' | wc -l)"
[ -z "$old" ] || echo "The books from before are in $old"
kept="$base/readers-before-$stamp"
for copy in "${copies[@]}"; do
  key="${copy%%:*}"
  if [ -e "$readers/$key.pdf" ]; then
    install -d -m 0700 "$kept"
    cp -p -- "$readers/$key.pdf" "$kept/"
  fi
  mv -f -- "$staged/$key.pdf" "$readers/$key.pdf"
done
echo "Copies for the riddle and the codes: ${#copies[@]}"
[ ! -d "$kept" ] || echo "The game's copies from before are in $kept"
