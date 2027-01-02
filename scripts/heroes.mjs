// Writes Pip's heroes' pages (malign.io) and the muses' pages (malign.me/makers/) from crossroads/heroes.js and crossroads/muses.js:
// heroes.html and one crossroads/hero-<key>.html each; muses.html and one crossroads/muse-<key>.html each (SAUL's is
// the music page); and people.html, the front page of malign.me: the author, the muses and the visitor's own profile.
// The pictures are drawn into the pages, so they show without JavaScript too.
// Change either list, then run:  node scripts/heroes.mjs
// (test/heroes.test.js fails when the pages are older than the list, or the list differs from the game's PIP_FRIENDS.)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HEROES, NOTE, LEAD, STATE, stateOf, dedication, artSvg } from '../crossroads/heroes.js';
import { MUSES } from '../crossroads/muses.js';
import { MAKERS } from '../crossroads/navigation.js';

const MARS = 'https://malign.io/';

/** @param {string} s */
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// A sentence about the DAO or the dukát: shell.js hides it from kids and teenagers.
const grown = (/** @type {string | undefined} */ s) => (s ? `\n      <p data-grown>${esc(s)}</p>` : '');
/** @param {{ name: string, title: string, description: string, collection: 'heroes' | 'muses', gallery?: boolean, script?: string, style?: string, body: string }} page */
const page = ({ name, title, description, collection, gallery, script, style, body }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)} · PIP THE BOT LLM</title>
<meta name="description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="PIP the Bot LLM">
<meta property="og:title" content="${esc(title)} · PIP THE BOT LLM">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${collection === 'muses' ? MAKERS : 'https://malign.io/'}${name}">
<meta property="og:image" content="https://malign.io/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Pip on Mars with his rocket, choosing where to land on Earth">
<meta name="twitter:card" content="summary_large_image">
<meta name="author" content="R.P.T.P">
<meta name="theme-color" content="#131A45">
<link rel="icon" href="wolf.svg" type="image/svg+xml">
<link rel="stylesheet" href="journey.css">
<link rel="stylesheet" href="heroes.css">${style ? `\n<link rel="stylesheet" href="${style}">` : ''}
<link rel="stylesheet" href="shell.css">
<link rel="stylesheet" href="cream.css">
</head>
<!-- Written by node scripts/heroes.mjs from heroes.js: do not edit by hand. -->
<body class="journey heroes${collection === 'heroes' ? (gallery ? ' h-gallery' : ' h-reader') : ''} rv vn-night" data-place="${gallery || name === 'muses.html' || name === 'people.html' ? 'heroes' : 'nightsky'}" data-page="${gallery || name === 'muses.html' || name === 'people.html' ? 'heroes' : 'dedication'}">
<div class="j-page j-single">
  <main class="j-main">
${body}
    <p class="h-note">${esc(NOTE)} <span class="sign">R.P.T.P 🙏❤️</span></p>
    <nav class="h-also" aria-label="Also in Pip’s sky">
      <a href="${collection === 'muses' ? MARS : ''}music.html">🎵 Music for SAUL</a>
      ${collection === 'muses' ? `<a href="${MARS}heroes.html">⭐ Unsung Heroes</a>` : `<a href="${MAKERS}muses.html">✨ The muses</a>`}
      <a href="${collection === 'muses' ? MARS : 'https://malign.io/'}map.html">🗺️ Pip’s map</a>
      <a href="https://raven.malign.io/roadmap.html" data-raven-roadmap rel="noreferrer">Roadmap</a>${collection === 'heroes' && gallery ? '\n      <a href="https://raven.malign.io/author.html#dedications" data-raven-letter rel="noreferrer">A letter from the author</a>' : ''}
    </nav>
    <footer class="j-foot">
      <img class="wolf" src="wolf.svg" width="56" height="56" alt="A wolf’s head drawn in square cells, R.P.T.P’s mark">
      <p class="soft">This page keeps nothing and sends nothing.</p>
    </footer>
  </main>
