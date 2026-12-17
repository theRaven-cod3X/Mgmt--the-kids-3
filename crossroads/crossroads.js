// The crossroads (malign.io): Pip alone on Mars, and four flight paths to Earth. Each path is one kind of
// visitor, and leads to that visitor's project. Pip flies nearly all the way, but he cannot land on his own: he asks
// for help, and the place where the visitor can play with him opens. A path without a project yet says "coming soon".
// No cookies, no storage, no network call of its own: choosing a path only follows a link.
import { seasonLine } from './season.js';
import { MATCH, marsTopic, viewFor } from './navigation.js';

// Where each path lands, and what Pip finds there. null would mean "Pip is still building it": the path then says
// "coming soon" and brings him back to Mars. Seniors land in the same game, in its slow play: a calmer pace and
// bigger pieces (?slow=1; the game reads it, and nothing about the visitor is kept or sent).
/** @type {{ key: string, name: string, who: string, colour: string, to: string | null, place: string }[]} */
export const PATHS = [
  { key: 'kids', name: 'Kids', who: 'Under 13', colour: '#F2A33A', to: 'https://malign.me', place: 'Pip’s garden' },
  { key: 'teens', name: 'Teenagers', who: '13 to 17', colour: '#3E9B5F', to: 'https://malign.tech', place: 'Pip’s workshop' },
  { key: 'adults', name: 'Adults', who: '18 and over', colour: '#7FAEDD', to: 'https://gameoflife.digital', place: 'the Game of Life' },
  { key: 'seniors', name: 'Seniors', who: 'With time to play', colour: '#E9E3F7', to: 'https://gameoflife.digital/?slow=1', place: 'the Game of Life, slow and big' },
];
// Where the grown-ups' paths lead when the view switch on another page asked for a matching page (#adults-talk, ...):
// the forum instead of the game, or the grown-ups' shop. Pip still only waits on the path; a grown-up taps it.
/** @type {Record<string, Record<string, [string, string]>>} */
export const AIMS = {
  talk: { adults: ['https://gameoflife.digital/forum.html#adults', 'the forum'], seniors: ['https://gameoflife.digital/forum.html?slow=1#seniors', 'the forum preview'] },
  guide: { adults: ['https://gameoflife.digital/wiki.html', 'the guide preview'], seniors: ['https://gameoflife.digital/wiki.html?slow=1#seniors', 'the guide preview'] },
  books: { adults: ['https://gameoflife.digital/books.html', 'the books'], seniors: ['https://gameoflife.digital/books.html?slow=1', 'the books'] },
  community: { adults: ['https://gameoflife.digital/community.html', 'the community'], seniors: ['https://gameoflife.digital/community.html?slow=1', 'the community'] },
  music: { adults: ['https://gameoflife.digital/patron-music.html', 'the patron of music'], seniors: ['https://gameoflife.digital/patron-music.html?slow=1', 'the patron of music'] },
  earth: { adults: ['https://gameoflife.digital/patron-earth.html', 'the patron of Earth'], seniors: ['https://gameoflife.digital/patron-earth.html?slow=1', 'the patron of Earth'] },
  shop: { adults: ['https://shop.gameoflife.digital', 'the bookshop'], seniors: ['https://shop.gameoflife.digital/?slow=1', 'the bookshop'] },
};
/** where each path leads now: its own place, or the page the view switch asked for @type {Record<string, [string | null, string]>} */
const aim = Object.fromEntries(PATHS.map((p) => [p.key, [p.to, p.place]]));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const NEAR = 0.86; // how much of the way Pip flies: nearly to Earth, never all the way (Pip's journey, malign.io/roadmap.html)
const NS = 'http://www.w3.org/2000/svg';
const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
/** @param {string} tag @param {Record<string, string | number>} attrs */
const svgEl = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); return n; };
$('season').textContent = seasonLine();

