// A long page of the malign sites is cut into views (nav.vn-tabs and data-screen, read by shell.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (/** @type {string} */ file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const pages = ['crossroads', 'playground', 'shop-adults'].flatMap((dir) => readdirSync(new URL(`../${dir}/`, import.meta.url))
  .filter((name) => name.endsWith('.html')).map((name) => `${dir}/${name}`)).filter((file) => read(file).includes('vn-tabs'));

test('every view of a long page has a part to show, and every part belongs to a view', () => {
  assert.deepEqual(pages.sort(), ['crossroads/music.html', 'crossroads/roadmap.html', 'crossroads/rooftop.html', 'playground/kids-talk.html', 'playground/kids.html',
    'playground/pip-books.html', 'playground/teens-talk.html', 'playground/teens.html', 'shop-adults/catalogue.html']);
  for (const file of pages) {
    const page = read(file), rows = [...page.matchAll(/<nav class="vn-tabs" aria-label="On this page">([\s\S]*?)<\/nav>/g)];
    assert.equal(rows.length, 1, file);
    const views = [...rows[0][1].matchAll(/<a[^>]* href="#([\w-]+)"[^>]*><span aria-hidden="true">[^<]+<\/span><b>[^<]+<\/b><\/a>/g)].map((m) => m[1]);
    assert.equal(views.length, rows[0][1].match(/<a/g)?.length, file + ': each link has a picture and a name');
    assert.ok(views.length > 1 && new Set(views).size === views.length, file);
    const parts = new Set([...page.matchAll(/ data-screen="([^"]+)"/g)].flatMap((m) => m[1].split(' ')));
    assert.deepEqual([...parts].sort(), [...views].sort(), file);
  }
});

test('the grown-ups’ views of the journey are marked, so kids and teenagers are not offered them', () => {
  const row = read('crossroads/roadmap.html').match(/<nav class="vn-tabs"[\s\S]*?<\/nav>/)?.[0] ?? '';
  for (const id of ['now-title', 'help-title', 'stations-title', 'versions-title', 'calendar-title']) assert.match(row, new RegExp(`href="#${id}" data-grown`));
  for (const id of ['map', 'for-kids', 'zodiac', 'next-title']) assert.doesNotMatch(row, new RegExp(`href="#${id}" data-grown`));
});
