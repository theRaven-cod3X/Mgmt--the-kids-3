// Public reading puzzles. Only the server can decide whether a particular edition is available.
import { plain, setLanguage } from './speak.js';
import { addressLanguage } from './flags.js';
import { BOOK_WORDS } from './book-words.js';
import { CURRENT_BOOKS, LANGUAGES, LANGUAGE_GROUPS, RTL_LANGUAGES } from './config.js';

export const readerLocales = LANGUAGE_GROUPS.filter(([name]) => name !== 'Animal').flatMap(([, codes]) => codes);
/** @param {unknown} code @returns {code is string} */
export const readerLocale = code => typeof code === 'string' && readerLocales.includes(code);

/** @param {string} [search] */
export function readerLanguage(search = globalThis.location?.search ?? '') {
  let pref = new URLSearchParams(search).get('lang') || addressLanguage();
  if (!readerLocale(pref)) {
    pref = 'en';
    try {
      const saved = JSON.parse(localStorage.getItem('gol.lang') ?? 'null');
      if (readerLocale(saved)) pref = saved;
    } catch { /* Without a saved game language, the page stays in English. */ }
  }
  setLanguage(pref);
  return { lang: pref, dir: RTL_LANGUAGES.includes(pref) ? 'rtl' : 'ltr' };
}

/** @param {string} code @param {URL} current */
export function readerLanguageLink(code, current) {
  const params = new URLSearchParams({ lang: readerLocale(code) ? code : 'en' });
  const slow = current.searchParams.get('slow');
  if (slow === '0' || slow === '1') params.set('slow', slow);
  return '?' + params + current.hash;
}

/** @param {string} code @param {string} inLocale */
export function languageLabel(code, inLocale) {
  try { return new Intl.DisplayNames(inLocale, { type: 'language' }).of(code) || LANGUAGES[code]; }
  catch { return LANGUAGES[code]; }
}

/** @param {string} query @param {string} inLocale */
export function matchReaderLocales(query, inLocale) {
  const fold = (/** @type {string} */ name) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const needle = fold(query.trim());
  if (!needle) return readerLocales;
  return readerLocales.filter(code => [code, LANGUAGES[code], languageLabel(code, inLocale), languageLabel(code, 'en')]
    .some(name => fold(name).includes(needle)));
}

/** @param {keyof typeof BOOK_WORDS} key @param {Record<string, string>} [values] */
export const word = (key, values) => plain(BOOK_WORDS[key], values);

export const quizzes = /** @type {const} */ ([
  ['pip-christmas', '6 ◇ 7', 'hint'],
  ['maya', '2 × 5 × 9', 'clueOne'],
  ['maya-2', '252 ÷ 9', 'clueTwo'],
  ['tayo', '512 ÷ 8', 'clueThree'],
]);

/** Pip's own open books all open with one riddle. @param {string} key */
export const pipBook = key => CURRENT_BOOKS.some(b => b.key === key && b.shelf === 'children' && !b.adult);

// Phone keyboards may use local digits. Only convert digits, never other invitation characters.
const zeros = Array.from('٠۰०০๐０', digit => digit.charCodeAt(0));
/** @param {string} value */
export function typed(value) {
  return value.trim().replace(/[٠-٩۰-۹०-९০-৯๐-๙０-９]/g, c => {
    const n = c.charCodeAt(0);
    return String(n - (zeros.find(start => n >= start && n < start + 10) ?? 0));
  });
}

/** @param {string} key @param {string} code */
export function numberedQuiz(key, code) {
  return !pipBook(key) && /^\d{1,5}$/.test(typed(code));
}

/** @param {number} status @param {unknown} reason @param {boolean} numbered */
export function readerProblem(status, reason, numbered) {
  if (status === 429) return word('wait');
  if (reason === 'choose') return word('choose');
  if (reason === 'adult-only') return word('adult');
  if (reason === 'used') return word('invitation');
  if (reason === 'other-book') return word('wrong');
  if (reason === 'missing' || reason === 'fingerprint' || reason === 'closed') {
    return numbered ? word('unavailable') : word('missing');
  }
  return numbered ? word('wrong') : word('failed');
}
