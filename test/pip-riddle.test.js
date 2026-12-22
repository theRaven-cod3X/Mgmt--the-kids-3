import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../playground/pip-books.html', import.meta.url), 'utf8');

test('the six and seven star pages are optional and the whole shelf works without scripts', () => {
  const [intro, shelf] = page.split('</section>');
  assert.match(intro, /<section id="pip-riddle"[^>]+hidden/);
  assert.match(intro, /href="#book-shelf"/);
  assert.equal((intro.match(/<use href="#little-star"/g) || []).length, 6);
  assert.equal((intro.match(/<use href="#six-stars"/g) || []).length, 2);
  assert.match(intro, /id="extra-star" href="#little-star"/);
  assert.match(shelf, /id="book-shelf"/);
  assert.match(intro, /id="book-picker" hidden/);
  assert.match(intro, /class="book pets" href="books\/Pip-for-Cats-and-Dogs-EN.pdf"/);
  assert.equal((shelf.match(/class="book" href="books\/[^"]+\.pdf"/g) || []).length, 32);
  assert.equal((shelf.match(/class="book edition" href="books\/[^"]+\.pdf"/g) || []).length, 2 + 34 + 33, 'the other books open from plain lists');
  assert.equal((shelf.match(/<details class="more-books">/g) || []).length, 2);
  assert.match(shelf, /<span lang="en">English<\/span>/);
});

test('all editions are available before playing and the puzzle follows the language picker', async t => {
  class Element extends EventTarget {
    dataset = {};
    setAttribute(key, value) { this[key] = value; }
  }
  class Option { constructor(text, value) { this.text = text; this.value = value; } }
  const links = [...page.matchAll(/<a class="book" href="([^"]+)"[^>]*>.*?<span lang="([^"]+)"(?: dir="(\w+)")?>([^<]+)/g)]
    .map(([, href, lang, dir, textContent]) => Object.assign(new Element(), {
      href, querySelector: () => Object.assign(new Element(), { lang, dir, textContent }),
    }));
  const buttons = [...page.matchAll(/<button[^>]+aria-pressed="false">(&gt;|&lt;|=)<\/button>/g)]
    .map(([, sign]) => Object.assign(new Element(), { textContent: sign.replace('&gt;', '>').replace('&lt;', '<') }));
  const puzzle = { hidden: true, querySelectorAll: () => buttons, classList: { toggle() {} } };
  const hint = {}, sign = {}, download = new Element(), language = new Element(), options = new Map();
  language.add = option => options.set(option.value, option);
  Object.defineProperty(language, 'selectedOptions', { get: () => [options.get(language.value)] });
  const picker = { hidden: true, querySelector: selector => selector === 'select' ? language : download };
  const result = new Element();
  const book = { hidden: true, querySelector: () => result };
  const ids = { 'book-picker': picker, 'pip-riddle': puzzle, 'riddle-sign': sign, 'riddle-hint': hint, 'riddle-book': book };
  const document = { documentElement: { lang: 'en' }, getElementById: id => ids[id], querySelectorAll: () => links };
  const mocks = { document, HTMLElement: Element, HTMLAnchorElement: Element, Option };
  Object.assign(globalThis, mocks);
  t.after(() => { for (const key of Object.keys(mocks)) delete globalThis[key]; });
  await import('../playground/pip-riddle.js');

  assert.equal(picker.hidden, false);
  assert.equal(download.href, 'books/The-Little-Book-of-Pip-EN.pdf');
  assert.equal(options.size, 32);
  assert.equal(puzzle.hidden, false);
  language.value = 'sk';
  language.dispatchEvent(new Event('change'));
  assert.equal(download.href, 'books/Mala-knizka-o-Pipovi-SK.pdf');
  for (const button of [buttons[0], buttons[2]]) {
    button.dispatchEvent(new Event('click'));
    assert.equal(book.hidden, true);
    assert.equal(download.href, 'books/Mala-knizka-o-Pipovi-SK.pdf');
    assert.ok(hint.textContent);
  }
  buttons[1].dispatchEvent(new Event('click'));
  assert.equal(sign.textContent, '<');
  assert.deepEqual(buttons.map(b => b['aria-pressed']), ['false', 'true', 'false']);
  assert.equal(book.hidden, false);
  assert.equal(result.href, download.href);
  for (const link of links) {
    const label = link.querySelector();
    language.value = label.lang;
    language.dispatchEvent(new Event('change'));
    assert.equal(download.href, link.href);
    assert.equal(result.href, link.href);
    assert.ok(result.textContent.includes(label.textContent));
    assert.equal(language.lang, label.lang);
    assert.equal(language.dir, label.dir || 'ltr');
  }
});
