# Backend, database and Firebase review (Claude, 16 Dec 2026)

Asked by the owner (R.P.T.P): review the security and database setups, and check that the backend is fully implemented,
for the crypto side and for Firebase. This is a report only: nothing is fixed until the owner approves a finding.
Baseline on `main` (a5d7a1d): `node --test` 418 tests, 414 pass, 4 skipped, 0 failed.

**Status.** The owner approved B1-B8, then "push commit all". Fixed on branch `claude/project-thread-e82141`, one
commit each: B1-B8 and B10 (423 tests, 419 pass, 4 skipped; type check 0 errors; 0 sentences waiting for
translation). B4: a forgotten wallet's tag-log lines carry `forgotten:<sha256 of the address>`. B9 is information only.

Earlier reviews this builds on: [claude-review.md](claude-review.md) (C1-C11, P1-P5, all fixed but C11) and
[claude-dao-audit.md](claude-dao-audit.md) (D1-D10 fixed, D11-D13 open).

## Short answer

- **Firebase is in the repository, but it is not in use.** It is an optional second storage engine for the server
  (`STORAGE=firestore`, `server/storage/firestore.js`, `server/firestore-rest.js`, `firebase/`). The live server runs
  SQLite (`deploy/vps-setup.sh:526` writes `STORAGE=sqlite`). Firestore has never been run against a real Firebase
  project (`ai/SECURITY.md:31`). The Android app (`src-tauri/`) has no Firebase at all: no `google-services.json`, no
  Firebase SDK, no push messages. It is the same web game in a Tauri shell, calling the same API.
- **The Firestore engine is complete and safe by design**: every method the SQLite store has, the same answers
  (`test/storage.test.js` checks both), security rules that refuse every browser and app (`firebase/firestore.rules`),
  the indexes the queries need, a service-account key kept outside the repository, and a start-up check that refuses
  a database outside the EU (`server/storage/index.js:33`).
- **The crypto side is implemented as far as the rules allow, and no further on purpose.** See the table at the end:
  the dukát is a model only (no chain with value before legal advice on MiCA), the DAO's members live in the database
  and reach a chain only when `CHAIN_ENABLED=1`, book NFTs are recorded and minted by the owner offline.
- **The database code is careful**: every SQL statement takes its values as parameters (the only names put into SQL
  are fixed in the code), every ID is checked by a pattern before it reaches a Firestore path, sessions and passwords
  are kept only as hashes (SHA-256, scrypt), secrets are compared in constant time, and the API is rate limited.
- **Ten findings**, none critical. The most important: the back office's database (`office.db`), which holds the
  name-and-password sign-ins, is never backed up (B1).

## Findings

| # | Severity | Finding | Where |
| --- | --- | --- | --- |
| B1 | High | `office.db` is never backed up | `deploy/game-backup.sh:68-90`, `deploy/game-deploy.sh:247-270` |
| B2 | Medium | Expired sign-in sessions are never deleted | `server/auth.js:126-131`, `server/storage/sqlite.js`, `server/storage/firestore.js` |
| B3 | Medium | Erasing an account leaves its DAO profile public | `server/server.js` (`DELETE /api/account`) |
| B4 | Low | The tag log keeps wallet addresses for ever | `server/office.js:134`, `:300-320` |
| B5 | Low | `life.db` has no busy timeout, so a backup can make a save fail | `server/storage/sqlite.js:60` |
| B6 | Low | Firestore: account erasure stops at 500 sessions | `server/storage/firestore.js` (`deleteAccount`) |
| B7 | Low | Firestore has no backups and no session clean-up of its own | `docs/MANUAL.md` section 7, Storage |
| B8 | Low | A new name-and-password can leave an orphan credential | `server/sign-in.js` (`body.create`) |
| B9 | Info | OpenAI usage rows are kept without a time limit | `server/office.js` (`ai_calls`) |
| B10 | Info | Erasing an account and signing out are not rate limited | `server/server.js` (`/api/account`, `/api/session`) |

### B1 (High). `office.db` is never backed up

`game-backup` copies only `life.db` (`SQLITE_PATH`, default `/var/lib/game/life.db`), and so does the copy
`game-deploy` makes before each deploy. The back office's database, `/var/lib/game/office.db`
(`OFFICE_DB_PATH`), is not copied anywhere. It holds:

- `credentials`: the scrypt hashes of every name-and-password player's password and recovery code. The accounts
  themselves are in `life.db`, so if `office.db` is lost these players can never sign in again, and the recovery code
  cannot help: it is checked against the lost table.
- `book_mints`: which wallet generated which book NFT and its token, waiting for the owner to mint.
- `forum_erasures`: forum accounts still to be made anonymous after an erasure (a legal duty).
- the month's OpenAI spending (`purse_months`): lost, the money caps start from zero again.
- wallet tags and their log, back-office sessions, postcards waiting for the owner.

