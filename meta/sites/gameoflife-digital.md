# gameoflife.digital: the Game of Life

*Last updated: 15 December 2026, afternoon (after the ToPublish work). Paths in backticks are paths in theRaven-cod3X/mgmt--the-kids-3.*

**Readiness today: 7.5 / 10** (7 at the readiness review of 15 December 2026, before the ToPublish work; see [READINESS.md](../analysis/READINESS.md#gameoflifedigital-75)). Criteria for 10 are in [READINESS.md](../analysis/READINESS.md).

## Who it is for

- **Adults, 18 and over.** The game sits beside a wallet, a coin and a DAO, so it is adults only (`MIN_AGE = 18` in `public/config.js`). Age is self-declared by birth year; the year is used once and not kept. The grown-up pages around the game (coin, DAO, Senate, patrons, books, forum, wiki, community, office, support) ask the same question first (`age-door.js`).
- **Seniors.** The crossroads sends seniors here with *Bigger and slower* switched on (`?slow=1`): see [seniors.md](seniors.md).
- **The crypto community.** Adults can explore the books, NFT information and the DAO here.
- **People who are too young** land on a Christmas page (Santa brings Pip) with a door to Pip's garden (malign.me) under 13 or Pip's workshop (malign.tech) from 13 to 17, worked out once from the year and kept in memory for that page only. Nothing sends them away by itself (`CHILD_SITE_URL` stays `null`).

## What the site does

One page app (`public/index.html` and `public/app.js`), plus three plain pages for grown-ups (`books.html`, `codes.html`, `community.html`) and a small Node server (`server/`). It installs as a web app and plays offline.

The frame never scrolls as a whole: a top bar, a bottom bar that works like a music player (orange back, round play/stop, green forward), and one screen between them. Two corner buttons hold all navigation: the gear (pages, language, music, day and night, help, settings) and Beep's face (the player's own menu).

## The pages

| Page | Address | What it does | Notes |
| --- | --- | --- | --- |
| **Home** | `#home` | A child-like animated scene (Pip flies into a flat and shares hearts with Mom, Dad and Bonnie the dog), the game's name, one green *New game* button, *How to play* in four drawn steps (draw, wake it up, prophesy, watch), two guides (*Pip's games*, *Pip's heroes*) and the season line; side by side on a wide screen. Names no player. | No bottom bar here: the green button is the one thing to do. |
| **Opening** | (first visit) | Short credits, then Pip's spaceship asks *Do you want to play with me?* in the visitor's language while the same question drifts past in the others. Then the language choice and the mantra. A returning visitor sees only the mantra (since the Going public round, 15 Dec). | 35 human languages and 4 animal ones (Meow, Woof, Hiss, Squeak). |
| **Who is playing?** | `#who` | A face for every player on this device; tap a face, then the PIN. | Several family members can share one phone. |
| **Making a player** | `#new`, `#human`, `#pin`, `#matters`, `#wallet` | Ten small questions, one a screen, answered with picture cards or four squares: who (person or family animal), birth year, colour (team), how to be remembered, nickname, person or AI (with the Cloudflare bot check where on), PIN, what matters most (optional), share it or not, how to keep the player. | Digits are drawn like a digital clock (seven bars a square) since 15 December; a hidden field still takes typed digits. |
| **Pip's games** | `#games` | States the product: one main game (the Game of Life against Beep), the same game online for registered players who share, Pip's other games (links to garden, workshop, idea box), the community (adults only), and the crypto quiz. | *Pip needs help* lives here too. |
| **Pip’s world jury** | `#jury` | After the optional adult wallet questions, predict three fictional verdicts on Pip's example or a saved solo mosaic. [How to play](../../docs/MANUAL.md#pips-world-jury). | Local practice only. No account, payment, vote or mint. |
| **Play** | `#play` | Choose the opponent (Beep, a human's board, or *A bigger world*), then three levels: draw on 8 by 8 and wake it up (a hint), draw on 16 by 16 and wake it up, then the prophecy on 32 by 32 (*Life continues* or *Life dies out*). Then the board runs and nobody can touch it. | About a minute a game. Worlds can grow to 64 by 64 and 128 by 128. |
| **Result** | (end of `#play`) | Pip's verdict (*Yes, you're right* or *No, you lose*) and his reason, written by an AI or by built-in lines, in a tone for the age group. The score against Beep, the mosaic (blue if you beat Beep, terracotta if not), the world's facts and badges (generations, ending, patterns left, *Methuselah*, *Glider on the loose* and others), the stickers this world just earned and the way to the sticker book. Watch it again, gallery, new game. | Badges and stickers belong to the world, never to the player. The ×N streak badge beside the score was removed on 15 Dec (no streaks). |
| **Pip's twelve stations** | `#stations` | A sticker book: one station per roadmap stage and its animal, a challenge for a world, a line from Pip; a sticker stays with the first world that earned it, the Pig comes with the other eleven. | On the device only; no streaks, no timers, no rewards (`public/stations.js`, `test/stations.test.js`). |
| **Report** | ⚑ on a gallery world, and beside a nickname on the leaderboard | One of six reasons, up to 300 characters, a good-faith tick, and a receipt `R-XXXXXXXX`. Three different reporters hide the item until the owner decides. | DSA Art. 16 (`public/reports.js`, `/api/reports`, `test/reports.test.js`). The maker is not told why (Art. 17, not built). |
| **Gallery** | `#gallery` | Mosaics of finished games. Every picture has a play button that runs that world inside the picture. Open one to see the drawings, the prophecy, who won; continue the world; check its fingerprint. | Public games come only from signed-in players who share. Device games stay on the device. |
| **Leaderboard** | `#leaderboard` | Four boards: *Teams* (red, green, blue), *Humans*, *The AI* (Beep's record), *The game* (stars, medal, coming soon). Players show as made-up name plus number. | A toy, not a competition: anyone can work a game out in advance. |
| **Players** | `#players`, `#you`, `#profiles` | The player's own page: nickname and colour, PIN, how they are kept, sharing switch, erase the player and every shared game. | A forgotten PIN has no way out yet. |
| **Keep your player and the crypto quiz** | `#wallet` | Three ways to keep a player: this device (default), a Google account (needed to share), a Cosmos wallet (adults only, after four careful yes / not sure / no questions). Only public addresses are read; wallets are made in a wallet app, never here. DAO join and leave by signature. | *Your crypto wallet, your funds, your fun.* |
| **The little book** | `#manual`, `#handbook`, `#roadmap` | The manual in seventeen short pages: how to play, every button, the idea, teams, worlds, faces, fair play, the DAO, privacy, the road ahead. | The handbook pages are part of the translation pass in progress. |
| **About** | `#about` | What the game keeps and never sees, in plain words: the controller **R.P.T.P** and **privacy@gameoflife.digital** (`PRIVACY_CONTACT`), the processors (Hostinger, Google, Cloudflare, OpenAI with SCCs, the forum's e-mail provider), how long things are kept, the rights and the Czech authority; the report receipts sent from this device and *What was decided?*; the licence. | The mailbox must be created by the owner before launch. |
| **Pip's heroes** | `#friends`, `#hero` | The dedication and the goal: seven heroes, a heart for each, *Reached: 0 of 6*. Then *who is your hero, and why?* (kept on the device). | No photos, no likenesses, no opinions. |
| **Inbox and Pip the Bot** | `#inbox`, floating Pip | Chat with Pip (an AI, and it says so); notes from Pip at moments that matter. Kept on the device. | Distress and unkind messages are answered on the device and never reach the AI. |
| **Invite** | `#invite` | A link and its QR code, drawn on the device. | Nothing is sent to make it. |
| **Donate** | `#donate` | Adults can share an idea or play with someone. The Hostinger referral is disabled. Other gifts are planned, with 20% for trees and 80% for the founder. | Nobody under 18 is asked for money. |
| **Credits and finale** | `#credits`, `#finale` | The closing film includes a family dedication and a card for Pip’s heroes. | |
| **Under-18 page** | `#pip` | Santa flies Pip down to Earth, with a door to Pip's garden (under 13) or workshop (13 to 17). Nothing about the child is sent. | Opened again later, it shows both doors. |
| **Settings: Bigger and slower** | gear → Settings, or `?slow=1` | Bigger words, squares and buttons; worlds two and a half times slower; calm mode. Kept on the device. | The Seniors path on Mars links here. |
| **Community** | `/community.html` | Two cards: the forum and the guide (the wiki with the Charter). Adults only. | *Opening soon* while `COMMUNITY_OPEN` is `false`, no link (`test/community-pages.test.js`). |
| **The books** | `/books.html` | One card per book (*Gaia's book*, *Tayo's book*), each with its own address, the print qualities and their prices, and the 99 signed copies. | The books' text is not here yet: each card says it comes soon. |
| **Codes** | `/codes.html` | For grown-ups. Makes a QR code for a printed copy: which book (from the catalogue, never a typed title), a typed place, a print quality and the price it sets; saves it as PNG or SVG; reads a scanned code back and checks a signed book's signature. | Not linked from the game, `noindex`, nothing sent, nothing bought. English only. |

## The user journey

1. A visitor arrives from the crossroads, a shared link or a QR code. First visit: credits, Pip's spaceship, the language.
2. *New game*: ten small questions make a player. Under-18s stop at the birth year and get Santa's page.
3. The first game: draw, wake it up, draw bigger, wake it up, prophesy, watch. A four-card tour runs once on the first drawing.
4. The result: Pip's verdict, the mosaic, the world's facts. The player can watch it again, grow the world, or play again.
5. To play against the world's boards or appear in the gallery, the player signs in with Google and ticks sharing.
6. Adults who want more: the crypto quiz, a wallet, joining the DAO; the books and codes; the community.

## Current state

| Area | State |
| --- | --- |
| Game, players, gallery, leaderboards, worlds that grow, Pip the Bot, inbox, invite, heroes, credits | Built and checked here (Chromium, Playwright scripts, unit tests). Never used by real players. |
| Server | Zero dependencies; 279 tests (278 pass, one skipped without `sqlite3`); strict type check; a security review with every launch finding fixed except the signed-books ledger location (needed before the first signed book, not the launch). |
| Live site | **Not live.** The domain registration, DNS and the first server run are owner steps that have not happened yet. |
| Outside services | Google sign-in, Turnstile, OpenAI, Firestore, the Cosmos chain and Keplr have never been tried for real. |
| Android app | The Tauri project and workflow exist; the build has never run. |
| Translations | 34 languages for the main path and the questions. The 332 sentences still waiting (tips, tour, handbook, chat, reports, stations, newer pages) are being translated into all 34 languages: in progress, merged before the commit. AI-written; no native-speaker review. |
| Accessibility | Every board, round and question works with the keyboard alone; every square has a name; one polite live region reads a running world (`public/app.js`, `public/zoomboard.js`; checks recorded in `docs/MANUAL.md` section 1). *Bigger and slower* for seniors. Never tried with a real screen reader. |

**Built on 15 December (ToPublish), verified with evidence:** the report button and the owner's review (`public/reports.js`, `test/reports.test.js`); keyboard and screen-reader play (`public/app.js`, `docs/MANUAL.md`); *Bigger and slower* (`public/styles.css`, the Seniors path in `test/playground.test.js`); the season line (`public/season.js`, `test/season.test.js`); *Pip's twelve stations* (`public/stations.js`, `test/stations.test.js`); the privacy notice naming R.P.T.P and privacy@gameoflife.digital with every processor (`public/config.js`, `public/app.js`); the Community card's *opening soon* (`test/community-pages.test.js`); the doors to Pip's places for under-18s (`public/app.js`). The streak badge was removed from the result.

**In progress:** the translation pass of the 332 waiting sentences, merged before the commit.

## Scores

| Measure | Score | Source |
| --- | --- | --- |
| This site, for Christmas | 7.5 / 10 (8 once the translations are merged) | [READINESS.md](../analysis/READINESS.md), re-scored after the ToPublish work |
| Security | 7 | `ai/HANDOVER.md` scorecard |
| Privacy and EU law | 8 (was 7: contact, processors and DSA reports in the code) | same |
| UX and game feel | 7 | same |
| Accessibility | 7 (was 5: keyboard and screen-reader play, *Bigger and slower*) | same |
| Translations | 6 (the pass is in progress) | same |
| The makers' own star rating | 3 of 5 | `GAME_STARS` in `public/config.js` |

## What is left

**Before 25 December (Alpha 0.1):**
- Owner (owner-only): finish the domain registration, point DNS at the VPS, run the setup, put the Google, Turnstile and OpenAI keys on the server, create the privacy@gameoflife.digital mailbox, keep an `ADMIN_TOKEN` of 24+ characters in `/etc/game/game.env`, accept OpenAI's DPA with SCCs before setting `OPENAI_API_KEY`, deploy the Firestore index if Firestore is used, switch on GitHub Discussions, try two real phones.
- Coding agents: merge the translation pass (in progress). Done on 15 Dec: DSA report button and removal, keyboard play, privacy notice text, *opening soon* for community links, the doors for under-18s.

**Before 6 February (official Alpha 0.3):**
- The DSA statement of reasons to the maker of a hidden world or nickname (Art. 17; ask the owner first); a small review page for reports (today API-only).
- Native-speaker review of the translations where possible.
- Screen-reader pass; contrast and target sizes to WCAG 2.1 AA.
- A forgotten-PIN path (owner to decide; ask first).
- Hash the erase key; drop or prove the wallet address on shared games; a per-visitor daily chat limit.
- Uptime alerts and off-server backups.
- A little ATOM in the operator wallet (owner); seven days of fingerprints on the Hub.

**Later:** native Google sign-in in the Android app, the first Android build, rules for the medal, a minimum drawing size and rewards for hard calls, the books' text (owner), the store (after a legal and tax review).

R.P.T.P 🙏❤️
