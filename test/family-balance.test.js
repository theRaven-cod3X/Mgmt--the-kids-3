import test from 'node:test';
import assert from 'node:assert/strict';
import { COMPANIONS, ROUNDS, newRound, giveHeart, doWish, balance, wishesFor, answers } from '../crossroads/family-balance.js';

const sum = (list) => list.reduce((a, b) => a + b, 0);
/** Every move a player can make. */
function moves(round) {
  const out = round.wishes.flatMap((wish, i) => round.hearts[wish.to] ? [doWish(round, i)] : []);
  for (const from of [0, 1, 2]) for (const to of [0, 1, 2]) {
    if (from !== to && round.hearts[from]) for (const kind of wishesFor(round.companion, from, to)) out.push(giveHeart(round, from, to, kind));
  }
  return out;
}

test('a heart takes a wish along, and the seesaw is level only when the wish is done', () => {
  let round = newRound();
  assert.equal(balance(round).lean, 1);
  round = giveHeart(round, 0, 2, 'car');
  assert.deepEqual(round.hearts, [1, 1, 1]);
  assert.deepEqual(round.wishes, [{ from: 0, to: 2, kind: 'car' }]);
  assert.equal(balance(round).lean, 0);
  assert.equal(balance(round).balanced, false);
  assert.equal(balance(doWish(round, 0)).balanced, true);
});

test('a child who gave the heart on cannot do the wish until a parent gives one back', () => {
  const kept = giveHeart(newRound(), 0, 2, 'car'), empty = giveHeart(kept, 2, 1, 'story');
  assert.deepEqual(empty.hearts, [1, 2, 0]);
  assert.throws(() => doWish(empty, 0), RangeError);
  assert.throws(() => giveHeart(empty, 2, 0, 'play'), RangeError);
  const again = giveHeart(empty, 1, 2, 'dinner');
  assert.deepEqual(doWish(again, 0).wishes.map((wish) => wish.kind), ['story', 'dinner']);
});

test('a heart asked back answers the wish and asks for nothing more', () => {
  const asked = giveHeart(newRound(), 0, 2, 'back');
  assert.equal(answers(asked, 2, 0), 0);
  const back = giveHeart(asked, 2, 0, 'play');
  assert.deepEqual([back.hearts, back.wishes], [[2, 1, 0], []]);
  assert.deepEqual(doWish(asked, 0), back);
  assert.equal(giveHeart(asked, 2, 1, 'play').wishes.length, 2);
});

test('every round starts out of balance; hearts are never made or lost; Pip’s next step always leads to balance', () => {
  function follow(round) {
    let at = round;
    for (let i = 0; i < 40; i++) {
      const { balanced, next } = balance(at);
      if (balanced) return;
      at = 'wish' in next ? doWish(at, next.wish) : giveHeart(at, next.from, next.to, wishesFor(at.companion, next.from, next.to)[i % 2]);
    }
    assert.fail('no balance from ' + JSON.stringify(round));
  }
  for (const companion of COMPANIONS) for (let level = 0; level < ROUNDS; level++) {
    const start = newRound(companion, level), total = sum(start.hearts);
    assert.equal(balance(start).balanced, false);
    const walk = (round, depth) => {
      assert.equal(sum(round.hearts), total);
      assert.ok(round.hearts.every((count) => count >= 0));
      follow(round);
      if (depth) moves(round).forEach((after) => walk(after, depth - 1));
    };
    walk(start, 3);
  }
});

test('only real seats, rounds and wishes are accepted, and a move leaves the round before it alone', () => {
  const round = newRound(), before = JSON.stringify(round);
  for (const args of [[0, 0, 'car'], [3, 1, 'car'], ['0', 2, 'car'], [0, 2, 'story'], [0, 2, 'money']]) assert.throws(() => giveHeart(round, ...args), RangeError);
  assert.throws(() => newRound('name'), RangeError);
  assert.throws(() => newRound('child', ROUNDS), RangeError);
  assert.throws(() => doWish(round, 0), RangeError);
  moves(round);
  assert.equal(JSON.stringify(round), before);
});

test('the machine group seats a person, an AI and a robot, with wishes of their own', () => {
  assert.deepEqual([...COMPANIONS], ['child', 'pet', 'machine']);
  assert.deepEqual(wishesFor('machine', 0, 1), ['ask', 'explain', 'back']);
  assert.deepEqual(wishesFor('machine', 1, 0), ['ask', 'explain', 'back']);
  assert.deepEqual(wishesFor('machine', 0, 2), ['carry', 'check', 'back']);
  assert.deepEqual(wishesFor('machine', 2, 1), ['charge', 'teach', 'back']);
  const round = giveHeart(newRound('machine'), 0, 2, 'check');
  assert.deepEqual(round.wishes, [{ from: 0, to: 2, kind: 'check' }]);
  assert.throws(() => giveHeart(newRound('machine'), 0, 2, 'car'), RangeError);
  assert.throws(() => giveHeart(newRound('child'), 0, 1, 'ask'), RangeError);
  assert.equal(balance(doWish(round, 0)).balanced, true);
});
