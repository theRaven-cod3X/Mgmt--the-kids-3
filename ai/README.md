# For AIs: start here

The [shared instructions](../AGENTS.md) apply to every tool. [Claude](../CLAUDE.md) and [Gemini](../GEMINI.md) use the same starting point.

[Review notes by agent](agents/README.md) · [Subject guide](../docs/README.md) · [DAO evidence](../meta/analysis/DAO-REVIEW.md)

You are taking over **PIP the Bot LLM** (Google Play title *PIP the Bot LLM*): a Conway's Game of Life prediction game, the DAO and coin growing around it, and the small sites that lead to it. Repo `theRaven-cod3X/mgmt--the-kids-3` (**public**; GitHub now spells it `Mgmt--the-kids-3`, both open it), branch `main`.

The handover prompt the owner gives you is in [NEXT-PROMPT.md](NEXT-PROMPT.md). Read this page first, then the files below in order (about 20 minutes).

| File | What it gives you |
| --- | --- |
| [OWNER.md](OWNER.md) | How to work with the owner, and what the project cares about (democracy, EU law, kids, crypto) |
| [RULES.md](RULES.md) | Hard rules that must never break, and the EU law checklist |
| [HANDOVER.md](HANDOVER.md) | What was built, in what order, the decisions already made, and **the next steps** |
| [CONVERSATION.md](CONVERSATION.md) | Where the conversation log went (kept privately) |
| [HANDOVER-2026-12-19-RENAME-AND-PRIVACY.md](HANDOVER-2026-12-19-RENAME-AND-PRIVACY.md) | The rename to PIP the Bot LLM, the R.P.T.P signature, the history rewrite: what changed, what was kept on purpose, what is open |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Code map, data flows, API, storage, chain, app, tests |
| [SECURITY.md](SECURITY.md) | What protects the game, the review of 14 Dec 2026 and what is still open |
| [FUTURE.md](FUTURE.md) | Prompts for later: things asked for but not built |
| [REVIEW.md](REVIEW.md) | The quality plan (translations, accessibility, security first) |
| [UI-UX-BRIEF.md](UI-UX-BRIEF.md) | The brief for polishing the look and the journeys: sites and domains, age rules, design language, the dedications, the work plan |
| [LOVABLE-INSTRUCTIONS.md](LOVABLE-INSTRUCTIONS.md) | What to paste into Lovable (the AI web-app builder) so it makes design prototypes only, within the rules, and how its output is ported back by hand |
| [LOVABLE-CHANGES.md](LOVABLE-CHANGES.md) | What Lovable built (its own private repository), its style, what was ported here and what waits. Never change Lovable's work; match ours to it |

Then `../docs/MANUAL.md` (the human manual). Its section 5 is the privacy promise to players: **code and that section must always agree.**

## Where things are

