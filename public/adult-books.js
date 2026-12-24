// Pip's books for readers of 18 and over, on the books page of the adults' site (server/adult-books.js holds the gate).
// The reader chooses a player who is signed in to the game with Google or an e-mail, types that player's PIN and says
// "I am 18 or older". Only then is a book asked for. The server checks the sign-in and the statement again for each
// file. Nothing about the reading is kept: a reload asks for everything again.
import { ADULT_BOOKS_PLACE, LANGUAGES } from './config.js';
import { reusableSession } from './gate.js';
import { store } from './store.js';

/** @typedef {import('./store.js').Player} Player */
/** @typedef {{ key: string, title: string, languages: string[] }} Book */

/** @param {string} tag @param {Record<string, string>} [attrs] @param {(Node | string)[]} [children] */
const el = (tag, attrs = {}, children = []) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...children); return n; };
/** @param {string} text @param {() => void} onclick @param {string} [cls] */
const button = (text, onclick, cls = 'btn') => { const b = /** @type {HTMLButtonElement} */ (el('button', { type: 'button', class: cls }, [text])); b.addEventListener('click', onclick); return b; };

/** What each refusal of the gate means for the reader. @param {number} status @param {unknown} reason */
export function refusal(status, reason) {
  if (status === 429) return 'Too many tries. Wait a minute, then try again.';
  if (reason === 'sign-in' || status === 401) return 'This sign-in has ended. Sign in to the game again.';
  if (reason === 'method') return 'Sign in with Google or with your e-mail to read this book.';
  if (reason === 'confirm-adult') return 'Say that you are 18 or older first.';
  if (reason === 'missing' || status === 404) return 'This book is not here to read yet.';
  return 'The book could not be opened. Try again.';
}
/** Only what the page needs from the list, and only in the shape it must have. @param {unknown} answer @returns {Book[]} */
export function booksFrom(answer) {
  const books = /** @type {{ books?: unknown }} */ (answer)?.books;
  if (!Array.isArray(books)) return [];
  return books.filter((b) => b && typeof b.title === 'string' && /^pip-[a-z-]{1,40}$/.test(b.key) && Array.isArray(b.languages))
    .map((b) => ({ key: b.key, title: b.title, languages: b.languages.filter((/** @type {unknown} */ l) => typeof l === 'string' && /^(?:[a-z]{2}|cat|dog)$/.test(l)) }))
    .filter((b) => b.languages.length);
}
/** @param {string} code */
const languageName = (code) => (code === 'cat' ? '🐱 Meow' : code === 'dog' ? '🐶 Woof' : /** @type {Record<string, string>} */ (LANGUAGES)[code] || code.toUpperCase());

/** @param {string} path @param {string} [session] @param {object} [body] */
const ask = (path, session, body) => fetch('/api/books/adult' + path, {
  method: body ? 'POST' : 'GET', cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
  headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(session ? { authorization: 'Bearer ' + session } : {}) },
  body: body ? JSON.stringify(body) : undefined,
});

