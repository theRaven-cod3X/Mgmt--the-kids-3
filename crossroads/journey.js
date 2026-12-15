// Pip's journey (malign.io/roadmap.html): the roadmap drawn as Pip's flight from Mars to Earth. The map shows the
// twelve stations and where Pip is; under it, everything the roadmap says, read from crossroads/roadmap.js.
// No cookies, no storage, no network call of its own.
import { STAGES, STATUS_MEANS, VERSIONS, NOW, NEXT_ACTIONS, BLOCKERS, DECISIONS, NO_DECISIONS, CALENDAR, FOUNDING_TERM, WIKI, labelled, progress, dateWords, daysBetween } from './roadmap.js';
import { STATION, openHelp, mountHelp } from './pip-help.js';

const REPO = 'https://github.com/theRaven-cod3X/mgmt--the-kids-3/blob/main/';
const NS = 'http://www.w3.org/2000/svg';
const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
/**
 * @param {string} tag @param {Record<string, string>} [attrs] @param {(Node | string | null)[]} [children]
 * @returns {HTMLElement}
 */
const el = (tag, attrs = {}, children = []) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...children.filter((c) => c !== null)); return n; };
/** @param {string} tag @param {Record<string, string | number>} [attrs] */
const svgEl = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); return n; };
/** A quick link to Wikipedia that explains a symbol: same tab, no tracking, no referrer. @param {string} href @param {string} text */
const wikiLink = (href, text) => el('a', { href, rel: 'noreferrer', class: 'wiki' }, [text]);

const stations = labelled();
const { done, total, at } = progress();
const current = STAGES[at - 1];
const STAMP = /** @type {const} */ ({ verified: 'Verified', 'in progress': 'In progress', blocked: 'Blocked', proposed: 'Proposed' });
const PIP = `<g stroke="#1E2A44" stroke-width="5" stroke-linejoin="round">
  <path d="M368 300 V262 A32 32 0 0 1 432 262 V300 L421.3 292 L410.7 300 L400 292 L389.3 300 L378.7 292 Z" fill="#F4F6FA"/>
  <path d="M386 233 L380 217 M414 233 L420 217" fill="none" stroke-linecap="round"/><circle cx="380" cy="215" r="5" fill="#3E9B5F"/><circle cx="420" cy="215" r="5" fill="#3E9B5F"/>
  <ellipse cx="388" cy="262" rx="5" ry="7" fill="#1E2A44" stroke="none"/><ellipse cx="412" cy="262" rx="5" ry="7" fill="#1E2A44" stroke="none"/>
  <path d="M391 281 Q400 276 409 281" fill="none" stroke-linecap="round"/></g>`; // not landed yet: he is worried

// ---------- the map ----------
const map = /** @type {SVGSVGElement} */ (/** @type {unknown} */ ($('map')));
const W = 440, MID = 220, MARS = { x: 106, y: 76, r: 58 }, EARTH = { x: 312, y: 708, r: 66 };
// The stations wind down from Mars to Earth, two curves to the left and two to the right.
const points = stations.map((_, i) => ({ x: Math.round(MID + 100 * Math.sin((i + 0.5) * Math.PI / 3)), y: 178 + i * 38 }));
const route = [{ x: MARS.x + 30, y: MARS.y + 48 }, ...points, { x: EARTH.x - 18, y: EARTH.y - EARTH.r + 4 }];
/** A smooth line through points, up to point `upto`. @param {{ x: number, y: number }[]} p @param {number} upto */
function smooth(p, upto) {
  let d = `M${p[0].x} ${p[0].y}`;
  for (let i = 0; i < upto; i++) {
    const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
    d += ` C${(b.x + (c.x - a.x) / 6).toFixed(1)} ${(b.y + (c.y - a.y) / 6).toFixed(1)} ${(c.x - (e.x - b.x) / 6).toFixed(1)} ${(c.y - (e.y - b.y) / 6).toFixed(1)} ${c.x} ${c.y}`;
  }
  return d;
}
// Stars, placed by a fixed recipe so the sky is the same at every visit.
let seed = 12;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let i = 0; i < 64; i++) map.append(svgEl('circle', { class: 'star', cx: (rand() * W).toFixed(1), cy: (rand() * 760).toFixed(1), r: (0.5 + rand() * 1.2).toFixed(1) }));
// Mars at the top, where Pip set off. Earth at the bottom, where he is going.
map.append(Object.assign(svgEl('g', { class: 'mars' }), { innerHTML: `<circle cx="${MARS.x}" cy="${MARS.y}" r="${MARS.r}"/>
  <circle class="crater" cx="${MARS.x - 20}" cy="${MARS.y - 12}" r="11"/><circle class="crater" cx="${MARS.x + 22}" cy="${MARS.y + 18}" r="7"/><circle class="crater" cx="${MARS.x - 4}" cy="${MARS.y + 30}" r="5"/>
  <text class="place" x="${MARS.x + MARS.r + 10}" y="${MARS.y - 6}">Mars</text>` }));
