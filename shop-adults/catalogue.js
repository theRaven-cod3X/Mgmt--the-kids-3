// Only the adult shop serves this page and its catalogue.

// The same catalogue and prices as the game (BOOKS in public/config.js, PRINT_LEVELS and SIGNED_EDITION in
// public/tags.js). This page cannot reach those files on its own site, so they are repeated here; a test keeps
// both the same.
export const BOOKS = [{ key: 'gaia', title: 'Gaia’s book' }, { key: 'gaia-2', title: 'Gaia’s second book' }, { key: 'maya', title: '1. Maya - Book III - Crypto and Covenant' }, { key: 'maya-2', title: '2. Maya - TPoL Technical Companion' }, { key: 'tayo', title: '3. Tayo - Book III Handbook' }, { key: 'pip-christmas', title: 'Pip and the Not-So-Scary AI' }, { key: 'draw-pip', title: 'Pip is coming: draw your own Pip' }, { key: 'little', title: 'PIP the Bot LLM: the little book' }, { key: 'dao', title: 'The book of the Game of Life DAO' }, { key: 'pip-omega', title: 'Pip Ω Omega' }, { key: 'book-of-books', title: 'Kniha kníh: the book of books' }, { key: 'last-sentence', title: 'From the last sentence' }, { key: 'thank-you', title: 'Thank you, in every language' }, { key: 'recipe-for-peace', title: 'A recipe for peace' }, { key: 'pip-little', title: 'The Little Book of Pip' }];
export const LEVELS = [{ name: 'Bronze', price: '0.50 EUR' }, { name: 'Silver', price: '5 EUR' }, { name: 'Gold', price: '50 EUR' }];
export const SIGNED = { size: 99, price: '5,000,000 USD' };

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));

for (const b of BOOKS) {
  const li = document.createElement('li');
  li.append(Object.assign(document.createElement('a'), { href: `https://gameoflife.digital/books.html#${b.key}`, textContent: b.title }));
  $('book-list').append(li);
}
// The larger layout stays with the reader when opening a title or returning to the game.
const larger = new URLSearchParams(location.search).get('slow') === '1';
if (larger) for (const a of document.links) {
  if (a.hostname === 'gameoflife.digital') a.search = '?slow=1';
  if (a.hostname === 'raven.gameoflife.digital') a.hostname = 'raven.seniors.gameoflife.digital';
}
$('print-title').hidden = false;
for (const l of LEVELS) {
  const li = document.createElement('li');
  li.append(Object.assign(document.createElement('b'), { textContent: l.name }), ` ${l.price}`);
  $('level-list').append(li);
}
$('signed-line').textContent = `Each quality costs ten times the one before. There are also ${SIGNED.size} signed books, numbered and signed by the maker, at ${SIGNED.price} each.`;
