// The one map of all planets: three offers, common planets, and the same answer everywhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BIRTH, around, at, crossings, first, free, lay, left, nextDoor, offers, planetName, readyName, ring } from '../public/planet-atlas.js';

const named = (/** @type {{ e: number, s: number }} */ p) => readyName(`${p.e} ${p.s}`);
/** Lets so many players join. Each picks one of the three by `pick`. @param {number} players @param {(n: number) => number} pick */
function grown(players, pick) {
  const map = [first()], short = { middle: 0 };
  for (let n = 0; n < players; n++) {
    const three = offers(map, `block ${n}`);
    assert.equal(three.length, 3);
    assert.equal(new Set(three.map((o) => `${o.place.e},${o.place.s}`)).size, 3, 'three different places');
    for (const { place } of three) { assert.equal(at(map, place), undefined); assert.ok(around(map, place).some(Boolean)); }
    if (!three.some((o) => o.kind === 'middle')) short.middle++;
    lay(map, { ...three[pick(n) % 3].place, kind: 'player', seed: `${n}`, name: readyName(`${n}`) }, named);
  }
  return { map, ...short };
}

test('everybody is offered three free places beside a planet, whatever the others pick', () => {
  const always = [() => 0, () => 1, () => 2], mixed = [(/** @type {number} */ n) => n, (/** @type {number} */ n) => (n * 7919 + (n >> 2)) % 3];
  for (const pick of [...always, ...mixed]) {
    const { map, middle } = grown(200, pick);
    assert.equal(new Set(map.map((p) => `${p.e},${p.s}`)).size, map.length, 'no place is given twice');
    assert.ok(free(map).every((p) => p.beside.length < BIRTH), 'no gap between three planets stays open');
    if (mixed.includes(pick)) assert.ok(middle < 5, `${middle} of 200 had no middle place`);
  }
});

test('home is nearer than the frontier, both lie beside a player, and the middle beside a common planet', () => {
  const { map } = grown(60, (n) => n);
  for (let n = 0; n < 50; n++) {
    const three = offers(map, `later ${n}`), of = (/** @type {string} */ kind) => three.find((o) => o.kind === kind)?.place;
    const home = of('home'), frontier = of('frontier'), middle = of('middle');
    assert.ok(home && frontier && middle);
    assert.ok(crossings(home) <= crossings(frontier));
    assert.ok(around(map, home).some((p) => p?.kind === 'player') && around(map, frontier).some((p) => p?.kind === 'player'));
    const after = structuredClone(map);
    lay(after, { ...middle, kind: 'player', seed: 'x', name: 'Xx' }, named);
    assert.ok(around(after, middle).some((p) => p?.kind === 'common'), 'there, or born with it');
  }
});

test('the third planet beside a gap brings a common one, which nobody owns', () => {
  const map = [first()], put = (/** @type {number} */ e, /** @type {number} */ s) => lay(map, { e, s, kind: 'player', seed: 'x', name: 'Xx' }, named);
  assert.deepEqual(put(1, 0), []);
  assert.deepEqual(put(2, 0), []);
  assert.deepEqual(put(2, 1), []); // 1,1 has two neighbours now
  const born = put(0, 1);
  assert.deepEqual(born.map((p) => [p.e, p.s, p.kind]), [[1, 1, 'common']]);
  assert.throws(() => put(1, 1), /taken/);
  assert.throws(() => put(9, 9), /beside/);
});

test('a second planet lies next door while a side is free', () => {
  const map = [first()], own = { e: 1, s: 0 };
  lay(map, { ...own, kind: 'player', seed: 'x', name: 'Xx' }, named);
  const doors = nextDoor(map, [own], 'a');
  assert.equal(doors.length, 3);
  for (const { kind, place } of doors) { assert.equal(kind, 'beside'); assert.equal(crossings(place, own), 1); }
});

test('the same map and the same block give the same offer, so the chain can check it', () => {
  const { map } = grown(40, (n) => n);
  assert.deepEqual(offers(map, 'a block'), offers(structuredClone(map), 'a block'));
  assert.deepEqual(grown(40, (n) => n).map, map);
});

test('a name follows the rule of the chain', () => {
  assert.equal(planetName('  Nová   Zem '), 'Nová Zem');
  for (const bad of ['', 'x', 'a'.repeat(25), '<b>', 'a@b.sk', 'www.a', 'a\u0301\u0301\u0301\u0301b', '\u0301ab', 'a \u0301b', 'ab\u200c', 'a\u200c\u200cb', '1\u200cb', 'a\ufe0fb', 'a\u034fb', 'a\u20ddb']) assert.equal(planetName(bad), null, bad);
  for (const good of ['मृत सागर', 'อ่าวมังกร', 'সোনার বাংলা', 'می\u200cخواهم', 'Việt']) assert.equal(planetName(good), good); // vowel signs are marks, not letters
  for (let n = 0; n < 200; n++) assert.ok(planetName(readyName(`${n}`)));
});

test('all eight around a planet come first, and the next base needs three or five more', () => {
  const base = { e: 4, s: -2 }, flags = [base, ...ring(base)];
  assert.equal(ring(base).length, 8);
  assert.equal(left([base], base).length, 8);
  assert.equal(left(flags.slice(0, -1), base).length, 1);
  assert.deepEqual(left(flags, base), []);
  for (const next of ring(base)) assert.equal(left(flags, next).length, crossings(next, base) === 1 ? 3 : 5);
});
