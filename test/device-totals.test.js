import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deviceTotals } from '../public/device-totals.js';
import { isFacts } from '../public/traits.js';

test('device totals count only finished solo games, at most the newest fifty', () => {
  const solo = { right: true, generations: 6 };
  const history = [solo, { right: false, generations: 12 }, { versus: true, right: true, generations: 6 },
    { right: 'yes', generations: 6 }, { right: true, generations: 999 }, ...Array(60).fill(solo)];
  const totals = deviceTotals(history, isFacts);
  assert.equal(totals.games, 47);
  assert.equal(totals.wins, 46);
  assert.equal(totals.generations, 12 + 46 * 6);
  assert.deepEqual(totals.badges, {});
});

test('device totals ignore badges from facts that do not match the game', () => {
  const facts = { badges: ['still-life'], generations: 3 };
  assert.deepEqual(deviceTotals([{ right: true, generations: 4, worldFacts: facts }], () => true).badges, {});
  assert.deepEqual(deviceTotals([{ right: true, generations: 3, worldFacts: facts }], () => true).badges, { 'still-life': 1 });
  assert.deepEqual(deviceTotals([{ right: true, generations: 3, worldFacts: facts }], () => false).badges, {});
});
