// Approved editions stay outside the web root. No private filename, digest or reader goes in an API record.
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { open, realpath } from 'node:fs/promises';
import path from 'node:path';
import { BOOKS } from '../public/config.js';

// This comparison is public. It can never act as an invitation for a private title.
export const PIP_PUZZLE = '6<7';
// These are answers to visible riddles, never passwords. A numbered quiz can only open
// an independently cleared reader PDF, with the matching operator opt-in for that book.
/** @param {string} key */
export function readerAnswer(key) {
  if (key === 'maya') return String((259 / 7) ** 2);
  if (key === 'maya-2') return String(252 / 6);
  if (key === 'tayo') return String(512 / 8);
  return '';
}
const privateTitles = new Set(['maya', 'maya-2', 'tayo']);
/** @param {string} key */
export const needsEdition = (key) => key === 'pip-little' || privateTitles.has(key);

const flags = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;
const limit = 32 * 1024 * 1024;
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
 * @param {string} root @returns {Promise<{pins: Map<string, string>, quiz: Set<string>} | null>} */
async function approvals(root) {
  const handle = await open(path.join(root, 'book-editions.json'), flags);
  try {
    const s = await handle.stat();
    if (!s.isFile() || s.nlink !== 1 || s.size > 4096 || (s.mode & 0o007)) return null;
    const bytes = await exactBytes(handle, s.size);
    if (!bytes) return null;
    const doc = JSON.parse(bytes.toString('utf8'));
    if (!doc || doc.version !== 1 || Object.keys(doc).some(k => !['version', 'approved', 'quiz'].includes(k)) || !doc.approved ||
        Array.isArray(doc.approved) || typeof doc.approved !== 'object') return null;
    /** @type {Map<string, string>} */
    const pins = new Map();
    const seen = new Set(BOOKS.map((b) => b.sha256).filter(Boolean));
    for (const [key, pin] of Object.entries(doc.approved)) {
      if (!privateTitles.has(key) || typeof pin !== 'string' || !/^[0-9a-f]{64}$/.test(pin) || seen.has(pin)) return null;
      pins.set(key, pin);
      seen.add(pin);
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
 */
export function createBookShelf(folder) {
  const root = folder && path.isAbsolute(folder) ? path.resolve(folder) : null;
  const approved = root ? realpath(root).then(p => p === root ? approvals(root) : null).catch(() => null) : null;
  // Only metadata for catalogue display. No cached PDF can outlive a withdrawal or a changed file.
  /** @type {Map<string, string>} */
  const checked = new Map();

  /** @param {string} key @param {boolean} catalogue @param {boolean} quiz @returns {Promise<CheckedBook>} */
  async function inspect(key, catalogue, quiz) {
    const book = BOOKS.find((b) => b.key === key);
    if (!root || !book) return absent;
    try {
      if (await realpath(root) !== root) return absent;
      let pin = book.sha256;
      if (privateTitles.has(key)) {
        const initial = await approved;
        pin = initial?.pins.get(key);
        if (!pin) return absent;
        const current = await approvals(root);
        if (!current || current.pins.get(key) !== pin || (quiz && !(initial?.quiz.has(key) && current.quiz.has(key)))) return absent;
      }
      if (!pin) return absent;
      const handle = await open(path.join(root, key + '.pdf'), flags);
      try {
        const s = await handle.stat({ bigint: true });
        if (!s.isFile() || s.nlink !== 1n || s.size > limit || s.size < 10n ||
            (privateTitles.has(key) && (s.mode & 0o007n))) return invalid;
        const stamp = [s.dev, s.ino, s.ctimeNs, s.mtimeNs, s.size].join('/');
        if (catalogue && checked.get(key) === stamp) return { bytes: Buffer.alloc(0) };
        const bytes = await exactBytes(handle, Number(s.size));
        if (!bytes || bytes.subarray(0, 5).toString('latin1') !== '%PDF-' ||
            createHash('sha256').update(bytes).digest('hex') !== pin) return invalid;
        checked.set(key, stamp);
        return { bytes };
      } finally { await handle.close(); }
    } catch { return absent; }
  }

  return {
    /** @param {string} key */
    read: (key, quiz = false) => inspect(key, false, quiz),
    /** @param {string} key */
    ready: async (key, quiz = false) => 'bytes' in await inspect(key, true, quiz),
  };
}
