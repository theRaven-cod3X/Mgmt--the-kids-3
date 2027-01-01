// The stamps of Pip's passport, earned while visiting malign.io: one for each small game. Building the rocket, the
// star animal, the hatch, Pip's six questions, the flight, the landing, and each screen of the landing tour.
// A stamp is earned once and never lost; staying away costs nothing. Everything stays in the passport on this device
// (passport-store.js): nothing here is sent, counted against anyone or timed. No list of taps is kept, only the stamp.
// A visitor without a passport earns nothing and is told nothing.
import { GARDEN, LITTLE_GAMES, marsPage } from './navigation.js';
import { HIDDEN, INTRO_STAMPS, LANTERNS, STAMPS, awayFor, lanternsLit, YOUNG_STAMPS, isYoung, medalFor, nameWords } from './passport-core.js';
import { foundKept, keptPassport, stampKept } from './passport-store.js';
import { SCALE, buzz, make, tone } from './tour-kit.js';

/** The picture and the name of each stamp, in the passport's order. */
export const STAMP_ART = Object.freeze({ builder: ['🚀', 'Builder'], animal: ['✨', 'My animal'], pilot: ['🪪', 'Pilot'], thinker: ['🧠', 'Thinker'], flyer: ['🐦', 'Flyer'], landed: ['🌍', 'Landed'], life: ['🟩', 'Game of Life'], games: ['🎮', 'Pip’s games'], beat: ['🐾', 'Bonnie’s Beat'], family: ['💛', 'Balanced Family'], quiz: ['❓', 'Pip’s AI alignment quiz'], journey: ['🛰️', 'Pip’s journey'], shop: ['💡', 'Shop'], books: ['📚', 'Books'], heroes: ['⭐', 'Heroes'], music: ['🎵', 'Music'], words: ['🗺️', 'Word traveller'], dao: ['🏛️', 'Senate'] });
export const ANIMAL_ART = Object.freeze(['🐀', '🐂', '🐅', '🐇', '🐉', '🐍', '🐎', '🐐', '🐒', '🐓', '🐕', '🐖']);

/** The stamps from the garden and the workshop. @type {Readonly<Record<import('./passport-core.js').Away, readonly [string, string]>>} */
export const AWAY_ART = Object.freeze({ garden: ['🌱', 'Garden'], workshop: ['🔧', 'Workshop'], falling: ['🌸', 'Falling Garden'], mail: ['💌', 'Mars Mail'], comet: ['☄️', 'Comet Curling'], seed: ['🪴', 'One Seed of Life'] });
/** Where one of them is earned: the garden's gentler round for kids, the workshop's for everybody else.
 * @param {import('./passport-core.js').Away} stamp @param {unknown} age */
function awayWay(stamp, age) {
  if (stamp === 'garden') return GARDEN;
  if (stamp === 'workshop') return 'https://malign.tech/#stations-title';
  const game = LITTLE_GAMES.find(({ picture }) => picture === stamp);
  return (age === 'kids' ? game?.href : game?.teens) || GARDEN;
}

/** The stamps a pilot of this age can earn: the young never see the Senate's. @param {unknown} age */
export const stampsFor = (age) => isYoung(age) ? YOUNG_STAMPS : STAMPS;
export { INTRO_STAMPS };
/** @param {string} id @returns {id is import('./passport-core.js').Stamp} */
export const isStamp = (id) => STAMPS.some((stamp) => stamp === id);

/** The row of stamps, the earned ones in colour. @param {readonly string[]} got @param {readonly import('./passport-core.js').Stamp[]} [list] */
export function stampRow(got, list = STAMPS) {
  const row = make('ul', 'pass-stamps');
  for (const stamp of list) {
    const [icon, word] = STAMP_ART[stamp], one = make('li', got.includes(stamp) ? 'got' : ''), mark = make('span', '', icon);
    mark.setAttribute('aria-hidden', 'true');
    one.append(mark, make('span', '', word));
    row.append(one);
  }
  return row;
}

/** Where the game of a stamp is played in full; the others are on Mars and in the landing tour. */
export const STAMP_WAY = Object.freeze(/** @type {Partial<Record<import('./passport-core.js').Stamp, string>>} */ ({ family: 'family.html', music: 'music.html', beat: 'music.html#tap', journey: 'roadmap.html#next-title', heroes: 'heroes.html', words: 'index.html' }));
/** @param {import('./passport-core.js').Stamp} stamp */
const wayTo = (stamp) => { const way = STAMP_WAY[stamp] || 'index.html#build'; return /^(?:music|heroes)\./.test(way) ? way : marsPage(way); };

