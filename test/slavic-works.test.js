import test from 'node:test';
import assert from 'node:assert/strict';
import { Blocks } from '../tools/dukat-chain/cmd/dukat-wallet/page/blocks.js';
import * as slavic from '../tools/dukat-chain/cmd/dukat-wallet/page/slavic-works.js';
import * as crafts from '../tools/dukat-chain/cmd/dukat-wallet/page/slavic-crafts.js';

const works = { ...slavic, ...crafts };

const yards = 'timber quarry fishing brewhouse ironworks amber granary shrine landing moot masks lodge mill bakehouse smokehouse sawmill smithy academy sports'.split(' ');
const animals = 'horse otter goat raven owl bee hare'.split(' ');
const four = [0, 1, 2, 3];
const cases = yards.map(name => [name, [], ({ masks: 7, moot: 6, academy: 6, sports: 7 })[name] || 4]);
for (const good of ['grain', 'flax']) for (const ripe of four) cases.push(['field', [good, ripe], 5]);

// Flood from the ground, through faces only. A rope can hold a block up.
function grounded(m) {
  const { cubes, wide, deep } = m, floor = wide * deep, left = cubes.slice(), stack = [];
  function visit(i) {
    if (left[i]) { left[i] = 0; stack.push(i); }
  }
  for (let i = 0; i < floor; i++) visit(i);
  while (stack.length) {
    const i = stack.pop();
    if (i % wide) visit(i - 1);
    if (i % wide < wide - 1) visit(i + 1);
    if (i % floor >= wide) visit(i - wide);
    if (i % floor < floor - wide) visit(i + wide);
    visit(i - floor); visit(i + floor);
  }
  const i = left.findIndex(Boolean);
  assert.equal(i, -1, `floating at ${i % wide},${Math.floor(i / wide) % deep},${Math.floor(i / floor)}`);
}

function check(name, args, plots) {
  const m = works[name](...args);
  assert.ok(m instanceof Blocks);
  if (plots) {
    assert.equal(m.wide, plots * 9); assert.equal(m.deep, plots * 9);
  } else assert.ok(m.wide <= 9 && m.deep <= 5);
  assert.ok(m.high <= 45 && m.cubes.some(Boolean));
  assert.ok(m.palette.length <= 250);
  assert.deepEqual(m, works[name](...args));
  const tops = m.tops();
  if (plots === 4) for (let y = 31; y < 36; y++) for (let x = 27; x < 36; x++) {
    assert.ok(tops[y * 36 + x] <= 1, `animal needs ${x},${y}`);
  }
  grounded(m);
  return tops;
}

for (const [name, args, plots] of cases) test([name, ...args].join(' '), () => {
  const shapes = four.map(s => check(name, [...args, s], plots));
  for (const a of four) for (const b of four) if (a < b) assert.notDeepEqual(shapes[a], shapes[b]);
});

test('each crop changes at each stage', () => {
  for (const good of ['grain', 'flax']) {
    const stages = four.map(k => works.field(good, k).tops());
    for (const i of [1, 2, 3]) assert.notDeepEqual(stages[i], stages[i - 1]);
  }
  assert.notDeepEqual(works.field('grain', 2), works.field('flax', 2));
});

for (const name of animals) test(name, () => check(name, []));

test('the whole road stays open', () => {
  for (const along of ['x', 'y']) {
    const tops = check('toll', [along], 3);
    for (let i = 0; i < 27; i++) for (let j = 9; j < 18; j++) {
      assert.equal(tops[along === 'x' ? j * 27 + i : i * 27 + j], 0);
    }
  }
});

test('the stakes reach just the joined edges', () => {
  for (let joins = 0; joins < 16; joins++) {
    const t = check('spikes', [joins], 1);
    assert.ok(t[40]);
    for (const [bit, start, step] of [[1, 8, 9], [2, 72, 1], [4, 0, 9], [8, 0, 1]]) {
      for (let i = 0; i < 9; i++) assert.equal(t[start + step * i] > 0, !!(joins & bit) && i >= 3 && i <= 5);
    }
  }
});

test('each variant takes under 20 ms on average', () => {
  const calls = cases.flatMap(([name, args]) => four.map(s => [name, ...args, s]));
  for (const name of animals) calls.push([name]);
  calls.push(['toll', 'x'], ['toll', 'y']);
  for (let joins = 0; joins < 16; joins++) calls.push(['spikes', joins]);
  for (const [name, ...args] of calls) {
    const start = performance.now();
    for (let i = 0; i < 5; i++) works[name](...args);
    assert.ok((performance.now() - start) / 5 < 20, [name, ...args].join(' '));
  }
});
