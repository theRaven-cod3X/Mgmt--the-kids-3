// The free bookshop (malign.shop): the same downloads as the books page on malign.me, and giving, for adults only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FUNDING, STORE_URL } from '../public/config.js';

const read = (/** @type {string} */ file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
/** One plain value or function out of a page's script, which cannot be loaded without its page. @param {string} source @param {string} name */
const part = (source, name) => new Function('return ' + source.match(new RegExp(`export const ${name} = ([\\s\\S]*?);\\n(?=[\\n/e])`))?.[1])();

test('the shop offers exactly the open downloads of the books page, under their old addresses', () => {
  const shop = read('playground/shop.js'), page = read('playground/pip-books.html');
  const books = part(shop, 'FREE_BOOKS'), tongues = part(shop, 'TONGUES');
  const address = new Function('FREE_BOOKS', shop.match(/export (function bookAddress[\s\S]*?\n})/)?.[1] + '; return bookAddress;')(books);
  const offered = [];
  for (const [key, { titles }] of Object.entries(books)) {
    assert.deepEqual(Object.keys(titles), Object.keys(tongues), key);
    for (const [code, title] of Object.entries(titles)) {
      const url = address(key, code);
      assert.ok(url.startsWith('https://malign.me/books/'), url);
      const file = url.slice('https://malign.me/'.length);
      const at = page.indexOf(`href="${file}"`);
      assert.ok(at > 0, file);
      assert.ok(page.slice(at, page.indexOf('</a>', at)).includes(`<small>${title}</small>`), title);
      offered.push(file.slice('books/'.length));
    }
  }
  assert.deepEqual(offered.sort(), Object.keys(JSON.parse(read('tools/library/published.json'))).sort());
  const covers = [...read('playground/shop.html').matchAll(/<li><a href="https:\/\/malign\.me\/pip-books\.html#([\w-]+)" data-book="(\w+)"/g)];
  assert.deepEqual(covers.map((m) => m[2]), Object.keys(books));
  for (const [, id] of covers) assert.ok(page.includes(`id="${id}"`), id);
});

test('giving is for the grown-ups’ bookshop alone, and closed without an address', () => {
  const script = read('shop-adults/catalogue.js'), page = read('shop-adults/catalogue.html');
  assert.equal(script.match(/GIVING_URL = '([^']*)'/)?.[1], STORE_URL, 'the game and the bookshop open together');
  assert.deepEqual(part(script, 'FUNDING'), FUNDING);
  const safe = part(script, 'givingAddress');
  for (const bad of ['', 'http://give.example/', 'javascript:alert(1)', 'https://a:b@give.example/', 'give.example']) assert.equal(safe(bad), '', bad);
  assert.equal(safe('https://give.example/pip'), 'https://give.example/pip');
  assert.match(page, /<div id="give-open" hidden>/);
  assert.match(page, /<a class="go-on" id="give-link" rel="noopener noreferrer" hidden>/);
  for (const file of ['shop.html', 'shop.js', 'ideas.html', 'ideas.js', 'pip-books.html']) assert.doesNotMatch(read('playground/' + file), /GIVING_URL|giving page|Give something|donat/i, file);
});
