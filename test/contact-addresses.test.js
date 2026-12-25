// Every site shows the mailbox of its own domain, for grown-ups. The young pages print it as plain text, never as a link.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { sites } from '../scripts/raven/places.mjs';

const read = (/** @type {string} */ file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const addresses = (/** @type {string} */ text) => [...new Set(text.match(/info@[\w.-]+\w/g) || [])];

test('each site shows its own address', () => {
  assert.deepEqual(addresses(read('crossroads/community.html')), ['info@malign.io']);
  assert.deepEqual(addresses(read('playground/pip-books.html')), ['info@malign.me']);
  assert.deepEqual(addresses(read('shop-adults/catalogue.html')), ['info@malign.shop']);
  assert.deepEqual(addresses(read('playground/community-page.js')).sort(), ['info@malign.me', 'info@malign.shop', 'info@malign.tech']);
  assert.match(read('playground/community.html'), /id="grown-mail" hidden>.*For grown-ups/, 'hidden until the script knows the site');
  for (const site of sites) {
    const own = site.host.startsWith('raven.malign.') ? ['info@' + site.host.replace('raven.', '')] : [];
    assert.deepEqual(addresses(read(`raven/${site.key}/author.html`)), own, site.host);
  }
});

test('no young page has a mail link or the address of the adults’ game', () => {
  const files = ['playground', 'crossroads', 'raven/garden', 'raven/workshop', 'raven/ideas', 'raven/crossroads']
    .flatMap((dir) => readdirSync(new URL('../' + dir, import.meta.url)).filter((f) => /\.html$/.test(f)).map((f) => dir + '/' + f));
  for (const file of files) assert.doesNotMatch(read(file), /mailto:/i, file);
  for (const file of files.filter((f) => !f.startsWith('crossroads/'))) assert.doesNotMatch(read(file), /@gameoflife\.digital/, file);
});
