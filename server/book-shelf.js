// Approved editions stay outside the web root. No private filename, digest or reader goes in an API record.
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { open, realpath } from 'node:fs/promises';
import path from 'node:path';
import { BOOKS, CURRENT_BOOKS, LANGUAGES, bookFingerprints } from '../public/config.js';
import { PIP_EDITIONS } from './pip-editions.js';

// This comparison is public. It can never act as an invitation for a private title.
export const PIP_PUZZLE = '6<7';
// These are answers to visible riddles, never passwords. A numbered quiz can only open
// an independently cleared reader PDF, with the matching operator opt-in for that book.
/** @param {string} key */
export function readerAnswer(key) {
  if (key === 'maya') return String(2 * 5 * 9);
  if (key === 'maya-2') return String(252 / 9);
  if (key === 'tayo') return String(512 / 8);
  return '';
}
/** Pip's own open books: for everyone, opened by one small riddle. A book for 18 and over is not among them. */
export const PIP_BOOKS = Object.freeze(CURRENT_BOOKS.filter((b) => b.shelf === 'children' && !b.adult).map((b) => b.key));
/** The one the riddle opens when nobody chose a book, and the only one it can ask an NFT of. */
export const PIP_QUIZ_BOOK = 'pip-christmas';
const privateTitles = new Set(['maya', 'maya-2', 'tayo']);
// Only configured two-letter reading languages. The animal voices are presentation choices.
const locales = new Set(Object.keys(LANGUAGES).filter(code => code !== 'en' && /^[a-z]{2}$/.test(code)));
/** @param {string} key */
export const needsEdition = (key) => privateTitles.has(key);
/** These open only with a code of their own, never with one for any book. @param {string} key */
export const needsOwnCode = (key) => needsEdition(key) || BOOKS.some((b) => b.key === key && b.adult);

const flags = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;
const limit = 32 * 1024 * 1024;
const discoveryLimit = 128 * 1024 * 1024;
const invalid = /** @type {const} */ ({ problem: 'fingerprint' });
const absent = /** @type {const} */ ({ problem: 'missing' });

/** Read only the size checked on this handle. @param {import('node:fs/promises').FileHandle} handle @param {number} size */
async function exactBytes(handle, size) {
  const bytes = Buffer.alloc(size);
  let at = 0;
  while (at < size) {
    const { bytesRead } = await handle.read(bytes, at, size - at, at);
    if (!bytesRead) return null;
    at += bytesRead;
  }
  return (await handle.stat()).size === size ? bytes : null;
}

/** One bad entry closes the private set. This manifest is never copied into the public catalogue.
 * @param {string} root @returns {Promise<{pins: Map<string, Map<string, string>>, quiz: Set<string>} | null>} */
async function approvals(root) {
  const handle = await open(path.join(root, 'book-editions.json'), flags);
  try {
    const s = await handle.stat();
    if (!s.isFile() || s.nlink !== 1 || s.size > 16 * 1024 || (s.mode & 0o007)) return null;
    const bytes = await exactBytes(handle, s.size);
    if (!bytes) return null;
    const doc = JSON.parse(bytes.toString('utf8'));
    if (!doc || doc.version !== 1 || Object.keys(doc).some(k => !['version', 'approved', 'quiz', 'translations'].includes(k)) ||
        (doc.translations === undefined && s.size > 4096) || !doc.approved ||
        Array.isArray(doc.approved) || typeof doc.approved !== 'object') return null;
    /** @type {Map<string, Map<string, string>>} */
    const pins = new Map();
    const seen = new Set(BOOKS.flatMap(bookFingerprints));
    for (const [key, pin] of Object.entries(doc.approved)) {
      if (!privateTitles.has(key) || typeof pin !== 'string' || !/^[0-9a-f]{64}$/.test(pin) || seen.has(pin)) return null;
      pins.set(key, new Map([['en', pin]]));
      seen.add(pin);
    }
    const translations = doc.translations === undefined ? {} : doc.translations;
    if (!translations || Array.isArray(translations) || typeof translations !== 'object') return null;
    for (const [key, editions] of Object.entries(translations)) {
      const book = pins.get(key);
      if (!book || !editions || Array.isArray(editions) || typeof editions !== 'object') return null;
      for (const [language, pin] of Object.entries(editions)) {
        if (!locales.has(language) || typeof pin !== 'string' || !/^[0-9a-f]{64}$/.test(pin) || seen.has(pin)) return null;
        book.set(language, pin);
        seen.add(pin);
      }
    }
    const titles = doc.quiz === undefined ? [] : doc.quiz;
    if (!Array.isArray(titles) || titles.some((key) => !pins.has(key)) || new Set(titles).size !== titles.length) return null;
    return { pins, quiz: new Set(titles) };
  } finally { await handle.close(); }
}

