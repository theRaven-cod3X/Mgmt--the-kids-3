// Two game accounts on disposable SQLite and Firestore over local REST.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../server/server.js';
import { openStore } from '../server/storage/index.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { createFirestoreStore } from '../server/storage/firestore.js';
import { createFirestoreClient } from '../server/firestore-rest.js';
import { memoryFirestore, startFakeFirestore } from './support/fake-firestore.js';
import { pipOptions, pipSignIn } from './support/pip-session.js';
import { GAMES, challengeDay, verifyRound } from '../public/arcade-rules.js';
import { rankKey, publicResult } from '../server/arcade-ranks.js';

const saturday = '2026-12-19T13:00:00.000Z';
const day = challengeDay(Date.parse(saturday));
const finished = (game, seed = day) => ({ version: 1, game, seed, relaxed: false, actions: GAMES[game].bot(seed, false, true) });
const save = round => ({ adult: true, round });
const publish = round => ({ ...save(round), publish: true });

async function setup(t, kind, requireAccount = true) {
  let store;
  const local = process.env.FIRESTORE_EMULATOR_HOST;
  if (kind === 'firestore' && local && process.env.GCLOUD_PROJECT === 'demo-arcade') {
    // openStore rejects non-loopback hosts. Never inherit live credentials or settings.
    store = await openStore({
      STORAGE: 'firestore', FIREBASE_PROJECT_ID: 'demo-arcade', FIRESTORE_EMULATOR_HOST: local,
    }, { dbPath: ':memory:' });
  } else if (kind === 'firestore') {
    const fake = await startFakeFirestore(memoryFirestore(), { abortCommits: 1 });
    t.after(() => fake.close());
    store = createFirestoreStore({ client: createFirestoreClient({ projectId: 'demo', baseUrl: fake.url + '/v1' }) });
  } else store = createSqliteStore({ dbPath: ':memory:' });
  const { accountSecret, google } = pipOptions();
  let time = saturday;
  const server = createServer({ store, accountSecret, google, requireAccount, now: () => new Date(time), pipChat: null, pipWriter: null });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const player = await pipSignIn(base), other = await pipSignIn(base);
  async function request(path, method = 'GET', session, body, status = 200, origin = new URL(base).origin) {
    const response = await fetch(base + path, { method, headers: {
      origin, 'content-type': 'application/json', ...(session ? {authorization: 'Bearer ' + session} : {}),
    }, body: body && JSON.stringify(body) });
    assert.equal(response.status, status, method + ' ' + path + ' → ' + response.status);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return status === 204 ? null : response.json();
  }
  return { player, other, request, base, store, clock: value => { time = value; } };
}

for (const kind of ['sqlite','firestore']) {
  test(kind + ' allowing anonymous games never permits tag-only removal of registered arcade saves', async t => {
    const { request, base } = await setup(t, kind, false);
    const response = await fetch(base + '/account/google', {method:'POST', headers:{'content-type':'application/json'},
      body: JSON.stringify({credential:'arcade'})});
    const { tag, session } = await response.json();
    const round = finished('beat');
    await request('/arcade/save', 'PUT', session, save(round));
    const erase = await fetch(base + '/players', {method:'DELETE', headers:{'x-player-tag':tag}});
    assert.deepEqual(await erase.json(), {erased:0});
    assert.deepEqual((await request('/arcade/save?game=beat', 'GET', session)).round, round);
    await request('/players', 'DELETE', session);
    assert.equal((await request('/arcade/save?game=beat', 'GET', session)).round, null);
  });

  test(kind + ' arcade checkpoints are private, replaceable, included in export and independently erasable', async t => {
    const { request, player, other } = await setup(t, kind);
    const round = finished('beat'), saved = { ...round, actions: round.actions.slice(0, 3) };
    const load = '/arcade/save?game=beat';
    assert.deepEqual(await request('/arcade/save', 'PUT', player, save(saved)), { saved: true });
    assert.deepEqual(await request(load, 'GET', other), { round: null });
    assert.deepEqual(await request(load, 'GET', player), { round: saved });
    assert.deepEqual(await request('/arcade?game=beat'), { rows: [], userId: null });
    const copy = await request('/account/export', 'GET', player);
    assert.deepEqual(copy.arcade, [{ slot: 'save', round: saved }]);
    const send = await request('/arcade/share', 'POST', player, publish(round));
    assert.deepEqual(send, { shared: true, score: verifyRound(round).score, userId: copy.account.userId });
    assert.deepEqual((await request(load, 'GET', player)).round, saved, 'publication cannot change a checkpoint');
    await request('/arcade/share?game=beat', 'DELETE', other);
    const { score, won, stats } = verifyRound(round);
    const row = { userId: send.userId, score, won, stats, at: saturday };
    assert.deepEqual((await request('/arcade?game=beat')).rows, [row]);
    await request('/arcade/share?game=beat', 'DELETE', player);
    assert.deepEqual((await request('/arcade?game=beat')).rows, []);
    assert.deepEqual((await request(load, 'GET', player)).round, saved);
    await request('/arcade/save', 'PUT', player, save(round));
    assert.deepEqual((await request(load, 'GET', player)).round, round);
    await request(load, 'DELETE', player);
    assert.equal((await request(load, 'GET', player)).round, null);
  });

  test(kind + ' arcade rankings preserve best results, filter friends, roll over UTC periods and erase both stores of data', async t => {
    const { request, player, other, clock, store } = await setup(t, kind);
    const top = {version:1, game:'stars', seed:0, actions:[0,1,2,3,4], relaxed:false};
    const lower = {...top, actions:[1,0,1,2,3,4]};
    const submit = (user, round) => request('/arcade/share', 'POST', user, publish(round));
    const board = period => request('/arcade?game=stars&period=' + period);
    const first = await submit(player, top), second = await submit(other, lower);
    await submit(player, lower);
    assert.deepEqual((await board('all')).rows.map(row => row.score), [100, verifyRound(lower).score]);
    const friends = await request('/arcade?game=stars&friends=' + second.userId, 'GET', player);
    assert.equal(friends.userId, first.userId);
    assert.deepEqual(friends.rows.map(row => row.userId), [second.userId]);
    clock('2026-12-20T00:00:00.000Z');
    assert.equal((await board('today')).rows.length, 0);
    await submit(player, lower);
    assert.equal((await board('today')).rows[0].score, second.score);
    assert.equal((await board('week')).rows[0].score, first.score);
    clock('2026-12-21T00:00:00.000Z');
    assert.equal((await board('week')).rows.length, 0);
    assert.equal((await board('all')).rows.length, 2);
    await request('/arcade/save', 'PUT', player, save(top));
    await request('/account/game-details', 'DELETE', player);
    assert.deepEqual((await board('all')).rows.map(row => row.userId), [second.userId]);
    assert.deepEqual((await request('/arcade/save?game=stars', 'GET', player)).round, top);
    await request('/players', 'DELETE', player);
    assert.equal((await request('/arcade/save?game=stars', 'GET', player)).round, null);
    await request('/arcade/save', 'PUT', other, save(lower));
    await request('/account', 'DELETE', other);
    assert.equal((await board('all')).rows.length, 0);
    assert.equal((await store.stats()).games, 0, 'classic Life counters remain independent');
  });
}

