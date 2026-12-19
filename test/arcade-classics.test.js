import test from 'node:test';
import assert from 'node:assert/strict';
import { competitiveClassic, verifyClassic } from '../public/arcade-classics.js';

// Version-one fixtures are intentionally independent of the UI layout tables.
const finish = (game, actions, seed = 0) => verifyClassic(game, seed, actions, false);
const perfect = [
  ['stars', 0, [0,1,2,3,4]],
  ['rocket', 0, [0,1,2]],
  ['music', 0, [0,2,1,3]], ['music', 1, [3,1,2,0]],
  ['music', 2, [0,1,3,2]], ['music', 3, [1,2,0,3]],
  ['pairs', 0, [0,5,1,3,2,4]], ['pairs', 1, [0,4,1,5,2,3]], ['pairs', 2, [0,3,1,5,2,4]],
  ['flight', 0, [0,2,1,0,1]], ['flight', 1, [1,0,2,1,2]], ['flight', 2, [2,1,0,2,0]],
];

test('the five competitive film games replay every layout without a browser or clock', () => {
  for (const [game, seed, actions] of perfect) {
    Object.freeze(actions);
    const result = finish(game, actions, seed);
    assert.ok(competitiveClassic(game));
    assert.equal(result.done, true);
    assert.equal(result.won, true);
    assert.equal(result.score, 100);
    assert.equal(result.stats.mistakes, 0);
    assert.deepEqual(result, finish(game, actions, seed));
    assert.equal(finish(game, actions.slice(0, -1), seed), null);
    assert.equal(finish(game, [...actions, 0], seed), null);
  }
});

test('a first miss and a correction are replayable, locked pieces and extra moves are not', () => {
  assert.deepEqual(finish('rocket', [1,0,1,2]), {
    done: true, won: true, score: 75, stats: { moves: 4, mistakes: 1 },
  });
  assert.equal(finish('music', [3,0,2,1,3]).score, 80);
  assert.equal(finish('stars', [4,0,1,2,3,4]).stats.mistakes, 1);
  assert.equal(finish('pairs', [0,1,0,5,2,4,3,1]).score, 75);
  assert.equal(finish('stars', [0,0,1,2,3,4]), null);
  assert.equal(finish('rocket', [2,2,0,1,2]), null);
  assert.equal(finish('pairs', [0,0,0,5,1,3,2,4]), null);
  assert.equal(finish('pairs', [0,5,0,5,1,3,2,4]), null);
  assert.equal(finish('pairs', [0,5,1,3,4]), null);
  assert.equal(finish('music', [4,0,2,1,3]), null);
});

test('a flight ends on its third meteor, even before Earth, or finishes with hearts left', () => {
  assert.deepEqual(finish('flight', [1,1,0]), {
    done: true, won: false, score: 1, stats: { moves: 3, mistakes: 3, hearts: 0 },
  });
  assert.equal(finish('flight', [1,1,0,0]), null);
  assert.equal(finish('flight', [0,2,1,0,2]).score, 80);
  assert.equal(finish('flight', [3,2,1,0,1]), null);
});

test('AI and family only accept a local completion with no answers or variant', () => {
  for (const game of ['ai', 'family']) {
    assert.equal(competitiveClassic(game), false);
    assert.deepEqual(verifyClassic(game, 0, [], true), { done: true, won: true, score: 1, stats: {} });
    assert.equal(verifyClassic(game, 1, [], true), null);
    assert.equal(verifyClassic(game, 0, [0], true), null);
    assert.equal(verifyClassic(game, 0, [], false), null);
  }
});

test('unknown layouts, malformed or oversized replays cannot claim a score', () => {
  for (const seed of [-1, 0.5, 1, 2 ** 32, '0', NaN]) assert.equal(finish('rocket', [0,1,2], seed), null);
  assert.equal(finish('music', [0,2,1,3], 4), null);
  assert.equal(finish('flight', [0,2,1,0,1], 3), null);
  assert.equal(finish('pairs', [0,5,1,3,2,4], 3), null);
  for (const bad of [null, '012', [0,1,2.1], [0,1,'2'], [0,,2], [-1,0,1,2], [6,0,1,2], new Array(257)]) {
    assert.equal(finish('rocket', bad), null);
  }
  assert.equal(verifyClassic('stars', 0, [0,1,2,3,4], 0), null);
  assert.equal(verifyClassic('unknown', 0, [], true), null);
  assert.equal(competitiveClassic('unknown'), false);
});
