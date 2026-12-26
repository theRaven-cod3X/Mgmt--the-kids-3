// The city on the chain: the page and the validators use the same numbers and come to the same city. Go plays the same logs
// (tools/dukat-chain/realm/city/city_test.go).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { FILE as TABLES, text } from '../scripts/city-tables.mjs';
import { FILE as LOGS, play } from '../scripts/city-logs.mjs';

const page = '../tools/dukat-chain/cmd/dukat-wallet/page/';
const rules = await import(`${page}city-rules.js`), moves = await import(`${page}moves.js`), { bare, found } = await import(`${page}chain-city.js`), { playAs } = await import(`${page}guests.js`);
const { grounds, logs } = JSON.parse(readFileSync(LOGS, 'utf8'));

test('the numbers that the chain reads are those of the page', () => {
  assert.equal(readFileSync(TABLES, 'utf8'), text(), 'run node scripts/city-tables.mjs and node scripts/city-logs.mjs');
});
test('a log played again gives the same city, whoever plays in the browser', () => {
  playAs('pig', true);
  for (const l of logs) {
    rules.settleOn(rules.landFrom(...grounds[l.land])); const c = found({ planet: 0, land: l.land }, l.seed); rules.tread(c); if (l.spirit) c.spirit = l.spirit;
    moves.replay(c, Buffer.from(l.log, 'base64')); assert.deepEqual(JSON.parse(JSON.stringify(bare(c))), l.city, l.name);
  }
  playAs(null);
});
test('what the page writes down while somebody plays is a log that can be played', () => {
  const { city, log } = play({ land: 1, law: 'stoic', days: 6, seed: 11, fuss: 3 });
  rules.settleOn(rules.landFrom(...grounds[1])); const again = found({ planet: 0, land: 1 }, 11); rules.tread(again); moves.replay(again, log);
  assert.deepEqual(bare(again), bare(city)); assert.throws(() => moves.replay(again, [0, 1, 2, 44, 44]), 'nothing can be built on the market square');
});
