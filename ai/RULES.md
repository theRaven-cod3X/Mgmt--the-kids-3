# Hard rules and EU law

Break none of these. If a request would, build the closest safe version and tell the owner.

## Product rules
- **Anonymous players.** Profiles (nickname, age band, answers, wallet choice) live in the browser's `localStorage`. Nothing personal is sent unless the player opts in: sharing games, a public profile, sharing "what matters most", joining the DAO.
- **No fingerprinting** (decided 13 Dec 2026: players are told apart by a random ID and their own PIN; any future fingerprinting only with opt-in consent, see FIRST-PROMPT.md). **No tracking cookies.** Third-party code only where the owner chose it, loaded only on the screen that needs it: Cloudflare Turnstile (bot check) and Google sign-in (registration). Nothing else: no CDN, no Google Fonts, no analytics.
- **Registered-only storage:** the server keeps games, answers, DAO members and player numbers only for players signed in with Google (`requireAccount`, default in production). Each player sets a 4-digit PIN (PBKDF2 hash on the device). New players take the Turnstile check where it is switched on; *I am an AI* marks a player as an AI (drawn as a robot from then on).
- **Under 16:** cannot play; nothing about them leaves the device; they get the Christmas page (Santa brings Pip). Age is self-declared by birth year; the year is used once and not kept, only a coarse band (`16-17`, `18-24`, ...).
- **Crypto 18+ only**, after a longer question flow. Only the public address/key is ever shown or stored. Never create wallets or handle secret words; link to wallet apps. Always show: *Your crypto wallet, your funds, your fun.*
- **Secrets** only in `/etc/game/game.env` (root-only) and key files outside the repo (Firebase service account, chain operator key, Android keystore). `.gitignore` covers them. Never paste secrets into chat. The owner sets `OPENAI_API_KEY` himself.
- **Nicknames must be kind.** Rules on the device for every nickname; public ones also on the server and by ChatGPT. A friendly suggestion is always offered.
- **Pip the Bot chat:** clearly an AI ("Pip the Bot. ChatGPT answers..."), discourages sharing personal details, answers distress with care (talk to someone you trust, call 112), refuses harmful topics, gives no medical, legal or financial (crypto) advice. Conversations stay on the device; the server stores nothing.
- **UI language:** green = continue/good, orange = in progress/neutral, red = cancel/evil. Multi-pick questions: max 3 picks, first green, second orange, third red. The game bar is a music player: wide orange *Previous level* on the left, the round play/stop button in the middle, wide green *Next level* on the right; only one thing is green at a time, and a locked arrow says what it waits for. Pip the Bot is always white: only his ring changes. Every new button gets a `data-tip` and a line in `public/handbook.js` (then run `node scripts/handbook.mjs`).
- **Questions: one a screen, and choosing is not going.** On the way into a game a screen asks one thing. Answers are picture cards or four squares; going back and on is only ever the bar's arrows (orange *Back*, green *Next*, a padlock that says why until the answer is there). Never put a *Next*, *Continue* or *I will share* button inside a page again. Every choice that can be drawn is drawn, and a robot always means an AI. The private answer is the one picked to begin with: anonymous profile, *Keep it to myself*, this device. The first screen names no player.
- **Neutral and fair.** Beep never sees a board before the prophecy; the server decides every game from the drawings; anyone can verify (fingerprints, Merkle ledger, chain anchor). No dark patterns, no pay-to-win; money is never asked from under-18s.
- **Dependency-free code.** No npm runtime packages, no build step. Tooling via `npx` (Tauri CLI) is fine.
- **Public home:** this repository, `theRaven-cod3X/mgmt--the-kids-3`, is the public home of the project, made for kids. Commit and push only when the owner asks. Never write the owner's real name; sign for him as RTPP 🙏❤️. The community shapes the game through questions, polls and issues (`GOVERNANCE.md`); the rules in this file are never put to a vote.

## EU law checklist (what is done, what is not)
| Law | Where it bites | Status |
| --- | --- | --- |
| **GDPR** (data minimisation, purpose limitation, Art. 5) | Only game data, a random tag and a random player number are stored; IPs only in memory for one minute for rate limits | Done |
| **GDPR Art. 8 / national age of digital consent** (13–16) | Game is 16+; nothing about younger players is processed | Done (self-declared age) |
| **GDPR Art. 13** (information to data subjects) | About page and docs/MANUAL.md section 5 explain everything in plain words | **Missing: a contact for data requests: a contact or legal entity the owner chooses, never his personal name unless he says so.** Ask the owner; never invent |
| **GDPR Art. 17** (erasure) | "Erase this player" deletes every shared game, the player number and the inbox | Done (key is the player tag, see SECURITY.md) |
| **GDPR Chapter V** (transfers) | Firestore must be in an EU location; the server refuses to start otherwise. OpenAI (US) receives Pip facts, public nicknames, and chat messages the player writes | EU storage done. **OpenAI transfer needs a DPA/SCCs and a line in the privacy notice naming OpenAI as processor** before launch with a key |
| **Third parties** | Cloudflare (Turnstile) and Google (sign-in) receive the visitor's IP and browser data when those screens load | **Name both in the privacy notice as processors/independent controllers before launch** |
| **ePrivacy (cookie rule)** | No cookies; `localStorage` only for things the player asked for (profiles, settings, inbox) | Done |
| **AI Act Art. 50** (transparency of chatbots) | Pip the Bot says it is a bot and that ChatGPT answers | Done |
| **DSA** (illegal content, notice and action) | Public gallery drawings and public nicknames are user content | **Missing: a report button and a removal process** |
| **Consumer law / MiCA** (crypto) | No sale, no tokens, no custody, no advice; DAO membership is a signed message only | Done for Alpha. Any token, payment or store needs a legal review first |
| **Accessibility (EAA, from June 2025)** | Keyboard and screen-reader play is weak | **Open** |
