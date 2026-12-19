import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import test from 'node:test';
import { scoreFromEntry } from '../public/game-scores.js';
import { handleFor } from '../public/handle.js';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';

const host = 'gameoflife.digital', origin = 'https://' + host;
const stars = '/scores/stars';

// Use the real HTTP parser, sessions and SQLite. Route every hostname to this process.
async function fixture(t, requireAccount = false) {
  const store = createSqliteStore({ dbPath: ':memory:' });
  const server = createServer({
    store, requireAccount, accountSecret: '', pipWriter: null, pipChat: null,
    google: { clientId: 'offline', verify: async credential => ({ sub: credential }) },
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const local = { hostname: '127.0.0.1', port: server.address().port };
  function call(method, path, player, body, extra = {}) {
    const bytes = JSON.stringify(body);
    const headers = { host, origin, 'content-type': 'application/json', ...extra };
    if (player) headers.authorization = 'Bearer ' + player.session;
    if (bytes) headers['content-length'] = Buffer.byteLength(bytes);
    if (!headers.origin) delete headers.origin;
    return new Promise((resolve, reject) => {
      const req = request({ ...local, method, path: '/api' + path, headers }, async res => {
        let data = '';
        for await (const chunk of res) data += chunk;
        resolve({ status: res.statusCode, body: data ? JSON.parse(data) : null, headers: res.headers });
      });
      req.once('error', reject);
      req.end(bytes);
    });
  }
  async function signIn(credential = 'first') {
    const response = await call('POST', '/account/google', null, { credential });
    assert.equal(response.status, 201);
    return response.body;
  }
  return { call, signIn, store, local, server };
}

test('sharing is optional and account-owned even when anonymous Life games are allowed', async t => {
  const { call, signIn } = await fixture(t);
  const a = await signIn(), b = await signIn('second');
  assert.equal((await call('POST', stars, null, { score: 100 })).status, 401);
  assert.equal((await call('DELETE', stars)).status, 401);
  for (const [score, improved] of [[40, true], [20, false], [40, false], [80, true]]) {
    const shared = await call('POST', stars, a, { score });
    assert.equal(shared.status, 200);
    assert.deepEqual(shared.body, { improved });
  }
  assert.equal((await call('POST', '/scores/music', a, { score: 30 })).status, 200);
  assert.equal((await call('POST', stars, b, { score: 60 })).status, 200);
  const top = await call('GET', stars);
  assert.equal(top.headers['cache-control'], 'no-store');
  assert.deepEqual(top.body, { players: [
    { handle: handleFor(a.tag), score: 80 }, { handle: handleFor(b.tag), score: 60 },
  ] });
  assert.deepEqual((await call('GET', '/leaderboard')).body, { players: [] });
  assert.deepEqual((await call('GET', '/account/export', a)).body.arcadeScores, { stars: 80, music: 30 });
  assert.deepEqual((await call('GET', '/account/export', b)).body.arcadeScores, { stars: 60 });
  // A legacy tag can remove Life worlds in this mode. It is never a credential for arcade scores.
  assert.equal((await call('DELETE', '/players', null, undefined, { 'x-player-tag': a.tag })).status, 200);
  assert.deepEqual((await call('GET', stars)).body, top.body);
  const removed = await call('DELETE', stars, a);
  assert.equal(removed.status, 204);
  assert.equal(removed.body, null);
  assert.equal((await call('DELETE', stars, a)).status, 204);
  assert.deepEqual((await call('GET', stars)).body, { players: [{ handle: handleFor(b.tag), score: 60 }] });
  assert.deepEqual((await call('GET', '/account/export', a)).body.arcadeScores, { music: 30 });
});

test('scores accept only one game-specific field and keep replay inputs out of rankings and downloads', async t => {
  const { call, signIn } = await fixture(t, true);
  const player = await signIn();
  for (const game of ['', 'life', '__proto__', 'stars/other', 'stars/']) {
    assert.equal((await call('GET', '/scores/' + game)).status, 404);
  }
  assert.equal((await call('POST', stars + '?name=added', player, { score: 40 })).status, 400);
  assert.equal((await call('POST', stars, player, { score: 40 }, { 'content-type': 'text/plain' })).status, 415);
  for (const body of [[], null, {}, { score: '90' }, { score: 101 }, { score: 11 }, { score: 0 },
    { score: 80, tag: player.tag }, { score: 80, answers: {} }, { score: 80, handle: 'other' }]) {
    assert.equal((await call('POST', stars, player, body)).status, 400);
  }
  assert.equal((await call('POST', stars, player, { score: 100, answers: { ageGroup: '16-17' } })).status, 403);
  for (const field of ['x-player-tag', 'x-delete-token']) {
    assert.equal((await call('DELETE', stars, player, undefined, { [field]: player.tag })).status, 400);
  }
  assert.equal((await call('DELETE', stars, player, { tag: player.tag })).status, 400);
  for (const body of [{ score: 7003 }, { flaps: [0, 0] }, { flaps: [0], score: 7003 }]) {
    assert.equal((await call('POST', '/scores/flappy', player, body)).status, 400);
  }
  for (const game of ['ai', 'family']) {
    assert.equal((await call('POST', '/scores/' + game, player, { score: 90 })).status, 400);
  }
  assert.deepEqual((await call('GET', '/account/export', player)).body.arcadeScores, {});
  const entry = { flaps: [0] }, score = scoreFromEntry('flappy', entry);
  assert.ok(score > 0);
  assert.deepEqual((await call('POST', '/scores/flappy', player, entry)).body, { improved: true });
  assert.deepEqual((await call('GET', '/scores/flappy')).body, { players: [{ handle: handleFor(player.tag), score }] });
  assert.deepEqual((await call('GET', '/account/export', player)).body.arcadeScores, { flappy: score });
});

test('only adult hosts and trusted app origins can reach the boards, even with a valid session', async t => {
  const { call, signIn, local } = await fixture(t);
  const player = await signIn();
  for (const foreign of ['malign.me', 'malign.tech', 'shop.malign.me', 'shop.malign.tech', 'malign.io', 'shop.' + host]) {
    for (const method of ['GET', 'POST', 'DELETE']) {
      assert.equal((await call(method, stars, player, undefined, { host: foreign, origin: 'https://' + foreign })).status, 403);
      assert.equal((await call(method, stars, player, undefined, { origin: 'https://' + foreign })).status, 403);
    }
  }
  for (const extra of [{ origin: null }, { origin: 'null' }, { 'sec-fetch-site': 'cross-site' },
    { host: '127.0.0.1:' + local.port, origin: null }]) {
    assert.equal((await call('POST', stars, player, { score: 40 }, extra)).status, 403);
  }
  // Seniors use the same adult host after redirect. Same-origin reads can omit Origin.
  assert.equal((await call('GET', stars, null, undefined, { origin: null, 'sec-fetch-site': 'same-origin' })).status, 200);
  const app = { origin: 'https://tauri.localhost', 'sec-fetch-site': 'cross-site' };
  assert.equal((await call('OPTIONS', stars, null, undefined, app)).status, 204);
  assert.equal((await call('POST', stars, player, { score: 40 }, app)).status, 200);
  assert.equal((await call('DELETE', stars, player, undefined, { host: 'www.' + host, origin: 'https://www.' + host })).status, 204);
});

test('erasing shared games or the account removes all scores even without a single Life game', async t => {
  const { call, signIn } = await fixture(t, true);
  const player = await signIn();
  for (const erase of ['/players', '/account']) {
    assert.equal((await call('POST', stars, player, { score: 20 })).status, 200);
    assert.equal((await call('POST', '/scores/family', player, { score: 100 })).status, 200);
    assert.equal((await call('DELETE', erase, player)).status, 200);
    for (const game of [stars, '/scores/family']) assert.deepEqual((await call('GET', game)).body, { players: [] });
  }
  assert.equal((await call('POST', stars, player, { score: 70 })).status, 401);
});

test('rankings show at most twenty entries and ties stay in stable order', async t => {
  const { call, store } = await fixture(t);
  const at = new Date().toISOString();
  for (let i = 1; i <= 23; i++) {
    const id = String(i);
    await store.saveAccount({ id, subHash: 'user-' + i, tag: id.padStart(16, '0'), userId: null,
      human: 'unverified', humanAt: null, mfa: 'google', createdAt: at, lastAt: at });
    await store.saveArcadeScore(id, 'rocket', i === 1 ? 80 : 40);
  }
  const top = await call('GET', '/scores/rocket');
  assert.equal(top.body.players.length, 20);
  assert.equal(top.body.players[0].score, 80);
  assert.ok(top.body.players.slice(1).every(row => row.score === 40));
  assert.deepEqual((await call('GET', '/scores/rocket')).body, top.body);
});

test('a session revoked while the score is arriving cannot publish it', async t => {
  const { call, signIn, local, server } = await fixture(t);
  const player = await signIn();
  const req = request({ ...local, method: 'POST', path: '/api' + stars,
    headers: { host, origin, authorization: 'Bearer ' + player.session, 'content-type': 'application/json' } });
  const started = once(server, 'request'), response = once(req, 'response');
  req.write('{"score":');
  await started;
  assert.equal((await call('DELETE', '/session', player)).status, 204);
  req.end('90}');
  const [res] = await response;
  res.resume();
  assert.equal(res.statusCode, 401);
  assert.deepEqual((await call('GET', stars)).body, { players: [] });
});

test('posting and removing scores share the write limit while reading stays available', async t => {
  const { call, signIn } = await fixture(t);
  const player = await signIn();
  for (let i = 0; i < 29; i++) {
    const response = i % 2 ? await call('DELETE', stars, player) : await call('POST', stars, player, { score: 10 });
    assert.equal(response.status, i % 2 ? 204 : 200);
  }
  assert.equal((await call('DELETE', stars, player)).status, 429);
  assert.equal((await call('POST', stars, player, { score: 20 })).status, 429);
  assert.equal((await call('GET', stars)).status, 200);
});