test('only signed-in adults can save or publish a legal replay, with separate affirmative choices', async t => {
  const { player, request } = await setup(t, 'sqlite');
  const round = finished('seed');
  for (const host of ['https://malign.me', 'https://malign.tech', 'https://shop.gameoflife.digital']) {
    await request('/arcade?game=seed', 'GET', player, undefined, 403, host);
    await request('/arcade/share', 'POST', player, publish(round), 403, host);
  }
  await request('/arcade/share', 'POST', undefined, publish(round), 401);
  await request('/arcade/save?game=seed', 'GET', undefined, undefined, 401);
  await request('/arcade/share', 'POST', player, save(round), 403);
  await request('/arcade/share', 'POST', player, { ...publish(round), under16: true }, 403);
  await request('/arcade/save', 'PUT', player, { ...save(round), adult: false }, 403);
  await request('/arcade/share', 'POST', player, { ...publish(round), userId: '1_000001' }, 400);
  await request('/arcade/save', 'PUT', player, publish(round), 400);
  for (const changed of [{ score: 100 }, { actions: [] }, { actions: [...round.actions, 0] }, { relaxed: true }, { game: 'family' },
    { game: 'ai' }, { game: 'constructor' }, { version: 2 }]) {
    await request('/arcade/share', 'POST', player, publish({ ...round, ...changed }), 400);
  }
  await request('/arcade/share', 'POST', player, publish(finished('seed', day - 1)), 409);
  for (const query of ['game=seed&friends=', 'game=seed&friends=abc', 'game=seed&period=year', 'game=seed&game=beat', 'game=ai']) {
    await request('/arcade?' + query, 'GET', undefined, undefined, 400);
  }
  assert.deepEqual((await request('/arcade?game=seed')).rows, []);
  await request('/session', 'DELETE', player, undefined, 204);
  await request('/arcade/save', 'PUT', player, save(round), 401);
});

test('each daily challenge computes all public fields from the actual game rules on the server', async t => {
  const { request, player } = await setup(t, 'sqlite');
  for (const game of Object.keys(GAMES)) {
    const round = finished(game);
    const { score, won, stats } = verifyRound(round);
    const { userId } = await request('/arcade/share', 'POST', player, publish(round));
    assert.deepEqual((await request('/arcade?game=' + game)).rows, [{userId, score, won, stats, at:saturday}]);
  }
});

test('public rows cannot reflect arbitrary fields or labels after a restore', () => {
  const result = {userId: '1_234567', at: saturday, score: 100, won: true, stats: {moves: 5, mistakes: 0}};
  const doc = {slot: 'all', game: 'stars', tag: 'hidden', rank: rankKey('stars', 'all', result)};
  assert.deepEqual(publicResult({...doc, result: {...result, note: 'hidden', actions: [1,2]}}), result);
  for (const bad of [{stats: {unreviewed: 4}}, {stats: {moves: '1'}}, {score: 90}, {userId: 'unexpected'}]) {
    assert.equal(publicResult({...doc, result: {...result, ...bad}}), null);
  }
});
