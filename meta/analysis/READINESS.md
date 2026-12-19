# Readiness scorecard

*Last updated: 15 December 2026, afternoon (re-scored after the ToPublish work). The morning scores come from the readiness review the owner saw on 15 December 2026. The steps and "what each step adds" are this analysis's proposal: a score moves only when the step is done and there is evidence (a test, a file, a live check). Paths in backticks are paths in theRaven-cod3X/mgmt--the-kids-3.*

## Owner-only items

Only the owner can do these. Each is marked **(owner-only: ...)** below. **No site and no overall score reaches 10 until they are done**: the code can be ready, but a visitor sees nothing until the sites are live, and the law's launch minimums need a mailbox someone reads.

| Kind | What it means |
| --- | --- |
| **DNS** | Finish registering gameoflife.digital; A records (and www) for gameoflife.digital, malign.io, malign.me, malign.tech, malign.shop; later `forum` and `wiki`. |
| **Server** | An EU VPS (4 GB or more once the forum comes); run `deploy/vps-setup.sh`; put the Google sign-in, Turnstile and OpenAI keys in `/etc/game/game.env`, with an `ADMIN_TOKEN` of 24+ characters (the setup script makes one; without it the review of reports stays off). Accept OpenAI's DPA with the standard contractual clauses before setting `OPENAI_API_KEY`. If Firestore is used, deploy `firebase/firestore.indexes.json`. |
| **Phones** | Walk the release checklist on real phones and tablets; bring real testers (children with guardians, teenagers, older adults, a screen-reader user). |
| **Privacy mailbox** | Create privacy@gameoflife.digital and read it. The notice already names R.P.T.P and that address. |
| **Discussions switch** | Turn on GitHub Discussions with Q&A, Ideas and Polls (Settings, General, Features, Discussions). This session could not. |
| **Forum server** | An SMTP account with a signed data processing agreement, DNS for forum and wiki, the first run of `deploy/community-setup.sh`, the forum's legal settings and the wiki's text licence; then `COMMUNITY_OPEN` and both `OPEN` switches set to `true`. |
| **Legal checks** | A lawyer's look at the privacy notice (is the pseudonym R.P.T.P enough as the controller's name?), the reports flow, the licence and the names (trademarks); MiCA before anything has value. |

## Summary

