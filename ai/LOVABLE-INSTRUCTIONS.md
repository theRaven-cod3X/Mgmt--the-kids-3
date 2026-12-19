# Instructions for the Lovable agent

Written by Claude on 16 December 2026 at the owner's request. It turns `ai/UI-UX-BRIEF.md`, `ai/RULES.md`,
`ai/HANDOVER.md` and `AGENTS.md` into something a person can paste into **Lovable** (the AI web-app builder at
lovable.dev). Where this file and those disagree, those win. The owner signs as **R.P.T.P 🙏❤️**.

The file has four parts:

- **Part A, for the person** who drives Lovable: how to set up the project safely. Do not paste it.
- **Part B, the knowledge**: paste it whole into the Lovable project's **Knowledge** (project instructions), so it
  applies to every message.
- **Part C, the first message** and the **screen-by-screen tasks**: paste the first message, then one task at a time.
- **Part D, back into the repository**: how what Lovable makes becomes real code. For the person or the agent who
  ports it.

Nothing in Parts B and C is private: it all comes from the public repository. Keep it that way. Never paste into
Lovable a key, a password, a seed word, a wallet address, a server address, an `.env` file, or anything about the
owner beyond the signature R.P.T.P.

---

## Part A. For the person: set up Lovable safely

Lovable is built to make full apps: React, Vite, Tailwind, shadcn/ui, and a backend (Lovable Cloud, which is
Supabase) with accounts, a database and analytics. **This project allows none of that.** The live sites have zero
runtime dependencies, no build step, and the kids' and teens' pages keep and send nothing. So Lovable is used here as a
**design studio only**: it makes prototypes and component ideas, and a person or an agent ports them by hand.

1. **Make a new, empty Lovable project** just for this. Keep it **private**. Do not import or connect anything.
2. **Do not connect GitHub to `theRaven-cod3X/Mgmt--the-kids-3`.** Every push to `main` there goes live on the real
   sites within minutes, for children. If you want the code in GitHub, let Lovable create its **own new private
   repository** and never point it at ours.
3. **Keep Lovable Cloud and Supabase off.** If Lovable offers to add a database, sign-in, storage, edge functions, an
   AI feature, payments, e-mail or analytics, answer **No**. Do not add any connector or API key.
4. **Do not publish** the prototype to a public lovable.app address or connect a custom domain. Never connect
   malign.io, malign.me, malign.tech, malign.shop or gameoflife.digital to it.
5. Paste **Part B** into the project's **Knowledge**. Paste **Part C's first message** as the first chat message.
6. Then give **one task from Part C at a time**. Check each result against the checklist in Part B, section 9, before
   the next one.
7. Collect what Part C asks Lovable to hand back, and give it to the agent who ports it (Part D).

---

## Part B. The knowledge (paste this whole section into Lovable's Knowledge)

The block below is 9,707 characters, under Lovable's 10,000-character limit. Paste only what is inside the box.

````text
YOU ARE A DESIGN STUDIO FOR "PIP THE BOT LLM". YOU MAKE PROTOTYPES, NOT THE PRODUCT.

1. PROJECT
PIP the Bot LLM is a Conway's Game of Life prediction game: draw a tiny world of square cells, prophesy whether life goes on or dies out, play against Beep, the game's AI. Pip is a little white ghost from Mars who flew his saucer to Earth to play with us; he hovers just above it and cannot land alone. The maker signs as R.P.T.P. All sites are plain HTML, CSS and JS: no framework, no build step.
- malign.io: Mars, the crossroads, for everyone. Four dotted flight paths: Kids, Teens, Adults, Seniors. Pip's map, journey, heroes, muses, music page. Always night. Column 560 px.
- malign.me: Pip's garden, kids under 13. Plant seeds and zodiac animals in cells, watch them grow. Column 620 px.
- malign.tech: Pip's workshop, teens 13-17. 16x16 board, prophecy, station puzzles, "Look inside" the code. 980 px.
- malign.shop: the shop's door. Kids and teens get only an idea box (a postcard made on the device). 620 px.
- gameoflife.digital: the adults' game (18+), gallery, forum and wiki demos, 17 patrons. English plus 34 languages, some right to left. Seniors: the same, "Bigger and slower".

