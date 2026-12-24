// The one shared world: the same start, the same steps and the same rules for every age, on every site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ANIMALS } from '../playground/animals.js';
import { pieceSquares, rowsOf, squaresBetween, stepsBack, turned } from '../public/board-tools.js';
import { FEWEST, MATCH_STEP, STEPS, WEEK_ANIMALS, cousin, field, grownBoard, measureBar, weekOf, weekStart } from '../public/world-rules.js';
import { createWorld, step } from '../public/life.js';
import { PIP_CELL, held, pipDraws, recordedStart, together } from '../public/duel.js';
import { LARGE_PIECES, PIECES, unitOf } from '../public/shared-world.js';
import { SHARED_FILES } from '../scripts/shared-world.mjs';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('every site carries the shared files, unchanged', () => {
  for (const [file, folders] of Object.entries(SHARED_FILES)) {
    for (const folder of folders) assert.equal(read(`${folder}/${file}`), read(`public/${file}`), `${folder}/${file}: run node scripts/shared-world.mjs`);
  }
});

test('six steps, each twice as wide', () => {
  assert.deepEqual(STEPS.map((s) => s.size), [8, 16, 32, 64, 128, 256]);
  assert.deepEqual(STEPS.map((s) => s.gens), [6, 12, 24, 216, 1944, 17496]);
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

/** A repeatable random source. @param {number} seed */
const dice = (seed) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return ((seed ^ (seed >>> 15)) >>> 0) / 4294967296; };
/** @param {number} n @param {() => number} roll @param {number} [part] */
const crowd = (n, roll, part = 0.3) => Uint8Array.from({ length: n * n }, () => (roll() < part ? (roll() < 0.5 ? 2 : PIP_CELL) : 0));
/** @param {Uint8Array} board @param {number} generations */
const barOf = (board, generations) => { const work = measureBar(board, generations); for (;;) { const now = work.next(); if (now.done) return now.value; } };

test('the fast world is life.js, square by square and colour by colour, also after it has settled', () => {
  for (const n of [16, 32, 64]) {
    let board = crowd(n, dice(n));
    const world = field(board, 2), leap = field(board, 2);
    for (let g = 1; g <= 900; g++) { board = step(board, n); world.run(1); if (g % 60 === 0) assert.deepEqual(world.board(), board, `${n} wide, generation ${g}`); }
    leap.run(900);
    assert.deepEqual(leap.board(), board);
    assert.equal(leap.count(), board.filter(Boolean).length);
    if (n === 32) { // a few thousand generations on it only blinks, and the run leaps over the rest
      leap.run(5000); world.run(4999); world.run(1);
      assert.deepEqual(leap.board(), world.board()); assert.equal(leap.gen, 5900);
    }
  }
});

test('the fast world skips only squares that stand still: nearly empty, blinking, wandering and dying worlds', () => {
  const n = 128, at = (...squares) => { const board = new Uint8Array(n * n); for (const [x, y, colour] of squares) board[y * n + x] = colour; return board; };
  const glider = [[60, 60, 2], [61, 61, 2], [59, 62, 2], [60, 62, PIP_CELL], [61, 62, 2]];
  const worlds = { empty: at(), dying: at([5, 5, 2], [6, 5, PIP_CELL]), block: at([0, 0, 2], [127, 0, 2], [0, 127, PIP_CELL], [127, 127, PIP_CELL]),
    blinking: at([31, 9, 2], [32, 9, PIP_CELL], [33, 9, 2]), wandering: at(...glider, [90, 90, 2], [91, 90, 2], [92, 90, PIP_CELL]) };
  for (const [name, start] of Object.entries(worlds)) {
    let board = start;
    const world = field(start, 2), leap = field(start, 2);
    for (let g = 1; g <= 601; g++) { board = step(board, n); world.run(1); if (g < 9 || g % 50 === 0) assert.deepEqual(world.board(), board, `${name}, generation ${g}`); }
    leap.run(601);
    assert.deepEqual(leap.board(), board, name);
    assert.equal(leap.count(), board.filter(Boolean).length, name);
  }
});

test('the board grows to twice its width, with the old world in the middle', () => {
  const old = crowd(16, dice(4)), next = grownBoard(old);
  assert.equal(next.length, 32 * 32);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) assert.equal(next[(y + 8) * 32 + x + 8], old[y * 16 + x]);
  assert.equal(next.filter(Boolean).length, old.filter(Boolean).length);
});

