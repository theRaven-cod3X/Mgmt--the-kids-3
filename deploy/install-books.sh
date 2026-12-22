#!/usr/bin/env bash
# Puts the 102 approved Pip books on the server. Run as root, from a verified checkout of the release that lists them
# (tools/library/published.json), BEFORE deploy/vps-setup.sh of that release:
#   cd /root/game-setup && bash deploy/install-books.sh /root/pip-books.zip
# It checks every file's fingerprint first. If one is wrong, missing or extra, nothing changes.
# The books that were there before are kept beside the new ones, for a rollback.
set -euo pipefail
umask 022
zip="${1:?Give the zip with the 102 PDFs}"
base="${LIBRARY_DIR:-/var/lib/game-library}"
live="$base/published/books"
[ -f tools/library/published.json ] || { echo "Run this from the release's checkout." >&2; exit 1; }
install -d -m 0755 "$base" "$base/published"
new="$(mktemp -d "$base/books-new.XXXXXX")"
trap 'rm -rf -- "$new"' EXIT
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
old=""
if [ -e "$live" ]; then
  old="$base/books-before-$(date -u +%Y%m%dT%H%M%SZ)"
  mv -- "$live" "$old"
fi
if ! mv -- "$new" "$live"; then
  [ -z "$old" ] || mv -- "$old" "$live"
  echo "Stopped: could not put the new books in place. The books from before are back." >&2
  exit 1
fi
echo "Books installed: $(find "$live" -name '*.pdf' | wc -l)"
[ -z "$old" ] || echo "The books from before are in $old"
