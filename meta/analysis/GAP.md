# Gap analysis: where we are, where we must be

*Last updated: 24 December 2026. Paths in backticks are paths in theRaven-cod3X/mgmt--the-kids-3. Open worries are tracked in [future-project-x/README.md](../future-project-x/README.md); this file arranges them by area and milestone.*

## The milestones

| Milestone | Date | Target in one line |
| --- | --- | --- |
| **Launch: Alpha 0.1** | 25 December 2026 (feature freeze 22 December, provisional) | The five sites live over HTTPS; a game played and shared from a real phone; the law's launch minimums met. |
| **Alpha 0.2** | January 2027 (provisional) | What the first players asked for, answered. |
| **Official Alpha 0.3** | From 6 February 2027 (provisional) | Each day's fingerprint on the Cosmos Hub; nothing of value; first outside contributor merged. |
| **Beta 0.4 to 0.6** | 25 April 2027 to the end of 2028 (provisional) | Founding term begins; DAO members and votes, NFT worlds and juries, the dukát and four validators, all on a testnet with pretend coins. |
| **Gamma 0.7 to 0.9** | 2029 to 24 April 2030 | New epoch rehearsed; MiCA advice and white paper; outside audit; every language; readiness check; first Senate election. |
| **Handover: Omega 1.0** | 25 April 2030 | The control seat passes to the DAO; the Founder holds no governing key. |

## Priority and status words

- **P0**: blocks the launch on 25 December. **P1**: before the official Alpha. **P2**: before the Beta. **P3**: before Gamma or the handover.
- **Owner** identifies who is responsible. The *Founder* manages accounts, money, keys, staffing and legal choices. On shared tasks the Founder makes the decision or provides access, then coding agents implement it.
- **Status**: *verified* (done, with evidence in the repository), *in progress* (another thread is on it today), *proposed* (planned, not started), *blocked* (waits for something outside the code).

## Product

| Gap | Now | Target | Owner | Priority | Status |
| --- | --- | --- | --- | --- | --- |
| Real players have never played | Checked by scripts in Chromium only | Two real phones walk the release checklist; first players' words written down | Founder (phones), agents | P0 | blocked |
| Under-18s are sent to Pip's places | Santa's page opens a door to Pip's garden (malign.me) under 13 or the workshop (malign.tech) from 13 to 17; nothing sends them away by itself (`CHILD_SITE_URL` stays `null`) | Done as chosen | Agents | P0 | verified (`public/app.js`, `docs/MANUAL.md` section 4) |
| Forgotten PIN has no way out | Only clearing the browser's data | A path the owner accepts (ask first: it lets anyone holding the device erase a player) | Founder, agents | P1 | proposed |
| Seniors' way in | The Seniors path opens the game with *Bigger and slower* (`?slow=1`): large text and targets, worlds 2.5 times slower, calm mode | A calm welcome of its own; a plain number pad (ask the owner); tried by older adults | Agents, Founder (testers) | P1 | verified (slow play, large text: `public/app.js`, `public/styles.css`); proposed (welcome, number pad) |
| Goals on Pip's places | The garden's twelve animal seeds and sticker sheet; the workshop's twelve station puzzles; the shop's sticker; *Which animal comes next?* on the journey; all forgotten when the page closes | A pattern library beyond seven patterns; tried with children and teenagers | Agents, Founder (testers) | P1 | verified (`playground/animals.js`, `playground/stations.js`, `crossroads/next-animal.js`, `test/places.test.js`) |
| Play in the adults' game that breaks no rule | *Pip's twelve stations*: stickers earned by worlds, on the device; the ×N streak badge removed from the result | Keep every new element inside "Games, not traps" | Agents | P1 | verified (`public/stations.js`, `test/stations.test.js`) |
| The prediction is easy to game | Random drawings almost always live; empty ones die | A minimum drawing size; reward hard calls | Agents | P2 | proposed |
| The medal has no rules | "Coming soon" | Rules decided by poll, then the DAO | Founder, community | P2 | proposed |
| Other sign-ins (Facebook, X) | Not built | Only if the owner registers the apps, same privacy rules | Founder, agents | P3 | blocked |
| Two people playing at once; messages between players | Not built | Opt-in, moderated, adults first | Agents | P3 | proposed |

