# Gap analysis: where we are, where we must be

*Last updated: 15 December 2026, afternoon (after the ToPublish work); the app-chain rows on 22 December. Paths in backticks are paths in theRaven-cod3X/mgmt--the-kids-3. Open worries are tracked in [future-project-x/README.md](../future-project-x/README.md); this file arranges them by area and milestone.*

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
| Community links point at nothing | `COMMUNITY_OPEN = false` (`public/config.js`) and `OPEN = false` (both `community.js`): every Community page says *opening soon* | Set both to `true` once the forum and wiki answer | Agents (done), Founder (opening) | P0 | verified (`test/community-pages.test.js`, `test/places.test.js`) |
| The owner's review of reports | Through the API only, with `x-admin-token`; off without an `ADMIN_TOKEN` of 24+ characters | The token on the server; later a small review page | Founder (token), agents (page) | P0 (token), P2 (page) | blocked (token, with the server); proposed (page) |
| Firestore index for reports | In `firebase/firestore.indexes.json`, not deployed | Deployed, if the server uses Firestore | Founder | P0 (only with Firestore) | blocked |
| Erase key stored in plain text | Player tag is the erase key | Store a hash; raw tag only on the device | Agents | P1 | proposed |
| Wallet address on shared games unproven | Kept only after DAO signature, still carried as given | Drop it or require a signature | Agents | P1 | proposed |
| Daily chat limit per visitor | Built (`PIP_CHAT_VISITOR_CAP`, 100 a day), but `ai/SECURITY.md` still lists it as open | Confirm it live, and tidy the open list | Agents | P1 | verified (code); tidy the doc |
| Signed-books ledger location | Writable by the game's user | Root-only folder, backed up, with a lock | Agents | P1 (before the first signed copy) | proposed |
| Chain anchoring live | Written and unit-tested, off | Seven days of fingerprints on the Hub | Founder (ATOM), agents | P1 | blocked |
| Android app | The Android workflow checks the app label and original package ID | Verify the signed build on a phone and the PIP the Bot LLM listing in Play Console | Agents, Founder (signing key) | P2 | proposed (`.github/workflows/android.yml`) |
| The app-chain and its contracts | The node program (`tools/dukat-chain`) runs a workshop with test coins and one validator, contracts included; the four-machine rehearsal is written; the back office shows its health (`DUKAT_RPC_URL`) | A network of four operators on four machines; an outside audit | Agents, four volunteer operators | P2 | verified (workshop, 22 December: `docs/FIRST-VALIDATOR.md`); proposed (network) |
| Shared worlds on the app-chain | The chain can record a world, but the game sends it none: `server/chain.js` speaks REST, which the node keeps off | Shared worlds recorded on the workshop first, with test coins | Agents | P2 | proposed |
| Randomness for lots | Model and tests only | A public randomness design | Agents | P2 | proposed |
| The DAO's own contract as admin | Founder's key is admin | cw3-style contract ready before the handover | Agents | P3 | proposed |

## Operations

| Gap | Now | Target | Owner | Priority | Status |
| --- | --- | --- | --- | --- | --- |
| Domain registration and DNS | gameoflife.digital registration not finished; no records | Five domains and www, plus forum and wiki, point at the VPS | Founder | P0 | blocked |
| The server | Never run on a real VPS | `vps-setup.sh` run once; "What you should see" matches | Founder with an agent | P0 | blocked |
| Server size for the community | Smallest plan suggested for the game | 4 GB or more with swap for Discourse | Founder | P1 | blocked |
| Monitoring | No alerts | A free outside uptime check that e-mails the owner | Founder, agents | P1 | proposed |
| Backups off the server | Nightly copies stay on the VPS | A copy somewhere else, and the secrets file saved | Founder | P1 | proposed |
| GitHub protection | Push to `main` goes live | Two-factor sign-in, a branch rule, nobody else with write access | Founder | P0 | proposed |
| Node updates | Dependency-free, so no automatic CVE fixes | Keep Node on the current LTS line | Agents | P2 | proposed |

