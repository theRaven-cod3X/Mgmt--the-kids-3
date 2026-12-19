import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as beat from '../public/arcade-beat.js';
import * as comet from '../public/arcade-comet.js';

for (const [name, game, limit] of [['beat', beat, 16], ['comet', comet, 5]]) {
  test(name + ': deterministic rivals finish both modes and partial rounds replay', () => {
    for (const seed of [0, 1, 42, 0x7fffffff, 0xffffffff]) for (const relaxed of [false, true]) {
      const pip = Object.freeze(game.bot(seed, relaxed, false));
      const beep = Object.freeze(game.bot(seed, relaxed, true));
      for (const actions of [pip, beep]) {
        assert.equal(actions.length, limit);
        assert.deepEqual(actions, game.bot(seed, relaxed, actions === beep));
        for (let i = 0; i <= limit; i++) {
          const prefix = Object.freeze(actions.slice(0, i));
          const state = game.simulate(seed, prefix, relaxed);
          assert.deepEqual(state, game.simulate(seed, prefix, relaxed));
          assert.equal(state.done, i === limit);
          if (!state.done) assert.equal(state.won, false);
          assert.ok(Number.isInteger(state.score) && state.score <= 1_000_000);
        }
      }
      assert.ok(game.simulate(seed, pip, relaxed).score <= game.simulate(seed, beep, relaxed).score);
    }
  });

  test(name + ': reject malformed moves, seeds and actions past the end', () => {
    for (const bad of [null, {}, false, ['1'], [1.5], [-1], [65535], [NaN], Array(1), Array(limit + 1).fill(1)]) {
      assert.equal(game.simulate(42, bad, false), null);
    }
    for (const seed of [null, '42', -1, 0x100000000, 42.5]) assert.equal(game.simulate(seed, [], true), null);
    assert.equal(game.simulate(42, [], 1), null);
  });
}

test('Bonnie: duet sides alternate, on-beat taps score higher, misses break the streak', () => {
  const song = beat.simulate(42, [], false).paws;
  assert.ok(song.every((lane, i) => Math.floor(lane / 2) === i % 2));
  const taps = song.map(n => n + 1);
  const clean = song.map(n => n + 5);
  const best = beat.simulate(42, clean, false);
  assert.deepEqual(best.stats, {accuracy: 100, streak: 16, perfect: 16});
  assert.equal(best.won, true);
  assert.ok(best.score > beat.simulate(42, taps, false).score);
  assert.equal(best.score, beat.simulate(42, taps, true).score);
  assert.equal(beat.simulate(42, [5], true), null);
  assert.equal(beat.simulate(42, [0], true), null);
  const broken = beat.simulate(42, [5, 7, 0, 7], false);
  assert.deepEqual(broken.stats, {accuracy: 75, streak: 2, perfect: 3});
  assert.equal(broken.run, 1);
  assert.equal(beat.simulate(42, Array(16).fill(0), false).score, 0);
});

test('Comet: the same pull curves differently across five fields and the target edge counts', () => {
  // Seed 42 starts with lateral pull -12, target -81, power 89.
  const centred = [17920, 17554, 12315, 18978, 11765];
  const best = comet.simulate(42, centred, false);
  assert.deepEqual(best.stats, {precision: 100, longest: 141, points: 500});
  assert.equal(best.won, true);
  assert.deepEqual(comet.simulate(42, centred, true), best);
  assert.equal(comet.simulate(42, [17920 + 28], false).shots[0].hit, true);
  assert.equal(comet.simulate(42, [17920 + 29], false).shots[0].hit, false);
  assert.equal(comet.simulate(42, [17920, 17920], false).shots[1].hit, false);
  assert.equal(comet.simulate(42, [0, 0, 0, 0, 0], false).stats.longest, 0);
  assert.equal(comet.simulate(42, [20301], false), null);
});