**Fix:** `game-backup` copies `office.db` the same way (`sqlite3 .backup`, gzip, root only, the same 14 days), and
`game-deploy` copies it before a deploy. The privacy notice already says "nightly copies of the database: 14 days";
it would say "databases". Kids' postcard files stay out of every backup on purpose.

### B2 (Medium). Expired sign-in sessions are never deleted

A game session (`sessions` table, or `sessions/{hash}` in Firestore) is deleted only when someone presents its token
after it ran out (`server/auth.js:130`). A device that never comes back leaves its row for ever: account ID and expiry,
linked to the account. The privacy notice (MANUAL section 5, "How long") promises "Sign-in sessions: 30 days". The back
office's own sessions are pruned (`server/office.js:371`); the players' are not.

**Fix:** a `pruneSessions(before)` method in both stores, called once a day from the server's minute sweep (next to
`pruneReports`), with a test for each store.

### B3 (Medium). Erasing an account leaves its DAO profile public

`DELETE /api/account` erases the games, the player number, the sessions, the password, the back office's "last
game" for the wallet and the forum account. It does not touch the wallet's DAO profile (`dao_profiles`): the address,
its public key, the made-up name or the public nickname, and the date stay listed on `/api/dao/export` and, with a
chain, on the chain's member list. The player is told nothing about it. Because the back office forgets the wallet's
last game at the same moment, the DAO then counts a member that nobody can find again.

**Fix (recommended):** when the account proved a wallet (`account.wallet`) and that wallet has a DAO profile, erasure
removes the profile too (`deleteProfile` with `remember` when a chain keeps members, then `forgetWallet`), and the
erase screen says so in one line. The account proved the wallet with a signature when it joined, so this needs no new
signature. Alternative: keep the profile and tell the player plainly, before erasing, to leave the DAO first.

### B4 (Low). The tag log keeps wallet addresses for ever

`tag_log` writes the wallet address with every tag given or taken. When a wallet is forgotten
(`wallets.forget`), its row goes but its log lines stay. The notice says tags and their log are "kept while the wallet
has a place in the back office".

**Fix:** either the notice gives the log its own time (for example, two years, so decisions stay checkable) and the
minute sweep deletes older lines, or a forgotten wallet's lines keep only a hash of the address. Owner's choice.

### B5 (Low). `life.db` has no busy timeout

`office.db` runs in WAL mode; `life.db` runs in SQLite's default mode with no busy timeout. While the nightly backup or
the pre-deploy copy reads the file, a game that is being saved gets "database is locked" at once, and the player sees
"The game could not be saved right now". With a small database this lasts milliseconds, but it grows with the data.

**Fix:** `PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;` when `life.db` opens (not for `:memory:`).

### B6 (Low). Firestore: account erasure stops at 500 sessions

`deleteAccount` in the Firestore store deletes the first 500 sessions it finds and no more; `deleteSessionsOf` already
loops. `erasePlayer` and `deleteProfile` are several commits, not one transaction, so a crash half way leaves part of
the data (running the erasure again finishes it).

**Fix:** loop in `deleteAccount` the way `deleteSessionsOf` does.

### B7 (Low). Firestore has no backups and no clean-up of its own

If the server is ever switched to Firestore, `game-backup` has nothing to copy, and nothing else makes copies. The
MANUAL's set-up steps do not mention backups.

**Fix (docs only, if Firestore is ever used):** a scheduled daily Firestore backup with 14 days' retention
(`gcloud firestore backups schedules create --database='(default)' --recurrence=daily --retention=14d`), so the
notice's 14 days still hold. B2's code then cleans sessions in Firestore too.

### B8 (Low). A new name-and-password can leave an orphan credential

On "create", the password hash is written to `office.db` first and the account to `life.db` second. If the second step
fails, the name is taken but has no account behind it; the next sign-in with that name and password makes the account,
so nothing is lost, but a different person can no longer pick the name. Separately, anyone can lock a name for a
quarter of an hour with ten wrong passwords: the accepted price of slowing down guessing.

**Fix:** remove the credential when making the account fails.

### B9 (Info). OpenAI usage rows are kept without a time limit

`ai_calls` keeps when, which purse, which model and the cost of every call, never what was said and nothing about who.
It is not personal data, so the notice needs nothing; a line such as "usage records: kept for the accounts" would make
it complete.

### B10 (Info). Erasing an account and signing out are not rate limited

Both need a valid session, so only a signed-in player can call them, and the general limit of 300 calls a minute
applies. Adding the write limit (30 a minute) costs nothing.

## Firebase: what exists, and should there be more?

