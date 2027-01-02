# Claude's notes

Claude (Anthropic), working as reviewer and coding agent. Started 15 Dec 2026, evening, with a review of cryptography
and privacy. The findings are in [claude-review.md](claude-review.md). No personal details, no secrets in this file.

## The project, in my words

PIP the Bot LLM (Google Play: *PIP the Bot LLM*) is Conway's Game of Life as a prediction game: an adult draws two
patterns, prophesies whether the world lives or dies after 33 generations, and plays against Beep. The server decides
every game; the browser replays and checks the server. Around it grow a DAO (Charter, Senate, one member one vote),
a coin (the dukát, 11,666,667, 65/35 for the seed, then 80% project and 20% team), a chain plan (own Cosmos SDK chain, bridges
later), books and NFTs, and Pip's sites for every age: the garden for kids (malign.me), the workshop for teenagers
(malign.tech), the shop (malign.shop), the crossroads (malign.io). Live since 15 Dec 2026 on one Hostinger VPS that
pulls `main` from the public GitHub repository every five minutes.

## Rules I keep (from AGENTS.md and ai/RULES.md)

- The owner signs as R.P.T.P 🙏❤️. Never write, guess or ask for his real name, e-mail or birth year. Never ask for a
  password, key or seed words.
- No private key in the browser, the app, the server, the repository, a test, a log or a chat. The server holds
  public data only; the owner signs offline.
- Kids' and teenagers' pages keep nothing and send nothing, never ask for money or details, never link to the adults' game.
- No tracking: no fingerprinting, analytics, tracking cookies or access logs; no e-mail or real-name fields.
- Code and docs/MANUAL.md section 5 must always agree. A new processor goes into the privacy notice before it goes live.
- Zero runtime dependencies, no build step, strict type check at 0 errors, every new `t()` sentence in all 34 languages.
- Before a commit: `node --test`, `npx tsc -p .`, `node scripts/untranslated.mjs`. Tests must pass in the server's
  release copy (no .git, empty PATH, user nobody, /etc/game present).
- No words Olympic, Olympiad, torch, flame, rings. No veto, no weighted vote, nothing personal on a chain.
- Commit as `Claude <noreply@anthropic.com>` with a Co-Authored-By line; one change per commit; push only when asked.
- Report before fixing; fix only what the owner approves.

## Decisions already made (not mine to reopen)

See ai/HANDOVER.md, "Decisions already made". The ones that bear on my review: no fingerprinting (random ID + PIN);
Google, MetaMask and name-and-password sign-in, keeping only keyed hashes; the server never signs (books, NFTs and
wallet proofs are signed offline by the owner); the member list's admin is the Founder's own key and the server only
holds a narrow authz grant; deploys are pull-based and nothing from a push runs as root.

## What I found (short; details in claude-review.md)

- The wallet proofs are self-signed: anyone who can change the file on the VPS can put their own address with a valid
  proof. They prove control of a key, not that the project published it.
- Every push to `main` is live within five minutes with the game's secrets in reach; commits are not verified.
- DAO, back-office (Keplr) and mint messages carry no domain, URI or expiry, and the DAO challenge is not tied to the
  signed-in account, so a phished signature can attach someone's wallet to another account.
- Name-and-password: timing tells whether a name exists; changing a password needs no current password; recovery
  and password changes leave old sessions alive.
- Privacy notice (MANUAL section 5, RULES checklist) is behind the code: passwords, MetaMask, the back office's
  wallet records, the NFT mint list, and daily limits that hold network addresses in memory for up to a day.

## Open (my side)

- C1 and C2 fixed on 15 Dec, with the owner's yes. Both need one step from him: pin the wallet file's hash after the
  ceremony, and make /etc/game/allowed_signers. The medium findings (C3-C6, P1-P3) were fixed the same evening.
  The low ones (C7-C10, P4, P5, O1) were fixed after his second "Yes proceed". C11 is information only.
- Not yet reviewed in depth: accessibility with a screen reader, the translations' quality, the Tauri app,
  `deploy/setup.py` and `community-setup.sh` line by line, Firestore storage.
- Baseline on 15 Dec 2026: `node --test` 357 tests, 355 pass, 2 skipped (sqlite3, and the server-only wallet test);
  the docs still say 356 and 1. Type check 0 errors. 0 sentences waiting.

## Second review, 16 Dec 2026 (after PRs 1 and 2 were merged)

Looked for leaks on `main` and in draft PR 3: secrets, personal details, wallet addresses, outside requests, HTML
built from text, the forum's and the wiki's sign-in, and the DAO tick box.

- Fixed: the Hostinger referral code on the donate page carried part of the owner's real name. It is off until he has
  a neutral code; the no-secrets test now fails on any referral or affiliate code in a link.
- On the owner: merging a pull request on github.com writes the GitHub account's commit e-mail into the public
  history (two merge commits so far). GitHub settings > Emails: keep the address private and block pushes that show
  it. The two commits stay unless he chooses to rewrite `main`.
- Clean: no keys, tokens or real wallet addresses (only published test vectors); no outside scripts, fonts or frames
  on the new pages; every `innerHTML` takes fixed drawings; the family credits name only the dog.
- PR 3, before it leaves draft: merge `main` (4 conflicts: ai/SECURITY.md, server/oidc.js, server/server.js,
  test/sign-in.test.js); the DAO tick box should say the badge is public on the forum and the wiki; a forum
  anonymisation that fails is not tried again, and after the game account is gone it cannot be.
- Baseline 16 Dec: `node --test` 381 tests, 378 pass, 3 skipped. Type check 0 errors. 0 sentences waiting.

## 16 December 2026: the DAO audit, analytics, changes by vote

- Asked to audit the DAO, token and minting contracts: none exist yet, so I audited the models, the genesis script, the
  server's chain key and the deploy gate. Findings D1 to D13 in [claude-dao-audit.md](claude-dao-audit.md); the owner
  approved D1 to D10 and they are fixed (see its Status). D11 to D13 are left.
- Built `GET /api/office/analytics` (server/analytics.js) for the owner and `OFFICE_VIEWER_WALLETS`: counts only, people
  from five up, nothing stored.
- Built the approval gate in `deploy/game-deploy.sh` (docs/CHANGES-BY-VOTE.md): opt-in with `/etc/game/dao_approvers`.
- Baseline after: `node --test` 388 tests, 386 pass, 2 skipped before merging main (with ssh-keygen installed; without it one more skips).

## 16 December 2026: Pip's garden grows in steps