// ---------- the sky ----------
// The sky is measured, not guessed: Earth sits at the top right of the open sky between the words and the paths,
// and Mars at its bottom left, so Pip and his little board are never under a button, on a small phone or a big
// screen. Everything is drawn in the page's own pixels and drawn again when the window changes size.
const sky = $('sky'), words = $('words'), paths = $('paths'), landing = $('landing');
const space = /** @type {SVGSVGElement} */ (/** @type {unknown} */ ($('space')));
const stars = svgEl('g', { class: 'stars' });
// Earth, far away: blue, with two green lands, drawn round its own centre so it can turn.
const earth = svgEl('g', { class: 'earth' });
earth.innerHTML = `<g class="earth-turn"><circle cx="0" cy="0" r="46" fill="#2E73C9" stroke="#0E1A3A" stroke-width="3"/>
  <path d="M-30 -14 q14 -18 30 -6 q8 10 -6 18 q-14 6 -24 -12z" fill="#3E9B5F"/><path d="M6 14 q18 -6 26 6 q-6 16 -22 14 q-10 -6 -4 -20z" fill="#3E9B5F"/>
  <ellipse cx="-14" cy="-22" rx="10" ry="4" fill="#fff" opacity=".55"/></g>`;
// The flight paths: four dotted arcs from Mars to Earth, one for each kind of visitor.
/** @type {SVGPathElement[]} */
const routes = PATHS.map((p) => /** @type {SVGPathElement} */ (svgEl('path', { class: 'route', stroke: p.colour, 'data-key': p.key })));
// Mars, with Pip on top, playing alone: a tiny Game of Life that keeps changing beside him.
const mars = svgEl('g', { class: 'mars' });
mars.innerHTML = `<circle cx="0" cy="0" r="118" fill="#C8553D" stroke="#0E1A3A" stroke-width="3"/>
  <circle cx="-40" cy="10" r="16" fill="#A8442F"/><circle cx="30" cy="50" r="10" fill="#A8442F"/><circle cx="10" cy="-50" r="7" fill="#A8442F"/>`;
const board = svgEl('g', { class: 'board' });
// Pip: the same drawing as in the game, small, standing on Mars.
const pip = svgEl('g', { class: 'pip' });
pip.innerHTML = `<g stroke="#1E2A44" stroke-width="5" stroke-linejoin="round">
  <path d="M368 300 V262 A32 32 0 0 1 432 262 V300 L421.3 292 L410.7 300 L400 292 L389.3 300 L378.7 292 Z" fill="#F4F6FA"/>
  <path d="M386 233 L380 217 M414 233 L420 217" fill="none" stroke-linecap="round"/><circle cx="380" cy="215" r="5" fill="#3E9B5F"/><circle cx="420" cy="215" r="5" fill="#3E9B5F"/>
  <ellipse cx="388" cy="262" rx="5" ry="7" fill="#1E2A44" stroke="none"/><ellipse cx="412" cy="262" rx="5" ry="7" fill="#1E2A44" stroke="none"/>
  <path d="M391 281 Q400 276 409 281" fill="none" stroke-linecap="round" class="mouth"/></g>`;
space.append(stars, earth, ...routes, mars, board, pip);
const pipNow = /** @type {SVGGElement} */ (pip.firstElementChild);

// The little board: 6 by 6 cells running the rules of Life, wrapping at the edges, restarting when it goes quiet.
// Stars and the first board are placed by a fixed recipe, so the sky is the same at every visit.
let seed = 7;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const N = 6, CELL = 7;
let cells = Array.from({ length: N * N }, () => (rand() < 0.4 ? 1 : 0)), quiet = 0;
const rects = cells.map((_, i) => { const r = svgEl('rect', { x: (i % N) * CELL, y: Math.floor(i / N) * CELL, width: CELL - 1, height: CELL - 1, rx: 1.2 }); board.append(r); return r; });
const paint = () => rects.forEach((r, i) => r.setAttribute('class', cells[i] ? 'on' : ''));
const tick = () => {
  const next = cells.map((alive, i) => {
    const x = i % N, y = Math.floor(i / N);
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) n += cells[((y + dy + N) % N) * N + ((x + dx + N) % N)];
    return n === 3 || (alive && n === 2) ? 1 : 0;
  });
  quiet = next.join('') === cells.join('') ? quiet + 1 : 0;
  cells = quiet > 2 || !next.some(Boolean) ? cells.map(() => (Math.random() < 0.4 ? 1 : 0)) : next;
  paint();
};
paint();
let lifeTimer = calm ? 0 : setInterval(tick, 700);