test('the bar is the same for the same board, and never the answer itself', () => {
  const board = crowd(32, dice(8));
  assert.equal(barOf(board, 24), barOf(board, 24));
  assert.equal(barOf(new Uint8Array(64), 6), FEWEST);
  const near = cousin(board, dice(3));
  assert.equal(near.filter(Boolean).length, board.filter(Boolean).length);
  assert.notDeepEqual(near, board);
});

test('survive or die is a real question: both happen often, however much is drawn', () => {
  for (const size of [8, 16, 32, 64]) for (const part of [0.1, 0.22, 0.4]) {
    const roll = dice(size * 100 + part * 10), { gens } = /** @type {{ gens: number }} */ (STEPS.find((s) => s.size === size)), games = 60;
    let lived = 0;
    for (let k = 0; k < games; k++) {
      const mine = Uint8Array.from({ length: size * size }, () => (roll() < part ? 1 : 0)), board = together(mine, pipDraws(mine, size, k, new Uint8Array(size * size)), 1);
      const world = field(board); world.run(gens);
      if (world.count() >= barOf(board, gens)) lived++;
    }
    assert.ok(lived > games * 0.25 && lived < games * 0.8, `${size} wide, ${part} drawn: ${lived} of ${games} survived`);
  }
});

test('Pip draws around the world that is there, with no more squares than the player', () => {
  for (let k = 1; k < 20; k++) {
    const roll = dice(k), land = grownBoard(crowd(16, roll)), mine = land.map((v) => (!v && roll() < 0.1 ? 1 : 0)), his = pipDraws(mine, 32, k, land);
    assert.ok(held(his, 1) > 0 && held(his, 1) <= held(mine, 1));
    assert.ok(!his.some((v, i) => v && (mine[i] || land[i])));
  }
});

test('the units do what their names say', () => {
  const unit = (/** @type {string} */ name) => /** @type {{ rows: readonly string[] }} */ ([...PIECES, ...LARGE_PIECES].find((u) => u.name === name)).rows;
  /** @param {string} name @param {number} n */
  const alone = (name, n) => { const b = new Uint8Array(n * n); for (const i of pieceSquares(unit(name), (n / 2) * n + n / 2, n)) b[i] = 1; return b; };
  for (const u of [...PIECES, ...LARGE_PIECES]) assert.ok(u.rows.every((r) => r.length === u.rows[0].length), u.name);
  assert.deepEqual([createWorld(alone('Beacon', 32)).finish().period, createWorld(alone('Pulsar', 32)).finish().period], [2, 3]);
  for (const [name, wide] of /** @type {[string, number][]} */ ([['Spaceship', 5], ['Big spaceship', 7]])) { // two squares along in four generations
    const start = alone(name, 32); let now = start;
    for (let g = 0; g < 4; g++) now = step(now, 32);
    assert.equal(held(now, 1), held(start, 1), name);
    assert.ok([2, -2].some((by) => now.every((v, i) => v === start[Math.floor(i / 32) * 32 + ((i % 32) + by + 32) % 32])), `${name}, ${wide} wide`);
  }
  let gun = alone('Glider gun', 128);
  const first = held(gun, 1);
  for (let g = 0; g < 30; g++) gun = step(gun, 128);
  assert.equal(held(gun, 1), first + 5, 'one glider more after thirty generations');
});

test('a drawing can be kept as a unit of its own', () => {
  const cells = new Uint8Array(256);
  for (const i of [17, 18, 33]) cells[i] = 1;
  assert.deepEqual(unitOf(cells), ['##', '#.']);
  assert.equal(unitOf(new Uint8Array(64)), null);
  const wide = new Uint8Array(128 * 128); wide[0] = wide[100] = 1;
  assert.equal(unitOf(wide), null);
});

test('a kept Meadow comes back as the board it was, and a damaged one not at all', () => {
  const board = crowd(32, dice(5)), record = { small: '', big: '', start: board.join('') };
  assert.deepEqual(recordedStart('', '', record, 2), board);
  assert.equal(recordedStart('', '', { ...record, start: record.start.slice(1) }, 2), null);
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
