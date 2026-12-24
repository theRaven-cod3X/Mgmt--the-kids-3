# apps/web · the SvelteKit build

The new home of the screens, built with SvelteKit 5 (Svelte 5), Vite, Tailwind CSS, Bits UI and wuchale.
It stands beside the plain pages in `public/` and replaces none of them yet: visitors get only the
screens listed in `deploy/web-screens.txt`.

## Commands (run inside `apps/web`)

| Command | What it does |
| --- | --- |
| `npm ci` | Installs exactly the packages in `package-lock.json` |
| `npm run dev` | The pages on http://localhost:5173, redrawn as you type |
| `npm run build` | Writes the finished site into `build/`: plain files, one folder for each language, with no code inside a page |
| `npm run build:check` | Reads `build/` and fails if a language's page is missing, untranslated, broken or carries code of its own |
| `npm run preview` | Serves `build/` on http://localhost:4173 with the game server's own rule for scripts and styles |
| `npm run check` | Type check of every component and script (0 errors expected). Works on a fresh copy, before any build |
| `npm run words` | Collects the words from the components into `src/locales/*.po` |
| `npm run words:carry` | Fills in translations the game already has, from `public/i18n.js` |
| `npm run words:check` | Fails when a translation file is broken |

Node 22.17 or newer (SvelteKit asks for it). The build needs no settings and no secrets.

## Addresses

Every screen lives under its language: `/en/`, `/cs/`, and a place on the screen is a fragment, such as
`/en/#game`. `/` is the door that only lists the languages. The build fails if a link points to a
fragment that is not on the page.

## Scripts only from the game's own files

The game server sends `script-src 'self'` with every page, and SvelteKit writes a few lines of starting
code into each page, which that rule stops: the words show, but nothing can be tapped.
`scripts/strict-pages.mjs` runs at the end of `npm run build` and moves those lines into files under
`_app/immutable/start/`. So the server's rule stays as it is. `npm run preview` sends the same rule,
and `npm run build:check` fails if a page carries a script, a style sheet or code in an attribute.
`npm run dev` does not send the rule: check a new screen with `build` and `preview` before it ships.

## An address with no page

`build/404.html` is the page for an address under a language folder that has nothing behind it: it reads
the language from the address (`/cs/anything` speaks Czech) and offers the way home. A web server
must send it with the status 404 for such addresses; `npm run preview` does. It comes from
`src/routes/+error.svelte`. The live site does not use it: see "Release on the server".

## Translations (wuchale)

Write the words in English straight in the component. `npm run words` puts each new sentence into
`src/locales/<language>.po`. Then `npm run words:carry` fills in every sentence the game already says,
from `public/i18n.js`, in all languages; what it reports as waiting is translated by hand in the
`.po` files. Nothing is sent to a translation service (`ai: null` in `wuchale.config.js`).

The build speaks all 39 languages of the game. Their names and the right-to-left ones (Arabic,
Hebrew, Persian, Urdu) come from `LANGUAGES` and `RTL_LANGUAGES` in `public/config.js`. To add a
language: add it there and to `locales` in `wuchale.config.js`, then run the two commands.

The four animal languages (Meow, Woof, Hiss, Squeak) are English that the game's own `speak.js`
turns into animal talk; `npm run words:carry` writes their files the same way, for any sentence. Their pages say
`lang="en"`. wuchale's own reports call `cat` Catalan, which changes nothing a visitor sees.

A page's loading code may run before the page is opened, so it must never be the only thing that
sets the language: `src/lib/i18n/speak.ts` keeps the screen and its language together, and links
between languages do not fetch ahead.

## Layout

```
apps/web/src/
  routes/            addresses: +page.svelte is the door, [lang]/ holds every screen
  lib/ui/            the app's own components, built on Bits UI (Action = the one button)
  lib/i18n/          the list of languages, their direction and addresses
  lib/game/          the game's rules and lists, taken from `packages/core`, which the server shares
  locales/           *.po translations and the loaders wuchale writes
  hooks.server.ts    renders each page in its language while the site is built
apps/web/scripts/    carry-words.mjs (words:carry), strict-pages.mjs (end of build),
                     check-build.mjs (build:check), serve.mjs (preview)
```

## Where this is going

Each step is its own draft and can be done without the others, except where it says so.

1. **Done:** the build itself, with one proof page.
2. **Done:** all 39 languages, and `npm run words:carry`, which brings a sentence's translations over
   from `public/i18n.js` the moment a screen here says it. The words of the plain pages in
   `scripts/page-words/` come over with their pages in step 5.
3. **Begun:** `packages/core` names the code both sides share (`pip-core/life`, `pip-core/config` and
   seven more) and a test keeps it free of packages, Node and the browser. The files stay in `public/`
   while plain pages load them, and move when the last such page has gone. More parts join as screens
   need them.
4. **Begun:** the server's files are grouped into modules in `server/modules.json`, a test keeps the
   groups and the ties between them true, and serving files was moved out of `server.js` into its own
   part. The files keep their addresses. See `server/README.md` for the ties still to loosen and for
   moving routes out of `server.js` part by part.
5. **Screens, one at a time:** each screen of `public/app.js` becomes a route under `[lang]/`, with its
   words, and the old one is removed in the same change. Needs 2 and 3.
6. **The app (Tauri, Rust):** `src-tauri` moves to `apps/desktop`, and `frontendDist` points at this
   `build/`. Rust commands are grouped in modules the same way. Needs 5 for the screens it shows.
7. **Done:** the release script builds this folder and serves the listed screens. See below.

## Release on the server

[`deploy/web-screens.txt`](../../deploy/web-screens.txt) lists the screens visitors get. A finished, tested screen
goes live by adding its address there, such as `/games/`; the old page keeps its own address. While the list is
empty the server builds nothing.

With a screen on the list, `deploy/game-deploy.sh` runs this inside a copy of `apps/web`, as a user who can
change nothing else, before the tests:

```
npm ci --ignore-scripts
npm run build
npm run build:check
```

It keeps `_app/` and the listed screens in every language, and Caddy serves those files on
gameoflife.digital before it looks at the plain pages. [Details](../../deploy/HOSTINGER.md#new-screens-appsweb).

What a screen has to respect:

- The build reads only `apps/web`, `packages`, `public` and the root `package.json`.
- The page may load scripts, styles, pictures and data from its own site only, and carries no code of its own
  (see "Scripts only from the game's own files"). A screen that needs Google sign-in or the bot check needs
  a wider rule in `deploy/Caddyfile` and `deploy/vps-setup.sh` first.
- `build/404.html` is not copied into `.web`. On the live site an unknown address under a language folder gets
  the plain site's not-found page from `not-found/`, which Caddy sends for every missing page.
- `src/routes/[lang]/+page.svelte` is still the proof page. A test refuses `/` on the list until a real front page
  has replaced it.
- Import pictures and other files from `src/`, so the build puts them in `_app/`. `static/` is not served.
- All screens are in the shared scripts, so a link from a released screen to an unreleased one would open it.
  Give such a link `data-sveltekit-reload`: the server then answers with the plain page.
