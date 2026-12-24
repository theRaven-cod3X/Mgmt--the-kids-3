// Pip's age books in other languages. Each language is one file in words/: the English sentence, then its translation.
// The sentences that only the books for 18 and over say are in the private folder, in files of the same names (see books.mjs).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AGE_BOOKS, PRIVATE } from './books.mjs';

/** Sentences outside books.mjs: the frame of every book. */
const FRAME = ['Free for everyone.', 'This certificate says that', 'Pip'];
/** The English edition names British and Irish numbers. The others name one number for children and one for danger. */
const SWAPS = new Map([
  ['Tell a parent, a teacher, a grandparent. Nobody near? Children can call **116 111** in most of Europe, **0800 1111** in the UK or **1800 66 66 66** in Ireland. In danger right now? Call **112**. Somewhere else? Ask a grown-up to help you find the free number for children in your country.',
    'Tell a parent, a teacher, a grandparent. Nobody near? Children can call **{child}**. In danger right now? Call **{danger}**.'],
  ['Call **112**, or your own emergency number. Nobody will be cross if it was nothing.', 'Call **{danger}**. Nobody will be cross if it was nothing.'],
  // Their help page names findahelpline.com beside the numbers.
  ['Somewhere else? **findahelpline.com** lists free helplines by country. Look with a grown-up.', ''],
  ...AGE_BOOKS.flatMap((book) => book.swaps || []),
]);
const before = (/** @type {string} */ text) => SWAPS.get(text) ?? text;
const CHILD = ['{child}', 'Children and teenagers. Free.'];
const FIND = ['findahelpline.com', 'Free helplines, country by country.'];
const DANGER = ['{danger}', 'In danger right now: the emergency number.'];

/** Every text of a book, its pictures' words included, through one function.
 * @param {any} value @param {(text: string) => string} say @param {string} [name] @returns {any} */
function through(value, say, name = '') {
  if (typeof value === 'string') {
    if (['key', 'file', 'size', 'tone', 'swaps', 'numbers'].includes(name) || !/\p{L}/u.test(value)) return value;
    if (value.startsWith('<svg')) return value.replace(/(<text[^>]*>)([^<]*\p{L}[^<]*)(?=<\/text>)/gu, (_all, open, text) => open + say(text));
    return say(value);
  }
  if (Array.isArray(value)) return value.map((item) => through(item, say, name));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, through(item, say, key)]));
  return value;
}
/** The books as the other languages start from them. */
const start = AGE_BOOKS.map((book) => ({ ...through(book, before),
  pages: book.pages.map((page) => ({ ...through(page, before),
    ...(page.help ? { help: (book.numbers || ['child', 'danger']).map((name) => ({ child: CHILD, find: FIND, danger: DANGER })[name]) } : {}) })) }));

/** Each sentence once, by the book that says it first. @returns {Map<string, string>} */
export function sentences() {
  const found = new Map(FRAME.map((text) => [text, 'frame']));
  for (const book of start) through(book, (text) => { if (!found.has(text) && !/^\{\w+\}$|^findahelpline\.com$/.test(text)) found.set(text, book.key); return text; });
  return found;
}

const file = (/** @type {string} */ code) => new URL(`words/${code}.json`, import.meta.url);
/** The languages that have words. @returns {string[]} */
export const codes = () => readdirSync(new URL('words/', import.meta.url)).filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5)).sort();
/** The two editions for pets: every word is a meow or a woof. */
export const PETS = { cat: 'meow', dog: 'woof' };
/** A page that people must be able to read in any edition: the first one, and every page with an emergency number.
 * @param {import('./books.mjs').Page} page @param {number} index */
export const forPeople = ({ art, scene, ...page }, index) => index === 0 || /\b112\b/.test(JSON.stringify(page));
/** @param {'cat' | 'dog'} pet */
function petBooks(pet) {
  const sound = PETS[pet], loud = sound[0].toUpperCase() + sound.slice(1);
  const say = (/** @type {string} */ text) => text.replace(/\{help\}|\p{L}[\p{L}’]*/gu, (word) => (word === '{help}' ? word : /^\p{Lu}/u.test(word) ? loud : sound));
  return { say, lang: 'en', books: AGE_BOOKS.map((book) => ({ ...through({ ...book, pages: [] }, say), badge: book.badge, file: book.file.replace('-EN.pdf', `-${pet.toUpperCase()}.pdf`),
    pages: book.pages.map((page, i) => (forPeople(page, i) ? page : through(page, say))) })) };
}

/** The books of one language. @param {string} code */
export function booksIn(code) {
  if (code === 'en') return { books: AGE_BOOKS, say: (/** @type {string} */ text) => text, lang: code };
  if (code === 'cat' || code === 'dog') return petBooks(code);
  if (!existsSync(file(code))) throw new Error(`No words for ${code}.`);
  const { numbers, words: open } = JSON.parse(readFileSync(file(code), 'utf8'));
  const words = PRIVATE ? { ...open, ...JSON.parse(readFileSync(join(PRIVATE, 'words', `${code}.json`), 'utf8')).words } : open;
  const say = (/** @type {string} */ text) => {
    if (/^\{\w+\}$|^findahelpline\.com$/.test(text)) return text;
    if (!(text in words)) throw new Error(`${code} has no words for: ${text}`);
    // Thai repeats a word with ๆ, which never starts a line.
    return words[text].replaceAll(' ๆ', '\u00a0ๆ').replaceAll('{child}', numbers.child).replaceAll('{danger}', numbers.danger);
  };
  const place = (/** @type {string[]} */ [number, text]) => [number.replace('{child}', numbers.child).replace('{danger}', numbers.danger), text === FIND[1] ? say(text) : `${say(text)} (${numbers.country})`];
  return { say, lang: code, books: start.map((book) => ({ ...through(book, say), key: book.key, size: book.size, file: book.file.replace('-EN.pdf', `-${code.toUpperCase()}.pdf`),
    pages: book.pages.map((page) => ({ ...through(page, say), ...(page.help ? { help: page.help.filter((row) => row !== CHILD || page.help?.length !== 3 || numbers.child !== FIND[0]).map(place) } : {}) })) })) };
}