- Owner asked: the kids' game with the same mechanics as the adults' growing worlds, in steps of 3, 6, 9, 18 generations
  (then "18, 36, 64 etc", board doubling each step), the animals and seeds for kids, no profile, saved on the device,
  playable later with friends. Built in `playground/world.js` (`STAGES`: 3/8, 6/16, 9/32, 18/64, 36/128; one line per
  step), `garden-board.js` (canvas), `garden-saves.js` (the only `localStorage` in Pip's places, on a tap only).
- Read "36, 64" as generations doubling after 9 and the board doubling every step; stopped at 128 like the adults' MAX_LEVEL.
- Friends: turns on one device (up to four animals with colours) and a world file passed on by a grown-up. No server.
- The adults' game is unchanged: it already has "Continue this world" (public/life.js).
## 16 December 2026: the books as NFTs (pass code, MetaMask, one per wallet)

- Asked: NFT books only for people with the pass code and MetaMask; a QR code in each for finding it on the chain; Gaia's
  two books, Tayo's book, the children's books and the project's books are all NFTs; one generation per wallet; books
  can be branched NFTs that raise the value of the original.
- Read "pass code" as a code the owner gives out (`scripts/book-pass.mjs`, hashes only in `/etc/game/book_passes`), not
  the game account's password. It also answers audit D12 (fresh wallets cost nothing; pass codes do).
- Built `server/book-nfts.js` (`/api/books`): 18+ yes, pass code, SIWE signature; one row per wallet in `book_mints`
  (new columns token, book, parent); lineage weight 1 + Σ 2^(1−depth); public record, metadata and bookplate SVG with
  the QR code to `books.html#nft=<token>`, never the address. The old `/api/dao/book/challenge|mint` answer 410.
- No contract exists: token = cw721 token_id / ERC-721 tokenId; `BOOK_NFT_CONTRACT` fills the record later.
- Open for the owner: the titles of Gaia's second book and the children's book; what "project P" is (its books are not
  in this repository); whether Keplr/Leap should get the same flow (MetaMask only now).
- Owner's answers (16 Dec, later): the codes are access codes, one per book; Claude chose the titles; "P" is where the
  project began, and he sent its books. Pass lines now name a book (`<sha256> <uses, 0 = no limit> <book>`); the code
  chooses the book. Project P's books and the children's books are in `BOOKS` with each file's SHA-256 and pages only:
  several are private drafts, so no file, text or picture of theirs is in this public repository. Gaia's and Tayo's
  books have no text in the repository yet, though the owner thinks they do.

## 16 December 2026: the pages and the navigation between the sites (PRs 2, 6, 7, 10, 11, 12)

- Reviewed every new page one by one (map, heroes, muses, music, forum, guide, talk corners) and gave each of the 17
  patrons a page with a letter from the Raven; the forum's rooms and the guide link to them.
- Navigation, all in `shell.js` (keep the two copies identical; a test checks): the view drawer with matching pages
  (`MATCH`), Mars's aimed paths (`AIMS` in `crossroads.js`), crumbs, Back one step up, skip link, page turning, the
  view carried in the address (never stored). The shell must never name the adults' game: grown-ups go through Mars.
- The game site's community pages and the books get the switch as `<details class="views">` (no script) from
  `node scripts/community-demo.mjs`; rerun it and `node scripts/heroes.mjs` after changing their sources.
- The owner wants merges done as Claude: merge `main` into the branch as Claude, run the checks, then fast-forward
  `main` to the branch. The GitHub merge button would write his account's e-mail into the history.
- Baseline after PR 12: `node --test` 418 tests, 414 pass, 4 skipped; in a release-style copy (no `.git`, empty PATH)
  366 tests, 356 pass, 10 skipped, 0 fail. Type check 0 errors. 0 sentences waiting.
- Open: the owner's YouTube playlist of Saul's songs and the memes for the music page (places are ready); Pip's sites
  stay English only.

## Backend, database and Firebase review (16 Dec 2026)

- Report: [claude-backend-review.md](claude-backend-review.md), findings B1-B10. Firebase is an optional storage engine
  only (`STORAGE=firestore`); the live server runs SQLite; the Android app has no Firebase. Recommended against adding
  Firebase Auth, push or analytics: each breaks a rule in `ai/RULES.md`.
- `office.db` is a second database that stays a local SQLite file whatever `STORAGE` says: it holds the
  name-and-password credentials, so it must be backed up with `life.db` (B1).
- Fixed B1-B8 and B10 on `claude/project-thread-e82141` (B4: forgotten wallets appear in the tag log only as a hash).
- 16 Dec 2026, evening: Lovable is the UI/UX agent; it works only in its own private repository and never here. Its
  style reference is its `src/vn.css`; its port files are copied by hand (ai/LOVABLE-INSTRUCTIONS.md, Part D). Ported
  the view drawer and the no-script switch; the garden and the pattern guide wait (ai/LOVABLE-CHANGES.md). Never edit
  or rewrite Lovable's repository: it syncs from its `main`.

## Pip's little books (16 Dec 2026)

- `playground/pip-books.html` links to `playground/books/<file>.pdf` (33 PDFs, about 87 MB, the owner's choice).
  A new edition overwrites them under the same names; each edition adds its size to git history, so do it rarely.
  The books are built outside this repository (the project's files, `books/pip-all-languages/src/`), signed only "Unsung".

## Book NFT contract and testnet minting (16 Dec 2026)

- `contracts/book-nft`: the first real contract (CosmWasm, Rust, on cw721-base 0.18). One per wallet, branches up to
  33 generations, MetaMask holders' NFTs wait in the contract under a hash of the 0x address until claimed with a
  personal_sign signature. Tests: `cd contracts && cargo +1.81 test --locked` (10). Build with Rust 1.81: from 1.82 the
  wasm target emits features many chains refuse; with a newer Rust the link also fails without `--allow-undefined`.
  cosmwasm-check 1.5.11 passes. No outside audit yet.
- The server never mints: `scripts/book-mint.mjs plan` writes unsigned batches; `server/book-chain.js` checks the chain
  (tx succeeded, token on the contract) before `POST /api/office/mints` marks one minted, once `BOOK_NFT_CONTRACT` is set.
- SQLite: `secure_delete` on both databases. Before it, an erased game or request stayed readable in the file and its
  backups. Rows erased before this change stay in free pages until a one-time `VACUUM` of each file.
- Open: a claim page on books.html for MetaMask holders (needs 34 translations); choosing the testnet (docs/TESTNET.md).

## The DAO and the dukát on Neutron's testnet (16 Dec 2026)

- Owner asked: "prepare the code for Neutron's testnet, the crypto contracts and the dukát (DKT) token and tokenomics
  with a fully functional DAO as we discussed". Nothing about Neutron was in the repository; the DAO was taken from the
  Charter, `public/governance.js`, `public/timelock.js`, `public/economy.js`, TOKENOMICS and audit D1-D10.
- Five contracts in `contracts/` (dukat-token, dukat-vesting, dao-members, dao-assembly, dao-timelock) plus
  dao-common (numbers, bounds, messages, hand-encoded token factory protobuf) and dao-tests (cw-multi-test 0.20.1).
  Our own member list replaces cw-plus cw4-group (weight 1 by construction). Build each package with `-p` so
  book-nft's wasm keeps its own features (the DAO's need `stargate` and `cosmwasm_1_2`).
- `scripts/dao-deploy.mjs plan|check`: MsgInstantiateContract2 addresses (vector shared with Rust), one unsigned tx,
  then a REST check. Runbook docs/NEUTRON.md. Rehearsal mode: a Charter day is a minute; refused on neutron-1.
- Symbol DUK became DKT (owner's word). DAO book edition ef57faa0b8df.
- Inflation on Neutron: the owner chose "nothing until the Assembly names a recipient" (16 Dec), as coded.
- Open: the server
  still writes members through cw4 + authz (`server/chain.js`), to move to the registrar; not on chain: 7 play days,
  sleeping members, Senate, juries, recall effects, cancelling a queued decision. No outside audit.

## 18 December 2026: a quick-wins polish round

Asked for "UX/UI quick wins and a polish round". Walked 24 static pages of Pip's sites and the game site, and the game's
first screen, at 320 px and 1200 px, by day and by night, reduced motion on, with a script that lists targets under
44 px, text under AA contrast, sideways scrolling and console errors. No console errors anywhere. Fixed, one commit
each, CSS only (no wording, no generated page, no new sentence): the gold reading-size card's grey age line (3.4:1),
the patrons' turning bar running 9 px off a 320 px screen, and targets under 44 px (Pip's top-bar home link, Back to
Mars and the journey footers, Mars's foot links, the forum's room links, the guide's side links, the codes and books
links). Left open: the roadmap's twelve station marks in the SVG are 27 to 30 px; the workshop's 16 by 16 board is
16 px a square at 320 px (the board itself would need a zoom); nobody has tried a real phone or screen reader yet.

## 19 December 2026: PIP the Bot LLM, R.P.T.P and the history rewrite

The owner renamed the project (PIP the Bot LLM) and the signature (R.P.T.P), asked that nothing about the author
leak, and chose to rewrite the public history in place. Done on branch `claude/project-thread-lau5jx` and on every
branch's history. Everything, including what was kept on purpose and what is left for the owner, is in
[../HANDOVER-2026-12-19-RENAME-AND-PRIVACY.md](../HANDOVER-2026-12-19-RENAME-AND-PRIVACY.md).
- 19 Dec: the owner chose that an access code also opens the book itself, from a private store. `POST /api/books/read`
  serves `<key>.pdf` from `BOOKS_DIR` (/var/lib/game/books, made by vps-setup, filled by the owner by hand), only for the
  book's code, only when the file matches its `sha256`; nothing about the reader is kept; reading uses no NFT uses.

## 19 December 2026: hardening before the public release

On `claude/vps-hardening`, reviewed with the owner, nothing installed by it yet. fail2ban joins the setup's firewall step.
malign.io refuses inline style sheets (only style attributes stay) and names a Permissions-Policy. `scripts/check-live.mjs`
looks at the public sites from outside; its GitHub schedule waits for permission to add a workflow. `deploy/fetch-backup.sh` brings an encrypted copy of
the nightly backup to the owner's computer. SSH passwords stay on until the last release, the owner's choice: run setup
with `HARDEN_SSH=0`, because it turns them off by itself when root has a personal key. Agents' SSH access runs one fixed
health report; server steps are the owner's. Open: the server's own audit, branch protection on `main`, and the release.

## 20 December 2026: Pip's free look-alikes, gifts counted, wallet QR

Most of the owner's brief (Pip's limits, the Love Pool and the coffee page) had already landed from Codex: 1, 3 or 5
live answers a day, a USD 40 monthly ceiling, the 18+ support room. On `claude/project-thread-np97l8` I added what was
left. `similarQuestion()` in `public/pip-chat.js` answers a short look-alike of one reviewed question for free, on the
device and on the server, before any paid call. `server/gifts-received.json` (one hand-counted month, EUR cents, null
until filled) shows on the Love Pool. Approved fundraiser wallets get a QR code and a check-every-character warning.
Model answers are deliberately not cached: the server keeps no transcript. Open: the owner fills the costs and gifts
files, the OpenAI key and, after review, the bank and wallet settings. Nothing deployed.

## 20 December 2026: the Senate's pages

`public/senate.html` (the chamber, 27 seats) and `public/senator-<seat>.html` (one per seat) are written by
`node scripts/community-demo.mjs` from `public/senate.js`. That module describes each page once as a small tree: the
generator writes it as static English, and `senate-page.js` draws the same tree again in the reader's language
(`?lang=` or the browser; nothing stored). Every seat page links to its forum room, its wiki row, Charter Part III, the
DAO hub seat and its patron; the live Discourse/MediaWiki addresses take over when `COMMUNITY_OPEN` turns true.
All 35 sentences and the 27 seat names are in every language (`SENATE_WORDS` is listed by `scripts/untranslated.mjs`).
Every seat shows as open: the Founder steers until 25 April 2030. Machine translations, worth a native read.

## 20 December 2026: rewards, the contracts panel and the rewards contract

The owner asked for validator rewards (5% a year from the treasury), a lasting source after that, Ethereum-like fees,
paid "proof of work" for training Pip, testnet contracts and better back-office controls. I wrote
`docs/REWARDS-PROPOSAL.md`; the owner chose option A, *treasury now, inflation later*. The Charter (IX, X),
TOKENOMICS, `public/economy.js` (inflation 0), the genesis `x/mint` (0) and the token contract's default (0) follow
it; DAO book edition ee59ba6bcae8. Inflation stays one number (audit D3), set by the Assembly from the handover.
`contracts/dukat-rewards` tries the rules on Neutron's testnet. `GET /api/office/contracts` and the office's
Contracts panel read one block of the contracts, read-only, and warn when the Charter is broken. Finding: Leap's
MetaMask Cosmos Snap (0.1.21) signs Amino and Direct but overwrites `chain_id` in ADR-036 documents, so it cannot sign
our plain-message proofs. Open: MetaMask for transactions (the Snap, or `cosmos/evm` on our own chain), the senators'
pages (another thread), Firebase, and an outside audit before anything is worth money.

## 21 December 2026: advisory ballot recovery (A1, A2)

Private coordination tickets #1/#2 (Antigravity backend, Codex review). `public/ballot-view.js` now keeps the question,
round, "Vote recorded", privacy line and the review deadline (closing + 30 days, UTC) in place on every failure. A failed
public count reads only `results` again ("Check public count again"); 404 and early counts say no count is published;
an invalid or mismatched count withholds totals. A failed file reads only `proof` again ("Retry download"). A lost
cast reply offers only "Check vote status". Errors are `role=alert` next to their own retry, which is never moved, so
focus stays; focus the player moved elsewhere is left alone. `countEvidence` and `reviewEnds` are view-local stand-ins
for the shared helpers Antigravity owns: replace them when `public/pilot-data.js` exports them. No push or deploy.
Follow-up (same day): the consent review groups the wallet (full, wrapping, never cropped), the exact answer and the
whole statement (`.ballot-review`, role=group); it always starts unchecked with signing disabled, Cancel returns to the
advisory heading. `fit()` shows the whole group when it fits, pairs wallet and answer on one row only if that makes it
fit, and otherwise scrolls so the answer, checkbox and statement are in view. New lines: "Advisory only…" and, only for a
receipt found in a verified count, "Your receipt appears in this round…".

Follow-up 2 (same day, after Antigravity's review on AI-coding #2): the view uses the shared `reviewEndsAt` and
`countEvidence` from `public/pilot-data.js` (omitting a missing receipt). The private file: 401 asks to sign in again,
403 and 404 end access with a note and no retry (totals stay), and an open view that crosses the review deadline drops
the file it kept. A failed "Check vote status" keeps its alert and button in place. Programmatic focus on a note is
visible after keyboard use. `error.code === 'invalid-shape'` reads as a mismatch once `api.js` adds that marker.

## 21 December 2026: five domain welcomes, Heart and Soul, the artists' journal, two music games

The owner's five-domain plan (Claude's share of its work table). malign.io opens on **Pip's Universe**: the
destination picker comes first (`#build` is the optional rocket adventure, `#crew` the picker), with five groups
under it (Discover, Play, Heart and Soul, Meet Pip, Our journey). The garden opens with *Plant a little animal*, a
three-step planting picture and four quick seeds (`playground/welcome.js`, shared with the workshop). The workshop
opens with the Blinker (guess, then step it yourself) and its stops are Experiment, Predict, Twelve challenges,
Learn how it works (with a *Patterns and music* paragraph). The shop shows four illustrated activity cards; the
adults' bookshop shows each title as a catalogue entry (`DETAILS` in `shop-adults/catalogue.js`, pages from
`BOOKS`), buying still closed. gameoflife.digital's home says *Draw a world. Grow it into a planet. Can you outsmart
Beep?* and its guides are Play, Practice, Mini-games, My worlds, Community, DAO, Learn. The sound switch is
*Game sound*. `music.html` is **Heart and Soul** (same address), in seven parts; *Music for SAUL* is its dedication.
`artists.html` + `artists.js`: the journal, only `published: true` entries (SAUL only until the owner gives his
list), official listening only via `./#adults-music`. Signal from Mars: round one adds *Watch 16 beats* and a kind
verdict; round two (`crossroads/beat.js`) taps the heart on beats 1, 5, 9, 13 within 40% of a beat, sound opt-in,
slower practice, no score kept. Window melody: Watch / Your turn / Complete, kept notes, keys 1 to 4, written tune
in calm mode. Tests: `test/five-domains.test.js`. Open: the owner's artist and song list.

