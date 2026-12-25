// Edit the public letters and itineraries here. Run node scripts/raven.mjs when
// the source changes. The release already contains every page, with no build on the VPS.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { HEROES, NOTE } from '../crossroads/heroes.js';
import { STAGES, labelsFor, progress } from '../crossroads/roadmap.js';
import { TRACKS, signalFor } from '../crossroads/music.js';
import { mars, otherMaps, shelvesFor, sites, stopFor } from './raven/places.mjs';
import { LITTLE_GAMES } from '../crossroads/navigation.js';
import { PLACES, RAVEN_PLACES } from './lands.mjs';
import { menuStop, siteMenu } from './site-menu.mjs';

/** @typedef {import('./raven/places.mjs').Site} Site */
const icons = new Map([...readFileSync(new URL('./raven/icons.svg', import.meta.url), 'utf8')
  .matchAll(/<symbol id="([a-z]+)" viewBox="0 0 24 24">(.+?)<\/symbol>/g)].map(([, k, v]) => [k, v]));
/** @param {string} name */
function icon(name) {
  const shape = icons.get(name);
  if (!shape) throw Error('Missing icon ' + name);
  return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">${shape}</svg>`;
}
/** @param {string} s */
const esc = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const signature = 'R.P.T.P 🙏❤️';
const pages = [
  ['index', 'Project map', './'], ['roadmap', 'Roadmap', 'roadmap.html'], ['author', 'About the author', 'author.html']
];

/** @param {Site} site */
const isGrown = site => site.key === 'adults' || site.key === 'seniors';

/** Navigation is fixed at publication time, independently of any URL fragment.
 * The grown-ups' menu is the one from the game. A young edition has five of its own stops and its own whole list.
 * @param {Site} site @param {string} key The page: index, roadmap or author. */
function places(site, key) {
  const here = pages.find(([name]) => name === key)?.[2];
  if (isGrown(site)) return siteMenu('raven', site.key === 'seniors', here);
  // Home and the journey already have dedicated links in the header.
  const links = site.stops.filter(key => key !== site.key && key !== 'journey').slice(0, 5).map((key, i) => {
    const stop = stopFor(site, key);
    return `<a href="${stop.href}"${i === 4 ? ' class="pip-wide"' : ''} rel="noreferrer">${icon(stop.icon || key)}<span>${esc(stop.name)}</span></a>`;
  });
  /** @type {import('./site-menu.mjs').Entry[]} */
  const games = LITTLE_GAMES.map(game => [game.name, site.view === 'teens' && game.teens || game.href, game.picture]);
  /** This edition's own stops, in the shelf every menu keeps them in. @param {string[]} keys @returns {import('./site-menu.mjs').Entry[]} */
  const own = keys => keys.filter(key => site.stops.includes(key)).map(key => [stopFor(site, key).name, stopFor(site, key).href]);
  /** @type {import('./site-menu.mjs').Shelf[]} */
  const shelves = [
    { name: 'Play', links: own(['garden', 'workshop', 'puzzles', 'animals', 'family']) },
    { name: 'All of Pip’s games', links: games },
    { name: 'Discover', links: [['Mars', 'https://malign.io/'], ['Map', 'https://malign.io/map.html' + (site.view ? '#' + site.view : '')], ...own(['books', 'ideas'])] },
    { name: 'Community', links: [['Community', mars(site, 'community')], ...own(['talk', 'heroes']), ['The muses', mars(site, 'muses')]] },
    { name: 'Music', links: [...own(['music']), ['Artists', mars(site, 'artists')]] },
    { name: 'Raven', links: /** @type {import('./site-menu.mjs').Entry[]} */ ([...pages.map(([k, label, href]) => [k === 'author' ? 'Author' : label, href]),
      ...otherMaps(site).map(other => [other.name + ' map', `https://${other.host}/`])]) },
  ];
  return `<nav class="pip-sites tw:grid tw:grid-cols-6 tw:gap-1" aria-label="Pip’s places">${links.join('')}${menuStop('pip-menu', shelves, here)}</nav>`;
}
/** The edition's own land in squares, under a page's title. The page around it carries the place. */
const land = '<div class="pl-land" aria-hidden="true"></div>';

