import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';

const page = '../tools/dukat-chain/cmd/dukat-wallet/page/';
// The twelve animals of the zodiac as guests of the city: page/guests.js.
const { ANIMALS, HELP, RACE, arrive, daysLeft, everybody, gift, guestsOf, helpOf, ringOf, spot, yearOf } = await import(`${page}guests.js`);
const { banquet, feast, flows, fresh, pass, restore, room, swapsOf, what } = await import(`${page}city-rules.js`);
const { foresee, polisOf, today } = await import(`${page}polis.js`);
const { ZODIAC } = await import(`${page}zodiac.js`);
const { MOMENTS, SPEAKERS, TALE, VOICE, line } = await import(`${page}lines.js`);
const { examples } = createRequire(import.meta.url)('../scripts/check-city.cjs');
const { saves } = await examples();
const town = () => { const c = restore(saves.zodiac); c.polis.guests = undefined; return c; };
const inYear = (c, animal) => { c.minutes = ((RACE.indexOf(animal) + 12) * 28 * 24 + 12) * 60; return c; };

test('every animal has a place, a model, a help and its three lines, and no line promises anything', () => {
  assert.deepEqual(Object.keys(ZODIAC), RACE); assert.deepEqual(Object.keys(HELP), RACE); assert.deepEqual(Object.keys(VOICE), RACE);
  const all = [...TALE];
  for (const a of RACE) { assert.ok(SPEAKERS[VOICE[a]]); for (const m of ['comes', 'helps', 'year']) { const text = line(VOICE[a], MOMENTS[m], 1); assert.ok(text, `${a} ${m}`); all.push(text); } }
  assert.equal(all.length, 42); assert.equal(new Set(all).size, 42); for (const text of [...all, ...Object.values(ANIMALS).map((a) => a.gives)]) assert.doesNotMatch(text, /DUKT|coin|luck|fortune|birthday|buy|hurry up|stake|bet\b/i);
});

test('they come to a town in the order of the race, one every two days, and only where their place is', () => {
  const c = town(), news = []; c.minutes = 40 * 1440 + 360;
  for (let d = 0; d < 26; d++) { arrive(c, news); arrive(c, news); assert.equal(guestsOf(c).length, Math.min(12, 1 + (d >> 1))); c.minutes += 1440; }
  assert.deepEqual(guestsOf(c), RACE); assert.ok(everybody(c)); assert.ok(ringOf(c)); assert.equal(news.filter((n) => /A guest has come/.test(n)).length, 12); assert.match(news.at(-1), /all twelve/);
  const v = town(); v.best = 1; arrive(v, news); assert.deepEqual(guestsOf(v), []);
  const no = town(); no.items = no.items.filter((i) => i.kind !== 'granary'); arrive(no, news); assert.deepEqual(guestsOf(no), ['ox'], 'without a granary no rat, and nobody waits for it');
  assert.deepEqual(guestsOf(fresh()), []);
});

test('each stands on free ground, the dragon and the rooster above it', () => {
  const c = town(); for (const a of RACE) { const at = spot(c, a); assert.ok(at, a); if (!at.over) for (let k = 0; k < 9; k++) assert.ok(!what(c, Math.floor(at.x) - 1 + (k % 3), Math.floor(at.y) - 1 + Math.floor(k / 3)), a); }
});

test('a year has 28 days, begins with the rat, and only its own gift counts', () => {
  const c = town(); c.minutes = 360; assert.equal(yearOf(c), 'rat'); assert.equal(daysLeft(c), 28); c.minutes = 27 * 1440 + 360; assert.equal(yearOf(c), 'rat'); assert.equal(daysLeft(c), 1); c.minutes += 1440; assert.equal(yearOf(c), 'ox');
  for (const a of RACE) { inYear(c, a); assert.deepEqual(RACE.filter((b) => gift(c, b)), [a]); } c.best = 1; assert.ok(RACE.every((a) => !gift(c, a)));
  const at = (animal, f) => f(inYear(town(), animal));
  assert.ok(at('rat', room) > at('ox', room) * 1.09); assert.equal(at('monkey', swapsOf), at('pig', swapsOf) + 1);
  assert.equal(at('pig', (x) => banquet(x, false).beer), Math.round(at('rat', (x) => banquet(x, false).beer) * 0.8)); assert.ok(at('ox', flows).grain > at('rat', flows).grain * 1.05);
  const long = (animal) => at(animal, (x) => { for (const g in x.goods) x.goods[g] = 300; x.party = 0; assert.equal(feast(x), null); return x.party; }); assert.equal(long('goat') - long('rat'), 1440);
});

test('the help of each is a full sentence and leads somewhere real, in a full city and in an empty one', () => {
  for (const [name, text] of Object.entries(saves)) { const c = restore(text); for (const a of RACE) { const h = helpOf(c, a, [{ name: 'Seaside', goods: { ...c.goods, timber: 290 }, room: 300 }]); assert.match(h.text, /^[A-Z“].*[.]$/, `${name} ${a}`); assert.doesNotMatch(h.text, /undefined|NaN|Infinity|null/); } }
  const c = town(); assert.equal(helpOf(c, 'monkey').link, 'puzzles.html'); assert.match(helpOf(c, 'horse', []).text, /no other city/);
  c.goods.flax = 0; assert.match(helpOf(c, 'horse', [{ name: 'Seaside', goods: { ...c.goods, flax: 200 }, room: 300 }]).text, /Seaside has more flax/);
});

test('the dragon names the trouble that really comes', () => {
  let seen = 0; const c = town(); let said = null;
  for (let h = 0; h < 24 * 40; h++) { for (const g in c.goods) c.goods[g] = 150; const day = today(c); pass(c, 60); if (today(c) === day) continue; const t = polisOf(c).trouble; if (t && said) { assert.equal(t.kind, said.kind); assert.equal(t.day, said.day); seen++; said = null; } const f = foresee(c); if (!t && f.days === 2) said = { kind: f.kind, day: today(c) + 2 }; }
  assert.ok(seen >= 3, String(seen));
});

test('a saved city keeps its guests, and a broken note about them is not taken', () => {
  const c = town(); arrive(c, []); const back = restore(JSON.stringify(c)); assert.deepEqual(back.polis.guests, c.polis.guests);
  for (const bad of [{ here: ['cat'], next: 1 }, { here: ['rat', 'rat'], next: 1 }, { here: 'rat', next: 1 }, { here: [], next: 'x' }, { here: [], next: 1, say: { who: '<b>', what: 'comes' } }]) { const x = JSON.parse(JSON.stringify(c)); x.polis.guests = bad; assert.notDeepEqual(restore(JSON.stringify(x))?.polis?.guests, bad); }
});