</div>
<script type="module" src="shell.js"></script>${script ? `\n<script type="module" src="${script}"></script>` : ''}
</body>
</html>
`;

// A star for each dedication. The words beside it give the same position without the drawing.
const stars = HEROES.map((_, i) => `${10 + i * 22},${[14, 8, 18, 12, 21, 6, 12][i]}`);
const constellation = (current = -1) => `<svg class="h-stars" viewBox="0 0 152 28" aria-hidden="true">
        <polyline fill="none" stroke="currentColor" points="${stars.join(' ')}"/>
        ${stars.map((point, i) => `<path transform="translate(${point})" class="${i === current ? 'lit' : ''}" style="--i:${i}" d="M0 -5 1.4 -1.4 5 0 1.4 1.4 0 5 -1.4 1.4 -5 0 -1.4 -1.4Z"/>`).join('')}
      </svg>`;

const living = HEROES.filter((h) => !h.memory), reached = living.filter((h) => h.reached).length;
/** @type {Record<string, string>} */
export const PAGES = {};
PAGES['heroes.html'] = page({
  name: 'heroes.html',
  collection: 'heroes', gallery: true, script: 'heart-post.js', title: 'Unsung Heroes',
  description: 'Seven dedications from the maker of PIP THE BOT LLM. Nobody named here takes part in the game or stands behind it.',
  body: `    <header class="j-top">
      <p class="h-kicker">Seven dedications ${constellation()}</p>
      <h1>Unsung Heroes</h1>
      <div class="pl-land" aria-hidden="true"></div>
      <p class="lead">${esc(LEAD)}</p>
      <a class="h-start" href="hero-${HEROES[0].key}.html">Read in order <span aria-hidden="true">→</span></a>
    </header>
    <section class="h-play" id="post" aria-labelledby="post-title" hidden>
      <h2 id="post-title">Deliver the hearts</h2>
      <p>Tap a symbol, and Pip carries a heart to it.</p>
    </section>
    <ol class="h-grid" role="list" aria-label="Choose a dedication">
${HEROES.map((h, i) => `      <li><a class="h-card ${stateOf(h)}" href="hero-${h.key}.html" style="--i:${i}"><span class="h-number" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span>${artSvg(h, 'h-art small', true)}<b>${esc(h.who)}</b><small>${esc(h.title)}</small><span class="h-state">${STATE[stateOf(h)]}</span><span class="h-arrow" aria-hidden="true">›</span></a></li>`).join('\n')}
    </ol>
    <p class="h-count"><strong>Hearts delivered · ${reached} of ${living.length}</strong> <span class="h-track" aria-hidden="true">${living.map((h) => `<span${h.reached ? ' class="done"' : ''}></span>`).join('')}</span></p>
    <p class="soft">The more friends Pip has, the nicer the world is.</p>`,
});
HEROES.forEach((h, i) => {
  const prev = HEROES[(i + HEROES.length - 1) % HEROES.length], next = HEROES[(i + 1) % HEROES.length];
  PAGES[`hero-${h.key}.html`] = page({
    name: `hero-${h.key}.html`,
    collection: 'heroes', title: `${h.who} · Unsung Heroes`,
    description: `Pip’s dedication to ${h.who}, ${h.title}. ${NOTE}`,
    body: `    <header class="j-top h-top">
      <p class="h-kicker">Unsung Heroes · ${i + 1} of ${HEROES.length} ${constellation(i)}</p>
      <h1>${esc(h.who)}</h1>
      <p class="h-title">${esc(h.title)}</p>
    </header>
    <div class="h-profile">
    <figure class="h-stage ${stateOf(h)}">
      ${artSvg(h, 'h-art', true)}
      <figcaption>${esc(h.drawn)}, drawn in cells by Pip the Bot.</figcaption>
    </figure>
    <section class="h-dedication" aria-labelledby="dedication-title">
      <h2 id="dedication-title">Pip’s dedication</h2>
      <p>${esc(dedication(h))}</p>
      <p class="h-state big">${STATE[stateOf(h)]}</p>
    </section>
    </div>
    <nav class="h-bar" aria-label="Unsung Heroes">
      <a class="h-prev" href="hero-${prev.key}.html" rel="prev" aria-label="Previous · ${esc(prev.who)}"><span aria-hidden="true">‹</span> <strong>Previous<b>${esc(prev.who)}</b></strong></a>
      <a class="h-index" href="heroes.html">All heroes</a>
      <a class="h-next" href="hero-${next.key}.html" rel="next" aria-label="Next · ${esc(next.who)}"><strong>Next<b>${esc(next.who)}</b></strong> <span aria-hidden="true">›</span></a>
    </nav>`,
  });
});

// The muses: who and what inspires the game. Their pages follow the heroes' pages, with why each one is a muse, and
// for the mythic ones a letter from one myth to another, from the Raven.
const own = MUSES.filter((m) => !m.page);
/** @param {(typeof MUSES)[number]} m */
const museHref = (m) => m.page ? MARS + m.page : `muse-${m.key}.html`;
PAGES['muses.html'] = page({
  name: 'muses.html',
  collection: 'muses', script: 'muse-light.js', title: 'The muses',
  description: 'Meet the muses who inspired PIP THE BOT LLM. Each has a dedication and a symbol drawn in cells.',
  body: `    <header class="j-top">
      <p class="h-kicker">Who inspires the game</p>
      <h1>The muses</h1>
      <div class="pl-land" aria-hidden="true"></div>
      <p class="lead">Meet the people, stories and places that gave the maker of PIP THE BOT LLM the idea for the game.</p>
    </header>
    <section class="h-play" id="light" aria-labelledby="light-title" hidden>
      <h2 id="light-title">Who left this light?</h2>
      <p>A picture lights up a few squares at a time. Which muse does it belong to?</p>
    </section>
    <ol class="h-grid">
