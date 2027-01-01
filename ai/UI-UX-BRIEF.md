# UI and UX brief for the polishing agent

Written by Claude on 16 December 2026 at the owner's request, for the next agent who polishes the look and the
journeys of PIP the Bot LLM. It is meant to be enough on its own: read it top to bottom before you open a file. Every
fact here comes from this repository; where a file says more, the file wins. The owner signs as **R.P.T.P 🙏❤️**.
Never write, guess or ask for the owner's real name, e-mail or birth year, and never ask for passwords, keys or seed
words.

---

## 0. The project in one paragraph

**PIP the Bot LLM** (on Google Play: *PIP the Bot LLM*) is a Conway's Game of Life prediction game: you draw a tiny world,
prophesy whether life goes on or dies out, and play against **Beep**, the game's AI. Around it are a DAO with its own
coin (the dukát) for adults, and **Pip's places** for every age: a garden for kids, a workshop for teenagers, a shop
where kids bring ideas and never money, and Mars, the crossroads where everyone starts. **Pip** is a little white ghost
from Mars who flew his saucer to Earth to play with us and hovers just above it, unable to land on his own
(`docs/PIP.md`). Live since 15 December 2026 on one Hostinger VPS. Alpha 0.1 is dated Christmas 2026.

---

## 1. Repositories

There is **one repository** for all of the code and every site: **`theRaven-cod3X/Mgmt--the-kids-3`** on GitHub
(public, branch `main`; GitHub also accepts the spelling `mgmt--the-kids-3`). Every domain in section 2 is served from
this one repository by one Caddy on one VPS (`deploy/setup.py`, `deploy/hosting.json`, `meta/hosting/README.md`).

What the documents mention besides it, said plainly:

| Name | What it is | Can you reach it? |
| --- | --- | --- |
| `theRaven-cod3X/Mgmt--the-kids-3` | Everything: the game, the server, Pip's four sites, the shop, the forum and wiki set-up, the docs, the Android shell (`src-tauri/`) | Yes. Work here. |
| The earlier **private archive** | Where the project lived before 13 Dec 2026. Commit hashes in `ai/HANDOVER.md` point there (their first lines say so). | No. Its name is not written in this repository; do not look for it. |
| The owner's **other pages** | Pages that live as pages in Claude and have no repository (the private log, entry 49). | No. Not your concern. |
| `cosmos/interchain-security`, `CosmWasm/cw-plus`, `verana-labs/verana-node` | Outside projects the chain docs refer to (`docs/CHAIN.md`); built upon, never forked | Not ours. Do not edit. |

`meta/future-project-x/README.md` says it is kept "in every repository of the project": today that is this one.

Inside the repository, the parts a UI agent touches:

