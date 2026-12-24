// The planet that a finished world opens: the same ground as the chain works out, and one planet for one board.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { LAND, PLANET, VIEW, ZOOMS, continents, firstLand, look, planetOf } from '../public/planet-map.js';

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
  assert.equal(print(whole('Pip', 0, 0, 64, 256)), '5df2e40b145a1e32');
  assert.equal(print(whole('Pip', 5000, 7000, 40, 1)), 'b6a13832c1118ec3');
  assert.equal(print(whole('Pip', 4096, 8192, 64, 16)), 'f025e0552f5959ef');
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
