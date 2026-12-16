# Instructions for the Lovable agent

Written by Claude on 16 December 2026 at the owner's request. It turns `ai/UI-UX-BRIEF.md`, `ai/RULES.md`,
`ai/HANDOVER.md` and `AGENTS.md` into something a person can paste into **Lovable** (the AI web-app builder at
lovable.dev). Where this file and those disagree, those win. The owner signs as **RTPP 🙏❤️**.

The file has four parts:

- **Part A, for the person** who drives Lovable: how to set up the project safely. Do not paste it.
- **Part B, the knowledge**: paste it whole into the Lovable project's **Knowledge** (project instructions), so it
  applies to every message.
- **Part C, the first message** and the **screen-by-screen tasks**: paste the first message, then one task at a time.
- **Part D, back into the repository**: how what Lovable makes becomes real code. For the person or the agent who
  ports it.

Nothing in Parts B and C is private: it all comes from the public repository. Keep it that way. Never paste into
Lovable a key, a password, a seed word, a wallet address, a server address, an `.env` file, or anything about the
owner beyond the signature RTPP.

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

````text
YOU ARE A DESIGN STUDIO FOR "VIOLENT NIGHT". YOU MAKE PROTOTYPES, NOT THE PRODUCT.

1. THE PROJECT IN A FEW LINES
Violent Night (on Google Play: Silent Night X) is a Conway's Game of Life prediction game. You draw a tiny world on a
board of square cells, prophesy whether life goes on or dies out, and play against Beep, the game's AI. Around it are
Pip's places for every age. Pip is a little white ghost from Mars who flew his saucer to Earth to play with us and
hovers just above it, unable to land on his own. The maker signs as RTPP. Alpha 0.1 is dated Christmas 2026.

The sites (all live, all made of plain HTML, CSS and JavaScript files with no framework and no build step):
- malign.io: Mars, the crossroads, for everyone. Four dotted flight paths to Earth: Kids, Teens, Adults, Seniors.
  Also Pip's map (one island per age), Pip's journey (the roadmap), Pip's heroes, the muses, the music page.
  Always night. Column 560 px wide.
- malign.me: Pip's garden, for kids under 13. Plant seeds and zodiac animals drawn in cells on a small board, watch
  them grow in steps (3, 6, 9, 18, 36 generations, on a board that doubles), stickers that belong to the world.
  Column 620 px.
- malign.tech: Pip's workshop, for teenagers 13 to 17. A 16 by 16 board, a prophecy, twelve station puzzles, and
  "Look inside" the code. Column 980 px.
- malign.shop: the shop's door ("I'm a kid" / "I'm a grown-up"). Kids and teens get only an idea box: a postcard
  made on the device, for a grown-up. No price, no money word. Column 620 px.
- gameoflife.digital: the adults' game (18+) against Beep, the gallery, the forum and wiki demos, the 17 patrons.
  It speaks English and 34 other languages, some right to left. Seniors get the same game "Bigger and slower".

2. THE CHARACTERS
- Pip is ALWAYS white. Only his ring changes colour (silver, a team colour, a rainbow). He rides a saucer with a glass
  dome and floats in a corner of every page. Kind, curious, a bit chaotic, honest about his ups and downs.
- Beep is the game's AI opponent: a robot. A robot ALWAYS means an AI, anywhere in the interface. Never draw a robot
  for a human or a human for an AI.
- The Raven is the maker's voice in the mythic letters. The wolf, drawn in square cells, is RTPP's mark in footers.
  Do not redraw the wolf; leave a 48 px square placeholder labelled "wolf".

3. COLOURS (use these CSS custom properties, by these names)
                day        night      meaning
  --marble      #FBF6EA    #0F1B3D    page
  --sand        #EFE6D2    #22305C    panels, empty cells
  --ink         #1E2A44    #F4F1E6    text, outlines
  --soft        #46506A    #C9D1E6    secondary text
  --sea         #1F5FA8    #8DB9E6    links, focus ring
  --gold        #E39B1C    #F3B552    highlights, the view switch
  --go          #1F7A45    #6FD49A    continue, good (edge #14532F)
  --busy        #A35400    #F3B552    in progress, neutral
  --wine        #7A1F3D    #F08A72    cancel, end, leave (edge #4A0E22); --clay #B5462F
  Mars sky: #0F1B3D to #17254D, always night.