// Where things are, in the page's pixels: k is how big a unit of the drawing is; START is where Pip's feet stand.
const at = { k: 1, start: { x: 0, y: 0 }, home: '' };
function layout() {
  const box = sky.getBoundingClientRect(), w = box.width, h = box.height;
  if (!w || !h) return;
  space.setAttribute('viewBox', `0 0 ${w.toFixed(1)} ${h.toFixed(1)}`);
  const top = words.getBoundingClientRect().bottom - box.top + 6, bottom = paths.getBoundingClientRect().top - box.top - 4;
  // When the path labels wrap on short screens, keep the prompt clear of the drawing.
  space.style.visibility = bottom - top < 52 ? 'hidden' : '';
  const room = Math.max(90, bottom - top);
  const k = Math.max(0.55, Math.min(room / 175, w / 400, 1.45));
  at.k = k;
  // stars: the same recipe each time, spread over the whole sky
  seed = 7;
  const count = Math.round(Math.min(120, Math.max(40, (w * h) / 3600)));
  stars.replaceChildren(...Array.from({ length: count }, () => svgEl('circle', { class: 'star', cx: (rand() * w).toFixed(1), cy: (rand() * h * 0.9).toFixed(1), r: (0.6 + rand() * 1.4).toFixed(1), style: `--d:${(rand() * 3).toFixed(2)}s` })));
  // Earth at the top right of the open sky
  const re = 46 * k, ex = w - Math.max(14, w * 0.07) - re, ey = top + re + 2;
  earth.setAttribute('transform', `translate(${ex.toFixed(1)} ${ey.toFixed(1)}) scale(${k.toFixed(3)})`);
  // Mars at the bottom left: its top, Pip and the board in the open sky, the rest of it behind the paths
  const mx = Math.max(16 + 30 * k, w * 0.2), my = bottom - 26 * k + 118 * k;
  mars.setAttribute('transform', `translate(${mx.toFixed(1)} ${my.toFixed(1)}) scale(${k.toFixed(3)})`);
  const start = { x: mx + 46 * k, y: my - 118 * k + 8 * k };
  at.start = start;
  board.setAttribute('transform', `translate(${(start.x - 74 * k).toFixed(1)} ${(start.y - 24 * k).toFixed(1)}) scale(${k.toFixed(3)})`);
  at.home = `translate(${(start.x - 22 * k).toFixed(1)} ${(start.y - 52 * k).toFixed(1)}) scale(${(0.46 * k).toFixed(3)}) translate(-352 -204)`;
  if (!flying) pipNow.setAttribute('transform', at.home);
  // the routes: from Pip's feet to the bottom of Earth, from a wide curve on the left to a wide one on the right
  const end = { x: ex, y: ey + re - 4 * k }, dx = Math.max(60, end.x - start.x), dy = Math.max(60, start.y - end.y);
  routes.forEach((route, i) => {
    const bend = (-150 + i * 100) * (dx / 180);
    const c1 = { x: start.x + bend, y: start.y - dy * 0.58 }, c2 = { x: end.x - bend * 0.6, y: end.y + dy * 0.65 };
    route.setAttribute('d', `M${start.x.toFixed(1)} ${start.y.toFixed(1)} C${c1.x.toFixed(1)} ${c1.y.toFixed(1)} ${c2.x.toFixed(1)} ${c2.y.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`);
  });
}
let waiting = 0;
addEventListener('resize', () => { cancelAnimationFrame(waiting); waiting = requestAnimationFrame(() => { if (!flying) layout(); }); });