${MUSES.map((m, i) => `      <li><a class="h-card${m.mythic ? ' mythic' : ''}" href="${museHref(m)}" style="--i:${i}">${artSvg(m, 'h-art small', true)}<b>${esc(m.who)}</b><small>${esc(m.title)}</small><span class="h-state">${m.mythic ? '✨ A myth' : `${m.icon} A muse`}</span></a></li>`).join('\n')}
    </ol>
    <p class="soft">The muses inspired this game. The Unsung Heroes are the people Pip hopes to reach.</p>`,
});
// malign.me's front page (deploy/vps-setup.sh, playground/garden-moved.js). The author's profile says only what the author's
// own letter, the muses' pages and the public profile picture (brand/raven/) already say: no real name, place, age or photograph.
PAGES['people.html'] = page({
  name: 'people.html',
  collection: 'muses', script: 'people.js', style: 'passport-steps.css', title: 'Pip’s people',
  description: 'Meet the author, the muses and the pilots of PIP THE BOT LLM.',
  body: `    <header class="j-top">
      <h1>Pip’s people</h1>
      <div class="pl-land" aria-hidden="true"></div>
      <p class="lead">Meet the author, the muses and the pilots of PIP THE BOT LLM.</p>
    </header>
    <section class="h-person" id="author" aria-labelledby="author-title">
      <img src="raven.svg" width="200" height="200" alt="A raven looking up at a star, under the moon">
      <div>
        <h2 id="author-title">About the author</h2>
        <p class="h-called" translate="no">R.P.T.P 🙏❤️</p>
        <p class="h-title">The Raven, looking for Odin</p>
        <blockquote>I have a dream for this game. Two people, years apart, pull their chairs a little closer to see what three tiny squares will do.</blockquote>
        <dl>
          <div><dt>Life’s work</dt><dd translate="no">PIP THE BOT LLM</dd></div>
          <div><dt>Favourite artist</dt><dd translate="no">SAUL</dd></div>
          <div><dt>Motto</dt><dd>Art is music is God is love.</dd></div>
        </dl>
        <p class="h-go"><a href="https://raven.malign.io/author.html" data-raven-letter rel="noreferrer">A letter from the author</a></p>
      </div>
    </section>
    <section class="h-part" id="muses" aria-labelledby="muses-title">
      <h2 id="muses-title">The muses</h2>
      <p>Meet the people, stories and places that gave the maker of PIP THE BOT LLM the idea for the game.</p>
      <ol class="h-grid">
