# For AIs: start here

You are taking over **Violent Night** (Google Play title *Silent Night X*): a Conway's Game of Life prediction game, the DAO and coin growing around it, and the small sites that lead to it. Repo `theRaven-cod3X/mgmt--the-kids-3` (**public**; GitHub now spells it `Mgmt--the-kids-3`, both open it), branch `main`.

The handover prompt the owner gives you is in [NEXT-PROMPT.md](NEXT-PROMPT.md). Read this page first, then the files below in order (about 20 minutes).

| File | What it gives you |
| --- | --- |
| [OWNER.md](OWNER.md) | Who you work for, how he talks, what he cares about (democracy, EU law, kids, crypto) |
| [RULES.md](RULES.md) | Hard rules that must never break, and the EU law checklist |
| [HANDOVER.md](HANDOVER.md) | What was built, in what order, the decisions already made, and **the next steps** |
| [CONVERSATION.md](CONVERSATION.md) | Every request the owner made, in his words, with what was done (newest at the end) |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Code map, data flows, API, storage, chain, app, tests |
| [SECURITY.md](SECURITY.md) | What protects the game, the review of 14 Dec 2026 and what is still open |
| [FUTURE.md](FUTURE.md) | Prompts for later: things asked for but not built |
| [REVIEW.md](REVIEW.md) | The quality plan (translations, accessibility, security first) |

Then `../docs/MANUAL.md` (the human manual). Its section 5 is the privacy promise to players: **code and that section must always agree.**

## Where things are

| Folder or file | What lives there | Served on |
| --- | --- | --- |
| `public/` | The game (one page app, `app.js` holds every view), its rules (`life.js`), the browser's API layer that checks every answer (`api.js`), 35 languages (`i18n.js`) | gameoflife.digital |
| `public/codes.html`, `codes.js`, `tags.js`, `qr.js` | QR codes for printed copies of the books, with their own QR maker | gameoflife.digital/codes.html |
| `public/books.html`, `books.js` | The books' home: Gaia's book and Tayo's book (catalogue `BOOKS` in `public/config.js`) | gameoflife.digital/books.html |
| `public/governance.js`, `economy.js`, `consensus.js`, `civic.js` | The DAO's rules as code: the Charter, the dukát, validators and the three proofs, honours, grants and the Games | (model only) |
| `server/` | The zero-dependency Node server: `server.js` (API), `auth.js` (Google, Turnstile, sessions), `pip.js` (ChatGPT), `nickname.js`, `dao.js` (proofs, Merkle ledger), `chain.js` + `cosmos/` (Cosmos client), `storage/` (SQLite or Firestore) | behind Caddy |
| `crossroads/` | Pip on Mars: four flight paths to Earth | malign.io |
| `playground/` | Pip's garden (`kids.html`), workshop (`teens.html`), shop (`shop.html`), sharing `life-toy.js`. Keep nothing, send nothing | malign.me, malign.tech, malign.shop |
| `docs/CHARTER.md`, `docs/CHAIN.md` | The DAO's constitution; the app-chain and validator design | |
| `docs/MANUAL.md`, `docs/HANDBOOK.md` | The grown-up manual; the in-game help (regenerate HANDBOOK with `node scripts/handbook.mjs`) | |
| `deploy/` | The VPS: `vps-setup.sh` (one command for all five domains), `HOSTINGER.md` (the guide), deploy and backup tools, `game.env.example` | |
| `scripts/` | `sign-tags.mjs` (signed books: prepare and record on the server, sign offline), `tags.mjs` (batch codes), `site.mjs` (move the site address), `handbook.mjs`, `untranslated.mjs` | |
| `brand/raven/` | The Raven's profile picture, Odin's notes, a ready GitHub profile page | |
| `test/` | 191 tests (`node --test`); `release.test.js` holds one test per security finding | |
| `README.md` | The front page, written for kids | |

## Ten facts to keep in your head
1. **Zero runtime dependencies.** Node ≥ 22.13 built-ins only. No build step. Vanilla ES modules. Strict TypeScript checks the JavaScript (`npm run typecheck`, or `tsc -p tsconfig.json`): keep it at 0 errors, no `any`, no `@ts-ignore`.
2. **Before every commit:** `node --test` (190 pass, 1 skipped needs the sqlite3 program) and the type check. Regenerate `docs/HANDBOOK.md` when `public/handbook.js` changes (a test fails otherwise).
3. **The server decides every game**; the browser replays it and checks the server's answer. A shared game needs 3 living squares.
4. **Adults only (18+)** on gameoflife.digital (`MIN_AGE`). Under-18s see Santa bringing Pip; nothing about them leaves the device. The kids' and teenagers' pages are separate sites that keep and send nothing.
5. **Privacy:** players live on the device with a 4-digit PIN; only Google-signed-in players have anything on the server; nobody is fingerprinted; no personal data ever on a chain.
6. **No private key on the server, ever.** The owner signs the 99 books on his own machine; the server keeps only public keys and one narrow, revocable grant to update the DAO's member list.
7. **No veto for anyone; one member, one vote.** Change the Charter's text and its code together; never touch Part I.
8. **Colours:** continue = bold solid green with white words; cancel, end or leave = wine background, dark red border, white words. Orange = in progress.
9. **Secrets** only in `/etc/game/game.env` on the server. Never in git, never in chat. Never ask for passwords.
10. **The owner:** never write or guess his real name; sign for him as **RTPP 🙏❤️**. He writes in English with dictation slips: read for meaning, and ask one short question when a wrong guess would cost much. Commit and push only when he asks (he usually does).