## Technology

| Gap | Now | Target | Owner | Priority | Status |
| --- | --- | --- | --- | --- | --- |
| Outside services untested | Google sign-in, Turnstile, OpenAI only against stand-ins | Each tried once on the live server | Founder (keys), agents | P0 | blocked |
| Community links point at nothing | `COMMUNITY_OPEN = false` (`public/config.js`) and `OPEN = false` (both `community.js`): every Community page says *opening soon* | Set both to `true` once the forum and wiki answer | Agents (done), Founder (opening) | P1 | verified (`test/community-pages.test.js`, `test/places.test.js`) |
| The owner's review of reports | In the back office: each reported world with its picture, each nickname, the reports, *Keep* and *Remove* with a reason (`server/report-desk.js`). The API with `x-admin-token` stays | Somebody looks every day | Founder | P0 | verified (`test/office.test.js`, `scripts/check-reports.cjs`) |
| Firestore index for reports | In `firebase/firestore.indexes.json`, not deployed | Deployed, if the server uses Firestore | Founder | P0 (only with Firestore) | blocked |
| Erase key stored in plain text | Player tag is the erase key | Store a hash; raw tag only on the device | Agents | P1 | proposed |
| Wallet address on shared games unproven | Kept only after DAO signature, still carried as given | Drop it or require a signature | Agents | P1 | proposed |
| Daily chat limit per visitor | Built (`PIP_CHAT_VISITOR_CAP`, 100 a day) | Confirm it live | Agents | P1 | verified (code) |
| Signed-books ledger location | Writable by the game's user | Root-only folder, backed up, with a lock | Agents | P1 (before the first signed copy) | proposed |
| Chain anchoring live | Written and unit-tested, off | Seven days of fingerprints on the Hub | Founder (ATOM), agents | P1 | blocked |
| Android app | The Android workflow checks the app label and original package ID | Verify the signed build on a phone and the PIP the Bot LLM listing in Play Console | Agents, Founder (signing key) | P2 | proposed (`.github/workflows/android.yml`) |
| The app-chain and its contracts | `dukatd` runs a practice chain with test coins as a service on one laptop: Assembly, Senate, juries, mining, payments in worlds and the big world game. A desktop app and a browser page go with it | A network of four operators on four machines; an outside audit | Agents, four volunteer operators | P2 | verified (practice, `docs/LAPTOP-CHAIN.md`); proposed (network) |
| Shared worlds on the app-chain | A wallet brings a finished world to the practice chain with the desktop app or `dukat-wallet`. The website sends the chain nothing | Decide whether the website ever should | Founder | P2 | proposed |
| A new version of a running chain | Built: the members vote on the new program's checksum, the chain stops at a named block and goes on with everything on it (`tools/dukat-chain/app/upgrades.go`, `dukat-laptop upgrade`). A chain begun with an older program cannot do it | The server's script and the desktop app do it too; a computer can join a chain that was upgraded | Agents | P2 | verified (rehearsed with four validators, and with a real vote on a quick chain); proposed (the rest) |
| First visit on a slow phone line | About 840 KB in 177 files, 6.5 to 8 seconds before the first screen answers (Chromium, 1.6 Mbit/s, 150 ms, processor slowed 4 times). Preloading every module made the first picture later, so that is not the way | `app.js` (340 KB) split by screen | Agents | P2 | proposed |
| Randomness for lots | Juries and the Senate's ties use a round of the public drand beacon, named beforehand | Tried with the real beacon | Agents | P2 | verified (tests with a beacon of their own); proposed (real beacon) |
| The DAO's own contract as admin | Founder's key is admin | cw3-style contract ready before the handover | Agents | P3 | proposed |

