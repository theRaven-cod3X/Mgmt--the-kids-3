import assert from 'node:assert/strict';
import test from 'node:test';
import { chance, hindAt, isDone, nothingYet, openTasks, riddleOf, TASKS, VERSES } from '../tools/dukat-chain/cmd/dukat-wallet/page/today.js';

const world = { seed: 'Pip', side: 16384, temples: ['Perun', 'the Rodjenice', 'Vodník'], gates: [{ x: 300, y: 300 }, { x: 9000, y: 4000 }, { x: 16200, y: 16200 }] };
// Every third land is sea, and the others have one animal and one guard.
const land = async (n) => ({ ownable: n % 3 > 0, habitats: [{ kind: 1, x: 9, y: 9 }, { kind: 0, species: n % 9, x: 40, y: 50 }] });

test('seven tasks are open, each for a week, and none twice', () => {
  for (const day of [20811, 20820, 30000]) {
    const open = openTasks(day);
    assert.equal(new Set(open.map((t) => t.id)).size, 7);
    assert.deepEqual(open.map((t) => t.left), [7, 6, 5, 4, 3, 2, 1]);
    assert.deepEqual(openTasks(day + 1).slice(1).map((t) => t.day), open.slice(0, 6).map((t) => t.day));
  }
  for (const id of TASKS.keys()) assert.equal(isDone({ id }, nothingYet()), false);
  const all = { foes: ['harpy'], beaten: 3, wood: 6, stone: 4, animals: 1, camps: 1, temples: [5], far: 2, stars: 1, hurt: 0, hind: true, riddle: true };
  for (const id of TASKS.keys()) assert.equal(isDone({ id }, all), true);
});

test('the deer with golden antlers is in the same place for everybody, on dry land beside a temple', async () => {
  const seen = new Set();
  for (let hour = 480000; hour < 480048; hour++) {
    const at = await hindAt(world, land, hour);
    assert.deepEqual(await hindAt(world, land, hour), at);
    assert.ok(at.land % 3 > 0);
    const gate = world.gates[at.gate];
    assert.ok(Math.max(Math.abs((at.x >> 8) - (gate.x >> 8)), Math.abs((at.y >> 8) - (gate.y >> 8))) === 1);
    seen.add(at.land);
  }
  assert.ok(seen.size > 6);
});

test('a riddle leads to its land, and each player has their own', async () => {
  const north = { 'the ice of Morana': [0, -1], 'the fields of the Poludnica': [0, 1], 'the gate where Dažbog comes home': [-1, 0], 'the gate where Dažbog rides out': [1, 0] };
  const texts = new Set();
  for (let n = 0; n < 30; n++) {
    const r = await riddleOf(world, 'player ' + n % 5, Math.floor(n / 5), land);
    texts.add(r.words);
    const gate = world.gates[world.temples.indexOf(r.words.match(/temple of (.+?)\. Go /)[1])];
    let [x, y] = [gate.x >> 8, gate.y >> 8];
    for (const [, many, wind] of r.words.matchAll(/(one|two|three) lands? towards (the .+?)(?= and |[.,;])/g)) { const far = { one: 1, two: 2, three: 3 }[many]; x += north[wind][0] * far; y += north[wind][1] * far; }
    assert.equal(y * 64 + x, r.land, r.words);
    assert.equal(r.species, r.land % 9);
    assert.doesNotMatch(r.words, /undefined|player/);
  }
  assert.ok(texts.size > 12);
  assert.equal(await riddleOf(world, 'a', 0, async () => ({ ownable: false, habitats: [] })), null);
  assert.equal(VERSES.length, 12);
  assert.notEqual(chance('a', 'b'), chance('ab'));
});
