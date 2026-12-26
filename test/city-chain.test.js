// The city on the chain: the page and the validators use the same numbers and come to the same city. Go plays the same logs
// (tools/dukat-chain/realm/city/city_test.go).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { FILE as TABLES, text } from '../scripts/city-tables.mjs';
import { FILE as LOGS, play } from '../scripts/city-logs.mjs';

const page = '../tools/dukat-chain/cmd/dukat-wallet/page/';
const rules = await import(`${page}city-rules.js`), moves = await import(`${page}moves.js`), { alike, bare, found, revive } = await import(`${page}chain-city.js`), { playAs } = await import(`${page}guests.js`);
const { live } = await import(`${page}folk.js`), { strays } = await import(`${page}strays.js`);
const { grounds, logs } = JSON.parse(readFileSync(LOGS, 'utf8'));

test('the numbers that the chain reads are those of the page', () => {
  assert.equal(readFileSync(TABLES, 'utf8'), text(), 'run node scripts/city-tables.mjs and node scripts/city-logs.mjs');
});
test('a log played again gives the same city, whoever plays in the browser', () => {
  playAs('pig', true);
  for (const l of logs) {
    rules.settleOn(rules.landFrom(...grounds[l.land])); const c = found({ planet: 0, land: l.land }, l.seed); rules.tread(c); if (l.spirit) c.spirit = l.spirit; if (l.turn) c.turn = l.turn;
    moves.replay(c, Buffer.from(l.log, 'base64')); assert.deepEqual(JSON.parse(JSON.stringify(bare(c))), l.city, l.name);
  }
  playAs(null);
});
test('what the page writes down while somebody plays is a log that can be played', () => {
  const { city, log } = play({ land: 1, law: 'stoic', days: 6, seed: 11, fuss: 3 });
  rules.settleOn(rules.landFrom(...grounds[1])); const again = found({ planet: 0, land: 1 }, 11); rules.tread(again); moves.replay(again, log);
  assert.deepEqual(bare(again), bare(city)); assert.ok(alike(again, city)); assert.throws(() => moves.replay(again, [0, 1, 2, 44, 44]), 'nothing can be built on the market square');
});
test('a city that comes back from the chain goes on as if it had never been away', () => {
  const { city, log } = play({ land: 2, law: 'mixed', days: 5, seed: 3_900_000_000, fuss: 2 }), on = { planet: 0, land: 2 };
  assert.ok(moves.movesIn(log) > 10); assert.equal(moves.movesIn([160, 2, 0]), 1);
  const back = revive(on, JSON.parse(JSON.stringify({ ...city, chain: undefined }))); assert.ok(alike(back, city)); assert.equal(back.folk.seed, 3_900_000_000);
  for (const c of [city, back]) { rules.settleOn(rules.landFrom(...grounds[2])); rules.tread(c); moves.begin(c); live(c, 1440); }
  assert.ok(alike(back, city)); back.goods.grain++; assert.ok(!alike(back, city)); assert.equal(revive(on, { v: 1 }), null);
  assert.ok(strays(back).every((a) => a.coat >= 0 && a.coat < 4), 'the numbers of the chain are as large as 32 bits allow');
});