Later the same day the owner asked for the opening in this order: build the rocket, choose an age, fly Flappy Rocket
Bird, go on to the place. malign.io without a fragment (or `#build`) now starts at the rocket; `#crew`, an age or a topic
still starts at the ages. *Skip build* and the flight switch stay, and nobody is sent on without a tap.
New sentences there go into every file in `scripts/page-words/`, then `node scripts/page-words.mjs`. Scripts never read
English back from the page: the shell may have translated it already. After a force-push the push run of *Publication
privacy* fails, because the old tip is gone from the checkout; the next ordinary push clears it.

## Offline wallet kit and public release checks (16 to 19 Dec 2026)

- Owner asked for handover scripts to make wallets offline and to prepare the public release. Rules kept: scripts run
  air-gapped, never print, store or send words or keys, no network calls; Claude made no keys.
- `tools/offline/`: `make-kit.sh` (online: kit, SHA256SUMS and one line for paper; optional neutrond checked against
  Neutron's published checksum), `ceremony.sh` (offline: kit, network, swap and server checks, then tools/wallets
  make, restore, verify; `addresses` gives neutron1 forms from the public manifest), `neutron-sign.sh` (offline: RAM
  keyring or Ledger, a plain summary of each transaction, `tx sign --offline`, the sequence counts up per file).
  `scripts/neutron-account.mjs` fetches the account number and sequence online.
- Tried in a network-less namespace (`unshare -nm`, then a fresh sysfs on /sys): the ceremony's check with the
  self-test, and signing with a stand-in neutrond.
- `scripts/release-check.mjs` with the shared `scripts/secret-patterns.mjs` (test/no-secrets uses it too),
  `docs/RELEASE.md`, `deploy/vacuum.sh`. With `--history` it also runs `scripts/publication-check.mjs`.

## Night and cream on every site (21 Dec 2026)
- Night is the default everywhere. The shell's moon/sun button (`.vn-theme`) swaps `vn-night` for `vn-cream` on `<body>`; it keeps only the word night or cream on the device (key `pip.theme`; the owner chose this 21 Dec), so the look follows you between pages.
- `node scripts/themes.mjs` writes crossroads/cream.css (under `body.vn-cream`) and playground/night.css (under `body.vn-night`) from each site's own stylesheets; hand fixes live in that script. test/themes.test.js fails when they are stale.
- playground pages carry `vn-night` on `<body>` so there is no cream flash; night.css is on the deploy whitelist.