map.append(Object.assign(svgEl('g', { class: 'earth' }), { innerHTML: `<circle cx="${EARTH.x}" cy="${EARTH.y}" r="${EARTH.r}"/>
  <path class="land" d="M${EARTH.x - 44} ${EARTH.y - 22} q18 -26 40 -10 q10 14 -8 24 q-20 8 -32 -14z M${EARTH.x + 8} ${EARTH.y + 4} q24 -8 36 8 q-8 22 -30 18 q-14 -8 -6 -26z"/>
  <text class="place" x="${EARTH.x - EARTH.r - 10}" y="${EARTH.y - 20}" text-anchor="end">Earth</text>` }));
// The way: dotted ahead, gold where Pip has already flown.
map.append(svgEl('path', { class: 'way ahead', d: smooth(route, route.length - 1) }));
map.append(svgEl('path', { class: 'way flown', d: smooth(route, at) }));
// The stations. Each one is a link to its card below.
// the dates the Founder set: red lanterns. Christmas, the Lunar New Year, the founding term and the handover.
const CALENDAR_SET = new Map([['0.1', '25 Dec'], ['0.3', '6 Feb'], ['0.4', '25 Apr 2027'], ['1.0', '25 Apr 2030']]);
/** @type {Map<string, SVGAElement>} */
const marks = new Map();
stations.forEach(({ stage, label }, i) => {
  const { x, y } = points[i], right = x >= MID;
  const link = /** @type {SVGAElement} */ (svgEl('a', { href: `#stage-${stage.id}`, class: `station is-${stage.status.replace(' ', '-')}` }));
  link.append(Object.assign(svgEl('title'), { textContent: `${stage.id} ${label.name}: ${stage.status}. ${stage.role}` }));
  if (stage.id === current.id) link.append(svgEl('circle', { class: 'halo', cx: x, cy: y, r: 27 }));
  link.append(svgEl('circle', { class: 'ring', cx: x, cy: y, r: 20 }));
  link.append(Object.assign(svgEl('text', { class: 'emoji', x, y: y + 1 }), { textContent: label.emoji }));
  link.append(Object.assign(svgEl('text', { class: 'name', x: right ? x + 29 : x - 29, y: y + 4, 'text-anchor': right ? 'start' : 'end' }), { textContent: `${stage.id} ${label.name}` }));
  map.append(link);
  marks.set(stage.id, link);
  // A date the Founder set hangs beside the station, from a red lantern, on the side away from its name.
  const day = stage.versions.map((v) => CALENDAR_SET.get(v)).find(Boolean);
  if (day) {
    const lx = right ? x - 34 : x + 34;
    map.append(Object.assign(svgEl('g', { class: 'lantern', transform: `translate(${lx} ${y + 2}) scale(0.62)` }), { innerHTML: `<line class="string" x1="0" y1="-15" x2="0" y2="-9"/>
      <rect class="cap" x="-6" y="-10" width="12" height="3" rx="1"/><rect class="body" x="-9" y="-7" width="18" height="15" rx="7"/>
      <rect class="cap" x="-6" y="7" width="12" height="3" rx="1"/><line class="tassel" x1="0" y1="10" x2="0" y2="15"/>` }));
    map.append(Object.assign(svgEl('text', { class: 'lantern-day', x: right ? lx - 9 : lx + 9, y: y + 7, 'text-anchor': right ? 'end' : 'start' }), { textContent: day }));
  }
});
// Pip, beside the station he has reached, looking down at Earth.
{
  const { x, y } = points[at - 1], right = x >= MID;
  const px = right ? x - 72 : x + 32;
  map.append(Object.assign(svgEl('g', { class: 'pip' }), { innerHTML: `<g transform="translate(${px} ${y - 30}) scale(0.44) translate(-356 -204)">${PIP}</g>` }));
}

