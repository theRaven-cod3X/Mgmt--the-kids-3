# The product view

*Last updated: 15 December 2026, afternoon (after the ToPublish work). Paths in backticks are paths in theRaven-cod3X/mgmt--the-kids-3. Personas are sketches made for this analysis, not real people and not research.*

## 1. Personas

| Persona | Audience and site | Situation | Wants | Worries |
| --- | --- | --- | --- | --- |
| **The garden child**, about 7 | Kids, malign.me | Plays on a parent's tablet for ten minutes | Bright things that move, big buttons, Pip talking | Reading long words; losing what they made |
| **The guardian**, about 38 | Parents, all kids' pages | Hands over the tablet, glances at the screen | To know nothing is collected and nothing can be bought | Ads, chats with strangers, hidden purchases |
| **The workshop teen**, about 15 | Teenagers, malign.tech | Curious about maths or code, maybe for school | To figure something out and feel clever | Being treated like a small child |
| **The casual adult**, about 35 | Adults, gameoflife.digital | Arrives from a shared link on a phone | A quick, clever round and something to show a friend | Sign-ups, ads, being tracked |
| **The crypto adult**, about 30 | Adults and the crypto community | Holds a Keplr wallet, follows Cosmos | A fair, verifiable project; a say in the DAO | Scams, custody of keys, empty promises |
| **The grandparent**, about 70 | Seniors, gameoflife.digital | Plays on a tablet with reading glasses, sometimes with a grandchild | A calm pace, large text, clear words | Fiddly controls, jargon, being rushed |
| **The contributor**, any adult | Community, GitHub, later the forum | Speaks a second language or writes code | To help and be thanked | Unclear where to start; being ignored |
| **The future member**, adult | DAO (Beta onwards) | Has played for months and cares where it goes | One member, one vote; decisions explained | Capture by a few; hidden power |

## 2. Jobs to be done

| When I... | I want to... | So I can... | Served by |
| --- | --- | --- | --- |
| have a few minutes and a phone | play one short, clever round | feel I outguessed a machine | The round against Beep |
| finish a game | keep something that is mine | look at it later or show it | The mosaic, the gallery, *Watch it again*, a sticker in *Pip's twelve stations* |
| see something wrong in the gallery | report it | have a person look at it | The report button and its receipt (DSA Art. 16) |
| doubt a result | check it myself | trust the game | Fingerprints, the daily ledger, *Check this game* |
| give the tablet to my child | know it is safe | relax | Garden and shop: nothing kept or sent, no money |
| am a teenager who likes puzzles | test a prediction | learn how rules make worlds | The workshop's prophecy |
| am older and like calm games | play at my own pace | enjoy it without stress | *Bigger and slower* (`?slow=1`, the Seniors path), calm mode |
| have an idea | send it somewhere real | see it used | Idea box, Issues, Discussions (off until the owner switches it on), forum (*opening soon*) |
| speak another language | fix a sentence | help others play | Translation issue form, `scripts/untranslated.mjs` |
| care about the project's future | vote and be heard | shape it | The Charter and DAO (from the Beta) |

## 3. Journeys

**Casual adult, first visit (gameoflife.digital):** shared link, then credits and Pip's question, then the language, then *New game*, then ten questions (about two minutes), then the first round with a four-card tour, then the result and mosaic. Friction: ten questions before the first drawing; Google sign-in needed to share.

**Child with a guardian (malign.io to malign.me):** Mars, then the Kids path and Pip's flight, then the garden. The child plants an animal seed of the zodiac, plays, and watches its sticker land on the garden's sheet; Pip comments; a picture of the garden can be saved. Optional: the shop's idea box with an animal sticker, a postcard saved, shown to the guardian. Friction: English only; postcard has nowhere to go until Discussions is on.

**Teen (malign.io to malign.tech):** Mars, then the Teenagers path, then the workshop: draw, prophesy, watch, read *Why it matters*, follow *Look inside*, then the twelve stations, one puzzle per roadmap stage, with a stamp for the visit. Friction: English only; the pattern library is still seven patterns.

