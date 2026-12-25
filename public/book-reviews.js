// Reviews of the books, on the grown-ups' bookshelf (books.js). Someone who opened a book with its riddle, quiz or code
// writes one here, and everyone on the shelf reads the ones the owner has shown (server/book-reviews.js).
// Nothing is kept on this device, and nothing about the writer is asked or sent.
import { LANGUAGES } from './config.js';
import { dateLanguage, language, plain } from './speak.js';
import { languageLabel, readerLocale, readerLocales, readerProblem, word } from './book-quiz.js';
import { handbookText } from './handbook.js';

/** The same limits as the server's (test/book-reviews.test.js compares them). */
export const REVIEW_WORDS = 600;
const STARS = [1, 2, 3, 4, 5];

/** @param {string} tag @param {Record<string, string>} [attrs] @param {(Node | string)[]} [children] */
const el = (tag, attrs = {}, children = []) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...children); return n; };

// A star of whole squares, like everything else that Pip draws.
const STAR = ['.....#.....', '.....#.....', '....###....', '....###....', '###########', '.#########.', '..#######..', '..#######..', '.####.####.', '.###...###.', '.#.......#.'];
const STAR_PATH = STAR.flatMap((row, y) => [...row.matchAll(/#+/g)].map((m) => `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`)).join('');
export function starDrawing() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 11 11');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('shape-rendering', 'crispEdges');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', STAR_PATH);
  svg.append(path);
  return svg;
}
/** A row of five stars, some lit, read out as one sentence. @param {number} lit @param {string} label */
export const starRow = (lit, label) => el('span', { class: 'review-stars', role: 'img', 'aria-label': label },
  STARS.map((n) => el('span', { class: n <= Math.round(lit) ? 'lit' : '' }, [starDrawing()])));

/** What the writer can do about a refusal. @param {number} status @param {unknown} reason */
export function reviewProblem(status, reason) {
  if (reason === 'stars') return word('reviewPickStars');
  if (reason === 'words') return word('reviewEmpty');
  if (reason === 'contact') return word('reviewContact');
  if (reason === 'full') return word('reviewFull');
  return status >= 500 && reason === undefined ? word('reviewLost') : readerProblem(status, reason, false);
}
/** The letters the server will count: runs of spaces are one, and the ends are trimmed. @param {string} text */
export const reviewLength = (text) => [...text.normalize('NFC').replace(/\s+/gu, ' ').trim()].length;

/** @typedef {{ id: string, day: string, stars: number, words: string, language: string }} ShownReview */
/** Take only the shape the page can show. @param {unknown} data @returns {{ count: number, average: number | null, reviews: ShownReview[] }} */
export function shownReviews(data) {
  const { count, average, reviews } = /** @type {Record<string, unknown>} */ (data ?? {});
  if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0 || !Array.isArray(reviews) ||
      (count > 0 && (typeof average !== 'number' || !(average >= 1 && average <= 5)))) throw new Error('Not a list of reviews.');
  return { count, average: count ? Number(average) : null, reviews: reviews.filter((r) => r && typeof r.words === 'string' &&
    STARS.includes(r.stars) && /^\d{4}-\d{2}-\d{2}$/.test(r.day) && typeof r.language === 'string') };
}

/** One book's reviews, asked for only when the reader opens them. @param {string} key @param {string} bookId */
export function reviewsOf(key, bookId) {
  const id = 'reviews-' + key;
  const link = el('a', { href: '#' + id, 'data-tip': word('reviews') }, [word('reviews')]);
  const back = el('a', { href: '#' + bookId, 'data-tip': word('edit') }, [word('edit')]);
  const summary = el('h3', { tabindex: '-1' }, [word('reviews')]);
  const body = el('div', { class: 'review-body' });
  const box = el('div', { class: 'reviews', id }, [link, back, summary, body]);
  let state = 'closed';
  async function load() {
    if (state === 'busy' || state === 'loaded') return;
    state = 'busy';
    const again = body.contains(document.activeElement);
    body.replaceChildren(el('p', { class: 'soft', role: 'status' }, [plain('Loading…')]));
    try {
      const r = await fetch('/api/books/reviews/' + key, { cache: 'no-store', credentials: 'omit' });
      if (!r.ok) throw new Error();
      const { count, average, reviews } = shownReviews(await r.json());
      const number = new Intl.NumberFormat(language(), { maximumFractionDigits: 1 });
      const day = new Intl.DateTimeFormat(dateLanguage(), { dateStyle: 'medium', calendar: 'gregory', timeZone: 'UTC' });
      /** @param {number} n */
      const said = (n) => plain('{n} of 5 stars', { n: number.format(n) });
      if (!count || average === null) body.replaceChildren(el('p', { class: 'soft', role: 'status' }, [word('reviewsNone')]));
      else {
        summary.append(' · ' + number.format(count));
        body.replaceChildren(
          el('p', { class: 'review-average' }, [starRow(average, said(average)), el('b', { 'aria-hidden': 'true' }, [number.format(average)])]),
          el('ul', { class: 'review-list' }, reviews.map((r) => el('li', {}, [
            starRow(r.stars, said(r.stars)),
            el('p', { class: 'review-words', dir: 'auto' }, [r.words]),
            el('p', { class: 'soft review-from' }, [el('time', { datetime: r.day }, [day.format(new Date(r.day))]), ' · ', languageLabel(r.language, language())]),
          ]))));
      }
      state = 'loaded';
    } catch {
      state = 'failed';
      const retry = el('button', { type: 'button', class: 'btn', 'data-tip': plain('Try again') }, [plain('Try again')]);
      retry.addEventListener('click', load);
      body.replaceChildren(el('p', { class: 'bad', role: 'status' }, [word('reviewsFailed')]), retry);
      if (again) { retry.focus(); return; }
    }
    if (again && document.activeElement === document.body) summary.focus();
  }
  /** @param {string} address */
  function show(address) {
    const open = address === id;
    box.toggleAttribute('data-open', open);
    link.hidden = open;
    back.hidden = summary.hidden = body.hidden = !open;
    if (open && document.body.hasAttribute('data-year-told')) void load();
  }
  return { box, show };
}

