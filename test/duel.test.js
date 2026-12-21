// The match against Pip: his squares, his prophecy, the points, and what stays on the device.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MARKS, PIP_CELL, held, matchResult, newFoe, pipDraws, pipProphecy, placeMatch, recordedStart, together } from '../public/duel.js';
import { createWorld, place, step } from '../public/life.js';
import { duelWords } from '../public/duel-words.js';
import { LANGUAGES } from '../public/config.js';
import { inEveryLanguage, isAnimal } from '../public/i18n.js';

/** @param {number} size @param {(i: number) => boolean} alive */
const drawing = (size, alive) => Uint8Array.from({ length: size * size }, (_, i) => (alive(i) ? 1 : 0));

test('Pip never uses more squares than the player, and only empty ones', () => {
  for (const size of [8, 16]) for (let density = 0; density <= 10; density++) for (let seed = 1; seed < 20; seed++) {
    const mine = drawing(size, (i) => (i * 7919 + seed * 31) % 10 < density), used = held(mine, 1);
    const his = pipDraws(mine, size, seed), count = held(his, 1);
    assert.ok(count <= used && count <= mine.length - used, `${count} against ${used}`);
    if (used && used < mine.length) assert.ok(count > 0, 'he always answers when there is room');
    assert.ok(!mine.some((on, i) => on && his[i]), 'never on a square the player drew');
  }
});

test('the same drawing gets the same answer within a match, and another match can differ', () => {
  const mine = drawing(16, (i) => i % 3 === 0);
  assert.deepEqual(pipDraws(mine, 16, 42), pipDraws(mine, 16, 42));
  assert.notDeepEqual(pipDraws(mine, 16, 42), pipDraws(mine, 16, 43));
});

test('both colours follow the same rules of life, and nobody’s squares change sides at the start', () => {
  const small = drawing(8, (i) => i % 4 === 0), big = drawing(16, (i) => i % 5 === 0), foe = newFoe(7, MARKS + 2);
  assert.equal(foe.mark, 2);
  foe.small = pipDraws(small, 8, foe.seed); foe.big = pipDraws(big, 16, foe.seed);
  const board = placeMatch(small, big, foe, 2);
  assert.equal(held(board, 2), held(small, 1) + held(big, 1));
  assert.equal(held(board, PIP_CELL), held(foe.small, 1) + held(foe.big, 1));
  const plain = place(small.map((v, i) => v || foe.small[i]), big.map((v, i) => v || foe.big[i]));
  assert.deepEqual(step(board).map((v) => (v ? 1 : 0)), step(plain));
  assert.deepEqual(recordedStart(small.join(''), big.join(''), { small: foe.small.join(''), big: foe.big.join('') }, 2), board);
  assert.equal(recordedStart(small.join(''), big.join(''), { small: 'x', big: '' }, 2), null);
});

test('his prophecy comes from the board, not from the player', () => {
  assert.equal(pipProphecy(new Uint8Array(1024)), 'dies');
  assert.equal(pipProphecy(place(new Uint8Array(64), drawing(16, (i) => i % 16 < 8 && i % 3 === 0))), 'lives');
});

test('one point for the prophecy and one for more squares; equal points are a draw', () => {
  const run = { board: together([1, 1, 0, 0], [0, 0, 1, 0], 3), alive: true };
  assert.deepEqual(matchResult(run, 'lives', 'lives', 3), { you: { prophecy: true, squares: 2, points: 2 }, pip: { prophecy: true, squares: 1, points: 1 }, won: true });
  assert.equal(matchResult(run, 'dies', 'lives', 3).won, null);
  assert.equal(matchResult({ board: [4, 4, 3], alive: true }, 'dies', 'lives', 3).won, false);
  const empty = createWorld(new Uint8Array(1024)).finish();
  assert.equal(matchResult(empty, 'dies', 'dies', 3).won, null);
  assert.equal(matchResult(empty, 'dies', 'lives', 3).won, true);
});

test('the match is told in every human language, with its numbers', () => {
  const locales = Object.keys(LANGUAGES).filter((code) => code !== 'en' && !isAnimal(code));
  assert.deepEqual(Object.keys(duelWords).sort(), locales.sort());
  for (const key of Object.keys(duelWords.cs)) for (const code of locales) {
    const words = inEveryLanguage(key)[code];
    assert.ok(words?.trim(), `${code}: ${key}`);
    assert.deepEqual((words.match(/\{\w+\}/g) || []).sort(), (key.match(/\{\w+\}/g) || []).sort(), `${code}: ${key}`);
  }
});