/** @param {Site} site @param {string} key @param {string} title @param {string} description @param {string} content */
function page(site, key, title, description, content) {
  const nav = pages.map(([k, label, href]) => `<a href="${href}"${k === key ? ' aria-current="page"' : ''}>${label}</a>`);
  const links = otherMaps(site).map(other => {
    const path = key === 'index' ? '' : key + '.html';
    return `<a href="https://${other.host}/${path}" rel="noreferrer" data-sibling="${other.stops.join(' ')}">${other.name} ${icon('go')}</a>`;
  });
  return `<!doctype html>
<html lang="en" class="${site.key === 'seniors' ? 'large' : 'regular'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="${PLACES[RAVEN_PLACES[site.key]].night.sky}">
<meta name="referrer" content="no-referrer">
<meta name="description" content="${esc(description)}">
<title>${esc(title)} · ${site.name} · Raven · PIP the Bot LLM</title>
<link rel="icon" href="raven.svg" type="image/svg+xml">
<link rel="stylesheet" href="raven.css">
<link rel="stylesheet" href="${key}.css">
<script defer src="raven.js"></script>
</head>
<!-- Written by node scripts/raven.mjs. Only the local, public pages for this host are served. -->
<body class="${key}" data-edition="${site.key}" data-place="${RAVEN_PLACES[site.key]}">
<a class="skip" href="#content">Skip to content</a>
<header class="mast">
  <div class="frame bar tw:flex tw:flex-wrap tw:items-center tw:justify-between">
    <a class="brand tw:flex tw:items-center" href="./" title="Raven project map"><img src="raven.svg" width="44" height="44" alt=""><b>Raven</b> <span>PIP the Bot LLM</span></a>
    <nav class="tw:grid tw:items-stretch" aria-label="Raven">${nav.join('')}</nav>
    <a class="home tw:flex tw:items-center" href="${site.home}" rel="noreferrer">${icon('home')}${site.name}</a>
  </div>
</header>
<div class="frame">${places(site, key)}</div>
<main id="content" tabindex="-1">
${content}
</main>
<footer class="frame tw:flex tw:flex-wrap tw:items-center tw:justify-between">
  <p>${signature} <span>Everything is a gift.</span></p>
  <div class="neighbours tw:flex tw:flex-wrap tw:items-center" role="navigation" aria-label="Other Raven editions">${links.join('')}</div>
</footer>
</body>
</html>
`;
}

/** @param {Site} site */
export function projectPage(site) {
  const stops = site.stops.map(key => ({ key, ...stopFor(site, key) }));
  const { title, text, first } = site.welcome;
  if (!site.stops.includes(first)) throw Error('Start the map at one of its own stops.');
  const shelves = shelvesFor(site).map((shelf, i) => `      <section class="shelf" aria-labelledby="shelf-${i + 1}">
        <h3 id="shelf-${i + 1}">${esc(shelf.name)}</h3>
        <ul>
${shelf.stops.map(key => {
    const s = stopFor(site, key);
    return `          <li><a href="${s.href}"${s.href.startsWith('https://') ? ' rel="noreferrer"' : ''}>${icon(s.icon || key)}<span><b>${esc(s.name)}</b> <small>${esc(s.question)}</small></span>${icon('go')}</a></li>`;
  }).join('\n')}
        </ul>
      </section>`);
  return page(site, 'index', 'Project map', 'Eight stops around Pip. Pick any point, follow the circle or find a way home.', `  <header class="frame welcome">
    <h1>${esc(title)}</h1>
    ${land}
    <p class="intro">${esc(text)}</p>
  </header>
  <div class="frame disk">
    <nav class="orbit" aria-label="Eight stops around Pip">
      <img class="space" src="orbit.svg" alt="" width="640" height="640">
      <svg class="pointer" viewBox="0 0 640 640" aria-hidden="true"><path d="M229 84a241 241 0 0 1 182 0m-8-9 9 9-12 1"/></svg>
      <img class="planet" src="pip.svg" alt="" width="216" height="160">
${stops.map(s => `      <a class="stop" href="#${s.key}"${s.key === first ? ' aria-current="step"' : ''}>${icon(s.icon || s.key)}<span>${esc(s.name)}</span></a>`).join('\n')}
    </nav>
    <div class="story">
${stops.map(s => `      <article id="${s.key}" aria-labelledby="heading-${s.key}">
        <p class="eyebrow"><span class="badge">${icon(s.icon || s.key)}</span>${esc(s.name)}</p>
        <h2 tabindex="-1" id="heading-${s.key}">${esc(s.question)}</h2>
        <p class="intro">${esc(s.line)}</p>
        <div class="exercise">${icon('focus')}<p>${esc(s.activity)}</p></div>
        <a class="open" href="${s.href}" rel="noreferrer">${esc(s.action)} ${icon('go')}</a>
      </article>`).join('\n')}
      <nav class="steps" aria-label="Move around the project map" hidden>
        <a class="back" href="#${stops.at(-1)?.key}">${icon('prev')} Back</a>
        <a class="next" href="#${stops[1].key}"><span>Next</span> ${icon('go')}</a>
      </nav>
    </div>
    <button class="jump" type="button" hidden>↑ &nbsp; Back to map</button>
  </div>
  <section class="frame atlas" aria-labelledby="atlas-title">
    <header>
      <h2 id="atlas-title">Go straight there</h2>
      <a class="letter-link" href="author.html">${icon('letter')} A letter for you</a>
    </header>
    <div class="shelves">
${shelves.join('\n')}
    </div>
  </section>`);
}