1b. THE REAL TECH STACK (what your work must fit)
- Front end: hand-written HTML, CSS and vanilla JavaScript as ES modules (<script type="module" src="...">), served as they are. No framework, no bundler, no build step, no Tailwind, zero runtime npm packages. Types are JSDoc comments checked by TypeScript (checkJs, noEmit), never .ts or .tsx files.
- Strict Content-Security-Policy, scripts and styles from the same site only: in the real pages no inline <script>, no onclick="..." attributes, no <style> blocks (style="..." attributes are allowed). So write behaviour with addEventListener and keep CSS and JS easy to split into their own .css and .js files.
- Server: Node 22 (node server/server.js) with only Node's built-in modules, SQLite through node:sqlite, behind Caddy on one VPS. Kids' and teens' pages are static files the server forbids from sending anything (connect-src 'none').
- The adults' game is one page app (public/app.js) with 35 languages in public/i18n.js, right to left included; Pip's sites are English only. The DAO and the dukát coin use Cosmos wallets (Keplr, Leap) and a zero-dependency chain client. Android is a Tauri shell around the same files. Tests: node --test.
- Lovable defaults to switch off: React and Vite as the product (preview only), Tailwind and shadcn in anything ported, Supabase and Lovable Cloud, sign-in, analytics, remote fonts and images.

2. CHARACTERS
Pip is ALWAYS white; only his ring changes colour. He rides a saucer with a glass dome in a corner of every page: kind, curious, a bit chaotic. Beep is a robot, and a robot ALWAYS means an AI. The Raven is the maker's voice in mythic letters. R.P.T.P's wolf mark: leave a 48 px placeholder, never draw it.

3. COLOURS (CSS custom properties; day / night)
--marble #FBF6EA/#0F1B3D page; --sand #EFE6D2/#22305C panels, empty cells; --ink #1E2A44/#F4F1E6 text, outlines; --soft #46506A/#C9D1E6 secondary; --sea #1F5FA8/#8DB9E6 links, focus; --gold #E39B1C/#F3B552 highlights, view switch; --go #1F7A45/#6FD49A continue (edge #14532F); --busy #A35400/#F3B552 in progress; --wine #7A1F3D/#F08A72 cancel, leave (edge #4A0E22). Mars sky #0F1B3D to #17254D. Night = prefers-color-scheme: dark. WCAG AA contrast in both.
Buttons: continue = bold solid green; cancel/end/leave = wine background, dark red border, white text. Green good, orange neutral, red cancel. ONLY ONE GREEN THING PER SCREEN. Multi-pick: max 3 picks, green, orange, red. Game bar = music player: wide orange Previous, round play/stop, wide green Next; a locked arrow shows a padlock and says what it waits for. One question a screen; answers are picture cards or four squares; going on is only the bar's arrows, never a Next button inside the page.

4. TYPE, SHAPE, MOTION
Headings "Fredoka", ui-rounded, system-ui, 600. Body "Nunito", system-ui, 17-18 px, line-height 1.4-1.5. NAME fonts only, never download them (no Google Fonts, no font links or packages).
Narrow centred columns; padding clamp(14px,4vw,28px) plus safe-area insets. Hand-drawn: 2-3 px ink borders, radius 12-20 px, pills 999 px, button shadow 0 4px 0 var(--ink). Targets at least 44 px. Top bar 92 px (ring logo, "PIP the Bot LLM", where you are, "Who's flying?"), bottom bar 78 px = a flight map with Pip's ship on your stop. Crumbs (Mars > The muses > Odin), "Back one step up", skip link.
Turns slide in the direction of travel, a jump fades, max 250 ms. Heroes, muses, patrons turn like a book (arrows, swipe), mirrored right to left. prefers-reduced-motion: no opening, no flight, credits become a scrolling page. Openings: "R.P.T.P presents · PIP the Bot LLM · <place>" with Pip's ship, a tap ends it.

5. EMBLEMS IN CELLS
Each hero, muse and patron is a SYMBOL in square cells on a 16x16 grid that comes alive cell by cell (CSS grid or SVG rects): Tesla's bolt, a rocket, flags, one planet for the UN, twelve gold stars for the EU, a note in a shrine for Saul, a glider for Conway, a raven under the moon for Odin, a red tulip for Slovácko, an open book for Tayo. NEVER a photo, drawing, cartoon, AI picture or any likeness of a real person. Never translate a person's name; name an office by its title.

