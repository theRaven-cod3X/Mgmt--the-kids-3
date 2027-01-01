# AGENTS.md

Instructions for every AI coding agent (Codex, Claude, Gemini, ChatGPT, Cursor and others). This file is the shared
entry point; `CLAUDE.md` and `GEMINI.md` point here.

**PIP the Bot LLM** (Google Play: *PIP the Bot LLM*): a Conway's Game of Life prediction game, a DAO with its own coin (the
dukát), and Pip's sites for every age. Live since 15 December 2026 on one Hostinger VPS.

## Read first
1. `ai/README.md`: the map, then `ai/RULES.md` (never break these), `ai/HANDOVER.md` (decisions and next steps), `ai/SECURITY.md`.
2. For crypto: `docs/WALLETS.md`, `docs/TOKENOMICS.md`, `docs/BRIDGE.md`, `docs/CHAIN.md`. For privacy: `docs/MANUAL.md` section 5 and `ai/RULES.md`.
3. For hosting: `meta/hosting/README.md`.
4. For anything people see on Pip's sites: `docs/DESIGN.md`.

## Firebase
For Firebase work, always look for and use the relevant official Firebase agent skills. Install them for
Codex with `npx skills add firebase/agent-skills --agent=codex`. Read [the activation guide](deploy/FIREBASE.md)
before changing the existing project. Keep the youth sites account-free and offline for conversations.

## Commands
- Tests: `node --test` (1,539 tests on 24 Dec 2026: 1,530 pass, 9 skipped where a program such as `sqlite3`, `ssh-keygen` or the Firestore emulator is missing). They also run on the server inside a release copy with no `.git`, an empty PATH, as user `nobody`, with `/etc/game` present: write tests that pass there.
- GitHub runs no test by itself: every workflow is started by hand, because its minutes cost money. Run the tests on your own machine before you push, and add no `push`, `pull_request` or `schedule` trigger (`test/checks-claimed.test.js` checks this).
- Type check: `npx tsc -p .` (or `npm run typecheck`): strict, 0 errors, no `any`, no `@ts-ignore`.
- Translations: `node scripts/untranslated.mjs` must say 0 waiting; every `t()` sentence goes into all 34 other languages in `public/i18n.js`. Then run `node scripts/language-files.mjs`: browsers download one language at a time from the files it writes.
- After changing a file in `crossroads/`: `node scripts/passport-offline.mjs` (the passport's offline copy; a test checks).
- Run locally: `npm start`, then http://localhost:8080. Look at what you change at phone and desktop sizes.
- After changing `docs/CHARTER.md`, `docs/TOKENOMICS.md` or `docs/CHAIN.md`: `node scripts/dao-book.mjs` (a new DAO book edition), then write its change note in `public/dao/editions.json`.

## Never
- Write, guess or ask for the owner's real name, e-mail, birth year, location, family or time zone, or copy the owner's messages verbatim into the repository. The owner signs as **R.P.T.P 🙏❤️**.
- Put a private key, seed phrase, share, password or API key in the repository, a test, a log or a chat. Secrets live only in `/etc/game/*.env` on the server and on the owner's offline media. `test/no-secrets.test.js` enforces part of this.
- Add a way to make, type or store a private key in the browser, the app or the server. One exception (owner, 24 Dec 2026): `apps/dukat`, the desktop app for practice chains with test coins, over `dukat-wallet`, which refuses every other chain (`docs/DESKTOP-APP.md`). Never log or send what is typed there.
- Track people: no fingerprinting, analytics, tracking cookies or access logs; no real-name fields. Only the optional 18+ Firebase sign-in window may ask for an e-mail address. Never store it in game records or logs.
- Send anything from the kids' or teenagers' pages, ask them for money or details, or link them to the adults' game.
- Use the words Olympic, Olympiad, torch, flame or rings.
- Add runtime npm dependencies or a build step outside `apps/web` and the desktop app `apps/dukat`. The SvelteKit builds live there with their own packages (owner, 23 and 24 Dec 2026; see `apps/web/README.md` and `docs/DESKTOP-APP.md`); `server/` and the plain pages stay dependency-free.

## Commits
Author `Claude <noreply@anthropic.com>` for Claude; other agents use their own bot identity, never a person's. Commit with `TZ=UTC`. End
messages with a `Co-Authored-By:` line naming the agent. Commit and push only when the owner asks.

## Your own notes
Keep your memory of this project in `ai/agents/<your-name>.md` (create it): what you learned, decided and left open.
No personal details about anyone, no secrets. Read the other agents' files there before you start.