/** @param {Site} site */
export function authorPage(site) {
  const track = TRACKS.find(t => t.name === 'Pip’s lullaby');
  if (!track) throw Error('Check the three blinkers on the music page.');
  const { before, after } = signalFor(track);
  const score = [before, after].map(cells => Array.from({length:16}, (_, x) =>
    track.scale.filter((_, n) => cells[(7 - n) * 16 + x])));
  const play = `<button class="sound" hidden type="button" aria-pressed="false">
          ${icon('play')}${icon('stop')}<span>Play Pip’s lullaby</span>
        </button>`;
  const hearts = HEROES.map((h, i) => `        <li><a href="${mars(site, 'hero-' + h.key)}" rel="noreferrer">
          <span class="star" aria-hidden="true">${icon('focus')}</span><span class="number">0${i + 1}</span>
          <span class="dedication"><b>${esc(h.who)}</b><small>${esc(h.title)}</small></span>${icon('go')}
        </a></li>`);
  return page(site, 'author', 'About the author', 'A letter from R.P.T.P about a dream, seven dedications and the music behind PIP the Bot LLM.', `  <section class="night" aria-labelledby="letter-title">
    <div class="landscape" aria-hidden="true">
      <img class="panorama" src="winter.svg" width="1600" height="900" alt="">
      <img class="little-pip" src="pip.svg" width="216" height="160" alt="">
      <div class="flakes"></div>
    </div>
    <div class="frame opening">
      <p class="overline">A letter from R.P.T.P</p>
      <h1 id="letter-title">A little light <br><em>for the way home.</em></h1>
      <p class="lead">I have a dream for this game. Two people, years apart, pull their chairs a little closer to see what three tiny squares will do.</p>
      <div class="start tw:flex tw:flex-wrap tw:items-center">
        ${play}
        <a href="#letter">Read the letter <span aria-hidden="true">↓</span></a>
      </div>
      <p class="sound-state" role="status"></p>
    </div>
  </section>
  <div class="letter frame">
    <nav id="chapters" class="bookmark tw:grid tw:grid-cols-2 tw:lg:grid-cols-4" aria-label="In this letter" tabindex="-1">
      <a href="#letter"><span>01</span> My dream</a>
      <a href="#listen"><span>02</span> The music</a>
      <a href="#dedications"><span>03</span> Unsung Heroes</a>
      <a href="#last-line"><span>04</span> Your turn</a>
    </nav>
    <section class="spread" aria-labelledby="letter">
      <div class="prose">
        <p class="overline">01 &nbsp; / &nbsp; My dream</p>
        <h2 id="letter" tabindex="-1">Dear friend,</h2>
        <p>Imagine a child making a row of three green squares. A grandparent reaches over and presses <em>Wake it up</em>. The line tips on its side. One more press and it’s lying down again.</p>
        <p>“How did you do that?”</p>
        <p>For a moment, neither of them is the teacher. They are both curious. That is the moment I want to give you.</p>
        <p>PIP the Bot LLM is my life’s work. I gave Pip a home on Mars and a reason to fly to Earth. I hope that, wherever he lands, someone makes a little room beside them.</p>
      </div>
      <figure class="instrument">
        <div class="blinker" role="img" aria-label="Three bright squares in a horizontal row">${Array.from({ length:25 }, (_, i) => `<i${i >= 11 && i <= 13 ? ' class="lit"' : ''}></i>`).join('')}</div>
        <figcaption>Three squares. One little world.</figcaption>
        <button class="wake" type="button" hidden>${icon('focus')} Wake it up</button>
        <p class="result" role="status">A blinker in the Game of Life</p>
      </figure>
    </section>
    <section class="spread harmony" aria-labelledby="listen">
      <div class="prose">
        <p class="overline">02 &nbsp; / &nbsp; The music</p>
        <h2 id="listen" tabindex="-1">Those squares can <em>sing.</em></h2>
        <p>Read the board from left to right. Each column is a beat. Three bright squares in a row are three notes, one after another. Turn the line upright and the three notes sound together.</p>
        <p>Music is the soul of this project. I wanted you to hear what you had drawn. That same little board plays five pieces for SAUL, a thank-you in Pip’s own language.</p>
        <a class="story-link" rel="noreferrer" href="${mars(site, 'music')}">${icon('music')} Music for SAUL ${icon('go')}</a>
      </div>
      <div class="score" data-beat="${track.beat}" data-score="${JSON.stringify(score)}">
        <div class="stave" aria-hidden="true">${[...before].map((x,i) => '<i' + (x ? ' class="lit"' : '') + (after[i] ? ' data-next' : '') + '></i>').join('')}</div>
        <p>Pip’s lullaby <span>Two boards of 16 beats</span></p>
        ${play}
        <p class="sound-state" role="status"></p>
      </div>
    </section>
    <section class="constellation" aria-labelledby="dedications">
      <p class="overline">03 &nbsp; / &nbsp; Unsung Heroes</p>
      <h2 id="dedications" tabindex="-1">Seven stars <em>on the way.</em></h2>
      <p>If a few squares can carry a tune, maybe they can carry a thank-you too. Each star opens a dedication, drawn in the same little cells you play with. In my dream, these are the lights Pip follows home.</p>
      <ol class="stars">
${hearts.join('\n')}
      </ol>
      <p class="credit">${esc(NOTE)}</p>
      <a class="story-link" rel="noreferrer" href="${mars(site, 'heroes')}">All seven dedications ${icon('go')}</a>
    </section>
    <section class="closing" aria-labelledby="last-line">
      <img src="raven.svg" width="80" height="80" alt="">
      <h2 id="last-line" tabindex="-1">Art is music <br><em>is God is love.</em></h2>
      <p>I can offer you the first three squares. What happens after that belongs to you.</p>
      <p class="signed">${signature}</p>${site.mail ? `
      <p><b>For grown-ups</b> <span aria-hidden="true">✉️</span> <bdi>${esc(site.mail)}</bdi></p>` : ''}
      <div class="start tw:flex tw:flex-wrap tw:items-center"><a class="begin" href="${site.home}" rel="noreferrer">${site.key === 'seniors' ? 'Open the game in large print' : site.view === 'adults' ? 'Open the game' : site.key === 'ideas' ? 'Open the idea box' : site.key === 'garden' ? 'Go to the garden' : site.key === 'workshop' ? 'Go to the workshop' : 'Go to Mars'} ${icon('go')}</a><a href="roadmap.html">Follow Pip’s journey</a></div>
      <a class="to-chapters" href="#chapters">↑ Back to the letter</a>
    </section>
  </div>`);
}

