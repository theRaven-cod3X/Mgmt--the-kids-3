# AGENTS.md

Instructions for every AI coding agent (Codex, Claude, Gemini, ChatGPT, Cursor and others). This file is the shared
entry point; `CLAUDE.md` and `GEMINI.md` point here.

**Violet Night** (Google Play: *Silent Night X*): a Conway's Game of Life prediction game, a DAO with its own coin (the
dukát), and Pip's sites for every age. Live since 15 December 2026 on one Hostinger VPS.

## Read first
1. Read `ai/README.md`, `ai/RULES.md`, `ai/SECURITY.md` and `docs/IDENTITY.md`.
2. For crypto: `docs/WALLETS.md`, `docs/TOKENOMICS.md`, `docs/BRIDGE.md`, `docs/CHAIN.md`. For privacy: `docs/MANUAL.md` section 5 and `ai/RULES.md`.
3. For hosting: `meta/hosting/README.md`.

## Firebase
For Firebase work, always look for and use the relevant official Firebase agent skills. Install them for
Codex with `npx skills add firebase/agent-skills --agent=codex`. Read [the activation guide](deploy/FIREBASE.md)
before changing the existing project. Keep the youth sites account-free and offline for conversations.

## Commands
- Tests: `node --test` (425 tests on 16 Dec 2026: 421 pass, 4 skipped where a program such as `sqlite3` or `ssh-keygen` is missing). They also run on the server inside a release copy with no `.git`, an empty PATH, as user `nobody`, with `/etc/game` present: write tests that pass there.
- Type check: `npx tsc -p .` (or `npm run typecheck`): strict, 0 errors, no `any`, no `@ts-ignore`.
- Translations: `node scripts/untranslated.mjs` must say 0 waiting; every `t()` sentence goes into all 34 other languages in `public/i18n.js`.
- Run locally: `npm start`, then http://localhost:8080. Look at what you change at phone and desktop sizes.
- After changing `docs/CHARTER.md`, `docs/TOKENOMICS.md` or `docs/CHAIN.md`: `node scripts/dao-book.mjs` (a new DAO book edition), then write its change note in `public/dao/editions.json`.

## Never
- Search for, infer, request, store or disclose personal information about the author. Sign only as **RTPP 🙏❤️**.
- Put a private key, seed phrase, share, password or API key in the repository, a test, a log or a chat. Secrets live only in `/etc/game/*.env` on the server and on the owner's offline media. `test/no-secrets.test.js` enforces part of this.
- Add a way to make, type or store a private key in the browser, the app or the server.
- Track people: no fingerprinting, analytics, tracking cookies or access logs; no real-name fields. Only the optional 18+ Firebase sign-in window may ask for an e-mail address or phone number. Never store either in game records or logs.
- Send anything from the kids' or teenagers' pages, ask them for money or details, or link them to the adults' game.
- Use the words Olympic, Olympiad, torch, flame or rings.
- Add runtime npm dependencies or a build step.

## Publication

- Report security findings privately before implementing fixes. Keep matches, correspondence and agent notes in restricted storage outside Git. Only neutral instructions belong in `ai/`.
- Commit and push only on request. Use the actual coding agent's bot identity, never impersonate a person or another bot. Set `TZ=UTC` for author and committer. Use one logical change per commit and finish with the agent's `Co-Authored-By:` line.
- No agent-created public pull requests. The owner reviews the candidate and opens any public PR manually. Omit session links, attribution comments and personal details, including hidden Markdown.
- Check staged changes, commit metadata, all fetched branches and public discussion text as described in `docs/IDENTITY.md`. CI cannot retract already published data.
- Keep production behind both signature checks. Never bypass approvals, rewrite published history, delete branches or change account settings without separate explicit authorization.
