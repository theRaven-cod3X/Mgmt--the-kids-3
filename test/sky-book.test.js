import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const kept = new Map();
globalThis.localStorage ??= { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
const { keepVase, light, shapeName, sky, STARS, vases } = await import('../tools/dukat-chain/cmd/dukat-wallet/page/sky-book.js');
const cellsOf = (shape) => shape.split('/').flatMap((row, y) => [...row].flatMap((c, x) => (c === 'o' ? [[x, y]] : [])));

test('every star has the name the chain gives its shape, however it is turned', () => {
  for (const shape of STARS.flatMap((s) => s.shapes)) {
    for (const turn of [([x, y]) => [x + 40, y + 9], ([x, y]) => [-x, y], ([x, y]) => [y, x], ([x, y]) => [-y, -x]]) assert.equal(shapeName(cellsOf(shape).map(turn)), shape);
  }
  assert.equal(new Set(STARS.flatMap((s) => s.shapes)).size, STARS.flatMap((s) => s.shapes).length);
  // The shapes in which the chain's animals live are all on the chart.
  const animals = readFileSync(new URL('../tools/dukat-chain/realm/species.go', import.meta.url), 'utf8').match(/"[.o/]+"/g).map((s) => s.slice(1, -1));
  assert.ok(animals.length > 8);
  for (const shape of animals) assert.ok(STARS.some((s) => s.shapes.includes(shape)), shape);
});

test('a star lights once, in whatever form the shape is met', () => {
  assert.equal(light(cellsOf('.o/oo/oo/o'), 'Ithaca').name, 'Toad');
  assert.equal(light(cellsOf('..o/o..o/o..o/.o'), 'Ithaca'), null);
  const rare = light(cellsOf('....ooo//ooo'), 'Ithaca');
  assert.equal(rare.name, undefined);
  assert.equal(light(cellsOf('....ooo//ooo'), 'Pip'), null);
  assert.equal(Object.keys(sky()).length, 2);
});

test('a trip has one painted egg, which holds no address', () => {
  const trip = { planet: 'Ithaca', home: true, beaten: 1, foes: ['satyr'], animals: [], camps: 0, won: false };
  keepVase('chain,0,dukat1secret,1', trip);
  keepVase('chain,0,dukat1secret,1', trip);
  keepVase('chain,0,dukat1secret,2', trip);
  assert.equal(vases().length, 2);
  assert.doesNotMatch(JSON.stringify(vases()), /dukat1/);
});
