import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const page = '../tools/dukat-chain/cmd/dukat-wallet/page/';
const { DRAWN, FINE, PATCH, ground, grows, measure } = await import(page + 'fine.js');
const read = (name) => readFile(new URL(page + name, import.meta.url), 'utf8');

test('everything the world knows has a fine picture', async () => {
  const names = [...(await read('art.js')).match(/ART = \{\n([\s\S]*?)\n\};/)[1].matchAll(/^ {2}(\w+): /gm)].map((m) => m[1]);
  assert.ok(names.length > 30);
  for (const n of names) assert.ok(DRAWN.includes(n), n);
  const { GODS } = await import(page + 'patron.js');
  for (const g of Object.keys(GODS)) assert.ok(DRAWN.includes(g) || DRAWN.includes(GODS[g].name), g);
  for (let tile = 0; tile < 8; tile++) for (let i = 0; i < 3000; i++) { const one = grows(tile, i * 7, i * 13); if (one) { assert.ok(DRAWN.includes(one)); assert.ok(measure(one, i, i) > 0.8 && measure(one, i, i) < 3); } }
});

test('nine by nine: every square keeps its own ground in its middle, however the edges wander', () => {
  // forest and snow in a wild pattern, which no light or grain can mix up
  const look = (x, y) => [(Math.imul(x, 31) ^ Math.imul(y, 17)) % 3 === 0 ? 7 : 4, 100];
  for (const [x0, y0] of [[0, 0], [8720, 4304], [16368, 16368]]) {
    const dots = ground(x0, y0, PATCH, look), wide = PATCH * FINE;
    assert.equal(dots.length, wide * wide * 4);
    for (let y = 0; y < PATCH; y++) for (let x = 0; x < PATCH; x++) { const i = ((y * FINE + 4) * wide + x * FINE + 4) * 4; assert.equal(dots[i] > 170, look(x0 + x, y0 + y)[0] === 7, `${x0 + x},${y0 + y}`); }
  }
});

test('the ground looks the same however it is cut into patches', () => {
  const look = (x, y) => [(x >> 2) + (y >> 3) & 7, 80 + (x * 5 + y * 3) % 60], big = ground(64, 32, 32, look), small = ground(80, 48, 16, look);
  let differ = 0;
  for (let v = 0; v < 144; v++) for (let u = 0; u < 144; u++) for (let k = 0; k < 3; k++) if (big[((v + 144) * 288 + u + 144) * 4 + k] !== small[(v * 144 + u) * 4 + k]) differ++;
  assert.equal(differ, 0);
});