// A small task for each stage. The canonical source owns all animal names, order and progress.
const prompts = [
  'What is the first question you would ask before setting off?',
  'Build a square from four cells. Take a step. What holds it together?',
  'Try a pattern you have never tried before. What surprised you?',
  'Show someone a button. Could they guess what it does?',
  'Turn a tiny drawing into a world that moves.',
  'Take one square away. Can you make the pattern simpler?',
  'Teach a friend one rule and let them try the next step.',
  'Take turns adding squares. What did you make together?',
  'Try two beginnings that differ by just one cell.',
  'Explain your favourite pattern in three short sentences.',
  'Check your idea twice. Would it work for someone playing slowly?',
  'Thank the person who helped you. Which new question will you take back to the start?'
];
// On the shared sites, tell the same journey through Pip's little board.
// Stage IDs and progress still come from the single project roadmap.
const story = [
  ['Ask a question.', 'Pip sees one green square in the dark. Will it still be there when the sun comes up?'],
  ['Make a place to play.', 'A little patch of Mars becomes a garden. Pip saves one corner for a friend.'],
  ['Try the hardest part.', 'Pip is sure the biggest picture will last longest. There is only one way to find out.'],
  ['Help a friend find the way.', 'Pip knows the way through the garden. A visitor sees twelve doors that look exactly alike.'],
  ['Wake up a little world.', 'The first row of squares tips onto its side. A second step makes it lie down again.'],
  ['Make it simpler.', 'Pip draws a bird with lots of feathers. Five little squares are enough to fly across the board.'],
  ['Take a test flight.', 'Pip hands the controls to a friend and watches where they pause.'],
  ['Make something together.', 'One friend draws a tiny line. Another adds a roof. Pip can almost see the light in the window.'],
  ['Change one thing.', 'One more neighbour can help a square wake up. One too many can make it go dark.'],
  ['Show someone how.', 'A friend wants to make the bird fly too. Pip sketches the five squares, one by one.'],
  ['Look after each other.', 'Before landing, Pip checks that even the quietest traveller can follow the signs.'],
  ['Share the last turn.', 'A little light comes on in the cabin. Inside, two chairs wait beside a board with one green square.']
];
// On the shared sites a status is said in everyday words. The grown-ups' editions keep the roadmap's own.
const plain = new Map([['verified', 'Done'], ['in progress', 'Happening now'], ['blocked', 'Waiting'], ['proposed', 'Coming up']]);

