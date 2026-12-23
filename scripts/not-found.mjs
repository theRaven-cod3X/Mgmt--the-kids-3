// Writes the page behind an address that leads nowhere, one for each of Pip's sites, into not-found/. The web server
// answers with it and status 404 (render_lost in deploy/vps-setup.sh). Its words are in not-found/not-found.js.
// Each page offers one way on: the home page of the site it is on. So a children's site leads only to itself.
// Run `node scripts/not-found.mjs` after a change; `--check` fails when a written file is out of date.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PLACES } from './lands.mjs';

const root = new URL('../not-found/', import.meta.url);
/** The page's name, the land it stands in and the site's own stylesheet. */
const PAGES = /** @type {const} */ ([
  ['game', 'village', 'game'], ['crossroads', 'mars', 'shell'], ['kids', 'garden', 'shell'], ['teens', 'workshop', 'shell'],
  ['shop', 'shop', 'shell'], ['shop-kids', 'ideas', 'shell'], ['shop-teens', 'ideas', 'shell'], ['shop-adults', 'books', 'shell'],
  ['raven-crossroads', 'mars', 'raven'], ['raven-garden', 'garden', 'raven'], ['raven-workshop', 'workshop', 'raven'],
  ['raven-ideas', 'ideas', 'raven'], ['raven-adults', 'temple', 'raven'], ['raven-seniors', 'temple', 'raven'],
]);
const SHEETS = { game: 'lands.css', shell: 'shell.css', raven: 'raven.css' };
const ICONS = { game: 'wolf.svg', shell: 'wolf.svg', raven: 'raven.svg' };

/** 404, drawn in squares: a row is a string and # a living one. */
const CODE = ['#.#.###.#.#', '#.#.#.#.#.#', '###.#.#.###', '..#.#.#...#', '..#.###...#'];
const code = CODE.flatMap((row, y) => [...row].flatMap((cell, x) => cell === '#' ? [`M${x * 10} ${y * 10}h9v9h-9z`] : [])).join('');

/** @returns {Record<string, string>} */
export const pages = () => Object.fromEntries(PAGES.map(([name, place, site]) => [name + '.html', `<!doctype html>
<html lang="en"${site === 'game' ? ' data-theme="night"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Page not found</title>
<meta name="robots" content="noindex">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="${PLACES[place].night.sky}">
<link rel="icon" href="/${ICONS[site]}" type="image/svg+xml">
<link rel="stylesheet" href="/${SHEETS[site]}">
<link rel="stylesheet" href="/not-found.css">
</head>
<!-- Written by scripts/not-found.mjs. -->
<body class="lost${site === 'shell' ? ' rv vn-night' : ''}" data-place="${place}" data-site="${site}">
<main>
  <svg class="lost-code" viewBox="0 0 109 49" role="img" aria-label="404"><path d="${code}"/></svg>
  <h1>Page not found</h1>
  <div class="pl-land" aria-hidden="true"></div>
  <p class="lost-says">Nothing lives at this address. Maybe a letter is wrong, or the page has moved.</p>
  <a class="go-on" href="/">Go to the home page</a>
</main>
<script src="/not-found.js"></script>
</body>
</html>
`]));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [name, html] of Object.entries(pages())) {
    const file = new URL(name, root);
    if (process.argv.includes('--check')) {
      if (readFileSync(file, 'utf8') !== html) throw Error('Run node scripts/not-found.mjs to refresh ' + name);
    } else writeFileSync(file, html);
  }
}