## Christmas look (21 Dec 2026)
- 24 to 31 December (visitor's local date; the owner chose 31 Dec as the end) every site is in Christmas dress: pine green, a string of lights under the top bar, a Santa hat on Pip's ring and snow (still when motion is reduced, for seniors or in calm mode). A 🎄 button turns it on or off any time; the choice is kept as `<year>:on|off` (`pip.christmas` in the shell, `gol.christmas` in public/christmas.js). Choosing cream or day turns Christmas off.
- `node scripts/themes.mjs` writes crossroads/, playground/ and public/christmas.css (night colours, blues turned pine; public/ copies only its night rules under `[data-xmas]`). The shell and public/christmas.js load the file only when needed. playground/christmas.css is on the deploy whitelist; public/sw.js caches both public files.

## Pip's garden: small wins from what the device already knows (21 Dec 2026)
- `#welcome-back` in kids.html offers the world last played (keepWorld puts it first in the list). It shows only until a world is opened and never comes back by itself, so the board does not move under a finger. No new storage key.
- Six worlds is the most a device keeps; a seventh is refused with a sentence. Before, the oldest was dropped without a word.
- Each translated part is a text node of its own (`worldWords`): a template with neighbouring parts ({3}{4}{5}) splits in the wrong place.
## Quick wins on malign.io (22 Dec 2026)
- Nothing new is kept or asked. Pip greets by the visitor's own clock (`HELLOS` in crossroads.js), `journey-now.js` shows the station and the days to the roadmap's next date, an adult or senior view puts the grown-ups' shortcuts first on the roadmap, and each link in Pip's Universe shows its `data-tip` as a second line (nothing displayed `data-tip` on malign.io before).
- Every page carries link preview tags, checked by test/crossroads-wins.test.js. No canonical links: tests read any outside `href="..."` as a link that leaves the page.
- `scripts/themes.mjs` copies only literal colours. A `background:var(--gold)` that must beat a literal one is lost in cream and Christmas: write the colour out.
## What the game knows, shown where it helps (21 Dec 2026)
- `gameSeat()` in `public/app.js` is the score book of whoever is playing. The shelf and the phone's Games sheet read the
  best scores from it and write new ones to it; before, games opened from the sheet never reached the passport.
- Only the signed-in player's own facts are shown, on their own screens. The front door and *Who is playing?* stay without
  scores, because several people can share a device. No streaks and no reminders: *Daily challenge* only names the shared board.
- Pages people share have a canonical address and a link preview in their head; `scripts/site.mjs` moves those too.
## The match against Pip (21 Dec 2026)
- The owner asked for Pip as an antagonist who draws on the board. `public/duel.js` holds his moves, prophecy and points (pure, tested); `game.foe` in app.js is his side while playing; `duel-words.js` has the sentences. Colour 4 is Pip.
- A record carries `versus: true` (so share, jury, export, stations and scores leave it alone, as for games against a human) and `foe` (his squares, prophecy, the block style, who won). Making these matches shareable needs the server, ledger and replay checks to know his squares first.
- Beep is still there as the second card, for games that can be shared.
- 22 Dec: the owner asked for a third way to win, so Pip can be beaten although his life survives. `matchResult` now adds up 10 for the prophecy, 10 shared by the squares at the end, and up to 5 for the player alone by the share of their drawn squares that is left. Matches saved before keep the winner they were saved with.
- 26 Dec: three in a row on both boards won 98 of 100, so the match took over the chain's three answers and survival points for both sides, and Pip draws on the bigger board only. Looking further ahead alone does not repair it: Pip then beats a beginner 9 times in 10, and small shapes out of his reach still win nearly always. What works: he borrows the player's own shapes, plays 24 ideas to their end and takes the one nearest to a lead of 1 to 4 points for either side, and his prophecy is what came out most in his first three ideas. `scripts/try-pip.mjs` searches for a drawing that beats him and measures a beginner.
## The Raven look on the shop and the book pages (22 Dec 2026)
- `body.rv` turns it on: tokens, bar, drawer and buttons are at the end of both `shell.css` copies, page parts at the end of `playground/playground.css`. Use only `var(--rv-*)` there, so night, cream and Christmas need no rules of their own. The owner asked for the shop and books first; the other sites follow after they have seen these.
- Titles use Berkshire Swash (OFL). It lacks several scripts and some Romanian and Vietnamese letters, so those languages use Nunito for the whole title. A page on a new host needs the file on that host's list in `deploy/vps-setup.sh`; without it titles fall back to Nunito.
- One opening per page, in CSS only; it waits for the arrival rocket (`vn-arriving`) and is off for reduced motion and the larger layout.
## The Raven look on every page (22 Dec 2026)
- The owner asked to carry the look to all pages. malign.io, malign.me and malign.tech use `body.rv` (sky, bar and opening in both `shell.css` copies). gameoflife.digital uses the same palette through its own tokens in `public/styles.css`; its last section holds the sky, the hills and `--title`. Use `var(--title)` for a heading, never a font name.
- `dao.css`, `project-guides.css` and `chamber.css` load without `styles.css`, so each carries its own copy of the font and sky. The forum, wiki, Senate, patrons, codes and back office open at night (`data-theme="night"` on `<html>`).
- The team colours, `--red`, `--green` and `--blue`, did not change: a board must read the same as before. The live forum theme and wiki stylesheet in `deploy/` have the new colours and keep Fredoka until Berkshire Swash is added to their font folders.
## One language at a time (22 Dec 2026)
- `public/i18n.js` is still the only place to edit the game's sentences, but browsers no longer download it. Run `node scripts/language-files.mjs` after a change (a test checks it); pages import `t` and `plain` from `speak.js`.
- `loadLanguage()` must finish before `setLanguage()`; menus use `switchLanguage()`. The film's last chapter and Pip's own questions need every language at once, so they read the small `spoken.js`.
- The offline copy keeps only languages that were used on the device. Offline, a language never used before cannot be chosen.
## Pip's lands on every site (22 Dec 2026)
- Every page names a place with `data-place` on `<body>` (mars, garden, workshop, shop, books, ideas, music, heroes, nightsky, village, temple) and puts `<div class="pl-land" aria-hidden="true"></div>` right after its title. The place gives the picture and all the colours, so night, cream and Christmas need no rules of their own.
- Edit `scripts/lands.css` (the look) and the `PLACES` table in `scripts/lands.mjs` (the palettes), then run `node scripts/lands.mjs` and `node scripts/themes.mjs`. They write the marked part of both `shell.css` copies, all of `public/lands.css`, and the snowy lands in the christmas.css files. `tools/lands.py` draws the pictures (`brand/lands/`), one pixel for one square. test/lands.test.js checks the copies and that words reach 4.5:1 on every surface.
- Page parts use only `var(--pl-*)`. The older names (`--rv-*`, and `--marble`, `--ink`, `--sea` in the game) now take their values from them.
- `clip-path: var(--pl-steps)` cuts an outer focus ring away. Anything cut in steps needs its outline inside (`outline-offset: -6px`).
- The team colours and the boards inside the games did not change.
- The film (`public/film-art.js`) is drawn in squares too: `sheet()` fills squares from shapes, one path for each colour. Keep the names of the moving groups (`fa-...`), because `film-art.css` moves them and the games are chosen by shot.
- The live forum stands in the village and the live wiki in the library. `node scripts/lands.mjs` writes `color_definitions.scss` (Discourse compiles it once for each colour scheme) and the marked parts of `common.scss` and `deploy/wiki/Common.css`; pictures and title letters travel inside, so the wiki's policy allows `font-src data:`. Checked on stand-in pages with the real class names, not on a running Discourse or MediaWiki.
## The tokenomics page and the plan (22 Dec 2026)
- `PLAN`, `planPools()` and `teamOpened()` in `public/economy.js` are the plan the Charter follows: 65/35 of what opens until 25 April 2027, then 80/20 of the whole supply, the seed inside the 20%. Since the second step `GENESIS` (80/20), the contracts, `tools/wallets/manifest.py` and the rehearsals carry the same numbers. Change all of them together.
- The symbol is DUKT everywhere, the contracts included.
- The team's calendar has fixed dates (the owner confirmed the start and the pace). That replaces the old rule that a late chain starts the lock then (audit D8): `wallets.py genesis --genesis-time` shows what would be open at the first block.
- Wallet roles are treasury, fundraiser and team. A manifest with grab, take, give is refused and rebuilt with `show-public`.
- `public/tokenomics.html` holds every word and number, so it reads without a script; `test/tokenomics.test.js` compares it with the model. The coin is two text drawings in `tokenomics.js`: 1,000 letters each, and the counts are tested.
- The `mint` land is only in `public/`: the other sites never load it (`GAME_ONLY` in `scripts/lands.mjs`).
- Open: the budget for running costs, and who pays for training work before inflation starts (the contributor pool is empty until then).
## The first validator (22 Dec 2026)
- The owner asked for the validator software before the chain is released, with himself as the first validator on the VPS. `tools/dukat-chain/` is the node program (Cosmos SDK 0.55.2, CometBFT 0.40.1, our rules in `dukat/`), `deploy/dukat-node.sh` installs it beside the sites, `docs/FIRST-VALIDATOR.md` is his guide. It is a workshop: loopback only, test coins, chain IDs start with `dukat-workshop-`.
- `dukatd` has no wallet commands on purpose. The genesis names the operator by public address and bonds for it, so the server only ever holds the block-signing key.
- After any change to the Go code or its modules, rebuild with the command in the README and update `dukatd.sha256`. SDK 0.54 gets no more patches; stay on the supported line.
- Do not add `MemoryDenyWriteExecute` to the service: a JSON library makes machine code at start and the node dies. A validator put straight into a genesis needs its own slashing signing info, or the chain stops at block 3.
- `tools/worldchain` had kept the old limits of 33, 66 and 132 generations after the game moved to 24, 48 and 96. The Chain workflow now runs its parity test.
- `docs/CHAIN.md` still says the software is to be built. Changing it makes a new DAO book edition, so that waits for the owner.
- Fees: a base fee moves with how full the blocks are and is burned, in `dukat/fee.go`. The block gas limit is checked in the ante handler. `TOKENOMICS.md` still names `cosmos/evm` for this, and waits for a book edition too.
- `dukatd signer` keeps the signing key on a second machine. It redials by itself: CometBFT's own server spins after the node restarts.
- Four machines: `card` and `join` in the script. A closed network, only the nodes on the cards. The rehearsal with cut lines needs root: `DUKAT_MACHINES=1`, see the README.
- A chain never changes to another version of the program. The script stores the checksum beside the genesis, and `build` and `start` refuse a different one.
- One program since the Assembly's contracts joined it: `./build.sh` makes it (static, with a pinned Zig and a pinned wasmvm library), `./contracts.sh` makes the contracts in `app/wasm`. After a change to a DAO contract run both, in that order, and update `dukatd.sha256`.
- The settings of `dukatd` can come from variables that start with the file's own name, so a copy called anything else ignores `DUKATD_...`.
- Every command builds the app, and a running node locks its `wasm` folder. So the commands work in a temporary folder (`rootCommand`).
- The treasury's stake skips the cap on purpose: equal parts one after the other would pass it on the way.
- Juries (`contracts/dao-jury`, the fourth contract at genesis): the lot runs over the member list's join log, places and not people, so nobody can turn it by leaving. The seed is a drand round named when the case opens. Tests sign rounds with a beacon of their own.
- The virtual machine refuses a contract with more than 100 locals in one function or more than 800 KB. `bls12_381` and `drand-verify` are built with `opt-level = "z"` for that reason.
- `workshop carry` asks the contracts themselves. It also reads a chain from before the juries, whose member list knows fewer questions (`carryFirstMembers`). Run it with the new program on a copy. After a contract change, try it against the program on main: `OLD_PROGRAM=... go test ./rehearse -run OlderProgram`.

## Pip's garden, polish (22 Dec 2026)
- Living squares have their own colours at night (`NIGHT_COLOURS`); a test keeps every living colour at 3 to 1 on every soil, because big boards have no dot in the squares.
- *Bring my last world back* holds the world on the board aside in memory only, until the next world wakes. An empty board is not kept.
## Polish on gameoflife.digital (22 Dec 2026)
- Pip is the main opponent: his record (`pipMatches()`) stands beside Beep's on the opponent card and the player page, and the main-game pictures show him, not Beep. A match against Pip is stored with `versus` and `foe`; only `versus` without `foe` is a game against a human.
- A card that has the colour of a button must set `--pl-btn` and `--pl-btn-edge`, or its buttons disappear into it.
- `theme-color` follows `--pl-sky` of the village. `og.jpg` is the real home page at 1200 by 630 at night, without the greeting and the button that would be cut off; redo it when the front door changes, with its alt text on every page.

## The practice chain in the back office (22 Dec 2026)
- `server/practice-chain.js` reads a `dukatd` node over its local RPC (`DUKAT_RPC_URL`), because the node keeps REST and gRPC off. It accepts loopback addresses and `dukat-workshop-` chains only, and reads the block before the newest, since the newest may not be in the state yet.
- `docs/CHAIN.md` and `docs/TOKENOMICS.md` still say nothing runs on a chain. Correcting them makes a new DAO book edition, so do it once, after the juries and the tokenomics changes.
- `workshop genesis --member ADDRESS` puts members without a validator, with 100 test dukáty each, into the first block. When it meets the change that moves members to a new chain, a member added beside `--carry` who is new there should wait like everyone else.

## The rocket's opening and landing (22 Dec 2026)
- The order on Mars: rocket, age, six questions, five beats, Flappy Rocket Bird, three scenes, landing screen, landing tour. Where each age can go is `DOORS` in `crossroads/crossroads.js`; the young ages must never get a door to the adults' game.
- `film-art.js` and `film-art.css` belong to `public/`. `scripts/shared-world.mjs` copies them to `crossroads/`, so run it after a change.
- Choosing an age used to scroll the page down to *Skip flight*, and the countdown ran above the screen. `check-flight.cjs` now checks that the number is in view.
- The sky takes the shape of the screen (`measure()` in `arcade.js`), at least 300 units wide so there is time to see a meteor.
- The tour: a screen is an entry in `screensFor` (`tour.js`) and a toy of the same name in `tour-toys.js`; a full game is an entry in `tour-games.js` with `step`, `tap` and `aim`. `waysFor` is its Explore sheet. `test/tour.test.js` checks the doors for the young ages and that every sentence has its page words.
- The tour is inside the `#arcade` dialog. Its sheets are dialogs of their own, so Escape closes only the sheet.
- Pip's reply is three texts (`Pip says “`, the sentence, `”`), because the shell translates each text by itself.
- *Flying to* and *Skip to* are put in as two pieces of text, because the page words know them without the place.

## The two Google sign-ins (23 Dec 2026)
- When `firebaseAuth` is on, *Pick a key* shows two wide keys that say whose games they hold (`hang()` in `public/app.js`). Nothing is chosen for a new player, and Google's script loads only when its key is picked. With Firebase off the screen is as before.
- `lastKey` on a player is the key used last on that device. It is never sent. End a session with `lockAccount()`, or the key is forgotten.
- Erasing a player deletes the games first and the account last. Together they raced: the account's session was gone before the games were asked for, and the player could not be erased.
- The Firebase window has email and Google only (the owner's choice, no paid plan). Its words are still English only.
- `node scripts/check-sign-in.cjs [folder]` walks through it all with stand-ins for Google and Firebase. The real project has not been tried.

## Book reviews on the pages (23 Dec 2026)
- The form, the shown reviews and the star drawing are in `public/book-reviews.js`; the bookshelf and the back office both use its stars. The owner's list is `paintReviews()` in `public/office.js`, in English like the rest of the back office.
- The review form asks no second age question: it opens only after this visit's birth-year answer (`adultHere` in `books.js`). Nothing on the youth sites links to it.
- A decision whose answer was lost may have arrived, so the owner's list offers a reload instead of the same button again.

## The main game in six rounds (24 Dec 2026)
- `public/shared-world.js` is the whole game; `options.menu` adds a page's own entries to its *Game menu* and `options.bar` its bottom bar. Change it in `public/`, then run `node scripts/shared-world.mjs`.
- `field()` in `world-rules.js` is a fast copy of `life.js` for big boards: it skips still land and leaps over a world that only repeats. The tests hold it to `life.js` square by square, colours included. Change both or neither.
- On a young page the own board is hidden by `.practice-closed` (`our-world.js`). A link into it opens it first, so old addresses still work.
- The opponents live in `world-rules.js` too: `rivalDraws` (squares before the round), `rivalAdds` (one pattern at half-time), `BEEP` (how strong Beep is on each board) and `goals` in `STEPS`. The patterns are `PIECES` and `PRIZES`. Beep's cell is 5; the players' are 1 to 3 and Pip's is 4.
- Rounds of the main game are not kept with an adult's games any more. Older records with a `start` board still open (`recordedStart`).
- The search for a bag of seeds (`world-search.js`) is gone from the game. Mining on the practice chain (`tools/dukat-chain/mining`) is a different thing and stays.
- `scripts/check-*.cjs` reach another opponent through *Game menu*, then *Other ways to play*.

## Reports in the back office, and a second round of gaps (24 Dec 2026)
- `server/report-desk.js` holds the list and the decision once, for `/api/reports` (ADMIN_TOKEN) and `/api/office/reports` (the owner's wallet). The desk never sends the reporters' codes, the player's tag or number.
- Measured on a slow phone line: preloading all modules of the game made the first picture twice as late (1.8 to 4.4 seconds) for half a second gained at the end. Split `app.js` instead.
- `page-views.js` moves the keyboard to the screen's link one frame after a turn. A browser check that presses something right after a turn must wait for it.
- From 24 to 31 December the Christmas look covers the cream look, so automatic contrast checks do not see cream then.

## Upgrades of a running chain (24 Dec 2026)
- `app/upgrades.go` is x/upgrade with a stricter door; `app/versions.go` is the list of versions. Every change to what a block does needs a new line there once a chain with upgrades runs, or two nodes disagree.
- A node that reaches the planned block keeps its process open but makes nothing more. Its last block is stored and not yet carried out, so the height it shows is the plan's own. `data/upgrade-info.json` is how `dukat-laptop` knows.
- The contracts' folder stays locked until a process ends. A test that opens the same data twice copies the home first.
- A program built with plain `go build` needs `libwasmvm` from the Go folder. Only `build.sh` makes one that runs for another user.

## The film of a finished world (25 Dec 2026)
- After a round of the adults' main game, *Make a film* turns the played rounds into about ten seconds (`public/world-film.js`, loaded on the click). `shared-world.js` keeps two boards of each round in `past`; everything between is worked out again with `field()`.
- Only `playShared()` in `app.js` passes the option `after`. The youth sites carry the same `shared-world.js` and show no film.
- Only the boards are worked out before the recording starts (360 finished pictures would take 750 MB); each picture is drawn when its turn comes. `MediaRecorder` writes the MP4; without it `gif.js` writes a GIF. Both stay on the device.
- After all six rounds the film goes on for eight seconds (`public/world-film-planet.js`): the last board becomes the first land of its planet, seen whole and then close, and a player settles there. It uses `planet-map.js`, so it is the planet of *Open its planet*. The chain finds another planet for the same world. `ART` is a copy of rows in the wallet's `page/art.js`; a test compares them.
- `node scripts/check-film.cjs [folder]` plays six rounds and makes both films. Real phones, Safari and Firefox have not been tried.

## Pip on a validator's computer (25 Dec 2026)
- Answers about wallets, staking and voting live in `server/pip-node/chain-faq.js` only. Never move them to `public/`, where children ask.
- `server/pip-node/` and `deploy/dukat-pip.sh`, guide `docs/PIP-NODE.md`. The owner chose: only reviewed answers at first, all adult members may ask later, and a second vote before a newly trained Pip takes over.
- `voice.js` is Pip in his own words, for every age (the owner, 25 Dec 2026: he is "6.5" and has a model of his own). It is closed: only `voice-exam` runs it. Opening it to anybody, above all to children, is the owner's decision.
- The model is held to the names of the reviewed answers by a grammar, and `answer.js` looks the word up. Never send its text on.
- `llama-server` leaves its socket file behind after a crash and then cannot open it again, so the unit's own command removes it before every start. With an `ExecStartPre` for that, `PrivateNetwork` silently did nothing in a user's systemd.
- Training the same small model gave other bytes with another number of threads or other processor instructions. The chain's training tasks pay for equal checksums only, so a learning phase needs one fixed recipe.

## Practice members (25 Dec 2026)
- `cmd/dukat-wallet/practice.go`: `next()` decides from the same `view` the page gets and sends nothing, so every character is tested without a chain. `round()` signs at most one thing for each of them.
- The view does not say whom a member backed for a proposal. After a restart they try once more, and the refusal is not printed.
- `PRACTICE_MEMBERS=whole go test ./rehearse -run TestPracticeMembers -timeout 6000s` plays a whole first election in 70 minutes. Without it the rehearsal takes about five.

## A proposal on a copy of the chain (25 Dec 2026)
- `app/try.go` answers `/dukat/try` before the SDK sees the question (`App.Query`). It works on the branch that `CreateQueryContext` makes and never writes it back. It is no message and no gRPC service, so it needs no line in `app/versions.go`.
- It doesn't run `BeginBlock` or `EndBlock`: a module that holds something in memory between them would meet the running chain there.
- A new setting of a contract shows by itself, because the answers of `config` are compared value by value. A new kind of money or office needs a line in `picture()`.

## The validator on a phone (25 Dec 2026)
- `dukat-wallet phone` (`cmd/dukat-wallet/phone.go`, pages in `phone/`) has its own doors and none of the wallet page's. Keep it so: it only reads, and it may never take a transaction.
- It listens on the Tailscale address alone and refuses every sender outside 100.64.0.0/10, because a computer also takes packets for that address from the network beside it. The one POST wants an exact `Origin`.
- For the desktop program: `phone --with-app` writes one JSON line for each code (`url`, `code`, `until`) and `{"joined":true}` when a phone comes in. A line on its input asks for a new code. It ends when its input ends.
- Tested with a browser on `--here`. Two real devices in one Tailscale network have not been tried.

## Two voices and a choice (25 Dec 2026)

- The owner approved these exact words. They are in `public/chamber-voices.js`, and `test/two-voices.test.js` holds
  them: change a word only when the owner says so.
- It is a room of the DAO chamber (`chamber.html#voices`) and not a tab. The Assembly's room leads there, and nothing
  else does. So it stands behind the age door and is served on the adult site only.
- It asks the server for nothing, so it can be read while the desk is away. No native speaker has read the 34
  translations yet.

## The world of the day (25 Dec 2026)
- `tools/dukat-chain/daily` is the first real line in `app/versions.go`. It is the first upgrade of the practice chain that runs since 25 December 2026 with `dukatd` 7ea3a22f.
- Its protobuf files need `generate.sh`. A newer protoc also rewrites the headers of the other modules: put those back.
- `rehearse/upgrade_test.go` takes the module out again to build the program before it. The next version does the same with its own lines.

- The pick of a colour (26 Dec 2026) is `page/day-pick.js`, for the page and the app. It must stay a file that asks nobody. `ask()` in `page/keplr.js` puts `/api/` in front by itself: `ask('/api/today')` got a 404, and the page hid the whole part without a word until then.

- `deploy/dukat-fresh.sh` (26 Dec 2026) begins a new practice chain. The machines' cards go into the genesis without their addresses, because `workshop genesis` takes no loopback address, and `dukat-laptop.sh` writes the peers itself (`CARDS`). An ERR trap runs with the output of the step that failed, so the script keeps the window as 3 and 4. `~/.local/share/dukat-laptop/fresh-from` exists only while the old chain can still come back.

## A new version, from the proposal to the first block (25 Dec 2026)
- `deploy/dukat-upgrade.sh` is the one command. It calls `dukat-wallet new-version` for the votes, then `dukat-laptop upgrade` and `dukat-machines.sh upgrade`. It keeps no state: every run asks the chain and the files where things stand.
- `new-version` holds the opened keyring while it runs, so that a vote of 14 minutes is not missed for a passphrase. It signs only for the proposal with exactly this name and program. The practice members get a filter (`crowd.only`) and touch nothing else. With real days it does what can be done now and names the next time.
- `fill-pool` is the second errand of the same command (`errand` in `new_version.go`). A third one needs a draft, a way to find its proposal again, and what happens at the end. It must leave every proposal with a second action alone.
- New code is always `charter`, so `propose --upgrade` sets the kind by itself.
- The app's “Propose it” sends `forVersion` in `apps/dukat/src/lib/version.ts`. `rehearse/testdata/propose-version.json` is that same object, and `TestWalletAndJuries` takes it through the wallet and the contracts.
- The timelock's `LATELY` holds what ordinary votes decided, waiting or carried out, for 90 days. An entry that is carried out is compared only with those carried out before it, and spends with what the treasury held before them. It begins empty on a chain that takes the new contract.
- Rehearsed without systemd: a stand-in for `systemctl` that runs the units, with Podman's own `quadlet -dryrun` for the containers, `cgroups="disabled"` in `containers.conf`, and a network namespace. `iproute2` has to be installed.

## Joining after an upgrade (25 Dec 2026)
- Blocks from before an upgrade belong to the older program, so `let_in` in `deploy/dukat-laptop.sh` packs a copy of the stopped node's `data` and `wasm` into the invitation. Left out: the signing record, the consensus log, the compiled contracts and every key.
- `read_invitation` trusts no name in that file, and `test/invitation.test.js` holds it to that. The compiled contracts must stay out: whoever writes them could run code on the computer that joins.
- The app hands the file over in pieces of 4 MB (`nodeInvitation`), and Rust puts them together in `given-invitation`.

## No version is skipped (25 Dec 2026)
- The chain keeps the number of versions it has under `versions` among the modules' versions (`query upgrade module-versions`). A line in `app/versions.go` is known by its place, so new ones only go at the end.
- The practice chain of 25 December 2026 began before that. `lastUnwritten` in `app/upgrades.go` says what it began with, and `GetDoneHeight` what it took since.
- It works when it is in the new program. The program that stops needs none of it.

## Bridges for three (26 Dec 2026)
- `realm/bridge.go` is the version `three-builders`. The chain keeps a bridge by planet and age. Its place comes from `Site`, which is cached and costs every first helper gas for the whole search.
- `MsgTrip.bridges` says which bridges a trip knew: all that stood from ages before that number. A bridge is finished only in its own age, so a trip that began before it stood is still played again the same way.
- `Deck` is a tile of trips only, never of the map. The page puts its own number 8 over the water (`Country.look`).
- `realm.NewKeeper` takes the question whether somebody votes, which `app.go` answers with the members' contract.
- `page/bridge.js` gets functions from `realm.js`, some of which are declared further down there: hand those over inside an arrow.

## Lanterns and worlds from a code (26 Dec 2026)
- `public/world-seed.js` holds the codes, lanterns, stars and ground of the shared world. What a code gives is pinned by a hash in `test/world-seed.test.js`, because people write codes down. The ground uses only sums, products and divisions: powers and `Math.exp` may differ between browsers in the last digit.
- `field()` in `world-rules.js` knows every square life has been on (`seen`) and who came first to a watched one (`met`), also over the generations it leaves out. So a run that is skipped lights the same lanterns as one that is watched.
- An 8 by 8 start that fills the board by itself (the Ox) loses a few squares, or its lanterns would light without a drawing.
- Measured: patterns laid by chance light all lanterns of a board in 0 to 5 of 100 rounds from 32 squares on; a program that aims needs less than half of the squares.

## The boarding pass (30 Dec 2026)
- The pass and the made-up names live in `navigation.js`, not in a file of their own: the hosting rules serve listed files only, and a missing import would stop the whole shell.
- malign.io answers with a pass only when asked (`&pass=1`). A cached older garden would not understand `#pass-…` and would ask again for ever.
- The first tab of the garden and the workshop hides `.play-intro`, so anything a pilot must see there belongs in the bar.
- `node scripts/check-pass.cjs [folder]` flies the whole trip with three separate addresses in Chromium.
- Open: an animal with a young age group still hints at a birth year. The owner decides whether that is fine between the three sites.

## The zodiac passport journey (30 Dec 2026)
- `fromAge` returns up to three signs: about ten days around some New Years hold two of them. The page asks one question for each border.
- The wheel's element colours are set in `zodiac-wheel.js`, because `scripts/themes.mjs` turns blue into green for Christmas and water would look like wood.
- `passport-steps.css` serves Mars and the passport page. The passport page has no `crossroads.css`, so a class from there needs its own line under `#passport-make`.
- Open: `share` is not connected to the visitors' board. No native speaker has read the new sentences in the 34 languages.

## The makers' pages on malign.me (30 Dec 2026)
- `crossroads/muse*.html` stay in `crossroads/` but are served at `malign.me/makers/`. The folder keeps the crossroads' `words-*.js` and `christmas.css` apart from the playground's files of the same names. Use `isMakers` and `stopPath` from `navigation.js` instead of testing `location.pathname`.
- `/makers/` has the crossroads' content policy, because the drawings use inline style attributes. The rest of malign.me stays strict.
- `scripts/layout.mjs` adds a second Tailwind block to `chamber.css`, `dao.css` and `project-guides.css`. Restore those files after running it.
- `scripts/check-place-links.cjs` stops early: its test browser has no age group, so the pages send it to malign.io.

## The garden at malign.tech/garden/ (30 Dec 2026)
- The garden and the workshop share one site now, so the host no longer tells the age. Use `isGarden` or `siteView(host, classes, path)`.
- Kept worlds cross from malign.me once, after the `#` (`garden-move.js`, `garden-moved.js`, `garden-saves.js`). malign.me deletes its copy only for the word it sent, so a made-up address cannot delete a world.
- `scripts/wiki-sources/forum.txt` is a pinned copy of another repository's README. Leave its addresses alone.

## Pip's passport offline (30 Dec 2026)
- `crossroads/sw.js` follows `public/sw.js` with three differences. Its list and version are written by `scripts/passport-offline.mjs`, so nobody has to remember a number. A page seen online is not put into the copy, so an offline page never mixes two releases. Languages used before come along to a new version.
- A worker obeys the policy sent with its own file. malign.io sends `connect-src 'none'`, so `/sw.js` gets its own header in `deploy/vps-setup.sh`. Until that script has run on the server the installation fails quietly and the site works as before, online only.
- The page may not fetch, so on a first visit it names its language to the worker with a message (`offline.js`).
- `scripts/check-passport-offline.cjs` runs a real worker on `https://malign.io` mapped to this computer. Playwright's `waitForFunction` takes a promise for a yes; ask with `evaluate` in a loop.
- Open: only Chromium was tried. The grown-ups' corner says "Nothing else" about what the device keeps; the owner may want it to mention the copy of the pages.

## The visitors' board (30 Dec 2026)
- Built and closed. `BOARD_OPEN` is imported by the server from `crossroads/passport-core.js`; only tests pass `visitorsOpen`. The rule and what is left before opening are in `ai/RULES.md`.
- `public/visitor-card.js` copies the passport's stamps, star count and username shape, because `public/` cannot import from `crossroads/`; `test/visitors-board.test.js` compares them.
- `node scripts/check-visitors.cjs` opens the board on this computer only and walks through it in Chromium.
- Element and animal together tell a birth year: a made-up name built from both must not reach the board.

## Welcome back on Mars (30 Dec 2026)
- `#welcome` shares the doorstep's stage 0. `waitOn` must never call `fly(` (a test checks): the flight starts in the button's own click.
- The shell colours every `h2` with a strong selector. Text on Pip's white bubble needs an id in its selector, or it turns pale gold.
- Open: no native speaker has read the three new sentences in the 34 languages.

## BaZi, the engine (30 Dec 2026)
- The owner's specification asked for SvelteKit and TypeScript under `src/lib/bazi/`. The passport it follows is plain modules, so the engine is too: six flat files with JSDoc types. Flat, because `scripts/passport-offline.mjs` finds files by name only.
- `bazi-sun.js` holds the 102 largest terms of VSOP87D for the Earth. Compared once with JPL's DE421 through Skyfield: at most 17 seconds off, 1900 to 2049. Compared with `lunar-javascript` 1.8.3: 20,000 random moments, both day boundaries, no difference in pillars, hidden stems, Ten Gods or ten-year cycles. Neither is a dependency; `test/bazi.test.js` keeps a sample of the values.
- Conventions differ and change results: clock, mean solar or true solar time, midnight or 23:00. Default: mean solar where the longitude is known, midnight. `compareConventions` shows them all. The weights in `strength` are ours, not a tradition's.
- Time zones come from `Intl`. Before 1970 a zone may carry its neighbour's history, so the chart says `old-timezone`.
- The page (`bazi.html`) has one function for each screen in `bazi.js`. `node scripts/check-bazi.cjs` walks through it on a phone and a desktop. `zone.tab` gives one city for each time zone; since 31 Dec 2026 that is the fallback for the list of towns.
- `bazi-towns.js` is 782 KB (380 KB on the way). `bazi-find.js` puts its name together from two parts on purpose, so that `scripts/passport-offline.mjs` does not add it to everybody's offline copy. It is a script and not data, because the server's page rules allow no `connect-src`. `scripts/bazi-towns.py` writes it from the Python package `geonamescache` 3.0.2, which only the writer needs.
- The poster is one A4 page: `check-bazi.cjs` prints it and counts the pages.
- The owner said yes to the words of `bazi-roadmap.js` on 30 Dec 2026. On 31 Dec 2026 also to the page, its 34 languages and the link from the passport. The missions' games are the addresses of `LITTLE_GAMES` in `navigation.js` and the family game (owner's choice of 31 Dec 2026). `check-flight.cjs` was already out of date on main (it still expects the garden at malign.me) and stops before it reaches the tour. Open: the application's agreed birth time, and native speakers have not read the translations.
- *Ask AI about your chart* is a page of gameoflife.digital, because the makers' pages may not connect to anything (`connect-src 'none'`). Its tests use a stand-in for OpenAI: nobody has read an answer of the real service yet. One visitor gets six answers a day, so a browser check that asks more often needs a stand-in for `/api/pip/chart`.
- 3 March 2030 is a milestone on the way; the handover on 25 April 2030 in `roadmap.js` stays the end (owner, 30 Dec 2026).

## 30 December 2026: phones, page changes and touch

Walked 45 pages and the whole intro at 320, 390, 844 × 390 and 768 px. Fixed: strips that covered a third of a phone held sideways
(forum, guide, patrons, Senate, books, project guides), the DAO's name in dark ink on dark, titles touching their pictures, the
dukát's title over its coin, Pip's ring under the age button at 320 px, a pale name on cream paper. Added: view transitions between
pages, a press that gives way, cards that rise while scrolling (phones only). `scripts/check-flight.cjs` was already out of date
(the garden's address and the passport step) and still is. Safari, Firefox and real phones have not been tried.

## The passport's move to malign.me (31 December 2026)
- Links still name malign.io; only the server forwards. So a release without `deploy/vps-setup.sh` breaks nothing, and the pages
  must keep working at both addresses. In the makers' folder a link to Mars needs its whole address (`marsPage`).
- `scripts/check-passport-move.cjs` runs both sites on one local https server, before and after the server's rules, with real workers.
- A visitor who has nothing kept gets no key: `passport-trip.js` drops it. A passport made on malign.me then has no trip yet, and the
  first link to Mars must still carry it. The browser check found that, not the unit tests.
- Open: `og:url` of these pages still names malign.io. Safari and Firefox have not been tried.

## The goodbye (31 Dec 2026)
- `goodbye.js` may be seen without the PIN, so its print is `openChoices`: no drawn badge, no animals met (the album starts with the pilot's own).
- malign.io allows `img-src 'self' data:` only: a picture for a canvas must be a `data:` address, never `blob:`.
- A trip that ends on malign.io does not tell malign.me the outcome; forgetting on Mars therefore ends on malign.me's passport page.
- Open: the owner's yes to the new sentences, native readers for 34 languages, Safari, Firefox and real phones.

## Pip's door (31 Dec 2026)
- The door's words are in `door-words.js`, not in the word files: they are said before the page speaks a language. An answer must fit one line at 320 px (`check-door.cjs` measures all 35 languages), or the language list moves under a finger.
- The weather is drawn inside `#house`, so the house's bounding box grows with it. In a check, click a path of the house, not the group.

## The home print (31 Dec 2026)
- A new file that the passport page loads must also be in the `@makers path` list of `deploy/vps-setup.sh`, or the page breaks on malign.me and its worker keeps nothing. `test/deploy.test.js` now compares the two lists.
- The server script runs only by hand, so a release can meet an older list. That is why `home-print.js` is a script of its own in `passport.html` that calls `passport.js` with an event, and the button stays hidden without it (`import()` is forbidden by a test); the passport itself still opens.
- Open: the owner's yes to the five sentences, native readers for 34 languages, Safari, Firefox and real phones.

## The birthday party (31 Dec 2026)
- `party.html` is a page of its own, because the map, the offline copy and the language addresses then work by themselves. `film-art.js` has the family's room; `lights` and `parcel` are now exported from `homecoming-art.js`.
- The map hides the party's stop before 1 January 2027 by the visitor's clock, so a release the day before shows nothing.
- Open: the owner's yes to the eleven sentences, native readers for 34 languages, Safari, Firefox and real phones.
## Pip on the home screen and the speakers' page (31 Dec 2026)
- `install.js` is a script of its own that `shell.js` adds, for the same reason as `home-print.js`: an older server list leaves the menu as it was. It also adds the manifest link, so no page names a manifest in its HTML.
- `node scripts/check-words.mjs <commit> "<round>"` writes the next round for `check-words.html`. Do it after fixes or many new sentences. Round 1 counts from 8d875a2.
- Look at both: `node scripts/check-install.cjs [folder for pictures]`.
- Open: the owner's yes to three sentences, a real Android phone and iPhone. On an iPhone an installed page may not see a passport made in Safari.

## The quiz's smiley (31 Dec 2026)
- `STANDS` in `questions.js` keeps each question's answers in one order: no fear, balance, fear. The page turns the order on screen, so never sort or shuffle them in the file.
- The twelve took the place of the age-specific six before the flight; those are still in the 42 chapter questions on the tour.
- Open: the owner's yes to the twelve questions and to that swap, native readers for 34 languages, Safari, Firefox and real phones. The short AI quiz of the grown-ups' game (`public/scene-quiz.js`) has no smiley.

## The passport joins all games (31 Dec 2026)
- `cabin.js` and `passport-move.js` are scripts of their own that call `passport.js` with an event, for the same reason as `home-print.js`.
- `our-world.js` tells of a finished round through `onState` of `sharedWorld`, so `shared-world.js` needs no change.
- `check-passport-games.cjs` plays the whole way: a mark, a picture, the lanterns, the file on a second device. It must serve malign.me too, because the garden asks there for older worlds.
- Open: the owner's yes to the new sentences, native readers for 34 languages, Safari, Firefox, real phones and a real buzz.

## Read it to me, game night and the classroom kit (31 Dec 2026)
- `read-aloud.js` is a script tag of its own in both shells, so an older server list loses only the button. It moves into an open dialog and into the tour's own bar.
- Look at them: `check-read-aloud.cjs` (a pretend voice), `check-game-night.cjs`, `check-classroom.cjs` (makes the PDFs and opens the kept copy offline), each with a folder for pictures.
- Two stops of an island on the map may not share a picture: `pl-thumb-far` gives the other half of the same landscape.
- Open: the owner's yes to the 110 sentences, native readers for 34 languages, a teacher who tries the kit, real voices on real phones, Safari and Firefox.

## More ways to play (31 Dec 2026)
- `hunt.js` and `friend-puzzle.js` are scripts of their own, and their sections stay `hidden` until they run: the server's file lists change only when `deploy/vps-setup.sh` is run by hand, and without the new files the rest of the page must still work.
- Colours fixed on purpose (printed cards, puzzle squares) live in `youth-arcade.css`: `scripts/themes.mjs` recolours everything in `playground.css`.
- A new sentence of `shared-world.js` needs its words twice: `public/way-words.js` for the game and `scripts/page-words/` for the garden and workshop.
- Open: native readers for 34 languages, Safari, Firefox, a real printer and real phones.

## The check in every browser (1 Jan 2027)
- `node scripts/check-browsers.mjs webkit|firefox` opens every page through plain WebDriver, presses buttons, and plays the party, a whole passport, and the quiz with its flight. Its first lines say how to start it. On this day Firefox 162 and WebKitGTK 2.52 were fine on all 100 pages at two sizes.
- Later that day the passport's stamps, cabin, lanterns and locked file (PR 461) were played in both as well, and the cabin looked right in Arabic.
- The Playwright checks also run in a release Firefox with `firefox.launch({ channel: 'moz-firefox', executablePath })`. That way knows no touch, print layout, request bodies or Back from the page cache, so those failures say nothing about the site. It also reports files whose loading was cut short by the next page (`check-passport-move`).
- Pictures in AVIF stay empty on iPhones and iPads with iOS 15 or older. Every page still works there.
- Out of date, not faults of the site: `check-flight`, `check-place-links`, `check-workshop`, `check-shared-device`, `check-sharing`.
- Found, not fixed: after a finished round's replay is pulled to its end, the board no longer shows the marks of the special squares (`check-game-gallery` fails on it, in every browser).
- Open: real iPhones and Android phones.

## One order and one look (1 Jan 2027)
- `docs/DESIGN.md` is the guide for Pip's sites. Rounded corners come from two names in `shell.css`: `--pl-steps: none` and `--pl-round`. The game and the Raven sites do not set them, so they keep their stepped corners from the same `scripts/lands.css`.
- The map has the menu's shelves. `map-lights.js` lights the stop that is already there (`data-stamp`) and adds only what the island does not list.
- Open: the same order and look for the adults' game, and real phones.

## All full games on malign.tech (2 Jan 2027)
- `malign.tech/games/` serves files of `crossroads/` the way `malign.me/makers/` does: Balanced Family, game night, the party and `games.html`. Links elsewhere keep the old malign.io addresses, which forward once `deploy/vps-setup.sh` has run; before that the pages open on malign.io as they did.
- `MARKS` in `navigation.js` has a ninth, `family`. A new one goes at the end, and `readMarks` must go on reading the shorter ones.
- `sw.js` has a third list, `ROOM`. The list of files in `render_games_pages` must equal it (a test compares them).
- The zodiac game stays on the journey page: it fills the passport's sticker album, which only malign.io and malign.me keep.
- Look at it: `node scripts/check-games.cjs [folder for pictures]`.
- Open: the owner's yes to four new sentences, native readers, real phones, Safari and Firefox.

## The passport as a book (2 Jan 2027)
- `shut`, `card` and `leaf` in `passport.js` draw the closed passport, the pilot's page and the page of stamps; `turn(page, place)` turns to one of `PAGES`. A check must turn to a page (`.pp-tabs [data-page=…]`) before it presses something there.
- The portrait and the jobs' tools are in `passport-desk.js`, and `PAINTS` and `FLAGS` moved to `passport-core.js`: malign.me serves a closed list of files, and a new file or `rocket-paint.js` would break the passport there until `deploy/vps-setup.sh` runs.
- `passport.` on all five domains is made by `age_subdomains` in `deploy/setup.py` and only forwards, with `?from=mars`.
- Open: the owner's yes to the twelve sentences, native readers for 34 languages, real phones, the five DNS records.