// ---------- Pip asks ----------
$('bubble').textContent = `I’m at station ${STATION.at} of ${STATION.of}. I can’t land on my own. Help me!`;
$('help').addEventListener('click', () => openHelp('everyone'));
mountHelp({ audience: 'everyone', hideWhileSeen: $('ask') });

// ---------- where we are ----------
$('now').textContent = NOW.said;
const today = new Date();
const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
const launch = /** @type {string} */ (STAGES.find((s) => s.versions.includes('0.1'))?.window.from);
const left = daysBetween(iso, launch);
const official = VERSIONS.find((v) => v.version === '0.3');
const cells = el('span', { class: 'cells', role: 'img', 'aria-label': `${done} of ${total} stations verified, station ${at} in progress` },
  STAGES.map((s) => el('span', { class: `cell is-${s.status.replace(' ', '-')}` })));
$('facts').append(
  el('li', {}, [cells, el('span', {}, [el('b', {}, [`Station ${at} of ${total}.`]), ` ${done} verified.`])]),
  el('li', {}, [el('b', {}, ['Alpha 0.1: ']), `${dateWords(launch)}`, left > 1 ? `, in ${left} days.` : left === 1 ? ', tomorrow.' : left === 0 ? ', today.' : '.']),
  el('li', {}, [el('b', {}, ['The official Alpha: ']), `${official ? official.when : ''}.`]),
  el('li', {}, [el('b', {}, ['The founding term: ']), `${dateWords(FOUNDING_TERM.from)} to ${dateWords(FOUNDING_TERM.to)}, three years. The handover ends the journey.`]),
);
// What the symbols mean, a click away.
$('read-more').append('Read more on Wikipedia: ', wikiLink(WIKI.chineseZodiac, 'the Chinese zodiac'), ', ', wikiLink(WIKI.vietnameseZodiac, 'the Vietnamese zodiac'), ', ',
  wikiLink(WIKI.lunarNewYear, 'the Lunar New Year'), ', ', wikiLink(WIKI.sexagenaryCycle, 'the sixty-year cycle'), ', ', wikiLink(WIKI.greekAlphabet, 'the Greek alphabet'),
  ' and ', wikiLink(WIKI.gameOfLife, 'Conway’s Game of Life'), '.');
for (const a of NEXT_ACTIONS) $('actions').append(el('li', {}, [el('b', {}, [a.who]), ` by ${dateWords(a.by)}`, a.provisional ? el('span', { class: 'prov' }, ['provisional']) : null, el('br'), a.what]));
for (const b of BLOCKERS) $('blockers').append(el('li', {}, [b.what, ' ', el('span', { class: 'soft' }, [`Blocks station ${b.blocks}. ${b.owner}.`])]));