| Site or audience | Morning, 15 Dec | Now (built and verified) | When the translations are merged *(estimate)* | Also after the owner-only launch steps *(estimate)* | Full ladder |
| --- | --- | --- | --- | --- | --- |
| **Overall, for Christmas** | **6** | **6.5** | 7 | 8 | below |
| gameoflife.digital | 7 | 7.5 | 8 | 8.5 | [ladder](#gameoflifedigital-75) |
| Seniors | 4 | 6 | 7 | 7 | [ladder](#seniors-6) |
| malign.io | 8 | 8.5 | 8.5 (Pip's places have no translation system) | 9 | [ladder](#malignio-85) |
| malign.me | 7 safety, 5 fun | 7 safety, 7 fun | 7 safety, 7 fun | 8 safety, 7 fun | [ladder](#malignme-7-safety-7-fun) |
| malign.tech | 6 | 7.5 | 7.5 | 7.5 | [ladder](#maligntech-75) |
| malign.shop | 5 | 5 | 5 | 6 | [ladder](#malignshop-5) |
| Forum and wiki | 3 | 3.5 | 3.5 | 4 (the forum can follow the launch) | [ladder](#forum-and-wiki-35) |

**Built on 15 December (ToPublish), verified with evidence:**

| What | Evidence |
| --- | --- |
| DSA reports: a report button for gallery worlds and public nicknames, receipts `R-XXXXXXXX`, hiding after 3 different reporters, the owner's decision with reasons (API only) | `public/reports.js`, `server/server.js` (`/api/reports`), `test/reports.test.js` |
| Keyboard and screen-reader play of the rounds and the questions | `public/app.js`, `public/zoomboard.js`; checks recorded in `docs/MANUAL.md` section 1 |
| *Bigger and slower* (`?slow=1`), and the Seniors path to it | `public/app.js`, `public/styles.css` (`html.slow`), `test/playground.test.js` |
| The season line on every site | `season.js` in `public/`, `crossroads/`, `playground/`; `test/season.test.js`, `test/places.test.js` |
| *Pip's twelve stations*, a sticker book for worlds; the result's streak badge removed | `public/stations.js`, `test/stations.test.js`; `public/app.js` |
| The privacy notice naming R.P.T.P and privacy@gameoflife.digital, the processors, keeping times and rights | `PRIVACY_CONTACT` in `public/config.js`, the About page in `public/app.js`, `docs/MANUAL.md` section 5 |
| Community pages say *opening soon* until the forum runs | `COMMUNITY_OPEN` and `OPEN` set to `false`; `test/community-pages.test.js`, `test/places.test.js` |
| Under 13 sent to Pip's garden, 13 to 17 to the workshop | `public/app.js`, `docs/MANUAL.md` section 4 |
| Garden: animal seeds and sticker sheet; workshop: twelve station puzzles; shop: sticker picker; journey: *Which animal comes next?*; crossroads: small-phone layout | `playground/animals.js`, `playground/stations.js`, `playground/shop.js`, `crossroads/next-animal.js`, `crossroads/crossroads.css`; `test/places.test.js` |

**In progress:** the game's 332 waiting sentences are being translated into all 34 languages, merged before the commit. Pip's places stay English: they have no translation system.

**What decides the Christmas score:** the owner-only steps. Without DNS and a server, nothing is live and the code's quality does not matter to a visitor. The forum can open later without hurting the launch, because the community pages say *opening soon*.

## gameoflife.digital: 7.5

**10 / 10 means:**
- Live over HTTPS; a game played and shared from two real phones on mobile data.
- Google sign-in, Turnstile and OpenAI each tried live and working; OpenAI's DPA accepted first.
- The privacy notice names R.P.T.P and privacy@gameoflife.digital, every processor, and the 14-day backups; the mailbox is read.
- A report button and removal for gallery drawings and public names, with a person who answers, and the maker told why (DSA Art. 17).
- WCAG 2.1 AA: keyboard play everywhere, a real screen-reader pass, contrast and target sizes checked.
- Every sentence in all 34 languages, with a test that fails on a missing one.
- No open security item: erase key hashed, wallet claim proven or dropped, ledger moved before the first signed copy.
- A way out for a forgotten PIN that the owner accepts.
- Uptime alerts and backups off the server.
- The first players' feedback answered in Alpha 0.2.

| Step | Adds | Owner | Status |
| --- | --- | --- | --- |
| Report button and removal | +0.25 | Coding agents | verified (`test/reports.test.js`) |
| Keyboard play of the rounds | +0.25, to 7.5 | Coding agents | verified (`docs/MANUAL.md` section 1) |
| Privacy notice with R.P.T.P and privacy@gameoflife.digital, processors named | (needed for going live) | Coding agents (text); mailbox (owner-only: privacy mailbox) | verified (text); blocked (mailbox) |
| Translation pass in 34 languages | +0.5, to 8 | Coding agents | in progress (merged before the commit) |
| Live with keys, two real phones | +0.5, to 8.5 | Founder (owner-only: DNS, server, phones), coding agent on hand | blocked |
| Screen-reader pass, contrast, targets | +0.5, to 9 | Coding agents, a screen-reader user (owner-only: phones) | proposed |
| Statement of reasons to the maker (Art. 17); a review page for reports | +0.25 | Coding agents, after asking the owner | proposed |
| Erase key, wallet claim, forgotten PIN | +0.25 | Coding agents; Founder decides the PIN path | proposed |
| Uptime alert, off-server backups | +0.25 | Founder, coding agents | proposed |
| Feedback answered in 0.2; seven days on the Hub | +0.25, to 10 | Founder and coding agents | proposed |

## Seniors: 6

**10 / 10 means:** a senior chooses the Seniors path and is greeted as one; the pace is calm; text and targets are large; digits can be typed on a plain number pad; every help text is in their language; three to five older adults have tried it on their own devices and the findings are fixed.

| Step | Adds | Owner | Status |
| --- | --- | --- | --- |
| Slow play | +1, to 5 | Coding agents | verified (*Bigger and slower*: `public/app.js`) |
| Large text and bigger targets, one switch | +1, to 6 | Coding agents | verified (the same switch: `public/styles.css`, `html.slow`) |
| A seniors' welcome with calm mode on (from the Seniors path, nothing kept about the person) | +1, to 7 | Coding agents | proposed (the path already turns calm mode on through `?slow=1`; the greeting is missing) |
| A plain number pad beside the drawn digits | +1, to 8 | Coding agents; ask the owner first | proposed |
| Tips, tour and little book translated | +1, to 9 | Coding agents | in progress (merged before the commit) |
| Tried by older adults on their own devices, then fixed | +1, to 10 | Founder (owner-only: phones), then coding agents | blocked |

## malign.io: 8.5

**10 / 10 means:** live over HTTPS; the season line shown; Community says *opening soon* until the forum answers; Mars, the journey and Community translated; the Seniors path reaches the seniors' welcome; the roadmap's statuses move only with evidence.

| Step | Adds | Owner | Status |
| --- | --- | --- | --- |
| Season line; *opening soon* on Community | +0.5, to 8.5 | Coding agents | verified (`test/season.test.js`, `test/places.test.js`) |
| Live over HTTPS; the slow-site check done by hand | +0.5, to 9 | Founder (owner-only: DNS, server); coding agents | blocked |
| Translations of Mars, the journey and Community | +0.5 | Coding agents (a translation system first) | proposed |
| Seniors path to the seniors' welcome; statuses moved after launch with evidence | +0.5, to 10 | Coding agents, Founder | in progress (the path to `?slow=1` is verified; the welcome and the statuses wait) |

## malign.me: 7 safety, 7 fun

**Safety 10 / 10 means:** live, with the server's headers checked on the real site (no sending allowed); tried on a real tablet with a child and a guardian; the guardian's notes translated; the owner reconfirms that kids' pages should carry the guardian's question to the adults' community (or removes those doors).

| Step | Adds (safety) | Owner | Status |
| --- | --- | --- | --- |
| Live, with the real headers checked | +1, to 8 | Founder (owner-only: DNS, server); coding agents | blocked |
| Real tablet with a child and a guardian | +1, to 9 | Founder (owner-only: phones) | blocked |
| Grown-ups' notes translated; the guardian's question reconfirmed or replaced | +1, to 10 | Coding agents; Founder decides | proposed |

**Fun 10 / 10 means:** small goals that finish on the page (stickers, challenges), simple words in the child's own language, something to take away from the screen, and evidence that children enjoy it.

| Step | Adds (fun) | Owner | Status |
| --- | --- | --- | --- |
| Zodiac stickers | +1, to 6 | Coding agents | verified (`playground/animals.js`, `test/places.test.js`) |
| Small goals that finish on the page | +1, to 7 | Coding agents | verified (twelve animal seeds and the sheet to fill, forgotten when the page closes) |
| Translations in very simple words | +1, to 8 | Coding agents (a translation system first), then native speakers | proposed |
| Soft optional sound; print-and-play paper quests | +1, to 9 | Coding agents | proposed (a picture of the garden can already be saved) |
| Tried with children, then improved | +1, to 10 | Founder (owner-only: phones), coding agents | blocked |

## malign.tech: 7.5

**10 / 10 means:** challenges and puzzles judged on the device, a pattern library, keyboard and screen-reader play of the 16 by 16 board, translations, and evidence from real teenagers.

| Step | Adds | Owner | Status |
| --- | --- | --- | --- |
| Challenges | +1, to 7 | Coding agents | verified (twelve stations: `playground/stations.js`, `test/places.test.js`) |
| Puzzles and a pattern library | +1, to 8 | Coding agents | half done, +0.5: the stations are puzzles; the pattern library is still seven patterns |
| Keyboard and screen-reader play; translations | +1, to 9 | Coding agents | proposed (the board takes arrow keys and names its squares; no real screen-reader pass; no translation system) |
| Live, tried by teenagers, then improved | +1, to 10 | Founder (owner-only: DNS, phones), coding agents | blocked |

## malign.shop: 5

**10 / 10 means:** the kids' idea box reaches a real place; the books have their text; prices, level names and what each level is are confirmed; a legal and tax review is done; an adults-only store runs on its own site; the donations line reports the trees' share in public.

The kids' sticker picker was built on 15 December (`test/places.test.js`); it makes the idea box more fun but moves no step below.

| Step | Adds | Owner | Status |
| --- | --- | --- | --- |
| Live; Discussions on, so ideas have a destination | +1, to 6 | Founder (owner-only: DNS, Discussions switch) | blocked |
| Translations; the postcard saved and posted end to end from a real phone | +1, to 7 | Coding agents; Founder (owner-only: phones) | proposed |
| Books' text; prices and levels confirmed | +1, to 8 | Founder | blocked |
| Legal and tax review | +1, to 9 | Founder with an adviser (owner-only: legal checks) | proposed |
| Adults-only store on its own site; public tree reporting | +1, to 10 | Coding agents after the review; Founder | proposed |

## Forum and wiki: 3.5

**10 / 10 means:** both run on the VPS, styled like Pip's pages, with e-mail working, legal settings and a privacy notice in place, moderators who answer flags with reasons, the Charter on the wiki matching the code, and the first poll held.

| Step | Adds | Owner | Status |
| --- | --- | --- | --- |
| GitHub Discussions on as the interim community; *opening soon* on every Community page | +1, to 4 | Founder (owner-only: Discussions switch); coding agents | half done, +0.5: *opening soon* verified (`test/community-pages.test.js`, `test/places.test.js`); Discussions blocked |
| A VPS with 4 GB or more; DNS for forum and wiki | +1, to 5 | Founder (owner-only: server, DNS) | blocked |
| SMTP with a DPA; the first run of `community-setup.sh` | +1, to 6 | Founder (owner-only: forum server), coding agent on hand | blocked |
| Theme and the wiki's Content-Security-Policy checked and fixed | +1, to 7 | Coding agents | proposed |
| Legal settings, the wiki's text licence, the forum's privacy notice | +1, to 8 | Founder (owner-only: forum server, legal checks); text by coding agents | proposed |
| Moderators and a written flag process | +1, to 9 | Founder, then the community | proposed |
| First poll held; Charter on the wiki checked against the code; MediaWiki upgrade planned | +1, to 10 | Founder, coding agents | proposed |

## How to re-score

1. After each release (0.1, 0.2, 0.3), go through each ladder and move a score only where the step is done with evidence.
2. Write the new score in the summary table and in the site's file under `sites/`.
3. Carry any step not done to the next release with an owner, as the roadmap does. Never mark unfinished work done.

R.P.T.P 🙏❤️