| Folder | Serves | Notes |
| --- | --- | --- |
| `public/` | gameoflife.digital: the game (`index.html`, `app.js`, `styles.css`, `scenes.js`), books, codes, community, forum and guide demos, patrons | Translated into 34 languages besides English (`public/i18n.js`) |
| `crossroads/` | malign.io: Mars, Pip's map, Pip's journey (roadmap), heroes, muses, the music page, community | English only, keeps and sends nothing |
| `playground/` | malign.me (garden), malign.tech (workshop), malign.shop and `shop.*` (shop), the talk corners | English only, keeps and sends nothing (the garden's *Keep this world* is the one exception) |
| `scripts/` | Generators: `heroes.mjs` (hero and muse pages), `community-demo.mjs` (forum rooms, guide tables, patron pages, every `<details class="views">`), `roadmap.mjs`, `handbook.mjs`, `wolf.mjs` | Generated pages are never edited by hand |
| `deploy/forum-theme/`, `deploy/wiki/` | The hand-drawn look of the forum and the wiki | Never run on a real Discourse or MediaWiki yet |
| `brand/` | The wolf (R.P.T.P's mark, drawn in cells), the raven, the dukát | Written by scripts; never redraw by hand |

---

## 2. Domains and subdomains

Five domains, one VPS (`meta/hosting/README.md`, `deploy/hosting.json`). Each site's own page in `meta/sites/` tells its
pages, journeys and readiness.

| Address | Who it is for | Role | Served from |
| --- | --- | --- | --- |
| **malign.io**, www. | Everyone | **Mars, the crossroads.** Three dotted flight paths to Earth: Kids, Teens, Adults. Also Pip's map (`map.html`, one island per age), Pip's journey (`roadmap.html`), Pip's heroes (`heroes.html`, `hero-*.html`), the music page (`music.html`, Saul's shrine), community | `crossroads/` |
| **malign.me**, www. | Kids under 13 | **One shared world**, the same game as every other age (`shared-world.js`), over the whole screen, then Pip's games. **Pip's garden** (served at `malign.tech/garden/`; malign.me forwards) opens from the *Game menu*: plant seeds and animals, watch them grow in steps (up to 6, 12, 24, 48 and 96 generations as the board doubles), keep a world on the device, play with friends by turns. Kids' talk corner: `kids-talk.html`. For every age, in their own folder: the muses (`/makers/muses.html`, `/makers/muse-*.html`), Pip's passport, the music, the artists and the heroes (`/makers/passport.html` and so on; malign.io forwards), and `/author`, which forwards to the author's letter | `playground/kids.html`; the makers' pages from `crossroads/` |
| **malign.tech**, www. | Teenagers 13 to 17 | **One shared world** over the whole screen, then Pip's games. **Pip's workshop** opens from the *Game menu*: a 16 by 16 board, prophecy on the device, twelve station puzzles, *Look inside* the code. Teens' talk corner: `teens-talk.html` | `playground/teens.html` |
| **malign.shop**, www. | The shop's door | *I'm a kid* / *I'm a grown-up* | `playground/shop.html` |
| shop.malign.me, shop.malign.tech | Kids, teens | The shop with the **idea box only**: a postcard on the device, no price, no money word, no link to adults | `playground/shop.html` |
| **gameoflife.digital**, www. | Adults 18+ | **The game** against Beep, the gallery, players, wallet and DAO, the little book, books, codes, community, forum and guide demos (`forum.html`, `wiki.html`), the 17 patrons (`patrons.html`, `patron-*.html`) | Node server, `public/` |
| seniors.gameoflife.digital | Old name | Forwards to `gameoflife.digital` | Caddy |
| shop.gameoflife.digital | Adults | The shop, grown-ups' shelf only | `playground/shop.html` |
| forum.gameoflife.digital | Adults (anyone may read) | Discourse, sign-in through the game; a room for each Senate field | Docker, not running yet |
| wiki.gameoflife.digital | Adults (anyone may read) | MediaWiki: the Charter and the guide | Not running yet |
| kids. / teens. / adults. / seniors. on malign.io and malign.shop | Short names | Forward to that age's own site. **No kid's or teen's name ever forwards to the adults' site.** | Caddy |

### How they link, and how the age view travels

- **Mars is the only door to the grown-ups.** From any of Pip's pages, *Adults* leads to
  `malign.io/#adults`, `#adults-talk`, `#adults-shop` and so on. Mars lights that path and Pip waits on it,
  aimed at the matching page (`AIMS` in `crossroads/crossroads.js`); **nothing flies until a grown-up taps it**. On a
  kids' or teens' page those two ages wear a padlock 🔒.
- **The shell** (`crossroads/shell.js`, copied byte for byte to `playground/shell.js`; a test checks they match) builds
  on every one of Pip's pages: the top bar (ring logo, *PIP the Bot LLM*, where you are, *Who's flying?*), the wave, and
  the bottom bar as a flight map with Pip's ship on your stop. It must **never contain "gameoflife.digital"**.
- **The view drawer** in every bottom bar lists the four ages (kids, teens, young adults 18 to 24, adults 25 and over), each saying where it leads from here. `MATCH` sends
  each age to the matching page: talk corner to talk corner, shop to that age's shop, a map island to the other island,
  elsewhere that age's home.