## Legal and compliance

| Gap | Now | Target | Owner | Priority | Status |
| --- | --- | --- | --- | --- | --- |
| Privacy notice contact (GDPR Art. 13) | R.P.T.P and privacy@gameoflife.digital named (`PRIVACY_CONTACT` in `public/config.js`, the About page) | The mailbox exists and is read; a lawyer confirms the pseudonym is enough | Founder | P0 | verified (text); blocked (mailbox) |
| Processors named | Hostinger, Google, Cloudflare, OpenAI (with the EU's standard contractual clauses) and the forum's e-mail provider named, with keeping times and rights | OpenAI's DPA and SCCs accepted before `OPENAI_API_KEY` is set | Founder | P0 | verified (text); blocked (DPA) |
| DSA notice and action | Report button for gallery worlds and public nicknames, receipts, hidden after 3 different reporters, the owner's decision with reasons (`public/reports.js`, `test/reports.test.js`) | The statement of reasons to the maker (Art. 17); a person who answers | Agents (after asking the owner), Founder | P0 (Art. 16), P1 (Art. 17) | verified (Art. 16); proposed (Art. 17) |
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
| The books' text | Not in the repository | Gaia's book and Tayo's book readable, titles confirmed | Founder | P1 | blocked |
| Prices and levels | Readings not confirmed | The ladder, the level names and what each level is, and the signed price confirmed | Founder | P1 | proposed |
| Preset world | Mom, Dad and Doggy with no boards | Their recorded games, or the entries removed | Founder | P2 | blocked |
| The owner's music | Synth tune | A supplied track configured through `MUSIC_TRACK_URL` | Founder | P3 | blocked |
| The project's book as one PDF | Asked, not built | A script that rebuilds it from `docs/` | Agents | P2 | proposed |
| Heroes reached | 0 of 6 | Set by hand on the day a hero has seen the game | Founder | P3 | proposed |

## Accessibility

| Gap | Now | Target | Owner | Priority | Status |
| --- | --- | --- | --- | --- | --- |
| Keyboard play of the rounds | Arrow keys, Home, End and Space on every board; the keyboard stays on the same control when the page is drawn again | Done | Agents | P0 | verified (`public/app.js`, `public/zoomboard.js`; checks in `docs/MANUAL.md` section 1) |
| Screen readers | Every square has a name; one polite live region reads the generation, living cells and the result; never tried with a real screen reader | A real screen-reader user plays the rounds, the questions, the gallery and the leaderboard | Agents, a real screen-reader user | P1 | verified (built); proposed (a real pass) |
| Contrast and targets | Not fully checked | 4.5:1 text contrast by day and night; 44 by 44 px targets | Agents | P1 | proposed |
| Playing without sight | "Coming soon" on the language page | A described, audio-first way to play | Agents | P3 | proposed |
| Seniors | *Bigger and slower*: large text and targets, slow worlds, calm mode | See [seniors.md](../sites/seniors.md) | Agents | P1 | verified |

## Localisation

| Gap | Now | Target | Owner | Priority | Status |
| --- | --- | --- | --- | --- | --- |
| Game sentences | 332 waiting; being translated into all 34 languages on 15 Dec | All 34 languages, with a test that fails on a missing key | Agents | P1 | in progress (merged before the commit) |
| Small sites | Mars, garden, workshop, shop, journey, community, codes in English only; they have no translation system | At least the 34 game languages | Agents | P1 | proposed |
| Native review | None; AI-written | Native speakers for the top languages first (Czech, Slovak, German, Polish, Ukrainian, Spanish) | Founder, translators | P2 | proposed |
| Gendered address | Czech, Slovak and Spanish address the player in the masculine | Neutral forms | Translators | P2 | proposed |
| Every language for the DAO | Required by the Charter | All proposals and results in every game language | Agents, translators | P3 | proposed |

R.P.T.P 🙏❤️
