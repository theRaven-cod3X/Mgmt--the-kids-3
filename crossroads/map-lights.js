// The lights of Pip's map. Every place to play has a window here that says what you can do there. It is dark until its stamp
// is in the passport on this device (passport-badges.js); then it glows. Nothing new is kept: the stamps were there before.
// Each window leads where the chosen island may go, so a child's map never opens a grown-ups' page.
import { viewFor } from './navigation.js';
import { keptAge, keptPassport } from './passport-store.js';

/** @typedef {'everyone' | 'kids' | 'teens' | 'youngadults' | 'adults'} Island */
/** @typedef {{ stamp: import('./passport-core.js').Stamp, name: string, land: string, does: string, to: Record<Island, string> }} Window */
/** @param {string} href @returns {Record<Island, string>} */
const same = (href) => ({ everyone: href, kids: href + (href.includes('#') ? '' : '#view-kids'), teens: href + (href.includes('#') ? '' : '#view-teens'), youngadults: href + (href.includes('#') ? '' : '#view-youngadults'), adults: href + (href.includes('#') ? '' : '#view-adults') });
const GARDEN = 'https://malign.tech/garden/', WORKSHOP = 'https://malign.tech';
/** @type {Window[]} */
export const WINDOWS = [
  { stamp: 'life', name: 'Game of Life', land: 'nightsky', does: 'Draw squares and watch them live, move and grow.', to: { everyone: './#build', kids: GARDEN, teens: WORKSHOP, youngadults: './#youngadults', adults: './#adults' } },
  { stamp: 'games', name: 'Pip’s games', land: 'workshop', does: 'Try Pip’s small games.', to: { everyone: './#build', kids: GARDEN + '#games-title', teens: WORKSHOP + '/#games-title', youngadults: './#youngadults', adults: './#adults' } },
  { stamp: 'beat', name: 'Bonnie’s Beat', land: 'village', does: 'Follow the glowing paw and Bonnie dances.', to: same('music.html#tap') },
  { stamp: 'family', name: 'Balanced Family', land: 'garden', does: 'Share hearts in Pip’s 2 + 1 game on one screen', to: same('family.html') },
  { stamp: 'quiz', name: 'Pip’s AI alignment quiz', land: 'mars', does: 'Six questions before take-off. No answer is wrong.', to: same('./#build') },
  { stamp: 'journey', name: 'Pip’s journey', land: 'nightsky', does: 'Play along at twelve stations from Mars to Earth', to: same('roadmap.html') },
  { stamp: 'shop', name: 'Shop', land: 'shop', does: 'Draw an idea for Pip', to: { everyone: 'https://malign.shop', kids: 'https://shop.malign.me', teens: 'https://shop.malign.tech', youngadults: './#youngadults-shop', adults: './#adults-shop' } },
  { stamp: 'books', name: 'Books', land: 'books', does: 'Read, draw and sing with Pip', to: { everyone: 'https://malign.me/pip-books.html', kids: 'https://malign.me/pip-books.html', teens: './#build', youngadults: './#youngadults-books', adults: './#adults-books' } },
  { stamp: 'heroes', name: 'Heroes', land: 'heroes', does: 'Seven dedications, each with a symbol drawn in cells', to: same('heroes.html') },
  { stamp: 'music', name: 'Music', land: 'music', does: 'Five pieces played by a tiny Game of Life', to: same('music.html') },
];

/** The island that the address names, or else the one of the age group that this device keeps. @param {string} hash @param {string | null} age @returns {Island} */
export const islandFor = (hash, age) => /** @type {Island} */ (viewFor('', '/map.html', hash) || (hash ? '' : age) || 'everyone');

const box = globalThis.document?.getElementById('m-play');
function light() {
  if (!box) return;
  const island = islandFor(location.hash, keptAge()), stamps = keptPassport()?.passport.stamps || [], pass = !!keptPassport();
  const list = /** @type {HTMLElement} */ (box.querySelector('.m-windows')), lit = WINDOWS.filter(({ stamp }) => stamps.includes(stamp)).length;
  list.replaceChildren(...WINDOWS.map(({ stamp, name, land, does, to }) => {
    const row = document.createElement('li'), way = document.createElement('a'), thumb = document.createElement('span'), words = document.createElement('span');
    const title = document.createElement('b'), what = document.createElement('small'), on = stamps.includes(stamp);
    way.href = to[island];
    way.className = on ? 'lit' : '';
    thumb.className = 'pl-thumb';
    thumb.dataset.place = land;
    thumb.setAttribute('aria-hidden', 'true');
    title.textContent = name;
    what.textContent = does;
    words.append(title, what);
    if (on) words.append(Object.assign(document.createElement('em'), { textContent: 'You played here' }));
    way.append(thumb, words);
    row.append(way);
    return row;
  }));
  /** @type {HTMLElement} */ (box.querySelector('.m-tally')).textContent = pass ? lit + '/' + WINDOWS.length : '';
  /** @type {HTMLElement} */ (box.querySelector('#m-pass')).hidden = pass;
  /** @type {HTMLElement} */ (box.querySelector('#m-how')).hidden = !pass;
  box.hidden = false;
}
if (box) {
  addEventListener('hashchange', light);
  addEventListener('pageshow', light); // also when Back brings the page out of the browser's memory
  light();
}