- **The view travels in the address only**: `#landed-<n>-<age>` after a flight, `#view-<age>` on a link, `map.html#kids`
  for an island. It is read once and taken off. A child who wanders onto the map, the journey or the muses stays in the
  kids' view, with the grown-ups' doors locked. Nothing is stored.
- **The game site** (`forum.html`, `wiki.html`, `patrons.html`, `patron-*.html`, `community.html`, `books.html`) has
  the same switch as a plain `<details class="views">` (`public/views.css`) with no script, written by
  `node scripts/community-demo.mjs`.
- **Inside the game**, the gear menu has *Who is playing?*: Kids and Teens open malign.me and malign.tech.
  *Bigger and slower* is a setting for anyone, not an age. Under-18s who reach the game land on the Christmas page (Santa brings Pip) with a door
  to the garden (under 13) or the workshop (13 to 17).
- **Allowed outside links** on Pip's sites are the `ALLOWED` list in `test/playground.test.js`. A new absolute link
  fails the test until it is added there, and a kids' or teens' page may never get one to the game site.

---

## 3. The age rules

| Age | Where | What they can do | What never happens |
| --- | --- | --- | --- |
| **Kids** (under 13) | malign.me, shop.malign.me, `kids-talk.html` | Play the garden, keep a world on this device only when they tap *Keep this world*, make a postcard for a grown-up, read their talk corner | No account, no name, no profile, nothing sent, no price or money word, no link to the adults' game or the roadmap, never post in the forum |
| **Teens** (13 to 17) | malign.tech, shop.malign.tech, `teens-talk.html` | The workshop, station puzzles, *Look inside* the code, ideas on a postcard | Same as kids: nothing collected, nothing sent, no money, no link to the adults' game, forum read-only |
| **Adults** (18+) | gameoflife.digital, forum, wiki, shop's grown-ups' shelf | The game, the gallery, registering, the wallet and DAO, the forum | Crypto only after a longer question flow; never a private key anywhere |

Rules to hold in every design (from `ai/RULES.md` and `AGENTS.md`):

- **Kids and teens collect nothing.** Pip's sites have no `localStorage`, cookies, `fetch` or outside scripts, and the
  server sends `connect-src 'none'`. The only exception is `playground/garden-saves.js`, after the child taps *Keep this
  world*, and *Forget* removes it.
- **Never link the kids' or teens' pages to the adults' game, and never name it there**, except through the Mars path
  that waits for a tap.
- **The forum is read-only for kids and teens.** They have Pip's talk corners instead. The kids' Community page puts
  the grown-ups' doors behind a guardian's question (a speed bump, not age verification; say so, never claim more).
- **Never ask anyone under 18 for money or details.** Only the adults' list in `pip-help.js` has a donation.
- **Games, not traps.** No streaks, no timers that pressure, no rewards for coming back, no nagging, nothing that makes
  leaving harder than staying (DSA Art. 25). Badges and stickers belong to worlds, never to people.

---

## 4. The design language

> **Since 1 January 2027 the look of Pip's sites is in [`docs/DESIGN.md`](../docs/DESIGN.md)**: shelves, colours by name, shape,
> letters and space. Where this section says something else about them, that file wins. The characters, the button language,
> the emblems and the accessibility rules below still hold.

### Characters

- **Pip** is always **white**; only his **ring** changes (silver, the team colour, a rainbow). He floats in a corner of
  every page in his saucer with a glass dome, at the roadmap station the project is at (`STATION` in `pip-help.js`).
  He is kind, curious, a bit chaotic, honest about his ups and downs. When he speaks through ChatGPT he says he is an AI.
- **Beep** is the game's AI opponent: a robot. **A robot always means an AI**, anywhere in the UI.
- **The Raven** is the owner's voice in the mythic letters (to Odin, Gaia and the patrons). **The wolf**, drawn in
  cells by `scripts/wolf.mjs`, is R.P.T.P's mark in the footers.