/** The card for the books page. @param {string} language the page's language, offered first */
export function adultBooks(language) {
  const steps = el('div', { class: 'adult-books-steps' });
  const note = el('p', { class: 'reader-file-note', role: 'status' });
  const say = (/** @type {string} */ text) => { note.textContent = text; };
  /** @param {(Node | string)[]} parts @param {boolean} [focus] */
  const show = (parts, focus = true) => {
    say('');
    steps.replaceChildren(...parts);
    if (focus) /** @type {HTMLElement | null} */ (steps.querySelector('input, select, button'))?.focus();
  };

  const signIn = () => button('Sign in to the game', () => {
    sessionStorage.setItem('sso.return', location.origin + ADULT_BOOKS_PLACE);
    location.href = './#players';
  }, 'btn primary');

  function start(focus = true) {
    show([button('Choose your player', players, 'btn primary')], focus);
  }
  function players() {
    const ready = store.list().filter(reusableSession);
    if (!ready.length) {
      return show([el('p', {}, ['Sign in to the game first, with Google or with your e-mail. Then you come back here.']), signIn()]);
    }
    show([el('p', {}, ['Who is reading?']),
      el('div', { class: 'actions' }, [...ready.map((p) => button(p.name || 'Player', () => pin(p))), signIn()])]);
  }
  /** @param {Player} p */
  function pin(p) {
    const input = /** @type {HTMLInputElement} */ (el('input', { class: 'pin-input', type: 'password', inputmode: 'numeric', maxlength: '4', autocomplete: 'off', 'aria-label': 'PIN', required: '' }));
    const adult = /** @type {HTMLInputElement} */ (el('input', { type: 'checkbox', required: '' }));
    const form = el('form', {}, [
      el('p', {}, [`Hi ${p.name || 'Player'}, type your PIN.`]), input,
      el('label', { class: 'pick' }, [adult, ' I am 18 or older']),
      el('p', { class: 'actions' }, [el('button', { type: 'submit', class: 'btn primary' }, ['Show the books']), button('Back', players)]),
    ]);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (input.disabled || !adult.checked) return;
      input.disabled = true;
      const r = await store.checkPin(p, input.value);
      if (!input.isConnected) return;
      if (!store.list().includes(p) || !reusableSession(p)) return players();
      if (r.ok) return shelf(p);
      input.value = '';
      input.disabled = false;
      input.focus();
      say(r.lockedFor ? `Too many wrong tries. Try again in ${Math.ceil(r.lockedFor / 1000)} seconds.` : 'That is not the PIN.');
    });
    show([form]);
  }
  /** @param {Player} p */
  async function shelf(p) {
    const session = p.session;
    const current = () => store.list().includes(p) && reusableSession(p) && p.session === session;
    show([el('p', {}, ['Opening the shelf…'])], false);
    /** @type {Book[]} */
    let books = [];
    try {
      const r = await ask('');
      if (r.ok) books = booksFrom(await r.json());
    } catch { /* said below */ }
    if (!books.length) { show([button('Try again', () => (current() ? shelf(p) : players()), 'btn primary')]); return say('The shelf could not be opened. Try again.'); }
    const title = /** @type {HTMLSelectElement} */ (el('select', { id: 'adult-book' }, books.map((b) => new Option(b.title, b.key))));
    const tongue = /** @type {HTMLSelectElement} */ (el('select', { id: 'adult-book-language' }));
    const tongues = () => {
      const kept = tongue.value || language;
      const codes = books.find((b) => b.key === title.value)?.languages ?? [];
      tongue.replaceChildren(...codes.map((code) => Object.assign(new Option(languageName(code), code), { lang: code.length === 2 ? code : 'en', dir: 'auto' })));
      tongue.value = codes.includes(kept) ? kept : codes.includes('en') ? 'en' : codes[0];
    };
    title.addEventListener('change', () => { tongues(); say(''); });
    tongues();
    let busy = false;
    const read = button('Download the book (PDF)', async () => {
      if (busy) return;
      if (!current()) return players();
      busy = true;
      say('Preparing your book…');
      const code = tongue.value;
      try {
        const r = await ask('/read', session || '', { book: title.value, language: code, adult: true });
        if (!r.ok) return say(refusal(r.status, (await r.json().catch(() => ({}))).reason));
        const name = /^attachment; filename="([A-Za-z0-9_-]+\.pdf)"$/.exec(r.headers.get('content-disposition') || '')?.[1];
        const pdf = await r.blob();
        if (!name || await pdf.slice(0, 5).text() !== '%PDF-') return say(refusal(404, 'missing'));
        if (!read.isConnected) return;
        const url = URL.createObjectURL(pdf);
        const a = /** @type {HTMLAnchorElement} */ (el('a', { href: url, download: name }));
        steps.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
        say('Your download has started.');
      } catch { say('Connect to the internet to open this book.'); }
      finally { busy = false; }
    }, 'btn primary');
    show([
      el('p', { class: 'reader-language-field' }, [el('label', { for: 'adult-book' }, ['Book']), title]),
      el('p', { class: 'reader-language-field' }, [el('label', { for: 'adult-book-language' }, ['Language']), tongue]),
      el('p', { class: 'actions' }, [read, button('I’m done', () => start())]),
    ]);
  }
  start(false);
  // A page brought back from the browser's memory starts locked again.
  addEventListener('pageshow', (event) => { if (event.persisted) start(false); });
  return el('section', { class: 'card book', id: 'pip-18', 'data-view': 'pip-18' }, [
    el('h2', {}, ['Pip’s books for 18 and over']),
    el('p', {}, ['These books speak openly about loss, worry and hard days.']),
    el('p', { class: 'soft' }, ['To read them, sign in to the game with Google or with your e-mail, and say that you are 18 or older. The books are free. The game keeps no list of who reads what.']),
    steps, note,
  ]);
}
