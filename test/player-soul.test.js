// The spirit animal of a player: page/soul.js.
import assert from 'node:assert/strict';
import test from 'node:test';

const page = '../tools/dukat-chain/cmd/dukat-wallet/page/', kept = {};
globalThis.localStorage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = String(v); } };
const { ELEMENTS, adult, animalOf, costumed, disguise, elementOf, gives, keepSoul, readSoul, real, recordOf, yearsOf } = await import(`${page}soul.js`);
const { RACE, gift } = await import(`${page}guests.js`), { feels, fresh } = await import(`${page}city-rules.js`), { mayor, plain } = await import(`${page}mayor.js`), { give } = await import(`${page}visit.js`);

test('the animal follows the lunar new year, not the first of January', () => {
  for (const [y, m, d, animal] of [[1990, 1, 26, 'snake'], [1990, 1, 27, 'horse'], [2000, 2, 4, 'rabbit'], [2000, 2, 5, 'dragon'], [1985, 2, 19, 'rat'], [1985, 2, 20, 'ox'], [1966, 1, 20, 'snake'], [1966, 1, 21, 'horse'], [1988, 2, 17, 'dragon'], [1979, 12, 31, 'goat'], [2008, 2, 7, 'rat'], [2008, 1, 1, 'pig']]) assert.equal(animalOf(y, m, d), animal, `${y}-${m}-${d}`);
  for (let y = 1911; y <= 2030; y++) { assert.equal(animalOf(y, 6, 1), RACE[(y - 4) % 12]); assert.equal(animalOf(y, 1, 1), RACE[(y - 5) % 12]); }
});
test('only real dates count, and the game is for adults', () => {
  const now = new Date(2026, 11, 25);
  for (const bad of [[1990, 2, 30], [2026, 12, 26], [1910, 5, 5], [0, 0, 0], [NaN, 1, 1]]) assert.equal(real(...bad, now), false, String(bad)); assert.ok(real(2000, 2, 29, now));
  assert.equal(adult(2008, 12, 25, now), true); assert.equal(adult(2008, 12, 26, now), false);
});
test('the element follows the same new year, and an animal with its element stands for one year in sixty', () => {
  for (const [y, m, d, is] of [[1984, 6, 1, 'wood rat'], [1990, 1, 26, 'earth snake'], [1990, 1, 27, 'metal horse'], [2000, 2, 4, 'earth rabbit'], [2000, 2, 5, 'metal dragon'], [1976, 5, 5, 'fire dragon'], [1972, 5, 5, 'water rat'], [2003, 6, 1, 'water goat'], [1985, 2, 19, 'wood rat'], [1985, 2, 20, 'wood ox']]) assert.equal(`${elementOf(y, m, d)} ${animalOf(y, m, d)}`, is, `${y}-${m}-${d}`);
  assert.deepEqual(yearsOf('rat', 'wood', 2026), [1924, 1984]); assert.deepEqual(yearsOf('horse', 'metal', 2026), [1930, 1990]); assert.equal(new Set(ELEMENTS).size, 5);
});
test('only the animal and the element are kept, and nothing else is read', () => {
  assert.equal(readSoul(null), null); assert.equal(readSoul('{"animal":"cat","plays":true}'), null);
  assert.deepEqual(readSoul('{"animal":null,"plays":true}'), { animal: null, plays: false, own: null, element: null, cat: false });
  assert.deepEqual(readSoul('{"animal":"ox","plays":true,"born":"1985-05-05"}'), { animal: 'ox', plays: true, own: 'ox', element: null, cat: false }, 'an older copy knew only the own animal');
  assert.deepEqual(readSoul('{"animal":"rabbit","plays":true,"own":"pig","element":"gold","cat":true}'), { animal: 'rabbit', plays: true, own: 'pig', element: null, cat: true });
  assert.deepEqual(readSoul('{"animal":"ox","plays":true,"own":null,"element":"fire","cat":true}'), { animal: 'ox', plays: true, own: null, element: null, cat: false });
});
test('what goes onto the chain is the animal, the element, and if it is the own one', () => {
  const s = (o) => ({ animal: 'ox', plays: true, own: 'ox', element: 'wood', cat: false, ...o });
  assert.deepEqual(recordOf(s()), { animal: 'ox', element: 'wood', own: true }); assert.deepEqual(recordOf(s({ animal: 'pig' })), { animal: 'pig', element: 'wood' });
  assert.deepEqual(recordOf(s({ element: null })), { animal: 'ox' }); assert.deepEqual(recordOf(s({ animal: 'rabbit', own: null, element: null, cat: true })), { animal: 'rabbit' }); assert.equal(recordOf(s({ animal: null })), null);
  assert.match(gives(recordOf(s())), /born in the Chinese year .*1985/); assert.doesNotMatch(gives(recordOf(s({ animal: 'pig' }))), /born in/);
});
test('its gift counts in every year while somebody plays as it, and a code for friends says nothing of it', async () => {
  const c = fresh(), home = c.items.find((i) => i.kind === 'home'), more = () => feels(c, home).find(([what]) => /own year/.test(what))?.[1]; assert.ok(RACE.every((a) => !gift(c, a)));
  keepSoul({ animal: 'pig', plays: true, own: 'pig', element: 'water' }); assert.equal(costumed(), 'pig'); assert.deepEqual(RACE.filter((a) => gift(c, a)), ['pig']); assert.equal(more(), 3);
  assert.equal(kept['dukat-soul'], '{"animal":"pig","plays":true,"own":"pig","element":"water","cat":false}');
  assert.equal(await give(c, { ...plain(), soul: 'pig', element: 'water' }), await give(c, plain()));
  keepSoul({ animal: 'rabbit', plays: true, own: 'pig', element: 'water', cat: true }); assert.deepEqual(RACE.filter((a) => gift(c, a)), ['rabbit']); assert.equal(more(), undefined, 'only the own one brings more'); assert.equal(disguise(), 'cat');
  const there = { ...c, chain: { planet: 0, land: 1 } }; assert.ok(RACE.every((a) => !gift(there, a)), 'a city on the chain knows only what the chain recorded');
  there.spirit = { animal: 'ox', yours: true }; assert.deepEqual(RACE.filter((a) => gift(there, a)), ['ox']);
  keepSoul({ animal: 'pig', plays: false, own: 'pig' }); assert.equal(costumed(), undefined); assert.ok(RACE.every((a) => !gift(c, a))); assert.equal(more(), undefined);
  const looks = [...RACE, 'cat'].map((soul) => mayor({ ...plain(), soul }).cubes.join()); assert.equal(new Set(looks).size, 13);
  assert.equal(new Set(ELEMENTS.map((element) => mayor({ ...plain(), soul: 'rat', element }).palette.join())).size, 5);
});
