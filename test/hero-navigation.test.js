// The credits can open the gallery with no previous page, including without JavaScript.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HEROES } from '../crossroads/heroes.js';
import { PAGES } from '../scripts/heroes.mjs';

test('Read in order visits all seven dedications and each page offers the gallery and both neighbours', () => {
  const order = HEROES.map(h => `hero-${h.key}.html`);
  const gallery = PAGES['heroes.html'];
  const list = gallery.match(/<ol\b[^>]*>([\s\S]*?)<\/ol>/)[1];
  assert.deepEqual([...list.matchAll(/href="([^"]+)"/g)].map(m => m[1]), order);
  let page = gallery.match(/href="([^"]+)">Read in order/)[1];
  for (const [i, hero] of HEROES.entries()) {
    assert.equal(page, order[i], hero.who);
    const html = PAGES[page];
    assert.ok(html.includes(`Unsung Heroes · ${i + 1} of ${order.length}`), page);
    assert.match(html, /href="heroes\.html">All heroes<\/a>/);
    assert.equal(html.match(/href="([^"]+)" rel="prev"/)[1], order.at(i - 1));
    page = html.match(/href="([^"]+)" rel="next"/)[1];
  }
  assert.equal(page, order[0]);
});