/**
 * The form for one opened book. Closing it (the signal) forgets the words and stops a request.
 * @param {{ book: string, title: string, pass: string, locale: string }} about @param {AbortSignal} signal
 */
export function reviewForm(about, signal) {
  const note = el('p', { class: 'soft', role: 'status', id: 'review-status' });
  /** @param {string} text @param {boolean} [bad] */
  const say = (text, bad = false) => { note.textContent = text; note.classList.toggle('bad', bad); };
  /** @type {HTMLInputElement[]} */
  const choices = [];
  const stars = el('fieldset', { class: 'review-pick' }, [el('legend', {}, [word('reviewStars')]),
    el('div', { class: 'review-pick-row' }, STARS.map((n) => {
      const input = /** @type {HTMLInputElement} */ (el('input', { type: 'radio', name: 'stars', value: String(n), class: 'sr-only',
        'aria-label': plain('{n} of 5 stars', { n: new Intl.NumberFormat(language()).format(n) }) }));
      choices.push(input);
      return el('label', {}, [input, starDrawing()]);
    }))]);
  const picked = () => Number(choices.find((c) => c.checked)?.value ?? 0);
  stars.addEventListener('change', () => {
    choices.forEach((c, i) => c.parentElement?.classList.toggle('lit', i < picked()));
    say('');
  });
  const words = /** @type {HTMLTextAreaElement} */ (el('textarea', { id: 'review-words', rows: '5', dir: 'auto', maxlength: String(REVIEW_WORDS * 4),
    autocomplete: 'off', 'aria-describedby': 'review-count review-contact' }));
  const count = el('p', { class: 'soft review-count', id: 'review-count' });
  const number = new Intl.NumberFormat(language());
  const tally = () => {
    const n = reviewLength(words.value);
    count.textContent = plain('{n} of {max} characters', { n: number.format(n), max: number.format(REVIEW_WORDS) });
    count.classList.toggle('bad', n > REVIEW_WORDS);
  };
  words.addEventListener('input', () => { tally(); say(''); });
  tally();
  const locale = /** @type {HTMLSelectElement} */ (el('select', { id: 'review-language', dir: 'auto' },
    readerLocales.map((code) => el('option', { value: code, lang: code }, [LANGUAGES[code]]))));
  locale.value = readerLocale(about.locale) ? about.locale : 'en';
  const send = el('button', { type: 'submit', class: 'btn primary', id: 'review-send', 'data-tip': plain(handbookText('book.review')) }, [word('reviewSend')]);
  const form = el('form', { class: 'review-form', method: 'post', autocomplete: 'off', novalidate: '' }, [
    stars,
    el('label', { for: words.id }, [word('reviewWords')]), words, count,
    el('p', { class: 'soft', id: 'review-contact' }, [word('reviewContact')]),
    el('label', { for: locale.id }, [word('readingLanguage')]), locale,
    el('p', { class: 'reader-clue' }, [word('reviewPrivacy')]),
    el('p', { class: 'actions' }, [send]), note,
  ]);
  let busy = false;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy || signal.aborted) return;
    if (!picked()) { choices[0].focus(); return say(word('reviewPickStars'), true); }
    const n = reviewLength(words.value);
    if (!n) { words.focus(); return say(word('reviewEmpty'), true); }
    if (n > REVIEW_WORDS) { words.focus(); return say(count.textContent || '', true); }
    busy = true;
    send.setAttribute('aria-disabled', 'true');
    words.readOnly = true;
    say(plain('Sending…'));
    try {
      const r = await fetch('/api/books/reviews', { signal, method: 'POST', cache: 'no-store', credentials: 'omit', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ pass: about.pass, book: about.book, adult: true, stars: picked(), words: words.value, language: locale.value }) });
      const data = /** @type {{ status?: string, reason?: string }} */ (await r.json());
      if (signal.aborted) return;
      if (r.ok && data.status === 'waiting') {
        const thanks = el('p', { class: 'review-thanks', tabindex: '-1', id: 'review-thanks', role: 'status' }, [word('reviewSent')]);
        form.replaceWith(thanks);
        thanks.focus();
        return;
      }
      say(r.ok ? word('reviewLost') : reviewProblem(r.status, data.reason), true);
      if (data.reason === 'contact' || data.reason === 'words') words.focus();
    } catch { if (!signal.aborted) say(word('reviewLost'), true); }
    finally {
      busy = false;
      send.removeAttribute('aria-disabled');
      words.readOnly = false;
    }
  });
  return el('div', {}, [el('h3', { id: 'review-book', tabindex: '-1', dir: 'auto' }, [about.title]), form]);
}
