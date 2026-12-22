// Only the adult shop serves this page and its catalogue.

// The same catalogue and prices as the game (BOOKS in public/config.js, PRINT_LEVELS and SIGNED_EDITION in
// public/tags.js). This page cannot reach those files on its own site, so they are repeated here; a test keeps
// both the same.
export const BOOKS = [{ key: 'gaia', title: 'Gaia’s book' }, { key: 'gaia-2', title: 'Gaia’s second book' }, { key: 'maya', title: '1. Maya - Book III - Crypto and Covenant' }, { key: 'maya-2', title: '2. Maya - TPoL Technical Companion' }, { key: 'tayo', title: '3. Tayo - Book III Handbook' }, { key: 'pip-christmas', title: 'Pip and the Not-So-Scary AI' }, { key: 'draw-pip', title: 'Pip is coming: draw your own Pip' }, { key: 'little', title: 'PIP the Bot LLM: the little book' }, { key: 'dao', title: 'The book of the Game of Life DAO' }, { key: 'pip-omega', title: 'Pip Ω Omega' }, { key: 'book-of-books', title: 'Kniha kníh: the book of books' }, { key: 'last-sentence', title: 'From the last sentence' }, { key: 'thank-you', title: 'Thank you, in every language' }, { key: 'recipe-for-peace', title: 'A recipe for peace' }, { key: 'pip-little', title: 'The Little Book of Pip' }];
export const LEVELS = [{ name: 'Bronze', price: '0.50 EUR' }, { name: 'Silver', price: '5 EUR' }, { name: 'Gold', price: '50 EUR' }];
export const SIGNED = { size: 99, price: '5,000,000 USD' };

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));

// Each title as a cover on its shelf. The chosen one opens beside the shelves with its editions and how to read it.
// Pages come from the game's catalogue (BOOKS in public/config.js); a test keeps the two the same.
/** @type {Record<string, { label: string, tone: string, jacket: [string, string, string] }>} the shelves, in the order they stand */
const SHELVES = {
  children: { label: 'For children, read with a grown-up', tone: 'mint', jacket: ['#17786A', '#0F4C63', '#A3F2DD'] },
  project: { label: 'About the game and its DAO', tone: 'gold', jacket: ['#9A5A1C', '#6B2F4D', '#FFDD90'] },
  p: { label: 'Pip’s own shelf', tone: 'coral', jacket: ['#A83E62', '#54206A', '#FFC4D2'] },
  muses: { label: 'The muses’ shelf · long reads for grown-ups', tone: 'violet', jacket: ['#5A49B8', '#2A2470', '#C3B1FF'] },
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

/** @param {string} tag @param {Record<string, string>} [attrs] @param {(Node | string)[]} [kids] */
const el = (tag, attrs = {}, kids = []) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...kids); return n; };
const MARKS = { go: 'M4 12h16m-7-7 7 7-7 7', prev: 'M20 12H4m7-7-7 7 7 7', shut: 'M6 6l12 12M18 6 6 18' };
/** @param {keyof typeof MARKS} name */
const mark = (name) => {
  const box = document.createElement('span');
  box.innerHTML = `<svg class="rv-i${name === 'shut' ? '' : ' rv-turn'}" viewBox="0 0 24 24" aria-hidden="true"><path d="${MARKS[name]}"/></svg>`;
  return /** @type {Node} */ (box.firstChild);
};

/** Living cells grown from a title's key, the same every time, mirrored like a snowflake. @param {string} key */
function pattern(key) {
  let h = 2166136261;
  for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const next = () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };
  let cells = '';
  for (let y = 0; y < 7; y++) for (let x = 0; x < 4; x++) {
    if (next() >= 0.52) continue;
    const shade = (0.55 + next() * 0.45).toFixed(2);
    for (const at of new Set([x, 6 - x])) cells += `<rect x="${at * 10}" y="${y * 10}" width="8.6" height="8.6" rx="2.2" opacity="${shade}"/>`;
  }
  return `<svg viewBox="0 0 69 69" aria-hidden="true">${cells}</svg>`;
}

