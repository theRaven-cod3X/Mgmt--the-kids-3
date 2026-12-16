// Writes Pip's heroes' and the muses' pages on malign.io from crossroads/heroes.js and crossroads/muses.js:
// heroes.html and one crossroads/hero-<key>.html each; muses.html and one crossroads/muse-<key>.html each (Saul's is
// the music page). The pictures are drawn into the pages, so they show without JavaScript too.
// Change either list, then run:  node scripts/heroes.mjs
// (test/heroes.test.js fails when the pages are older than the list, or the list differs from the game's PIP_FRIENDS.)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HEROES, NOTE, LEAD, STATE, stateOf, dedication, artSvg } from '../crossroads/heroes.js';
import { MUSES } from '../crossroads/muses.js';

/** @param {string} s */
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** @param {{ title: string, description: string, body: string }} page */
const page = ({ title, description, body }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="author" content="RTPP">
<meta name="theme-color" content="#0F1B3D">
<link rel="icon" href="wolf.svg" type="image/svg+xml">
<link rel="stylesheet" href="journey.css">
<link rel="stylesheet" href="heroes.css">
<link rel="stylesheet" href="shell.css">
</head>
<!-- Written by node scripts/heroes.mjs from heroes.js: do not edit by hand. -->
<body class="journey heroes">
<div class="j-page j-single">
  <main class="j-main">
${body}
    <p class="h-note">${esc(NOTE)} <span class="sign">RTPP 🙏❤️</span></p>
    <footer class="j-foot">
      <img class="wolf" src="wolf.svg" width="56" height="56" alt="A wolf’s head drawn in square cells, RTPP’s mark">
      <p class="soft">This page keeps nothing and sends nothing.</p>
    </footer>
  </main>
</div>
<script type="module" src="shell.js"></script>
</body>
</html>
`;

const living = HEROES.filter((h) => !h.memory), reached = living.filter((h) => h.reached).length;
/** @type {Record<string, string>} */
export const PAGES = {};
PAGES['heroes.html'] = page({
  title: 'Pip’s heroes · malign.io',
  description: 'Pip’s heroes: the dedication of Violent Night. Seven names and offices, each with a page of its own and a symbol drawn in cells. Nobody named takes part in the game or stands behind it.',
  body: `    <header class="j-top">
      <p class="h-kicker">The goal</p>
      <h1>Pip’s heroes</h1>
      <p class="lead">${esc(LEAD)}</p>
    </header>
    <ol class="h-grid">
${HEROES.map((h, i) => `      <li><a class="h-card ${stateOf(h)}" href="hero-${h.key}.html" style="--i:${i}">${artSvg(h, 'h-art small', true)}<b>${esc(h.who)}</b><small>${esc(h.title)}</small><span class="h-state">${STATE[stateOf(h)]}</span></a></li>`).join('\n')}
    </ol>
    <p class="h-count"><strong>Reached: ${reached} of ${living.length}</strong> <span class="h-track" aria-hidden="true">${living.map((h) => `<span${h.reached ? ' class="done"' : ''}></span>`).join('')}</span></p>
    <p class="soft">The more friends Pip has, the nicer the world is.</p>
    <nav class="h-also" aria-label="Also in Pip’s sky"><a href="muses.html">✨ The muses</a><a href="music.html">🎵 The muse and the music</a><a href="map.html">🗺️ Pip’s map</a></nav>`,
});
HEROES.forEach((h, i) => {
  const prev = HEROES[(i + HEROES.length - 1) % HEROES.length], next = HEROES[(i + 1) % HEROES.length];
  PAGES[`hero-${h.key}.html`] = page({
    title: `${h.who} · Pip’s heroes`,
    description: `Pip’s dedication to ${h.who}, ${h.title}. ${NOTE}`,
    body: `    <header class="j-top h-top">
      <p class="h-kicker">Pip’s heroes · ${i + 1} of ${HEROES.length}</p>
      <h1>${esc(h.who)}</h1>
      <p class="h-title">${esc(h.title)}</p>
    </header>
    <figure class="h-stage ${stateOf(h)}">
      ${artSvg(h)}
      <figcaption>${esc(h.drawn)}, drawn in cells by Pip. A symbol, never a likeness.</figcaption>
    </figure>
    <p class="h-state big">${STATE[stateOf(h)]}</p>
    <section class="h-dedication" aria-labelledby="dedication-title">
      <h2 id="dedication-title">Pip’s dedication</h2>
      <p>${esc(dedication(h))}</p>
    </section>
    <nav class="h-bar" aria-label="Pip’s heroes">
      <a class="h-prev" href="hero-${prev.key}.html"><span aria-hidden="true">‹</span> ${esc(prev.who)}</a>
      <a class="h-all" href="heroes.html" aria-label="All of Pip’s heroes"><span aria-hidden="true">★</span></a>
      <a class="h-next" href="hero-${next.key}.html">${esc(next.who)} <span aria-hidden="true">›</span></a>
    </nav>`,
  });
});

// The muses: who and what inspires the game. Their pages follow the heroes' pages, with why each one is a muse, and
// for the mythic ones a letter from one myth to another, from the Raven.
const own = MUSES.filter((m) => !m.page);
/** @param {(typeof MUSES)[number]} m */
const museHref = (m) => m.page || `muse-${m.key}.html`;
PAGES['muses.html'] = page({
  title: 'The muses · malign.io',
  description: 'The muses of Violent Night: who and what inspires the game, each with a page of its own, a symbol drawn in cells, and why they are a muse.',
  body: `    <header class="j-top">
      <p class="h-kicker">Who inspires the game</p>
      <h1>The muses</h1>
      <p class="lead">A game is made of rules, and of everything that gave someone the idea. These are the maker’s muses: a page each, and why.</p>
    </header>
    <ol class="h-grid">
${MUSES.map((m, i) => `      <li><a class="h-card${m.mythic ? ' mythic' : ''}" href="${museHref(m)}" style="--i:${i}">${artSvg(m, 'h-art small', true)}<b>${esc(m.who)}</b><small>${esc(m.title)}</small><span class="h-state">${m.mythic ? '✨ A myth' : `${m.icon} A muse`}</span></a></li>`).join('\n')}
    </ol>
    <p class="soft">Pip’s heroes are the game’s goal; the muses are where it comes from.</p>
    <nav class="h-also" aria-label="Also in Pip’s sky"><a href="heroes.html">⭐ Pip’s heroes</a><a href="music.html">🎵 The muse and the music</a><a href="map.html">🗺️ Pip’s map</a></nav>`,
});
own.forEach((m) => {
  const i = own.indexOf(m), prev = own[(i + own.length - 1) % own.length], next = own[(i + 1) % own.length];
  PAGES[`muse-${m.key}.html`] = page({
    title: `${m.who} · The muses`,
    description: `${m.who}, a muse of Violent Night: ${m.why}`,
    body: `    <header class="j-top h-top">
      <p class="h-kicker">The muses · ${i + 1} of ${own.length}</p>
      <h1>${esc(m.who)}</h1>
      <p class="h-title">${esc(m.title)}</p>
    </header>
    <figure class="h-stage ${m.mythic ? 'memory' : 'way'}">
      ${artSvg(m)}
      <figcaption>${esc(m.drawn)}, drawn in cells by Pip. A symbol, never a likeness.</figcaption>
    </figure>
    <section class="h-dedication" aria-labelledby="why-title">
      <h2 id="why-title">Why a muse</h2>
      <p>${esc(m.why)}</p>
    </section>
    <section class="h-dedication${m.mythic ? ' h-letter' : ''}" aria-labelledby="dedication-title">
      <h2 id="dedication-title">${m.mythic ? 'A letter, from one myth to another' : 'The dedication'}</h2>
      <p>${esc(m.letter)}</p>\n      <p class="h-from">${m.mythic ? '— the Raven, RTPP 🙏❤️' : '— RTPP 🙏❤️'}</p>
    </section>
${m.also ? `    <p class="h-also"><a href="${m.also[0]}">🏛️ ${esc(m.also[1])}</a></p>\n` : ''}    <nav class="h-bar" aria-label="The muses">
      <a class="h-prev" href="muse-${prev.key}.html"><span aria-hidden="true">‹</span> ${esc(prev.who)}</a>
      <a class="h-all" href="muses.html" aria-label="All the muses"><span aria-hidden="true">✨</span></a>
      <a class="h-next" href="muse-${next.key}.html">${esc(next.who)} <span aria-hidden="true">›</span></a>
    </nav>`,
  });
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [name, html] of Object.entries(PAGES)) writeFileSync(new URL(`../crossroads/${name}`, import.meta.url), html);
  console.log(`${Object.keys(PAGES).length} pages written in crossroads/.`);
}