## Operations

| Gap | Now | Target | Owner | Priority | Status |
| --- | --- | --- | --- | --- | --- |
| Domain registration and DNS | The five sites are live. The forum and the wiki have no address yet | Forum and wiki too | Founder | P1 | verified (sites); blocked (forum, wiki) |
| The server | One VPS, live since 15 December 2026, releases by hand | The newest tested release installed | Founder with an agent | P0 | verified (`deploy/HOSTINGER.md`) |
| Server size for the community | Smallest plan suggested for the game | 4 GB or more with swap for Discourse | Founder | P1 | blocked |
| Monitoring | No alerts | A free outside uptime check that e-mails the owner | Founder, agents | P1 | proposed |
| Backups off the server | Written: an encrypted copy every night, and one to the owner's computer (`deploy/offsite-backup.sh`, `deploy/fetch-backup.sh`) | Switched on, and one copy restored as a trial | Founder | P0 | verified (scripts); blocked (switching on) |
| GitHub protection | Push to `main` goes live | Two-factor sign-in, a branch rule, nobody else with write access | Founder | P0 | proposed |
| Node updates | Dependency-free, so no automatic CVE fixes | Keep Node on the current LTS line | Agents | P2 | proposed |

## Legal and compliance

| Gap | Now | Target | Owner | Priority | Status |
| --- | --- | --- | --- | --- | --- |
| Privacy notice contact (GDPR Art. 13) | R.P.T.P and privacy@gameoflife.digital named (`PRIVACY_CONTACT` in `public/config.js`, the About page) | The mailbox exists and is read; a lawyer confirms the pseudonym is enough | Founder | P0 | verified (text); blocked (mailbox) |
| Processors named | Hostinger, Google, Cloudflare, OpenAI (with the EU's standard contractual clauses) and the forum's e-mail provider named, with keeping times and rights | OpenAI's DPA and SCCs accepted before `OPENAI_API_KEY` is set | Founder | P0 | verified (text); blocked (DPA) |
| DSA notice and action | Report button for gallery worlds and public nicknames, receipts, hidden after 3 different reporters, the owner's decision with reasons in the back office (`public/reports.js`, `test/reports.test.js`) | A person who answers. Telling the maker why (Art. 17) asks for a way to reach them, and the game keeps none: a note in the game would do it | Agents (after asking the owner), Founder | P0 (Art. 16), P1 (Art. 17) | verified (Art. 16); proposed (Art. 17) |
| Accessibility (EAA) | 7 / 10: keyboard and screen-reader play built, *Bigger and slower* | WCAG 2.1 AA as the working target; a real screen-reader pass | Agents | P1 | in progress |
| Backups and erasure | Erased data stays in backups up to 14 days | Said in the privacy notice | Agents | P0 | verified (the About page: *Copies of the database: 14 days*) |
| Forum and wiki legal settings | Empty | Name, place for disputes, wiki text licence, privacy notice for the forum | Founder | P1 | blocked |
| Licence | AI GPL first draft, not reviewed | Lawyer's view; root `LICENSE` file; possibly a new name | Founder | P2 | proposed |
| Trademarks | Not searched | A search for PIP the Bot LLM, Fangoria, the Game of Life, dukát and DUK | Founder | P1 | proposed |
| Olympic words | Avoided ("the Games of Life") | Lawyer's view if the owner wants more | Founder | P3 | verified (avoided) |
| MiCA | Nothing of value exists | Advice before the dukát, any NFT or any token sale has value; white paper in Gamma 0.8 | Founder | P2 (advice), P3 (white paper) | proposed |
| Selling books | Not open | Consumer law, VAT and returns reviewed first | Founder | P2 | proposed |

## Community and governance

| Gap | Now | Target | Owner | Priority | Status |
| --- | --- | --- | --- | --- | --- |
| A place for ideas and questions | Verify the current GitHub Discussions setting | Enable Q&A, Ideas and Polls in Settings → General → Features → Discussions | Founder | P0 | blocked |
| Forum and wiki | Not running | Running, styled, with moderators | Founder, agents | P1 | blocked |
| Moderators | None | Two or three adults with a written flag process | Founder | P1 | proposed |
| Charter's start | Draft says founding term starts 25 April 2027 | The Assembly's first vote confirms it | Founder, then Assembly | P2 | proposed |
| Enough members for the Senate | None yet | Candidates for 27 seats by 26 December 2029 | Founder, community | P3 | proposed |
| Validator operators | None | Four members on separate machines | Community | P2 | proposed |

## Content

| Gap | Now | Target | Owner | Priority | Status |
| --- | --- | --- | --- | --- | --- |
| The books' text | Pip's books for every age are readable. Gaia's book and Tayo's book are the owner's to give | Titles confirmed | Founder | P1 | blocked |
| Prices and levels | Readings not confirmed | The ladder, the level names and what each level is, and the signed price confirmed | Founder | P1 | proposed |
| Preset world | Mom, Dad and Doggy with no boards | Their recorded games, or the entries removed | Founder | P2 | blocked |
| The owner's music | Synth tune | A supplied track configured through `MUSIC_TRACK_URL` | Founder | P3 | blocked |
| The project's book as one PDF | Built: `scripts/dao-book.mjs` makes a new edition when the Charter, the coin or the chain document changes. The coin and chain documents still say that nothing runs on a chain, although a practice chain does | One new edition with corrected words, after the owner's word | Founder, agents | P1 | verified (script); blocked (words) |
| Heroes reached | 0 of 6 | Set by hand on the day a hero has seen the game | Founder | P3 | proposed |

## Accessibility

| Gap | Now | Target | Owner | Priority | Status |
| --- | --- | --- | --- | --- | --- |
| Keyboard play of the rounds | Arrow keys, Home, End and Space on every board; the keyboard stays on the same control when the page is drawn again | Done | Agents | P0 | verified (`public/app.js`, `public/zoomboard.js`; checks in `docs/MANUAL.md` section 1) |
| Screen readers | Every square has a name; one polite live region reads the generation, living cells and the result; never tried with a real screen reader | A real screen-reader user plays the rounds, the questions, the gallery and the leaderboard | Agents, a real screen-reader user | P1 | verified (built); proposed (a real pass) |
| Contrast and targets | An automatic check (axe-core) of about 60 pages at 390 and 1280 px, English and Arabic, found no text under 4.5:1 after the fix of 24 December. The cream look was not covered, because Christmas covers it until 31 December | The same check in January in the cream look; 44 by 44 px targets | Agents | P1 | verified (night, Christmas); proposed (cream) |
| Playing without sight | "Coming soon" on the language page | A described, audio-first way to play | Agents | P3 | proposed |
| Seniors | *Bigger and slower*: large text and targets, slow worlds, calm mode | See [seniors.md](../sites/seniors.md) | Agents | P1 | verified |

## Localisation

| Gap | Now | Target | Owner | Priority | Status |
| --- | --- | --- | --- | --- | --- |
| Game sentences | 1,557 sentences, none waiting, in all 35 languages (`scripts/untranslated.mjs`) | Stays so | Agents | P1 | verified |
| Small sites | Translated, by the shell's page words. English only: the back office, the 18+ readers' window, the desktop app and the wallet page | The desktop app and the 18+ window in the big languages first | Agents | P2 | verified (sites); proposed (the rest) |
| Native review | None; AI-written | Native speakers for the top languages first (Czech, Slovak, German, Polish, Ukrainian, Spanish) | Founder, translators | P2 | proposed |
| Gendered address | Czech, Slovak and Spanish address the player in the masculine | Neutral forms | Translators | P2 | proposed |
| Every language for the DAO | Required by the Charter | All proposals and results in every game language | Agents, translators | P3 | proposed |

R.P.T.P 🙏❤️
