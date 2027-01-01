import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WINDOWS, islandFor } from '../crossroads/map-lights.js';
import { STAMPS } from '../crossroads/passport-core.js';

const read = (/** @type {string} */ file) => readFileSync(new URL('../crossroads/' + file, import.meta.url), 'utf8');

test('each window of the map lights up with one stamp, says what you can do and leads somewhere from every island', () => {
  assert.equal(new Set(WINDOWS.map(({ stamp }) => stamp)).size, WINDOWS.length);
  for (const { stamp, does, to } of WINDOWS) {
    assert.ok(STAMPS.includes(stamp) && does, stamp);
    for (const island of ['everyone', 'kids', 'teens', 'youngadults', 'adults']) assert.ok(to[/** @type {'kids'} */ (island)], stamp + ' ' + island);
  }
});

test('the windows of a child or a teenager lead to no grown-ups’ page', () => {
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
