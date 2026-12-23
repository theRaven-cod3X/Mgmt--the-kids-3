import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../playground/pip-books.html', import.meta.url), 'utf8');
const script = readFileSync(new URL('../playground/pip-riddle.js', import.meta.url), 'utf8');
const { CHAPTERS, PAGES } = await import('../playground/pip-riddle.js');

test('the whole shelf works without scripts, and what needs one stays hidden until it runs', () => {
  assert.match(page, /id="book-picker" hidden/);
  assert.match(page, /<section id="pip-play"[^>]+hidden/);
  const list = (id) => {
    const from = page.indexOf(`id="${id}"`);
    assert.ok(from > 0, id);
    return page.slice(from, page.indexOf('</ul>', from)).match(/class="book[^"]*" href="books\/[^"]+\.pdf"/g);
  };
  for (const id of ['little-books', 'ai-books', 'pet-books']) assert.equal(list(id).length, 34, id);
  for (const [book, id] of [['little', 'whole-book'], ['ai', 'ai-books'], ['pets', 'pet-books'], ['dreams', 'age-books']]) {
    assert.ok(page.includes(`href="#${id}" data-book="${book}"`), 'a cover leads to its list without a script');
  }
});

test('two short pages from each chapter for young children, none about death', () => {
  assert.equal(PAGES.length, 12);
  assert.deepEqual(PAGES.map((p) => p.chapter), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  assert.equal(CHAPTERS.length, 6);
  for (const { ask, answers } of PAGES) {
    assert.ok(answers.length >= 2 && answers.length <= 4, ask);
    assert.ok(answers.some((a) => a.right), ask + ' can be answered');
    for (const text of [ask, ...answers.flatMap((a) => [a.label, a.say])]) {
      assert.ok(text.split(/\s+/).length <= 35, text);
      for (const sentence of text.split(/[.!?…]+\s/)) assert.ok(sentence.split(/\s+/).length <= 15, sentence);
      assert.doesNotMatch(text, /\b(wrong!|lost|score|points|died?|death|coins?|wallets?|money|buy)\b/i, text);
    }
  }
});

test('every age has its own book first, and the pages about death only where a grown-up looks', () => {
  assert.deepEqual([...page.matchAll(/<a href="#age-(\d+)" data-age="\1"/g)].map((m) => m[1]), ['3', '6', '9', '13', '18', '65']);
  const shelf = page.slice(page.indexOf('class="book-trio"'), page.indexOf('</ul>', page.indexOf('class="book-trio"')));
  const books = [...shelf.matchAll(/data-ages="([\d ]+)"><a href="#[\w-]+" data-book="(\w+)"/g)].map((m) => ({ ages: m[1].split(' '), book: m[2] }));
  const at = (age) => books.filter((b) => b.ages.includes(age)).map((b) => b.book);
  assert.deepEqual(at('3'), ['dreams', 'ai']);
  assert.deepEqual(at('6'), ['weather', 'ai', 'pets']);
  assert.deepEqual(at('9'), ['map', 'pets']);
  assert.deepEqual(at('13'), ['still']);
  assert.deepEqual(at('18'), ['grown', 'little']);
  assert.deepEqual(at('65'), ['heart', 'little']);
});

test('the age books take one road, and the two for young children say nothing about death', async () => {
  const { AGE_BOOKS } = await import('../tools/library/age-books/books.mjs');
  const words = (book, pages = book.pages) => pages.map(({ art, scene, ...said }) => JSON.stringify(said).replace(/<svg.*?<\/svg>/g, '')).join('\n');
  for (const [i, book] of AGE_BOOKS.entries()) {
    assert.ok(page.includes(`href="books/${book.file}" data-tip="Download the EN book (PDF, ${book.pages.length + 1} pages)"`), book.file);
    assert.match(script, new RegExp(`nth-child\\(${i + 1}\\) \\.book', about: '[^']* ${book.pages.length + 1} pages\\.'`), book.key);
    const road = book.pages.map((p) => p.part).filter(Boolean);
    assert.deepEqual(road, [...road].sort((a, b) => a - b), 'the parts come in order');
    assert.equal(new Set(road).size, 4);
    assert.doesNotMatch(words(book), /\b(coins?|wallets?|tokens?|NFTs?|buy)\b/i, book.key);
  }
  for (const book of AGE_BOOKS.slice(0, 2)) {
    // The first page is for the grown-up, and says where that question is answered.
    assert.doesNotMatch(words(book, book.pages.slice(1)), /\b(die[sd]?|dead|death|dying|funeral)\b/i, book.key);
  }
  for (const key of ['map', 'still', 'grown']) assert.match(words(AGE_BOOKS.find((b) => b.key === key)), /116 111.*112/s, key);
  assert.match(words(AGE_BOOKS.find((b) => b.key === 'heart')), /116 123.*112/s);
});

test('the counted pictures show what the answers say', () => {
  const many = (scene, id) => scene.split(`#${id}"`).length - 1;
  const count = PAGES.find((p) => p.ask.startsWith('Count the Pips'));
  assert.deepEqual([many(count.scene, 'book-pip'), many(count.scene, 'book-star')], [4, 6]);
  const signs = PAGES.find((p) => p.ask.includes('Which sign fits'));
  assert.equal(many(signs.scene, 'book-star'), 6 + 7);
  assert.deepEqual(signs.answers.filter((a) => a.right).map((a) => a.pic), ['<']);
  const cells = PAGES.find((p) => p.ask.startsWith('An empty square'));
  assert.equal(cells.scene.split('#7CCB1E').length - 1, 3);
});

test('the pages keep nothing, send nothing and read only with a voice on the device', () => {
  assert.doesNotMatch(script, /localStorage|sessionStorage|cookie|fetch\(|sendBeacon|XMLHttpRequest/);
  assert.match(script, /v\.localService/);
  assert.doesNotMatch(page, /<[^>]+ style="/, 'the site allows no inline styles');
});