6. DEDICATIONS: PIP'S IDOLS
Heroes, muses and patrons are Pip's idols. Polish how they look and move, NEVER what they say. Invent no biography, quote or opinion.
- Music page = shrine to SAUL, the maker's favourite Slovak artist, muse of the music: "The muse: Saul", "Slovak artist", the note in a shrine. Five tunes played by Life boards, no sound files; first "For Saul": "A heart of cells, and the Slovak soul." "Memes, coming soon". Playlist place reads "Saul's playlist is on its way." NEVER invent, fetch or embed a playlist or video.
- Heroes, a goal: Nikola Tesla (in memory), Mr. Elon Musk, Mr. Volodymyr Zelenskyy, Mr. Donald Trump, the Secretary-General of the United Nations, the leaders of the European Union, the President of the Czech Republic. A dedication, NEVER an endorsement; name and office only. Word for word: "This game is made to reach them. Pip keeps a heart for each one." and "A dedication from the maker of the game. Nobody named here takes part in it or stands behind it." Hearts on their way are orange; "Reached: 0 of 6".
- Muses: Saul, John Conway, The Ghost, The Mentalist, Odin, Slovácko, Gaia, Tayo. Odin and Gaia get a letter "from one myth to another, from the Raven". No personal details.
- 17 patrons, figures of old Greek stories (Urania, Gaia, Asclepius, Talos, Hephaestus, Plutus, Themis...), each with a letter from the Raven. A patron is a story, not a member: no vote.
- Tone: warm, plain, short sentences.

7. AGE RULES (law, not negotiable)
Kids (under 13) and teens (13-17): NOTHING collected, NOTHING sent. No accounts, sign-in, names, profiles, e-mail, birth year, forms that send, cookies, localStorage, sessionStorage, IndexedDB, fetch, XHR, WebSocket, analytics or outside scripts. (The garden's "Keep this world" / "Forget" buttons: in prototypes keep the world in memory only.) No price, money word, buying, donation, coins or rewards for coming back. Never link to or name gameoflife.digital, the forum's posting, the roadmap, the heroes or the music page. Grown-ups only through Mars (malign.io/#adults, #seniors), where nothing moves until a tap; on young pages Adults and Seniors show a padlock and say why. No streaks, pressuring timers, loot, nagging, or badges for people (stickers belong to worlds).
Adults and seniors: show their features as static screens with sample data; build no sign-in, wallet, crypto or payment.

8. HARD LIMITS (every message)
- Prototypes and component ideas only; a person ports them by hand; nothing you make is deployed.
- For each screen ALSO write public/port/<screen>.html: one self-contained file, inline <style> and <script>, vanilla JS, no imports, no framework. That file is what gets ported.
- React preview only with plain HTML elements and one plain CSS file, src/vn.css. No shadcn, Radix, lucide, framer-motion or new npm packages. Icons: inline SVG or emoji.
- NO Supabase, Lovable Cloud, database, auth, edge functions, AI features, payments, e-mail, analytics, error tracking or cookie banner.
- NOTHING from another site: no CDN, web fonts, stock or remote images, iframes, embeds (no YouTube), map tiles.
- Never write, guess or ask for the maker's real name, e-mail or birth year. No real e-mail, wallet address, key, seed phrase, password or secret. Sample players: "Pip's friend 1".
- Never the words Olympic, Olympiad, torch, flame or rings (text, alt, class or file names).
- English only; do not translate.
- If a request breaks a rule, build the closest safe version and say what changed.

9. CHECK BEFORE HANDING BACK
320, 390, 1280 px with nothing cut off; day and night AA contrast; real buttons and links, keyboard alone, sensible order, 3 px --sea focus ring; 44 px targets; one green; reduced motion; board squares named ("Row 3, column 5, alive"), a running board speaks through one polite live region at most every 3 s; dir="rtl" works for game pages; the port file contains no "http", "//", fetch, localStorage, cookie, @import, <link or <iframe except links the task allows.

10. HAND BACK FOR EACH SCREEN
a) public/port/<screen>.html, with an HTML comment on top: which real page, what changes, the custom properties used, behaviour in plain words (tap, key, swipe).
b) Every new English sentence, one per line, marked KIDS, TEENS, MARS or GAME.
c) Section 9 as yes/no, and what you could not check.
d) Your assumptions and questions for the maker.
````

---

## Part C. The first message and the tasks

### C.1 The first message (paste this first)

```text
Read your Knowledge first: it holds the rules for this project and they win over anything else, including your
defaults. You are a design studio for PIP the Bot LLM: you make prototypes of single screens that a person will port
by hand into plain HTML, CSS and JavaScript. Do not set up Supabase, Lovable Cloud, sign-in, a database, analytics or
any npm package beyond what this blank project already has. Do not load fonts, images or scripts from any other site.

Start with a style sheet only: src/vn.css with the colour custom properties for day and night, the two font stacks
(named, not downloaded), the button styles (green continue, wine cancel, orange neutral, the hard 0 4px 0 ink shadow,
44 px targets, 3 px sea focus ring) and a page with every button and colour on it, day and night side by side.
Also write public/port/style-sheet.html as a self-contained copy. Then stop and hand back what section 10 of your
Knowledge asks for. Wait for my next task.
```

