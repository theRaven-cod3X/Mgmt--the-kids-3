// Passport control on Earth. After the landing Pip shows his own passport together with the pilot's, both get their
// stamp, and a grown-up is asked how the passport is to be kept: on this device, partly shared or public. That answer is
// a wish kept with the passport; nothing is sent, because the visitors' board is not open. Kids and teenagers are told
// that theirs stays here and see no other way. The same two passports open the making of one (passport-steps.js).
import { BOARD_OPEN, FLAGS, PAINTS, SHARES, isYoung, nameWords } from './passport-core.js';
import { keptPassport, shareKept } from './passport-store.js';
import { ANIMAL_ART, journeyWay } from './passport-badges.js';
import { pip } from './film-art.js';
import { STAR_ANIMALS, figure } from './star-animal.js';
import { buzz, cheer, hull, make, squares } from './tour-kit.js';

export const ANIMAL_NAMES = Object.freeze(['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig']);
/** The three ways to keep a passport, as cards. @type {Record<import('./passport-core.js').Share, [string, string, string]>} */
const WAYS = {
  device: ['🔒', 'Only on this device', 'Nobody else sees it.'],
  partly: ['🎭', 'Partly shared', 'A visitor number with your animal and stamps. No name.'],
  public: ['🌍', 'Public', 'A username you choose, with your animal and stamps.'],
};

/** @param {HTMLElement} face @param {HTMLElement} called @param {HTMLElement[]} lines */
function booklet(face, called, ...lines) {
  const card = make('div', 'pass-booklet'), words = make('div'), mark = make('span', 'pass-landed', '🌍');
  face.setAttribute('aria-hidden', 'true');
  mark.setAttribute('aria-hidden', 'true');
  words.append(called, ...lines);
  card.append(face, words, mark);
  return card;
}
/** Pip's own passport. He was born on 1 January 2027, before Chinese New Year, so he is a Fire Horse. */
export function pipPassport() {
  const face = make('span', 'pass-face'), called = make('b', '', 'Pip'), sign = make('small');
  face.innerHTML = `<svg viewBox="-38 -60 76 100">${pip(2.5)}</svg>`;
  called.translate = false;
  sign.append(make('span', '', 'Fire'), ' ', make('span', '', 'Horse'), ' 🐎');
  return booklet(face, called, sign, make('small', '', 'Pip’s birthday is 1 January 2027.'));
}
/** The pilot's passport as others may see it: without the element, which with the animal tells the birth year.
 * @param {import('./passport-core.js').Passport} passport */
export function pilotPassport(passport) {
  const called = make('b', '', nameWords(passport.name));
  called.translate = false;
  return booklet(make('span', 'pass-face', passport.animal === null ? '🛸' : ANIMAL_ART[passport.animal]), called, ...(passport.animal === null ? [] : [make('small', '', ANIMAL_NAMES[passport.animal])]));
}

/** What a job in Pip's crew brings along, one square for each letter: a map, a pot, a gear, a book, a note, a telescope. */
const TOOL_ART = Object.freeze(/** @type {Record<Exclude<import('./passport-core.js').Job, 'none'>, string[]>} */ ({
  navigator: ['wwwwwwwww', 'wbbwwwwgw', 'wbwwrwwgg', 'wwwrwwwww', 'wwrwwrwrw', 'wggwwwrww', 'wggwwrwrw'],
  gardener: ['..g...g..', '.ggg.ggg.', '..ggygg..', '....g....', '....g....', '.ooooooo.', '..ooooo..', '..ooooo..'],
  inventor: ['...y.y...', '.yyyyyyy.', '.yykkkyy.', 'yyk...kyy', '.yykkkyy.', '.yyyyyyy.', '...y.y...'],
  storyteller: ['.www.www.', 'owwwwwwwo', 'owkkwkkwo', 'owwwwwwwo', 'owkkwkkwo', 'owwwwwwwo', 'ooooooooo'],
  musician: ['..pppppp', '..pppppp', '..p....p', '..p....p', 'ppp..ppp', 'ppp..ppp'],
  watcher: ['......bbb', '...bbbbbb', 'bbbbbbb..', 'bbbb.....', '...k.....', '..k.k....', '.k...k...'],
}));
const TOOL_COLOURS = { w: '#FFF6E6', b: '#7CC4F5', g: '#6FD08C', r: '#E5484D', y: '#FFCE63', o: '#E0843C', k: '#F0D9C4', p: '#FF9FD0' };
/** @param {import('./passport-core.js').Job} job @returns {string} nothing without a job */
export const tool = (job) => job === 'none' ? '' : squares(TOOL_ART[job], TOOL_COLOURS);

