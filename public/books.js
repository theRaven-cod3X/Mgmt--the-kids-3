// The books' home on gameoflife.digital: one card per book in the catalogue (CURRENT_BOOKS in config.js), each with its own
// address (books.html#maya), and the print qualities with the prices they set. Reading a book needs no wallet.
// Every book is also an NFT (server/book-nfts.js): only for a grown-up with the book's access code and MetaMask, one per wallet,
// as an original or as a branch of another NFT. An NFT's QR code opens this page at #nft=<token>, which shows its record.
import { showViews } from './page-views.js';
import { bookEditions } from './dao-book.js';
import { handbookText } from './handbook.js';
import { adultVisit } from './gate.js';
import { adultAnswer } from './age-door.js';
import { adultHelpLinks, setupViews } from './views.js';
import { ADULT_BOOKS_PLACE, BOOKS, CURRENT_BOOKS, LANGUAGES, bookFilename } from './config.js';
import { loadLanguage, plain, setLanguage, translateMenus } from './speak.js';
import { languageLabel, matchReaderLocales, numberedQuiz, pipBook, quizzes, readerLanguage, readerLanguageLink, readerLocale,
  readerLocales, readerProblem, typed, word } from './book-quiz.js';
import { mountHelp } from './pip-help.js';
import { reviewForm, reviewsOf } from './book-reviews.js';
import { adultBooks } from './adult-books.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
/** @param {string} tag @param {Record<string, string>} [attrs] @param {(Node | string)[]} [children] */
const el = (tag, attrs = {}, children = []) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...children); return n; };

const language = readerLanguage();
if (await loadLanguage(language.lang).catch(() => false)) {
  setLanguage(language.lang);
  translateMenus('.pip-sites');
  for (const menu of document.querySelectorAll('.pip-sites')) Object.assign(menu, language);
}
for (const id of ['book-counter', 'shelf-heading', 'shelf-free', 'read-action', 'shelf-options', 'shelf-menu-label']) {
  Object.assign($(id), language);
}
$('shelf-heading').textContent = word('heading');
$('shelf-free').textContent = word('free');
$('shelf-menu-label').textContent = plain('Menu');
for (const item of document.querySelectorAll('[data-shelf-copy]')) {
  if (item instanceof HTMLElement) {
    item.textContent = plain(item.textContent || '');
    Object.assign(item, language);
  }
}
$('shelf-pip-languages').textContent = word('pipLanguages');
const pageLanguageControl = languageChooser();
$('shelf-options').prepend(pageLanguageControl.picker);
$('read-action').querySelector('a')?.replaceChildren(word('start'));
$('book-list').setAttribute('aria-label', word('library'));

function languageChooser() {
  const search = /** @type {HTMLInputElement} */ (el('input', { id: 'shelf-language-search', type: 'search',
    autocomplete: 'off', dir: 'auto', maxlength: '80' }));
  const list = el('ul', { class: 'shelf-language-list' });
  const empty = el('p', { class: 'soft', role: 'status' });
  const summary = el('summary', {}, [word('pageLanguage'), ' · ', el('bdi', { lang: language.lang }, [LANGUAGES[language.lang]])]);
  const picker = /** @type {HTMLDetailsElement} */ (el('details', { class: 'shelf-language', id: 'shelf-language' }, [
    summary, el('div', { class: 'shelf-language-panel' }, [
      el('label', { for: search.id }, [word('findLanguage')]), search, empty, list,
    ]),
  ]));
  let chosen = '';
  function showLanguages() {
    const matches = matchReaderLocales(search.value, language.lang);
    const current = new URL(location.href);
    if (chosen && ['', '#read', '#book-counter', ...quizzes.map(([id]) => '#' + id)].includes(current.hash)) current.hash = chosen;
    list.replaceChildren(...matches.map(code => {
      const link = el('a', { href: readerLanguageLink(code, current), lang: code, dir: 'auto' }, [LANGUAGES[code]]);
      if (code === language.lang) link.setAttribute('aria-current', 'page');
      return el('li', {}, [link]);
    }));
    empty.textContent = matches.length ? '' : word('noLanguages');
  }
  picker.addEventListener('keydown', event => {
    if (event.key === 'Escape' && picker.open) { picker.open = false; summary.focus(); }
  });
  search.addEventListener('input', showLanguages);
  window.addEventListener('hashchange', showLanguages);
  showLanguages();
  return {
    picker,
    /** @param {string} key Preserve only a visible puzzle choice. */
    choose(key) {
      chosen = quizzes.some(([id]) => id === key) ? key : '';
      showLanguages();
    },
  };
}