### Colours (the game's own, `public/styles.css`; Pip's sites copy them in `playground.css` and `shell.css`)

| Token | Day | Night | Meaning |
| --- | --- | --- | --- |
| marble | `#FFF6E6` | `#131A45` | Page |
| sand | `#FFE9CC` | `#28326E` | Panels, empty cells |
| ink | `#35173F` | `#F4F1FF` | Text, outlines |
| soft | `#634A62` | `#C6CDF0` | Secondary text |
| sea | `#8A2F5C` | `#C3B1FF` | Links, focus ring |
| gold | `#E39B1C` | `#FFCC73` | Highlights, the view switch button |
| go | `#1F7A45` (edge `#14532F`) | `#79E8BE` | Continue, good |
| busy | `#A35400` | `#FFCC73` | In progress, neutral |
| wine / clay | `#7A1F3D` (edge `#4A0E22`), clay `#B5462F` | `#F08A72` | Cancel, end, leave |
| Mars sky | `#131A45` to `#1C2558` | | The crossroads is always night |

**The owner's button language (14 Dec):** continue is a **bold solid green**; cancel, end or leave is a **wine
background, dark red border, white text**. Green means continue or good, orange in progress or neutral, red cancel or
evil. **Only one thing is green at a time.** Multi-pick questions: at most three picks, first green, second orange,
third red. The game bar is a music player: wide orange *Previous* on the left, the round play/stop in the middle,
wide green *Next* on the right, and a locked arrow says what it waits for.

### Type, spacing, shape

- Headings: **Fredoka** 600, falling back to `ui-rounded`, Arial Rounded, system-ui. Body: **Nunito**, 17 to 18 px,
  line height 1.4 to 1.5. The fonts are only named, never downloaded: no Google Fonts, no CDN.
- Pages are narrow and centred: 560 px on Mars, 620 px in the garden and the shop, 980 px in the workshop. Padding
  `clamp(14px, 4vw, 28px)` and the safe-area insets.
- Hand-drawn look: 2 to 3 px ink borders, rounded corners (12 to 20 px, pills at 999 px), a hard offset shadow under
  buttons (`0 4px 0` ink). Top bar 92 px, bottom bar 78 px (`--vn-top`, `--vn-hud`).
- Touch targets at least 44 px (most are already; the view switch button is 48 px).

### Screens and motion

- **The frame never scrolls as a whole** in the game: two bars that stay, one screen (`#view`) between them. Long
  pages remember their place.
- **A turn has a direction.** `turnPage()` with `head('back' | 'forward' | 'jump')`: a slide in the direction of
  travel, a fade for a jump, **never longer than a quarter of a second**. On Pip's sites the heroes, muses and patrons
  turn like a book with the arrow keys or a swipe (`shell.js`, `public/turn.js`), mirrored in right-to-left languages.
- **From page to page on one site** the bars stay and the page between them melts into the next in .2 s (`@view-transition` in
  `scripts/lands.css`, which writes it to every site). Two things on one page must never share a `view-transition-name`, and a
  stylesheet a script adds must wait for the first picture (`snowfall` in `shell.js`): either one calls the change off.
- **One question a screen, and choosing is not going.** Answers are picture cards or four squares; going on is only
  ever the bar's arrows. Never put a *Next* or *Continue* button inside a page again.
- **Calm mode.** Everything honours `prefers-reduced-motion`: no opening, no flight (the link just opens), no rolling
  credits (the credits become a page to scroll).

### The openings and the credits

- Every one of Pip's sites opens with a title card: **"R.P.T.P presents · PIP the Bot LLM · the place"**, with Pip's ship.
  A tap ends it. After a flight between places, a short **landing card** shows the trip instead (`#landed-<n>`).
  Nothing remembers whether the opening was seen, so it plays on every direct visit (a reading of Claude's that the
  owner may change).
- 🎬 **Credits** roll the game's own credits: who presents it, who made it, the AI helpers by name, the muses, and a
  scene after the credits. Pointing at or focusing the roll pauses it.