/** The pilot's portrait on the passport: the star animal on Mars with what it wears, its seven stars, the tool of its job
 * and the pilot's own rocket. For behind the PIN only. @param {import('./passport-core.js').Passport} passport
 * @param {[number, number][]} stars the animal's stars in a 300 by 200 sky, or none @returns {SVGSVGElement} */
export function portrait({ animal, wear, job, rocket: [paint, flag] }, stars) {
  const ns = 'http://www.w3.org/2000/svg', picture = document.createElementNS(ns, 'svg'), friend = document.createElementNS(ns, 'g'), [main, shade] = PAINTS[paint].colours;
  for (const [name, value] of [['viewBox', '0 0 240 170'], ['aria-hidden', 'true'], ['focusable', 'false']]) picture.setAttribute(name, value);
  friend.setAttribute('class', 'pp-friend');
  const sky = [[14, 20], [40, 46], [66, 14], [92, 62], [84, 30], [222, 96], [18, 78], [150, 96], [206, 14]].map(([x, y], i) => `M${x} ${y}h${2 + i % 2}v${2 + i % 2}h-${2 + i % 2}z`).join('');
  const own = stars.length ? `<g transform="translate(92 2) scale(.46)"><path fill="none" stroke="#FFE9A7" stroke-width="3" opacity=".4" d="M${stars.map((at) => at.join(' ')).join('L')}"/><path fill="#FFE9A7" d="${stars.map(([x, y]) => `M${x - 5} ${y - 5}h10v10h-10z`).join('')}"/></g>` : '';
  const cloth = FLAGS[flag].rows.flatMap((row, y) => [...row].map((one, x) => one === 'o' ? `M${x * 3} ${y * 3}h3v3h-3z` : '')).join('');
  const banner = cloth ? `<path stroke="#FFF1DC" stroke-width="2.5" d="M68 142V92"/><g transform="translate(69 92)"><path fill="#FFF6E6" d="M0-1h23v17H0z"/><path fill="${shade}" transform="translate(1 0)" d="${cloth}"/></g>` : '';
  picture.innerHTML = `<path fill="#131A45" d="M0 0h240v170H0z"/><path fill="#3A2360" d="M0 92h240v78H0z"/><path fill="#6B2C5A" d="M0 110h30v-8h46v8h40v-6h60v-8h40v14h24v60H0z"/><path fill="#FFE9A7" opacity=".8" d="${sky}"/>${own}
    <path fill="#B4503C" d="M0 138h240v32H0z"/><path fill="#8F3A34" d="M20 150h34v5H20zM112 158h48v5h-48zM196 148h26v5h-26z"/><path fill="#D06A48" d="M0 138h240v4H0z"/>
    <g transform="translate(18 144) rotate(-90) scale(1.55)">${hull.replace(/#ff6b6b/i, main)}</g>${banner}<g class="pp-tool"><g transform="translate(182 ${146 - (job === 'none' ? 0 : TOOL_ART[job].length * 5.2)}) scale(1.3)">${tool(job)}</g></g>`;
  if (animal === null) friend.innerHTML = '<g transform="translate(134 122)"><path fill="#8FB4D6" stroke="#101D3F" stroke-width="4" d="M-18-4a18 18 0 0 1 36 0"/><ellipse cy="4" rx="36" ry="12" fill="#FFCE63" stroke="#101D3F" stroke-width="4"/></g>';
  else { const one = figure(animal, wear, '#FFCE63'), rows = STAR_ANIMALS[animal]; one.setAttribute('transform', `translate(${134 - rows[0].length * 4.4} ${146 - rows.length * 8.8}) scale(2)`); friend.append(one); }
  picture.append(friend);
  return picture;
}

