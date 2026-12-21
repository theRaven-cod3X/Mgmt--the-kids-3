// Only the adult shop serves this page and its catalogue.

// The same catalogue and prices as the game (BOOKS in public/config.js, PRINT_LEVELS and SIGNED_EDITION in
// public/tags.js). This page cannot reach those files on its own site, so they are repeated here; a test keeps
// both the same.
export const BOOKS = [{ key: 'gaia', title: 'Gaia’s book' }, { key: 'gaia-2', title: 'Gaia’s second book' }, { key: 'maya', title: '1. Maya - Book III - Crypto and Covenant' }, { key: 'maya-2', title: '2. Maya - TPoL Technical Companion' }, { key: 'tayo', title: '3. Tayo - Book III Handbook' }, { key: 'pip-christmas', title: 'Pip and the Not-So-Scary AI' }, { key: 'draw-pip', title: 'Pip is coming: draw your own Pip' }, { key: 'little', title: 'PIP the Bot LLM: the little book' }, { key: 'dao', title: 'The book of the Game of Life DAO' }, { key: 'pip-omega', title: 'Pip Ω Omega' }, { key: 'book-of-books', title: 'Kniha kníh: the book of books' }, { key: 'last-sentence', title: 'From the last sentence' }, { key: 'thank-you', title: 'Thank you, in every language' }, { key: 'recipe-for-peace', title: 'A recipe for peace' }, { key: 'pip-little', title: 'The Little Book of Pip' }];
export const LEVELS = [{ name: 'Bronze', price: '0.50 EUR' }, { name: 'Silver', price: '5 EUR' }, { name: 'Gold', price: '50 EUR' }];
export const SIGNED = { size: 99, price: '5,000,000 USD' };

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));

// Each title as an illustrated catalogue entry: a drawn cover, its shelf, its editions and how to read it.
// Pages come from the game's catalogue (BOOKS in public/config.js); a test keeps the two the same.
/** @type {Record<string, { label: string, cover: string, mark: string }>} */
const SHELVES = {
  muses: { label: 'The muses’ shelf · long reads for grown-ups', cover: '#2F3E73', mark: '✒️' },
  children: { label: 'For children, read with a grown-up', cover: '#E7A33B', mark: '🌱' },
  project: { label: 'About the game and its DAO', cover: '#1F7A45', mark: '🧩' },
  p: { label: 'Pip’s own shelf', cover: '#7A1F3D', mark: '✨' },
};
/** @type {Record<string, { shelf: string, pages?: number, read?: string }>} */
export const DETAILS = { gaia: { shelf: 'muses' }, 'gaia-2': { shelf: 'muses' }, maya: { shelf: 'muses', pages: 259 }, 'maya-2': { shelf: 'muses', pages: 252 }, tayo: { shelf: 'muses', pages: 259 }, 'pip-christmas': { shelf: 'children', pages: 19 }, 'draw-pip': { shelf: 'children', pages: 15 }, little: { shelf: 'project', read: 'https://gameoflife.digital/#manual' }, dao: { shelf: 'project' }, 'pip-omega': { shelf: 'p', pages: 31 }, 'book-of-books': { shelf: 'p', pages: 15 }, 'last-sentence': { shelf: 'p', pages: 19 }, 'thank-you': { shelf: 'p', pages: 13 }, 'recipe-for-peace': { shelf: 'p', pages: 17 }, 'pip-little': { shelf: 'children', pages: 65 } };

