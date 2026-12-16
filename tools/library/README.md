# Pip’s library

Keep originals, drafts and the inventory private. The game database and the Android app do not change.
The site requests only its existing same-origin URLs. No Firebase client, download token, public bucket,
redirect or visitor request to Google is involved. Only the exact bytes in [published.json](published.json)
may reach the kids' site. The list pins the 33 previously published downloads at bdc1186. Other books,
including sketches and translations awaiting review, stay private even if their directory says Pip.

## Prepare offline

Use Python 3.9 or later on a trusted workstation. Use a fresh private destination outside all checkouts.
Keep the originals and a secure backup of the inventory. It maps private filenames to object fingerprints.
The importer checks ZIP entries, reads PDFs without executing them, and merges byte-identical copies.
It does not certify content safety. Review translations, contact details, embedded data and rights before
adding any edition to the public list.

```sh
umask 077
python3 -I tools/library/library.py prepare "$STAGE" "$SOURCE"/books-*.zip --existing "$OLD_BOOKS"
python3 -I tools/library/library.py cache "$STAGE" "$FRESH_BOOKS"
python3 -I tools/library/test_library.py
PIP_DOWNLOADS="$FRESH_BOOKS" node --test test/library.test.js
```

`OLD_BOOKS` is the published books directory from the prior release. To recover it during the transition,
use a new empty directory outside Git and run the following command at the repository root.

```sh
git archive bdc11868b7b8a0e8cdd6e933d720b646515c83ca playground/books | tar -x --strip-components=2 -C "$OLD_BOOKS"
```

Omit `--existing` for incremental private imports. The archive notes and non-PDF folders are excluded.
The private inventory preserves names for retrieval. Never copy the staging directory to a web root.

## Configure a dedicated Cloud Storage for Firebase bucket

This needs an authorized Firebase project with billing for Storage. Obtain approval for charges, region,
IAM and rules before provisioning. In the Firebase console create a **dedicated** bucket in an approved EU
location such as europe-west1. Use production mode. Enforce public access prevention and uniform bucket-level
access in Cloud Storage. Check project and inherited IAM, restrict readers to the owner and approved importers,
and disable any extensions, sharing links or triggers that would distribute files. Keep the bucket separate
from user uploads. Review retention, soft deletion, recovery and budget alerts.

Use interactive Firebase CLI and Google Cloud CLI sessions on the workstation. Do not copy a key to the game
server. Use a project with an existing Storage setup and target exactly one new bucket. Inspect the local
target mapping before deploying. Only a release authorized under [changes by vote](../../docs/CHANGES-BY-VOTE.md)
may change live rules. These commands do not update Firestore or Hosting.

```sh
cd firebase
firebase target:apply storage library "$BUCKET" --project "$PROJECT"
firebase target --project "$PROJECT"
firebase deploy --only storage:library --project "$PROJECT"
cd ..
python3 -I tools/library/library.py check --project "$PROJECT" --bucket "$BUCKET"
python3 -I tools/library/library.py upload "$STAGE" --project "$PROJECT" --bucket "$BUCKET"
python3 -I tools/library/library.py restore "$RESTORED_BOOKS" --project "$PROJECT" --bucket "$BUCKET"
PIP_DOWNLOADS="$RESTORED_BOOKS" node --test test/library.test.js
```

Use the plain bucket name without a URL. The importer needs read access to Firebase project details,
Storage rules and bucket settings, and permission to create and read objects. It refuses to overwrite objects.
Every object is read back by generation and checked against its SHA-256, including on retries. The inventory
is written last. Stop on any failure. A retry can reuse unchanged objects. A digest is not a password.

## Cutover and rollback

Keep the previous site available until upload, restore and local verification pass. After approval, install
only the restored directory as `/var/lib/game-library/published/books` on Hostinger. Use root-owned directories
with mode 0755, regular files with mode 0644 and no other entries. Never give the game or Caddy write access.
Check the directory again with `PIP_DOWNLOADS` on the VPS. Coordinate the reviewed Caddy configuration and
release. Check all 33 downloads and verify the other hosts refuse the files. Preserve the previous public
cache and site configuration together for rollback. Removing an asset from the current Git tree does not
remove historical copies. Do not force-push or rewrite public history.