/** The three cards, for a grown-up's kept passport; the kept answer is the one picked. Nothing for the young.
 * @param {import('./passport-core.js').Passport} passport @returns {HTMLElement[]} */
export function shareCards(passport) {
  if (isYoung(passport.age)) return [];
  const row = make('div', 'pass-cards pass-ways');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'How shall I keep your passport?');
  for (const share of SHARES) {
    const [icon, word, line] = WAYS[share], one = make('button'), sign = make('span', 'pass-icon', icon);
    sign.setAttribute('aria-hidden', 'true');
    one.append(sign, make('span', '', word), make('small', '', line));
    one.setAttribute('aria-pressed', String(share === passport.share));
    one.addEventListener('click', () => {
      if (!shareKept(share)) return;
      passport.share = share;
      for (const other of row.children) other.setAttribute('aria-pressed', String(other === one));
    });
    row.append(one);
  }
  return [row, make('p', 'pass-note', BOARD_OPEN ? 'Choose what your card shows. On our page for grown-ups you sign in, pick a username or stay anonymous, and publish. You can delete your card there at any time.' : 'Nothing is shared yet: the board is not open. I will ask you again before anything is sent.')];
}

/** The desk itself, without its heading. @param {import('./passport-core.js').Passport} passport @param {boolean} saved
 * false when the browser could not keep it: the kept passport is then another pilot's and is neither shown nor changed
 * @param {() => void} done @param {boolean} [offer] after the stamp Pip offers the Journey of Life too */
export function passportDesk(passport, saved, done, offer = false) {
  const desk = make('div', 'pass-desk'), pair = make('div', 'pass-pair'), said = make('p', 'pass-hello', '“Hello, Earth! This is my passport, and this is my friend’s.”'), go = make('button', 'pass-go', 'Stamp my passport');
  const kept = saved ? keptPassport()?.passport : null, ways = kept ? shareCards(kept) : [];
  pair.append(pipPassport(), pilotPassport(passport));
  let stamped = false;
  go.addEventListener('click', () => {
    if (stamped) { done(); return; }
    stamped = true;
    pair.classList.add('stamped');
    said.textContent = 'Welcome to Earth!';
    go.textContent = 'Go on';
    if (offer) go.after(make('p', 'pass-hello', 'Would you like to see the Journey of Life now? You can also do it later.'), journeyWay('pass-journey'));
    cheer();
    buzz([30, 40, 60]);
  });
  said.setAttribute('role', 'status');
  desk.append(said, pair, ...(ways.length ? [make('h3', '', 'How shall I keep your passport?'), ...ways] : [make('p', 'pass-note', kept ? 'It is kept in this browser only.' : 'This browser would not keep it, so it lasts until you close this page.')]), go);
  return desk;
}

/** The desk as a whole screen over the landing (arcade.js). It closes when the flight does; closed early, the passport
 * stays as it is: on this device. @param {HTMLElement} box @param {import('./passport-core.js').Passport} passport @param {AbortSignal} signal */
export function openDesk(box, passport, signal) {
  const dialog = /** @type {HTMLDialogElement} */ (make('dialog', 'tour-sheet passport pass-control')), head = make('header'), title = make('h2', '', 'Passport control on Earth'), close = make('button', 'tour-btn tour-close', 'Close');
  title.id = 'pass-control-title';
  title.tabIndex = -1;
  dialog.setAttribute('aria-labelledby', title.id);
  dialog.dataset.place = 'mars';
  close.addEventListener('click', () => dialog.close());
  head.append(title, close);
  dialog.append(head, passportDesk(passport, true, () => dialog.close(), true));
  // Escape closes the desk and not the flight behind it.
  dialog.addEventListener('cancel', (event) => event.stopPropagation());
  dialog.addEventListener('close', () => { dialog.remove(); document.getElementById('home-title')?.focus({ preventScroll: true }); }, { once: true });
  signal.addEventListener('abort', () => dialog.close(), { once: true });
  box.append(dialog);
  dialog.showModal();
  title.focus({ preventScroll: true });
}