// What a reader sees: a plain title and what the book is. Every line comes from the books themselves or from the
// project's own pages (the muses' pages on malign.io, tools/library/READERS.md); nothing here is a guess about a book.
// BOOKS keeps the game's own titles (the numbered ones are also the download names), so the plainer names live here.
/** @type {Record<string, { name?: string, line: string }>} */
const ABOUT = {
  gaia: { line: 'The first of the muses’ books carries Gaia’s name. In the DAO’s Charter she is the patron of the Senate’s seat for Earth, climate and environment.' },
  'gaia-2': { line: 'The second book that carries Gaia’s name, the muse of Earth.' },
  maya: { name: 'Maya · Book III: Crypto and Covenant', line: 'Maya’s third book: crypto, and the promises people keep to each other.' },
  'maya-2': { name: 'Maya · TPoL Technical Companion', line: 'The technical companion to Maya’s Book III, for readers who want every detail.' },
  tayo: { name: 'Tayo · Book III Handbook', line: 'The handbook to Book III. It carries the name of Tayo, the author’s childhood friend.' },
  'pip-christmas': { line: 'Pip’s Christmas picture book, which shows children that an AI is nothing to be afraid of.' },
  'draw-pip': { line: 'A drawing book: children draw their very own Pip, one page at a time.' },
  little: { line: 'The game’s own manual: how to play Conway’s Game of Life the way this game does, and the idea behind it.' },
  dao: { line: 'The Charter, the dukát and the chain in one book. Once every seat of the Senate is filled, the Assembly votes on each new edition.' },
  'pip-omega': { line: 'From project P, the shelf where Pip began: Pip’s journey all the way to Omega.' },
  'book-of-books': { line: 'Kniha kníh is Slovak for “the book of books”: a short book from project P.' },
  'last-sentence': { line: 'A short book from project P.' },
  'thank-you': { line: 'One thank-you, said in many of the world’s languages. From project P.' },
  'recipe-for-peace': { line: 'A short book from project P, with a recipe for peace.' },
  'pip-little': { line: 'All of Pip’s little books in one: playing, being brave, and the big things: growing, changing, saying goodbye. Read it out loud, together.' },
};

// How to read each title, one clear way each. Free books open straight away; the others open on the books page with
// the title's own access code (server/book-nfts.js), and that page says whether a copy can be read yet.
const LITTLE_BOOKS = 'https://malign.me/pip-books.html';
/** @type {Record<string, { kind: 'free' | 'inside' | 'code', label: string, href: string, note: string }>} */
const WAYS = {
  'pip-little': { kind: 'free', label: 'Free PDF · 32 languages', href: LITTLE_BOOKS + '#book-shelf', note: 'Free for everyone, 2 to 3 MB a language. No account, no wallet.' },
  dao: { kind: 'free', label: 'Free PDF', href: 'https://gameoflife.digital/dao/the-dao-book.pdf', note: 'Free for everyone. No account, no wallet.' },
  little: { kind: 'free', label: 'Read inside the game', href: 'https://gameoflife.digital/#manual', note: 'Opens the manual in the game. Nothing to download.' },
  'pip-christmas': { kind: 'inside', label: 'Read it in The Little Book of Pip', href: LITTLE_BOOKS, note: 'The Little Book of Pip includes this one. Free, in 32 languages.' },
  'pip-omega': { kind: 'inside', label: 'Read it in The Little Book of Pip', href: LITTLE_BOOKS, note: 'The Little Book of Pip includes this one. Free, in 32 languages.' },
};
/** @param {string} key */
const wayOf = key => WAYS[key] || { kind: /** @type {const} */ ('code'), label: 'Open with an access code', href: `https://gameoflife.digital/books.html#${key}`,
  note: ['maya', 'maya-2', 'tayo'].includes(key) ? 'Its own code, or the answer to its puzzle on the books page.' : 'Each title has its own access code. The books page says whether a copy is ready.' };
const KINDS = { free: 'Free to read', inside: 'Free inside another book', code: 'With an access code' };

// A cover for every title: the book's own first page where the repository has it (the Little Book of Pip in the shared
// book-covers.webp, the DAO book's cover), otherwise a plain typeset cover with the title on the shelf's colour.
/** @param {string} key @param {string} name @param {string} colour */
function coverOf(key, name, colour) {
  const cover = Object.assign(document.createElement('span'), { className: 'book-cover' });
  cover.setAttribute('aria-hidden', 'true');
  cover.style.setProperty('--cover', colour);
  if (key === 'pip-little') cover.append(Object.assign(document.createElement('span'), { className: 'cover cover-EN' }));
  else if (key === 'dao') cover.append(Object.assign(document.createElement('img'), { src: 'dao-cover.jpg', alt: '', width: 64, height: 64, loading: 'lazy' }));
  else {
    cover.classList.add('typeset');
    cover.append(Object.assign(document.createElement('span'), { textContent: name }));
  }
  if (key === 'pip-little') cover.classList.add('wide');
  return cover;
}