const MEDAL = { bronze: ['🥉', 'Bronze'], silver: ['🥈', 'Silver'], gold: ['🥇', 'Gold'] };

/** The treasure map: the same stamps as stops on a trail across Mars. An earned stop is lit, one still to earn leads
 * to its game, and a cross marks the next one. @param {import('./passport-core.js').Passport} passport @returns {SVGSVGElement} */
export function treasureMap(passport) {
  const ns = 'http://www.w3.org/2000/svg', list = stampsFor(passport.age), across = 4, rows = Math.ceil(list.length / across);
  /** @param {string} tag @param {Record<string, string>} attrs @param {string} [text] */
  const svg = (tag, attrs, text = '') => { const one = document.createElementNS(ns, tag); for (const [name, value] of Object.entries(attrs)) one.setAttribute(name, value); if (text) one.textContent = text; return one; };
  const map = /** @type {SVGSVGElement} */ (svg('svg', { class: 'pp-trail', viewBox: `0 0 320 ${rows * 72 + 16}`, role: 'group' }));
  // The trail winds: left to right, then back, like a path drawn by hand.
  const at = list.map((_, i) => { const row = Math.floor(i / across), col = row % 2 ? across - 1 - i % across : i % across; return [40 + col * 80, 44 + row * 72]; });
  map.append(svg('path', { class: 'pp-trail-way', d: at.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join(''), fill: 'none' }));
  const next = list.find((stamp) => !passport.stamps.includes(stamp));
  list.forEach((stamp, i) => {
    const [icon, word] = STAMP_ART[stamp], [x, y] = at[i], earned = passport.stamps.includes(stamp);
    const stop = svg(earned ? 'g' : 'a', { class: earned ? 'pp-stop got' : stamp === next ? 'pp-stop next' : 'pp-stop', 'aria-label': word, ...(earned ? { role: 'img' } : { href: wayTo(stamp) }) });
    stop.append(svg('circle', { cx: String(x), cy: String(y), r: '22' }), svg('text', { x: String(x), y: String(y), 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': '22', 'aria-hidden': 'true' }, icon));
    if (stamp === next) stop.append(svg('path', { class: 'pp-cross', d: `M${x + 12} ${y - 30}l12 12m0 -12l-12 12`, fill: 'none' }));
    map.append(stop);
  });
  return map;
}

/** Twelve lights for the way home: a lantern for each station, Rat to Pig. A dark one leads to the game that lights it.
 * @param {import('./passport-core.js').Passport} passport @returns {HTMLElement} */
export function lanternBoard(passport) {
  const box = make('section', 'vn-lights'), lit = lanternsLit(passport), on = lit.filter(Boolean).length, tally = make('p', 'vn-lights-tally', `${on} / ${lit.length}`), row = make('ol', 'vn-lights-row');
  tally.translate = false;
  tally.dir = 'ltr';
  LANTERNS.forEach((ways, station) => {
    const reach = ways.filter((way) => way !== 'workshop' || passport.age !== 'kids'), way = reach.find((one) => [...passport.stamps, ...passport.away].some((got) => got === one)) || reach[0];
    const [icon, word] = way in AWAY_ART ? AWAY_ART[/** @type {import('./passport-core.js').Away} */ (way)] : STAMP_ART[/** @type {import('./passport-core.js').Stamp} */ (way)];
    const one = make('li', lit[station] ? 'got' : ''), inner = lit[station] ? make('span') : make('a'), lamp = make('span', 'vn-lamp', ANIMAL_ART[station]);
    lamp.setAttribute('aria-hidden', 'true');
    if (inner instanceof HTMLAnchorElement) inner.href = way === 'life' ? passport.age === 'kids' ? GARDEN : 'https://malign.tech/' : way in AWAY_ART ? awayWay(/** @type {import('./passport-core.js').Away} */ (way), passport.age) : wayTo(/** @type {import('./passport-core.js').Stamp} */ (way));
    const game = make('span', 'vn-lamp-game', icon);
    game.setAttribute('aria-hidden', 'true');
    inner.append(lamp, make('span', '', word), game);
    one.append(inner);
    row.append(one);
  });
  box.append(make('h3', '', 'Twelve lights for the way home'), tally, make('p', '', on === lit.length ? HOME_NOW : 'Each of these games lights one lantern in Pip’s cabin. No light ever goes out.'), row);
  if (on === lit.length) box.classList.add('full');
  return box;
}
export const HOME_NOW = 'All twelve lights are on. Pip is home, and one chair is free for a friend.';

/** The badge book: a count and every stamp this pilot can earn. An earned one is in colour; one still to earn leads to its game.
 * @param {import('./passport-core.js').Passport} passport @returns {HTMLElement[]} */
export function stampBook(passport) {
  const list = stampsFor(passport.age), got = list.filter((stamp) => passport.stamps.includes(stamp)), tally = make('p', got.length === list.length ? 'vn-pp-tally full' : 'vn-pp-tally', `${got.length} / ${list.length}`), row = make('ul', 'vn-pp-stamps');
  tally.translate = false;
  tally.dir = 'ltr';
  for (const stamp of list) {
    const [icon, word] = STAMP_ART[stamp], earned = got.includes(stamp), one = make('li', earned ? 'got' : ''), mark = make('span', '', icon), inner = earned ? make('button') : make('a');
    mark.setAttribute('aria-hidden', 'true');
    inner.append(mark, make('span', '', word));
    if (inner instanceof HTMLAnchorElement) inner.href = wayTo(stamp);
    // An earned stamp is a toy: a tap stamps it down again.
    else if (inner instanceof HTMLButtonElement) { inner.type = 'button'; inner.addEventListener('click', () => { inner.classList.remove('thump'); void inner.offsetWidth; inner.classList.add('thump'); buzz(20); }); }
    one.append(inner);
    row.append(one);
  }
  // Under the stamps: the hidden stars, one small star for each page that hides one.
  const stars = make('p', 'vn-pp-hidden'), sky = make('span', 'vn-pp-hidden-row');
  sky.setAttribute('aria-hidden', 'true');
  for (const page of HIDDEN) sky.append(make('span', passport.found.includes(page) ? 'got' : '', '★'));
  const count = make('span', '', `${passport.found.length} / ${HIDDEN.length}`);
  count.translate = false;
  count.dir = 'ltr';
  stars.append(make('span', '', 'Hidden stars'), ' ', sky, ' ', count);
  // The stamps from Pip's other places have a row of their own, so that no medal is ever taken back for them.
  const away = make('ul', 'vn-pp-stamps vn-pp-away');
  for (const stamp of awayFor(passport.age)) {
    const [icon, word] = AWAY_ART[stamp], earned = passport.away.includes(stamp), one = make('li', earned ? 'got' : ''), mark = make('span', '', icon), inner = earned ? make('button') : make('a');
    mark.setAttribute('aria-hidden', 'true');
    inner.append(mark, make('span', '', word));
    if (inner instanceof HTMLAnchorElement) inner.href = awayWay(stamp, passport.age);
    else if (inner instanceof HTMLButtonElement) { inner.type = 'button'; inner.addEventListener('click', () => { inner.classList.remove('thump'); void inner.offsetWidth; inner.classList.add('thump'); buzz(20); }); }
    one.append(inner);
    away.append(one);
  }
  const elsewhere = [make('p', 'vn-pp-elsewhere', 'From the garden and the workshop'), away];
  const medal = medalFor(got.length, list.length);
  if (!medal) return [tally, row, stars, ...elsewhere];
  const prize = make('p', `vn-pp-medal ${medal}`), sign = make('span', '', MEDAL[medal][0]);
  sign.setAttribute('aria-hidden', 'true');
  prize.append(sign, ' ', make('span', '', MEDAL[medal][1]));
  return [tally, prize, row, stars, ...elsewhere];
}

/** The passport as a small card: the made-up name and the stamps. Nothing when this device has no passport. */
export function passportCard() {
  const kept = keptPassport();
  if (!kept) return null;
  const book = make('div', 'pass-book'), who = make('p', 'pass-who'), called = make('b', '', nameWords(kept.passport.name));
  called.translate = false;
  who.append(make('span', '', 'Your passport'), called);
  const lit = lanternsLit(kept.passport), lights = make('p', 'pass-lights', `Lanterns lit: ${lit.filter(Boolean).length} of ${lit.length}`);
  book.append(who, stampRow(kept.passport.stamps, stampsFor(kept.passport.age)), lights);
  return book;
}

/** Pip's offer on Earth: the Journey of Life (bazi.html), for every age and only when it is tapped. @param {string} cls */
export function journeyWay(cls) {
  const way = make('a', cls, 'Open the Journey of Life');
  /** @type {HTMLAnchorElement} */ (way).href = 'bazi.html' + (new URLSearchParams(location.search).get('slow') === '1' ? '?slow=1' : '');
  return way;
}

/** Five short notes, made on the device. Nothing is fetched. A browser plays them only after a tap on the page: before the
 * first tap they are left out, or it would hold them back and play all five at once with the next sound. */
export function badgeSound() {
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  [0, 2, 4, 7, 8].forEach((note, i) => setTimeout(() => tone(SCALE[note], .18), i * 110));
}

/** Earn a stamp. Says so once, in a small note that leaves by itself, inside the open dialog if there is one, and
 * tells the bar at the top, whose passport button hops.
 * @param {import('./passport-core.js').Stamp} stamp @returns {boolean} whether it is new */
export function earn(stamp) {
  const lights = () => { const now = keptPassport(); return now ? lanternsLit(now.passport).filter(Boolean).length : 0; }, before = lights();
  if (!stampKept(stamp)) return false;
  if (keptPassport()?.passport.sound) badgeSound();
  buzz([30, 40, 60]);
  const home = document.querySelector('dialog[open]:last-of-type') || document.body;
  let notes = home.querySelector(':scope > .pass-notes');
  if (!notes) { notes = make('div', 'pass-notes'); home.append(notes); }
  const note = make('p', 'pass-earned'), [icon, word] = STAMP_ART[stamp], mark = make('span', '', icon);
  note.setAttribute('role', 'status');
  mark.setAttribute('aria-hidden', 'true');
  note.append(mark, make('span', '', 'New stamp in your passport:'), ' ', make('b', '', word));
  const lit = lights();
  if (lit > before) note.append(make('span', 'pass-light', lit === LANTERNS.length ? HOME_NOW : 'One more light is on in Pip’s cabin!'));
  notes.append(note);
  setTimeout(() => { note.remove(); if (notes && !notes.childElementCount) notes.remove(); }, 4200);
  document.dispatchEvent(new CustomEvent('pip-passport', { detail: 'stamp' }));
  return true;
}

/** Move the star up or down from its place in shell.css to the nearest spot with nothing to press under it, so that it
 * never catches a tap meant for a link or a button. @param {HTMLElement} star @param {HTMLElement} page */
function clearOfLinks(star, page) {
  star.style.translate = '';
  const go = /** @type {HTMLElement | null} */ (page.querySelector('.doorstep-go')); // Play follows the reader: measure where it comes to rest
  if (go) go.style.position = 'static';
  const spot = star.getBoundingClientRect(), all = page.getBoundingClientRect();
  const taken = [...page.querySelectorAll('a, button, input, select, summary')].filter((one) => one !== star).map((one) => one.getBoundingClientRect())
    .filter((one) => one.width && one.left < spot.right && one.right > spot.left);
  if (go) go.style.position = '';
  const free = (/** @type {number} */ by) => spot.top + by >= all.top && spot.bottom + by <= all.bottom && taken.every((one) => one.bottom <= spot.top + by || one.top >= spot.bottom + by);
  for (let step = 0; step <= 1200; step += 8) {
    const by = [step, -step].find(free);
    if (by !== undefined) { star.style.translate = `0 ${by}px`; return; }
  }
}

/** One small star is hidden on some of malign.io's pages, for a pilot with a passport who has not found it there yet.
 * It is a real button, so the keyboard finds it too. Finding it is kept as the page's name; nothing is timed or sent.
 * @param {string} path the page's address */
export function hideStar(path) {
  const page = HIDDEN.find((one) => path.endsWith(`/${one}.html`) || (one === 'index' && path.endsWith('/'))), kept = keptPassport();
  if (!page || !kept || kept.passport.found.includes(page) || document.querySelector('.vn-hidden-star')) return;
  const star = make('button', 'vn-hidden-star'), mark = make('span', '', '★');
  star.setAttribute('type', 'button');
  star.dataset.page = page;
  star.setAttribute('aria-label', 'Hidden star');
  mark.setAttribute('aria-hidden', 'true');
  star.append(mark);
  const home = document.querySelector('main') || document.body, watch = new ResizeObserver(() => clearOfLinks(star, home));
  star.addEventListener('click', () => {
    watch.disconnect();
    star.remove();
    if (!foundKept(page)) return;
    let notes = document.body.querySelector(':scope > .pass-notes');
    if (!notes) { notes = make('div', 'pass-notes'); document.body.append(notes); }
    const note = make('p', 'pass-earned'), sign = make('span', '', '⭐');
    note.setAttribute('role', 'status');
    sign.setAttribute('aria-hidden', 'true');
    note.append(sign, make('span', '', 'You found a hidden star!'));
    notes.append(note);
    setTimeout(() => { note.remove(); if (notes && !notes.childElementCount) notes.remove(); }, 4200);
    document.dispatchEvent(new CustomEvent('pip-passport', { detail: 'star' }));
  });
  home.append(star);
  watch.observe(home); // at once, and again whenever the page grows, shrinks or shows another part
}
