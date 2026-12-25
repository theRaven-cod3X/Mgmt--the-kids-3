import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const page = '../tools/dukat-chain/cmd/dukat-wallet/page/';
const { build, feels, hinder, pass, read, restore } = await import(page + 'city-rules.js');
const { PRANKS, carts, chance, fetch, order, pairs, peace } = await import(page + 'mischief.js');
const { free, route } = await import(page + 'mayor.js');
const { DOGS, about, aside, heel, nameOf, ownDog, poseOf, readDog, roam, stray, strays } = await import(page + 'strays.js');
const { examples } = createRequire(import.meta.url)('../scripts/check-city.cjs');
const { saves } = await examples();
const dice = (q = 1) => () => { q = Math.imul(q, 48271) >>> 0 || 1; return q % 2147483647 / 2147483647; };
const at = (a) => [Math.floor(a.x), Math.floor(a.y)];

/** Lets half an hour go by and tells everything the two were seen doing. */
function watch(city, see = {}, seconds = 1800, random = dice()) {
  const pets = strays(city), seen = new Set();
  for (let t = 0; t < seconds; t += 0.05) {
    see.move?.(t); roam(city, pets, 0.05, see, random);
    assert.deepEqual(pets.map((a) => a.kind), Array.from({ length: pairs(city) }, () => ['dog', 'cat']).flat(), 'always as many dogs as cats');
    for (const a of pets) { assert.ok(free(city, ...at(a)), `${a.kind} ${a.doing} at ${at(a)}`); assert.doesNotMatch(about(a), /undefined/); seen.add(`${a.kind} ${a.doing}`); }
  }
  return seen;
}

test('every city has as many stray dogs as cats, more in a larger one, and they change nothing in it', () => {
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

test('the own dog walks behind the figure on free ground, waits, and falls asleep', () => {
  const city = restore(saves.town), dog = ownDog(4), me = { x: 52.5, y: 48.5, way: [1, 0] };
  heel(city, dog, me, 0.05); assert.ok(free(city, ...at(dog))); assert.ok(Math.hypot(dog.x - me.x, dog.y - me.y) < 1.6);
  const path = route(city, me, 50, 90); let most = 0;
  for (const [x, y] of path) for (let k = 0; k < 5; k++) { me.x += (x + 0.5 - me.x) / (5 - k); me.y += (y + 0.5 - me.y) / (5 - k); heel(city, dog, me, 0.05); most = Math.max(most, Math.hypot(dog.x - me.x, dog.y - me.y)); assert.ok(free(city, ...at(dog)), `${at(dog)}`); assert.equal(about(dog).includes('undefined'), false); }
  assert.ok(most < 3, `it keeps up: ${most}`); assert.equal(dog.doing, 'heel');
  for (let t = 0; t < 5; t += 0.05) heel(city, dog, me, 0.05); assert.equal(poseOf(dog), 'sit');
  for (let t = 0; t < 15; t += 0.05) heel(city, dog, me, 0.05); assert.equal(poseOf(dog), 'sleep');
  me.x = 60.5; me.y = 50.5; heel(city, dog, me, 0.05, true); assert.ok(Math.hypot(dog.x - 60.5, dog.y - 50.5) < 1.6, 'without movement it is simply there');
  assert.equal(nameOf(dog), 'Your dog'); assert.equal(DOGS.length, 6);
  for (const text of [null, '', '6', '-1', '1.5', 'x', '00']) assert.equal(readDog(text), 0); assert.equal(readDog('5'), 5);
  assert.notDeepEqual(stray('dog', 1, 'sit', false, true).cubes, stray('dog', 1, 'sit').cubes);
});

test('mischief is mild, ends by itself with a gift, or at once with the own dog, and the same city always tells the same', () => {
  const run = (days) => { const city = restore(saves.village), news = []; for (let d = 0; d < days * 24; d++) news.push(...pass(city, 60)); return { city, news }; };
  assert.deepEqual(run(20), run(20));
  const found = {}, city = restore(saves.village); assert.equal(pairs(city), 2);
  for (let h = 0; h < 24 * 90 && Object.keys(found).length < 3; h++) { pass(city, 60); city.goods.fish = 50; const { mess } = city.polis; if (mess) found[mess.kind] ||= JSON.stringify(city); }
  assert.deepEqual(Object.keys(found).sort(), Object.keys(PRANKS).sort());
  for (const [kind, text] of Object.entries(found)) {
    const mine = read(text), theirs = read(text), home = mine.items.find((i) => i.kind === 'home' && i.people), was = mine.goods.fish; assert.ok(mine, kind);
    assert.equal(carts(mine), kind === 'street' ? 0.9 : 1); assert.equal(feels(mine, home).some(([t]) => t === 'a stall on its side'), kind === 'stall');
    assert.ok(fetch(mine)); assert.equal(fetch(mine), null, 'a second press does nothing'); assert.equal(mine.goods.fish - was, kind === 'fish' ? 2 : 0); assert.equal(chance(mine), 0); assert.match(peace(mine), /quiet for now/);
    for (let h = 0; h < 23; h++) { pass(mine, 60); assert.equal(mine.polis.mess, null); } assert.ok(read(JSON.stringify(mine)));
    const news = []; while (theirs.polis.mess) news.push(...pass(theirs, 60)); assert.match(news.join(' '), /a cat has left (4 fish|4 flax|1 amber)/);
  }
});

test('good order makes mischief rarer, a camp has none, and a strange save is refused', () => {
  const camp = restore(saves.new), town = restore(saves.town); assert.equal(chance(camp), 0); assert.equal(pairs(camp), 1); assert.equal(pairs(town), 3);
  assert.deepEqual(order(town), ['the moot under the linden']); assert.equal(chance(town), 40); town.items = town.items.filter((i) => i.kind !== 'moot'); assert.equal(chance(town), 60);
  pass(town, 60); const text = (mess) => JSON.stringify({ ...town, polis: { ...town.polis, mess } }), good = { kind: 'stall', until: 90000, fish: 0, seen: false };
  assert.ok(read(text(good))); assert.ok(read(text(undefined)), 'an older city'); for (const bad of [{ ...good, kind: 'toString' }, { ...good, until: '9' }, { ...good, fish: 0.5 }, { ...good, seen: 1 }, 7]) assert.equal(read(text(bad)), null);
  const pets = strays(town); assert.equal(pets.length, 6); town.items.filter((i) => i.people).slice(1).forEach((i) => { i.people = 0; }); aside(town, pets); assert.equal(pets.length, 2);
});

test('a village without fish and without carts still has its mischief, the same one again', () => {
  const city = restore(saves.village), seen = []; city.items = city.items.filter((i) => !['road', 'fishery'].includes(i.kind));
  for (let h = 0; h < 24 * 60; h++) { city.goods.fish = 0; pass(city, 60); const { mess } = city.polis; if (mess && seen.at(-1) !== mess.until) { assert.equal(mess.kind, 'stall'); seen.push(mess.until); } }
  assert.ok(seen.length > 1);
});
