// Worlds from a code: the same everywhere, never without a way to every lantern, and shaped by what a player draws.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { pieceSquares, turned } from '../public/board-tools.js';
import { BEEP_CELL, STEPS, dice, field, grownBoard, rivalAdds, rivalDraws, weekOf } from '../public/world-rules.js';
import { PIP_CELL } from '../public/duel.js';
import { step } from '../public/life.js';
import { freshWorld, placeAsText, placeFrom } from '../public/shared-world.js';
import { GROUND, LAMPS, SAND, WORLDS, animalIn, apartOn, closedIn, codeOf, gameAsText, groundIn, kindsOf, lampsIn, landShare, leaveMarks, liftIsland, startIn, starsOf, thriftOf, weekWith, worldOf, worldOfWeek } from '../public/world-seed.js';

/** Some worlds from everywhere among the codes. @param {number} many */
const some = (many) => Array.from({ length: many }, (_, k) => (k * 7919 + 3) * 97711 % WORLDS);
const count = (/** @type {Uint8Array} */ cells) => cells.reduce((sum, v) => sum + (v ? 1 : 0), 0);

test('a code and its world belong together, however it is typed', () => {
  for (const world of [0, 1, WORLDS - 1, ...some(300)]) {
    const code = codeOf(world);
    assert.match(code, /^[2-9CDFGHJKMNPQRTVWX]{3}-[2-9CDFGHJKMNPQRTVWX]{4}$/);
    assert.equal(worldOf(code), world);
    assert.equal(worldOf(` ${code.toLowerCase().replace('-', ' ')} `), world);
  }
  for (const wrong of ['', 'abc', '2222-2222', 'AEI-OUAE', '<b>']) assert.equal(worldOf(wrong), null, wrong);
});

test('one wrong sign is noticed', () => {
  for (const world of some(40)) {
    const code = codeOf(world).replace('-', '');
    for (let i = 0; i < 7; i++) for (const sign of '23456789CDFGHJKMNPQRTVWX') if (sign !== code[i]) assert.equal(worldOf(code.slice(0, i) + sign + code.slice(i + 1)), null);
  }
});

test('every week has a world of its own, with that week’s animal', () => {
  const weeks = Array.from({ length: 520 }, (_, k) => k + 1), worlds = weeks.map(worldOfWeek);
  assert.equal(new Set(worlds).size, worlds.length);
  weeks.slice(0, 24).forEach((week) => assert.equal(worldOfWeek(week) % 12, (week - 1) % 12));
  const now = Date.UTC(2027, 5, 1);
  assert.equal(weekWith(worldOfWeek(3), now), 3);
  assert.equal(weekWith(worldOfWeek(weekOf(now) + 1), now), 0); // next week's stays a surprise
  assert.equal(animalIn(worldOfWeek(1)).name, 'Rat');
});

test('a world never changes: its start, its lanterns and its ground', () => {
  const hash = createHash('sha256');
  for (const world of [0, 1, 12345, WORLDS - 1]) {
    hash.update(startIn(world)).update(groundIn(world).high).update(groundIn(world).woods);
    for (let s = 0; s < STEPS.length; s++) hash.update(lampsIn(world, s).join());
  }
  // A change here gives every code that somebody wrote down another world. Change it only on purpose.
  assert.equal(hash.digest('hex').slice(0, 16), '0136d2333ae685b0');
});

test('lanterns stand on new ground, apart from one another, and never on something alive', () => {
  for (const world of some(60)) STEPS.forEach(({ size: n }, s) => {
    const lamps = lampsIn(world, s), closed = closedIn(world, s), { many, near } = LAMPS[s];
    assert.equal(new Set(lamps).size, many);
    lamps.forEach((a, k) => lamps.slice(k + 1).forEach((b) => assert.ok(apartOn(a, b, n) > 2 * near, 'their closed squares do not overlap')));
    assert.equal(count(closed), many * (2 * near + 1) ** 2);
    const old = s ? grownBoard(new Uint8Array(n * n / 4).fill(1)) : startIn(world);
    assert.ok(old.every((v, i) => !v || !closed[i]), `world ${codeOf(world)}, ${n} wide`);
  });
});