**What exists.** `firebase/firebase.json`, `firestore.rules` (deny everything to every browser and app) and
`firestore.indexes.json` (the five composite indexes the queries need, and no indexes on drawings, wallets or delete
hashes). The server talks to Firestore over its REST API with a service-account token it signs itself
(`server/firestore-rest.js`): no Google code reaches a browser, and the key file is outside the repository
(`.gitignore` covers `*service-account*.json`). Counters change in the same commit as the game. Data checked on the
way in: game IDs (`L-XXXXXX`), player tags (16 hex characters), wallet addresses (bech32), session hashes and report
numbers all have fixed shapes, so no request can make a Firestore path point somewhere else.

**What is not done.** It has never run against a real Firebase project (only the emulator and an in-memory fake).
`office.db` always stays a local SQLite file, so switching to Firestore would split the data between Google and the
VPS rather than move it (and B1 matters even more then).

**Should the app get a Firebase backend?** Not recommended. The Android app needs nothing from Firebase: it already
signs in through the game (`server/app-link.js`) and stores nothing on the server that the web game does not. The usual
reasons to add Firebase to an app each break a rule in `ai/RULES.md`:

- Firebase Authentication keeps e-mail addresses and phone numbers: "never an e-mail, a real name".
- Firebase Cloud Messaging (push) gives Google a device token per phone and is a way to call players back: "no rewards
  for coming back, no nagging".
- Google Analytics for Firebase and Crashlytics collect device identifiers: "no fingerprinting, analytics".

Each would also add Google as a processor of the app's users, which must go into the privacy notice before it goes
live. If the owner wants one of them anyway, the least costly is Firestore as the main store (already built), with the
backups of B7.

## The crypto side: what is built, what is off, what is the owner's

| Part | State | Where |
| --- | --- | --- |
| DAO membership (join, leave, export, cw4 list) | Built and live: wallet signatures checked, one wallet per account, challenge tied to the account | `server/server.js` `/api/dao`, `server/dao.js` |
| Chain (anchoring each day's ledger, syncing members) | Built, off until `CHAIN_ENABLED=1` with an operator key file; never run against a real chain | `server/chain.js`, `server/cosmos/` |
| cw4 member contract | Does not exist yet: `syncsMembers` is false until one is named | `server/chain.js:170` |
| The dukát | A model only (BigInt micro-dukáty, inflation cap, vesting); nothing on a chain, by rule, until legal advice on MiCA | `public/economy.js` |
| DAO timelock and Charter | Models with tests; no smart contract | `public/timelock.js`, `public/governance.js` |
| Book NFTs | Pass codes (SHA-256 only), one per wallet, records and QR built; minting is the owner's, offline; no contract yet (`BOOK_NFT_CONTRACT`) | `server/book-nfts.js` |
| MetaMask sign-in | Built: EIP-4361 message, nonce used once, address kept only as a keyed hash; Keccak-256 and secp256k1 recovery written in plain Node and checked against published test values | `server/sign-in.js`, `server/eth.js` |
| Back office | Built: wallet sign-in, roles worked out again on every request, 8-hour sessions kept as hashes | `server/office-api.js` |
| DAO wallets file | Built: refuses a file with anything secret in it; pinned by `WALLETS_SHA256` once the owner sets it | `server/wallets.js`, `public/config.js:96` |

Still on the owner, from the earlier reviews: set `WALLETS_SHA256` (now `null`), create `/etc/game/allowed_signers`
and `/etc/game/dao_approvers` and run `vps-setup.sh` again (until then any push to `main` goes live). D11-D13 and C11
are open by his choice.

## What was checked

Schemas and migrations (`server/storage/sqlite.js`, `server/office.js`: columns added on start, no destructive
migration), both storage engines method by method, the Firestore client, rules and indexes, backups and their 14-day
limit, retention against MANUAL section 5, every erase path (`/api/players`, `/api/account`, DAO leave, forum
erasure, postcards, NFT requests, reports), access control (owner token, back-office roles, sessions, OIDC codes with
PKCE and exact redirect addresses), injection (SQL, Firestore paths, file paths, SVG text), secrets handling
(`.gitignore`, `/etc/game`, key files read at start), rate limits (per visitor, per day, per server, heavy worlds) and
anything left as a stub.

## Second round (16 Dec 2026, after PR #14 was merged)

- Hardening: at most four scrypt password checks run at once and 64 wait; past that the server answers 503 at
  once, so a flood of password requests cannot run the server out of memory (`server/sign-in.js`, `createGate`).
- Data portability: `GET /api/account/export` gives a signed-in player one JSON file with the account, every game it
  shared (with its private answers) and its DAO profile; no hash of a password or sign-in. A button in *Players*
  waits for its translations into the 34 languages.
- B9: the privacy notice says how long ChatGPT's cost records are kept.
