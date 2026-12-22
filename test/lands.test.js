// Pip's lands: the shared look, the palettes and the land under each title (scripts/lands.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PLACES, files } from '../scripts/lands.mjs';

const read = (/** @type {string} */ path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const pages = ['crossroads', 'playground', 'public', 'shop-adults'].flatMap((dir) => readdirSync(new URL(`../${dir}/`, import.meta.url)).filter((f) => f.endsWith('.html')).map((f) => `${dir}/${f}`));

/** @param {string} a @param {string} b the contrast ratio of two #rrggbb colours */
function contrast(a, b) {
  const [x, y] = [a, b].map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0));
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

test('the stylesheets hold the lands as scripts/lands.mjs writes them', () => {
  for (const [path, text] of Object.entries(files())) assert.equal(read(path) === text, true, `${path}: run node scripts/lands.mjs`);
});

test('words stay readable on the ground, the raised and the sunken pieces of every place, night and day', () => {
  for (const [name, place] of Object.entries(PLACES)) {
    for (const [look, c, word] of /** @type {const} */ ([['night', place.night, '#FFFFFF'], ['day', place.day, '#2B1638']])) {
      for (const on of [c.ground, c.raise, c.well]) {
        for (const ink of [word, c.quiet, c.hue]) assert.ok(contrast(ink, on) >= 4.5, `${name} ${look}: ${ink} on ${on} is ${contrast(ink, on).toFixed(2)}`);
      }
    }
  }
});

test('a page with a land names its place, hides the picture from screen readers and loads the look', () => {
  let seen = 0;
  for (const page of pages) {
    const html = read(page), body = html.match(/<body[^>]*>/)?.[0] || '';
    for (const [land] of html.matchAll(/<div class="pl-land[^>]*>/g)) { seen++; assert.match(land, /aria-hidden="true"/, page); }
    if (html.includes('pl-land')) assert.match(body, /data-place="\w+"/, page);
    const place = body.match(/data-place="(\w+)"/)?.[1];
    if (place) { assert.ok(place in PLACES, `${page}: ${place}`); assert.match(html, page.startsWith('public/') ? /href="lands\.css"/ : /href="(\/|\.\.\/\w+\/)?shell\.css"/, page); }
  }
  assert.ok(seen > 70, String(seen));
});
