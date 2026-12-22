// The one shared world: the same start, the same steps and the same rules for every age, on every site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { ANIMALS } from '../playground/animals.js';
import { pieceSquares, rowsOf, squaresBetween, stepsBack, turned } from '../public/board-tools.js';
import { LONGER, MATCH_STEP, STEPS, WEEK_ANIMALS, sha256, tryNumber, weekOf, weekPuzzle, weekStart } from '../public/world-rules.js';
import { SHARED_FILES } from '../scripts/shared-world.mjs';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('every site carries the shared files, unchanged', () => {
  for (const [file, folders] of Object.entries(SHARED_FILES)) {
    for (const folder of folders) assert.equal(read(`${folder}/${file}`), read(`public/${file}`), `${folder}/${file}: run node scripts/shared-world.mjs`);
  }
});

test('six steps, each twice as wide, and a grown world lives nine times longer', () => {
  assert.deepEqual(STEPS.map((s) => s.size), [8, 16, 32, 64, 128, 256]);
  assert.deepEqual(STEPS.map((s) => s.gens), [6, 12, 24, 216, 1944, 17496]);
  assert.equal(LONGER, 9);
  assert.equal(STEPS[MATCH_STEP].size, 32);
});

test('a new world begins every Monday at midnight UTC, the same for everybody', () => {
  assert.equal(weekOf(Date.UTC(2026, 11, 14)), 1);
  assert.equal(weekOf(Date.UTC(2026, 11, 20, 23, 59, 59)), 1);
  assert.equal(weekOf(Date.UTC(2026, 11, 21)), 2);
  assert.equal(weekOf(Date.UTC(2020, 0, 1)), 1); // a wrong clock still gets a world
  assert.equal(new Date(Date.UTC(2026, 11, 21)).getUTCDay(), 1);
  assert.deepEqual(weekStart(2), weekStart(14)); // the twelve animals take turns
  assert.ok(weekStart(1).some(Boolean));
});

test('the week’s animals are the garden’s animals', () => {
  assert.deepEqual(WEEK_ANIMALS.map(({ name, rows }) => ({ name, rows: [...rows] })), ANIMALS.map(({ name, rows }) => ({ name, rows: [...rows] })));
});

test('SHA-256 agrees with the computer’s own, at every length around a block', () => {
  for (const n of [0, 1, 37, 55, 56, 63, 64, 65, 200]) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 31 + n) & 255);
    assert.equal(Buffer.from(sha256(bytes)).toString('hex'), createHash('sha256').update(bytes).digest('hex'), `${n} bytes`);
  }
});

test('a bag of seeds always grows the same world', () => {
  const puzzle = weekPuzzle(2, 3, 24, new Uint8Array(32 * 32));
  assert.equal(puzzle.target, 216);
  const once = tryNumber(puzzle, 0), twice = tryNumber(puzzle, 0);
  assert.equal(once.ok, twice.ok);
  assert.deepEqual(once.end, twice.end);
  assert.equal(once.end.length, 64 * 64);
  const lasting = Array.from({ length: 12 }, (_, k) => tryNumber(puzzle, k).ok);
  assert.ok(lasting.includes(true), 'the Island can be reached by hand');
});

test('the young pages’ world has no word about wallets, coins or money, and sends and keeps nothing', () => {
  const young = ['shared-world.js', 'world-rules.js', 'our-world.js'].map((f) => read(`playground/${f}`)).join('\n');
  for (const word of [/wallet/i, /\bcoins?\b/i, /\bfees?\b/i, /\bstak/i, /\bpay/i, /NFT/, /localStorage/, /fetch\(/]) assert.doesNotMatch(young, word);
});

test('a fast stroke leaves no gaps, and a piece lands around the square it was dropped on', () => {
  assert.deepEqual(squaresBetween(9, 13, 8), [9, 10, 11, 12, 13]);
  assert.deepEqual(squaresBetween(0, 27, 8), [0, 9, 18, 27]);
  assert.deepEqual(squaresBetween(5, 5, 8), [5, 5]);
  assert.deepEqual(pieceSquares(['.#.', '..#', '###'], 9, 8).sort((a, b) => a - b), [1, 10, 16, 17, 18]);
  assert.deepEqual(pieceSquares(['##', '##'], 0, 8).sort((a, b) => a - b), [0, 7, 56, 63]); // the board has no edges
  for (const rows of WEEK_ANIMALS.map((a) => a.rows)) assert.deepEqual(turned(turned(turned(turned(rows)))), [...rows]);
  assert.deepEqual(turned(['###', '#..']), ['##', '.#', '.#']);
  assert.deepEqual(rowsOf([[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]]), ['.#.', '..#', '###']);
});

test('undo goes back one change at a time and never onto another board', () => {
  let board = new Uint8Array(4);
  const steps = stepsBack(() => board, (then) => { board = then; });
  assert.equal(steps.undo(), false);
  steps.remember(); board = Uint8Array.of(1, 0, 0, 0);
  steps.remember(); steps.remember(); board = Uint8Array.of(1, 1, 0, 0);
  assert.equal(steps.undo(), true); assert.deepEqual([...board], [1, 0, 0, 0]);
  assert.equal(steps.undo(), true); assert.deepEqual([...board], [0, 0, 0, 0]);
  assert.equal(steps.undo(), false);
  steps.remember(); board = new Uint8Array(16);
  assert.equal(steps.undo(), false);
  assert.equal(board.length, 16);
});