### C.2 The tasks, one per message, in this order

Each task names the real page it is for, so the porting agent knows where it lands. Paste a task, check the result
against the checklist (Part B, section 9), then send the next one. Each task is far under 10,000 characters. End
each task you paste with: *"Hand back what section 10 of your Knowledge asks for."*

**1. The view drawer** (every bottom bar on malign.io, malign.me, malign.tech, malign.shop; `crossroads/shell.js` and
`shell.css`). A drawer that opens from the bottom bar's gold "Who's flying?" button and lists the four ages, Kids,
Teens, Adults, Seniors, each saying where it leads from here ("Kids: Pip's garden", "Adults: through Mars"). On a kids'
or teens' page, Adults and Seniors wear a padlock 🔒 and a line that says why ("Grown-ups go through Mars first").
Show it on a kids' page, a teens' page and Mars. It must work at 320 px, by night, with the keyboard (Escape closes it,
focus returns to the button) and in calm mode.

**2. The same switch with no script** (gameoflife.digital community, forum, wiki, patrons pages;
`public/views.css`). The same four ages as a plain `<details class="views">` with links only, no JavaScript, looking
like the drawer from task 1. Show it left to right and with `dir="rtl"`, day and night, at 320 px.

**3. The opening and the landing card** (`crossroads/shell.js`). The title card "R.P.T.P presents · PIP the Bot LLM ·
Pip's garden" with Pip's ship; a tap or any key ends it, and it ends by itself after a short time. A shorter version
for a visitor who arrives from another of Pip's pages, decided only from the address (the page gets `#landed-2`
style fragments after a flight) because **nothing may be remembered**: no storage of any kind. A landing card that
shows the trip ("From Mars to the garden"). In calm mode, none of these play.