**Grandparent (malign.io to gameoflife.digital):** Mars, then the Seniors path, which opens the adults' game with *Bigger and slower* on (`?slow=1`): bigger words, squares and buttons, worlds two and a half times slower, calm mode, kept on the device. Friction: ten questions and drawn digits before the first round; no greeting of its own; help texts being translated.

**Crypto adult:** the game, then *Keep your player*, then the four-question quiz, then connect Keplr or Leap, then join the DAO by signature. From 0.3: check that a day's fingerprint is on the Hub. Friction: wallets only as browser extensions (no phone wallets yet).

**Contributor:** README, then CONTRIBUTING, then an issue form or `node scripts/untranslated.mjs`, then a pull request. Friction: Discussions off; forum not running.

## 4. Feature inventory

Status words: **verified** (built, with tests or recorded checks in the repository; not yet tried live), **in progress** (another thread is working on it today), **proposed** (planned or suggested), **blocked** (waits for something outside the code).

### The game (gameoflife.digital)

| Feature | Status | Note |
| --- | --- | --- |
| Three-level round: 8 by 8, 16 by 16, prophecy on 32 by 32 | verified | |
| Beep always bets the other way | verified | |
| Server decides every game; the browser checks every answer | verified | |
| Fingerprints, daily Merkle ledger, *Check this game* | verified | |
| Mosaic (blue or terracotta) | verified | |
| Worlds that grow to 64 and 128 | verified | |
| Teams and the team race | verified | |
| Faces as scores | verified | |
| World facts and badges | verified | About worlds, never people |
| Against a human's board | verified | |
| Online boards for registered players who share | verified | A rule in the browser, not a lock |
| Pip's AI replies with built-in fallback | verified | Only against a stand-in for OpenAI |
| Pip the Bot chat, inbox, safety answers | verified | Only against a stand-in |
| Players on the device, four-digit PIN, digits drawn with seven bars | verified | |
| Cloudflare Turnstile; Google sign-in | verified | Never switched on live |
| Kind nicknames: rules, then AI for public ones | verified | |
| Four leaderboards | verified | A toy |
| Invite link and QR code | verified | |
| Pip's heroes | verified | |
| Donate page | verified | Store and crypto lines "coming soon" |
| Credits and finale | verified | |
| Crypto quiz, wallet connect, DAO join and leave | verified | Never with a real wallet |
| Installable, offline | verified | |
| Under 18: Santa's page, with a door to Pip's garden (under 13) or workshop (13 to 17) | verified | `public/app.js`, `docs/MANUAL.md` section 4; the year is kept in memory for that page only |
| 35 languages, 4 animal languages, right-to-left | verified | 332 sentences were waiting; being translated into all 34 languages (in progress, merged before the commit) |
| Tips, tour, handbook, little book | verified | Part of the translation pass in progress |
| Calm mode | verified | Follows the device's setting |
| Music made by a tiny Game of Life | verified | Nobody has listened to it |
| DSA report button, receipts `R-XXXXXXXX`, hiding after 3 different reporters, the owner's decision with reasons | verified | `public/reports.js`, `server/server.js` (`/api/reports`), `test/reports.test.js`. The owner's review is API-only (`ADMIN_TOKEN`); the statement of reasons to the maker (Art. 17) is not built |
| Keyboard and screen-reader play of the rounds and the questions | verified | `public/app.js`, `public/zoomboard.js`, checks recorded in `docs/MANUAL.md` section 1; no real screen reader yet |
| *Bigger and slower* for seniors (`?slow=1`, Settings) | verified | `public/app.js`, `public/styles.css` (`html.slow`), the Seniors path in `test/playground.test.js`; no older person has tried it |
| Season line on every page | verified | `season.js` (one file in `public/`, `crossroads/`, `playground/`), `test/season.test.js` |
| *Pip's twelve stations*, a sticker book for worlds (`#stations`) | verified | `public/stations.js`, `test/stations.test.js`: earned by a world's facts, on the device, no streaks, no timers |
| The result's ×N streak badge | removed (15 Dec) | It broke the "no streaks" rule (`ai/RULES.md`) |
| Privacy notice: R.P.T.P and privacy@gameoflife.digital, processors, keeping times, rights | verified (text) | `PRIVACY_CONTACT` in `public/config.js`, the About page in `public/app.js`, `docs/MANUAL.md` section 5. The mailbox is owner-only: blocked |
| Community card shows *opening soon* until the forum runs | verified | `COMMUNITY_OPEN = false` in `public/config.js`, `test/community-pages.test.js` |
| Translation pass (all 34 languages) | in progress | 332 sentences; merged before the commit; machine-quality, wants native review |
| Way out for a forgotten PIN | proposed | Owner decides first |
| Large text and bigger targets, one switch | verified | Part of *Bigger and slower* |
| Seniors' welcome of its own; plain number pad | proposed | The number pad: ask the owner first |
| Minimum drawing size; reward for hard calls | proposed | |
| Rules for the medal | proposed | |
| Phone wallets (WalletConnect) | proposed | |
| Two players at once; messages between players | proposed | |
| Android app build; native Google sign-in | proposed | Never built |
| Day fingerprints on the Cosmos Hub | blocked | Launch first; a little ATOM |
| DAO on a testnet; NFT worlds; juries; dukát; validators | proposed | The model and its tests are verified |
| Books page | verified | No book text yet |
| Codes page | verified | English only; no phone camera has scanned a code yet |
| Signed copies | blocked | Signing key not made; ledger to move |
| Store | blocked | Legal and tax review |