- The game's own opening: short credits, then Pip's ship asks *Do you want to play with me?* in the visitor's language
  while the same question drifts past in the others.

### Trails, routes and page turning

- The **bottom bar is a flight map**: Pip's places are stops on a dotted route, his ship sits on your stop. Pages that
  are not a stop (heroes, muses, music) get one just after the map.
- **Crumbs** on every page under another (Mars › The muses › Odin), **Back one step up**, a **skip link** to the
  content, and the book-like turning above.

### Emblems drawn in living cells

- Every hero, muse and the shrine is a **symbol drawn in square cells** on a 16 by 16 grid that comes alive cell by cell
  (Tesla's bolt, a rocket, the flags, our one planet for the UN, twelve gold stars for the EU, a note in a shrine for
  Saul, a glider for Conway, a raven under the moon for Odin, a red tulip for Slovácko, an open book for Tayo). The
  grids live in `crossroads/heroes.js` and `muses.js`; the palette is `INK` there.
- **Never a photograph or a drawn likeness of a real person.** A symbol or a flag emoji only. Never translate a
  person's name; name an office by its title.
- Never use the words **Olympic, Olympiad, torch, flame or rings** (protected by law), in text, alt text or file names.

### Accessibility (the European Accessibility Act)

- Every control is a real button or link, works with the **keyboard alone**, and has a **visible focus ring** (3 px sea
  blue) and a `data-tip` in the game (with a line in `public/handbook.js`, then `node scripts/handbook.mjs`).
- Every board square has a name a **screen reader** reads (*Row 3, column 5, alive*). A running board speaks only
  through the one polite live region (`#announce`), at most every three seconds; Pip in the garden speaks only when
  something changes. When a page is drawn again, focus stays on the same control.
- **Contrast** by day and by night at WCAG AA; check both themes.
- **Reduced motion** as above, and *Bigger and slower* (`?slow=1`) stays one switch.
- Nobody has played with a real screen reader yet: **never claim conformance** until someone has.

### Languages

- **Flags:** every top bar shows the flag of the language in use (`public/flags.js`, copied by `scripts/shared-world.mjs`).
- **Drawing (`public/board-tools.js`).** Every board draws the same way: hold and drag with the pencil, erase, undo, drag a piece onto the board, pinch to zoom. A piece can always be tapped instead, and every tool is a button, so nothing needs dragging. Use these functions for a new board; do not write another set of pointer rules.
  In a list the language's own name always stands beside its flag. On Pip's other sites the choice is kept only in that
  browser (`pip.language`) and only after a tap.
- The game (gameoflife.digital) speaks **English and 34 other languages** (35 human languages, plus four animal ones:
  Meow, Woof, Hiss, Squeak), with right-to-left layout. Every new English sentence in the game goes into all 34 in
  `public/i18n.js`; `node scripts/untranslated.mjs` must say **0 waiting**. Check that words fit at 320 and 360 px.
- **Pip's sites are English only** today. Do not add a translation system there without the owner.

---

## 5. The dedications: heroes, muses, patrons, and Saul

These pages are the heart of the project. **The unsung heroes, the muses and the patrons are Pip's idols**: the ones he
looks up to on his way to Earth. Keep their spirit and their wording; polish how they look and move, not what they say.

- **The music page is a shrine to Saul**, the owner's favourite Slovak artist and the muse of the music
  (`malign.io/music.html`; `SAUL` in `crossroads/heroes.js`). It carries *The muse: Saul*, *Slovak artist*, a note of
  music in a little shrine drawn in cells, the dedication, and the heroes' note that nobody named takes part. Five tunes
  are played by Game of Life boards, no sound files; the first is *For Saul* ("A heart of cells, and the Slovak soul").
  A *Memes, coming soon* place waits. **The owner will send a YouTube playlist: add it as plain links only when it is
  sent; never fetch or guess it.**
