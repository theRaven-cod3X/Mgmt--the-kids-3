// Pip's growing world (playground/world.js): steps of 6, 12, 24, 48 and 96 generations on a board that doubles each
// step, the garden kept in the middle with its mosaic, friends' colours, and a world on paper that is checked
// before it is believed. And the promise: a world is kept only on the device, only when asked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STAGES, LAST, newWorld, tick, grow, mosaic, plant, population, step, runs, unruns, toPaper, fromPaper, canRun } from '../playground/world.js';
import { generationLimit, step as gameStep } from '../public/life.js';
import { ANIMALS, cellsOf } from '../playground/animals.js';
import { SHAPES } from '../playground/life-toy.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const KEYS = ANIMALS.map((a) => a.key);

test('the first step runs up to six generations, then the limit and width double together', () => {
  assert.deepEqual(STAGES.map((s) => s.generations), [6, 12, 24, 48, 96]);
  assert.deepEqual(STAGES.map((s) => s.size), [8, 16, 32, 64, 128]);
  for (const stage of STAGES) assert.equal(stage.generations, generationLimit(stage.size));
  assert.equal(LAST, STAGES.length - 1);
});

test('the colours live and die by the game’s own rules', () => {
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 10; round++) {
    const n = 32, cells = Uint8Array.from({ length: n * n }, () => (rand() < 0.35 ? 1 + Math.floor(rand() * 3) : 0));
    assert.deepEqual(step(cells, n), gameStep(cells, n));
  }
});

test('a world runs its step, grows with the garden in the middle, and its mosaic grows with it', () => {
  let w = newWorld(['tiger']);
  assert.equal(canRun(w), false, 'nothing planted, nothing to wake');
  assert.ok(plant(w, SHAPES.blinker.cells, 1));
  for (let gen = 1; gen <= 6; gen++) assert.equal(tick(w), gen < 6 ? 'running' : 'done');
  assert.equal(w.gen, 6);
  assert.equal(plant(w, SHAPES.block.cells, 1), false, 'a step that is over takes no seeds');
  const before = Array.from(w.cells), levels = mosaic(w);
  w = /** @type {NonNullable<ReturnType<typeof grow>>} */ (grow(w));
  assert.equal(w.size, 16); assert.equal(w.stage, 1); assert.equal(w.gen, 0); assert.equal(w.done, false);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    assert.equal(w.cells[(y + 4) * 16 + x + 4], before[y * 8 + x], 'the old garden sits in the middle');
    assert.equal(mosaic(w)[(y + 4) * 16 + x + 4], levels[y * 8 + x], 'and so does its mosaic');
  }
  assert.equal(population(w.cells), 3);
  // The blinker remains active all the way to the last generation of each step.
  for (const limit of [12, 24, 48, 96]) {
    for (let gen = 1; gen <= limit; gen++) assert.equal(tick(w), gen < limit ? 'running' : 'done');
    assert.equal(w.gen, limit);
    assert.deepEqual(fromPaper(toPaper(w), KEYS), w);
    if (w.stage < LAST) w = /** @type {NonNullable<ReturnType<typeof grow>>} */ (grow(w));
  }
  assert.equal(w.size, 128);
  assert.equal(w.lived, 186);
  assert.equal(grow(w), null, 'the last step does not grow');
});

test('old saved gardens keep completed steps and can resume paused ones without resetting', () => {
  let w = newWorld(['rat', 'dog']);
  plant(w, SHAPES.blinker.cells, 2);
  w.stickers.push('dog');
  for (const oldLimit of [3, 6, 9, 18, 36]) {
    for (let gen = 1; gen < oldLimit; gen++) tick(w);
    const paused = fromPaper(toPaper(w), KEYS);
    assert.deepEqual(paused, w);
    assert.equal(tick(paused), 'running');
    assert.equal(paused.gen, oldLimit);
    tick(w);
    w.done = true; // Simulate the finish flag written by an earlier release.
    const completed = fromPaper(toPaper(w), KEYS);
    assert.deepEqual(completed, w);
    assert.equal(tick(completed), 'done');
    assert.equal(completed.gen, oldLimit);
    if (w.stage < LAST) w = grow(completed);
  }
  assert.equal(w.lived, 72);
  assert.equal(grow(w), null);
});

test('a world that dies starts its step again; one that freezes is done early', () => {
  const w = newWorld();
  w.cells[27] = 1;
  assert.equal(tick(w), 'empty'); assert.equal(w.gen, 0); assert.equal(w.done, false);
  plant(w, SHAPES.block.cells, 2);
  assert.equal(tick(w), 'done', 'a block never changes');
  assert.equal(w.cells.filter((c) => c === 2).length, 4, 'and keeps its friend’s colour');
});