// Keep the catalogue in the HTML. Each of its links has one card, even when
// the older, shorter address goes straight to the matching puzzle.
const directory = /** @type {HTMLElement} */ ($('book-list').querySelector('[data-directory]'));
Object.assign(directory, language);
directory.dataset.directory = word('more');
for (const item of directory.querySelectorAll('h2, a')) {
  item.setAttribute('lang', 'en');
  item.setAttribute('dir', 'ltr');
}
directory.setAttribute('aria-label', word('library'));
const entries = /** @type {HTMLElement} */ ($('book-list').querySelector('[data-entries]'));
/** @type {((address: string) => void)[]} */
const reviewPages = [];
for (const b of CURRENT_BOOKS) {
  const quiz = quizzes.find(([key]) => key === b.key);
  const card = b.key === 'dao' ? daoCard() : el('section', { class: 'card book', id: b.key }, [
    el('h2', {}, [b.title]),
    ...(b.adult ? [
      el('p', { class: 'soft' }, ['For readers aged 18 and over. Sign in to read it.']),
      el('p', { class: 'actions' }, [el('a', { class: 'btn primary', href: ADULT_BOOKS_PLACE.slice(ADULT_BOOKS_PLACE.indexOf('#')) }, ['Pip’s books, 18+'])]),
    ] : [
      b.read ? el('p', { class: 'actions' }, [el('a', { class: 'btn primary', href: b.read }, ['Read it'])])
        : el('p', { class: 'soft', ...language, 'data-edition': b.key },
          [word(pipBook(b.key) ? 'hint' : quiz?.[2] || 'reading')]),
      el('p', { class: 'actions' }, [
        el('a', { class: 'btn', href: '#read', 'data-book': b.key, 'data-tip': word('cluesHelp'), ...language }, [word('start')]),
        el('a', { class: 'codes-home', href: 'codes.html' }, [word('codesHome')]),
      ]),
    ]),
  ]);
  if (quiz) card.id = 'title-' + b.key;
  const reviews = reviewsOf(b.key, card.id);
  reviewPages.push(reviews.show);
  card.append(Object.assign(reviews.box, language));
  entries.append(card);
}
$('book-list').after(adultBooks(language.lang));
const places = [['book-counter', word('puzzle')], ['book-list', word('more')], ['pip-18', 'Pip’s books, 18+'], ['print', 'Print qualities']];
$('book-counter').before(el('nav', { class: 'view-row', 'data-views': '', 'data-reading': '', 'aria-label': word('library'), ...language },
  places.map(([id, name]) => el('a', { href: '#' + id, 'data-tip': name, ...(['print', 'pip-18'].includes(id) ? { lang: 'en', dir: 'ltr' } : {}) }, [name]))));
$('read-action').append(el('a', { class: 'btn', href: '#book-list', 'data-tip': word('library') }, [word('more')]));

// Only check the shelf when the reader asks to browse. Offline visitors can still open the manual.
let checkedCatalogue = false;
async function checkCatalogue() {
  if (checkedCatalogue) return;
  checkedCatalogue = true;
  try {
    const catalogue = await call('GET', '/books');
    if (!Array.isArray(catalogue.books)) throw new Error();
    for (const book of catalogue.books) {
      const line = Array.from(document.querySelectorAll('[data-edition]')).find(p => p.getAttribute('data-edition') === book.key);
      if (line) line.textContent = word(book.readable === true ? 'file' : 'noFile');
    }
  } catch { checkedCatalogue = false; }
}

