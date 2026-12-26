// The one shared world: the same start, the same steps and the same rules for every age, on every site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ANIMALS } from '../playground/animals.js';
import { pieceSquares, rowsOf, squaresBetween, stepsBack, turned } from '../public/board-tools.js';
import { BEEP_CELL, OWN_UNITS, PIECES, PRIZES, RIVALS, STEPS, WEEK_ANIMALS, cellOf, costOf, dice, field, grownBoard, patternsOf, othersDraw, rivalAdds, rivalDraws, rivalSeed, sidesOf, unitOf, weekOf, weekStart, SETTLES, widerBoard } from '../public/world-rules.js';
import { lampRule, lampsAmong } from '../public/world-seed.js';
import { createWorld, step } from '../public/life.js';
import { PIP_CELL, held, recordedStart } from '../public/duel.js';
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
  assert.equal(PRIZES.length, STEPS.length - 1); // a prize for every round that has another one after it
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

const SIDES = [2, PIP_CELL, BEEP_CELL];
/** @param {number} n @param {() => number} roll @param {number} [part] */
const crowd = (n, roll, part = 0.3) => Uint8Array.from({ length: n * n }, () => (roll() < part ? SIDES[Math.floor(roll() * SIDES.length)] : 0));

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
  const worlds = { empty: at(), dying: at([5, 5, 2], [6, 5, PIP_CELL]), block: at([0, 0, 2], [127, 0, 2], [0, 127, BEEP_CELL], [127, 127, PIP_CELL]),
    blinking: at([31, 9, 2], [32, 9, PIP_CELL], [33, 9, 2]), wandering: at(...glider, [90, 90, 2], [91, 90, BEEP_CELL], [92, 90, PIP_CELL]) };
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

/** @param {'pip' | 'beep'} who @param {Uint8Array} board @param {number} used @param {number} gens @param {number} seed */
const drawingOf = (who, board, used, gens, seed) => { const work = rivalDraws(who, board, 2, used, gens, seed); for (;;) { const now = work.next(); if (now.done) return now.value; } };
/** The player lays units anywhere on the free ground, without any plan. @param {Uint8Array} land @param {number} ink @param {readonly { rows: readonly string[] }[]} units @param {() => number} roll */
function laysUnits(land, ink, units, roll) {
  const n = Math.sqrt(land.length), mine = new Uint8Array(land.length);
  for (let k = 0, left = ink; k < 200; k++) {
    const { rows } = units[Math.floor(roll() * units.length)], squares = pieceSquares(rows, Math.floor(roll() * land.length), n);
    if (squares.length > left || squares.some((i) => land[i] || mine[i])) continue;
    for (const i of squares) mine[i] = 1;
    left -= squares.length;
  }
  return mine;
}

test('Pip and Beep draw on free ground, with no more squares than the player, and the same again for the same board', () => {
  for (const who of /** @type {const} */ (['pip', 'beep'])) for (let k = 1; k < 8; k++) {
    const roll = dice(k), board = grownBoard(crowd(16, roll)).map((v) => v || (roll() < 0.1 ? 2 : 0)), used = 40;
    const drawn = drawingOf(who, board, used, 24, k);
    assert.ok(held(drawn, 1) > 0 && held(drawn, 1) <= used, `${who} drew ${held(drawn, 1)}`);
    assert.ok(!drawn.some((v, i) => v && board[i]), `${who} drew on a square that was taken`);
    assert.deepEqual(drawingOf(who, board, used, 24, k), drawn);
  }
});

test('at half-time Pip and Beep each add at most one unit, on free ground', () => {
  for (const who of /** @type {const} */ (['pip', 'beep'])) for (let k = 1; k < 8; k++) {
    const board = crowd(32, dice(k), 0.12), added = [...rivalAdds(who, board, 2, 12, k)];
    assert.ok(added.length > 0 && added.length <= 40 && added.every((i) => !board[i]), who);
    assert.equal(new Set(added).size, added.length);
  }
});

