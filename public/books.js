// The books' home on gameoflife.digital: one card per book in the catalogue (BOOKS in config.js), each with its own
// address (books.html#gaia), and the print qualities with the prices they set. Reading a book needs no wallet.
// Every book is also an NFT (server/book-nfts.js): only for a grown-up with the book's access code and MetaMask, one per wallet,
// as an original or as a branch of another NFT. An NFT's QR code opens this page at #nft=<token>, which shows its record.
import { adultVisit } from './gate.js';
import { setupViews } from './views.js';
import { BOOKS } from './config.js';
import { PRINT_LEVELS, SIGNED_EDITION, priceText } from './tags.js';
import { mountHelp } from './pip-help.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
/** @param {string} tag @param {Record<string, string>} [attrs] @param {(Node | string)[]} [children] */
const el = (tag, attrs = {}, children = []) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...children); return n; };

const SHELVES = /** @type {const} */ ([['muses', 'The muses’ books'], ['children', 'Children’s books, read by a grown-up'], ['project', 'The books of the Game of Life'], ['p', 'Project P: where it all began']]);
for (const [shelf, name] of SHELVES) {
  $('book-list').append(el('h2', { class: 'shelf' }, [name]));
  for (const b of BOOKS.filter((x) => x.shelf === shelf)) {
    if (b.key === 'dao') { $('book-list').append(daoCard()); continue; }
    $('book-list').append(el('section', { class: 'card book', id: b.key }, [
      el('h2', {}, [b.title]),
      b.read ? el('p', { class: 'actions' }, [el('a', { class: 'btn primary', href: b.read }, ['Read it'])])
        : el('p', { class: 'soft' }, ['The book itself comes here soon: to read online, and to print.']),
      el('p', { class: 'actions' }, [el('a', { class: 'btn', href: `codes.html` }, ['Make a code for a printed copy']), el('a', { class: 'btn', href: `#nft-get`, 'data-book': b.key }, ['Request an NFT'])]),
    ]));
  }
}

