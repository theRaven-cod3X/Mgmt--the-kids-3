// The pick in the world of the day: open until noon, decided at midnight, and kept on this device only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isOpen, isOver, lastPicked, midnight, most, noon, pick, picks, picksIn, stands } from '../tools/dukat-chain/cmd/dukat-wallet/page/day-pick.js';

const day = (generation, alive = [30, 41, 12], number = 20_800) => ({ number, newest: 20_800, generation, generations: 1440, alive });

test('one may choose until noon, and the day is decided at midnight', () => {
  assert.equal(stands(day(0), 0), 'open');
  assert.equal(stands(day(719), 2), 'waits');
  assert.ok(isOpen(day(719)) && !isOpen(day(720)));
  assert.equal(stands(day(720), 0), 'late');
  assert.equal(stands(day(1439), 2), 'waits');
  assert.equal(stands(day(1440), 2), 'right');
  assert.equal(stands(day(1440), 1), 'wrong');
  assert.equal(stands(day(1440), 0), 'none');
  assert.ok(isOver(day(1440, [1, 0, 0], 20_799)) && !isOpen(day(3, [1, 0, 0], 20_799)));
  assert.equal(noon(20_813).toISOString(), '2026-12-26T12:00:00.000Z');
  assert.equal(midnight(20_813).toISOString(), '2026-12-27T00:00:00.000Z');
});

test('colours that are level are both right, and an empty board has none', () => {
  assert.deepEqual(most(day(1440, [9, 4, 9])), [1, 3]);
  assert.equal(stands(day(1440, [9, 4, 9]), 3), 'right');
  assert.deepEqual(most(day(1440, [0, 0, 0])), []);
  assert.equal(stands(day(1440, [0, 0, 0]), 1), 'wrong');
});

test('the picks are kept on the device, for a month, and nonsense is left out', () => {
  const kept = new Map();
  globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  try {
    assert.deepEqual(picks(), {});
    for (let n = 1; n <= 40; n++) assert.ok(pick(20_000 + n, 1 + (n % 3)));
    assert.ok(pick(20_040, 3)); // somebody thinks again
    assert.equal(Object.keys(picks()).length, 30);
    assert.equal(picks()[20_040], 3);
    assert.equal(lastPicked(picks(), 20_040), 20_039);
    assert.equal(lastPicked({}, 20_040), 0);
    for (const text of ['null', '[]', '7', 'no', '{"20040":9,"x":1,"__proto__":2}']) assert.deepEqual(picksIn(text), {}, text);
    globalThis.localStorage = { getItem: () => null, setItem: () => { throw new Error('full'); } };
    assert.equal(pick(1, 1), false);
  } finally { delete globalThis.localStorage; }
});

test('the pick never leaves the device: its file asks nobody, and there is no streak and no prize', () => {
  const file = readFileSync(new URL('../tools/dukat-chain/cmd/dukat-wallet/page/day-pick.js', import.meta.url), 'utf8');
  assert.doesNotMatch(file, /fetch|ask\(|wallet\(|import /);
});