/** @typedef {{ problem: 'missing' | 'fingerprint' } | { bytes: Buffer }} CheckedBook */
/**
 * Only a catalogue key can name a file. Validate the very bytes sent, even after an earlier unlock.
 * A private approval is pinned when the shelf opens. Withdrawal takes effect without a restart.
 * @param {string | null} folder
 * @param {{ books?: readonly import('../public/config.js').Book[], editions?: typeof PIP_EDITIONS }} [catalogue] for tests: other fingerprints
 */
export function createBookShelf(folder, { books = CURRENT_BOOKS, editions = PIP_EDITIONS } = {}) {
  const root = folder && path.isAbsolute(folder) ? path.resolve(folder) : null;
  const approved = root ? realpath(root).then(p => p === root ? approvals(root) : null).catch(() => null) : null;
  // Only metadata for availability checks. Never cache the PDF or a reader's choices.
  /** @type {Map<string, string>} */
  const checked = new Map();

  /** Quiz releases apply to English alone. New approvals require a restart, withdrawals do not.
   * @param {string} key @param {boolean} quiz @returns {Promise<Map<string, string> | null>} */
  async function permitted(key, quiz) {
    const book = books.find((b) => b.key === key);
    // A code or a riddle never reads a book for 18 and over: that takes a sign-in (server/adult-books.js).
    if (!root || !book || book.adult) return null;
    try {
      if (await realpath(root) !== root) return null;
      if (!privateTitles.has(key)) {
        if (!book.sha256) return null;
        // Pip's own books also open in every published language whose approved copy is in the folder.
        const pins = new Map([['en', book.sha256]]);
        for (const [language, [, pin]] of Object.entries(editions[key] || {})) pins.set(language, pin);
        return pins;
      }
      const initial = await approved;
      const original = initial?.pins.get(key);
      const english = original?.get('en');
      if (!initial || !original || !english) return null;
      const current = await approvals(root);
      const live = current?.pins.get(key);
      if (!live || live.get('en') !== english || (quiz && !(initial.quiz.has(key) && current?.quiz.has(key)))) return null;
      const pins = new Map([['en', english]]);
      if (!quiz) {
        for (const [language, pin] of original) {
          if (language !== 'en' && live.get(language) === pin) pins.set(language, pin);
        }
      }
      return pins;
    } catch { return null; }
  }

  /** A pin must exist for this exact catalogue key and language before building a filename.
   * @param {string} key @param {Map<string, string> | null} pins @param {string} language
   * @param {boolean} availability @param {{left: number}} [budget] @returns {Promise<CheckedBook>} */
  async function inspect(key, pins, language, availability, budget) {
    const pin = pins?.get(language);
    if (!root || !pin) return absent;
    const name = language === 'en' ? key : key + '.' + language;
    try {
      const handle = await open(path.join(root, name + '.pdf'), flags);
      try {
        const s = await handle.stat({ bigint: true });
        if (!s.isFile() || s.nlink !== 1n || s.size > limit || s.size < 10n ||
            (privateTitles.has(key) && (s.mode & 0o007n))) return invalid;
        if (budget) {
          budget.left -= Number(s.size);
          if (budget.left < 0) return absent;
        }
        const stamp = [s.dev, s.ino, s.ctimeNs, s.mtimeNs, s.size].join('/');
        if (availability && checked.get(name) === stamp) return { bytes: Buffer.alloc(0) };
        const bytes = await exactBytes(handle, Number(s.size));
        if (!bytes || bytes.subarray(0, 5).toString('latin1') !== '%PDF-' ||
            createHash('sha256').update(bytes).digest('hex') !== pin) return invalid;
        checked.set(name, stamp);
        return { bytes: availability ? Buffer.alloc(0) : bytes };
      } finally { await handle.close(); }
    } catch { return absent; }
  }

  return {
    /** @param {string} key */
    async read(key, quiz = false, language = 'en') {
      const pins = await permitted(key, quiz);
      if (!pins?.has(language)) return absent;
      if (language !== 'en') {
        const english = await inspect(key, pins, 'en', true);
        if ('problem' in english) return english;
      }
      return inspect(key, pins, language, false);
    },
    /** Verify only this invitation's approved translations, one at a time. No public inventory.
     * @param {string} key @returns {Promise<{readable: boolean, languages?: string[]}>} */
    async unlock(key, quiz = false) {
      const pins = await permitted(key, quiz);
      if (!pins || 'problem' in await inspect(key, pins, 'en', true)) return { readable: false };
      const languages = ['en'];
      const budget = { left: discoveryLimit };
      for (const language of pins.keys()) {
        if (language === 'en') continue;
        if ('bytes' in await inspect(key, pins, language, true, budget)) languages.push(language);
        if (budget.left < 0) break;
      }
      return languages.length > 1 ? { readable: true, languages } : { readable: true };
    },
    /** @param {string} key */
    ready: async (key, quiz = false) => 'bytes' in await inspect(key, await permitted(key, quiz), 'en', true),
  };
}