// ---------- the DAO book: a quick download for everyone ----------
/** @typedef {{ edition: string, date: string, file: string, sha256: string, pages: number, changes?: string, nfts?: number }} Edition */
/** @param {string} method @param {string} path @param {unknown} [body] @returns {Promise<Record<string, unknown>>} */
async function call(method, path, body) {
  const r = await fetch(`/api${path}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  const data = /** @type {Record<string, unknown>} */ (text ? JSON.parse(text) : {});
  if (!r.ok) throw new Error(String(data.error || `The server answered ${r.status}.`));
  return data;
}
function daoCard() {
  const note = el('p', { class: 'soft', role: 'status' }), editions = el('ul', { class: 'editions' }), download = el('p', { class: 'actions' });
  /** @param {string} text @param {boolean} [bad] */
  const say = (text, bad = false) => { note.textContent = text; note.classList.toggle('bad', bad); };
  // The editions come from the same list the game reads; the PDF works without any wallet.
  fetch('dao/editions.json').then((r) => r.json()).then((/** @type {{ latest: string, editions: Edition[] }} */ list) => {
    const now = list.editions.find((e) => e.edition === list.latest) || list.editions[0];
    download.replaceChildren(el('a', { class: 'btn primary', href: `dao/${now.file}`, download: `the-dao-book-${now.edition}.pdf` }, [`Download the PDF (${now.pages} pages)`]),
      el('a', { class: 'btn', href: `dao/${now.file}`, target: '_blank', rel: 'noopener' }, ['Read it here']));
    editions.replaceChildren(...list.editions.map((e) => el('li', {}, [el('a', { href: `dao/${e.file}`, download: `the-dao-book-${e.edition}.pdf` }, [`Edition ${e.edition}`]), ` · ${e.date} · ${e.pages} pages`, ...(e.changes ? [el('br'), el('small', { class: 'soft' }, [e.changes])] : [])])));
  }).catch(() => say('The editions could not be loaded. Try again later.', true));
  return el('section', { class: 'card book', id: 'dao' }, [
    el('h2', {}, ['The book of the Game of Life DAO']),
    el('p', { class: 'soft' }, ['The Charter, the dukát and the chain in one book. Free for everyone, without an account. Once every seat of the Senate is filled, the Assembly votes on each new edition.']),
    download, el('details', {}, [el('summary', {}, ['Every edition']), editions]),
    note, el('p', { class: 'actions' }, [el('a', { class: 'btn', href: '#nft-get', 'data-book': 'dao' }, ['Request an NFT'])]),
  ]);
}

// ---------- the book NFTs: a pass code, MetaMask, one per wallet ----------
/** @typedef {{ token: string, book: string, title: string, edition: string, parent: string | null, generation: number, branches: number, descendants: number, weight: number, status: string, page: string, image: string, original: string, chain: { contract: string | null, tx: string | null } }} NftRecord */
/** What an NFT's record says, as a card. @param {NftRecord} r */
function nftFacts(r) {
  const row = (/** @type {string} */ k, /** @type {string} */ v) => [el('dt', {}, [k]), el('dd', {}, [v])];
  return el('div', {}, [
    el('img', { class: 'codes-qr', src: r.image, alt: `The bookplate of this NFT, with its QR code`, width: '300', height: '300' }),
    el('dl', { class: 'codes-facts' }, [
      ...row('Book', r.title), ...row('Edition', r.edition), ...row('NFT', r.token),
      ...row('Line', r.generation === 0 ? 'An original' : `A branch, generation ${r.generation}, of ${r.original.slice(0, 8)}…`),
      ...row('Branches', `${r.branches} direct, ${r.descendants} in all`), ...row('Lineage weight', String(r.weight)),
      ...row('On the chain', r.status === 'minted' ? `Minted${r.chain.tx ? `: ${r.chain.tx}` : ''}` : 'Waiting for minting'),
    ]),
  ]);
}
/** @param {AbortSignal} signal */
function nftCard(signal) {
  const note = el('p', { class: 'soft', role: 'status' });
  /** @param {string} text @param {boolean} [bad] */
  const say = (text, bad = false) => { note.textContent = text; note.classList.toggle('bad', bad); };
  const result = el('div');
  const choose = /** @type {HTMLSelectElement} */ (el('select', { id: 'nft-book' }, BOOKS.map((b) => el('option', { value: b.key }, [b.title]))));
  const pass = /** @type {HTMLInputElement} */ (el('input', { id: 'nft-pass', autocomplete: 'off', spellcheck: 'false', maxlength: '40' }));
  const parent = /** @type {HTMLInputElement} */ (el('input', { id: 'nft-parent', autocomplete: 'off', spellcheck: 'false', placeholder: 'Parent NFT ID', maxlength: '32', pattern: '[0-9a-fA-F]{32}' }));
  const go = el('button', { class: 'btn primary', type: 'button', 'aria-describedby': 'nft-privacy' }, ['Sign NFT request']);
  go.addEventListener('click', async () => {
    if (signal.aborted) return;
    if (!pass.value.trim()) return say('Type the access code you were given.', true);
    const eth = /** @type {{ request: (a: { method: string, params?: unknown[] }) => Promise<unknown> } | undefined} */ (/** @type {Record<string, unknown>} */ (/** @type {unknown} */ (window)).ethereum);
    if (!eth) return say('Connect MetaMask first: it was not found in this browser.', true);
    try {
      say('MetaMask is asking which account to use…');
      const [address] = /** @type {string[]} */ (await eth.request({ method: 'eth_requestAccounts' }));
      if (signal.aborted) return;
      const ask = { pass: pass.value, adult: true };
      const c = await call('POST', '/books/challenge', { ...ask, address, book: choose.value, parent: parent.value.trim() || undefined });
      if (signal.aborted) return;
      say('Check the book and wallet in MetaMask. Sign only if you agree to a public mint.');
      const hex = '0x' + [...new TextEncoder().encode(String(c.message))].map((b) => b.toString(16).padStart(2, '0')).join('');
      const signature = /** @type {string} */ (await eth.request({ method: 'personal_sign', params: [hex, address] }));
      if (signal.aborted) return;
      const out = await call('POST', '/books/generate', { ...ask, nonce: c.nonce, signature });
      const r = /** @type {NftRecord} */ (out.nft);
      say(out.already ? 'This wallet already has a book record. No access code was used.' : 'Request saved. The QR code opens your public record. Minting is a separate step.');
      result.replaceChildren(nftFacts(r), el('p', { class: 'actions' }, [el('a', { class: 'btn', href: `#nft=${r.token}` }, ['Its page']), el('a', { class: 'btn', href: r.image, download: `book-nft-${r.token}.svg` }, ['Save the bookplate'])]));
    } catch (error) { say(error instanceof Error ? error.message : 'That did not work. Try again.', true); }
  });
  const label = (/** @type {string} */ id, /** @type {string} */ text) => el('label', { for: id }, [text]);
  return el('div', {}, [
    el('p', { class: 'soft' }, ['You need MetaMask and an access code from R.P.T.P. A code for a specific book overrides your selection. Check the title in MetaMask before signing. Each wallet can request one book NFT, either an original or a branch of another NFT. Signing costs nothing and moves no funds. We never ask for your keys or seed words.']),
    label('nft-book', 'Which book'), choose,
    label('nft-pass', 'Book access code'), pass,
    label('nft-parent', 'Branch from an NFT (optional)'), parent,
    el('p', { id: 'nft-privacy' }, [
      'Connecting shares your address with this site. We keep it with signed requests. We remove waiting requests after 365 days unless another NFT branches from them. We keep minted records indefinitely. ',
      el('strong', {}, ['Minting permanently publishes your full MetaMask address and book choice. ']),
      'Claiming links your Cosmos address.',
    ]),
    el('p', { class: 'actions' }, [go]), note, result,
    el('p', { class: 'soft small' }, ['Your crypto wallet, your funds, your fun.']),
  ]);
}
/** The page an NFT's QR code opens: books.html#nft=<token>. @param {string} token */
async function showNft(token) {
  const box = el('section', { class: 'card book', id: 'nft-record' }, [el('h2', {}, ['A book NFT'])]);
  $('book-list').prepend(box);
  try {
    const r = /** @type {NftRecord} */ (/** @type {unknown} */ (await call('GET', `/books/nft/${token}`)));
    box.append(nftFacts(r), el('p', {}, ['After minting, anyone can use this token to find the wallet address in the public transaction.']));
    box.append(el('p', { class: 'actions' }, [el('a', { class: 'btn', href: `#branch=${r.token}` }, ['Branch from this NFT'])]));
  } catch (error) { box.append(el('p', { class: 'soft bad' }, [error instanceof Error ? error.message : 'This NFT could not be found.'])); }
  box.scrollIntoView();
}
// ---------- reading a book with its access code ----------
// The code opens its own book: the server hands the PDF over from a private folder and keeps nothing about the reader.
function readCard() {
  const note = el('p', { id: 'read-status', class: 'soft', role: 'status' });
  /** @param {string} text @param {boolean} [bad] */
  const say = (text, bad = false) => { note.textContent = text; note.classList.toggle('bad', bad); };
  const code = /** @type {HTMLInputElement} */ (el('input', { id: 'read-pass', 'aria-describedby': 'read-status', autocomplete: 'off', spellcheck: 'false', maxlength: '40' }));
  const pick = /** @type {HTMLSelectElement} */ (el('select', { id: 'read-book' }, [el('option', { value: '' }, ['Use my code']), ...BOOKS.map((b) => el('option', { value: b.key }, [b.title]))]));
  const go = el('button', { class: 'btn primary', type: 'submit' }, ['Open the book']);
  // A real form supports Enter. The inputs have no names and never go into a URL.
  const form = el('form', { class: 'card book codes-form', id: 'read', tabindex: '-1', 'aria-labelledby': 'read-title', autocomplete: 'off' }, [
    el('h2', { id: 'read-title' }, ['Open a PDF']),
    el('p', { class: 'soft' }, ['Pick a title only if your code opens several books.']),
    el('label', { for: 'read-pass' }, ['Access code']), code,
    el('label', { for: 'read-book' }, ['Book (optional)']), pick,
    el('p', { class: 'actions' }, [go]), note,
    el('a', { class: 'codes-home', href: '#book-list' }, ['Back to the books']),
  ]);
  let pending = /** @type {AbortController | null} */ (null);
  const clear = () => { code.value = ''; pick.value = ''; };
  /** @param {AbortController | null} request */
  function busy(request) {
    pending = request;
    code.readOnly = !!request;
    pick.disabled = !!request;
    if (request) go.setAttribute('aria-disabled', 'true');
    else go.removeAttribute('aria-disabled');
  }
  window.addEventListener('pagehide', () => {
    pending?.abort();
    busy(null);
    clear();
    say('');
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (pending) return;
    if (!code.value.trim()) {
      code.focus();
      return say('Type the access code you were given.', true);
    }
    const request = new AbortController();
    busy(request);
    say('Opening…');
    try {
      const r = await fetch('/api/books/read', { signal: request.signal, method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pass: code.value, book: pick.value || undefined }) });
      if (!r.ok) { const data = /** @type {{ error?: string }} */ (await r.json().catch(() => ({}))); throw new Error(data.error || `The server answered ${r.status}.`); }
      const key = (/filename="([a-z0-9-]+)\.pdf"/.exec(r.headers.get('content-disposition') || '') || [])[1] || 'book';
      const pdf = await r.blob();
      if (request.signal.aborted) return;
      const url = URL.createObjectURL(pdf);
      const a = el('a', { href: url, download: `${key}.pdf` });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      clear();
      say(`${decodeURIComponent(r.headers.get('x-book-title') || 'The book')} is downloading. Enjoy reading.`);
    } catch (error) {
      if (!request.signal.aborted) say(error instanceof Error ? error.message : 'That did not work. Try again.', true);
    } finally {
      if (pending === request) busy(null);
    }
  });
  return form;
}
$('book-list').append(readCard());
$('read-action').hidden = false;
// Keep one stable target for book links and QR branches, including before the wallet form exists.
const confirmAge = el('button', { type: 'button', class: 'btn', id: 'nft-adult' }, ['I am 18 or older']);
const prompt = el('div', {}, [
  el('p', { class: 'soft' }, ['You can read and download books without a wallet. Only adults can open the NFT form.']),
  confirmAge,
]);
const walletBox = el('div', {}, [prompt]);
const walletSection = el('section', { class: 'card book codes-form', id: 'nft-get' }, [
  el('h2', {}, ['Your book as an NFT']), walletBox,
]);
$('book-list').append(walletSection);
let selectedBook = '';
const branchToken = () => /^#branch=([0-9a-fA-F]{32})$/.exec(location.hash)?.[1].toLowerCase();
adultVisit(confirmAge, (signal) => {
  walletBox.replaceChildren(nftCard(signal));
  const pick = /** @type {HTMLSelectElement} */ ($('nft-book'));
  if (selectedBook) pick.value = selectedBook;
  /** @type {HTMLInputElement} */ ($('nft-parent')).value = branchToken() || '';
  pick.focus();
}, () => { walletBox.replaceChildren(prompt); selectedBook = ''; });
document.addEventListener('click', (event) => {
  const a = /** @type {HTMLElement | null} */ (event.target instanceof Element ? event.target.closest('[data-book]') : null);
  if (!a?.dataset.book) return;
  selectedBook = a.dataset.book;
  const pick = /** @type {HTMLSelectElement | null} */ (document.getElementById('nft-book'));
  if (pick) pick.value = selectedBook;
});
for (const l of PRINT_LEVELS) $('level-list').append(el('li', {}, [el('b', {}, [l.name]), ` ${priceText(l)}`]));
$('signed-line').textContent = `Each quality costs ten times the one before. There are also ${SIGNED_EDITION.size} signed copies, numbered and signed by the maker, at ${priceText(SIGNED_EDITION)} each.`;
// Opened at a book's address: bring that book into view.
function destination() {
  const at = location.hash.slice(1);
  const nft = /^nft=([0-9a-fA-F]{32})$/.exec(at), branch = branchToken();
  if (nft) { document.getElementById('nft-record')?.remove(); showNft(nft[1].toLowerCase()); }
  else if (branch) {
    const parent = /** @type {HTMLInputElement | null} */ (document.getElementById('nft-parent'));
    if (parent) parent.value = branch;
    walletSection.scrollIntoView();
  } else if (at === 'nft-get' || at === 'read' || BOOKS.some((b) => b.key === at)) document.getElementById(at)?.scrollIntoView();
}
destination();
window.addEventListener('hashchange', destination);
// Pip, nearly on Earth, asks for help here too: the adults' list, with the game on this very site.
setupViews();
mountHelp({ audience: 'adults', links: { life: document.documentElement.classList.contains('slow') ? './?slow=1' : './' } });
