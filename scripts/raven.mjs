// Edit the public letters and itineraries here. Run node scripts/raven.mjs when
// the source changes. The release already contains every page, with no build on the VPS.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { HEROES, NOTE } from '../crossroads/heroes.js';
import { STAGES, labelsFor, progress } from '../crossroads/roadmap.js';
import { TRACKS, signalFor } from '../crossroads/music.js';
import { mars, otherMaps, sites, stopFor } from './raven/places.mjs';
import { siteMenu } from './site-menu.mjs';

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

/** Navigation is fixed at publication time, independently of any URL fragment.
 * @param {Site} site */
function places(site) {
  if (site.key === 'adults' || site.key === 'seniors') return siteMenu('raven', site.key === 'seniors');
  // Home and the journey already have dedicated links in the header.
  const links = site.stops.filter(key => key !== site.key && key !== 'journey').slice(0, 6).map(key => {
    const stop = stopFor(site, key);
    return `<a href="${stop.href}" rel="noreferrer">${icon(stop.icon || key)}<span>${esc(stop.name)}</span></a>`;
  });
  return `<nav class="pip-sites tw:grid tw:grid-cols-3 tw:sm:grid-cols-6 tw:gap-1" aria-label="Pip’s places">${links.join('')}</nav>`;
}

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
<meta name="theme-color" content="#090d1d">
<meta name="referrer" content="no-referrer">
<meta name="description" content="${esc(description)}">
<title>${esc(title)} · ${site.name} · Raven · PIP the Bot LLM</title>
<link rel="icon" href="raven.svg" type="image/svg+xml">
<link rel="stylesheet" href="raven.css">
<link rel="stylesheet" href="${key}.css">
<script defer src="raven.js"></script>
</head>
<!-- Written by node scripts/raven.mjs. Only the local, public pages for this host are served. -->
<body class="${key}" data-edition="${site.key}">
<a class="skip" href="#content">Skip to content</a>
<header class="mast">
  <div class="frame bar tw:flex tw:flex-wrap tw:items-center tw:justify-between">
    <a class="brand tw:flex tw:items-center" href="./" title="Raven project map"><img src="raven.svg" width="44" height="44" alt=""><b>Raven</b> <span>PIP the Bot LLM</span></a>
    <nav class="tw:grid tw:items-stretch" aria-label="Raven">${nav.join('')}</nav>
    <a class="home tw:flex tw:items-center" href="${site.home}" rel="noreferrer">${icon('home')}${site.name}</a>
  </div>