${MUSES.map((m, i) => `        <li><a class="h-card${m.mythic ? ' mythic' : ''}" href="${museHref(m)}" style="--i:${i}">${artSvg(m, 'h-art small', true)}<b>${esc(m.who)}</b><small>${esc(m.title)}</small></a></li>`).join('\n')}
      </ol>
      <p class="h-go"><a href="muses.html#light">Who left this light?</a></p>
    </section>
    <section class="h-part" id="pilots" aria-labelledby="pilots-title">
      <h2 id="pilots-title">The pilots</h2>
      <p>A profile shows an animal and a made-up name, never a real name or an age.</p>
      <div class="pass-pair" id="profiles" hidden></div>
      <p class="h-quiet" id="profile-note" hidden>Only this device shows it. Nobody else can see your profile.</p>
      <p class="h-go"><a href="passport.html" id="profile-way">Make a passport</a></p>
      <div class="h-board" data-grown>
        <h3>The visitors’ board</h3>
        <p id="board-note">Here grown-ups will be able to show their profile to everyone. The board is not open yet.</p>
      </div>
    </section>`,
});
own.forEach((m) => {
  const i = own.indexOf(m), prev = own[(i + own.length - 1) % own.length], next = own[(i + 1) % own.length];
  PAGES[`muse-${m.key}.html`] = page({
    name: `muse-${m.key}.html`,
    collection: 'muses', title: `${m.who} · The muses`,
    description: `${m.who}, a muse of PIP THE BOT LLM. ${m.why}`,
    body: `    <header class="j-top h-top">
      <p class="h-kicker">The muses · ${i + 1} of ${own.length}</p>
      <h1>${esc(m.who)}</h1>
      <p class="h-title">${esc(m.title)}</p>
    </header>
    <div class="h-profile">
    <figure class="h-stage ${m.mythic ? 'memory' : 'way'}">
      ${artSvg(m)}
      <figcaption>${esc(m.drawn)}, drawn in cells by Pip the Bot.</figcaption>
    </figure>
    <section class="h-dedication" aria-labelledby="why-title">
      <h2 id="why-title">Why a muse</h2>
      <p>${esc(m.why)}</p>${grown(m.whyGrown)}
    </section>
    </div>
    <section class="h-dedication${m.mythic ? ' h-letter' : ''}" aria-labelledby="dedication-title">
      <h2 id="dedication-title">${m.mythic ? 'A letter, from one myth to another' : 'The dedication'}</h2>
      <p>${esc(m.letter)}</p>${grown(m.letterGrown)}\n      <p class="h-from">${m.mythic ? '— the Raven, R.P.T.P 🙏❤️' : '— R.P.T.P 🙏❤️'}</p>
    </section>
${m.also ? `    <p class="h-also" data-grown><a href="${m.also[0]}">🏛️ ${esc(m.also[1])}</a></p>\n` : ''}    <nav class="h-bar" aria-label="The muses">
      <a class="h-prev" href="muse-${prev.key}.html" aria-label="Previous · ${esc(prev.who)}"><span aria-hidden="true">‹</span> <b>${esc(prev.who)}</b><small>Previous</small></a>
      <a class="h-all" href="muses.html" aria-label="All the muses"><span aria-hidden="true">✨</span></a>
      <a class="h-next" href="muse-${next.key}.html" aria-label="Next · ${esc(next.who)}"><b>${esc(next.who)}</b><small>Next</small> <span aria-hidden="true">›</span></a>
    </nav>`,
  });
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [name, html] of Object.entries(PAGES)) writeFileSync(new URL(`../crossroads/${name}`, import.meta.url), html);
  console.log(`${Object.keys(PAGES).length} pages written in crossroads/.`);
}
