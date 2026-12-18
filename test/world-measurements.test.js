import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { gameProof } from '../server/dao.js';
import { measureWorld, storedFacts } from '../server/world-measurements.js';
import { createWorld, place, fromDigits, mosaic } from '../public/life.js';
import { worldFacts } from '../public/traits.js';

const small = '11000000'.repeat(2) + '0'.repeat(48), big = '0'.repeat(256);
const start = place(fromDigits(small), fromDigits(big), 1);
const run = createWorld(start.slice()).finish();
const f = { schema: 1, ...worldFacts(run, start) };
const g = { id: 'L-AAAAAA', small, big, guess: 'lives', alive: true, right: true, level: 0, size: 32, parentId: null,
  createdAt: '2026-12-17T00:00:00.000Z', generations: run.gen, levels: mosaic(run), worldFacts: f, ageGroup: null };
g.proof = gameProof(g);

test('the private world digest can be recomputed without account details or a secret', () => {
  const format = 'violet-night/world-measurements/v1';
  const levels = [1020, 0, 0, 0, 4];
  const tuple = [format, g.proof, 32, g.levels, 1, 1, 'still', 1, 4, 4, 4, 0, 4, 0, [['block', 1]], 'mirror',
    ['still-life', 'mirror'], levels, 2, 2, 1, 0, 39, 39];
  const expected = { format, intensityCells: levels, touchedRows: 2, touchedColumns: 2, groups: 1, netLiveCells: 0,
    finalDensityBps: 39, peakDensityBps: 39, sha256: createHash('sha256').update(JSON.stringify(tuple)).digest('hex') };
  assert.deepEqual(measureWorld(g), expected);
  const reordered = Object.fromEntries(Object.entries(f).reverse());
  assert.deepEqual(measureWorld({ ...g, worldFacts: reordered, tag: 'different', wallet: 'other', ageGroup: '65+' }), expected);
  assert.doesNotMatch(JSON.stringify(expected), /wallet|ageGroup|tag|account|userId|device|nickname/);
});

test('unexpected fields and inconsistent measurements do not transfer into private exports', () => {
  for (const extra of [{ device: 'discard' }, { badges: [{ toString: null }] }, { badges: ['glider', 'glider'] },
    { patterns: [] }, { patterns: { block: 0 } }, { patterns: { contact: 1 } }, { schema: 2 }]) {
    assert.equal(storedFacts({ ...f, ...extra }), false);
  }
  for (const change of [{ id: 'L-BBBBBB' }, { level: 9 }, { ageGroup: '16-17' }, { levels: '0'.repeat(1024) },
    { levels: 'z'.repeat(1024) }, { levels: '0' }, { worldFacts: { ...f, peakCells: 50 } },
    { worldFacts: { ...f, period: 0 } }, { worldFacts: { ...f, generations: 2 } }, { worldFacts: undefined }]) {
    assert.equal(measureWorld({ ...g, ...change }), null);
  }
});