/** @param {{ key: string, title: string }} b @param {boolean} featured */
function entry(b, featured) {
  const detail = DETAILS[b.key], shelf = SHELVES[detail.shelf], about = ABOUT[b.key], way = wayOf(b.key);
  const name = about.name || b.title;
  const li = Object.assign(document.createElement('li'), { className: 'book-entry' });
  li.dataset.way = way.kind;
  const words = document.createElement('div');
  const title = Object.assign(document.createElement('a'), { href: `https://gameoflife.digital/books.html#${b.key}`, textContent: name });
  title.dataset.tip = `Open ${name} in the books’ home`;
  const heading = document.createElement(featured ? 'h3' : 'h4');
  heading.append(title);
  const edition = detail.pages ? `PDF, ${detail.pages} pages · printed copies in three qualities` : 'Printed copies in three qualities';
  words.append(heading,
    Object.assign(document.createElement('p'), { className: 'book-line', textContent: about.line }),
    Object.assign(document.createElement('p'), { className: 'book-edition', textContent: featured ? shelf.label : edition }));
  const ways = Object.assign(document.createElement('p'), { className: 'book-ways' });
  const tag = Object.assign(document.createElement('span'), { className: `book-kind kind-${way.kind}`, textContent: KINDS[way.kind] });
  const read = Object.assign(document.createElement('a'), { className: 'book-read', href: way.href, textContent: way.label });
  read.setAttribute('aria-describedby', `${featured ? 'free' : 'note'}-${b.key}`);
  if (way.kind === 'code') ways.append(read); else ways.append(tag, read);
  if (detail.read && way.href !== detail.read) ways.append(' ', Object.assign(document.createElement('a'), { href: detail.read, textContent: 'Read inside the game' }));
  words.append(ways, Object.assign(document.createElement('p'), { className: 'book-note', id: `${featured ? 'free' : 'note'}-${b.key}`, textContent: way.note }));
  li.append(coverOf(b.key, name, shelf.cover), words);
  return li;
}

// First, what anyone can read right now; then every title, shelf by shelf.
for (const b of BOOKS.filter(b => wayOf(b.key).kind === 'free')) $('free-list').append(entry(b, true));
for (const [key, shelf] of Object.entries(SHELVES)) {
  const titles = BOOKS.filter(b => DETAILS[b.key].shelf === key);
  if (!titles.length) continue;
  const item = Object.assign(document.createElement('li'), { className: 'shelf-group' });
  const list = Object.assign(document.createElement('ul'), { className: 'book-shelf-list' });
  for (const b of titles) list.append(entry(b, false));
  const heading = Object.assign(document.createElement('h3'), { className: 'book-shelf', id: `shelf-${key}`, tabIndex: -1 });
  const mark = Object.assign(document.createElement('span'), { textContent: shelf.mark + ' ' });
  mark.setAttribute('aria-hidden', 'true');
  heading.append(mark, shelf.label);
  item.append(heading, list);
  $('book-list').append(item);
  // A way straight to this shelf, with how many titles stand on it.
  const jump = Object.assign(document.createElement('a'), { href: `#shelf-${key}` });
  jump.append(mark.cloneNode(true), Object.assign(document.createElement('span'), { textContent: shelf.label }), ' ',
    Object.assign(document.createElement('span'), { className: 'shelf-count', textContent: `(${titles.length})` }));
  $('shelf-jumps').append(jump);
}
// The larger layout stays with the reader when opening a title or returning to the game.
const larger = new URLSearchParams(location.search).get('slow') === '1';
if (larger) for (const a of document.links) {
  if (a.hostname === 'gameoflife.digital') a.search = '?slow=1';
  if (a.hostname === 'raven.gameoflife.digital') a.hostname = 'crypto.gameoflife.digital';
}
$('print-title').hidden = false;
for (const l of LEVELS) {
  const li = document.createElement('li');
  li.append(Object.assign(document.createElement('b'), { textContent: l.name }), ` ${l.price}`);
  $('level-list').append(li);
}
$('signed-line').textContent = `Each quality costs ten times the one before. There are also ${SIGNED.size} signed books, numbered and signed by the maker, at ${SIGNED.price} each.`;
