# Pip’s library

For the three numbered books and the adult English Pip copy, use the separate
[reader and invitation guide](READERS.md). No private reader belongs in this public cache.

Keep originals, drafts and the inventory private. The game database and the Android app do not change.
The site requests only its existing same-origin URLs. No Firebase client, download token, public bucket,
redirect or visitor request to Google is involved. Only the exact bytes in [published.json](published.json)
may reach the kids' site. The list pins 204 open downloads: *Pip and the Not-So-Scary AI* and *Pip for Cats and
Dogs*, each in 32 languages, in cat and in dog, and the four age books for readers under 18, also in 32 languages, in cat and in dog. They replace the 33 downloads before them, 33 of the names unchanged.

Pip’s books for readers of 18 and over are on a second list, [server/adult-books.json](../../server/adult-books.json) (136 files). They never
reach the kids' site: the game hands them to a signed-in adult only (`server/adult-books.js`). Other books,
including sketches and translations awaiting review, stay private even if their directory says Pip.

## Prepare offline

Use Python 3.9 or later on a trusted workstation. Use a fresh private destination outside all checkouts.
Keep the originals and a secure backup of the inventory. It maps private filenames to object fingerprints.
The importer checks ZIP entries, reads PDFs without executing them, and merges byte-identical copies.
It does not certify content safety. Review translations, contact details, embedded data and rights before
adding any edition to the public list.

The first 102 PDFs come as 34 archives, `books-<number>-<CODE>.zip`, each with one folder `<number>-<CODE>/Pip/`. `CODE` is the language in
capitals, or `CAT` or `DOG`.

```sh
umask 077
python3 -I tools/library/library.py prepare "$STAGE" "$SOURCE"/books-*.zip
python3 -I tools/library/library.py cache "$STAGE" "$FRESH_BOOKS"
python3 -I tools/library/test_library.py
PIP_DOWNLOADS="$FRESH_BOOKS" node --test test/library.test.js
```

`--existing <directory>` adds the published books directory to an import when its files still match the list.
The 33 files of the release before this list do not match it. Keep them for a rollback together with the
release that lists them. To recover them, use a new empty directory outside Git, a fresh full clone, and check
them with that release's own test. The private upload, restore and cache checks below are still required for release.

```sh
git archive 14a3b36dd2f768b2ae795b19138f90071f159a80 playground/books | tar -x --strip-components=2 -C "${OLD_BOOKS:?Use a fresh private destination}"
```

The archive notes and non-PDF folders are excluded.
The private inventory preserves names for retrieval. Never copy the staging directory to a web root.

## Pip's age books