/** @typedef {{ key: string, title: string }} Book */
/** @param {Book} b */
const nameOf = (b) => ABOUT[b.key].name || b.title;
/** A cover for every title: the book's own first page where the repository has it (the Little Book of Pip in the shared
 * book-covers.webp, the DAO book's cover), otherwise the title over a pattern of living cells in the shelf's colours.
 * @param {Book} b */
function jacketOf(b) {
  const jacket = el('span', { class: 'jacket', 'aria-hidden': 'true' });
  const [from, to, cells] = SHELVES[DETAILS[b.key].shelf].jacket;
  jacket.style.cssText = `--jacket-from:${from};--jacket-to:${to};--jacket-cells:${cells};--jacket-ink:#FFF;--jacket-real:#1D3B78`;
  if (b.key === 'pip-little' || b.key === 'dao') {
    jacket.classList.add('is-real');
    jacket.append(b.key === 'dao' ? el('img', { src: 'dao-cover.jpg', alt: '', width: '240', height: '240' }) : el('span', { class: 'cover cover-EN' }));
  } else {
    jacket.append(el('strong', {}, [nameOf(b)]));
    jacket.insertAdjacentHTML('beforeend', pattern(b.key));
  }
  return jacket;
}
/** @param {string} key */
const tagOf = (key) => { const { kind } = wayOf(key); return el('span', { class: `way-tag kind-${kind}` }, [el('span', {}, [KINDS[kind]])]); };

// The larger layout stays with the reader when opening a title or returning to the game.
const larger = new URLSearchParams(location.search).get('slow') === '1';
/** @param {Iterable<HTMLAnchorElement | HTMLAreaElement>} links */
const keepLarger = (links) => {
  if (larger) for (const a of links) {
    if (a.hostname === 'gameoflife.digital') a.search = '?slow=1';
    if (a.hostname === 'raven.gameoflife.digital') a.hostname = 'crypto.gameoflife.digital';
  }
};

// The shelves: a cover, its title and how to read it. On each shelf the free titles come first.
const card = $('open-book');
/** @type {Map<string, HTMLButtonElement>} */
const covers = new Map();
const EASE = ['free', 'inside', 'code'];
for (const [key, shelf] of Object.entries(SHELVES)) {
  const titles = BOOKS.filter((b) => DETAILS[b.key].shelf === key)
    .sort((a, b) => EASE.indexOf(wayOf(a.key).kind) - EASE.indexOf(wayOf(b.key).kind));
  if (!titles.length) continue;
  const list = el('ul');
  for (const b of titles) {
    const button = /** @type {HTMLButtonElement} */ (el('button', { type: 'button', 'aria-pressed': 'false', 'aria-controls': 'open-book' },
      [jacketOf(b), el('span', { class: 'book-name' }, [nameOf(b)]), tagOf(b.key)]));
    button.addEventListener('click', () => { choose(b); if (narrow.matches) openSheet(); });
    covers.set(b.key, button);
    list.append(el('li', { class: 'shelf-book', 'data-way': wayOf(b.key).kind }, [button]));
  }
  const group = el('section', { class: 'library-shelf', 'aria-labelledby': `shelf-${key}` }, [el('h2', { id: `shelf-${key}` }, [shelf.label]), list]);
  group.style.setProperty('--tone', `var(--rv-${shelf.tone})`);
  $('book-list').append(group);
}
const inOrder = [...covers.keys()].map((key) => /** @type {Book} */ (BOOKS.find((b) => b.key === key)));
let shown = inOrder;
let chosen = /** @type {Book} */ (BOOKS.find((b) => b.key === 'pip-little'));