Night follows prefers-color-scheme: dark. Every text and control must pass WCAG AA contrast in BOTH themes.

THE BUTTON LANGUAGE (the maker's own rule):
- Continue is a bold solid green button. Cancel, end or leave is a wine background, dark red border, white text.
- Green = continue or good. Orange = in progress or neutral. Red = cancel or evil.
- ONLY ONE THING IS GREEN AT A TIME on a screen.
- Multi-pick questions: at most three picks; first green, second orange, third red.
- The game bar is a music player: a wide orange "Previous" on the left, a round play/stop in the middle, a wide green
  "Next" on the right; a locked arrow shows a padlock and says what it waits for.
- One question a screen, and choosing is not going: answers are picture cards or four squares; going on is only ever
  the bar's arrows. Never put a Next or Continue button inside the page.

4. TYPE, SPACE, SHAPE, MOTION
- Headings: font-family "Fredoka", ui-rounded, "Arial Rounded MT Bold", system-ui; weight 600.
  Body: "Nunito", system-ui, sans-serif; 17 to 18 px; line-height 1.4 to 1.5.
  NAME the fonts only. NEVER download them: no Google Fonts, no <link> to any font service, no @import of a font URL,
  no font package. If the font is not installed, the fallback shows, and that is correct.
- Narrow centred columns (widths above). Padding clamp(14px, 4vw, 28px) plus env(safe-area-inset-*).
- Hand-drawn look: 2 to 3 px ink borders, rounded corners 12 to 20 px, pills at 999 px, a hard offset shadow under
  buttons (box-shadow: 0 4px 0 var(--ink)). Top bar 92 px, bottom bar 78 px.
- Touch targets at least 44 by 44 px.
- On Pip's sites: top bar (ring logo, "Violent Night", where you are, "Who's flying?"), a wave, and a bottom bar that
  is a flight map: Pip's places are stops on a dotted route and Pip's ship sits on your stop.
- Crumbs on every page under another (Mars > The muses > Odin), "Back one step up", a skip link to the content.
- A turn has a direction: a slide in the direction of travel, a fade for a jump, NEVER longer than 250 ms. Heroes,
  muses and patrons turn like a book with the arrow keys or a swipe, mirrored in right-to-left languages.
- Calm mode: honour prefers-reduced-motion everywhere. No opening animation, no flight, no rolling credits (credits
  become a page to scroll).
- Openings: each of Pip's sites opens with a title card "RTPP presents · Violent Night · <the place>" with Pip's
  ship; a tap ends it. After a flight between places, a short landing card shows the trip instead.

5. EMBLEMS DRAWN IN LIVING CELLS
Every hero, muse and patron is shown as a SYMBOL drawn in square cells on a 16 by 16 grid that comes alive cell by
cell: Tesla's lightning bolt, a rocket, national flags, our one planet for the United Nations, twelve gold stars for the
European Union, a note of music in a little shrine for Saul, a glider for John Conway, a raven under the moon for Odin,
a red tulip for Slovácko, an open book for Tayo. Draw them as CSS grids or inline SVG rects.
NEVER a photograph, a drawing, a cartoon, an AI-generated picture or any likeness of a real person. A symbol or a flag
emoji only. Never translate a person's name; name an office by its title.

6. THE DEDICATIONS: PIP'S IDOLS
The unsung heroes, the muses and the patrons are Pip's idols, the ones he looks up to on his way to Earth. These pages
are the heart of the project. Polish how they look and move, NEVER what they say. Use the sample text below word for
word and do not invent biography, quotes, opinions or claims about anyone.
- The music page is a shrine to SAUL, the maker's favourite Slovak artist and the muse of the music. It carries
  "The muse: Saul", "Slovak artist", the note-in-a-shrine emblem, and the line that nobody named takes part. Five tunes
  are played by Game of Life boards (no sound files); the first is "For Saul": "A heart of cells, and the Slovak soul."
  A "Memes, coming soon" place waits, and a place for a playlist of plain links that the maker will send later. Leave
  that place empty with the words "Saul's playlist is on its way." NEVER invent, fetch or embed a playlist or a video.
- Pip's heroes, the goal: Nikola Tesla (in memory), Mr. Elon Musk, Mr. Volodymyr Zelenskyy, Mr. Donald Trump, the
  Secretary-General of the United Nations, the leaders of the European Union, the President of the Czech Republic.
  A dedication and a goal, NEVER an endorsement. Name and office only. Keep these sentences word for word:
  "This game is made to reach them. Pip keeps a heart for each one."
  "A dedication from the maker of the game. Nobody named here takes part in it or stands behind it."
  A heart on its way is orange. Show "Reached: 0 of 6". Never mark anyone reached.
- The muses: Saul, John Conway, The Ghost, The Mentalist, Odin, Slovácko, Gaia, Tayo. The mythic ones (Odin, Gaia) get
  a letter "from one myth to another, from the Raven". Tayo is a childhood friend; the page keeps a book's first page
  open. No personal details about anyone.
- The patrons of the Senate's 17 seats are figures of the old Greek stories (Urania, Gaia, Asclepius, Talos,
  Hephaestus, Plutus, Themis and others), each with a letter from the Raven. A patron is a story, not a member: no
  patron has a vote.
