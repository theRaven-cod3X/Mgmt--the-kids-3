# Architecture

## Layout
```
public/            the game as the browser loads it (also bundled into the Android app)
  index.html       one page; app.js does the rest
  app.js           every view (hash routes), the two bars, rounds, Pip the Bot, chat, inbox
  life.js          rules of Life at any board size + colours, mosaics, continued worlds (shared with the server)
  config.js        settings: sites, credits, ages, AI name, teams, MILESTONE, IN_APP/API_URL
  i18n.js          35 human languages (+4 animal ones), English sentence = key, missing → English
  store.js         players on the device      inbox.js   Pip messages on the device
  nickname.js      kind-nickname and chat-text rules (shared with the server)
  zoomboard.js     canvas boards for big worlds (same-size squares, pinch/zoom/draw)
  faces.js         score faces 😭…🤩 with the angel alien in the middle
  popups.js        the pop-up library: tips (hover, keyboard, held finger), guided tour, say(), setAside(), placeNear()
  handbook.js      every button and what it does: feeds the tips, the book's handbook pages and docs/HANDBOOK.md
  book.js          the little book, with the handbook pages and the roadmap (#manual, #handbook, #roadmap)
  security.js      the player's PIN (PBKDF2), loaders for Turnstile and Google sign-in
  platform.js      install prompt, service worker registration, in-app link handling
  sw.js            offline: network first, last copy when offline, never caches /api
  pip-chat.js      Pip's built-in chat answers     pip-lines.js  Pip's built-in game lines
  scenes.js        Pip, planet, spaceship, Christmas scene, the home scene, and sketch(name): sticker drawings for choices     snakes.js  the logo
  wallet.js        Keplr/Leap public address + ADR-036 signing     bech32.js  Cosmos addresses
  sound.js         beeps and music from a tiny Game of Life     gate.js  age check
server/
  server.js        site + API on 127.0.0.1 (Caddy in front), limits, headers, CORS for the app
  pip.js           OpenAI: Pip's game reply, and Pip the Bot chat (moderation first)
  nickname.js      nickname gate: rules → ChatGPT → HMAC approval token
  auth.js          Turnstile check, signed verdicts, Google ID-token check, accounts and sessions
  dao.js           game fingerprints (v1/v2), Merkle ledger, ADR-036 verify, anchor memo
  chain.js         Cosmos link: anchor closed days, sync DAO to a cw4-group contract (CHAIN_ENABLED=1)
  cosmos/          zero-dependency client: BIP39/BIP32 keys, protobuf Tx, REST
  storage/         sqlite.js | firestore.js behind one interface; index.js picks and enforces EU location
  firestore-rest.js  Firestore REST with a service-account JWT
firebase/          deny-all rules, indexes          deploy/  Caddyfile, systemd unit, game.env.example
src-tauri/         Tauri 2 Android/desktop shell (Rust lib + mobile entry point, opener plugin only)
scripts/           android-signing.mjs · handbook.mjs (writes docs/HANDBOOK.md) · untranslated.mjs (sentences waiting for a translation)
.github/workflows/ android.yml (APK/AAB build) · test.yml (npm test on every push and pull request)
docs/              MANUAL.md (grown-ups) · HANDBOOK.md (every button; generated) · images/ (drawings and screenshots for the README)
test/              node --test suites (rules, API, storage, DAO, chain, pop-ups and handbook, deploy scripts)   ai/  this handover
```