/** Show one title in the card beside the shelves. @param {Book} b */
function choose(b) {
  chosen = b;
  for (const [key, button] of covers) button.setAttribute('aria-pressed', String(key === b.key));
  const detail = DETAILS[b.key], way = wayOf(b.key);
  const cover = /** @type {HTMLButtonElement} */ (covers.get(b.key));
  /** The shelf's own cover and name, already in the page's language. @param {string} part */
  const copy = (part) => /** @type {HTMLElement} */ (cover.querySelector(part)).cloneNode(true);
  const title = el('h2', { id: 'open-title', class: 'book-name', tabindex: '-1' }, [...copy('.book-name').childNodes]);
  const read = /** @type {HTMLAnchorElement} */ (el('a', { class: 'go-on', href: way.href, 'aria-describedby': 'open-note' }, [el('span', {}, [way.label]), mark('go')]));
  const steps = el('div', { class: 'book-steps' });
  for (const step of [-1, 1]) {
    const words = el('span', {}, [step < 0 ? 'Back' : 'Next']);
    const button = el('button', { type: 'button' }, step < 0 ? [mark('prev'), words] : [words, mark('go')]);
    button.addEventListener('click', () => {
      choose(shown[(shown.indexOf(chosen) + step + shown.length) % shown.length]);
      // Keep the keyboard on the same step, so a reader can go on through the shelf.
      /** @type {HTMLElement} */ (card.querySelectorAll('.book-steps button')[step < 0 ? 0 : 1]).focus();
    });
    steps.append(button);
  }
  // Each title also has its own page in the book collection.
  const own = /** @type {HTMLAnchorElement} */ (el('a', { class: 'own-page', href: `https://gameoflife.digital/books.html#${b.key}` }, ['The book collection']));
  const shut = el('button', { type: 'button', class: 'book-shut', 'aria-label': 'Close' }, [mark('shut')]);
  shut.addEventListener('click', () => sheet.close());
  card.replaceChildren(
    el('div', { class: 'open-book-top' }, [copy('.jacket'), el('div', { role: 'status' }, [tagOf(b.key), title])]),
    el('p', {}, [ABOUT[b.key].line]),
    el('p', { class: 'book-facts' }, [detail.pages ? `PDF, ${detail.pages} pages · printed copies in three qualities` : 'Printed copies in three qualities']),
    read, el('p', { class: 'book-note', id: 'open-note' }, [way.note]), own, steps, shut);
  keepLarger([read, own]);
}

// On a phone the same card is the next screen, over the shelves; closing it goes back to the cover.
const narrow = matchMedia('(max-width: 860px)');
const sheet = /** @type {HTMLDialogElement} */ (el('dialog', { class: 'book-sheet', 'aria-labelledby': 'open-title' }));
document.body.append(sheet);
const shelfSide = /** @type {HTMLElement} */ (card.parentElement);
function openSheet() {
  sheet.append(card);
  sheet.showModal();
  card.querySelector('h2')?.focus();
}
sheet.addEventListener('close', () => { shelfSide.append(card); covers.get(chosen.key)?.focus(); });
sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });
narrow.addEventListener('change', () => { if (sheet.open) sheet.close(); });

// Four ways to look along the shelves: everything, or only the titles read in one way.
for (const kind of ['', ...EASE]) {
  const these = inOrder.filter((b) => !kind || wayOf(b.key).kind === kind);
  const input = /** @type {HTMLInputElement} */ (el('input', { type: 'radio', name: 'way', value: kind }));
  input.checked = !kind;
  input.addEventListener('change', () => {
    shown = these;
    for (const b of BOOKS) /** @type {HTMLElement} */ (covers.get(b.key)?.parentElement).hidden = !these.includes(b);
    for (const group of document.querySelectorAll('.library-shelf')) /** @type {HTMLElement} */ (group).hidden = !group.querySelector('.shelf-book:not([hidden])');
    if (!these.includes(chosen)) choose(these[0]);
  });
  const label = kind ? KINDS[/** @type {keyof typeof KINDS} */ (kind)] : 'All the books';
  $('way-filter').append(el('label', {}, [input, label, ' ', el('span', {}, [String(these.length)])]));
}

choose(chosen);
// The covers are dealt onto the shelves once, when the page opens; a filter only shows and hides them.
shelfSide.classList.add('is-opening');
setTimeout(() => shelfSide.classList.remove('is-opening'), 2000);
for (const l of LEVELS) $('level-list').append(el('li', {}, [el('b', {}, [l.name]), ' ', el('span', {}, [l.price])]));
$('signed-line').textContent = `Each quality costs ten times the one before. There are also ${SIGNED.size} signed books, numbered and signed by the maker, at ${SIGNED.price} each.`;
keepLarger(document.links);
