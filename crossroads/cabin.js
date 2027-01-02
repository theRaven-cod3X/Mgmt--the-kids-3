// Pip's cabin (owner's card, 31 Dec 2026): the passport opens into a small room that fills up with what its pilot did. The
// twelve lanterns hang under the ceiling, the animals met in the zodiac game stick on the wall, the presents from the
// flight stand on the shelf, worlds from the garden hang in frames, and the star animal walks about. With all twelve lights
// the door stands open and three chairs are at the board: one for Pip, one for the animal and a free one for a friend.
// It is drawn from the passport behind its PIN. Nothing is timed, nothing says what is missing, and nothing is sent.
import { GIFTS, MOST_WORLDS, lanternsLit, markCells } from './passport-core.js';
import { worldGone } from './passport-store.js';
import { pip } from './film-art.js';
import { tool } from './passport-desk.js';
import { figure } from './star-animal.js';
import { SCALE, buzz, make, tone } from './tour-kit.js';

const FRAMES = ['#D9487D', '#3FC1CF', '#E39B1C', '#8A5FD0', '#58C47C', '#FF9A4D'], GIFT = ['#ff5f7e', '#3fc1cf', '#ffd166', '#8a5fd0', '#58c47c', '#ff9a4d', '#4fa8e8'];
/** @param {number} x @param {number} y @param {number} w @param {number} h @param {string} fill @param {string} [more] */
const box = (x, y, w, h, fill, more = '') => `<path fill="${fill}" ${more} d="M${x} ${y}h${w}v${h}h-${w}z"/>`;
/** The 256 cells of a world as one path of 16 by 16. @param {string} world */
export const worldPath = (world) => (world.match(/.{16}/g) || []).flatMap((part, p) => markCells(part).map((on, i) => { const at = p * 64 + i; return on ? `M${at % 16} ${Math.floor(at / 16)}h1v1h-1z` : ''; })).join('');

/** The room, 360 by 220, without the animal. @param {import('./passport-core.js').Passport} passport @returns {string} */
export function room({ stamps, away, met, gifts, worlds }) {
  const lit = lanternsLit({ stamps, away }), home = lit.every(Boolean), ink = 'stroke="#2A1638" stroke-width="3" stroke-linejoin="round"';
  const planks = Array.from({ length: 6 }, (_, i) => box(0, 28 + i * 24, 360, 2, '#8A4F35')).join('');
  const lamps = lit.map((on, i) => { const x = 22 + i * 28.7, y = 15 + 7 * Math.sin((i + .5) / 12 * Math.PI);
    return `<g class="cb-lamp${on ? ' lit' : ''}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">${on ? '<circle cy="8" r="16" fill="#FFE08A" opacity=".28"/>' : ''}<path fill="#2A1638" d="M-3-3h6v4h-6z"/><path fill="${on ? '#FFD35C' : '#6B4A5E'}" stroke="#2A1638" stroke-width="2" d="M-6 1h12l2 7-2 7h-12l-2-7z"/>${on ? '<path fill="#FFF6D6" d="M-2 5h4v6h-4z"/>' : ''}</g>`; }).join('');
  const wire = '<path fill="none" stroke="#2A1638" stroke-width="2" d="M0 11Q180 25 360 11"/>';
  const night = `${box(18, 48, 62, 52, home ? '#33508F' : '#1A2456', ink)}${[[28, 58], [44, 70], [62, 56], [70, 80], [34, 86]].map(([x, y]) => box(x, y, 3, 3, '#FFE9A7')).join('')}<circle cx="60" cy="86" r="6" fill="#E08A5B"/><path fill="none" ${ink} d="M49 48v52M18 74h62"/>`;
  const frames = Array.from({ length: MOST_WORLDS }, (_, i) => { const x = 104 + i % 3 * 50, y = 42 + Math.floor(i / 3) * 44, world = worlds[i];
    return world ? `<g transform="translate(${x} ${y})">${box(0, 0, 40, 38, FRAMES[i], ink)}${box(4, 3, 32, 32, '#FFFAEE')}<path fill="${FRAMES[i]}" transform="translate(4 3) scale(2)" d="${worldPath(world)}"/></g>` : ''; }).join('');
  const shelf = `${box(262, 74, 84, 5, '#4E2A22')}${gifts.map((gift, i) => box(264 + i * 11.6, 63, 9, 11, GIFT[gift % GIFTS], 'stroke="#2A1638" stroke-width="1.5"') + box(267.5 + i * 11.6, 63, 2, 11, '#FFF6E6')).join('')}`;
  const door = home ? `${box(286, 92, 46, 78, '#FFE9A7', ink)}<path fill="#7A3E22" ${ink} d="M332 92l20 8v78l-20-8z"/>` : `${box(286, 92, 46, 78, '#7A3E22', ink)}<circle cx="324" cy="134" r="3" fill="#FFCE63"/>`;
  const chair = (/** @type {number} */ x, /** @type {number} */ y) => `<path fill="#C98A4B" stroke="#2A1638" stroke-width="2" d="M${x} ${y}h24v6h-3v14h-5v-14h-8v14h-5v-14h-3z"/>`;
  const table = home ? `${chair(74, 172)}${chair(222, 172)}<g transform="translate(0 14)"><path fill="#A8642F" ${ink} d="M142 158h66v7h-8v20h-6v-20h-38v20h-6v-20h-8z"/><path fill="#FFFAEE" stroke="#2A1638" stroke-width="2" d="M160 150h30v8h-30z"/><path fill="#2B8A78" d="M164 152h4v4h-4zM172 152h4v4h-4zM180 152h4v4h-4z"/></g><g class="cb-free">${chair(163, 194)}</g>` : '';
  return `${box(0, 0, 360, 172, home ? '#B8704A' : '#A05F43')}${planks}${box(0, 170, 360, 50, '#6B3A2A')}${box(0, 168, 360, 4, '#4E2A22')}<path fill="#C2476F" d="M96 186h168l16 24H80z"/><path fill="none" stroke="#FFCE63" stroke-width="2" d="M104 190h152l10 16H94z"/>
    ${night}${frames}<g data-met="${met.join(' ')}"></g>${shelf}${door}${table}${wire}${lamps}<g transform="translate(${home ? '84 154' : '48 164'}) scale(${home ? .5 : .62})">${pip(4)}</g>`;
}