// ---------- the DAO book: a quick download for everyone ----------
/** @param {string} method @param {string} path @param {unknown} [body] @param {AbortSignal} [signal] @returns {Promise<Record<string, unknown>>} */
async function call(method, path, body, signal) {
  const r = await fetch(`/api${path}`, { method, signal, cache: 'no-store', credentials: 'omit', headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  const data = /** @type {Record<string, unknown>} */ (text ? JSON.parse(text) : {});
  if (!r.ok) throw new Error(String(data.error || `The server answered ${r.status}.`));
  return data;
}
function daoCard() {
  // Put the permanent free links first. A late reply must not replace a focused link.
  const title = el('h2', { id: 'dao-title' }, [plain('The book of the Game of Life DAO')]);
  const format = el('p', { class: 'dao-format', id: 'dao-format' }, [
    el('span', {}, [el('bdi', { dir: 'ltr' }, ['PDF']), ' · ', languageLabel('en', language.lang)]),
  ]);
  const number = new Intl.NumberFormat(language.lang);
  const date = new Intl.DateTimeFormat(language.lang === 'en' ? 'en-GB' : language.lang, { dateStyle: 'medium', calendar: 'gregory', timeZone: 'UTC' });
  /** @param {import('./dao-book.js').Edition} row */
  const issued = row => el('time', { datetime: row.date }, [date.format(new Date(row.date))]);
  /** @param {number} total */
  const pages = total => el('span', {}, [plain('Pages'), ' · ', number.format(total)]);
  const pdf = { href: 'dao/the-dao-book.pdf', 'aria-describedby': format.id, 'data-tip': word('reading') };
  const download = el('a', { ...pdf, class: 'btn primary', download: 'the-dao-book.pdf' }, [word('download')]);
  const read = el('a', { ...pdf, class: 'btn', target: '_blank', rel: 'noopener' }, [word('openPdf')]);
  const note = el('p', { class: 'soft', id: 'dao-book-status', role: 'status' });
  const retry = el('button', { type: 'button', class: 'btn', hidden: '', 'aria-describedby': note.id,
    'data-tip': plain(handbookText('book.editions')) }, [word('reloadEditions')]);
  const editions = el('ol', { class: 'editions' });
  const summary = el('summary', {}, [word('editions')]);
  const archive = el('details', { hidden: '' }, [summary, editions]);
  const card = el('section', { class: 'card book', id: 'dao', 'aria-labelledby': title.id, ...language }, [
    title, el('p', { class: 'soft' }, [word('free')]),
    el('div', { class: 'actions dao-pdf' }, [download, read]), format,
    note, retry, archive,
    el('p', { class: 'soft dao-notice' }, [plain('The Charter, the dukát and the chain in one book. It will change: once every seat of the Senate is filled, one for each field of work and art, the Assembly votes on each new edition, and it is announced here.')]),
    el('div', { class: 'dao-invitation' }, [
      el('a', { class: 'codes-home', href: '#read', 'data-book': 'dao', 'data-tip': word('start') }, [word('useInvitation')]),
      el('p', { class: 'soft' }, [word('adultHint')]),
    ]),
  ]);

  // Some browsers leave most of a tall edition link behind the view switch after Tab.
  card.addEventListener('focusin', ({ target }) => {
    if (!(target instanceof HTMLElement) || !target.matches('a,summary,button')) return;
    requestAnimationFrame(() => {
      if (target !== document.activeElement || !target.matches(':focus-visible')) return;
      const rect = target.getBoundingClientRect();
      const bottom = Math.min(innerHeight, $('books').getBoundingClientRect().bottom);
      if (rect.top < bottom && rect.bottom > 0 && (rect.top < 7 || rect.bottom > bottom - 7)) {
        target.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      }
    });
  });

  async function check() {
    if (retry.getAttribute('aria-disabled') === 'true') return;
    retry.setAttribute('aria-disabled', 'true');
    note.textContent = word('checking');
    note.classList.remove('bad');
    const rows = await fetch('dao/editions.json', { cache: 'no-cache', credentials: 'omit' })
      .then(async r => r.ok ? bookEditions(await r.json()) : []).catch(() => []);
    const focused = document.activeElement;
    const keepVisible = focused instanceof HTMLElement && card.contains(focused) && focused.getClientRects().length > 0 &&
      focused.getBoundingClientRect().top < Math.min(innerHeight, $('books').getBoundingClientRect().bottom) &&
      focused.getBoundingClientRect().bottom > 0;
    if (rows.length) {
      const current = rows[0];
      download.setAttribute('download', current.file);
      for (const link of [download, read]) link.setAttribute('href', 'dao/' + current.file);
      format.append(pages(current.pages), issued(current));
      summary.append(' · ' + number.format(rows.length));
      editions.replaceChildren(...rows.map(e => el('li', {}, [
        el('a', { href: 'dao/' + e.file, download: e.file, 'data-tip': word('download') }, [
          issued(e), pages(e.pages),
          el('span', {}, [word('edition'), ' ', el('bdi', { dir: 'ltr' }, [e.edition])]),
          el('strong', {}, [word('download')]),
        ]),
        el('p', { class: 'soft', lang: 'en', dir: 'ltr' }, [e.changes]),
      ])));
      archive.hidden = false;
      retry.hidden = true;
      note.textContent = '';
      if (focused === retry) summary.focus({ preventScroll: true });
    } else {
      note.classList.add('bad');
      note.textContent = navigator.onLine ? word('editionFailure') : word('offline');
      retry.hidden = false;
    }
    retry.removeAttribute('aria-disabled');
    const next = document.activeElement;
    if (keepVisible && next instanceof HTMLElement && (next === focused || (focused === retry && next === summary))) {
      next.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }
  retry.addEventListener('click', check);
  void check();
  return card;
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
/** @typedef {{book: string, pass: string, readable: boolean, mintable: boolean, adult?: true}} Selection */
/** @type {Selection | null} */
let unlocked = null;

/** Called only by the visit's trusted 18+ action. @param {AbortSignal} signal */
function nftCard(signal) {
  const selection = unlocked;
  if (!selection?.mintable || signal.aborted) return el('p', {}, [word('missing')]);
  const title = BOOKS.find(b => b.key === selection.book)?.title;
  if (!title) return el('p', {}, [word('missing')]);
  const note = el('p', { class: 'soft', role: 'status' }), result = el('div', { class: 'mint-result' });
  /** @param {string} text @param {boolean} [bad] */
  const say = (text, bad = false) => { note.textContent = text; note.classList.toggle('bad', bad); };
  const parent = /** @type {HTMLInputElement} */ (el('input', { id: 'nft-parent', autocomplete: 'off', spellcheck: 'false',
    dir: 'ltr', maxlength: '32', pattern: '[0-9a-fA-F]{32}' }));
  parent.value = branchToken() || '';
  const go = /** @type {HTMLButtonElement} */ (el('button', { type: 'button', class: 'btn primary',
    'aria-describedby': 'nft-privacy', 'data-tip': word('cost'), id: 'nft-sign' }, [word('sign')]));
  go.addEventListener('click', async () => {
    if (signal.aborted || go.disabled || selection !== unlocked || !parent.reportValidity()) return;
    const eth = /** @type {{ request: (a: { method: string, params?: unknown[] }) => Promise<unknown> } | undefined} */ (/** @type {Record<string, unknown>} */ (/** @type {unknown} */ (window)).ethereum);
    if (!eth) return say(word('needWallet'), true);
    go.disabled = true;
    parent.readOnly = true;
    let submitted = false;
    try {
      say(word('connect'));
      const [address] = /** @type {string[]} */ (await eth.request({ method: 'eth_requestAccounts' }));
      if (signal.aborted) return;
      if (!address) return say(word('cancelled'), true);
      const ask = { pass: selection.pass, adult: true };
      const c = await call('POST', '/books/challenge', { ...ask, address, book: selection.book, parent: parent.value.trim() || undefined }, signal);
      if (signal.aborted) return;
      if (typeof c.message !== 'string' || !c.message.includes(title) || typeof c.nonce !== 'string') return say(word('failed'), true);
      say(word('signing'));
      const hex = '0x' + [...new TextEncoder().encode(c.message)].map(b => b.toString(16).padStart(2, '0')).join('');
      const signature = await eth.request({ method: 'personal_sign', params: [hex, address] });
      if (signal.aborted) return;
      submitted = true;
      const out = await call('POST', '/books/generate', { ...ask, nonce: c.nonce, signature }, signal);
      if (signal.aborted) return;
      const r = /** @type {NftRecord} */ (out.nft);
      const status = out.already ? word('existing') : word('saved');
      say(status);
      selection.mintable = false;
      $('read-mint').hidden = true;
      $('read-status').textContent = status;
      result.replaceChildren(nftFacts(r), el('p', { class: 'actions' }, [
        el('a', { class: 'btn', href: '#nft=' + r.token }, [word('record')]),
        el('a', { class: 'btn', href: r.image, download: 'book-nft-' + r.token + '.svg' }, [word('plate')])]));
    } catch (error) {
      // Never echo a provider exception. It can contain the address or a signed payload.
      if (!signal.aborted) say(!submitted && error && typeof error === 'object' && 'code' in error && error.code === 4001
        ? word('cancelled') : word('checkFailed'), true);
    } finally {
      if (!signal.aborted) {
        go.disabled = !selection.mintable;
        parent.readOnly = !selection.mintable;
      }
    }
  });
  return el('div', { class: 'mint-form' }, [
    el('h3', { id: 'nft-book', tabindex: '-1', dir: 'auto' }, [title]),
    el('div', { id: 'nft-privacy' }, [
      el('p', {}, [word('connectNotice'), ' ', word('server')]),
      el('p', {}, [word('retention')]),
      el('p', {}, [word('onchain'), ' ', word('cost')]),
      el('p', {}, [el('strong', {}, [word('permanent')]), ' ', word('claim')]),
      el('p', {}, [word('identical')]),
    ]),
    el('label', { for: 'nft-parent' }, [word('parent')]), parent,
    el('p', { class: 'actions' }, [go]), note, result,
    el('p', { class: 'soft small' }, [word('walletMotto')]),
  ]);
}


/** The page an NFT's QR code opens: books.html#nft=<token>. @param {string} token */
async function showNft(token) {
  const box = el('section', { class: 'card book', id: 'nft-record' }, [el('h2', {}, ['A book NFT'])]);
  entries.prepend(box);
  showViews(box.id);
  try {
    const r = /** @type {NftRecord} */ (/** @type {unknown} */ (await call('GET', `/books/nft/${token}`)));
    box.append(nftFacts(r), el('p', {}, ['After minting, anyone can use this token to find the wallet address in the public transaction.']));
    box.append(el('p', { class: 'actions' }, [el('a', { class: 'btn', href: `#branch=${r.token}` }, ['Branch from this NFT'])]));
  } catch (error) { box.append(el('p', { class: 'soft bad' }, [error instanceof Error ? error.message : 'This NFT could not be found.'])); }
  if (box.isConnected && !box.closest('[hidden]')) box.scrollIntoView();
}
// An invitation lives only in this document until the reader changes title, leaves, or clears it.
const destinationKey = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } };
const branchToken = () => /^#branch=([0-9a-fA-F]{32})$/.exec(location.hash)?.[1].toLowerCase();
const confirmAge = el('button', { type: 'button', class: 'btn primary', id: 'nft-adult', 'data-tip': word('adultHint') }, [word('adult')]);
const back = el('button', { type: 'button', class: 'btn', id: 'nft-back', 'data-tip': word('edit') }, [word('edit')]);
const walletBox = el('div', {}, [confirmAge]);
const walletSection = el('section', { class: 'card book codes-form', id: 'nft-get', hidden: '', 'aria-labelledby': 'mint-title' }, [
  el('h2', { id: 'mint-title' }, [word('review')]),
  el('p', { class: 'soft' }, [word('adultHint'), ' ', word('limit')]),
  el('strong', {}, [word('consent')]),
  el('p', { class: 'soft' }, [word('signHelp')]), walletBox, back,
]);
const walletVisit = adultVisit(confirmAge, (signal) => {
  if (!unlocked?.mintable || walletSection.hidden) return;
  walletBox.replaceChildren(nftCard(signal));
  $('nft-book').focus();
}, () => { walletBox.replaceChildren(confirmAge); });
function closeMint() {
  walletVisit.reset();
  walletSection.hidden = true;
}

// A review is sent only after this visit's own answer to the birth-year question, and closing the form forgets the words.
const reviewBox = el('div');
const reviewBack = el('button', { type: 'button', class: 'btn', id: 'review-back', 'data-tip': word('edit') }, [word('edit')]);
const reviewSection = el('section', { class: 'card book codes-form', id: 'review-write', hidden: '', 'aria-labelledby': 'review-title', ...language }, [
  el('h2', { id: 'review-title' }, [word('reviewWrite')]), reviewBox, reviewBack,
]);
/** @type {AbortController | null} */
let reviewing = null;
function closeReview() {
  reviewing?.abort();
  reviewing = null;
  reviewSection.hidden = true;
  reviewBox.replaceChildren();
}
const adultHere = adultVisit(adultAnswer, () => {}, closeReview);

function readCard() {
  const note = el('p', { id: 'read-status', class: 'soft', role: 'status' });
  /** @param {string} text @param {boolean} [bad] */
  const say = (text, bad = false) => { note.textContent = text; note.classList.toggle('bad', bad); };
  const code = /** @type {HTMLInputElement} */ (el('input', { id: 'read-pass', 'aria-describedby': 'read-status',
    autocomplete: 'one-time-code', type: 'password', spellcheck: 'false', maxlength: '40', dir: 'ltr', autocapitalize: 'none' }));
  const pick = /** @type {HTMLSelectElement} */ (el('select', { id: 'read-book', dir: 'auto' }, [
    el('option', { value: '' }, [word('auto')]), ...CURRENT_BOOKS.map(b => el('option', { value: b.key }, [b.title]))]));
  const adult = /** @type {HTMLInputElement} */ (el('input', { id: 'reader-adult', type: 'checkbox', autocomplete: 'off' }));
  const ageCheck = el('label', { class: 'reader-age', for: 'reader-adult', hidden: '' }, [adult, word('adult')]);
  const go = el('button', { class: 'btn primary', type: 'submit', 'data-tip': word('free'), id: 'read-go' }, [word('submit')]);
  const clue = el('p', { class: 'reader-clue', id: 'reader-clue', 'aria-live': 'polite' }, [word('cluesHelp')]);
  const marks = el('div', { class: 'reader-signs', role: 'group', 'aria-label': word('hint'), hidden: '', dir: 'ltr' });
  const covers = el('div', { class: 'reader-covers', role: 'group', 'aria-label': word('pickCover') });
  const fileLanguage = /** @type {HTMLSelectElement} */ (el('select', { id: 'book-pdf-language', dir: 'auto' }));
  const languageField = el('div', { class: 'reader-language-field' }, [
    el('label', { for: fileLanguage.id }, [word('readingLanguage')]), fileLanguage,
  ]);
  const fileNote = el('p', { class: 'reader-file-note', role: 'status' });
  const download = el('button', { id: 'read-download', class: 'btn primary', type: 'button', 'data-tip': word('reading') }, [word('download')]);
  const mint = el('button', { id: 'read-mint', class: 'btn', type: 'button', 'data-tip': word('adultHint') }, [word('mint')]);
  const review = el('button', { id: 'read-review', class: 'btn', type: 'button', 'data-tip': plain(handbookText('book.review')) }, [word('reviewWrite')]);
  const reset = el('button', { class: 'reader-reset', type: 'button', id: 'read-reset', 'data-tip': word('change') }, [word('reset')]);
  const label = el('h3', { id: 'reader-title', dir: 'auto', tabindex: '-1' });
  const actions = el('div', { class: 'reader-open', id: 'reader-actions', hidden: '' }, [
    label, languageField, fileNote, el('div', { class: 'actions' }, [download, mint, review]), reset,
  ]);
  const prompt = el('h2', { id: 'read-title' }, [word('lead')]);
  const enterInvitation = el('button', { type: 'button', class: 'reader-reset', id: 'reader-invitation' }, [word('useInvitation')]);
  const inputs = el('div', { class: 'reader-inputs' }, [
    el('label', { for: 'read-book' }, [word('book')]), pick, clue, marks,
    el('label', { for: 'read-pass' }, [word('code')]), code, ageCheck, go,
  ]);
  // No input names and no GET, even if scripts are interrupted.
  const form = el('form', { class: 'card book codes-form', id: 'read', method: 'post', tabindex: '-1', 'aria-labelledby': 'read-title', autocomplete: 'off' }, [
    prompt, covers, enterInvitation, inputs, actions, note,
    el('a', { class: 'codes-home', href: '#book-list' }, [word('more')]),
  ]);
  let pending = /** @type {AbortController | null} */ (null);
  /** @type {Set<string>} */
  const blobs = new Set();
  /** @param {string} url */
  const revoke = (url) => { if (blobs.delete(url)) URL.revokeObjectURL(url); };
  /** @param {AbortController | null} request */
  function busy(request) {
    pending = request;
    code.readOnly = !!request;
    pick.disabled = adult.disabled = fileLanguage.disabled = !!request;
    for (const action of [go, download, mint, review]) {
      if (request) action.setAttribute('aria-disabled', 'true');
      else action.removeAttribute('aria-disabled');
    }
  }
  function age() {
    ageCheck.hidden = !numberedQuiz(pick.value, code.value);
    adult.required = !ageCheck.hidden;
    if (ageCheck.hidden) adult.checked = false;
  }
  /** @param {string} key @param {boolean} focus */
  function choose(key, focus) {
    pending?.abort();
    busy(null);
    closeMint();
    closeReview();
    unlocked = null;
    blobs.forEach(revoke);
    code.value = '';
    pick.value = key;
    adult.checked = false;
    age();
    actions.hidden = true;
    fileNote.textContent = '';
    fileLanguage.replaceChildren();
    prompt.textContent = word('lead');
    $('read-action').querySelector('a')?.replaceChildren(word('start'));
    inputs.hidden = covers.hidden = enterInvitation.hidden = false;
    say('');
    const quiz = quizzes.find(([id]) => id === key);
    pageLanguageControl.choose(key);
    // Personal invitations can contain letters even for books that also offer a number clue.
    code.inputMode = 'text';
    clue.textContent = pipBook(key) ? word('hint') : quiz ? word(quiz[2]) : word('cluesHelp');
    // The page reference alone would leave first-time readers unable to solve this clue.
    if (quiz?.[0] === 'tayo') clue.append(' ', el('bdi', { dir: 'ltr' }, [quiz[1]]));
    marks.hidden = !pipBook(key);
    for (const cover of covers.querySelectorAll('button')) cover.setAttribute('aria-pressed', String(cover.dataset.quiz === key));
    if (focus) {
      clue.tabIndex = -1;
      const target = !key ? covers.querySelector('button') : marks.hidden ? clue : marks.querySelector('button');
      if (target instanceof HTMLElement) {
        target.focus({ preventScroll: true });
        scrollReader(target);
      }
    }
  }
  enterInvitation.addEventListener('click', () => {
    choose('', false);
    code.focus({ preventScroll: true });
    scrollReader(code);
  });
  for (const [key, math, question] of quizzes) {
    const title = BOOKS.find(b => b.key === key)?.title || '';
    const button = el('button', { type: 'button', class: 'reader-cover', id: key, 'data-quiz': key, 'data-tip': word(question), 'aria-pressed': 'false' }, [
      el('span', { class: 'reader-math', dir: 'ltr' }, [math]),
      el('b', { dir: 'auto', lang: key === 'pip-christmas' ? language.lang : 'en' }, [key === 'pip-christmas' ? word('puzzle') : title]),
    ]);
    button.addEventListener('click', () => choose(key, true));
    covers.append(button);
  }
  for (const sign of ['<', '=', '>']) {
    const b = el('button', { type: 'button', class: 'btn', 'data-tip': word('hint'), 'aria-label': '6 ' + sign + ' 7' }, [sign]);
    b.addEventListener('click', () => {
      if (pending) return;
      if (sign !== '<') { code.value = ''; say(word('puzzleWrong'), true); return; }
      code.value = '6' + sign + '7';
      if (form instanceof HTMLFormElement) form.requestSubmit();
    });
    marks.append(b);
  }
  code.addEventListener('input', age);
  pick.addEventListener('change', () => choose(pick.value, false));
  fileLanguage.addEventListener('change', showFileLanguage);
  function showFileLanguage() {
    const pdf = fileLanguage.value;
    fileNote.replaceChildren();
    if (!unlocked?.readable || !readerLocale(pdf) || !quizzes.some(([key]) => key === unlocked?.book)) return;
    if (pdf === 'en' && language.lang !== 'en' && !Array.from(fileLanguage.options).some(o => o.value === language.lang)) {
      fileNote.textContent = word('englishFallback', { language: languageLabel(language.lang, language.lang) });
      return;
    }
    if (pdf === 'en' && fileLanguage.options.length === 1) {
      fileNote.textContent = word('englishPdf');
      return;
    }
    fileNote.append(word('pdfLanguage'), ' · ', el('bdi', { lang: pdf }, [LANGUAGES[pdf]]));
  }
  reset.addEventListener('click', () => choose('', true));
  back.addEventListener('click', () => { closeMint(); label.focus(); });
  reviewBack.addEventListener('click', () => { closeReview(); label.focus(); });
  review.addEventListener('click', () => {
    if (pending || !unlocked || !adultHere()) return;
    closeMint();
    if (!reviewing) {
      reviewing = new AbortController();
      const { book, pass, readable } = unlocked;
      reviewBox.replaceChildren(reviewForm({ book, pass, title: label.textContent || '', locale: readable ? fileLanguage.value : language.lang }, reviewing.signal));
    }
    reviewSection.hidden = false;
    $('review-book').focus({ preventScroll: true });
    scrollReader(reviewSection);
  });
  mint.addEventListener('click', () => {
    if (pending || !unlocked?.mintable) return;
    closeReview();
    walletSection.hidden = false;
    (walletVisit() ? $('nft-book') : confirmAge).focus();
    scrollReader(walletSection);
  });
  document.addEventListener('click', event => {
    const a = event.target instanceof Element ? event.target.closest('a[data-book]') : null;
    if (a instanceof HTMLAnchorElement && a.dataset.book && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      showViews('book-counter');
      choose(a.dataset.book, true);
    }
  });
  $('read-action').querySelector('a')?.addEventListener('click', () => { if (unlocked) choose('', true); });
  const routeChoice = () => {
    const key = destinationKey();
    if (places.some(([id]) => id === key) || $('book-list').contains(document.getElementById(key))) return; // looking at another shelf keeps the open book
    if (key !== 'read' && key !== 'nft-get') choose(quizzes.some(([id]) => id === key) ? key : '', false);
  };
  window.addEventListener('hashchange', routeChoice);
  routeChoice();
  window.addEventListener('pagehide', () => choose('', false));
  window.addEventListener('pageshow', event => { if (event.persisted) choose('', false); });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (pending || unlocked) return;
    const pass = typed(code.value);
    if (!pass) { code.focus(); return say(word('failed'), true); }
    const numbered = numberedQuiz(pick.value, pass);
    if (numbered && !adult.checked) { age(); adult.focus(); return say(word('adult'), true); }
    const request = new AbortController();
    busy(request);
    say(word('checking'));
    const selected = pick.value;
    code.value = '';
    try {
      const r = await fetch('/api/books/unlock', { signal: request.signal, method: 'POST', cache: 'no-store', credentials: 'omit',
        headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pass, book: selected || undefined, adult: numbered || undefined }) });
      const data = /** @type {{ book?: string, readable?: boolean, mintable?: boolean, reason?: string, languages?: unknown[] }} */ (await r.json());
      if (request.signal.aborted) return;
      if (!r.ok) {
        say(readerProblem(r.status, data.reason, numbered), true);
        // The form is still busy until finally, so finish enabling the picker before focusing it.
        busy(null);
        (data.reason === 'choose' ? pick : code).focus();
        return;
      }
      const book = BOOKS.find(b => b.key === data.book);
      if (!book || typeof data.readable !== 'boolean' || typeof data.mintable !== 'boolean') return say(word('failed'), true);
      unlocked = { pass, book: book.key, adult: numbered ? true : undefined, readable: data.readable, mintable: data.mintable };
      label.textContent = book.title;
      pick.value = book.key;
      adult.checked = false;
      inputs.hidden = covers.hidden = enterInvitation.hidden = true;
      actions.hidden = false;
      prompt.textContent = word(data.readable ? 'ready' : 'review');
      $('read-action').querySelector('a')?.replaceChildren(word('change'));
      download.hidden = !unlocked.readable;
      mint.hidden = !unlocked.mintable;
      // The server takes no review of a title that has nothing to read yet (reviewable in server/book-reviews.js).
      review.hidden = !(unlocked.readable || book.sha256 || book.read || book.key === 'dao');
      const offered = Array.isArray(data.languages) ? data.languages.filter(readerLocale) : [];
      const files = ['en', ...readerLocales.filter(code => code !== 'en' && offered.includes(code))];
      fileLanguage.replaceChildren(...files.map(code => el('option', { value: code, lang: code }, [LANGUAGES[code]])));
      fileLanguage.value = files.includes(language.lang) ? language.lang : 'en';
      languageField.hidden = !unlocked.readable || files.length === 1;
      showFileLanguage();
      say(!data.readable ? word('noFile') : data.mintable ? word('reading') : word('invitation'));
      label.focus();
    } catch { if (!request.signal.aborted) say(word('offline'), true); }
    finally { if (pending === request) busy(null); }
  });
  download.addEventListener('click', async () => {
    const selection = unlocked;
    if (pending || !selection?.readable) return;
    const { book, pass, adult } = selection;
    const locale = fileLanguage.value;
    if (!readerLocale(locale)) return;
    const request = new AbortController();
    busy(request);
    say(word('delivery'));
    try {
      const r = await fetch('/api/books/read', { signal: request.signal, method: 'POST', cache: 'no-store', credentials: 'omit',
        headers: { 'content-type': 'application/json' }, body: JSON.stringify({ book, pass, adult, language: locale === 'en' ? undefined : locale }) });
      if (!r.ok) {
        const problem = /** @type {{ reason?: string }} */ (await r.json());
        if (!request.signal.aborted) say(readerProblem(r.status, problem.reason, !!adult), true);
        return;
      }
      const original = bookFilename(book);
      const file = locale === 'en' ? original : original.replace(/\.pdf$/, '-' + locale + '.pdf');
      if (request.signal.aborted || selection !== unlocked) return;
      if (!file || r.headers.get('content-disposition') !== 'attachment; filename="' + file + '"' ||
          r.headers.get('content-type')?.split(';')[0] !== 'application/pdf' ||
          (locale !== 'en' && r.headers.get('content-language') !== locale)) return say(word('missing'), true);
      const pdf = await r.blob();
      const header = await pdf.slice(0, 5).text();
      if (request.signal.aborted || selection !== unlocked) return;
      if (header !== '%PDF-') return say(word('missing'), true);
      const url = URL.createObjectURL(pdf);
      blobs.add(url);
      const a = el('a', { href: url, download: file });
      form.append(a);
      a.click();
      a.remove();
      window.setTimeout(() => revoke(url), 60_000);
      say(word('delivered'));
    } catch { if (!request.signal.aborted) say(word('offline'), true); }
    finally { if (pending === request) busy(null); }
  });
  return form;
}
/** @param {HTMLElement} target */
function scrollReader(target) {
  const calm = document.documentElement.matches('.calm, .slow') ||
    matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)').matches;
  target.scrollIntoView({ block: 'nearest', behavior: calm ? 'instant' : 'smooth' });
}
$('book-counter').append(readCard());
$('read-action').hidden = false;
$('book-counter').append(walletSection, reviewSection);