test('animals go to free ground, in the colour of the friend who plants them', () => {
  const small = newWorld(['rat', 'ox']);
  small.done = true;
  const w = /** @type {NonNullable<ReturnType<typeof grow>>} */ (grow(small)); // 16 by 16: room for two animals (on 8 by 8 the second lands on the first)
  plant(w, cellsOf(ANIMALS[0].rows), 1);
  const first = population(w.cells);
  plant(w, cellsOf(ANIMALS[1].rows), 2);
  assert.equal(w.cells.filter((c) => c === 1).length, first, 'the second animal did not cover the first');
  assert.equal(w.cells.filter((c) => c === 2).length, cellsOf(ANIMALS[1].rows).length);
});

test('a world on paper comes back exactly, and anything else is refused', () => {
  const w = newWorld(['rat', 'dog']);
  plant(w, SHAPES.glider.cells, 1); plant(w, SHAPES.toad.cells, 2);
  while (!w.done) tick(w);
  w.stickers.push('rat');
  const grown = /** @type {NonNullable<ReturnType<typeof grow>>} */ (grow(w));
  const paper = JSON.parse(JSON.stringify(toPaper(grown)));
  assert.deepEqual(fromPaper(paper, KEYS), grown);
  assert.deepEqual(Object.keys(paper).sort(), ['cells', 'counts', 'done', 'gen', 'lived', 'pipWorld', 'players', 'stage', 'stickers'], 'only the game: no name, no date, no place');
  assert.deepEqual(unruns(runs([0, 0, 0, 3, 1, 0]), 6, 4), [0, 0, 0, 3, 1, 0]);
  for (const bad of [null, 'world', { ...paper, pipWorld: 2 }, { ...paper, stage: 9 }, { ...paper, players: ['Anna'] }, { ...paper, players: ['rat', 'rat'] },
    { ...paper, cells: paper.cells + '.1' }, { ...paper, cells: '7*1u' + paper.cells.slice(4) }, { ...paper, cells: '<script>' }, { ...paper, gen: -1 },
    { ...paper, gen: 12, done: false }, { ...paper, gen: 13, done: true }, { ...paper, done: 'yes' }]) {
    assert.equal(fromPaper(bad, KEYS), null, JSON.stringify(bad)?.slice(0, 60));
  }
});

test('a world is kept on the device only when the child asks, and never sent', () => {
  const saves = readFileSync(path.join(ROOT, 'playground', 'garden-saves.js'), 'utf8');
  const kids = readFileSync(path.join(ROOT, 'playground', 'kids.js'), 'utf8');
  assert.match(saves, /const KEY = 'pip\.garden\.worlds';/);
  assert.doesNotMatch(saves, /sessionStorage|indexedDB|cookie|fetch|XMLHttpRequest|sendBeacon/);
  // the first keep is a tap; after it, the same world is kept up to date
  assert.match(kids, /function autoKeep\(\) \{ if \(keptId\)/);
  assert.match(kids, /let keptId = null;/);
  // a world file is opened on the device and checked before it is played
  assert.match(kids, /fromPaper\(JSON\.parse\(await file\.text\(\)\), KEYS\)/);
});

test('a kept world is never dropped to make room, and the list starts with the one last played', async () => {
  const held = new Map();
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key) => held.get(key) ?? null, setItem: (key, value) => held.set(key, value), removeItem: (key) => held.delete(key) } });
  try {
    const { keepWorld, keptWorlds, forgetWorld, MAX_KEPT } = await import('../playground/garden-saves.js');
    const ids = Array.from({ length: MAX_KEPT }, (_, n) => keepWorld(null, { n }));
    assert.equal(new Set(ids).size, MAX_KEPT);
    assert.equal(keepWorld(null, { n: 'one more' }), null, 'no room: the child forgets one first');
    assert.deepEqual(keptWorlds().map((k) => k.id), [...ids].reverse(), 'and all the others are still there');
    assert.equal(keepWorld(ids[0], { n: 'played on' }), ids[0], 'a kept world can always be kept up to date');
    assert.deepEqual(keptWorlds()[0], { id: ids[0], paper: { n: 'played on' } });
    assert.equal(keptWorlds().length, MAX_KEPT);
    forgetWorld(ids[0]);
    assert.ok(keepWorld(null, { n: 'one more' }));
    // the page says the same number in words
    assert.equal(MAX_KEPT, 6);
    assert.match(readFileSync(path.join(ROOT, 'playground', 'kids.js'), 'utf8'), /Six worlds fit on this device/);
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before); else delete (/** @type {any} */ (globalThis)).localStorage;
  }
});

test('living squares stand out from every soil by at least 3 to 1, in every look', async () => {
  const { COLOURS, NIGHT_COLOURS, MOSAIC, NIGHT_MOSAIC, PINE_MOSAIC } = await import('../playground/garden-board.js');
  const light = (/** @type {string} */ hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  for (const [living, soils] of [[COLOURS, MOSAIC], [NIGHT_COLOURS, NIGHT_MOSAIC], [NIGHT_COLOURS, PINE_MOSAIC]]) {
    for (const a of living) for (const b of soils) {
      const [low, high] = [light(a), light(b)].sort((x, y) => x - y);
      assert.ok((high + 0.05) / (low + 0.05) >= 3, `${a} on ${b}: ${((high + 0.05) / (low + 0.05)).toFixed(2)}`);
    }
  }
});
