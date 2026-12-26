// The deed that only one law of a city can do, and a grown world as a mosaic on the market square.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const at = (f) => import(`../tools/dukat-chain/cmd/dukat-wallet/page/${f}.js`);
const [rules, polis, deeds, mosaic, world] = await Promise.all(['city-rules', 'polis', 'deeds', 'mosaic', 'world'].map(at));
const { play } = await import('../scripts/try-city.mjs');
let kept; play(0, 14, 'mixed', null, false, (c) => { kept = JSON.stringify(c); }); // a town after two weeks
const city = (law) => { const c = JSON.parse(kept); c.polis.law = law; delete c.polis.deed; c.party = 0; c.goods.grain = 200; world.wake(c); return c; };

test('each law has one deed, once a week, and says why not', () => {
  for (const law of ['stoic', 'cynic', 'mixed']) {
    const c = city(law);
    assert.equal(deeds.undone(c), null);
    assert.equal(deeds.act(c), null);
    assert.match(deeds.act(c), /Again in 7 days/);
    assert.ok(polis.sound(c.polis) && rules.read(JSON.stringify(c)), 'the city can be saved');
    c.polis.law = law === 'mixed' ? 'stoic' : 'mixed';
    assert.match(deeds.undone(c), /Once a week/, 'another law does not start the week again');
  }
  assert.match(deeds.undone({ polis: {}, minutes: 0 }), /Without a law/);
});

test('the store opens only with enough grain, and a neighbour gets it', () => {
  const c = city('stoic'); c.goods.grain = 10;
  assert.match(deeds.act(c), /need 40 grain/); assert.equal(c.goods.grain, 10);
  c.goods.grain = 100; assert.equal(deeds.act(c), null); assert.equal(c.goods.grain, 60);
  const home = c.items.find((i) => i.kind === 'home' && i.people);
  assert.ok(rules.feels(c, home).some(([what]) => what === 'a shared loaf'));
  c.minutes += 3 * 1440; assert.ok(!rules.feels(c, home).some(([what]) => what === 'a shared loaf'));
});

test('a feast without goods takes nothing, and both advisers help the work', () => {
  const c = city('cynic'), had = JSON.stringify(c.goods);
  assert.equal(deeds.act(c), null); assert.ok(c.party >= 1440); assert.equal(JSON.stringify(c.goods), had);
  delete c.polis.deed; assert.match(deeds.act(c), /still going on/);
  const m = city('mixed'); assert.equal(deeds.lasting(m), null); deeds.act(m); assert.equal(deeds.lasting(m).works, 1.1);
});

test('a broken deed or mosaic in a saved city is not read', () => {
  const c = city('mixed'); c.mosaic = { id: 'abc123', side: 32, tiles: mosaic.sample() };
  assert.ok(rules.read(JSON.stringify(c)));
  for (const bad of [{ id: '<b>', side: 32, tiles: mosaic.sample() }, { id: 'a', side: 32, tiles: '012' }, { id: 'a', side: 32, tiles: '9'.repeat(676) }, null, 5]) assert.equal(rules.read(JSON.stringify({ ...c, mosaic: bad })), null);
  for (const bad of [{ law: 'none', day: 1, until: 2 }, { law: 'stoic', day: 'x', until: 2 }, null]) assert.equal(rules.read(JSON.stringify({ ...c, polis: { ...c.polis, deed: bad } })), null);
});

test('worlds of every size become stones', () => {
  const small = Array(1024).fill('0'); for (const [i, v] of [[33, '1'], [34, '4'], [35, '5']]) small[i] = v;
  const tiles = mosaic.tilesOf({ side: 32, now: small.join('') });
  assert.equal(tiles.length, 676); assert.deepEqual(tiles.replaceAll('0', ''), '123');
  for (const side of [64, 128, 512]) { const now = Array.from({ length: side * side }, (_, i) => (i * 7919 % 97 < 30 ? '15'[i % 2] : '0')).join(''), t = mosaic.tilesOf({ side, now }); assert.equal(t.length, 676); assert.ok(t.replaceAll('0', '').length <= 676 * 0.46); }
  const points = new Uint8Array(512 * 512); points[512 * 256 + 256] = 9; assert.equal(mosaic.tilesOf({ side: 16384, points }).replaceAll('0', ''), '1');
  assert.equal(mosaic.tilesOf({ side: 32, now: '0'.repeat(1024) }), null); assert.equal(mosaic.tilesOf({ side: 32, now: 'x' }), null);
  const lit = mosaic.sample().replaceAll('0', ''); assert.ok(lit.length > 80 && new Set(lit).size === 3, `the example has a picture: ${lit.length}`);
  assert.ok(mosaic.tiled({ id: 'example', side: 32, tiles: mosaic.sample() }));
});
