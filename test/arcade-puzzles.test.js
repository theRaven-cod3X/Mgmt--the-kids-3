import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as seed from '../public/arcade-seed.js';
import * as mail from '../public/arcade-mail.js';
import { population, step } from '../public/life.js';

const seeds = [0, 1, 2, 13, 30, 65, 777, 200898, 0x7fffffff, 0x80000000, 0xffffffff];

for (const [title, game] of [['One Seed of Life', seed], ['Mars Mail', mail]]) {
  test(title + ' accepts complete deterministic bot rounds and rejects extra moves', () => {
    for (const n of seeds) for (const relaxed of [false, true]) {
      const pip = Object.freeze(game.bot(n, relaxed, false));
      const beep = Object.freeze(game.bot(n, relaxed, true));
      for (const moves of [pip, beep]) {
        assert.ok(moves.length > 0 && moves.length <= 256);
        assert.deepEqual(moves, game.bot(n, relaxed, moves === beep));
        const result = game.simulate(n, moves, relaxed);
        assert.equal(result.done, true);
        assert.ok(Number.isInteger(result.score) && result.score <= 1e6 && result.score >= 0);
        assert.deepEqual(result, game.simulate(n, [...moves], relaxed));
        assert.equal(game.simulate(n, moves.slice(0, -1), relaxed).done, false);
        assert.equal(game.simulate(n, [...moves, 0], relaxed), null);
      }
      const result = game.simulate(n, beep, relaxed);
      assert.equal(result.won, true);
      assert.ok(result.score >= game.simulate(n, pip, relaxed).score);
    }
  });

  test(title + ' rejects malformed seeds, modes and replay actions', () => {
    for (const n of [-1, 1.1, '1', Infinity, NaN, 0x100000000]) assert.equal(game.simulate(n, [], false), null);
    for (const actions of [null, {}, 5, Array(1), [-1], [1.1], [Infinity], [NaN], ['1'], [65535], Array(257).fill(1)]) {
      assert.equal(game.simulate(1, actions, false), null);
    }
    assert.equal(game.simulate(0, [], 1), null);
  });
}

test('every seed world needs help, takes one empty square, and matches the full Conway engine', () => {
  for (const n of seeds) {
    const turns = seed.bot(n, false, true), stats = { rescued: 0, generations: 0, population: 0 };
    for (const [round, cap] of [6, 12, 24, 48].entries()) {
      const prior = turns.slice(0, round);
      const { board } = seed.simulate(n, prior, false);
      assert.equal(board.length, 49);
      assert.equal(seed.simulate(n, [...prior, board.indexOf(1)], false), null);
      let abandoned = board;
      for (let i = 0; i < cap; i++) abandoned = step(abandoned, 7);
      assert.equal(population(abandoned), 0);
      assert.equal(board[turns[round]], 0);
      board[turns[round]] = 1;
      let saved = board;
      for (let i = 0; i < cap; i++) {
        saved = step(saved, 7);
        if (population(saved)) stats.generations++;
      }
      stats.population += population(saved);
      if (population(saved)) stats.rescued++;
      const result = seed.simulate(n, [...prior, turns[round]], false);
      assert.deepEqual(result.stats, stats);
      if (result.done) assert.deepEqual(result.board, saved);
    }
    assert.equal(stats.generations, 90);
    assert.equal(stats.rescued, 4);
  }
  const lost = seed.simulate(0, [0, 0, 0, 0], false);
  assert.equal(lost.done, true);
  assert.equal(lost.won, false);
});

test('Mars Mail lights connected rails only and rejects planet, rock and out-of-map rotations', () => {
  for (const n of seeds) {
    const moves = mail.bot(n, false, true);
    for (let i = 0; i < moves.length; i++) {
      const prefix = moves.slice(0, i);
      const { board, path, outcomes } = mail.simulate(n, prefix, false);
      assert.equal(path[0], board.start);
      assert.ok(!path.includes(board.end));
      assert.ok(path.every(pos => board.tiles[pos] !== 0));
      if (path.length === 1) {
        for (const bad of [board.start, board.end, board.tiles.indexOf(0), board.tiles.length]) {
          assert.equal(mail.simulate(n, [...prefix, bad], false), null);
        }
      }
      assert.equal(outcomes.includes(false), false);
    }
    const end = mail.simulate(n, moves, false);
    assert.equal(end.path.at(-1), end.board.end);
    assert.equal(end.score, 3000 - moves.length);
    assert.deepEqual(end.stats, { deliveries: 3, moves: moves.length, difficulty: 3 });
  }
});

test('a stuck mail trip advances after its rotation budget, even in relaxed play', () => {
  for (const relaxed of [false, true]) {
    const moves = [];
    for (let index = 0; index < 3; index++) {
      const { board, budget } = mail.simulate(777, moves, relaxed);
      const at = board.tiles.findIndex((value, i) => value && i !== board.start && i !== board.end && i !== board.start + 1);
      assert.equal(budget, relaxed ? 64 : 40);
      moves.push(...Array(budget).fill(at));
      const result = mail.simulate(777, moves, relaxed);
      assert.equal(result.outcomes.length, index + 1);
      assert.equal(result.done, index === 2);
      assert.equal(result.won, false);
      assert.equal(result.score, 0);
    }
  }
});
