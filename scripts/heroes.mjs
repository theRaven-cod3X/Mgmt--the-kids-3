// Writes Pip's heroes' pages on malign.io from crossroads/heroes.js: heroes.html (all of them) and one page each,
// crossroads/hero-<key>.html. The pictures are drawn into the pages, so they show without JavaScript too.
// Change crossroads/heroes.js, then run:  node scripts/heroes.mjs
// (test/heroes.test.js fails when the pages are older than the list, or the list differs from the game's PIP_FRIENDS.)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HEROES, NOTE, LEAD, STATE, stateOf, dedication, artSvg } from '../crossroads/heroes.js';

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
${HEROES.map((h, i) => `      <li><a class="h-card ${stateOf(h)}" href="hero-${h.key}.html" style="--i:${i}">${artSvg(h, 'h-art small')}<b>${esc(h.who)}</b><small>${esc(h.title)}</small><span class="h-state">${STATE[stateOf(h)]}</span></a></li>`).join('\n')}
    </ol>
    <p class="h-count"><strong>Reached: ${reached} of ${living.length}</strong> <span class="h-track" aria-hidden="true">${living.map((h) => `<span${h.reached ? ' class="done"' : ''}></span>`).join('')}</span></p>
    <p class="soft">The more friends Pip has, the nicer the world is.</p>`,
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [name, html] of Object.entries(PAGES)) writeFileSync(new URL(`../crossroads/${name}`, import.meta.url), html);
  console.log(`${Object.keys(PAGES).length} pages written in crossroads/.`);
}
