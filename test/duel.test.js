// The match against Pip: his squares, his prophecy, the points, and what stays on the device.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COUNTS, MARKS, MOST, PIP_CELL, decidedBy, ending, held, lastSquares, matchResult, newFoe, pipAnswers, placeMatch, recordedStart, squarePoints } from '../public/duel.js';
import { createWorld, place, population, step } from '../public/life.js';
import { duelWords } from '../public/duel-words.js';
import { LANGUAGES } from '../public/config.js';
import { inEveryLanguage, isAnimal } from '../public/i18n.js';
import { ANSWERS, beginnerWins, picker, play, search } from '../scripts/try-pip.mjs';

/** @param {number} size @param {(i: number) => boolean} alive */
const drawing = (size, alive) => Uint8Array.from({ length: size * size }, (_, i) => (alive(i) ? 1 : 0));
/** Drawings of every density up to the most a player may draw. @param {number} k */
const some = (k) => ({ small: drawing(8, (i) => (i * 7919 + k * 31) % 20 < k % 10), big: drawing(16, (i) => (i * 6271 + k * 17) % 27 < k % 11) });

test('Pip answers on the bigger board only, on empty squares, with as many as the player drew or up to 5% fewer', () => {
  for (let k = 0; k < 60; k++) {
    const { small, big } = some(k), used = population(small) + population(big), { big: his, guess } = pipAnswers(small, big, k), count = population(his);
    assert.equal(his.length, 256);
    assert.ok(count <= used && count >= Math.min(used * 0.95, 256 - population(big)), `${count} against ${used}`);
    assert.ok(!big.some((on, i) => on && his[i]), 'never on a square the player drew');
    assert.ok(COUNTS.includes(guess));
  }
  const full = pipAnswers(drawing(8, () => true), drawing(16, () => true), 1);
  assert.equal(population(full.big), 0, 'there is no room left');
  // The most a player may draw always leaves him room for all of his.
  assert.ok(MOST.small + MOST.big <= 256 - MOST.big);
});

test('the same drawings get the same answer within a match, and another match can differ', () => {
  const { small, big } = some(7);
  assert.deepEqual(pipAnswers(small, big, 42), pipAnswers(small, big, 42));
  assert.notDeepEqual(pipAnswers(small, big, 42), pipAnswers(small, big, 43));
  small[0] ^= 1;
  assert.notDeepEqual(pipAnswers(small, big, 42).big, pipAnswers(some(7).small, big, 42).big, 'he answers both drawings');
});

test('what Pip plays in his head is what the board does', () => {
  for (let k = 0; k < 60; k++) {
    const { small, big } = some(k), his = pipAnswers(small, big, k).big;
    const { board } = createWorld(placeMatch(small, big, { small: new Uint8Array(64), big: his }, 2)).finish();
    assert.deepEqual(lastSquares(small, big, his), { mine: held(board, 2), his: held(board, PIP_CELL) });
  }
});

test('both colours follow the same rules of life, and nobody’s squares change sides at the start', () => {
  const small = drawing(8, (i) => i % 4 === 0), big = drawing(16, (i) => i % 5 === 0), foe = newFoe(7, MARKS + 2);
  assert.equal(foe.mark, 2);
  Object.assign(foe, pipAnswers(small, big, foe.seed));
  const board = placeMatch(small, big, foe, 2);
  assert.equal(held(board, 2), held(small, 1) + held(big, 1));
  assert.equal(held(board, PIP_CELL), held(foe.big, 1));
  const plain = place(small, big.map((v, i) => v || foe.big[i]));
  assert.deepEqual(step(board).map((v) => (v ? 1 : 0)), step(plain));
  assert.deepEqual(recordedStart(small.join(''), big.join(''), { small: foe.small.join(''), big: foe.big.join('') }, 2), board);
  // A match from before, when he drew on both boards, still opens.
  assert.equal(held(/** @type {Uint8Array} */ (recordedStart(small.join(''), big.join(''), { small: '01'.repeat(32), big: '0'.repeat(256), guess: 'lives' }, 2)), PIP_CELL), 32);
  assert.equal(recordedStart(small.join(''), big.join(''), { small: 'x', big: '' }, 2), null);
});

test('a prophecy has three answers', () => {
  assert.deepEqual([13, 14, 25, 26].map((end) => ending(20, end)), ['few', 'same', 'same', 'more']);
  assert.equal(ending(20, 0), 'few');
});

