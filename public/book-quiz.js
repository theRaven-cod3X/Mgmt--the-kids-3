// Public reading puzzles. Only the server can decide whether a particular edition is available.
import { inEveryLanguage, plain, setLanguage } from './i18n.js';
import { BOOK_WORDS } from './book-words.js';

export function readerLanguage() {
  let pref = 'en';
  try {
    const saved = JSON.parse(localStorage.getItem('gol.lang') ?? 'null');
    if (typeof saved === 'string' && Object.hasOwn(inEveryLanguage('Play'), saved)) pref = saved;
  } catch { /* Without a saved game language, the page stays in English. */ }
  setLanguage(pref);
  return { lang: pref, dir: ['ar', 'fa', 'he', 'ur'].includes(pref) ? 'rtl' : 'ltr' };
}

/** @param {keyof typeof BOOK_WORDS} key @param {Record<string, string>} [values] */
export const word = (key, values) => plain(BOOK_WORDS[key], values);

export const quizzes = /** @type {const} */ ([
  ['pip-little', '6 ◇ 7', 'hint'],
  ['maya', '(259 ÷ 7)²', 'clueOne'],
  ['maya-2', '252 ÷ 6', 'clueTwo'],
  ['tayo', '512 ÷ 8', 'clueThree'],
]);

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
  return key !== 'pip-little' && /^\d{1,5}$/.test(typed(code));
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
