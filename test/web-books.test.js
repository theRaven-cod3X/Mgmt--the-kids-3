// The community page (apps/web) offers Pip's open books from his own page. Both must name the same files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (/** @type {string} */ path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('the community page and Pip’s own page name the same open books', () => {
  const list = read('apps/web/src/lib/community/pip-books.ts');
  /** @param {string} name */
  const table = (name) => new Map([...(list.match(new RegExp(name + '[^{]*\\{([^}]*)\\}'))?.[1] ?? '').matchAll(/(\w+): '((?:[^'\\]|\\.)*)'/g)].map((m) => [m[1], m[2]]));
  const languages = [...table('const BOOK_LANGUAGES').keys()], files = table('const FILES');
  const names = [...files.values()].flatMap((file) => languages.map((code) => `${file}-${code.toUpperCase()}.pdf`));
  for (const own of [table('const AI'), table('const PETS')]) names.push(...languages.map((code) => `${own.get(code)}-${code.toUpperCase()}.pdf`));
  const offered = [...read('playground/pip-books.html').matchAll(/href="books\/([^"]+\.pdf)"/g)].map((m) => m[1]);
  assert.equal(names.length, 6 * 34);
  assert.deepEqual(names.sort(), [...new Set(offered)].sort());
});
