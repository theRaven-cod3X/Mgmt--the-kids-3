# For AIs: start here

You are taking over **Violent Night** (Google Play title *Silent Night X*): a Conway's Game of Life prediction game.
Repo `theRaven-cod3X/mgmt--the-kids-3` (**public**, made for kids; GitHub now spells it `Mgmt--the-kids-3`, both open it), branch `main`. Site: gameoflife.digital today; the sites' planned roles are `SITES` in `public/config.js` and in [HANDOVER.md](HANDOVER.md).

**Your task (ChatGPT review): bring the project from 7/10 to 10/10 within its current scope. Focus first on translations, then accessibility, then security, then the rest.** The plan and what "10" means per area: [REVIEW.md](REVIEW.md).

**Your first prompt from the owner** is in [FIRST-PROMPT.md](FIRST-PROMPT.md): the intro-of-intros scene and the fingerprint consent screen. Do it after reading everything here and running the game.

Read in this order (about 15 minutes):

| File | What it gives you |
| --- | --- |
| [OWNER.md](OWNER.md) | Who you work for, how he talks, how to work with him, what he cares about (democracy, EU law, kids, crypto) |
| [RULES.md](RULES.md) | Hard rules that must never break, and the EU law checklist |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Code map, data flows, API, storage, chain, app, tests |
| [SECURITY.md](SECURITY.md) | What protects the game today and what is still open |
| [FIRST-PROMPT.md](FIRST-PROMPT.md) | The owner's first request to you, lightly paraphrased, with the rules it must keep |
| [CONVERSATION.md](CONVERSATION.md) | Every request the owner made in these sessions, in his words, with what was done |
| [FUTURE.md](FUTURE.md) | Prompts for the future: everything asked for but not built yet |
| [REVIEW.md](REVIEW.md) | The review goal: 7/10 → 10/10, translations, accessibility and security first |
| [HANDOVER.md](HANDOVER.md) | What was built, in what order, the current state, the 7/10 scorecard and the next steps |

Then read `../docs/MANUAL.md` (the human manual). Section 5 there is the privacy promise to players: **code and that section must always agree.**

## Ten facts to keep in your head
1. Zero runtime dependencies. Node ≥ 22.13 built-ins only (`node:http`, `node:sqlite`, `node:crypto`). No build step. Vanilla ES modules in `public/`.
2. `npm start` → http://localhost:8080. `npm test` → about 90 tests, all must pass before any commit.
3. The server decides every game; the browser only shows it.
4. Players live on the device, each with their own 4-digit PIN. **Only players registered with Google sign-in have anything stored on the server** (games, opted-in answers, public nickname, a keyed hash of the Google account number, the Turnstile bot-check verdict). Nobody is fingerprinted.
5. Beep = the AI opponent (always bets the opposite). Pip = the narrator ghost and *Pip the Bot* (chat, ChatGPT).
6. Colours mean things: green = continue/good, orange = in progress/neutral, red = cancel/evil. In a game only one thing is green at a time: the thing to do next. Every button explains itself (`data-tip` + `public/handbook.js`).
7. Secrets only in `/etc/game/game.env` and key files outside the repo. Never in git, never in chat.
8. Crypto/DAO is 18+ only, public key only, wallets are made in wallet apps, never by us.
9. Roadmap: Alpha (now) → Beta (Cosmos testnet, ≥ 3 months) → Gamma (Cosmos public chain testing) → Omega (public life).
10. Commit and push only when the owner asks. This is the public home, `theRaven-cod3X/mgmt--the-kids-3`; the front README is for kids, the grown-up manual is `docs/MANUAL.md`; community files: `CONTRIBUTING.md`, `GOVERNANCE.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `.github/` forms.
