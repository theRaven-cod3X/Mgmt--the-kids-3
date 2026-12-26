// The planet that a finished world opens: the same ground as the chain works out, and one planet for one board.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { LAND, PLANET, VIEW, ZOOMS, continents, firstLand, holdersIn, look, planetOf, shapeIn, shapedSeed, OCEAN } from '../public/planet-map.js';
import { readFileSync } from 'node:fs';
import { LAMPS, SAND, DEEP, groundIn, kindsOf, lampsIn, liftIsland, planetHeights } from '../public/world-seed.js';
import { STEPS } from '../public/world-rules.js';
import { readPlanet } from '../public/saved-planets.js';

/** @param {Parameters<typeof look>} where */
function whole(...where) {
  const work = look(...where);
  for (;;) { const now = work.next(); if (now.done) return now.value; }
}
/** @param {{ tiles: Uint8Array, heights: Uint8Array }} piece */
const print = ({ tiles, heights }) => createHash('sha256').update(tiles).update(heights).digest('hex').slice(0, 16);

test('the ground is the ground of the chain, square by square', () => {
  // Worked out by tools/dukat-chain/realm/land.go for the same places.
  assert.deepEqual(continents('Pip'), [[9291, 2739], [8369, 6578], [8471, 4361], [10157, 8295]]);
  assert.equal(print(whole('Pip', 0, 0, 64, 256)), '17ff57bae451756d');
  assert.equal(print(whole('Pip', 5000, 7000, 40, 1)), 'b6a13832c1118ec3');
  assert.equal(print(whole('Pip', 4096, 8192, 64, 16)), 'f025e0552f5959ef');
});

test('the land of a game is the same here and on the chain', () => {
  // Worked out by tools/dukat-chain/realm/shape.go for the shape of a real game.
  const seed = `Pip~${readFileSync(new URL('../tools/dukat-chain/realm/testdata/shape.txt', import.meta.url), 'utf8').trim()}`;
  assert.equal(print(whole(seed, 0, 0, 64, 256)), '5fd0c7ff8881aada');
  assert.equal(print(whole(seed, 5000, 7000, 40, 1)), '9be366e232971ea6');
  assert.equal(print(whole(seed, 4096, 8192, 64, 16)), 'a616f6c83797903d');
  for (const bad of ['Pip', 'Pip~', 'Pip~z', 'Pip~0', 'Pip~hh', 'Pip~!']) assert.equal(shapeIn(bad), null, bad);
});

test('whoever holds the ground decides its nature, here as on the chain', () => {
  // The same places as in tools/dukat-chain/realm/nature_test.go.
  const seed = `Pip~${readFileSync(new URL('../tools/dukat-chain/realm/testdata/nature.txt', import.meta.url), 'utf8').trim()}`;
  assert.equal(print(whole(seed, 0, 0, 64, 256)), 'cbc787c21baf5b7e');
  assert.equal(print(whole(seed, 5000, 7000, 40, 1)), 'ef058d7ee00663ef');
  assert.equal(print(whole(seed, 4096, 8192, 64, 16)), '67903a47b8647542');
  assert.equal(holdersIn(seed)?.length, LAND * LAND / 16);
  const older = seed.slice(0, seed.lastIndexOf('~'));
  assert.equal(holdersIn(older), null);
  assert.notDeepEqual(whole(older, 4096, 8192, 64, 16).tiles, whole(seed, 4096, 8192, 64, 16).tiles);
  for (const bad of [`${older}~`, `${older}~1`, `${seed}~1`]) assert.equal(shapeIn(bad), null, bad.slice(-9));
});

test('a planet with the land of a game can be saved', () => {
  const seed = shapedSeed(new Uint8Array(LAND * LAND).map((_, i) => i % 251), new Uint8Array(LAND * LAND));
  assert.equal(readPlanet({ seed, name: 'Kalava' })?.seed, seed);
  const held = shapedSeed(new Uint8Array(LAND * LAND).map((_, i) => i % 251), new Uint8Array(LAND * LAND), new Uint8Array(4096).map((_, i) => i % 4));
  assert.equal(readPlanet({ seed: held, name: 'Kalava' })?.seed, held);
  assert.equal(readPlanet({ seed: `${seed}~1`, name: 'Kalava' }), null, 'the lands are not all there');
  assert.equal(readPlanet({ seed: seed.slice(0, -1) + '!', name: 'Kalava' }), null);
});

test('deep ocean lies around every board and planet, and no island of a lantern is cut off', () => {
  const edge = (/** @type {number} */ i, /** @type {number} */ n) => Math.min(i % n, Math.floor(i / n), n - 1 - i % n, n - 1 - Math.floor(i / n));
  for (const world of [1, 98765, 4000000]) {
    const ground = groundIn(world), marks = new Uint8Array(LAND * LAND).map((_, i) => (i * 7 + world) % 9); // life was everywhere
    for (let step = 0; step < STEPS.length; step++) for (const lamp of lampsIn(world, step)) {
      liftIsland(marks, lamp, step);
      if (STEPS[step].size >= 64) assert.ok(edge(lamp, STEPS[step].size) > LAMPS[step].near, 'nobody meets the dashed lines at the other side');
    }
    for (const n of [64, 128, 256]) kindsOf(ground, marks, n).forEach((kind, i) => { if (edge(i, n) < n / 32) assert.equal(kind, DEEP); });
    const lamps = lampsIn(world, STEPS.length - 1), heights = planetHeights(ground, marks, lamps), seed = shapedSeed(heights, new Uint8Array(LAND * LAND));
    for (const planet of [seed, `${world}`]) whole(planet, 0, 0, VIEW, ZOOMS[0]).tiles.forEach((tile, i) => { if (edge(i, VIEW) * ZOOMS[0] < OCEAN) assert.equal(tile, 0); });
    const kinds = kindsOf(ground, marks, LAND);
    for (const lamp of lamps) for (const by of [-13, 13, -13 * LAND, 13 * LAND]) assert.ok(kinds[lamp + by] >= SAND, 'the whole island is dry');
  }
});

test('a planet is 16,384 squares wide, and every step on the map comes four times closer', () => {
  assert.equal(PLANET, 16384);
  assert.equal(VIEW * ZOOMS[0], PLANET);
  assert.equal(VIEW * ZOOMS[ZOOMS.length - 1], LAND);
  for (let i = 1; i < ZOOMS.length; i++) assert.equal(ZOOMS[i - 1], ZOOMS[i] * 4);
});

test('the same board opens the same planet, with several continents and dry ground for the first land', () => {
  const seeds = new Set();
  for (let i = 0; i < 4; i++) {
    const board = new Uint8Array(LAND * LAND);
    if (i) for (let k = 0; k < 300; k++) board[(k * 7919 * i + 13) % board.length] = 1;
    const seed = planetOf(board), { tiles } = whole(seed, 0, 0, VIEW, ZOOMS[0]), land = firstLand(tiles);
    assert.equal(planetOf(board.slice()), seed);
    assert.ok(continents(seed).length >= 6, seed);
    assert.ok(land.x % LAND === 0 && land.y % LAND === 0 && land.x >= 0 && land.y >= 0 && land.x < PLANET && land.y < PLANET);
    seeds.add(seed);
  }
  assert.equal(seeds.size, 4);
});
