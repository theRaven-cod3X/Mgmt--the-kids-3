import test from 'node:test';
import assert from 'node:assert/strict';
import { bot, simulate } from '../public/arcade-falling.js';

test('Falling Garden packets stay fixed across choices and introduce species in three seasons', () => {
  const opening = simulate(1, [], false);
  assert.deepEqual(opening.pairs, simulate(1, [1, 5], false).pairs);
  assert.equal(opening.pairs.length, 24);
  for (const [i, pair] of opening.pairs.entries()) {
    assert.notEqual(pair[0], pair[1]);
    assert.ok(pair.every(seed => seed > 0 && seed <= 3 + Math.floor(i / 8)));
  }
  assert.ok(opening.pairs[8].includes(4));
  assert.ok(opening.pairs[16].includes(5));
  const relaxed = simulate(1, [], true);
  assert.deepEqual(relaxed.pairs.slice(0, 8), opening.pairs.slice(0, 8));
  assert.ok(relaxed.pairs.flat().every(kind => kind <= 3));
});

test('one flip changes the planting order and only touching patches of four bloom', () => {
  const normal = simulate(0, [2], false), flipped = simulate(0, [7], false);
  assert.equal(normal.score, 100);
  assert.deepEqual(normal.stats, { flowers: 1, chains: 0, turns: 1 });
  assert.deepEqual(normal.beds, [[2], [], [3, 2], [2, 3], [2, 2]]);
  assert.equal(flipped.score, 0);
  assert.deepEqual(flipped.beds[2], [3, 2, 1]);
});

test('settling a patch can trigger another wave with a score multiplier', () => {
  const moves = Object.freeze([1, 1, 5, 8, 9, 7]);
  const before = simulate(0, moves.slice(0, 5), false), after = simulate(0, moves, false);
  assert.deepEqual(after.stats, { flowers: 3, chains: 1, turns: 6 });
  assert.equal(after.score - before.score, 25 * (4 + 2 * 6));
  assert.deepEqual(after.beds, [[2, 3, 2], [2, 3, 2], [3], [], []]);
  assert.equal(after.done, false);
});

test('full lanes, malformed input and actions beyond the end are refused', () => {
  const full = [0, 0, 0, 1, 1, 1, 2, 2, 2, 0, 1, 0, 0, 0, 1, 1, 1, 2, 2, 3, 3, 4, 4];
  const result = simulate(0, full, false);
  assert.equal(result.done, true);
  assert.equal(result.won, false);
  for (const moves of [[...full, 4], [0, 0, 0, 5], [10], [-1], [1.1], [NaN], ['0'], null, Array(25).fill(0)]) {
    assert.equal(simulate(0, moves, false), null);
  }
  for (const seed of [-1, 0x100000000, 1.1, null]) assert.equal(simulate(seed, [], true), null);
  assert.equal(simulate(0, [], 1), null);
});

test('Pip and Beep produce reproducible finished rounds in both modes', () => {
  for (const relaxed of [false, true]) {
    for (const smart of [false, true]) {
      for (const seed of [0, 42, 0xffffffff]) {
        const actions = bot(seed, relaxed, smart);
        assert.deepEqual(actions, bot(seed, relaxed, smart));
        const game = simulate(seed, actions, relaxed);
        assert.equal(game.done, true);
        assert.equal(game.won, actions.length === 24);
        assert.equal(game.stats.turns, actions.length);
        assert.ok(game.score > 0 && game.score <= 1000000);
        assert.equal(simulate(seed, [...actions, 0], relaxed), null);
      }
    }
  }
});
