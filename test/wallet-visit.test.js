import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { adultVisit } from '../public/gate.js';

test('wallet visits require a fresh action even after browser history restores a page', () => {
  const events = new EventTarget();
  const previous = globalThis.window;
  globalThis.window = events;
  try {
    let press, opened = 0, closed = 0;
    const button = { addEventListener(type, fn) { assert.equal(type, 'click'); press = fn; } };
    const visit = adultVisit(button, () => opened++, () => closed++);
    assert.equal(visit(), undefined);
    press({ isTrusted: false });
    assert.equal(visit(), undefined);
    press({ isTrusted: true });
    const first = visit();
    assert.equal(first.aborted, false);
    press({ isTrusted: true });
    assert.equal(opened, 1);
    events.dispatchEvent(new Event('pagehide'));
    events.dispatchEvent(new Event('pageshow'));
    assert.equal(visit(), undefined);
    assert.equal(first.aborted, true);
    assert.equal(closed, 1);
    press({ isTrusted: true });
    assert.notEqual(visit(), first);
    assert.equal(opened, 2);
    const second = visit();
    visit.reset();
    visit.reset();
    assert.equal(second.aborted, true);
    assert.equal(closed, 2);
    assert.equal(visit(), undefined);
    press({ isTrusted: false });
    assert.equal(visit(), undefined);
    press({ isTrusted: true });
    assert.equal(opened, 3);
    assert.notEqual(visit(), second);
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
});

test('direct office and book visits start with no usable wallet or session', () => {
  const read = (file) => readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');
  const html = read('office.html'), office = read('office.js'), books = read('books.js');
  assert.match(html, /id="signin" hidden/);
  assert.match(html, /id="desk" hidden/);
  assert.match(html, /id="age-door"/);
  assert.doesNotMatch(html, /I am 18 or older/, 'the birth-year question is the only one');
  const gate = office.indexOf('adultVisit(adultAnswer,');
  assert.ok(gate > 0);
  for (const action of ["byId('metamask').addEventListener", "byId('keplr').addEventListener", 'sessionStorage.getItem(KEY)']) {
    assert.ok(office.indexOf(action) > gate, action);
  }
  assert.doesNotMatch(office, /location\.hash|localStorage/);
  assert.match(books, /id: 'nft-get'/);
  assert.match(books, /branchToken\(\) \|\| ''/);
  assert.equal(books.match(/nftCard\(signal\)/g).length, 2, 'only the declaration and one gated call');
  assert.match(read('books.html'), /href="dao\/the-dao-book.pdf"/);
});
