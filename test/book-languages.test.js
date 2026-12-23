// Pip's three books in their published languages: the list the game reads, and what the shelf hands over.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createBookShelf, PIP_BOOKS } from '../server/book-shelf.js';
import { PIP_EDITIONS } from '../server/pip-editions.js';
import { BOOKS } from '../public/config.js';

const ROOT = new URL('../', import.meta.url);
/** @param {Buffer} bytes */
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const pdf = (/** @type {string} */ text) => Buffer.from('%PDF-1.4\n' + text + '\n');

test('the list holds each of the three books in 31 more languages, exactly as published', () => {
  const published = JSON.parse(readFileSync(new URL('tools/library/published.json', ROOT), 'utf8'));
  const page = readFileSync(new URL('playground/pip-books.html', ROOT), 'utf8');
  assert.deepEqual(Object.keys(PIP_EDITIONS), ['pip-little', 'pip-christmas', 'pip-pets']);
  const used = new Set();
  for (const [key, section] of [['pip-little', 'little-books'], ['pip-christmas', 'ai-books'], ['pip-pets', 'pet-books']]) {
    assert.ok(PIP_BOOKS.includes(key), key);
    const from = page.indexOf(`id="${section}"`);
    const shelf = [...page.slice(from, page.indexOf('</ul>', from)).matchAll(/href="books\/([^"]+)-([A-Z]+)\.pdf"/g)]
      .filter((m) => !['EN', 'CAT', 'DOG'].includes(m[2])).map((m) => [m[2].toLowerCase(), `${m[1]}-${m[2]}.pdf`]);
    assert.equal(shelf.length, 31, key);
    assert.deepEqual(Object.entries(PIP_EDITIONS[key]).map(([language, [file]]) => [language, file]).sort(), shelf.sort(), key);
    for (const [language, [file, pin]] of Object.entries(PIP_EDITIONS[key])) {
      assert.match(language, /^[a-z]{2}$/);
      assert.equal(published[file], pin, file);
      assert.ok(!used.has(pin), file);
      used.add(pin);
    }
    const english = Object.keys(published).find((name) => published[name] === BOOKS.find((b) => b.key === key)?.sha256);
    assert.match(english || '', /-EN\.pdf$/, 'English is the catalogue’s own edition');
  }
  assert.equal(used.size, 93);
});

test('the shelf offers a translation only when its approved copy and the English one are both there', async () => {
  const dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'shelf-')));
  try {
    const english = pdf('english'), german = pdf('deutsch'), french = pdf('français');
    const books = [{ key: 'pip-little', title: 'The Little Book of Pip', shelf: /** @type {const} */ ('children'), sha256: sha(english) },
      { key: 'pip-omega', title: 'Pip Omega', shelf: /** @type {const} */ ('children'), sha256: sha(english) }];
    const editions = { 'pip-little': { de: ['Das-kleine-Buch-DE.pdf', sha(german)], fr: ['Le-petit-livre-FR.pdf', sha(french)],
      sk: ['Mala-knizka-SK.pdf', sha(pdf('slovensky'))] } };
    writeFileSync(path.join(dir, 'pip-little.de.pdf'), german);
    writeFileSync(path.join(dir, 'pip-little.fr.pdf'), pdf('another file'));
    writeFileSync(path.join(dir, 'pip-little.it.pdf'), pdf('nobody approved this'));
    const shelf = createBookShelf(dir, { books, editions });
    assert.deepEqual(await shelf.unlock('pip-little', true), { readable: false }, 'no English copy, so nothing opens');
    assert.deepEqual(await shelf.read('pip-little', true, 'de'), { problem: 'missing' });

    writeFileSync(path.join(dir, 'pip-little.pdf'), english);
    assert.deepEqual(await shelf.unlock('pip-little', true), { readable: true, languages: ['en', 'de'] });
    assert.deepEqual(await shelf.unlock('pip-little'), { readable: true, languages: ['en', 'de'] }, 'the same with a code');
    const read = await shelf.read('pip-little', true, 'de');
    assert.ok('bytes' in read && read.bytes.equals(german));
    assert.deepEqual(await shelf.read('pip-little', true, 'fr'), { problem: 'fingerprint' }, 'a copy that is not the approved one is held back');
    assert.deepEqual(await shelf.read('pip-little', true, 'sk'), { problem: 'missing' }, 'approved, not copied yet');
    for (const language of ['it', 'cat', '../pip-little', '']) assert.deepEqual(await shelf.read('pip-little', true, language), { problem: 'missing' }, language);

    writeFileSync(path.join(dir, 'pip-omega.pdf'), english);
    writeFileSync(path.join(dir, 'pip-omega.de.pdf'), german);
    assert.deepEqual(await shelf.unlock('pip-omega', true), { readable: true }, 'a book without published translations stays English');
    assert.deepEqual(await shelf.read('pip-omega', true, 'de'), { problem: 'missing' });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
