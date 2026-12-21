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
export const DETAILS = { gaia: { shelf: 'muses' }, 'gaia-2': { shelf: 'muses' }, maya: { shelf: 'muses' }, 'maya-2': { shelf: 'muses' }, tayo: { shelf: 'muses' }, 'pip-christmas': { shelf: 'children', pages: 19 }, 'draw-pip': { shelf: 'children', pages: 15 }, little: { shelf: 'project', read: 'https://gameoflife.digital/#manual' }, dao: { shelf: 'project' }, 'pip-omega': { shelf: 'p', pages: 31 }, 'book-of-books': { shelf: 'p', pages: 15 }, 'last-sentence': { shelf: 'p', pages: 19 }, 'thank-you': { shelf: 'p', pages: 13 }, 'recipe-for-peace': { shelf: 'p', pages: 17 }, 'pip-little': { shelf: 'children', pages: 65 } };

// What a reader sees: a plain title and one line that says what each book is. BOOKS keeps the game's own
// titles (the numbered ones are also the download names), so the plainer names live only here.
/** @type {Record<string, { name?: string, line: string, cover?: string }>} */
const ABOUT = {
  gaia: { line: 'The first of Gaia’s two books, a long read for grown-ups.' },
  'gaia-2': { line: 'Gaia goes on where her first book stopped.' },
  maya: { name: 'Maya · Book III: Crypto and Covenant', line: 'Maya’s third book: crypto, and the promises people keep to each other. 259 pages.' },
  'maya-2': { name: 'Maya · TPoL Technical Companion', line: 'The technical companion to Maya’s Book III, for readers who want every detail. 252 pages.' },
  tayo: { name: 'Tayo · Book III Handbook', line: 'Tayo’s handbook to Book III, to keep next to it while reading. 259 pages.' },
  'pip-christmas': { line: 'A picture book that shows children an AI is nothing to be afraid of.' },
  'draw-pip': { line: 'A drawing book: children draw their very own Pip, one page at a time.' },
  little: { line: 'The game’s own manual: how to play, and the idea behind it, in seventeen short pages.' },
  dao: { line: 'How the Game of Life DAO works. A free download for everyone, with no account or wallet.', cover: 'dao-cover.jpg' },
  'pip-omega': { line: 'From project P, the shelf where Pip began: Pip’s journey all the way to Omega.' },
  'book-of-books': { line: 'Kniha kníh means “the book of books”: a short book from project P.' },
  'last-sentence': { line: 'A short book from project P, written onwards from its last sentence.' },
  'thank-you': { line: 'One thank-you, said in many of the world’s languages.' },
  'recipe-for-peace': { line: 'A short book from project P with a recipe for peace.' },
  'pip-little': { line: 'Pip’s story for children, read aloud with a grown-up. 65 pages.' },
};

for (const b of BOOKS) {
  const detail = DETAILS[b.key], shelf = SHELVES[detail.shelf];
  const li = document.createElement('li');
  li.className = 'book-entry';
  const about = ABOUT[b.key], name = about.name || b.title;
  const cover = Object.assign(document.createElement('span'), { className: 'book-cover', textContent: about.cover ? '' : shelf.mark });
  cover.setAttribute('aria-hidden', 'true');
  cover.style.setProperty('--cover', shelf.cover);
  if (about.cover) cover.append(Object.assign(document.createElement('img'), { src: about.cover, alt: '', width: 64, height: 64, loading: 'lazy' }));
  const words = document.createElement('div');
  const title = Object.assign(document.createElement('a'), { href: `https://gameoflife.digital/books.html#${b.key}`, textContent: name });
  title.dataset.tip = `Open ${name} in the books’ home`;
  const heading = document.createElement('h3');
  heading.append(title);
  const edition = detail.pages ? `PDF, ${detail.pages} pages · printed copies in three qualities` : 'Printed copies in three qualities';
  words.append(heading,
    Object.assign(document.createElement('p'), { className: 'book-line', textContent: about.line }),
    Object.assign(document.createElement('p'), { className: 'book-shelf', textContent: shelf.label }),
    Object.assign(document.createElement('p'), { className: 'book-edition', textContent: edition }));
  const ways = Object.assign(document.createElement('p'), { className: 'book-ways' });
  ways.append(Object.assign(document.createElement('a'), { className: 'book-read', href: `https://gameoflife.digital/books.html#${b.key}`, textContent: 'Read or download' }));
  if (detail.read) ways.append(' · ', Object.assign(document.createElement('a'), { href: detail.read, textContent: 'Read inside the game' }));
  words.append(ways);
  li.append(cover, words);
  $('book-list').append(li);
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