const SHAPES = [['.#.', '..#', '###'], ['.##', '##.', '.#.'], ['###']].flatMap((rows) => { /** @type {(readonly string[])[]} */ const all = []; let now = /** @type {readonly string[]} */ (rows); for (let k = 0; k < 4; k++) { all.push(now, now.map((r) => [...r].reverse().join(''))); now = turned(now); } return all; });
/** Lights the lanterns one after the other with small patterns, as a patient player would. @param {number} world @param {number} s @param {Uint8Array} land @param {() => number} roll @returns {number | null} the squares it took */
function lightsAll(world, s, land, roll) {
  const n = STEPS[s].size, closed = closedIn(world, s), lamps = lampsIn(world, s), { near, wait } = LAMPS[s];
  const dark = (/** @type {Uint8Array} */ b) => { const f = field(b, 0, lamps); f.run(wait); return lamps.filter((_, k) => !f.met[k].cell); };
  let board = land.slice(), used = 0, left = dark(board);
  for (let look = 0; look < 6000 && left.length; look++) {
    const reach = near + 2 + Math.floor(roll() * 4), by = () => Math.floor(roll() * (2 * reach + 1)) - reach, x = (left[0] % n + by() + n) % n, y = (Math.floor(left[0] / n) + by() + n) % n;
    const squares = pieceSquares(SHAPES[Math.floor(roll() * SHAPES.length)], y * n + x, n);
    if (used + squares.length > thriftOf(s) || squares.some((i) => board[i] || closed[i])) continue;
    const next = board.slice();
    for (const i of squares) next[i] = 1;
    const now = dark(next);
    if (now.length < left.length) { board = next; used += squares.length; left = now; }
  }
  return left.length ? null : used;
}
test('all lanterns of a board can be lit together, with squares to spare, on empty ground and around an old world', () => {
  for (const [s, many] of [[1, 25], [2, 25], [3, 12], [4, 5], [5, 2]]) some(many).forEach((world, k) => {
    const roll = dice(k + 9), n = STEPS[s].size, old = new Uint8Array(n * n / 4).map(() => (k % 2 && roll() < 0.25 ? 1 : 0));
    assert.notEqual(lightsAll(world, s, grownBoard(old), roll), null, `world ${codeOf(world)}, ${n} wide`);
  });
});
test('the first board can earn all three stars by changing a few squares of its start', () => {
  for (const world of some(60)) {
    const lamps = lampsIn(world, 0), roll = dice(world);
    let found = false;
    for (let look = 0; look < 5000 && !found; look++) {
      const board = startIn(world);
      for (let k = Math.ceil(roll() * 6); k > 0; k--) { const i = Math.floor(roll() * 64); if (!lamps.includes(i)) board[i] ^= 1; }
      const f = field(board, 1, lamps);
      f.run(LAMPS[0].wait);
      found = starsOf(0, f.count() >= STEPS[0].goals.world, f.met.filter((m) => m.cell).length, count(board)).every(Boolean);
    }
    assert.ok(found, codeOf(world));
  }
});

test('every world needs a drawing before its lanterns are lit', () => {
  const asks = some(240).filter((world) => { const lamps = lampsIn(world, 0), f = field(startIn(world), 1, lamps); f.run(LAMPS[0].wait); return f.met.every((m) => !m.cell); });
  assert.equal(asks.length, 240);
});

test('Pip and Beep keep out of the closed squares too', () => {
  for (const world of some(10)) for (const who of /** @type {const} */ (['pip', 'beep'])) {
    const closed = closedIn(world, 2), board = new Uint8Array(1024);
    for (let i = 200; i < 230; i += 2) board[i] = closed[i] ? 0 : 1;
    const work = rivalDraws(who, board, 1, 40, 24, world, closed);
    let now = work.next();
    while (!now.done) now = work.next();
    assert.ok(count(now.value) > 0 && now.value.every((v, i) => !v || !closed[i]));
    assert.ok(rivalAdds(who, board, 1, 12, world, closed).every((i) => !closed[i]));
  }
});