| Folder or file | What lives there | Served on |
| --- | --- | --- |
| `public/` | The game (one page app, `app.js` holds every view), its rules (`life.js`), the browser's API layer that checks every answer (`api.js`), 35 languages (`i18n.js`) | gameoflife.digital |
| `public/codes.html`, `codes.js`, `tags.js`, `qr.js` | QR codes for printed copies of the books, with their own QR maker | gameoflife.digital/codes.html |
| `public/books.html`, `books.js` | The books' home: Gaia's book and Tayo's book (catalogue `BOOKS` in `public/config.js`) | gameoflife.digital/books.html |
| `public/governance.js`, `economy.js`, `consensus.js`, `civic.js` | The DAO's rules as code: the Charter, the dukát, validators and the three proofs, honours, grants and the Games | (model only) |
| `server/` | The zero-dependency Node server: `server.js` (API), `auth.js` (Google, Turnstile, sessions), `pip.js` (ChatGPT), `nickname.js`, `dao.js` (proofs, Merkle ledger), `chain.js` + `cosmos/` (Cosmos client), `storage/` (SQLite or Firestore) | behind Caddy |
| `crossroads/` | Pip builds the Nikola Tesla on Mars (`launchpad.js`). Play Balanced Family (`family.html`) or fly through Flappy Rocket Bird and crash-land with Christmas for Bonnie’s family (`arcade.js`, `meteor-run.js`, `homecoming.js`, `homecoming-art.js`; Pip’s questions before the flight, `alignment.js` and `questions.js`, can be skipped; after the landing `tour.js` shows a screen for each place) or take any of three short flights to Earth (`index.html`; `#adults`, `#adults-shop`… lights that path and waits for a tap), **Pip's map** (`map.html`, `map.js`, `map.css`: every place on one page, one island per age), **Pip's heroes** (`heroes.js` → `heroes.html` and one `hero-<key>.html` each, written by `node scripts/heroes.mjs`; each hero's symbol drawn in cells, never a likeness), **the muses** (`muses.js` → `muses.html` and one `muse-<key>.html` each, by the same script: why each is a muse, a letter from the Raven to the mythic ones), **the muse and the music** (`music.html`, `music.js`: Saul's shrine, and a playlist played live by a tiny Game of Life), and **Pip's journey**, the roadmap drawn (`roadmap.html`, `journey.js`), from the one roadmap file `roadmap.js` | malign.io, malign.io/map.html, malign.io/roadmap.html |
| `crossroads/roadmap.js` → `docs/roadmap/` | The roadmap: twelve stages named after the zodiac's animals, versions A0 → Alpha 0.1–0.3 → Beta 0.4–0.6 → Gamma 0.7–0.9 → Omega 1.0. Change it, then `node scripts/roadmap.mjs` | |
| `crossroads/bazi-*.js` | *BaZi, the Journey of Life*: the Sun and the 24 solar terms (`bazi-sun.js`), historical clocks and solar time (`bazi-time.js`), the signs and their relations (`bazi-signs.js`), the Four Pillars and ten-year cycles (`bazi-chart.js`), the roadmap's themes (`bazi-roadmap.js`), the application's own chart (`bazi-app.js`). The page is `bazi.html` (`bazi.js`, `bazi-art.js`, `bazi-badges.js`, `bazi-keep.js`, `bazi-places.js`), with the towns of the world (`bazi-towns.js`, written by `scripts/bazi-towns.py`, searched by `bazi-find.js`) and the roadmap on paper (`bazi-poster.js`); the passport's page links to it | malign.me/makers/bazi.html |
| `public/ask-chart.*`, `server/pip-chart.js` | *Ask AI about your chart*: a grown-up's four pillars, one of four subjects, a second check; words in `public/chart-words.js` | gameoflife.digital/ask-chart.html |
| `shell.js`, `shell.css` (in `crossroads/`, `playground/`) | The shell of every one of Pip's pages: the game's top bar with **Who's flying?** (kids, teens, young adults, adults; both grown-up ages only through Mars, with a padlock on kids' and teens' pages), the bottom bar as a flight map with Pip's ship on your stop, the short flight between places with the shared rocket (`#landed` is consumed on arrival), and the credits roll. Two identical copies; nothing kept or sent | every Pip site |
| `pip-help.js`, `pip-help.css` (in `crossroads/`, `playground/`, `public/`) | *Pip needs help*: Pip in the corner, landed on Earth and asking for help to feel at home, and the card of games for that page's people. Three identical copies | every site |
| `playground/` | Garden, workshop, talk corners, shop entrance, separate local idea boxes and adult catalogue | malign.me, malign.tech, malign.shop and the age-specific shops |
| [Library guide](../tools/library/README.md) | Private Firebase Storage proposal, approved downloads by fingerprint and release checks | Only the garden serves the public cache |
| `docs/CHARTER.md`, `docs/CHAIN.md` | The DAO's constitution; the app-chain and validator design | |
| `docs/MANUAL.md`, `docs/HANDBOOK.md` | The grown-up manual; the in-game help (regenerate HANDBOOK with `node scripts/handbook.mjs`) | |
| `not-found/` | The page behind an address that leads nowhere, one for each site, with status 404 (`scripts/not-found.mjs` writes the pages, `render_lost` in `deploy/vps-setup.sh` serves them; the words are in `not-found.js`) | |
| `deploy/` | The VPS: `vps-setup.sh` (one command for all five domains), `HOSTINGER.md` (the guide), deploy and backup tools, `game.env.example` | |
| `scripts/` | `sign-tags.mjs` (signed books: prepare and record on the server, sign offline), `tags.mjs` (batch codes), `site.mjs` (move the site address), `handbook.mjs`, `untranslated.mjs` | |
| `brand/raven/` | The Raven's profile picture, Odin's notes, a ready GitHub profile page | |
| `brand/wolf/`, `scripts/wolf.mjs` | R.P.T.P's wolf, drawn in cells: the mark in every footer (the script writes all its copies) | |
| `public/traits.js` | World facts: what a finished world did (generations, ending, peak, territory, patterns, badges). About worlds, never people | |
| `public/stations.js` | *Pip's twelve stations* (`#stations`): the sticker book, one station per roadmap stage, earned by a world's facts; stickers stay on the device, no streaks. Also `seasonWords()`, the season line translated | gameoflife.digital |
| `public/reports.js` | Reports (DSA Art. 16): the reasons, limits and receipt format (`R-XXXXXXXX`) shared by the server (`/api/reports`, owner review with `ADMIN_TOKEN`, hiding after 3 different reporters) and the game's report card | gameoflife.digital |
| `crossroads/goat-year.js`, `.css` | The Year of the Goat, 6 to 20 February 2027: lanterns over Mars and the scene of the horse and the goat. `malign.io/#year-of-the-goat` opens it on any day | malign.io |
| `season.js` (in `crossroads/`, `playground/`, `public/`) | The season line: the zodiac year (turning at the Lunar New Year) and Pip's station on his journey. The same file on every site (a test checks) | every site |
| `playground/animals.js`, `playground/stations.js` | The twelve zodiac animals drawn in cells (the garden's seeds and sticker sheet, the shop's sticker picker), and the workshop's twelve station puzzles | malign.me, malign.tech, malign.shop |
| `crossroads/next-animal.js` | *Which animal comes next?*, the kids' game on Pip's journey (no score, no timer) | malign.io/roadmap.html |
| `meta/future-project-x/README.md` | **Worries and future promises**: every worry raised to the owner and every promise for later. Keep it current; the same file lives in every repository of the project | |
| `meta/` | The business and product analysis: `project/OVERVIEW.md`, one file per site in `sites/`, and `analysis/` (PRODUCT, BUSINESS, GAP, SWOT, READINESS scores). Move a status only with evidence; the-home keeps a copy | |
| `public/forum.html`, `public/wiki.html`, `public/demo.css`, `public/rooms.js`, `scripts/community-demo.mjs` | Demos of the forum (adults, youngsters, kids; a room per Senate field from `rooms.js`, AI openers by Pip and Beep) and the guide (the whole project, with the seats, stations, heroes and muses filled by the script), linked from `community.html` and the game's menu until the real ones run. Plain pages, no script | gameoflife.digital/forum.html, /wiki.html |
| `*/community.html` | The Community page on every site: the forum and the guide (wiki). On Pip's places and the crossroads behind a guardian's question (`community.js`). Hidden until the forum runs: *opening soon* while `COMMUNITY_OPEN` (`public/config.js`) and `OPEN` (both `community.js`) are `false` | every site |
| `deploy/community-setup.sh`, `deploy/COMMUNITY.md`, `deploy/forum-theme/`, `deploy/wiki/` | The forum (Discourse) and the wiki (MediaWiki, where the Charter lives), styled like Pip's pages | forum. and wiki.gameoflife.digital |
| `test/` | 425 tests (`node --test`, 4 skipped on a machine without `sqlite3` or `ssh-keygen`); `release.test.js` holds one test per security finding, `roadmap.test.js` the roadmap, the help card and the wolf, `reports.test.js` the reports, `stations.test.js` and `season.test.js` the sticker book and the season, `places.test.js` Pip's places against the roadmap | |
| `README.md` | The front page, written for kids | |

