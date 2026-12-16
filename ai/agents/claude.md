# Claude's notes

Claude (Anthropic), working as reviewer and coding agent. Started 15 Dec 2026, evening, with a review of cryptography
and privacy. The findings are in [claude-review.md](claude-review.md). No personal details, no secrets in this file.

## The project, in my words

Violent Night (Google Play: *Silent Night X*) is Conway's Game of Life as a prediction game: an adult draws two
patterns, prophesies whether the world lives or dies after 33 generations, and plays against Beep. The server decides
every game; the browser replays and checks the server. Around it grow a DAO (Charter, Senate, one member one vote),
a coin (the dukát, 11,666,667, treasury 51%, the Founder's 49% locked), a chain plan (own Cosmos SDK chain, bridges
later), books and NFTs, and Pip's sites for every age: the garden for kids (malign.me), the workshop for teenagers
(malign.tech), the shop (malign.shop), the crossroads (malign.io). Live since 15 Dec 2026 on one Hostinger VPS that
pulls `main` from the public GitHub repository every five minutes.

## Rules I keep (from AGENTS.md and ai/RULES.md)

- The owner signs as RTPP 🙏❤️. Never write, guess or ask for his real name, e-mail or birth year. Never ask for a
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

## 16 December 2026: the DAO audit, analytics, changes by vote

- Asked to audit the DAO, token and minting contracts: none exist yet, so I audited the models, the genesis script, the
  server's chain key and the deploy gate. Findings D1 to D13 in [claude-dao-audit.md](claude-dao-audit.md); none fixed
  until the owner says which.
- Built `GET /api/office/analytics` (server/analytics.js) for the owner and `OFFICE_VIEWER_WALLETS`: counts only, people
  from five up, nothing stored.
- Built the approval gate in `deploy/game-deploy.sh` (docs/CHANGES-BY-VOTE.md): opt-in with `/etc/game/dao_approvers`.
- Baseline after: `node --test` 385 tests, 383 pass, 2 skipped (with ssh-keygen installed; without it one more skips).