test('the fast world knows every square life has been on, and who came first to a watched one', () => {
  for (const n of [8, 16, 32, 64]) {
    const roll = dice(n + 1), sides = [2, PIP_CELL, BEEP_CELL], start = Uint8Array.from({ length: n * n }, () => (roll() < 0.2 ? sides[Math.floor(roll() * 3)] : 0));
    const watch = Array.from({ length: 12 }, () => Math.floor(roll() * n * n)), f = field(start, 2, watch), slow = field(start, 2, watch);
    const seen = start.map((v) => (v ? 1 : 0)), met = watch.map((i) => ({ gen: 0, cell: start[i] }));
    let board = start;
    for (let g = 1; g <= 700; g++) {
      board = step(board, n); slow.run(1);
      board.forEach((v, i) => { if (v) seen[i] = 1; });
      watch.forEach((i, k) => { if (!met[k].cell && board[i]) met[k] = { gen: g, cell: board[i] }; });
    }
    f.run(700); // in one go, or a generation at a time: the same
    for (const one of [f, slow]) { assert.deepEqual(one.seen(), seen, `${n} wide`); assert.deepEqual(one.met, met, `${n} wide`); }
  }
});

test('the code decides how the ground begins and the drawing what becomes of it', () => {
  for (const world of some(8)) {
    const ground = groundIn(world), marks = new Uint8Array(GROUND * GROUND), before = kindsOf(ground, marks, GROUND);
    assert.ok(Math.abs(landShare(before) - 20) <= 1, 'no world begins as nothing but sea or nothing but land');
    const seen = new Uint8Array(64 * 64);
    for (let i = 0; i < seen.length; i++) if (i % 64 < 32) seen[i] = 1; // life on the left half only
    for (let k = 0; k < 4; k++) leaveMarks(marks, seen);
    const after = kindsOf(ground, marks, 64), first = kindsOf(ground, new Uint8Array(marks.length), 64);
    const dry = (/** @type {Uint8Array} */ kinds, /** @type {boolean} */ left) => kinds.filter((v, i) => i % 64 < 31 === left && i % 64 !== 31 && i % 64 !== 32 && v >= SAND).length;
    assert.ok(dry(after, true) > dry(first, true)); assert.equal(dry(after, false), dry(first, false));
  }
  assert.notDeepEqual(groundIn(5).high, groundIn(6).high);
});

test('a lantern that is lit always stands on dry land', () => {
  for (const world of some(12)) for (let s = 1; s < STEPS.length; s++) {
    const ground = groundIn(world), marks = new Uint8Array(GROUND * GROUND), n = STEPS[s].size;
    lampsIn(world, s).forEach((lamp) => liftIsland(marks, lamp, s));
    const kinds = kindsOf(ground, marks, n);
    // At the very edge of the last board part of an island may lie outside it.
    for (const lamp of lampsIn(world, s)) if (n < GROUND || Math.min(lamp % n, n - 1 - lamp % n, Math.floor(lamp / n), n - 1 - Math.floor(lamp / n)) > 1) assert.ok(kinds[lamp] >= SAND, `${codeOf(world)}, ${n} wide`);
  }
});

test('three stars: the round, all lanterns, and squares to spare only with a round that is won', () => {
  assert.deepEqual(starsOf(2, true, 3, 20), [true, true, true]);
  assert.deepEqual(starsOf(2, false, 3, 20), [false, true, false]);
  assert.deepEqual(starsOf(2, true, 2, 48), [true, false, false]);
  STEPS.forEach(({ ink }, s) => assert.ok(thriftOf(s) < ink && thriftOf(s) > 0));
});

test('a game can be put away and taken up again, and a finished one is handed on as its drawings alone', () => {
  const w = freshWorld(1234567);
  w.mine[3] = 1;
  assert.deepEqual(placeFrom(placeAsText(w)), w);
  const against = freshWorld(1234567, [], { plan: 2, squares: 9 });
  assert.deepEqual(placeFrom(placeAsText(against))?.beep, { plan: 2, squares: 9 }, 'Beep keeps his plan');
  assert.equal(gameAsText(w), null, 'it is not over yet');
  for (const broken of [null, '', 'x', '{}', placeAsText({ ...w, step: 1 }), placeAsText({ ...w, mode: 'watch' })]) assert.equal(placeFrom(broken), null);
  const past = Array.from({ length: STEPS.length }, () => ({ start: new Uint8Array(1), half: new Uint8Array(1), drawn: [1, 258], added: [] }));
  const game = gameAsText({ world: 1234567, past });
  assert.equal(game?.number, 1234567);
  assert.deepEqual(game?.drawings[5], { drawn: 'AAEBAg==', added: '' });
});
