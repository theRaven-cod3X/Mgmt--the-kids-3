#!/usr/bin/env bash
# Puts the 340 approved Pip books on the server. Run as root, from a verified checkout of the release that lists them,
# right after deploy/vps-setup.sh of that release:
#   cd /root/game-setup && bash deploy/install-books.sh /root/pip-books.zip
# One zip holds every book. Two lists in the release say where each one goes:
# - tools/library/published.json: the open books. They go to the public downloads, and the game gets its own copies
#   (BOOKS_DIR) of Pip's two English books that the riddle and the codes open.
# - server/adult-books.json: the books for readers of 18 and over. They go to BOOKS_DIR/adult only, where the game
#   hands them to a signed-in adult (server/adult-books.js). They are never put in the public downloads.
# The game holds back a copy whose fingerprint is not its release's.
# It checks every file's fingerprint first. If one is wrong, missing or extra, nothing changes.
# The books that were there before are kept, for a rollback. Nothing has to restart.
set -euo pipefail
umask 022
zip="${1:?Give the zip with the 340 PDFs}"
base="${LIBRARY_DIR:-/var/lib/game-library}"
live="$base/published/books"
readers="${BOOKS_DIR:-/var/lib/game/books}"
# The game's name for a book (its key in public/config.js) and the approved file it is.
copies=(
  pip-christmas:Pip-and-the-Not-So-Scary-AI-EN.pdf
  pip-pets:Pip-for-Cats-and-Dogs-EN.pdf
)
[ -f tools/library/published.json ] && [ -f server/adult-books.json ] || { echo "Run this from the release's checkout." >&2; exit 1; }
[ -d "$readers" ] || { echo "Stopped: $readers is not there yet. Run deploy/vps-setup.sh first." >&2; exit 1; }
install -d -m 0755 "$base" "$base/published"
new="$(mktemp -d "$base/books-new.XXXXXX")"
staged=""
trap 'rm -rf -- "$new" ${staged:+"$staged"}' EXIT
install -d -m 0700 "$new/open" "$new/adult"
python3 -I - "$zip" tools/library/published.json server/adult-books.json "$new" <<'PY'
import hashlib, json, sys
from pathlib import Path
from zipfile import ZipFile
source, open_list, adult_list, target = sys.argv[1:]
lists = {"open": json.loads(Path(open_list).read_text()), "adult": json.loads(Path(adult_list).read_text())}
both = sorted(set(lists["open"]) & set(lists["adult"]))
if both:
    sys.exit(f"Stopped: a book for 18 and over is also on the open list. Look at: {both[:5]}")
folder = {name: where for where, books in lists.items() for name in books}
expected = {**lists["open"], **lists["adult"]}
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
        (Path(target) / folder[entry.filename] / entry.filename).write_bytes(data)
print(f"Checked {len(expected)} approved files, {len(lists['adult'])} of them for 18 and over.")
PY
chmod 0755 "$new/open"
chmod 0644 "$new"/open/*.pdf
# The game's copies wait inside its own folder, so that putting them in place is one rename each.
staged="$(mktemp -d "$readers/.new.XXXXXX")"
for copy in "${copies[@]}"; do
  cp -- "$new/open/${copy#*:}" "$staged/${copy%%:*}.pdf"
done
install -d -m 0750 "$staged/adult"
find "$new/adult" -name '*.pdf' -exec cp -t "$staged/adult" -- {} +
chown -R --reference="$readers" "$staged"/*.pdf "$staged/adult"
find "$staged" -name '*.pdf' -exec chmod 0640 {} +
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
old=""
if [ -e "$live" ]; then
  old="$base/books-before-$stamp"
  mv -- "$live" "$old"
fi
if ! mv -- "$new/open" "$live"; then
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
# The Little Book of Pip is for readers of 18 and over now. Copies that the riddle opened before go out of its reach.
for file in "$readers"/pip-little.pdf "$readers"/pip-little.??.pdf; do
  [ -e "$file" ] || continue
  install -d -m 0700 "$kept"
  mv -- "$file" "$kept/"
done
echo "Copies for the riddle and the codes: ${#copies[@]}"
if [ -e "$readers/adult" ]; then
  install -d -m 0700 "$kept"
  mv -- "$readers/adult" "$kept/adult"
fi
mv -- "$staged/adult" "$readers/adult"
echo "Books for 18 and over, for signed-in adults only: $(find "$readers/adult" -name '*.pdf' | wc -l)"
[ ! -d "$kept" ] || echo "The game's copies from before are in $kept"
