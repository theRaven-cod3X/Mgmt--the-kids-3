// What a player draws with on the wallet's page and in the desktop app: the shapes, the colours, and the field at a growth.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawing, easel } from '../tools/dukat-chain/cmd/dukat-wallet/page/easel.js';
import { HAND, handCells, handText, onNew } from '../tools/dukat-chain/cmd/dukat-wallet/page/hand.js';
import { chanceSeed, COLOURS, costs, inside, KINDS, line, onChain, PEN, taken } from '../tools/dukat-chain/cmd/dukat-wallet/page/palette.js';
import { SEEDS } from '../tools/dukat-chain/cmd/dukat-wallet/page/shapes.js';

test('the menu has twelve animals, and no shape is in it twice', () => {
  assert.equal(KINDS.zodiac.length, 12);
  const all = Object.values(KINDS).flat();
  assert.equal(new Set(all.map((s) => s.name)).size, all.length);
  for (const { name, rows } of all) assert.ok(rows.every((r) => r.length === rows[0].length && /^[.#]+$/.test(r)), name);
});

test('a seed by chance is small, and now and then another one', () => {
  const made = Array.from({ length: 50 }, () => chanceSeed());
  for (const { rows } of made) assert.ok(costs(rows) >= 5 && costs(rows) <= 8 && rows.length <= 4 && rows[0].length <= 5);
  assert.ok(new Set(made.map((s) => s.rows.join('/'))).size > 25);
});

test('each seed lives as long as the menu says', { timeout: 120_000 }, () => {
  /** The living squares on a board without end, one generation on. */
  const on = (/** @type {Set<number>} */ cells, wide = 65_536) => {
    const near = new Map();
    for (const c of cells) for (const d of [-wide - 1, -wide, -wide + 1, -1, 1, wide - 1, wide, wide + 1]) near.set(c + d, (near.get(c + d) ?? 0) + 1);
    const next = new Set();
    for (const [c, n] of near) if (n === 3 || (n === 2 && cells.has(c))) next.add(c);
    return next;
  };
  for (const { name, does, rows } of SEEDS) {
    let cells = new Set(rows.split('/').flatMap((r, y) => [...r].flatMap((c, x) => (c === '#' ? [(30_000 + y) * 65_536 + 30_000 + x] : []))));
    const sizes = [cells.size], says = Number(does.replace(',', ''));
    for (let t = 1; t <= says + 60; t++) { cells = on(cells); sizes.push(cells.size); }
    // Settled: from then on the number of squares repeats every other generation. Just before, it does not yet.
    const still = (/** @type {number} */ from) => sizes.slice(from).every((n, i, all) => i + 2 >= all.length || n === all[i + 2]);
    assert.ok(still(says), name + ' is not settled after ' + does);
    if (name === 'Diehard') assert.deepEqual([sizes[129] > 0, sizes[130]], [true, 0]);
    else assert.ok(!still(says - 60), name + ' settles sooner than ' + does);
  }
});

test('a shape stays on the board, and one that is too large is not put down', () => {
  assert.deepEqual(inside(['##'], 0, 0, 8), [0, 1]);
  assert.deepEqual(inside(['##'], 7, 7, 8), [62, 63]);
  assert.equal(inside(['#'.repeat(9)], 4, 4, 8), null);
  assert.deepEqual(line(0, 3, 8), [0, 1, 2, 3]);
  assert.deepEqual(line(27, 0, 8), [27, 18, 9, 0]);
  assert.equal(costs(PEN.rows), 1);
});

test('every colour can be told from Pip and Beep, and the chain gets the nearest of its three', () => {
  for (const { name, is } of COLOURS) assert.equal(taken(is), '', name);
  assert.deepEqual(['Red', 'Green', 'Blue'].map((n) => onChain(COLOURS.find((c) => c.name === n)?.is ?? '')), [1, 2, 3]);
  assert.deepEqual(['#F2A33A', '#8A35C4', '#FFFFFF', '#000000'].map(taken), ['pip', 'beep', 'pale', 'pale']);
});

test('the drawing at a growth goes to the chain and back, and the old board is not new ground', () => {
  const cells = new Uint8Array(HAND * HAND);
  assert.equal(handText(cells), '');
  for (const i of [32, 63, 64 * 32, 64 * 63 + 63]) { assert.ok(onNew(i)); cells[i] = 1; }
  assert.equal(atob(handText(cells)).length, 512);
  assert.deepEqual(handCells(handText(cells)), cells);
  assert.ok(!onNew(0) && !onNew(31) && !onNew(64 * 31 + 31));
});

test('two fingers look closer and draw nothing, and then a finger presses the square that it sees', () => {
  /** @type {Record<string, (e: object) => void>} */
  const hears = {};
  const pen2d = new Proxy({}, { get: () => () => {}, set: () => true });
  const canvas = { width: 640, clientWidth: 640, clientHeight: 640, clientLeft: 0, clientTop: 0, getContext: () => pen2d, setPointerCapture() {}, hasPointerCapture: () => true,
    getBoundingClientRect: () => ({ left: 0, top: 0 }), addEventListener: (/** @type {string} */ is, /** @type {(e: object) => void} */ act) => { hears[is] = act; } };
  const cells = drawing([64], () => {});
  let level = 1, shape = PEN;
  const board = easel(/** @type {any} */ (canvas), { n: 64, hold: () => shape, ink: () => '#000000', paint: () => {}, free: () => true, put: (squares) => cells.put(0, squares),
    pen: (squares, first) => cells.pen(0, squares, first), zoomed: (z) => { level = z; } });
  const touch = (/** @type {string} */ is, /** @type {number} */ x, /** @type {number} */ y, id = 1) => hears['pointer' + is]({ pointerId: id, pointerType: 'touch', isPrimary: id === 1, button: 0, clientX: x, clientY: y });
  const tap = (/** @type {number} */ x, /** @type {number} */ y) => { touch('down', x, y); touch('up', x, y); };
  const lives = () => [...cells.of(0).keys()].filter((i) => cells.of(0)[i]);

  tap(5, 5);
  assert.deepEqual(lives(), [0]);
  // Two fingers around the middle, from 80 to 320 apart: four times as close, and the middle stays where it is.
  touch('down', 280, 320); touch('down', 360, 320, 2);
  touch('move', 160, 320); touch('move', 480, 320, 2);
  touch('up', 480, 320, 2); touch('move', 100, 100); touch('up', 100, 100);
  assert.equal(level, 4);
  assert.deepEqual(lives(), [0], 'a pinch draws nothing');
  tap(325, 325); // 40 to a square now, and the square in the top left corner is 24, 24
  assert.deepEqual(lives(), [0, 32 * 64 + 32]);
  touch('down', 5, 5); touch('move', 85, 5); touch('up', 85, 5);
  assert.deepEqual(lives().slice(1, 4), [24 * 64 + 24, 24 * 64 + 25, 24 * 64 + 26], 'a line goes on square by square');
  shape = { name: 'Block', rows: ['##', '##'] };
  tap(405, 5);
  assert.equal(cells.count(0), 9);
  board.zoom(100); assert.equal(level, 8, 'not closer than 8 squares');
  board.zoom(0); assert.equal(level, 1);
  cells.undo(); cells.undo(); cells.undo();
  assert.deepEqual(lives(), [0]);
});
