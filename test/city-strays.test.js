import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const page = '../tools/dukat-chain/cmd/dukat-wallet/page/';
const { build, hinder, restore } = await import(page + 'city-rules.js');
const { free } = await import(page + 'mayor.js');
const { about, aside, nameOf, poseOf, roam, stray, strays } = await import(page + 'strays.js');
const { examples } = createRequire(import.meta.url)('../scripts/check-city.cjs');
const { saves } = await examples();
const dice = (q = 1) => () => { q = Math.imul(q, 48271) >>> 0 || 1; return q % 2147483647 / 2147483647; };
const at = (a) => [Math.floor(a.x), Math.floor(a.y)];

/** Lets half an hour go by and tells everything the two were seen doing. */
function watch(city, see = {}, seconds = 1800, random = dice()) {
  const pets = strays(city), seen = new Set();
  for (let t = 0; t < seconds; t += 0.05) {
    see.move?.(t); roam(city, pets, 0.05, see, random);
    assert.deepEqual(pets.map((a) => a.kind), ['dog', 'cat'], 'there is always one of each');
    for (const a of pets) { assert.ok(free(city, ...at(a)), `${a.kind} ${a.doing} at ${at(a)}`); assert.doesNotMatch(about(a), /undefined/); seen.add(`${a.kind} ${a.doing}`); }
  }
  return seen;
}

test('every city has a stray dog and a stray cat, and they change nothing in it', () => {
  for (const [name, text] of Object.entries(saves)) {
    const city = restore(text), before = JSON.stringify(city), seen = watch(city, { hour: name === 'night' ? 23 : 12, winter: name === 'winter' }, 300);
    assert.equal(JSON.stringify(city), before, name);
    assert.ok(seen.size > 4, `${name}: ${[...seen]}`);
  }
});

test('they sleep, chase, follow people and steal a fish', () => {
  const city = restore(saves.town); let y = 30; while (hinder(city, 'fishery', 77, y, true)) y++; assert.equal(build(city, 'fishery', 77, y, true), null); city.items.at(-1).left = 0;
  const who = { x: 55.5, y: 48.5 }, goods = JSON.stringify(city.goods);
  const seen = watch(city, { walkers: [who], move: (t) => { who.x = 52.5 + Math.abs(t * 1.5 % 40 - 20); } }, 5400);
  for (const what of ['dog sun', 'cat sun', 'dog chase', 'cat flee', 'cat smug', 'dog follow', 'cat steal', 'cat carry', 'cat eat', 'cat tease']) assert.ok(seen.has(what), what);
  assert.equal(JSON.stringify(city.goods), goods, 'no fish is missing from the store');
  const me = { x: 54.5, y: 48.5 }; assert.ok(watch(city, { me }, 1200).has('dog mayor'));
});

test('whoever builds on their place finds them beside it, and high water sends them uphill', () => {
  const city = restore(saves.new), pets = strays(city), [x, y] = at(pets[0]);
  city.items.push({ id: 900, kind: 'home', x: x - 1, y: y - 1, left: 5, people: 0, mood: 50 });
  aside(city, pets); assert.notDeepEqual(at(pets[0]), [x, y]); assert.ok(free(city, ...at(pets[0])));
  const wet = (a) => a < x + 6; aside(city, pets, wet); for (const a of pets) assert.ok(!wet(...at(a)));
});

test('the same city has the same two, and each pose is a different figure', () => {
  const look = (text) => strays(restore(text)).map(({ kind, coat, x, y }) => [kind, coat, x, y]);
  assert.deepEqual(look(saves.town), look(saves.town));
  for (const kind of ['dog', 'cat']) {
    assert.match(nameOf({ kind }), /^Stray (dog|cat)$/);
    const all = ['stand', 'step', 'sit', 'sleep'].map((pose) => stray(kind, 0, pose).cubes.join(''));
    assert.equal(new Set(all).size, 4);
    for (let coat = 0; coat < 4; coat++) assert.ok(stray(kind, coat, 'stand', true).cubes.some(Boolean));
  }
  assert.equal(poseOf({ path: [], doing: 'sun' }), 'sleep'); assert.equal(poseOf({ path: [[1, 1]], doing: 'chase', runs: true }, 0.12), 'step');
});
