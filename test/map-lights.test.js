import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WINDOWS, islandFor } from '../crossroads/map-lights.js';
import { STAMPS } from '../crossroads/passport-core.js';

const read = (/** @type {string} */ file) => readFileSync(new URL('../crossroads/' + file, import.meta.url), 'utf8');

test('each place to play on the map lights up with one stamp, says what you can do and leads somewhere from every island', () => {
  assert.equal(new Set(WINDOWS.map(({ stamp }) => stamp)).size, WINDOWS.length);
  for (const { stamp, does, to } of WINDOWS) {
    assert.ok(STAMPS.includes(stamp) && does, stamp);
    for (const island of ['everyone', 'kids', 'teens', 'youngadults', 'adults']) assert.ok(to[/** @type {'kids'} */ (island)], stamp + ' ' + island);
  }
});

test('the places of a child or a teenager lead to no grown-ups’ page', () => {
  for (const { to } of WINDOWS) for (const young of /** @type {const} */ (['kids', 'teens'])) {
    assert.doesNotMatch(to[young], /adults|gameoflife|malign\.shop/);
    assert.ok(!to[young].includes(young === 'kids' ? 'teens' : 'kids'), to[young]);
  }
});

test('the map opens on the island of its address, or else of the age group on this device', () => {
  assert.equal(islandFor('', 'kids'), 'kids');
  assert.equal(islandFor('', null), 'everyone');
  assert.equal(islandFor('#everyone', 'kids'), 'everyone');
  assert.equal(islandFor('#teens', 'kids'), 'teens');
});

test('the map only reads the stamps: it keeps and sends nothing', () => {
  assert.doesNotMatch(read('map-lights.js') + read('map.js'), /localStorage|sessionStorage|setItem|fetch\(|XMLHttp|sendBeacon|stampKept|earn\(/);
  assert.match(read('map.html'), /id="m-play"[^>]* hidden>/, 'without the script only the plain lists are there');
});

test('every island has the menu’s shelves in the menu’s order, and each place stands on it once', () => {
  const menu = [...(read('shell.js').match(/const groups = \[([\s\S]*?)\n\];/)?.[1] ?? '').matchAll(/^ {2}\['([^']+)'/gm)].map((m) => m[1]);
  const islands = read('map.html').split('<section class="m-island" id="').slice(1).map((part) => part.split('</section>')[0]);
  assert.equal(islands.length, 5);
  for (const island of islands) {
    const key = island.split('"')[0], shelves = [...island.matchAll(/<h3 id="[^"]+">([^<]+)<\/h3>\s*<ol class="m-stops" data-shelf="([^"]+)"/g)];
    assert.deepEqual(shelves.map((m) => m[1]), ['Play', 'Discover', 'Community', 'Music', 'Raven'], key);
    assert.deepEqual(menu.filter((name) => shelves.some((m) => m[1] === name)), shelves.map((m) => m[1]), 'the menu has the same order');
    for (const m of shelves) assert.equal(m[1], m[2], key);
    const links = [...island.matchAll(/<li[^>]*><a href="([^"]+)"/g)].map((m) => m[1]), stamps = [...island.matchAll(/data-stamp="(\w+)"/g)].map((m) => m[1]);
    assert.equal(new Set(links).size, links.length, key + ' names a place twice');
    assert.equal(new Set(stamps).size, stamps.length, key);
    const names = [...island.matchAll(/<b>([^<]+)<\/b>/g)].map((m) => m[1]);
    for (const { stamp, shelf, name } of WINDOWS) if (!stamps.includes(stamp)) {
      assert.ok(island.includes(`data-shelf="${shelf}"`), stamp);
      assert.ok(!names.includes(name), `${key} would show ${name} twice`);
    }
  }
});