- Tone everywhere: warm, plain, short sentences, a little mythic where the page is mythic.
- Kids' and teens' pages never link to the heroes or the music page.

7. THE AGE RULES (these are law and they are not negotiable)
Kids (under 13) and teens (13 to 17):
- NOTHING is collected and NOTHING is sent. No accounts, no sign-in, no names, no profiles, no forms that send, no
  e-mail fields, no birth year, no cookies, no localStorage, no sessionStorage, no IndexedDB, no fetch, no XHR, no
  WebSocket, no analytics, no outside scripts. (The real garden has one exception, a "Keep this world" button that
  saves only on the device after the child taps it, with a "Forget" button. In your prototype, show the buttons but
  keep the world only in memory.)
- No price, no money word, no "buy", no donation, no coins, no rewards for coming back.
- Never link to, name or show gameoflife.digital or the adults' game, the forum's posting, or the roadmap. The only way
  to the grown-ups is Mars (malign.io/#adults or #seniors), where nothing moves until a grown-up taps; on a kids' or
  teens' page those two ages show a padlock 🔒 and say why.
- Games, not traps: no streaks, no timers that pressure, no loot or chance, no nagging, no badges for people (badges
  and stickers belong to worlds), nothing that makes leaving harder than staying.
Adults (18+) and seniors: the game, the forum, the wiki, the wallet and DAO. In your prototypes do not build any of
their real features (no sign-in, no wallet, no crypto, no payment); show them as static screens with sample data.

8. HARD LIMITS FOR YOU, LOVABLE (always, in every message)
- You make DESIGN PROTOTYPES and COMPONENT IDEAS. A person ports them by hand into plain files. Nothing you make is
  deployed.
- Output plain HTML, CSS and vanilla JavaScript wherever possible. For every screen you make, ALSO write one
  self-contained file public/port/<screen-name>.html with all markup, an inline <style> and an inline <script>
  (vanilla JS, no imports, no modules from anywhere else, no framework). That file is the thing that gets ported.
- If you must use React for the preview, keep it to plain HTML elements and one plain CSS file (src/vn.css) with the
  custom properties above. Do not use shadcn/ui, Radix, lucide-react, framer-motion or other UI packages in anything
  meant to be ported. Do not add npm packages. Icons are inline SVG or emoji.
- NO Supabase, NO Lovable Cloud, NO database, NO auth, NO edge functions, NO AI features, NO payments, NO e-mail,
  NO analytics, NO error tracking, NO tag managers, NO cookie banners (there are no cookies).
- NOTHING loaded from another site: no CDN, no Google Fonts, no stock photos (no Unsplash, no Pexels), no remote
  images, no iframes, no embeds (no YouTube), no map tiles. Every picture is CSS, inline SVG or square cells.
- No likeness of a real person, ever. Emblems drawn in cells only.
- Never write, guess or ask for the maker's real name, e-mail or birth year: he is RTPP. Never write a real person's
  e-mail, a wallet address, a private key, a seed phrase, a password, an API key or any secret. Use no sample data that
  looks like a real person's details. Sample players are named like "Pip's friend 1".
- Never use the words Olympic, Olympiad, torch, flame or rings, in text, alt text, class names or file names.
- Text is English. Do not translate. Keep new sentences short; list every new English sentence you add (see section 10).
- Ask before you add anything these rules do not cover. If a request would break a rule, build the closest safe
  version and say what you changed and why.

9. CHECKLIST FOR EVERY SCREEN (say yes to each before you hand it back)
- Works at 320, 390 and 1280 px wide; nothing cut off or overlapping at 320 px.
- Day and night themes both pass WCAG AA contrast.
- Every control is a real <button> or <a>, works with the keyboard alone, in a sensible order, with a visible 3 px
  focus ring in --sea.
- Touch targets at least 44 px.
- Only one green thing at a time.
- prefers-reduced-motion: no animation longer than a fade, no autoplaying motion.
- Every board square has an accessible name ("Row 3, column 5, alive"). A running board speaks only through one polite
  live region, at most every three seconds.
- Right-to-left (dir="rtl") does not break the layout (for anything on gameoflife.digital).
- Searching the port file for "http", "//", "fetch", "localStorage", "cookie", "@import", "<link", "<iframe" finds
  nothing except the allowed links named in the task.
- No forbidden words; no likeness of a person; no money word on a kids' or teens' screen.

10. WHAT TO HAND BACK FOR EACH SCREEN
a) public/port/<screen-name>.html: one self-contained file, as in section 8.
b) A short "port note" at the top of that file in an HTML comment: which real page it is for, what it changes, the
   CSS custom properties it uses, and any behaviour in plain words (what happens on tap, on key, on swipe).