test('a match adds up the prophecy, the squares at the end and what survived, by one rule for both', () => {
  /** @param {number} mine @param {number} his */
  const ended = (mine, his) => [...Array(mine).fill(3), ...Array(his).fill(PIP_CELL), 0];
  const even = matchResult(ended(10, 10), 'few', 'few', 3, 20, 20);
  assert.deepEqual(even.you, { squares: 10, share: 5, survived: 50, bonus: 3, prophecy: 10, points: 18 });
  assert.deepEqual(even.pip, even.you);
  assert.equal(even.truth, 'few');
  assert.equal(even.won, null);
  assert.equal(matchResult(ended(10, 10), 'few', 'same', 3, 20, 20).won, true);
  assert.equal(matchResult(ended(10, 10), 'more', 'few', 3, 20, 20).won, false);
  assert.equal(matchResult(ended(60, 10), 'more', 'more', 3, 20, 20).you.bonus, 5, 'growing past the drawing adds nothing more');
  assert.deepEqual(squarePoints(0, 0, 5, 5), { you: { squares: 0, share: 0, survived: 0, bonus: 0 }, pip: { squares: 0, share: 0, survived: 0, bonus: 0 } });
});

// The drawings that won most against his older ways to draw, and the best a long search found against this one
// (scripts/try-pip.mjs). None may win more than 70 in 100, whatever is foretold; 120 matches are only that exact to 5.
test('no known drawing beats Pip nearly every time', () => {
  /** @param {string[]} rows @param {number} n @param {[number, number][]} at */
  const put = (rows, n, at) => { const board = new Uint8Array(n * n); for (const [x, y] of at) rows.forEach((row, dy) => [...row].forEach((c, dx) => { if (c === '#') board[(y + dy) * n + x + dx] = 1; })); return board; };
  const r = ['.##', '##.', '.#.'], corner = ['#.', '##'], t = ['###', '.#.'], pick = picker(3);
  const none = new Uint8Array(64), nothing = new Uint8Array(256);
  for (const [name, small, big] of /** @type {[string, Uint8Array, Uint8Array][]} */ ([
    ['three in a row on both boards', put(['###'], 8, [[2, 3]]), put(['###'], 16, [[6, 7]])],
    ['three r-pentominoes', put(r, 8, [[3, 3]]), put(r, 16, [[3, 6], [10, 6]])],
    ['a corner, far from him', put(corner, 8, [[1, 6]]), nothing],
    ['a T, far from him', put(t, 8, [[2, 6]]), nothing],
    ['a corner beside his board', none, put(corner, 16, [[14, 7]])],
    ['a row of ten', none, put(['##########'], 16, [[3, 7]])],
    ['a corner on both boards', put(corner, 8, [[5, 2]]), put(['##', '.#'], 16, [[10, 4]])],
  ])) {
    const won = play({ small, big }, 120, pick);
    assert.ok(Math.max(...won) <= 90, `${name}: ${ANSWERS.map((answer, i) => `${answer} ${won[i]}`)} of 120`);
  }
});

test('a short search finds no such drawing either, and a beginner has a fair chance', () => {
  let looks = 0;
  const found = search(5, () => ++looks > 90);
  assert.ok(Math.max(...found.won) / found.played <= 0.75, `${found.won} of ${found.played}\n${found.small}\n${found.big}`); // 100 matches are not exact
  const wins = beginnerWins(400, 9);
  assert.ok(wins >= 36 && wins <= 56, `${wins}%`);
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
  const side = (squares, prophecy) => ({ squares, prophecy, share: 0, survived: 0, bonus: 0, points: 0 });
  /** @param {import('../public/duel.js').Side} you @param {import('../public/duel.js').Side} pip @param {boolean | null} won */
  const why = (you, pip, won) => decidedBy({ you, pip, won });
  assert.equal(why(side(5, 10), side(5, 10), null), 'even');
  assert.equal(why(side(0, 10), side(0, 0), true), 'prophecy'); // an empty board: nobody's squares were stronger
  assert.equal(why(side(9, 0), side(4, 10), false), 'prophecy'); // Pip holds fewer squares, so he did not eat any
  assert.equal(why(side(4, 10), side(9, 10), true), 'survived');
  assert.equal(why(side(9, 0), side(1, 10), true), 'squares');
  assert.equal(why(side(1, 0), side(9, 10), false), 'squares');
  assert.equal(why(side(6, 10), side(6, 10), false), 'close'); // as many squares, but more of his own life survived
  assert.equal(why(side(6, 0), side(5, 0), false), 'close');
});
