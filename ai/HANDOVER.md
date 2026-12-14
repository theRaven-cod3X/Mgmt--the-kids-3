# Handover: what was done, where it stands, what is next

Commit hashes and branch names in this file refer to the earlier private archive, not to this repository.

## Timeline (all on `main`)
- **12 Dec 2026, the game:** drawing rounds with hint runs, the 32×32 board, prophecy, mosaics; animated intro, credits, Christmas page for under-16s; players on the device; gallery, invites, leaderboards; Pip's AI replies with built-in fallbacks; music made by a tiny Game of Life; 35 human languages and 4 animal ones, right-to-left layout; the AI opponent named **Beep**; deploy files (Caddy, systemd, root-only env file); licence drafts (MIT → AGPL → the owner's **AI GPL**).
- **13 Dec 2026, morning:** wallet step and disclaimer, replay, round controls, adult crypto questions, sortable leaderboard, phone polish.
- **Storage and fair play** (e772fd1): SQLite or Firestore behind one interface, deny-all rules, EU guard; game fingerprints, daily Merkle ledger, DAO with wallet signatures.
- **Server features** (5c1dd76): growing worlds, teams, player numbers, nickname gate with ChatGPT, zero-dependency Cosmos client, anchoring and cw4-group sync.
- **Client features** (22aed31): teams, zoom boards, faces, play button, help tour, the little book and roadmap.
- **Security pass** (168153f), **PWA + Tauri Android** (1795aaa), **first AI handover** (671ce75).
- **Pip the Bot, chat, inbox, arrow footer** (6d5f59e). **AI handover and review plan** (f8b4989, 23e591a).
- **Accounts and the family lock** (55733b5 in the private archive): 4-digit PIN per player, Cloudflare Turnstile bot check with *See me as an AI instead*, Google sign-in, registered-only storage. Owner chose: no fingerprinting (random ID + PIN), Turnstile, Google only, registered only. His next idea, the intro scene and fingerprint consent, is ChatGPT's first prompt: [FIRST-PROMPT.md](FIRST-PROMPT.md).
- **The public home** (13 Dec, evening; first commit of this public repository): the project moved here from the private archive. README.md is a page for kids built from the game's own drawings and screenshots; the technical manual is docs/MANUAL.md. All personal names are gone; the owner signs RTPP 🙏❤️. New in the game: Pip's friends (hero corner `#friends`, dedication), the **game bar as a music player** (wide orange *Previous level*, round play/stop, wide green *Next level* with a padlock that explains itself; *Level 1 of 3*), **Pip always white with a ring** (silver, team colour, rainbow) floating at the end corner, the **pop-up library** `public/popups.js` (tips on hover, keyboard and a held finger; guided tour; first-drawing tour; `setAside`), the **handbook** (`public/handbook.js` → little book pages `#handbook`, tips, `docs/HANDBOOK.md`), **playable gallery pictures**, **A bigger world** (any finished world, also device-only, can grow; third choice when a game starts), and the **Hostinger VPS setup** in `deploy/` (push to `main` → tests on the server → live, with rollback and nightly backups; see `deploy/HOSTINGER.md`; never run on a real server yet).
- **Questions with pictures** (14 Dec 2026): the way into a game was rebuilt around what the owner asked for: clear steps, four squares for a PIN, no *Next* or *I will share* buttons inside pages, less text on a screen, and drawings that show who is a robot and who is a person. The first screen has one solid green *New game* and names nobody; a chooser (`#who`) shows a face for every player; making a player is ten small questions with a step counter (`SIGNUP`), picture cards, four squares for the year and the PIN, and the bar's own Back and Next arrows; the opponent screen and the board lists use the same cards and arrows; `sketch()` in `public/scenes.js` holds 20 sticker drawings. The questions, the PIN dialog and their messages were translated into all 34 languages (32 sentences). Checked in Chromium with Playwright scripts kept outside the repository: 65 behaviour checks (age paths, Back across steps, PIN errors, skipping, edit pages, an older player without a PIN), a keyboard-only walk, word fit in 35 languages at 320 and 360 px, contrast by day and night, every page opened signed out and in. Not checked: a real phone, a real screen reader, Turnstile and Google sign-in switched on.