/** Mars, twelve points of light and Earth. Pip hovers over the current one.
 * @param {string[]} states @param {number} here */
function flightPath(states, here) {
  const spot = (/** @type {number} */ i) => {
    const t = (i + 1) / (states.length + 1);
    return { x: Math.round(56 + 488 * t), y: Math.round(128 - 260 * t * (1 - t)) };
  };
  const dots = states.map((state, i) => {
    const { x, y } = spot(i);
    return `<circle class="${state === 'verified' ? 'lit' : i === here ? 'now' : 'dim'}" cx="${x}" cy="${y}" r="${i === here ? 9 : 7}"/>`;
  });
  const pip = spot(Math.min(here, states.length));
  return `<svg class="flight" viewBox="0 0 600 170" aria-hidden="true"><path d="M56 128Q300-2 544 128"/><circle class="mars" cx="42" cy="134" r="27"/><circle class="earth" cx="558" cy="134" r="27"/><path class="land" d="M541 126q8-12 20-9 5 9-5 12-2 9-9 8-7-3-6-11m24 14q9-6 15 0-4 11-12 11-6-5-3-11"/>${dots.join('')}<image href="pip.svg" x="${pip.x - 43}" y="${pip.y - 72}" width="86" height="64"/></svg>`;
}

/** @param {Site} site */
export function journeyPage(site) {
  const { done, total, at, landed } = progress();
  const labels = labelsFor();
  const name = (/** @type {number} */ i) => labels[STAGES[i].id].name;
  const simple = !isGrown(site);
  if (total !== prompts.length || total !== story.length) throw Error('Update the public journey with the project stages.');
  const says = (/** @type {string} */ status) => simple && plain.get(status) || status[0].toUpperCase() + status.slice(1);
  const here = landed ? total : at - 1;
  const tile = (/** @type {typeof STAGES[number]} */ s, /** @type {number} */ i) => `        <a href="#stage-${s.id}" data-state="${esc(s.status)}"${i === here ? ' aria-current="step" data-here' : ''}>
          <span aria-hidden="true">${esc(labels[s.id].emoji)}</span><b>${s.id} · ${esc(name(i))}</b><small>${esc(says(s.status))}</small></a>`;
  // Three parts of one journey. The stage order never changes and every tile keeps its own status.
  const parts = [
    { key: 'behind', title: landed ? 'The whole way' : 'The way so far', from: 0, to: here },
    { key: 'now', title: 'Pip is here', from: here, to: here + 1 },
    { key: 'ahead', title: 'Still ahead', from: here + 1, to: total }
  ].filter(part => part.from < Math.min(part.to, total));
  const groups = parts.map(part => `      <div class="leg ${part.key}" role="group" aria-labelledby="leg-${part.key}">
        <h2 id="leg-${part.key}">${part.title}</h2>
${STAGES.slice(part.from, part.to).map((s, i) => tile(s, part.from + i)).join('\n')}
      </div>`);
  const notes = STAGES.map((s, i) => `      <article id="stage-${s.id}" data-state="${esc(s.status)}" aria-labelledby="name-${s.id}">
        <p class="eyebrow"><span class="badge" aria-hidden="true">${esc(labels[s.id].emoji)}</span><span>Stage ${s.id} of ${total}${simple ? '' : ' · ' + esc(s.phase)}<br><b class="state">${esc(says(s.status))}</b></span></p>
        <h2 id="name-${s.id}" tabindex="-1">${esc(name(i))}</h2>
        <p class="intro">${esc(simple ? story[i][0] : s.role)}</p>
        <p class="story-note">${esc(simple ? story[i][1] : s.symbol)}</p>
        <div class="exercise">${icon('focus')}<p>${esc(prompts[i])}</p></div>
      </article>`);
  return page(site, 'roadmap', 'Pip’s roadmap', 'Follow the twelve animals on Pip’s way from Mars to Earth.', `  <header class="frame welcome">
    <h1>Pip’s roadmap</h1>
    ${land}
    <p class="intro">${simple ? 'Pip the Bot is coming. Pick an animal to follow the story.' : 'Every station has an animal, a job and a question for you.'}</p>
  </header>
  <div class="frame trail">
    <header class="trail-start">
      <div class="progress">
        ${flightPath(STAGES.map(s => s.status), here)}
        <progress max="${total}" value="${done}" aria-label="Verified stages"></progress>
        <p><b>${done} of ${total} ${simple ? 'done' : 'verified'}</b> <a href="#stage-${STAGES[landed ? 0 : here].id}">${landed ? 'Begin again' : 'Find Pip at ' + esc(name(here))} ${icon('go')}</a></p>
      </div>
    </header>
    <nav class="stations" aria-label="Twelve stations">
${groups.join('\n')}
    </nav>
    <div class="story">
${notes.join('\n')}
      <nav class="steps" aria-label="Follow the twelve animals" hidden>
        <a class="back" href="#stage-12">${icon('prev')} Back</a>
        <a class="next" href="#stage-02"><span>Next</span> ${icon('go')}</a>
      </nav>
    </div>
    <button class="jump" type="button" hidden>↑ &nbsp; All stations</button>
    <div class="more"><a href="${mars(site, 'roadmap')}" rel="noreferrer">Full journey on Mars ${icon('go')}</a><a href="author.html">Meet the author ${icon('go')}</a></div>
  </div>`);
}

export function publicPages() {
  /** @type {Map<string,string>} */
  const output = new Map([['common/raven.svg', readFileSync(new URL('../brand/raven/raven.svg', import.meta.url), 'utf8')]]);
  for (const site of sites) {
    output.set(site.key + '/index.html', projectPage(site));
    output.set(site.key + '/author.html', authorPage(site));
    output.set(site.key + '/roadmap.html', journeyPage(site));
  }
  return output;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [file, text] of publicPages()) {
    const dest = new URL('../raven/' + file, import.meta.url);
    mkdirSync(new URL('.', dest), { recursive: true });
    writeFileSync(dest, text);
  }
  console.log('Six public Raven editions written. No private sources used.');
}