c) The list of every new English sentence, each on its own line, marked KIDS, TEENS, MARS or GAME by the site it is
   for (sentences for GAME will be translated into 34 languages by the project, not by you).
d) The checklist in section 9 with yes or no for each line, and what you could not check.
e) What you assumed, and anything you would ask the maker.
````

---

## Part C. The first message and the tasks

### C.1 The first message (paste this first)

```text
Read your Knowledge first: it holds the rules for this project and they win over anything else, including your
defaults. You are a design studio for Violent Night: you make prototypes of single screens that a person will port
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
against the checklist (Part B, section 9), then send the next one. Give each task this ending: *"Hand back what
section 10 of your Knowledge asks for."*

**1. The view drawer** (every bottom bar on malign.io, malign.me, malign.tech, malign.shop; `crossroads/shell.js` and
`shell.css`). A drawer that opens from the bottom bar's gold "Who's flying?" button and lists the four ages, Kids,
Teens, Adults, Seniors, each saying where it leads from here ("Kids: Pip's garden", "Adults: through Mars"). On a kids'
or teens' page, Adults and Seniors wear a padlock 🔒 and a line that says why ("Grown-ups go through Mars first").
Show it on a kids' page, a teens' page and Mars. It must work at 320 px, by night, with the keyboard (Escape closes it,
focus returns to the button) and in calm mode.

**2. The same switch with no script** (gameoflife.digital community, forum, wiki, patrons pages;
`public/views.css`). The same four ages as a plain `<details class="views">` with links only, no JavaScript, looking
like the drawer from task 1. Show it left to right and with `dir="rtl"`, day and night, at 320 px.

**3. The opening and the landing card** (`crossroads/shell.js`). The title card "RTPP presents · Violent Night ·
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

*Signed for the owner: RTPP 🙏❤️*
