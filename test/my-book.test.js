// "Make a little book" on Pip's books page: the story is put together from sentences written in advance, and nothing is kept or sent.
// What it looks like, and how it prints on one sheet, is checked in a browser by scripts/check-my-book.cjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ANIMALS } from '../playground/animals.js';
import { ENDINGS, FRIENDS, PLACES, story } from '../playground/my-book.js';

const read = (/** @type {string} */ file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const friends = /** @type {(keyof typeof FRIENDS)[]} */ (Object.keys(FRIENDS)), places = /** @type {(keyof typeof PLACES)[]} */ (Object.keys(PLACES)), endings = /** @type {(keyof typeof ENDINGS)[]} */ (Object.keys(ENDINGS));

test('every choice makes a whole book of eight pages, and every sentence is translated', () => {
  const german = JSON.parse(read('scripts/page-words/de.json')), books = new Set();
  for (const friend of friends) for (const place of places) for (const ending of endings) {
    const pages = story(friend, place, ending);
    assert.equal(pages.length, 8);
    for (const words of pages) assert.ok(words && german[words], words);
    books.add(pages.join());
  }
  assert.equal(books.size, 6 * 4 * 3);
  for (const friend of friends) assert.ok(ANIMALS.some((one) => one.key === friend), friend);
});

test('the book frightens nobody, sells nothing and asks nothing of the child', () => {
  const words = friends.flatMap((friend) => places.flatMap((place) => endings.flatMap((ending) => story(friend, place, ending)))).join(' ');
  assert.doesNotMatch(words, /die|dead|kill|blood|monster|buy|shop|your name|how old/i);
  const script = read('playground/my-book.js');
  assert.doesNotMatch(script, /localStorage|sessionStorage|indexedDB|fetch\(|sendBeacon|XMLHttpRequest|document\.cookie|<input|<textarea/);
  const page = read('playground/pip-books.html');
  assert.match(page, /<section id="my-book"[^>]* hidden>/);
  assert.match(page, /<a href="#my-book" id="my-book-tab" hidden>/);
  assert.ok(page.indexOf('src="my-book.js"') < page.indexOf('src="shell.js"'), 'the tab is there before the shell reads the row of tabs');
});
