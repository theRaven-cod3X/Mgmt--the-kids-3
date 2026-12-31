// Pip's birthday party: the day, the cake that lives, and what the page may not do.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BORN, isBirthday, partyOpen } from '../crossroads/party-day.js';
import { caked, drop, freshCake, grow, HIGH, WIDE } from '../crossroads/party-cake.js';
import { PIP_BORN } from '../crossroads/roadmap.js';

const read = (name) => readFileSync(new URL('../crossroads/' + name, import.meta.url), 'utf8');

test('the party is on Pip’s birthday, and stays open for everybody who comes later', () => {
  assert.equal(BORN, PIP_BORN);
  assert.deepEqual(['2026-01-01', '2026-12-31', '2027-01-01', '2027-01-02', '2028-01-01'].map((day) => [isBirthday(day), partyOpen(day)]),
    [[false, false], [false, false], [true, true], [false, true], [true, true]]);
  assert.match(read('map.html'), /<li id="party-stop"><a href="party\.html">/);
  assert.match(read('index.html'), /id="party-way" href="party\.html" hidden/);
});

test('the cake never dies, never leaves its plate and never stands still', () => {
  let cells = freshCake();
  assert.equal(cells.length, WIDE * HIGH);
  for (let i = 0; i < 400; i++) {
    const next = grow(cells);
    assert.ok(next.includes(1), 'something lives');
    assert.ok(next.some((one, at) => one !== cells[at]), 'something changes');
    next.forEach((one, at) => assert.ok(!one || caked(at), 'only cake lives'));
    cells = next;
    if (i % 50 === 0) cells = drop(cells, i % WIDE, i % HIGH);
  }
  for (const [x, y] of [[0, 0], [-1, -1], [WIDE, HIGH], [20, 12], [0, 6]]) drop(cells, x, y).forEach((one, at) => assert.ok(!one || caked(at), `${x} ${y}`));
});

test('the party keeps nothing, sends nothing and hurries nobody', () => {
  const all = ['party.html', 'party.js', 'party-day.js', 'party-cake.js'].map(read).join('\n');
  assert.doesNotMatch(all, /localStorage|sessionStorage|fetch\(|sendBeacon|<form|<input|gameoflife\.digital/);
  assert.match(all, /This page keeps nothing and sends nothing\./);
  assert.match(read('sw.js'), /'party\.html'/, 'it opens offline');
});
