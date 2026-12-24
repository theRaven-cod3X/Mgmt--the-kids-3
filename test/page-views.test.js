// The screens of a long page (public/page-views.js): every row leads to parts that exist, and without the script nothing is hidden.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pageFor } from '../public/dao.js';

const read = (/** @type {string} */ file) => readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');
const ROW = /<nav [^>]*\bdata-views\b[^>]*>([\s\S]*?)<\/nav>/g;

test('each row of a long page names screens that exist, and the whole page is there without the script', () => {
  for (const file of ['wiki.html', 'forum.html', 'tokenomics.html', 'project-guides.html']) {
    const html = read(file), rows = [...html.matchAll(ROW)];
    assert.equal(rows.length, 1, file);
    const names = [...rows[0][1].matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
    const parts = [...html.matchAll(/ data-view="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(names.length > 3, file);
    assert.deepEqual([...new Set(parts)].sort(), [...names].sort(), file);
    for (const name of names) assert.match(html, new RegExp(`id="${name}"`), `${file} #${name}`);
    assert.doesNotMatch(html, /data-view="[^"]+"[^>]* hidden/, file);
    assert.match(html, /<link rel="stylesheet" href="page-views\.css">\n<script type="module" src="page-views\.js"><\/script>/, file);
  }
  for (const asset of ['page-views.js', 'page-views.css']) assert.ok(read('sw.js').includes(`'${asset}'`), asset);
});

test('each screen of a DAO room opens its own room', () => {
  const html = read('dao.html'), made = read('pilot.js') + read('council.js');
  for (const [, room, row] of html.matchAll(/<section id="([a-z]+)"[^>]* data-views-of>\s*<nav [^>]*data-views[^>]*>([\s\S]*?)<\/nav>/g)) {
    const names = [...row.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
    assert.equal(names[0], room, 'a room opens on its first screen');
    for (const name of names) {
      assert.equal(pageFor('#' + name).section, room, name);
      assert.ok(html.includes(`data-view="${name}"`) || made.includes(`'${name}'`), name);
    }
  }
  assert.equal(html.match(/data-views-of/g)?.length, 5);
});
