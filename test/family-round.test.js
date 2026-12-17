import test from 'node:test';
import assert from 'node:assert/strict';
import { newRound, giveHeart, undoHeart, familyStatus } from '../crossroads/family-round.js';

test('a first circle offers a gift to the child or pet and closes with equal turns', () => {
  for (const companion of ['child', 'pet']) {
    let round = newRound(companion);
    assert.deepEqual(round, { companion, hearts: [] });
    assert.equal(familyStatus(round).balanced, false);
    for (const [from, to] of [[0, 2], [2, 1], [1, 0]]) {
      assert.deepEqual(familyStatus(round).next, { from, to });
      round = giveHeart(round, from, to);
    }
    const { given, received, balanced } = familyStatus(round);
    assert.equal(balanced, true);
    assert.deepEqual(given, [1, 1, 1]);
    assert.deepEqual(received, given);
    assert.equal(familyStatus(giveHeart(round, 2, 0)).balanced, false);
  }
});

test('each gift records one pair, undo restores both counts, and changing groups starts fresh', () => {
  const empty = newRound();
  assert.deepEqual(undoHeart(empty), empty);
  const once = giveHeart(empty, 1, 2), twice = giveHeart(once, 1, 2);
  assert.deepEqual(once.hearts, [{ from: 1, to: 2 }]);
  assert.deepEqual(familyStatus(twice).given, [0, 2, 0]);
  assert.deepEqual(familyStatus(twice).received, [0, 0, 2]);
  assert.deepEqual(undoHeart(twice), once);
  assert.deepEqual(undoHeart(once), empty);
  assert.deepEqual(newRound('pet').hearts, []);
  assert.throws(() => newRound('name'), RangeError);
  for (const args of [[0, 0], [1, 1], [2, 2], [-1, 0], [3, 1], [1, 1.5], ['0', 2], [0, NaN]]) {
    assert.throws(() => giveHeart(empty, ...args), RangeError);
  }
});

test('exchanges between just two seats do not close a circle and suggestions always reach all three', () => {
  assert.equal(familyStatus(giveHeart(giveHeart(newRound(), 0, 1), 1, 0)).balanced, false);
  // Every possible way of starting, including repeats, through four gifts.
  function check(round) {
    let follow = round;
    for (let turn = 0; turn <= 9; turn++) {
      const { balanced, next } = familyStatus(follow);
      if (balanced) break;
      follow = giveHeart(follow, next.from, next.to);
    }
    assert.equal(familyStatus(follow).balanced, true);
    if (round.hearts.length < 4) {
      for (const from of [0, 1, 2]) for (const to of [0, 1, 2]) {
        if (from !== to) check(giveHeart(round, from, to));
      }
    }
  }
  check(newRound());
});