- **Pip's heroes, the goal** (`heroes.html`, one page each, from `crossroads/heroes.js` = the game's `PIP_FRIENDS`, a
  test keeps them equal): Nikola Tesla (in memory), Mr. Elon Musk, Mr. Volodymyr Zelenskyy, Mr. Donald Trump, the
  Secretary-General of the United Nations, the leaders of the European Union, the President of the Czech Republic.
  **A dedication and a goal, never an endorsement.** Name and office only. Keep the sentences word for word:
  *"This game is made to reach them. Pip keeps a heart for each one."* and *"A dedication from the maker of the game.
  Nobody named here takes part in it or stands behind it."* A heart on its way is orange; *Reached: 0 of 6* is the
  owner's to raise (`reached: true`), never yours. Keep the list exactly as the owner gave it.
- **The muses** (`malign.me/makers/muses.html`, `muse-*.html`, from `crossroads/muses.js`): Saul (the music page), John Conway, The
  Ghost, The Mentalist, Odin, Slovácko, Gaia, Tayo. Each says why, only from what the project already says. The mythic
  ones (Odin, Gaia) get **a letter, from one myth to another, from the Raven**. Tayo is a childhood friend the owner lost
  contact with; the page keeps the book's first page open. Never add personal details.
- **The patrons** of the Senate's 17 seats (`public/patrons.js` → `patrons.html`, `patron-<seat>.html` by
  `node scripts/community-demo.mjs`): figures of the old Greek stories (Urania, Gaia, Asclepius, Talos, Hephaestus,
  Plutus, Themis and the rest), each with why they watch over that field and a letter from the Raven. **A patron is a
  story, not a member: no patron has a vote.**
- On Pip's map the heroes sit under the adults' island. No kids' or teens' page links to the heroes or the music page.
- The tone everywhere: warm, plain, short sentences, a little mythic where the page is mythic. No opinions about
  anyone, no claims about anyone beyond name and office.

---

## 6. Known UX gaps and a work plan

### Known gaps (from `meta/sites/*.md`, `meta/future-project-x/README.md`, `ai/agents/claude.md`)

1. **Never checked on a real phone or tablet, nor with a real screen reader** (VoiceOver, TalkBack, NVDA). Only
   Chromium with scripts.
2. **Pip's sites are English only**, which shuts out most children in Europe.
3. **The opening plays on every direct visit**; a returning visitor may find it slow. Nothing may be stored on Pip's
   sites, so any fix must work without memory (for example a shorter card, or none when arriving from another of Pip's
   pages).