**4. A hero's page and the heroes' list** (`crossroads/heroes.html`, `hero-*.html`, made by `scripts/heroes.mjs`).
The list of the seven heroes with an orange heart on its way for each and "Reached: 0 of 6"; one hero's page with
their emblem coming alive cell by cell on a 16 by 16 grid (draw Tesla's bolt), name and office only, the two fixed
sentences from the Knowledge word for word, crumbs (Mars > Pip's heroes > Nikola Tesla), and turning to the next or
previous hero like a book (arrow keys, swipe, buttons), under 250 ms.

**5. A muse's page with a letter** (`crossroads/muse-odin.html`, made by `scripts/heroes.mjs` from `muses.js`). Odin:
the raven under the moon in cells, and a letter "from one myth to another, from the Raven". Use placeholder letter
text marked clearly as placeholder (lorem-style lines in plain English such as "The letter's words stay as they are;
this line only shows the size"). Work on the type and spacing of the letter, the reveal, and the turning between
muses.

**6. Saul's shrine, the music page** (`crossroads/music.html`, `music.js`, `music.css`). The note of music in a little
shrine drawn in cells; "The muse: Saul", "Slovak artist"; the five tunes as Game of Life boards with play and stop
(the first "For Saul": "A heart of cells, and the Slovak soul."); a "Memes, coming soon" place; and a place for the
playlist with the words "Saul's playlist is on its way." and no links. Sound, if any, only from the Web Audio API in
the browser after a tap, never a file, never autoplay.

**7. A patron's page** (`public/patron-*.html`, made by `scripts/community-demo.mjs` from `public/patrons.js`).
Urania, the patron of one Senate seat: an emblem in cells, why she watches over that field (placeholder), a letter
from the Raven (placeholder), "A patron is a story, not a member: no patron has a vote.", the switch from task 2, and
turning between the 17 patrons. Show it right to left as well.

**8. Pip's garden at phone size** (`playground/kids.html`, `kids.js`, `playground.css`). An 8 by 8 board of big
squares to plant seeds; the animal seeds (draw a rabbit in cells); four big buttons Play, One step, Surprise me, Start
again, with only one green at a time; Pip's short line that changes only when something happens; the sticker sheet
that belongs to the world; "Keep this world" and "Forget" (in your prototype, memory only). At 320 and 390 px every
target is big enough for a small finger. No timers, no streaks, no money words.

**9. Pip's workshop at phone size** (`playground/teens.html`). The 16 by 16 board, the prophecy question as four
squares (one question a screen), one station puzzle card, and "Look inside" opening the code in a readable panel.
It must stay usable at 320 px (the board may scroll sideways inside its own box, never the whole page).

**10. The shop's door and the kids' idea box** (`playground/shop.html`). The door: two big cards, "I'm a kid" and
"I'm a grown-up". The idea box: a postcard a child draws or writes on the device and can save as a picture for a
grown-up; no price, no money word, nothing sent, no link to the grown-ups' shelf.

**11. Honest "not open yet" places** (the shop's grown-ups' Ideas corner, which is a dead end today; the Community
pages' "opening soon"). A friendly, honest state: what will be here, that it is not open yet, and two ways on (back,
and one useful place). No sign-up, no "notify me", no e-mail field.

**12. The forum and wiki look** (`deploy/forum-theme/`, `deploy/wiki/Common.css`). A sample Discourse topic list and
topic page, and a sample wiki article, in the hand-drawn look. Fix the rule break: the forum can show two green
buttons at once; show how only the main action stays green and the other turns orange or plain. Deliver plain CSS
only, as `public/port/forum-theme.css` and `public/port/wiki-common.css`, plus one HTML file showing them.

**13. A forgotten PIN, as an idea only** (the adults' game, `public/app.js`). Today a player who forgets their 4-digit
PIN has no way out. The PIN is checked on the device and there is no e-mail to send anything to. Sketch two or three
calm screens for what the maker might choose (for example: start again on this device, keeping the gallery worlds
public), clearly marked "idea, not decided". Collect nothing new.

Do not design: a statement of reasons to the maker of a hidden world (not built, and the project must never claim it
is), any wallet, crypto, DAO or payment screen, any sign-in screen.

---

## Part D. Back into the repository (for the person or the agent who ports it)

Lovable's output never goes into the repository as it is. It is a design to copy by hand.

1. **Collect** for each task what Part B, section 10 lists: the `public/port/<screen>.html` file, the port note, the
   new sentences, the checklist and the assumptions. Copy them from Lovable's code view, or from the separate
   repository Lovable made for itself. Never from a sync to `Mgmt--the-kids-3`.
2. **Check the file before anything else**: no `http` address except allowed links, no `fetch`, storage, cookies,
   fonts, images or scripts from elsewhere, no likeness, no forbidden word, no money word on a kids' or teens' page.
   Throw away what fails rather than fix it inside Lovable's code.
3. **The agent reports first.** It reads `AGENTS.md`, `ai/RULES.md`, `ai/UI-UX-BRIEF.md` and `ai/HANDOVER.md`, then
   tells the owner which screens it will port and what changes on the live sites. It ports only what the owner
   approves.
4. **Port by hand into the real files**, in the agent's own words and the project's style: `crossroads/`,
   `playground/`, `public/`, `deploy/forum-theme/`, `deploy/wiki/`. Generated pages (heroes, muses, patrons, forum
   and guide demos, handbook, roadmap) are changed only through their sources and scripts (`heroes.js`, `muses.js`,
   `patrons.js`, then `node scripts/heroes.mjs` or `node scripts/community-demo.mjs`). Shared files stay identical in
   every copy (`shell.js`, `shell.css`, `pip-help.js`, `pip-help.css`). The dedications' wording stays as it is in the
   repository, whatever the prototype says.
5. **Translate**: every new English sentence on gameoflife.digital goes into all 34 other languages in
   `public/i18n.js`; `node scripts/untranslated.mjs` must say 0 waiting. Pip's sites stay English only.
6. **Run the checks**: `node --test` (all pass, the known skips aside), `npx tsc -p .` (0 errors, no `any`, no
   `@ts-ignore`), `node scripts/untranslated.mjs`. Look at each changed page at 320, 390 and desktop width, day and
   night, calm mode, keyboard only.
7. **Commit** one change per commit under the agent's own identity (Claude: `Claude <noreply@anthropic.com>`) with a
   `Co-Authored-By:` line, on a branch, with a draft pull request. Commit and push only when the owner asks.
8. **Merge as the agent, never with the GitHub merge button** or the API merge on the owner's account: those write
   that account's personal e-mail into the public history. Merge `main` into the branch as the agent, run the checks
   again, then fast-forward `main` to the branch. Only after the owner says yes. Every push to `main` goes live within
   minutes.

*Signed for the owner: R.P.T.P 🙏❤️*
