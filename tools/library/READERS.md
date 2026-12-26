# Numbered readers for adults

Keep the original books, the final reader copies, the inventory and the invitations outside Git.
Use an offline workstation. The [public cache](README.md) for the children’s site is independent.
Never point a static file server at this directory.

| Title | Key | Download | Public clue |
| --- | --- | --- | --- |
| Maya - Crypto and Covenant | `maya` | 259 pages | Multiply the three digits of the page count. |
| Maya - Technical Companion | `maya-2` | 252 pages | Count the pages in one of nine equal parts. |
| Tayo - Book III Handbook | `tayo` | 259 pages | Read the size of an Ed25519 signature on page 27. |
| Pip and the Not-So-Scary AI | `pip-christmas` | 19 pages, English | Which sign belongs between six and seven? |

**A quiz is public access.** Anyone can share a number. The protected mode needs a strong invitation.
Start with that mode. Switch on a numbered quiz only for a separately cleared edition that may be
redistributed by anyone. Never put a draft on the VPS. A quiz and a private invitation for the same
title both open the same approved English copy. Only a title-specific private invitation can also
open a separately approved translation of a numbered book.

## Review and prepare

1. Follow [the offline review](../../contracts/book-nft/README.md) for each final export. Inspect the
   actual text and rights, visible privacy notices, attachments, links, fonts and document properties.
   Keep the signed approval and independent verification of each final fingerprint offline. An inventory
   match proves consistency only. Keep the two Maya keys separate and preserve all previous Gaia records.
2. Place only approved reader PDFs at `1-EN/PRIVATE-READERS/<key>.pdf` inside a private source ZIP called `books-1-EN.zip`.
   Include the unchanged English `1-EN/Pip/Pip-and-the-Not-So-Scary-AI-EN.pdf`. Use the
   [existing importer](README.md) in a fresh directory. If you already have this exact staged inventory,
   skip preparation. Reuse an existing verified public cache only under the documented import rules.
3. Keep a separate owner file with mode 0600. It names only the selected keys. Each record contains
   the exact source path and the independently approved lowercase SHA-256. An example of the shape for
   invitation-only access follows. The placeholders do not work as approvals.

```json
{"version":1,"approved":{"maya":{"source":"1-EN/PRIVATE-READERS/maya.pdf","sha256":"<verified offline>"}}}
```

4. Use new destinations in a private directory. The first example stages only the public English book.
   The second also prepares one approved, invitation-only reader. Repeat `--include` for more titles.
   Create only the invitations you intend to use. The operator sets no live quota by running this example.

```sh
umask 077
python3 -I tools/library/editions.py "$STAGE" "$NEW_PIP"
python3 -I tools/library/editions.py "$STAGE" "$NEW_SHELF" --include maya --approvals "$OWNER_FILE"
node scripts/book-invites.mjs --books maya,pip-christmas --out "$NEW_BATCH"
```

For a cleared public quiz add `"quizRelease":true` to **each approved owner record** and pass the
matching `--quiz maya`, `--quiz maya-2` or `--quiz tayo` alongside each `--include`. The loader checks
the label, source and digest, rejects reused content and stages the quiz list alongside private pins.
Review the exact operator list before allowing the quiz. A new `--reader-quiz N` batch adds a limited
public line for every **selected numbered title**. Use a separate batch for titles that remain private.
`--pip-puzzle N` separately enables a limited adult mint request for the public Pip comparison.
Each limit is an integer from 1 to 1000. Reading never spends a use, including after the last mint request.
Pip’s comparison alone may download the verified English PDF without a pass file.

## Optional translations for invitation holders

`editions.py` stages the English shelf. Leave it unchanged for English-only delivery.
To add translations, work offline in a fresh private copy of that candidate.

1. Review the final reader export for each title and language independently. Record the owner's
   approval of that exact title, language, English edition and translated PDF fingerprint offline.
   Verify each file against the approval independently. Keep the two Maya books distinct.
   An English quiz release grants no permission to publish another file.
2. Keep the approved `<key>.pdf` and its English pin. Copy each approved translation beside it
   as `<key>.<language>.pdf`, for example `maya.sk.pdf`. Use a regular file with one link, mode
   0600 offline. Use only lowercase two-letter codes from `LANGUAGES` in
   [the configuration](../../public/config.js), excluding `en`. The limit is 32 MiB for each file.