4. **The shop's grown-ups' Ideas corner is a dead end** while GitHub Discussions is switched off (owner's switch).
5. **The forum's and the wiki's hand-drawn theme** was checked only on sample pages; the forum can show **two green
   buttons at once**, against the one-green rule.
6. **Community pages say *opening soon*** until the forum and wiki run (`COMMUNITY_OPEN`, `OPEN`).
7. **The music page** waits for Saul's playlist and the memes.
8. The garden has **no sound**; the workshop and the garden are not yet tried by real children.
9. **Contrast and 44 px targets** were checked by hand on a few pages only; the view drawer, crumbs and the
   `<details class="views">` on the game site have not had a full audit at 320 px, by night, and right to left.
10. A **forgotten PIN** has no way out yet in the game (`meta/sites/gameoflife-digital.md`).
11. The game's **statement of reasons** to the maker of a hidden world (DSA Art. 17) is not built; never say it is.

### Work plan

**Step 1. Read**, in this order: `AGENTS.md`, `ai/README.md`, `ai/RULES.md`, `ai/HANDOVER.md` (the entries *One way
around every site* and *Pages, patrons and navigation across the sites*), `ai/agents/claude.md`, the end of
`meta/hosting/README.md`, `meta/sites/*.md`. Then the code: `crossroads/shell.js`,
`crossroads/shell.css`, `crossroads/crossroads.js`, `crossroads/map.html`, `scripts/heroes.mjs`,
`scripts/community-demo.mjs`, `public/views.css`, `public/turn.js`, `test/shell.test.js`, `test/heroes.test.js`,
`test/playground.test.js`.

**Step 2. Make your own notes** in `ai/agents/<your-name>.md`: the project in your words, the rules, the decisions
already made, what is open. Read the other agents' files there first. No personal details, no secrets.

**Step 3. Review before you change.** Run `npm start` (http://localhost:8080) and serve `crossroads/` and `playground/`
as plain files. Walk every page at **390 px** and at desktop width, by day and by night, with reduced motion on and off,
and with the **keyboard only**:
- Can every page reach every page it should, in both directions? Does every view lead to the matching page?
- Does a kids' or teens' view stay locked away from the grown-ups' pages everywhere, including the map, journey and
  muses?
- Do Back, the crumbs, the skip link and page turning behave? Is focus visible and in a sensible order?
- Console errors, overlapping buttons, text cut off at 320 px, contrast under AA, targets under 44 px, more than one
  green thing at a time?
- In the game: words fit in all 35 languages at 320 and 360 px, right to left included.

Write the findings to `ai/agents/<your-name>-ui-review.md`: for each, the file and line, a concrete case where it fails,
how severe it is, and the fix you propose. **Report them to the owner before fixing anything the owner has not approved.**

**Step 4. Polish, in this order, once approved:**
1. Accessibility and contrast fixes (they are law, and cheap).
2. The view drawer and `<details class="views">`: the same look, order and words on every site; padlocks that say why.
3. The openings and landing cards: shorter on a return, always skippable, never longer than they need to be.
4. The dedication pages (heroes, muses, music, patrons): the cell emblems' reveal, the book-like turning, the type and
   spacing of the letters. Wording stays.
5. The garden, the workshop and the shop at phone size: big targets, one green button, Pip's lines.
6. The forum and wiki themes (`deploy/forum-theme/`, `deploy/wiki/Common.css`) once they run for real.

---

## 7. Rules to keep while you work

- **Zero runtime dependencies, no build step.** No npm runtime packages, no CDN, no outside fonts, no analytics.
- **Generated pages are never edited by hand.** Change the source (`heroes.js`, `muses.js`, `patrons.js`, `rooms.js`,
  `roadmap.js`, `handbook.js`), then run `node scripts/heroes.mjs`, `node scripts/community-demo.mjs`,
  `node scripts/roadmap.mjs` or `node scripts/handbook.mjs`. The tests fail when a page is older than its source.
- **Shared files stay identical:** `shell.js` and `shell.css` in `crossroads/` and `playground/`; `pip-help.js` and
  `pip-help.css` in `crossroads/`, `playground/` and `public/`. Tests check them.
- **Before every commit:** `node --test` (425 tests on 16 Dec: 421 pass, 4 skipped where `sqlite3` or `ssh-keygen` is
  missing); `npx tsc -p .` (strict, 0 errors, no `any`, no `@ts-ignore`); `node scripts/untranslated.mjs` (0 waiting).
  Tests must also pass on the server's release copy: no `.git`, an empty PATH, `/etc/game` present.
- **Translations:** every new English sentence in the game goes into all 34 other languages.
- **One change per commit**, authored under your own agent identity (Claude: `Claude <noreply@anthropic.com>`) with a
  `Co-Authored-By:` line. **Commit and push only when the owner asks.**
- **Report before fixing** what the owner has not approved. Read the owner's requests for meaning, and
  ask one short question only when a wrong guess would cost a lot.
- **Merge as the agent, never with the GitHub merge button** or the API merge on the owner's account: those write the
  account's personal e-mail into the public history. Instead, merge `main` into your branch under your agent identity,
  run the checks, then fast-forward `main` to your branch. Only after the owner says yes. Every push to `main` goes live
  within minutes.
- **Never:** the owner's real name, e-mail or birth year; a secret, key or wallet address in the repository; tracking of
  any kind; anything sent from the kids' or teens' pages; a likeness of a real person; the words Olympic, Olympiad,
  torch, flame or rings.

*Signed for the owner: R.P.T.P 🙏❤️*