// The quizzes, invitation and public record use the same addresses as printed books.
function showReviews() {
  const address = destinationKey();
  for (const show of reviewPages) show(address);
}
adultAnswer.addEventListener('click', showReviews);
function destination() {
  showReviews();
  const at = destinationKey();
  const nft = /^nft=([0-9a-fA-F]{32})$/.exec(at);
  document.getElementById('nft-record')?.remove();
  if (nft) void showNft(nft[1].toLowerCase());
  else if (at === 'book-list' || at.startsWith('shelf-')) void checkCatalogue();
  else if (branchToken() || at === 'nft-get' || at === 'read' || quizzes.some(([key]) => key === at)) {
    showViews('book-counter');
    $('read').scrollIntoView();
  }
}
showViews();
destination();
window.addEventListener('hashchange', destination);
// Pip, new on Earth, asks for help here too: the adults' list, with the game on this very site.
setupViews();
for (const link of document.querySelectorAll('a[data-slow]')) {
  if (link instanceof HTMLAnchorElement && new URLSearchParams(location.search).has('lang')) {
    const url = new URL(link.href);
    url.searchParams.set('lang', language.lang);
    link.href = url.href;
  }
}
mountHelp({ audience: 'adults', links: adultHelpLinks(document.documentElement.classList.contains('slow')) });