3. Add a `translations` field to the candidate's private `book-editions.json`. Preserve the existing
   version, approved entries and any English quiz list. The example uses unusable placeholders.

```json
{
  "version": 1,
  "approved": { "maya": "<approved English digest>" },
  "translations": { "maya": { "sk": "<separately approved Slovak digest>" } }
}
```

Use distinct lowercase SHA-256 values, one per file, with no public or historical catalogue copies.
The manifest with translations may be at most 16 KiB. Invalid entries close the private shelf.
Keep translations within 128 MiB combined **per title**. Unlock checks translated files one at a
time in manifest order and lists only verified languages up to that limit. The English file has its
own 32 MiB allowance. No step translates, publishes or uploads a file automatically.

## Stage on the VPS

Use an authenticated transfer and check the server identity. Keep `invitations.tsv` on the owner’s
workstation. Transfer only the chosen shelf and `book_passes.append` to a new private staging directory.
Never transfer the source ZIP, original PDFs, owner approval file, private signing material or inventory.

- Preserve the existing active folder and pass list. Prepare a new version outside the release, Caddy
  roots and public cache. Include existing approved files needed by other titles. Install a real directory
  owned by root and the game service group with mode 0750, single-link PDFs and `book-editions.json`
  with mode 0640. Allow only the service group to traverse the parent directories. Verify as the service user.
- Copy the previous list to a **new** candidate, append only the hash lines once and validate it with
  `loadBookPasses` from `server/book-nfts.js` before activation. A repeated hash stops validation.
  Rotate retired short or broad Tayo access through the owner. Scoped generated invitations use twenty
  signs. Legacy wildcard codes have no access to the four titles above. Unpinned legacy PDFs remain
  unavailable. The in-game manual and the separate public DAO PDFs keep their own links.
- Point `BOOKS_DIR` and `BOOK_PASSES_FILE` only at the two reviewed candidates during
  [the approved release](../../deploy/HOSTINGER.md). Maintain environment and database backups.
  Wait for the verified private restore, Caddy validation and signed approval of the exact release.
  The server reads pins at startup and checks for withdrawal on each access. Restart through the
  approved release process to introduce new pins. Restore both previous paths together to roll back.
- On the adult site send the quiz or invitation only in a same-origin POST body. `/api/books/unlock`
  returns a title key and two availability flags. An invitation with verified translations also returns
  `languages`, for example `["en","sk"]`. The public catalogue and quiz responses omit this list.
  `/api/books/read` accepts the same invitation and an optional `language`. Omit it or use `en` for
  the original download. A request for `sk` must return the approved Slovak PDF with
  `Content-Language: sk` and a filename ending in `-sk.pdf`, or fail without substituting English.
  The original and the selected translation must both remain approved and readable. The server
  checks the downloaded bytes again and disables caching. Check all filenames and digests locally.
  Keep the code, wallet and identity out of URLs and logs. Verify a wrong answer and withdrawn approval.
  Recheck every public download on both children’s hosts. No numbered file belongs at a static URL.

## The owner's own code for a book

The owner may choose one code for each of the three protected books. On his own computer he runs
`node scripts/book-pass.mjs --book maya --own` (then `maya-2` and `tayo`), types the code, and adds the
printed line to the list on the server. The line ends in `own` and holds only a hash. A short code's hash
can be guessed by whoever reads the list, so neither goes into the repository, a log or a chat.

- The code opens its own book for reading, after the reader says to be 18 or older. It never asks an NFT.
- Each book needs another code, and the answer to a public quiz is refused.
- After 100 wrong codes in an hour, own codes are refused until the next hour. Invitations still work.
  Two digits have only a hundred combinations: use longer codes for books that matter.
- It opens nothing until the approved PDF and `book-editions.json` are on the server.

## Wallet requests

Only an adult can sign. Signing makes a public book record and saves the address in the back office.
The owner checks the request separately before minting. Minting permanently publishes the wallet
address and book choice. An NFT grants no private download access. Use [the existing mint
procedure](../../docs/MANUAL.md) and review the current rights and release approval again before
signing any transaction. One book NFT per wallet across all titles, including branches.
Historic Tayo records keep their first-edition title. No private digest goes into a bookplate,
public JSON, metadata, unsigned mint batch or QR code.