## Main flows
- **Starting:** `#home` shows one solid green *New game* and no player names (`newGame()`): no players on the device → `#new`; otherwise `#who`, the chooser (`pages.who()`, a face per player from `faceOf()`), then the PIN dialog (`unlock()`, four squares, checks itself at the fourth digit) and `enterAs()`.
- **New player: ten questions, one a screen** (`SIGNUP` in `app.js`). `#new` holds the first five as sub-steps of one `draft` object (who → born → colour → remember → name); the player is made at the fifth (`makePlayer()`), or as a nameless under-16 at the second (`tooYoung()`). Then `#human` (person or AI; Turnstile where on) → `#pin` (typed twice, auto-advance) → `#matters` (pick up to three, then a share-or-keep sub-step, `answer`) → `#wallet` (keep your player: three unfolding cards) → play. `signingUp(p)` says a player is still being made and `onward(p)` names the first step still missing, so a half-made or older player is asked only for that. The same pages without the step counter are the edit pages opened from `#players`.
- **The pieces of a question** (top of `app.js`): `question()` (frame: `stepHead()` with *Step n of m*, segments and Cancel; drawing; h1; body), `pickGroup()`/`pickCard()` (picture cards; one answer gets a tick, `max > 1` numbers them 1, 2, 3), `digitBoxes()` (one real input laid unseen over four squares), `stepBar()` (the bar's arrows: orange Back, green Next, `locked` reason, optional Skip). A page that changes its answer calls `stepBar()` again and `chrome(shown)`; `shown` is the page on screen, which a guard may make different from the address. `turnPage()` draws a page, scrolls to its top and focuses its `[data-first]` field.
- **Registered-only:** `POST /api/mosaics`, DAO joins and player numbers need `Authorization: Bearer <session>` (production); the account's tag and number are used, not the browser's.
- **A game:** draw small → wake it (hint) → draw big → wake it → prophecy → the board runs → result. If the player shares, `POST /api/mosaics`; the server replays it, stores it, computes its fingerprint, may ask OpenAI for Pip's words.
- **Continued world:** gallery game → *Continue this world*, or *A bigger world* on the opponent screen (`pickWorld()`) → level+1: board, drawings and generation cap double (32 → 64 → 128, `MAX_LEVEL = 2`). Parent end state fills the top-left quarter. Works for device-only games too: `endOf()` replays the parent on the device when the server has no `end` (`deviceGame()`, `anyGame()`, `growWorld()`); such a child cannot be shared, because the server cannot verify its parent.
- **The game bar** (`drawScreen`, `resultBar`, `arrow()`, `playPad()`): back (orange) | round play/stop/pause | forward (green). One green thing at a time; a forward arrow that is not ready is `locked` (padlock, `aria-disabled`, explains itself through `say()`). `chrome()` lays the bar out with arrows on any page that sets one (rounds, the book, every question, the chooser, the credits) and hides it on `#home`; labels were measured in all languages with a Playwright script.
- **Pop-ups:** `data-tip` on any element → tip; `runTour(route, { brief })` builds the steps; `firstTour()` runs the brief tour on a player's first drawing (`gol.toured`); `scene(node, open)` raises the full-screen scenes and puts the page aside.
- **Gallery tiles** (`galleryTile()`): the picture opens the game, the round button plays the world in the picture's own canvas (one at a time, `tileTimer`).
- **Teams:** red/green/blue per player; wins against Beep count per team (`/api/world`).
- **Player numbers:** `POST /api/player-ids` before registering → `0_483268`; bound to the first tag that uses it; leaderboard shows `name_number`.
- **Nicknames:** device rules → `POST /api/nickname/check` for public ones → signed token sent with games.
- **Pip the Bot:** Pip is always white; his ring is silver / team colour / rainbow (`pipLook()`, `.pip-ring`); he floats at the end corner above the bar; chat thread in `localStorage` (`gol.inbox`); `POST /api/pip/chat` with last 12 messages → rules → OpenAI moderation → chat model → reply; nothing stored.
- **Fair play:** fingerprint per game → daily Merkle root `/api/ledger/:day` → proof `/api/ledger/proof/:id` → *Check this game* replays in the browser. With the chain on, closed days are anchored in a tx memo.
- **DAO:** challenge → wallet `signArbitrary` → `PUT/DELETE /api/dao/profiles/:address`; export `/api/dao/export?format=cw4` for relaunch on any Cosmos chain.
- **App:** Tauri carries `public/`; `IN_APP` switches the API to `https://gameoflife.digital/api`; server CORS allows only the app origins.

## Settings
All in `../docs/MANUAL.md` → Settings and `deploy/game.env.example`: storage (`STORAGE`, `SQLITE_PATH`, Firebase vars, `FIRESTORE_ALLOW_LOCATION`), OpenAI (`OPENAI_API_KEY`, `OPENAI_MODEL`, `PIP_DAILY_CAP`, `PIP_CHAT_DAILY_CAP`, `NICKNAME_DAILY_CAP`, `NICKNAME_SECRET`), admin (`ADMIN_TOKEN` ≥ 24 chars), DAO (`DAO_PREFIXES`, `DAO_CW4_CONTRACT`), chain (`CHAIN_*`), proxy (`TRUST_PROXY`, `PORT`).

## Testing
- `npm test`: rules, server API, storage on SQLite / in-memory Firestore / Firestore over HTTP, DAO, chain client (BIP32 vectors, protobuf bytes), nicknames, worlds, security limits, chat.
- UI: check in a phone-sized Chromium (Playwright is available in cloud sessions): day and night, an RTL language (ar), Czech. Earlier sessions used scripts that seeded `localStorage` (`gol.profiles`, `gol.credits`, `gol.lang`, `gol.toured`) and hid the `#intro` overlay before clicking.