### The small sites

| Feature | Site | Status |
| --- | --- | --- |
| Four flight paths, real links, Pip stops short of Earth | malign.io | verified |
| Pip's journey (the roadmap drawn) | malign.io | verified |
| Community page with a guardian's question | malign.io, Pip's places | verified |
| *Pip needs help* card on every page | all | verified |
| Garden: 8 by 8, four shapes, Pip's words | malign.me | verified |
| Workshop: 16 by 16, prophecy, patterns, history | malign.tech | verified |
| Shop: idea box and postcard; grown-ups' shelf | malign.shop | verified |
| Season line on every page | all | verified (`test/season.test.js`, `test/places.test.js`) |
| Community pages say *opening soon* (`OPEN = false`) | malign.io, Pip's places | verified (`test/places.test.js`) |
| Garden: twelve animal seeds of the zodiac and the garden's sticker sheet, a picture saved on the device | malign.me | verified (`playground/animals.js`, `playground/kids.js`, `test/places.test.js`) |
| Workshop: twelve station puzzles, one per roadmap stage, stamps for the visit | malign.tech | verified (`playground/stations.js`, `test/places.test.js`) |
| Shop: an animal sticker on the kids' postcard | malign.shop | verified (`test/places.test.js`) |
| Pip's journey: *For kids* first, and *Which animal comes next?* | malign.io | verified (`crossroads/next-animal.js`, `test/places.test.js`) |
| Crossroads: small-phone and sideways layouts; the Seniors path to `?slow=1` | malign.io | verified (`crossroads/crossroads.css`; the path in `test/playground.test.js`; the layout looked at in a browser only, not on a real phone) |
| Translations of the small sites | all | proposed (they have no translation system) |
| A pattern library beyond the workshop's seven patterns | malign.tech | proposed |
| Forum and wiki | forum., wiki. | blocked |
| GitHub Discussions | GitHub | blocked |

## 5. Gamification map, by roadmap stage

The rule of the house (`ai/RULES.md`, "Games, not traps"): make every element as playful as it can be, **inside** these limits:

- No streaks to keep or lose, no timers that pressure, no rewards for coming back, no nagging.
- No loot, no chance for money, no prize of value tied to a prediction.
- Badges belong to worlds, never to people. Honours never transfer, never add to a vote or rank, and are never worth dukáty.
- Grants pay for published work, never for playing. The Games of Life give honours only.
- Saying no and leaving are always as easy as saying yes and staying.
- Kids' pages keep nothing, count nothing and reward nothing. Nothing in money for anyone under 18.
- No profiling: playful features may measure worlds, never people.

