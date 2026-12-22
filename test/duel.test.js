// The match against Pip: his squares, his prophecy, the points, and what stays on the device.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MARKS, PIP_CELL, held, matchResult, decidedBy, newFoe, pipDraws, pipProphecy, placeMatch, recordedStart, together } from '../public/duel.js';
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

test('a match adds up the prophecy, the squares at the end and the player’s survival', () => {
  /** @param {number} mine @param {number} his */
  const ended = (mine, his) => ({ board: [...Array(mine).fill(3), ...Array(his).fill(PIP_CELL), 0], alive: mine + his > 0 });
  const even = matchResult(ended(10, 10), 'lives', 'lives', 3, 20);
  assert.deepEqual(even, { you: { squares: 10, prophecy: 10, share: 5, points: 18 }, pip: { squares: 10, prophecy: 10, share: 5, points: 15 }, survived: 50, bonus: 3, won: true });
  // Pip's life survives and he holds more, but enough of the player's life lasted.
  assert.equal(matchResult(ended(20, 30), 'lives', 'lives', 3, 20).won, true);
  assert.equal(matchResult(ended(4, 30), 'lives', 'lives', 3, 20).won, false);
  assert.equal(matchResult(ended(20, 30), 'dies', 'lives', 3, 20).won, false, 'a wrong prophecy still costs the match');
  assert.equal(matchResult(ended(60, 10), 'lives', 'lives', 3, 20).bonus, 5, 'growing past the drawing adds nothing more');
  const empty = createWorld(new Uint8Array(1024)).finish();
  assert.equal(matchResult(empty, 'dies', 'dies', 3, 0).won, null);
  assert.equal(matchResult(empty, 'dies', 'lives', 3, 5).won, true);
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

test('Pip names the reason that decided the match', () => {
  /** @param {number} squares @param {number} prophecy */
  const side = (squares, prophecy) => ({ squares, prophecy, share: 0, points: 0 });
  /** @param {import('../public/duel.js').Side} you @param {import('../public/duel.js').Side} pip @param {boolean | null} won */
  const why = (you, pip, won) => decidedBy({ you, pip, won, survived: 0, bonus: 0 });
  assert.equal(why(side(5, 10), side(5, 10), null), 'even');
  assert.equal(why(side(0, 10), side(0, 0), true), 'prophecy'); // an empty board: nobody's squares were stronger
  assert.equal(why(side(9, 0), side(4, 10), false), 'prophecy'); // Pip holds fewer squares, so he did not eat any
  assert.equal(why(side(4, 10), side(9, 10), true), 'survived');
  assert.equal(why(side(9, 0), side(1, 10), true), 'squares');
  assert.equal(why(side(1, 0), side(9, 10), false), 'squares');
});