## Ten facts to keep in your head
1. **Zero runtime dependencies.** Node ≥ 22.13 built-ins only. No build step. Vanilla ES modules. Strict TypeScript checks the JavaScript (`npm run typecheck`, or `tsc -p tsconfig.json`): keep it at 0 errors, no `any`, no `@ts-ignore`.
2. **Before every commit:** `node --test` (414 pass, 4 skipped without `sqlite3` or `ssh-keygen`) and the type check. Regenerate `docs/HANDBOOK.md` when `public/handbook.js` changes, and `docs/roadmap/` when `crossroads/roadmap.js` changes (tests fail otherwise).
3. **The server decides every game**; the browser replays it and checks the server's answer. A shared game needs 3 living squares.
4. **Adults only (18+)** on gameoflife.digital (`MIN_AGE`). Under-18s see Santa bringing Pip, with a door to Pip's garden (malign.tech/garden/, under 13) or workshop (malign.tech, 13 to 17); nothing about them leaves the device. The kids' and teenagers' pages are separate sites that keep and send nothing.
5. **Privacy:** players live on the device with a 4-digit PIN; only Google-signed-in players have anything on the server; nobody is fingerprinted; no personal data ever on a chain.
6. **No private key on the server, ever.** The owner signs the 99 books on his own machine; the server keeps only public keys and one narrow, revocable grant to update the DAO's member list.
7. **No veto for anyone; one member, one vote.** Change the Charter's text and its code together; never touch Part I.
8. **Colours:** continue = bold solid green with white words; cancel, end or leave = wine background, dark red border, white words. Orange = in progress.
9. **Secrets** only in `/etc/game/game.env` on the server. Never in git, never in chat. Never ask for passwords.
10. **The owner:** never write or guess the owner's real name or any personal detail; sign for the owner as **R.P.T.P 🙏❤️**. Read requests for meaning, and ask one short question when a wrong guess would cost much. Commit and push only when the owner asks.