</header>
<div class="frame">${places(site)}</div>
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
  return page(site, 'index', 'Project map', 'Eight stops around Pip. Pick any point, follow the circle or find a way home.', `  <div class="frame welcome tw:flex tw:flex-wrap tw:items-center tw:gap-3">
    <p>${esc(site.welcome[0])}</p>
    <a class="start" href="#${site.welcome[2]}">${esc(site.welcome[1])} ${icon('go')}</a>
  </div>
  <div class="frame disk">
    <nav class="orbit" aria-label="Eight stops around Pip">
      <img class="space" src="orbit.svg" alt="" width="640" height="640">
      <svg class="pointer" viewBox="0 0 640 640" aria-hidden="true"><path d="M229 84a241 241 0 0 1 182 0m-8-9 9 9-12 1"/></svg>
      <div class="planet">
        <img src="pip.svg" alt="" width="216" height="160">
        <h1>Project map</h1>
        <a href="author.html">A letter for you ${icon('letter')}</a>
      </div>
${stops.map(s => `      <a class="stop" href="#${s.key}">${icon(s.icon || s.key)}<span>${esc(s.name)}</span></a>`).join('\n')}
    </nav>
    <div class="story">
${stops.map((s, i) => `      <article id="${s.key}" aria-labelledby="heading-${s.key}">
        <p class="eyebrow">0${i + 1} / 08 <span>·</span> ${esc(s.name)}</p>
        <h2 tabindex="-1" id="heading-${s.key}">${esc(s.question)}</h2>
        <p class="intro">${esc(s.line)}</p>
        <div class="exercise">${icon('focus')}<p>${esc(s.activity)}</p></div>
        <a class="open" href="${s.href}" rel="noreferrer">${esc(s.action)} ${icon('go')}</a>
      </article>`).join('\n')}
      <nav class="steps tw:flex tw:flex-wrap tw:items-center tw:gap-3" aria-label="Move around the project map" hidden>
        <a class="back" href="#${stops.at(-1)?.key}">${icon('prev')} Back</a>
        <a class="next" href="#${stops[1].key}"><span>Next</span> ${icon('go')}</a>
      </nav>
    </div>
    <button class="jump" type="button" hidden>↑ &nbsp; Back to map</button>
  </div>`);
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
      <p class="signed">${signature}</p>
      <div class="start tw:flex tw:flex-wrap tw:items-center"><a class="begin" href="${site.home}" rel="noreferrer">${site.view === 'seniors' ? 'Open the game in large print' : site.view === 'adults' ? 'Open the game' : site.key === 'ideas' ? 'Open the idea box' : site.key === 'garden' ? 'Go to the garden' : site.key === 'workshop' ? 'Go to the workshop' : 'Go to Mars'} ${icon('go')}</a><a href="roadmap.html">Follow Pip’s journey</a></div>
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
/** @param {Site} site */
export function journeyPage(site) {
  const { done, total, at, landed } = progress();
  const labels = labelsFor();
  const name = (/** @type {number} */ i) => labels[STAGES[i].id].name;
  const simple = !['adults', 'seniors'].includes(site.key);
  if (total !== prompts.length || total !== story.length) throw Error('Update the public journey with the project stages.');
  const numbers = STAGES.map((s, i) => `      <a href="#stage-${s.id}" data-state="${esc(s.status)}"${i + 1 === at && !landed ? ' aria-current="step"' : ''}>
        <span aria-hidden="true">${esc(labels[s.id].emoji)}</span><b>${s.id} · ${esc(name(i))}</b><small>${esc(s.status)}</small></a>`);
  const notes = STAGES.map((s, i) => `      <article id="stage-${s.id}" aria-labelledby="name-${s.id}">
        <p class="eyebrow">${s.id} / ${total} &nbsp; · &nbsp; ${simple ? '' : esc(s.phase) + ' &nbsp; · &nbsp; '}${esc(s.status)}</p>
        <h2 id="name-${s.id}" tabindex="-1">${esc(name(i))}</h2>
        <p class="intro">${esc(simple ? story[i][0] : s.role)}</p>
        <p class="story-note">${esc(simple ? story[i][1] : s.symbol)}</p>
        <div class="exercise">${icon('focus')}<p>${esc(prompts[i])}</p></div>
      </article>`);
  const here = landed ? 0 : at - 1;
  return page(site, 'roadmap', 'Pip’s roadmap', 'Follow the twelve animals on Pip’s way from Mars to Earth.', `  <div class="frame trail">
    <header class="trail-start tw:flex tw:items-center tw:justify-between">
      <div><p class="eyebrow">Mars &nbsp; → &nbsp; Earth</p><h1>Pip’s roadmap</h1>
      <p class="intro">${simple ? 'Pip the Bot is coming. Pick an animal to follow the story.' : 'Every station has an animal, a job and a question for you.'}</p></div>
      <div class="progress"><b>${done} / ${total} verified</b><progress max="${total}" value="${done}" aria-label="Verified stages"></progress>
        <a href="#stage-${STAGES[here].id}">${landed ? 'Begin again' : 'Find Pip at ' + esc(name(here))} ${icon('go')}</a></div>
    </header>
    <nav class="stations" aria-label="Twelve stations">
${numbers.join('\n')}
    </nav>
    <div class="story">
${notes.join('\n')}
      <nav class="steps tw:flex tw:flex-wrap tw:items-center tw:gap-3" aria-label="Follow the twelve animals" hidden>
        <a class="back" href="#stage-12">${icon('prev')} Back</a>
        <a class="next" href="#stage-02"><span>Next</span> ${icon('go')}</a>
      </nav>
    </div>
    <button class="jump" type="button" hidden>↑ &nbsp; All stations</button>
    <div class="more tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-2"><a href="${mars(site, 'roadmap')}" rel="noreferrer">Full journey on Mars ${icon('go')}</a><a href="author.html">Meet the author ${icon('go')}</a></div>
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