test('in the shared world Pip helps, and Beep draws no more than the player and Pip together', () => {
  const all = (/** @type {Generator<void, Uint8Array, void>} */ work) => { for (;;) { const now = work.next(); if (now.done) return now.value; } };
  for (const size of [8, 32, 64]) {
    const board = crowd(size, dice(size), 0.08), closed = new Uint8Array(size * size).fill(1, 0, size), used = Math.floor(size * size / 8);
    const theirs = all(othersDraw(board, 2, used, 24, 5, closed)), pip = held(theirs, PIP_CELL), beep = held(theirs, BEEP_CELL);
    assert.ok(pip > 0 && pip <= Math.round(used / 2), `${size} wide: Pip draws ${pip} of ${used}`);
    assert.ok(beep > 0 && beep <= used + Math.round(used / 2), `${size} wide: Beep draws ${beep}`);
    assert.ok(theirs.every((v, i) => !v || (!board[i] && !closed[i])), 'only on free ground outside the dashed lines');
    assert.deepEqual(all(othersDraw(board, 2, used, 24, 5, closed)), theirs, 'the same board gets the same answer');
  }
  assert.deepEqual(sidesOf(Uint8Array.of(0, 2, PIP_CELL, BEEP_CELL, 1)), [3, 1]);
});
test('the player and Pip can beat Beep and can lose to him, when units are laid without a plan', () => {
  const games = 16, steps = STEPS.slice(0, 4), won = steps.map(() => 0);
  for (let k = 0; k < games; k++) {
    const roll = dice(k + 1);
    let land = new Uint8Array(64);
    for (const [level, { gens, ink }] of steps.entries()) {
      const mine = level ? laysUnits(land, ink, patternsOf(Math.ceil(level / 2)), roll) : weekStart(k + 1), board = land.map((v, i) => v || (mine[i] ? 2 : 0));
      const work = othersDraw(board, 2, held(mine, 1), gens, rivalSeed(k + 1));
      let now = work.next(); while (!now.done) now = work.next();
      now.value.forEach((v, i) => { if (v) board[i] = v; });
      const world = field(board, 2);
      world.run(gens);
      const end = world.board(), [two, beep] = sidesOf(end);
      if (two > beep) won[level]++;
      land = grownBoard(end);
    }
  }
  const all = won.slice(1).reduce((a, b) => a + b, 0), played = games * (steps.length - 1);
  assert.ok(all > played * 0.3 && all < played * 0.75, `${all} of ${played} rounds won: ${won}`);
});
test('in the desktop app every opponent can be beaten and can be lost to, by somebody who lays units without a plan', () => {
  const won = { pip: 0, world: 0, beep: 0 }, games = 24, steps = STEPS.slice(0, 4);
  for (let k = 0; k < games; k++) for (const who of RIVALS) {
    const roll = dice(k + 1);
    let land = new Uint8Array(64);
    for (const [level, { size, gens, ink, goals }] of steps.entries()) {
      const mine = level ? laysUnits(land, ink, patternsOf(Math.ceil(level / 2)), roll) : weekStart(k + 1), board = land.map((v, i) => v || (mine[i] ? 2 : 0));
      if (who !== 'world') drawingOf(who, board, held(mine, 1), gens, rivalSeed(k + 1)).forEach((v, i) => { if (v) board[i] = cellOf(who); });
      const world = field(board, 2);
      world.run(gens);
      const end = world.board(), alive = end.filter(Boolean).length;
      if (level && (who === 'beep' ? held(end, 2) > held(end, BEEP_CELL) : alive >= goals[who])) won[who]++;
      assert.ok(who === 'pip' || !end.includes(PIP_CELL), `${size} wide: only the players of this round are on the board`);
      land = grownBoard(end);
    }
  }
  const played = games * (steps.length - 1);
  for (const who of RIVALS) assert.ok(won[who] > played * 0.2 && won[who] < played * 0.9, `${who}: ${won[who]} of ${played} rounds won`);
});

test('the week’s start fits the squares of the first round, and every unit the round it is won for', () => {
  for (let week = 1; week <= 12; week++) assert.ok(held(weekStart(week), 1) <= STEPS[0].ink, `world ${week}`);
  PRIZES.forEach((units, won) => { for (const u of units) assert.ok(costOf(u.rows) <= STEPS[won + 1].ink, u.name); });
  assert.equal(patternsOf(0).length, PIECES.length);
  assert.equal(patternsOf(PRIZES.length).length, PIECES.length + PRIZES.flat().length);
  assert.equal(costOf(['.#.', '..#', '###']), 5);
  assert.ok(OWN_UNITS > 0);
});

const ALL = patternsOf(PRIZES.length);
test('the units do what their names say', () => {
  const unit = (/** @type {string} */ name) => /** @type {{ rows: readonly string[] }} */ (ALL.find((u) => u.name === name)).rows;
  /** @param {string} name @param {number} n */
  const alone = (name, n) => { const b = new Uint8Array(n * n); for (const i of pieceSquares(unit(name), (n / 2) * n + n / 2, n)) b[i] = 1; return b; };
  for (const u of ALL) assert.ok(u.rows.every((r) => r.length === u.rows[0].length), u.name);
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

test('a Meadow kept before the rules changed comes back as the board it was, and a damaged one not at all', () => {
  const board = crowd(32, dice(5)).map((v) => (v === BEEP_CELL ? 0 : v)), record = { small: '', big: '', start: board.join('') };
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

test('past 256 the world grows around the corner where it ended, and the new ground is shared out evenly', () => {
  for (const was of [256, 512]) {
    const old = crowd(was, dice(was)), next = widerBoard(old, 1, 9), fresh = [0, 0], from = was - 256;
    assert.equal(next.length, 512 * 512);
    for (let i = 0; i < next.length; i++) {
      const x = i % 512, y = i >> 9;
      if (x < 256 && y < 256) assert.equal(next[i], old[(from + y) * was + from + x]);
      else if (next[i]) fresh[next[i] === BEEP_CELL ? 1 : 0]++;
    }
    const alive = (fresh[0] + fresh[1]) / (512 * 512 * 3 / 4);
    assert.ok(alive > 0.36 && alive < 0.39, `three squares in eight live, not ${alive}`);
    assert.ok(Math.abs(fresh[0] / fresh[1] - 1) < 0.05, `the two sides begin with ${fresh}`);
    assert.deepEqual(widerBoard(old, 1, 9), next);
  }
});

test('the ten lanterns of a wide board stand on empty ground, apart from one another', () => {
  for (let round = 0; round < 4; round++) {
    const life = field(widerBoard(crowd(256, dice(round)), 1, round), 1);
    life.run(SETTLES);
    const board = life.board(), lamps = lampsAmong(board, dice(round)), { many, near } = lampRule(6), n = 512;
    assert.equal(lamps.length, many);
    for (const [k, i] of lamps.entries()) {
      for (let y = -near; y <= near; y++) for (let x = -near; x <= near; x++) assert.equal(board[(((i >> 9) + y + n) % n) * n + (i % n + x + n) % n], 0);
      for (const j of lamps.slice(0, k)) {
        const far = Math.max(...[i % n - j % n, (i >> 9) - (j >> 9)].map((d) => Math.min(Math.abs(d), n - Math.abs(d))));
        assert.ok(far > 2 * near, `two lanterns are ${far} apart`);
      }
    }
  }
});
