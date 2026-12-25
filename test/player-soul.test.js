// The soul animal of a player: page/soul.js.
import assert from 'node:assert/strict';
import test from 'node:test';

const page = '../tools/dukat-chain/cmd/dukat-wallet/page/', kept = {};
globalThis.localStorage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = String(v); } };
const { adult, animalOf, costumed, keepSoul, readSoul, real } = await import(`${page}soul.js`);
const { RACE, gift } = await import(`${page}guests.js`), { fresh } = await import(`${page}city-rules.js`), { mayor, plain } = await import(`${page}mayor.js`), { give } = await import(`${page}visit.js`);

test('the animal follows the lunar new year, not the first of January', () => {
  for (const [y, m, d, animal] of [[1990, 1, 26, 'snake'], [1990, 1, 27, 'horse'], [2000, 2, 4, 'rabbit'], [2000, 2, 5, 'dragon'], [1985, 2, 19, 'rat'], [1985, 2, 20, 'ox'], [1966, 1, 20, 'snake'], [1966, 1, 21, 'horse'], [1988, 2, 17, 'dragon'], [1979, 12, 31, 'goat'], [2008, 2, 7, 'rat'], [2008, 1, 1, 'pig']]) assert.equal(animalOf(y, m, d), animal, `${y}-${m}-${d}`);
  for (let y = 1911; y <= 2030; y++) { assert.equal(animalOf(y, 6, 1), RACE[(y - 4) % 12]); assert.equal(animalOf(y, 1, 1), RACE[(y - 5) % 12]); }
});
test('only real dates count, and the game is for adults', () => {
  const now = new Date(2026, 11, 25);
  for (const bad of [[1990, 2, 30], [2026, 12, 26], [1910, 5, 5], [0, 0, 0], [NaN, 1, 1]]) assert.equal(real(...bad, now), false, String(bad)); assert.ok(real(2000, 2, 29, now));
  assert.equal(adult(2008, 12, 25, now), true); assert.equal(adult(2008, 12, 26, now), false);
});
test('only the animal is kept, and nothing else is read', () => {
  assert.equal(readSoul(null), null); assert.equal(readSoul('{"animal":"cat","plays":true}'), null); assert.deepEqual(readSoul('{"animal":null,"plays":true}'), { animal: null, plays: false });
  assert.deepEqual(readSoul('{"animal":"ox","plays":true,"born":"1985-05-05"}'), { animal: 'ox', plays: true });
});
test('its gift counts in every year while somebody plays as it, and a code for friends says nothing of it', async () => {
  const c = fresh(); assert.ok(RACE.every((a) => !gift(c, a)));
  keepSoul({ animal: 'pig', plays: true }); assert.equal(costumed(), 'pig'); assert.deepEqual(RACE.filter((a) => gift(c, a)), ['pig']); assert.equal(kept['dukat-soul'], '{"animal":"pig","plays":true}');
  assert.equal(await give(c, { ...plain(), soul: 'pig' }), await give(c, plain()));
  keepSoul({ animal: 'pig', plays: false }); assert.equal(costumed(), undefined); assert.ok(RACE.every((a) => !gift(c, a)));
  const looks = RACE.map((soul) => mayor({ ...plain(), soul }).cubes.join()); assert.equal(new Set(looks).size, 12);
});
