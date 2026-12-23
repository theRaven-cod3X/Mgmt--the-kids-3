# apps/web · the SvelteKit build

The new home of the screens, built with SvelteKit 5 (Svelte 5), Vite, Tailwind CSS, Bits UI and wuchale.
It stands beside the plain pages in `public/` and replaces none of them yet: nothing here is served
by the game server until a screen has moved and the owner says so.

## Commands (run inside `apps/web`)

| Command | What it does |
| --- | --- |
| `npm ci` | Installs exactly the packages in `package-lock.json` |
| `npm run dev` | The pages on http://localhost:5173, redrawn as you type |
| `npm run build` | Writes the finished site into `build/`: plain files, one folder for each language |
| `npm run preview` | Serves `build/` on http://localhost:4173 |
| `npm run check` | Type check of every component (0 errors expected) |
| `npm run words` | Collects the words from the components into `src/locales/*.po` |
| `npm run words:check` | Fails when a translation file is broken |

Node 22.13 or newer. The build needs no settings and no secrets.

## Addresses

Every screen lives under its language: `/en/`, `/cs/`, and a place on the screen is a fragment, such as
`/en/#game`. `/` is the door that only lists the languages. The build fails if a link points to a
fragment that is not on the page.

## Translations (wuchale)

Write the words in English straight in the component. `npm run words` puts each new sentence into
`src/locales/<language>.po`; fill in `msgstr` there. Nothing is sent to a translation service
(`ai: null` in `wuchale.config.js`). To add a language: add its code to `locales` in
`wuchale.config.js` and its own name to `src/lib/i18n/languages.ts`, run `npm run words`, translate.
The four here (en, cs, sk, de) prove the path; the game's other languages come over from
`public/i18n.js` and `scripts/page-words/` in step 2 below.

## Layout

```
apps/web/src/
  routes/            addresses: +page.svelte is the door, [lang]/ holds every screen
  lib/ui/            the app's own components, built on Bits UI (Action = the one button)
  lib/i18n/          the list of languages, their direction and addresses
  lib/game/          the game's rules, taken from the file the server also uses
  locales/           *.po translations and the loaders wuchale writes
  hooks.server.ts    renders each page in its language while the site is built
```

## Where this is going

Each step is its own draft and can be done without the others, except where it says so.

1. **Done here:** the build itself, with one proof page in four languages.
2. **All languages:** a script turns `public/i18n.js` and `scripts/page-words/` into `.po` files, so
   no translation is lost.
3. **`packages/core`:** the code both sides share (`life.js`, `traits.js`, `config.js`, `bech32.js`
   and the like) moves out of `public/` into one package with no dependencies. The server and the
   screens import it from there.
4. **The server in modules:** `server/` stays plain Node with no packages and no build. Its files are
   grouped by what they do (`accounts/`, `chain/`, `storage/`, `pip/`, `dao/`, `office/`) and
   `server.js` becomes a short file that joins their routes. The daily records, password hashing,
   numbered database changes and key ring land in `chain/`, `accounts/` and `storage/`.
5. **Screens, one at a time:** each screen of `public/app.js` becomes a route under `[lang]/`, with its
   words, and the old one is removed in the same change. Needs 2 and 3.
6. **The app (Tauri, Rust):** `src-tauri` moves to `apps/desktop`, and `frontendDist` points at this
   `build/`. Rust commands are grouped in modules the same way. Needs 5 for the screens it shows.
7. **Release:** the server builds this folder before the tests and serves `build/`. See below.

## Release on the server (not active yet)

Today a release is the files of one signed commit, tested and served as they are. With this build a
release also has to run, inside `apps/web`, as a user who can change nothing else:

```
npm ci --ignore-scripts
npm run build
```

and serve `apps/web/build/`. That needs Node 22.13 or newer with npm on the server, and network access
to registry.npmjs.org while a release is made (or a copy of the packages kept on the server).
`package-lock.json` pins every package by its checksum. `deploy/game-deploy.sh` does none of this
yet, so merging this folder changes nothing on the live site.