// ---------- choosing a path ----------
let flying = false;
let flight = 0; // invalidate delayed landings when Back or a new fragment changes the path
/** Light one route and dim the others while a finger or the mouse is on its button. @param {string | null} key */
const light = (key) => routes.forEach((r) => r.classList.toggle('lit', r.dataset.key === key));
// Pip back on Mars, the board running, every path open again.
function backOnMars() {
  ++flight;
  flying = false;
  landing.hidden = true;
  landing.replaceChildren();
  document.body.classList.remove('flying', 'near');
  layout();
  pipNow.setAttribute('transform', at.home);
  light(null);
  clearInterval(lifeTimer);
  if (!calm) lifeTimer = setInterval(tick, 700);
}
/** Fly Pip along the chosen route, then go where it lands. @param {typeof PATHS[number]} p @param {number} i */
function fly(p, i) {
  if (flying) return;
  flying = true;
  const chosen = ++flight;
  const [to, place] = aim[p.key];
  clearInterval(lifeTimer);
  light(p.key);
  document.body.classList.add('flying');
  const route = routes[i], length = route.getTotalLength(), took = calm || p.key === 'seniors' ? 0 : 1300;
  const t0 = performance.now();
  const land = () => {
    if (chosen !== flight || !landing.hidden) return;
    const end = route.getPointAtLength(length * NEAR);
    pipNow.setAttribute('transform', `translate(${end.x.toFixed(1)} ${end.y.toFixed(1)}) scale(${(0.46 * at.k * (1 - NEAR * 0.55)).toFixed(3)}) translate(-400 -300)`); // nearly there, whatever the clock did
    document.body.classList.add('near');
    landing.hidden = false;
    if (to) {
      // Said in words, with a link to follow by hand: if the next page is slow or cannot open, nobody is left waiting.
      const go = Object.assign(document.createElement('a'), { href: to, textContent: `Open ${place}` });
      landing.replaceChildren(`Nearly there! Pip can’t land his spaceship on his own: play with him. `, go);
      setTimeout(() => { if (chosen === flight) location.assign(to); }, took ? 550 : 0);
    } else {
      landing.textContent = `Pip flew close, but the place for ${p.name.toLowerCase()} is still being built. Coming soon. Pick another path, or come back later.`;
      setTimeout(() => { if (chosen === flight) backOnMars(); }, 2600);
    }
  };
  if (!took) return land();
  const step = (/** @type {number} */ now) => {
    if (chosen !== flight) return;
    const k = Math.min(1, (now - t0) / took), ease = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    const on = route.getPointAtLength(ease * length * NEAR);
    const shrink = 1 - ease * NEAR * 0.55; // smaller as he nears Earth, far away
    pipNow.setAttribute('transform', `translate(${on.x.toFixed(1)} ${on.y.toFixed(1)}) scale(${(0.46 * at.k * shrink).toFixed(3)}) translate(-400 -300)`); // his feet on the route
    if (k < 1) requestAnimationFrame(step); else land();
  };
  requestAnimationFrame(step);
  // A page in the background gets no animation frames. Pip lands all the same, a little after the flight would have ended.
  setTimeout(land, took + 1500);
}
PATHS.forEach((p, i) => {
  // A path that lands somewhere is a real link: it works with the keyboard, in a new tab, and even if this script
  // stops half way. The flight is the pleasant way there, not the only one.
  const b = /** @type {HTMLAnchorElement | HTMLButtonElement} */ (document.createElement(p.to ? 'a' : 'button'));
  if (p.to) /** @type {HTMLAnchorElement} */ (b).href = p.to; else /** @type {HTMLButtonElement} */ (b).type = 'button';
  b.className = 'path'; b.style.setProperty('--c', p.colour);
  b.innerHTML = '<span class="path-name"></span><span class="path-who"></span>';
  /** @type {HTMLElement} */ (b.children[0]).textContent = p.name;
  /** @type {HTMLElement} */ (b.children[1]).textContent = p.who + (p.to ? '' : ' · coming soon');
  b.setAttribute('aria-label', `${p.name}, ${p.who}: ${p.to ? 'fly to ' + p.place : 'coming soon'}`);
  b.addEventListener('pointerenter', () => !flying && light(p.key));
  b.addEventListener('pointerleave', () => !flying && light(null));
  b.addEventListener('focus', () => !flying && light(p.key));
  b.addEventListener('blur', () => !flying && light(null));
  b.addEventListener('click', (event) => {
    if (b.getAttribute('href')?.startsWith('#')) return; // the first tap only selects a view on Mars
    const e = /** @type {MouseEvent} */ (event);
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) return; // a new tab or window: let the link be a link
    e.preventDefault();
    fly(p, i);
  });
  paths.append(b);
});
// The age switch on every one of Pip's sites (shell.js) brings a visitor here with the age in the address (#adults,
// #seniors, ...): Pip waits on that path, lit, and says so. Nothing flies until someone taps it, so a kids' page never
// leads into the adults' game by itself.
function waitOn() {
  if (flying) backOnMars();
  const key = viewFor('', location.pathname, location.hash);
  const topic = marsTopic(location.hash);
  // All four paths keep the topic. Only Mars knows the adult landing URLs. The youth paths
  // use the same local alternatives as the age switch, even for a copied link or new tab.
  const stops = topic ? { ...MATCH[topic], ...AIMS[topic] } : null;
  const i = PATHS.findIndex((p) => p.key === key);
  for (const b of paths.children) b.classList.remove('waiting');
  const aimAt = (/** @type {number} */ j, /** @type {[string | null, string]} */ where) => {
    const p = PATHS[j], b = /** @type {HTMLAnchorElement} */ (paths.children[j]);
    aim[p.key] = where;
    b.children[1].textContent = stops ? p.who + ' · ' + where[1] : p.who;
    if (where[0]) { b.href = where[0]; b.setAttribute('aria-label', `${p.name}, ${p.who}: fly to ${where[1]}`); }
  };
  PATHS.forEach((p, j) => {
    if ((key === 'kids' || key === 'teens') && (p.key === 'adults' || p.key === 'seniors')) {
      aimAt(j, ['#' + p.key, 'the ' + p.key + ' path on Mars']);
    } else aimAt(j, stops?.[p.key] || [p.to, p.place]);
  });
  if (i < 0) {
    light(null);
    ask.textContent = topic === 'books' ? 'Which path to the books?' : question;
  } else {
    const matched = stops?.[key];
    const b = /** @type {HTMLElement} */ (paths.children[i]);
    b.classList.add('waiting');
    light(PATHS[i].key);
    b.focus({ preventScroll: true });
    ask.textContent = matched ? `Choose ${PATHS[i].name} for ${matched[1]}.`
      : `Pip waits on the path for ${PATHS[i].name.toLowerCase()}. Tap it, and he flies.`;
  }
  layout();
}
const ask = /** @type {HTMLElement} */ (document.querySelector('.ask'));
const question = ask.textContent;
addEventListener('hashchange', waitOn);
// Coming back with the browser's Back button brings the page back as it was left: Pip on Earth, the paths asleep.
// Put him back on Mars so he can fly again.
addEventListener('pageshow', (event) => { if (event.persisted || flying) { backOnMars(); waitOn(); } });
waitOn();
// The fonts and the paths may settle a moment later: measure again then.
requestAnimationFrame(() => { if (!flying) layout(); });
document.fonts?.ready.then(() => { if (!flying) layout(); });