// ---------- the stations ----------
$('legend').textContent = Object.entries(STATUS_MEANS).map(([k, v]) => `${STAMP[/** @type {keyof typeof STAMP} */ (k)]}: ${v}`).join(' ');
/** a, b and c @param {readonly string[]} list */
const words = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list.join(''));
const nameOf = (/** @type {string} */ id) => { const s = stations.find((x) => x.stage.id === id); return s ? `${id} ${s.label.name}` : id; };
/** @type {HTMLDetailsElement[]} */
const cards = [];
for (const { stage, label } of stations) {
  /** @param {string} term @param {(Node | string | null)[]} what */
  const row = (term, what) => [el('dt', {}, [term]), el('dd', {}, what)];
  const prov = (/** @type {boolean} */ p) => (p ? el('span', { class: 'prov' }, ['provisional']) : null);
  const evidence = stage.evidence.flatMap((file, k) => [k ? ', ' : '', el('a', { href: REPO + file }, [file])]);
  const body = el('div', { class: 'st-body' }, [
    el('p', { class: 'myth' }, [el('i', {}, [wikiLink(stage.myth.wiki, stage.myth.name), '.']), ` ${stage.myth.line}`]),
    el('p', { class: 'symbol' }, [el('b', {}, ['Why the ', wikiLink(label.wiki, label.name), ': ']), stage.symbol]),
    el('dl', {}, [
      ...row('Phase', [stage.phase === 'A0' ? 'A0, the preparation' : `${stage.phase}, version${stage.versions.length > 1 ? 's' : ''} ${words(stage.versions)}`]),
      ...row('Goal', [stage.goal]),
      ...row('Deliverable', [stage.deliverable]),
      ...row('Owner', [stage.owner, prov(stage.ownerProvisional)]),
      ...row('Depends on', [stage.dependsOn.length ? stage.dependsOn.map(nameOf).join(', ') : 'Nothing: it is the first']),
      ...(stage.needs.length ? row('Waits for', [words(stage.needs)]) : []),
      ...row('Window', [stage.window.text, prov(stage.window.provisional)]),
      ...row('Done when', [stage.doneWhen]),
      ...row('Evidence', evidence),
      ...(stage.carried.length ? row('Carried forward', stage.carried.flatMap((c, k) => [k ? el('br') : null, `To station ${nameOf(c.to)}, not done: ${c.what} ${c.owner}.`])) : []),
    ]),
  ]);
  const summary = el('summary', {}, [
    el('span', { class: 'badge', 'aria-hidden': 'true' }, [label.emoji]),
    el('span', { class: 'st-head' }, [el('span', { class: 'st-id' }, [`${stage.id} ${label.name}`]), el('span', { class: 'st-role' }, [stage.role.replace(/\.$/, '')])]),
    el('span', { class: `stamp is-${stage.status.replace(' ', '-')}` }, [stage.id === current.id ? 'Pip is here' : STAMP[stage.status]]),
  ]);
  const card = /** @type {HTMLDetailsElement} */ (el('details', { class: `station-card is-${stage.status.replace(' ', '-')}` }, [summary, body]));
  if (stage.id === current.id) card.open = true;
  cards.push(card);
  $('station-list').append(el('li', { id: `stage-${stage.id}` }, [card]));
}
// A station opened from the map, or from an address like roadmap.html#stage-08, opens its card.
const openFromHash = () => {
  const m = location.hash.match(/^#stage-(\d\d)$/);
  const card = m ? /** @type {HTMLDetailsElement | null} */ (document.querySelector(`#stage-${m[1]} details`)) : null;
  if (card) card.open = true;
};
addEventListener('hashchange', openFromHash);
openFromHash();
for (const [id, link] of marks) link.addEventListener('click', () => { const card = document.querySelector(`#stage-${id} details`); if (card instanceof HTMLDetailsElement) card.open = true; });
// While the cards go by, the map lights the station being read.
if ('IntersectionObserver' in window) {
  const watch = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const id = entry.target.id.slice('stage-'.length);
      marks.get(id)?.classList.toggle('is-read', entry.isIntersecting);
    }
  }, { rootMargin: '-45% 0px -45% 0px' });
  for (const li of document.querySelectorAll('#station-list > li')) watch.observe(li);
}

// ---------- versions, calendar, decisions ----------
for (const v of VERSIONS) {
  $('versions').append(el('li', { class: `v is-${v.phase.toLowerCase()}` }, [
    el('b', { class: 'v-num' }, [v.version]),
    el('span', { class: 'v-name' }, [v.name]),
    el('span', { class: 'v-when' }, [v.when, v.provisional ? el('span', { class: 'prov' }, ['provisional']) : null]),
  ]));
}
const LANTERN = new Set(['Fire Horse', 'Fire Goat', 'Metal Dog']);
for (const c of CALENDAR) {
  $('calendar').append(el('li', { class: LANTERN.has(c.sign) ? 'has-lantern' : '' }, [
    el('b', {}, [`The ${c.sign}`]), ` ${c.to ? `${dateWords(c.from)} to ${dateWords(c.to)}` : c.from.length > 4 ? `from ${dateWords(c.from)}` : c.from}. `, c.note,
  ]));
}
if (DECISIONS.length) for (const d of DECISIONS) $('decisions').append(el('li', {}, [d]));
else $('decisions').replaceWith(el('p', { class: 'soft', id: 'decisions' }, [NO_DECISIONS]));