## Decisions already made (do not reopen without the owner)
- Only public nicknames go to the server/ChatGPT; private ones are checked on the device.
- If OpenAI is unreachable, the built-in rules decide (players are not blocked).
- Worlds stop at 128×128 in Alpha (`MAX_LEVEL = 2`). Team race ranks by wins.
- DAO members on chain via a **cw4-group** contract, not SDK `x/group` (licensed from v0.54). Leaver records kept only while chain sync is on.
- App ID `digital.gameoflife.violentnight` (cannot change after the first Play upload: confirm with the owner before uploading); app name *Silent Night X*.
- Pip the Bot's device name is random (`Pip #XXXX`), not a fingerprint.
- Pip the Bot is always white; his **ring** carries the look: silver (no player, no team, or Beep keeps winning), team colour (default), rainbow (just won, or mood ≥ "very happy"). He floats at the end corner (bottom right in English); the drawing tools and the gallery's play buttons keep to the start side so he never covers them.
- The game bar is a music player (back, play, forward) and the words are the owner's: *Previous level*, *Next level*; a game has three levels.
- The dedication (`PIP_FRIENDS` in `public/config.js`) names Mr. Trump and Mr. Putin as the owner asked, and the UN, EU and Czech offices by title. It is a dedication, not a political statement of the project: keep the wording neutral and do not add opinions about anyone.
- The corner has two buttons only: the gear opens the whole navigation as a bordered drawer (pages, then language, music, day and night, help, settings); Beep's face opens the player's menu under it. Drawers and cards over the page always carry a 2px border in the ink colour (dark by day, light by night).
- The first screen opens with the welcome scene (`homeScene()` in `public/scenes.js`, motion in `styles.css` under `.home-scene`): Pip flies in through the window, three hearts go to Dad, who passes one to Mom and one to the dog. The dog's bowl says Bonnie because the owner asked for it. The people are only ever "Dad" and "Mom", and the city is never named: keep it that way.
- The first screen shows one solid green *New game* and the short guides, and no player list: the owner asked that a visitor who is not signed in sees only that. Players are chosen on `#who`.
- A question's answer and its navigation are separate things: cards and squares answer, the bar's arrows move. The owner found *Next*, *I understand* and *I will share* buttons inside pages confusing.
- Open for the owner: a player whose PIN is forgotten cannot be opened or erased from inside the game. Adding *Erase this player* behind *Forgot it?* would fix that but let anyone holding the device delete a player. Not built; ask first.
- The outro of the end credits is the owner's dedication to his **2+1 family** (two grown-ups and a dog): for his wife-to-be, their dog and his dad, then for moms, dads, sisters and brothers, "but mostly, best friends". It uses the first screen's family picture, standing still with beating hearts. No names but the dog's, which is on her bowl. The private story page it comes from is not in this repository and names a city: keep that out of the game.
- Deploys are pull-based: the server fetches `main` and never lets anything from a push run as root; the tools in `deploy/` are installed by hand.

## Scorecard: 7 / 10 overall (target 10 / 10, see [REVIEW.md](REVIEW.md))
| Area | Score | Why |
| --- | --- | --- |
| Security | 7 | Strong headers, limits, server-decided games, signed DAO, deny-all Firestore. Open: moderation, erase key in plain text, unproven wallet claims, nothing tested on real services |
| Privacy and EU law | 7 | Anonymous by design, on-device data, EU storage guard, AI disclosed. Open: a contact for the privacy notice, OpenAI DPA, DSA report flow |
| Backend and reliability | 7 | Zero dependencies, about 90 tests (run `npm test`), two storage engines proven against one scenario, CPU budget. Open: no monitoring, chain/Firebase/OpenAI untested live |
| Blockchain readiness | 7 | Anchoring, cw4 sync and export written and unit-tested against vectors; off in Alpha; first real testnet run pending |
| UX and game feel | 7 | A game bar that works like a music player, one question a screen with pictures and four-square PINs on the way in, tips and a tour on every page, a handbook, faces, teams, Pip the Bot, playable gallery, growing worlds, installable and offline. Open: none of it has been tried by real players yet; floating Pip covers a corner of the page; a forgotten PIN has no way out |
| Mobile and app | 7 | PWA works offline; Tauri project and CI ready. Open: the Android build has never run |
| Accessibility | 5 | Labels and tips exist; keyboard drawing only on big boards; screen-reader play weak |
| Translations | 6 | 34 languages for the game's main path and, since 14 Dec, for every question that makes a player and the PIN dialog (words measured for fit in all of them); about 185 sentences still English everywhere: tips, tour, handbook, the profile guide, bot-check and wallet details, chat, book (`node scripts/untranslated.mjs`); no native review |

## Next steps (in order)
The ChatGPT review follows [REVIEW.md](REVIEW.md): **translations, then accessibility, then security**, then the items below.

1. Ask the owner for the privacy-notice contact: a contact or legal entity the owner chooses, never his personal name unless he says so. Add it to About and docs/MANUAL.md section 5.
2. Gallery report button + admin removal endpoint (+ test).
3. Run `.github/workflows/android.yml` once (Actions → Android → Run workflow); fix what it reports; then add the signing secrets.
4. Owner sets `OPENAI_API_KEY`/`OPENAI_MODEL` on the server; test Pip replies, nickname checks and chat for real; tune prompts.
5. Hash the player tag for erasure; decide on wallet proof for shared games.
6. Beta: testnet operator key, faucet, cw4-group contract, `CHAIN_*` settings (docs/MANUAL.md → The chain), then set `MILESTONE = 'beta'`.
7. Accessibility pass (keyboard drawing on small boards, focus after actions), then the translation pass with native speakers.
8. First real run of `deploy/HOSTINGER.md` on the owner's VPS: follow it step by step and fix what differs from "What you should see". Add the 14-day backup sentence to the in-app privacy text (About) once the server exists.
9. GitHub settings the documents rely on (owner): turn on Discussions with the Q&A, Ideas and Polls categories; turn on private vulnerability reporting (`SECURITY.md` points to it); add a root `LICENSE` file once the licence text is final; add branch rules. Then open the first polls.
