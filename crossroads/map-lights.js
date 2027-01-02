// The lights of Pip's map. Every place to play has a stop on the map that says what you can do there. With a passport it is
// dark until its stamp is in the passport on this device (passport-badges.js); then it glows. Nothing new is kept: the stamps were there before.
// Each stop leads where the chosen island may go, so a child's map never opens a grown-ups' page.
import { viewFor } from './navigation.js';
import { keptAge, keptPassport } from './passport-store.js';

/** @typedef {'everyone' | 'kids' | 'teens' | 'youngadults' | 'adults'} Island */
/** @typedef {{ stamp: import('./passport-core.js').Stamp, shelf: 'Play' | 'Discover' | 'Community' | 'Music', icon: string, name: string, land: string, does: string, to: Record<Island, string> }} Window */
/** @param {string} href @returns {Record<Island, string>} */
const same = (href) => ({ everyone: href, kids: href + (href.includes('#') ? '' : '#view-kids'), teens: href + (href.includes('#') ? '' : '#view-teens'), youngadults: href + (href.includes('#') ? '' : '#view-youngadults'), adults: href + (href.includes('#') ? '' : '#view-adults') });
const GARDEN = 'https://malign.tech/garden/', WORKSHOP = 'https://malign.tech';
/** @type {Window[]} */
export const WINDOWS = [
  { stamp: 'life', shelf: 'Play', icon: '🎲', name: 'Game of Life', land: 'nightsky', does: 'Draw squares and watch them live, move and grow.', to: { everyone: './#build', kids: GARDEN, teens: WORKSHOP, youngadults: './#youngadults', adults: './#adults' } },
  { stamp: 'games', shelf: 'Play', icon: '🎮', name: 'Pip’s games', land: 'workshop', does: 'Try Pip’s small games.', to: { everyone: 'games.html', kids: GARDEN + '#games-title', teens: WORKSHOP + '/#games-title', youngadults: './#youngadults', adults: './#adults' } },
  { stamp: 'beat', shelf: 'Play', icon: '🐾', name: 'Bonnie’s Beat', land: 'village', does: 'Follow the glowing paw and Bonnie dances.', to: same('music.html#tap') },
  { stamp: 'family', shelf: 'Play', icon: '💞', name: 'Balanced Family', land: 'garden', does: 'Share hearts in Pip’s 2 + 1 game on one screen', to: same('family.html') },
  { stamp: 'quiz', shelf: 'Play', icon: '🤖', name: 'Pip’s AI alignment quiz', land: 'mars', does: 'Six questions before take-off. No answer is wrong.', to: same('./#build') },
  { stamp: 'journey', shelf: 'Discover', icon: '🧭', name: 'Pip’s journey', land: 'nightsky', does: 'Play along at twelve stations from Mars to Earth', to: same('roadmap.html') },
  { stamp: 'shop', shelf: 'Discover', icon: '🛍️', name: 'Shop', land: 'shop', does: 'Draw an idea for Pip', to: { everyone: 'https://malign.shop', kids: 'https://shop.malign.me', teens: 'https://shop.malign.tech', youngadults: './#youngadults-shop', adults: './#adults-shop' } },
  { stamp: 'books', shelf: 'Discover', icon: '📚', name: 'Books', land: 'books', does: 'Read, draw and sing with Pip', to: { everyone: 'https://malign.me/pip-books.html', kids: 'https://malign.me/pip-books.html', teens: './#build', youngadults: './#youngadults-books', adults: './#adults-books' } },
  { stamp: 'heroes', shelf: 'Community', icon: '⭐', name: 'Unsung Heroes', land: 'heroes', does: 'Seven dedications, each with a symbol drawn in cells', to: same('heroes.html') },
  { stamp: 'music', shelf: 'Music', icon: '🎵', name: 'Heart and Soul', land: 'music', does: 'Five pieces played by a tiny Game of Life', to: same('music.html') },
];

/** The island that the address names, or else the one of the age group that this device keeps. @param {string} hash @param {string | null} age @returns {Island} */
export const islandFor = (hash, age) => /** @type {Island} */ (viewFor('', '/map.html', hash) || (hash ? '' : age) || 'everyone');

const box = globalThis.document?.getElementById('m-play');
/** A stop for a place that the chosen island does not list by itself. @param {Window} place @param {Island} island */
function stop({ stamp, name, land, icon, does, to }, island) {
  const row = document.createElement('li'), way = document.createElement('a'), thumb = document.createElement('span'), words = document.createElement('span');
  row.dataset.stamp = stamp;
  row.className = 'm-added';
  way.href = to[island];
  thumb.className = 'pl-thumb';
  thumb.dataset.place = land;
  thumb.setAttribute('aria-hidden', 'true');
  thumb.append(Object.assign(document.createElement('i'), { textContent: icon }));
  words.className = 'm-words';
  words.append(Object.assign(document.createElement('b'), { textContent: name }), Object.assign(document.createElement('small'), { textContent: does }));
  way.append(thumb, words);
  row.append(way);
  return row;
}
// Every place stands on the map once: a stop that is in the page lights up itself, and the others join their shelf.
function light() {
  if (!box) return;
  const island = islandFor(location.hash, keptAge()), kept = keptPassport(), stamps = kept?.passport.stamps || [];
  const home = /** @type {HTMLElement} */ (document.getElementById(island));
  /** @type {Map<Element | null, Element>} the last stop of each shelf so far, so that the places keep the order of WINDOWS */
  const last = new Map();
  for (const place of WINDOWS) {
    let row = home.querySelector(`[data-stamp="${place.stamp}"]`);
    if (!row) {
      const shelf = home.querySelector(`[data-shelf="${place.shelf}"]`);
      row = stop(place, island);
      if (last.has(shelf)) last.get(shelf)?.after(row);
      else shelf?.prepend(row);
    }
    last.set(row.parentElement, row);
    const lit = stamps.includes(place.stamp);
    row.classList.toggle('lit', lit);
    row.querySelector('em')?.remove();
    if (lit) row?.querySelector('.m-words')?.append(Object.assign(document.createElement('em'), { textContent: 'You played here' }));
  }
  document.querySelector('.m-islands')?.classList.toggle('has-pass', !!kept);
  /** @type {HTMLElement} */ (box.querySelector('.m-tally')).textContent = kept ? WINDOWS.filter(({ stamp }) => stamps.includes(stamp)).length + '/' + WINDOWS.length : '';
  /** @type {HTMLElement} */ (box.querySelector('#m-pass')).hidden = !!kept;
  /** @type {HTMLElement} */ (box.querySelector('#m-how')).hidden = !kept;
  box.hidden = false;
}
if (box) {
  addEventListener('hashchange', light);
  addEventListener('pageshow', light); // also when Back brings the page out of the browser's memory
  light();
}