*Pip Dreams* (3 to 5), *Pip and the Weather Inside* (6 to 8), *Pip's Map of Brave* (9 to 12), *Still Dreaming* (13 to 17),
*Pip on the Rooftop* (18 to 24), *Pip for Grown-ups* and *Pip for Kids at Heart* (seniors, in large print) have 50 pages each and take one road: dreams, emotions, feelings, brave. On it they tell who Pip is: home on Mars,
the star from the family, the bumpy landing and Bonnie the poodle. Pip is
black and white for the reader to colour, and the older the reader, the more Greek myths there are. The books for ages 3 to 8 have nothing about death, and the
goodbye pages are in the grown-ups' book. Each of the four stages starts with a page
that explains it, and every book keeps emotions (the body's quick answer) apart from feelings (what we notice and name afterwards). The words of the four open books
are in [age-books/books.mjs](age-books/books.mjs), the drawings in `art.mjs`.

**The words of the books for readers of 18 and over are not in this repository**, because anyone can read it without signing in. The owner decided this on
24 December 2026. They are in a private folder of the owner: `adult-books.mjs` (the English books) and `words/<code>.json` (the sentences that only
those books say). `ADULT_BOOKS_SOURCE` names that folder, for the build and for `npm test`. Without it the build makes the open books only, and the tests check
those. Never commit that folder, and never put a sentence from it into an issue, a pull request or a log. Older versions of this repository still hold the words of
*Pip for Grown-ups* and *Pip for Kids at Heart*.

Make the PDFs on a workstation with Playwright. The build stops when something does not fit on its page:

```sh
ADULT_BOOKS_SOURCE="$PRIVATE_WORDS" node tools/library/age-books/build.mjs "$FRESH_BOOKS"
```

The other languages are in `age-books/words/<code>.json`: each English sentence with its translation, one number for children and one for
danger. The helpline numbers were looked up on 23 December 2026, the British and Irish ones again on 24 December; check them again before each new edition. Where no free line for children
could be confirmed (Turkish and Indonesian), the book names findahelpline.com. Their fonts come from npm, in a folder outside the repository:

```sh
npm install --prefix "$FONTS" --no-save --ignore-scripts $(node -e "import('./tools/library/age-books/fonts.mjs').then((m) => console.log(m.FONTS.join(' ')))")
ADULT_BOOKS_SOURCE="$PRIVATE_WORDS" node tools/library/age-books/build.mjs "$FRESH_BOOKS" --lang all --fonts "$FONTS/node_modules"
```

A page with too many words gets smaller letters, and the build stops when even those do not fit. No native speaker has read the translations yet.
A sentence that changes in `books.mjs` or in the private folder needs its translation in every file there, or the build of that language stops.
The cat and dog editions need no file: every word becomes a meow or a woof. The first page and every page with an emergency number stay
in English there, so that people can still read them.

With the same Chromium the files come out the same, byte for byte. After any change the owner reads the book again, and the
new fingerprint goes into `published.json`, or into `server/adult-books.json` for a book for readers of 18 and over. Put the approved files into the zip for `install-books.sh`: a zip with only the
first 102 files is refused.

## The bucket

The books go into the project's own Firebase bucket, `<project-id>.firebasestorage.app`, which the owner made in the
Firebase console. Nothing here creates a bucket. The project ID and bucket name will be public identifiers.
This prints the settings the bucket must have, with a demonstration name and without any network request:

```sh
python3 -I tools/library/library.py plan
```

It must be **in the EU** (a bucket cannot move later), with Standard storage, uniform bucket-level access, enforced
public access prevention and seven days of soft deletion. The recovery period can incur storage charges and
deleted objects remain recoverable during that time. Deny every Firebase client read and write, including
signed-in clients. Do not issue signed URLs or download tokens. Never use this bucket for visitor data.

## Make the bucket private

Do this before the first upload. The project needs billing for Storage, enabled Cloud Storage, Firebase Storage and
Rules APIs, and an authorized operator. Approve location, costs, budget alerts, recovery, IAM and the release under
[changes by vote](../../docs/CHANGES-BY-VOTE.md) first. Review project and inherited IAM,
Firebase service agents, extensions and triggers. Restrict access to approved operators. Uniform access
and Firebase rules cannot restrict privileged IAM users. Use interactive Google Cloud and Firebase CLI sessions
on a trusted workstation. Never copy a key to the game server or put credentials in this directory.

Run from the checkout root. Set `PROJECT` to the Firebase project ID. These commands change only the settings of this
bucket, not Firestore, Hosting or the application.

```sh
set -eu
: "${PROJECT:?Select an approved Firebase project}"
BUCKET="${PROJECT}.firebasestorage.app"
gcloud storage buckets describe "gs://$BUCKET" --format="value(location,default_storage_class)"
gcloud storage buckets update "gs://$BUCKET" --public-access-prevention --uniform-bucket-level-access --soft-delete-duration=7d
```

Stop if the first line does not name a place in the EU.

Inspect the effective bucket IAM, including inherited grants, before continuing. Use a fresh checkout with
no saved Firebase targets. Target mappings can accumulate multiple buckets. The guard checks the local
mapping, project, location, privacy settings, Firebase link and that the bucket is empty. Stop on any error.
Run the guard and deployment together. This initial setup requires permission to list objects.

```sh
set -eu
(cd firebase && firebase target:apply storage library "$BUCKET" --project "$PROJECT")
python3 -I tools/library/library.py verify-target --project "$PROJECT" --bucket "$BUCKET" &&
  (cd firebase && firebase deploy --only storage:library --project "$PROJECT")
python3 -I tools/library/library.py check --project "$PROJECT" --bucket "$BUCKET"
```

## Import and verify

For imports, use a session limited to reading the Firebase project, bucket metadata, Storage link and
rules, plus creating and reading objects in this bucket. No delete permission is needed.
Each upload uses a create-only precondition. Every object is read back by generation and checked against
its SHA-256, including on retries. The inventory is written last. Stop on any failure. A retry can reuse
unchanged objects. A digest is not a password.

```sh
set -eu
python3 -I tools/library/library.py upload "$STAGE" --project "$PROJECT" --bucket "$BUCKET"
python3 -I tools/library/library.py restore "$RESTORED_BOOKS" --project "$PROJECT" --bucket "$BUCKET"
PIP_DOWNLOADS="$RESTORED_BOOKS" node --test test/library.test.js
```

## Test the book routes locally

Use a development checkout with Node, Caddy, Python and Bash. Set the directory to a
verified copy of the 204 open PDFs. The check copies only the verified books into
a temporary site, renders the project Caddy configuration (with the Raven editions and
the DAO shortcut switched on, so every planned host answers) and uses loopback HTTP.

```sh
PIP_DOWNLOADS="$RESTORED_BOOKS" node --test scripts/check-library-routes.mjs
```

Expect 408 matching downloads across the two garden hosts. Every other planned host must
return a missing page or a redirect, and so must the garden for each of the 136 books for 18 and over. The check does not follow redirects or cover
separate forum and wiki installations. Verify public TLS, the private restore and
the real site configuration separately before switching production.

## Cutover and rollback

On the server, `deploy/install-books.sh` does the copying. Give it one zip with exactly the PDFs of both lists (340) and no folders. It checks
every fingerprint first, changes nothing if one file is wrong, missing or extra, and keeps the books from before. Run it as root
from the verified checkout of the release that lists the books, right after that release's setup:

```sh
cd /root/game-setup && bash deploy/install-books.sh /root/pip-books.zip
```

It also puts Pip's three English books where the game reads them for the riddle and the codes: `BOOKS_DIR`
(`/var/lib/game/books`), as `pip-little.pdf`, `pip-christmas.pdf` and `pip-pets.pdf`. The game holds back a copy that
is not its release's edition, so until the script has run these three don't open. No restart is needed. The books for
readers of 18 and over go to `BOOKS_DIR/adult`, which only the game reads, and never to the public folder. The earlier
public books are kept in `/var/lib/game-library/books-before-<time>` and the game's earlier copies in
`readers-before-<time>` beside it. To go back, put both back together with the earlier release. *Pip Omega* is not in
the zip: copy its file by hand.

The game can also hand over these three books in the 31 other published languages, to someone who answered the riddle or has
a code (`server/pip-editions.js` lists each file and its fingerprint). It looks in `BOOKS_DIR` for `<key>.<language>.pdf`,
for example `pip-little.de.pdf`, and offers a language only when that copy and the English one are both the approved files.
The script does not copy these yet. Until it does, the game offers English alone.

Keep the previous site available until upload, restore and local verification pass. After approval, install
only the restored directory as `/var/lib/game-library/published/books` on Hostinger. Use root-owned directories
with mode 0755, regular files with mode 0644 and no other entries. Never give the game or Caddy write access.
Check the directory again with `PIP_DOWNLOADS` on the VPS. Coordinate the reviewed Caddy configuration and
release. Check all 204 open downloads and verify the other hosts refuse the files. Preserve the previous public
cache and site configuration together for rollback. Removing an asset from the current Git tree does not
remove historical copies. Do not force-push or rewrite public history.
