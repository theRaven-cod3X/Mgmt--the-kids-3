import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isAdultBookFile } from '../server/adult-books.js';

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
  for (const id of ['ai-books', 'pet-books']) assert.equal(list(id).length, 34, id);
  for (const book of ['dreams', 'weather', 'map', 'still']) assert.equal(list('book-' + book).length, 34, book);
  for (const id of ['book-roof', 'book-grown', 'book-heart', 'little-books']) assert.equal(list(id), null, id + ' has no open file');
  for (const [book, id] of [['little', 'whole-book'], ['ai', 'ai-books'], ['pets', 'pet-books'], ['dreams', 'book-dreams'], ['heart', 'book-heart']]) {
    assert.ok(page.includes(`href="#${id}" data-book="${book}"`), 'a cover leads to its list without a script');
  }
});

test('a book for 18 and over has no file here: a grown-up is shown the way through Mars', () => {
  assert.deepEqual([...page.matchAll(/data-book="(\w+)" data-adult>/g)].map((m) => m[1]), ['roof', 'grown', 'heart', 'little']);
  for (const name of page.matchAll(/books\/([^"]+\.pdf)/g)) assert.equal(isAdultBookFile(name[1]), false, name[1]);
  const note = 'For readers aged 18 and over. A grown-up signs in to read this book. The way there is through Mars.';
  for (const id of ['book-roof', 'book-grown', 'book-heart', 'whole-book']) {
    const part = page.slice(page.indexOf(`id="${id}"`), page.indexOf('</details>', page.indexOf(`id="${id}"`)));
    assert.ok(part.includes(note), id);
    assert.deepEqual([...part.matchAll(/href="([^"]+)"/g)].map((m) => m[1]), ['https://malign.io/#adults-books'], id);
    assert.equal(part.match(/<a class="book(?: edition)?">(?:<span class="cover [^>]+><\/span>)?<b>/g).length, 34, id + ' still names its languages');
  }
  assert.ok(script.includes(note) && script.includes("const THROUGH_MARS = 'https://malign.io/#adults-books'"));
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

test('the older the reader, the more books, and the pages about death only where a grown-up looks', () => {
  assert.deepEqual([...page.matchAll(/<a href="#age-(\d+)" data-age="\1"/g)].map((m) => m[1]), ['3', '6', '9', '13', '18', '25', '65']);
  const shelf = page.slice(page.indexOf('class="book-trio"'), page.indexOf('</ul>', page.indexOf('class="book-trio"')));
  const books = [...shelf.matchAll(/data-from="(\d+)"><a href="#[\w-]+" data-book="(\w+)"/g)].map((m) => ({ from: Number(m[1]), book: m[2] })).sort((a, b) => b.from - a.from);
  const at = (age) => books.filter((b) => b.from <= age).map((b) => b.book);
  assert.deepEqual(at(3), ['dreams', 'ai']);
  assert.deepEqual(at(6), ['weather', 'pets', ...at(3)]);
  assert.deepEqual(at(9), ['map', ...at(6)]);
  assert.deepEqual(at(13), ['still', ...at(9)]);
  assert.deepEqual(at(18), ['roof', 'grown', 'little', ...at(13)]);
  assert.deepEqual(at(25), at(18), 'young adults are grown-ups: they may read all that Adults read');
  for (const [age, book, from] of [['18', 'roof', 18], ['25', 'grown', 18], ['65', 'heart', 65]]) assert.ok(page.includes(`<li id="age-${age}" data-from="${from}"><a href="#book-${book}"`), 'each has a book of its own');
  assert.deepEqual(at(65), ['heart', ...at(18)]);
});

/** The books for 18 and over are here too only where ADULT_BOOKS_SOURCE names the private folder with their words. */
const { AGE_BOOKS, OPEN_BOOKS, PRIVATE } = await import('../tools/library/age-books/books.mjs');

test('no word of a book for 18 and over is in this public repository', () => {
  assert.deepEqual(OPEN_BOOKS.map((b) => b.key), ['dreams', 'weather', 'map', 'still']);
  assert.equal(OPEN_BOOKS.some((b) => isAdultBookFile(b.file)), false);
  if (!PRIVATE) assert.equal(AGE_BOOKS.length, 4);
  else for (const book of AGE_BOOKS.slice(4)) assert.ok(isAdultBookFile(book.file), book.file);
});

test('every age book has an edition in each of the 32 languages, with nothing left in English', async () => {
  const { booksIn, codes, sentences } = await import('../tools/library/age-books/languages.mjs');
  assert.equal(codes().length, 31);
  const open = new Set(OPEN_BOOKS.map((b) => b.key).concat('frame'));
  const all = [...sentences()].filter(([, book]) => open.has(book)).map(([text]) => text);
  for (const code of ['en', ...codes()]) {
    const { books } = booksIn(code);
    assert.equal(books.length, AGE_BOOKS.length);
    for (const book of books) assert.ok((isAdultBookFile(book.file) || page.includes(`href="books/${book.file}"`)) && page.includes(`<small>${book.title}</small>`), book.file);
    if (code === 'en') continue;
    const { words, numbers } = JSON.parse(readFileSync(new URL(`../tools/library/age-books/words/${code}.json`, import.meta.url), 'utf8'));
    assert.deepEqual(Object.keys(words).sort(), [...all].sort(), code + ' says what the open English books say, no more and no less');
    for (const [english, said] of Object.entries(words)) {
      for (const mark of ['{help}', '{child}', '{danger}', '**', 'findahelpline.com']) assert.equal(said.split(mark).length, english.split(mark).length, `${code}: ${english}`);
      assert.doesNotMatch(said, /[—<>]/, `${code}: ${english}`);
    }
    assert.match(numbers.danger, /^[\d۰-۹]{3}( \/ \d{3})?$/, code);
    assert.match(numbers.child, /^([\d۰-۹][\d۰-۹ -]+|findahelpline\.com)$/, code);
  }
});

test('the cat and dog editions meow and woof, but help stays readable', async () => {
  const { booksIn, forPeople } = await import('../tools/library/age-books/languages.mjs');
  for (const [code, sound] of [['cat', 'meow'], ['dog', 'woof']]) {
    const { books } = booksIn(code);
    assert.equal(books.length, AGE_BOOKS.length);
    books.forEach((book, b) => {
      assert.ok((isAdultBookFile(book.file) || page.includes(`href="books/${book.file}" data-tip="Download the ${code.toUpperCase()} book (PDF, ${book.pages.length + 1} pages)"`)) && page.includes(`<small>${book.title}</small>`), book.file);
      book.pages.forEach((p, i) => {
        const english = AGE_BOOKS[b].pages[i];
        if (forPeople(english, i)) assert.deepEqual(p, english);
        else for (const word of `${p.title ?? ''} ${(p.text ?? []).join(' ')}`.match(/\p{L}+/gu) ?? []) assert.ok(word.toLowerCase() === sound || word === 'help', `${book.file}: ${word}`);
      });
      if (book.key !== 'dreams') assert.ok(book.pages.some((p, i) => i && forPeople(p, i)), `${book.file} keeps its help page`);
    });
  }
});

test('the age books take one road, and the two for young children say nothing about death', async () => {
  const words = (book, pages = book.pages) => pages.map(({ art, scene, ...said }) => JSON.stringify(said).replace(/<svg.*?<\/svg>/g, '')).join('\n');
  for (const book of AGE_BOOKS) {
    assert.ok(isAdultBookFile(book.file) || page.includes(`href="books/${book.file}" data-tip="Download the EN book (PDF, ${book.pages.length + 1} pages)"`), book.file);
    assert.match(script, new RegExp(`${book.key}: { list: '#book-${book.key} \\.book', about: '[^']* ${book.pages.length + 1} pages\\.'`), book.key);
    const road = book.pages.map((p) => p.part).filter(Boolean);
    assert.deepEqual(road, [...road].sort((a, b) => a - b), 'the parts come in order');
    assert.equal(new Set(road).size, 4);
    assert.doesNotMatch(words(book), /\b(coins?|wallets?|tokens?|NFTs?|buy)\b/i, book.key);
  }
  for (const book of AGE_BOOKS.slice(0, 2)) {
    // The first page is for the grown-up, and says where that question is answered.
    assert.doesNotMatch(words(book, book.pages.slice(1)), /\b(die[sd]?|dead|death|dying|funeral)\b/i, book.key);
  }
  for (const key of ['map', 'still']) assert.match(words(AGE_BOOKS.find((b) => b.key === key)), /116 111.*112/s, key);
  // A book that opens only after a sign-in never says that it needs none.
  for (const book of AGE_BOOKS.filter((b) => isAdultBookFile(b.file))) assert.doesNotMatch(words(book), /sign-up|Share it|Free for everyone/i, book.key);
  for (const book of AGE_BOOKS.filter((b) => isAdultBookFile(b.file))) assert.match(words(book), /116 1(11|23).*112/s, book.key);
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