| Stage and version | What is playful | Where | Inside the limits because |
| --- | --- | --- | --- |
| **A0** (stages 01 to 06, now) | The prophecy against Beep; the two snakes as a progress ring; the mosaic; faces; *which colour is the best colour?*; world badges (*Methuselah*, *Glider on the loose*); Pip's ring; heroes' hearts; the crypto quiz as careful questions; paper quests in the README; music played by Life | The game, the README | Badges are the world's; faces reset with the player; the quiz slows people down instead of hurrying them. The result's ×N streak badge was removed on 15 Dec |
| **Alpha 0.1 and 0.2** (07 Horse) | Built on 15 Dec: the season line (*The Year of the Fire Horse, station 6 of 12*); *Pip's twelve stations* in the game; the garden's animal seeds and sticker sheet; the workshop's twelve station puzzles; the shop's animal sticker; *Which animal comes next?* on Pip's journey; Pip asking for help on every page; *Bigger and slower* | Every site | A sticker is the world's and stays on the device; on Pip's places stickers and stamps finish on the page and are forgotten; no score, no timer, no streak; Pip's card always has *Not now* and counts nothing |
| **Alpha 0.3** (08 Goat) | *Your world is in today's fingerprint*: check it on the Hub; contributors' quests (translate a sentence, report a barrier) thanked in public | The game, GitHub | Thanks, not rankings; nothing of value created |
| **Beta 0.4** (09 Monkey) | Becoming a member: 30 days and 7 days of play before a first vote; polls; juries by lot (*the pebble*) | DAO on a testnet | A wait that protects the vote, not a streak; honours carry no power |
| **Beta 0.5** | Worlds as growing NFTs (each revision a new chapter); facts about worlds judged true, false or contested; a world's rank | DAO, gallery | Rank is an honour, never money; facts never personal |
| **Beta 0.6** | Validators keeping watch (*the watch*); field grants for published work (*the work*); translators (*the bridge*) | Testnet | Pay only for work or keeping the chain, never for playing; testnet coins are worth nothing |
| **Middle of the founding term** (about October 2028, by the Charter's rule: the middle of a term that runs from 25 April 2027) | The first Games of Life: the long life, the shared world, the mosaic; the truce; olive wreaths and the starting line | DAO | Honours only, no dukáty, no rank, no extra vote |
| **Gamma 0.7 and 0.8** (10 Rooster) | The new epoch rehearsed in public as an event; every language as a shared quest | Every site | Celebrates readiness, not activity |
| **Gamma 0.9** (11 Dog) | The readiness check as a public quest list, one item per promise of Part I; the first Senate election | DAO, wiki | Public checks, secret ballots, one member one vote |
| **Omega 1.0** (12 Pig) | The handover as a shared celebration; honours for contributors; the next cycle's stage 01 | Everywhere | The honour is shared, like the Calydonian hunt |

## 6. Metrics

**Outcome metrics** (no tracking of people): see [BUSINESS.md, section 7](BUSINESS.md#7-kpis-that-need-no-tracking-of-people). The core ones: shared worlds a day, worlds grown, ideas received, forum members, contributors, languages complete, days anchored on the Hub.

**Quality metrics** (from the repository):

| Metric | Today | Target for 10 / 10 |
| --- | --- | --- |
| Tests passing | 279: 278 pass, one skipped without `sqlite3` | All, plus a test for every fix |
| Type errors | 0 | 0 |
| Sentences waiting for translation | 332 waiting in at least one language; being translated into all 34 (in progress, merged before the commit) | 0, with a test that fails on a missing key |
| Small sites translated | None (Mars, the journey, the garden, the workshop, the shop and the Community pages are English only) | All |
| Open security items before launch | Report button done; `ADMIN_TOKEN` of 24+ characters on the server *(F)*; ledger (before the first signed copy) | 0 |
| Accessibility score (own scale) | 7 (keyboard and screen-reader play built, *Bigger and slower*) | 10: WCAG 2.1 AA, a real screen-reader pass |
| Real-device checks | 0 phones, 0 tablets, 0 screen readers | Two phones before launch; a tablet and a screen reader before 0.3 |
| Screens before the first drawing (new player) | About 13 (language, home, ten questions, opponent) | Fewer for seniors and casual players, if the owner agrees |

**Guardrail metrics:** reports received and the time to answer them; erase requests handled; privacy questions answered at privacy@gameoflife.digital; complaints about pressure or confusion.

## 7. Backlog to 10 / 10, by site

Priority: **P0** before 25 December; **P1** before 6 February; **P2** before the Beta. *(F)* marks owner-only steps.

| Priority | Site | Item | Owner | Status |
| --- | --- | --- | --- | --- |
| P0 | all | Domain registration, DNS for all domains and www *(F)* | Founder | blocked |
| P0 | all | VPS setup run, keys on the server *(F)* | Founder, agent | blocked |
| P0 | gameoflife.digital | DSA report button and removal | Agents | verified |
| P0 | gameoflife.digital | Privacy notice: R.P.T.P and privacy@gameoflife.digital; processors named; backups line | Agents | verified |
| P0 | gameoflife.digital | The privacy@gameoflife.digital mailbox, read *(F)* | Founder | blocked |
| P0 | gameoflife.digital | `ADMIN_TOKEN` of 24+ characters in `/etc/game/game.env` *(F)* | Founder | blocked (with the server) |
| P0 | gameoflife.digital | OpenAI's DPA with SCCs accepted before `OPENAI_API_KEY` is set *(F)* | Founder | blocked |
| P0 | gameoflife.digital | The Firestore index deployed, if Firestore is used *(F)* | Founder | blocked (only with Firestore) |
| P0 | gameoflife.digital | Keyboard play of the rounds | Agents | verified |
| P0 | all | *Opening soon* on Community until the forum runs | Agents | verified |
| P0 | malign.shop | GitHub Discussions on, with Ideas *(F)* | Founder | blocked |
| P0 | gameoflife.digital | Two real phones walk the release checklist *(F)* | Founder | blocked |
| P0 | all | Season line on every page | Agents | verified |
| P1 | malign.me, malign.tech, malign.shop, malign.io | Zodiac stickers, station puzzles, the shop's sticker, *Which animal comes next?* | Agents | verified |
| P1 | gameoflife.digital | *Pip's twelve stations*; the streak badge removed | Agents | verified |
| P1 | seniors | Slow play and large text (*Bigger and slower*) | Agents | verified |
| P1 | gameoflife.digital | Translation pass of the game's 332 sentences | Agents | in progress (merged before the commit) |
| P1 | all | A translation system for the small sites | Agents | proposed |
| P1 | gameoflife.digital | The statement of reasons to the maker of a hidden world or nickname (DSA Art. 17) | Agents, after asking the owner | proposed |
| P1 | seniors | Seniors' welcome; plain number pad *(F decides)* | Agents | proposed |
| P1 | gameoflife.digital | Screen-reader pass; contrast and target sizes | Agents | proposed |
| P1 | gameoflife.digital | Hash the erase key; prove or drop the wallet on shared games | Agents | proposed |
| P1 | gameoflife.digital | Forgotten-PIN path *(F decides)* | Founder, agents | proposed |
| P1 | gameoflife.digital | Uptime alert; off-server backups *(F)* | Founder, agents | proposed |
| P1 | gameoflife.digital | Seven days of fingerprints on the Hub; a little ATOM *(F)* | Founder, agents | blocked |
| P1 | malign.shop | Books' text; prices and levels confirmed *(F)* | Founder | blocked |
| P1 | community | 4 GB server, SMTP with DPA, DNS, first setup run *(F)* | Founder, agents | blocked |
| P1 | malign.tech | Puzzles (verified); a pattern library beyond seven patterns | Agents | proposed |
| P2 | gameoflife.digital | A small page for the owner's review of reports (today API-only) | Agents | proposed |
| P1 | all | Trademark search *(F)* | Founder | proposed |
| P2 | community | Moderators and a written flag process *(F)* | Founder | proposed |
| P2 | malign.shop | Legal and tax review; then an adults-only store *(F)* | Founder, agents | proposed |
| P2 | gameoflife.digital | Android build; native Google sign-in; phone wallets | Agents | proposed |
| P2 | gameoflife.digital | Minimum drawing size; reward for hard calls; medal rules | Agents, community | proposed |
| P2 | all | Native-speaker review of the main languages *(F finds reviewers)* | Founder, translators | proposed |

R.P.T.P 🙏❤️
