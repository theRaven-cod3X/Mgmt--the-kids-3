import { test } from 'node:test';
import assert from 'node:assert/strict';
import { api, SHAPES } from '../public/api.js';
import { revisionPaths } from '../public/collection.js';
import { inEveryLanguage } from '../public/i18n.js';
import { createRun, fromDigits, mosaic, place } from '../public/life.js';
import { worldFacts, BADGES } from '../public/traits.js';
import { encode } from '../public/bech32.js';
import { accountWorlds } from '../server/account-export.js';
import { dayProof, gameProof } from '../server/dao.js';
import { gamingProfile } from '../server/gaming-profile.js';

const totals = gamingProfile({ schema: 1, sharedGames: 3, correctPredictions: 2, continuations: 2, generations: 26,
  endings: { empty: 0, still: 1, loop: 1, restless: 1 }, badges: { heartbeat: 1, 'still-life': 1, 'still-going': 1 }, linkedGames: 2 }, true);

test('every measured badge has a name in every game language', () => {
  const expected = Object.keys(inEveryLanguage('Play'));
  for (const label of Object.values(BADGES)) assert.deepEqual(Object.keys(inEveryLanguage(label)), expected, label);
});

test('the private album accepts only counters and unminted wallet previews', () => {
  assert.ok(SHAPES.gamingProfile(totals));
  assert.ok(SHAPES.gamingProfile(gamingProfile(null, false)));
  for (const change of [
    { sharedGames: 4 }, { correctPredictions: -1 }, { generations: 3.2 }, { generations: 400 },
    { continuations: 1 }, { originals: null }, { badges: [] }, { badges: { invented: 1 } }, { badges: { mirror: 4 } },
    { endings: { ...totals.endings, loop: 2 } }, { endings: null }, { format: 'old' }, { account: 'private' },
  ]) assert.equal(SHAPES.gamingProfile({ ...totals, ...change }), false);
  for (const change of [{ minted: true }, { network: 'testnet' }, { linked: false }, { linkedGames: 4 }, { wallet: 'private' }]) {
    assert.equal(SHAPES.gamingProfile({ ...totals, crypto: { ...totals.crypto, ...change } }), false);
  }
});

test('both album reads require a separate request, use no cache and validate their response', async t => {
  const calls = [];
  let bad = false;
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    calls.push(url);
    assert.equal(opts.cache, 'no-store');
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.referrerPolicy, 'no-referrer');
    assert.ok(opts.signal instanceof AbortSignal);
    assert.ok(!opts.body);
    return Response.json(bad ? {} : url.endsWith('/profile') ? totals : { worlds: [] });
  });
  assert.deepEqual(await api.gamingProfile('example'), totals);
  assert.equal(calls.length, 1);
  assert.match(calls[0], /\/account\/profile$/);
  assert.deepEqual(await api.accountWorlds('example'), { worlds: [] });
  assert.match(calls[1], /\/account\/worlds$/);
  assert.deepEqual(await api.accountWorlds('example', undefined, true), { worlds: [] });
  assert.match(calls[2], /\/account\/worlds\?receipts=1$/);
  bad = true;
  await assert.rejects(api.gamingProfile('example'), { status: 502 });
  await assert.rejects(api.accountWorlds('example'), { status: 502 });
});

test('closing a private panel interrupts a pending read even without AbortSignal.any', async t => {
  t.mock.method(globalThis, 'fetch', async (_url, { signal }) => {
    signal.throwIfAborted();
    return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
  });
  const controller = new AbortController();
  const totals = api.gamingProfile('example', controller.signal);
  controller.abort();
  await assert.rejects(totals, { name: 'AbortError' });
  await assert.rejects(api.accountWorlds('example', controller.signal), { name: 'AbortError' });
});

test('the private timeline uses the server root and orders only strictly growing revisions', () => {
  const game = (id, generations, root = 'L-AAAAAA') => ({ id, root, facts: { generations } });
  const a = game('L-AAAAAA', 1), b = game('L-BBBBBB', 2), c = game('L-CCCCCC', 132);
  const own = game('L-DDDDDD', 3, 'L-DDDDDD');
  const unrelated = game('L-EEEEEE', 2, null);
  const games = Object.freeze([c, own, b, unrelated, a]);
  assert.deepEqual([...revisionPaths(games)], [[a.id, [4, 2, 0]], [own.id, [1]]]);
  for (const invalid of [[b], [b, a, a], [a, b, { ...b, root: null }], [a, c],
    [a, { ...b, facts: a.facts }], [a, b, c, game('L-FFFFFF', 3)]]) {
    const paths = revisionPaths([own, ...invalid]);
    assert.deepEqual([...paths.keys()], [own.id]);
  }
});

test('a bounded view cannot advertise a complete history when records fall outside the window', async () => {
  const wallet = encode('cosmos', Array(32).fill(3));
  const small = '11000000'.repeat(2).padEnd(64, '0'), big = '0'.repeat(256);
  const run = createRun(fromDigits(small), fromDigits(big)).finish();
  const facts = { ...worldFacts(run, place(fromDigits(small), fromDigits(big))), schema: 1 };
  const game = { tag: 'local', id: 'L-AAAAAA', level: 0, parentId: null, ageGroup: null, crypto: true, wallet, small, big,
    size: 32, alive: true, right: true, guess: 'lives', generations: run.gen, createdAt: '2027-01-02T00:00:00.000Z',
    worldFacts: facts, levels: mosaic(run) };
  const row = { ...game, proof: gameProof(game) };
  const records = [row, ...Array(4999).fill({ tag: 'local', id: 'L-LEGACY', parentId: null })];
  const store = { gamesOf: async (tag, limit) => {
    assert.equal(tag, 'local');
    assert.ok(limit <= 5001);
    return records.slice(0, limit);
  } };
  const read = () => accountWorlds(store, 'local', wallet);
  assert.deepEqual((await read()).worlds.map(w => w.root), [row.id]);
  // The original, precise-time fingerprint never reveals its time.
  const requested = () => accountWorlds(store, 'local', wallet, true);
  assert.deepEqual(await requested(), await read());
  row.proof = dayProof(game);
  const shown = { id: row.id, root: row.id, facts };
  const receipt = { day: '2027-01-02', proof: row.proof };
  assert.deepEqual(await read(), { worlds: [shown] });
  assert.deepEqual(await requested(), { worlds: [{ ...shown, receipt }] });
  assert.deepEqual(await accountWorlds(store, 'local', null, true), { worlds: [{ ...shown, root: null }] });
  const valid = world => SHAPES.accountWorlds({ worlds: [world] });
  assert.ok(valid({ ...shown, receipt }));
  assert.ok(!valid({ ...shown, root: null, receipt }));
  for (const change of [{ day: '2027-02-29' }, { proof: 'g'.repeat(64) }, { day: game.createdAt },
    { proof: 'a'.repeat(65) }, { full: game.createdAt }]) assert.ok(!valid({ ...shown, receipt: { ...receipt, ...change } }));
  records.push(row);
  assert.deepEqual((await read()).worlds, [{ id: row.id, root: null, facts }]);
  assert.deepEqual(await requested(), await read());
});