/** @param {import('./passport-core.js').Passport} passport @param {boolean} kept @returns {HTMLElement[]} */
export function pipsCabin(passport, kept) {
  const frame = make('div', lanternsLit(passport).every(Boolean) ? 'cb-room home' : 'cb-room'), ns = 'http://www.w3.org/2000/svg';
  frame.innerHTML = `<svg viewBox="0 0 360 220" aria-hidden="true" focusable="false">${room(passport)}</svg>`;
  // The stickers: the animals of the album, in a row along the wall.
  const wall = /** @type {SVGGElement} */ (frame.querySelector('[data-met]')), met = Array.from({ length: 12 }, (_, i) => i).filter((animal) => animal === passport.animal || passport.met.includes(animal));
  met.forEach((animal, i) => { const one = figure(animal, 'none', '#FFE9A7'); one.setAttribute('transform', `translate(${107 + i * 15} 138) scale(.36)`); wall.append(one); });
  if (passport.animal !== null) {
    const lane = make('button', 'cb-lane'), walker = make('span', 'cb-walk'), hop = make('span', 'cb-hop'), art = document.createElementNS(ns, 'svg');
    lane.setAttribute('aria-label', 'My animal');
    art.setAttribute('viewBox', '-4 -20 44 54');
    art.setAttribute('aria-hidden', 'true');
    art.append(figure(passport.animal, passport.wear, '#FFCE63'));
    if (passport.job !== 'none') art.insertAdjacentHTML('beforeend', `<g transform="translate(30 14) scale(.5)">${tool(passport.job)}</g>`);
    hop.append(art);
    walker.append(hop);
    lane.append(walker);
    let step = 0;
    lane.addEventListener('click', () => { hop.classList.remove('now'); void hop.offsetWidth; hop.classList.add('now'); tone(SCALE[step++ % SCALE.length]); buzz(15); });
    frame.append(lane);
  }
  const all = [make('h3', 'pp-cover-title', 'Pip’s cabin'), frame];
  if (!passport.worlds.length) return all;
  const list = make('ul', 'cb-worlds');
  passport.worlds.forEach((world, i) => {
    const one = make('li'), off = make('button', 'plain', 'Take it down');
    one.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="${FRAMES[i]}" d="${worldPath(world)}"/></svg>`;
    if (kept) one.append(off);
    off.addEventListener('click', () => {
      if (!worldGone(world)) return;
      passport.worlds = passport.worlds.filter((other) => other !== world);
      document.dispatchEvent(new CustomEvent('pip-passport', { detail: 'cabin' })); // the page draws the room again
    });
    list.append(one);
  });
  const more = document.createElement('details');
  more.append(make('summary', '', 'Pictures from your garden'), list);
  return [...all, more];
}

// The passport page listens for this (passport.js); a test in Node has no page.
if (typeof document !== 'undefined') document.dispatchEvent(new CustomEvent('pip-cabin', { detail: pipsCabin }));
