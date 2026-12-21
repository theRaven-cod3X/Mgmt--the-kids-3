import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { request } from 'node:http';
import test from 'node:test';
import { adultOrigin } from '../server/adult-origin.js';
import { createServer } from '../server/server.js';

const host = 'gameoflife.digital';
const origin = 'https://' + host;

// Vary the HTTP authority without DNS lookups, network services or real logins.
async function fixture(t) {
  let checks = 0;
  const server = createServer({
    dbPath: ':memory:', pipWriter: null, pipChat: null, requireAccount: true,
    accountSecret: randomBytes(32).toString('hex'),
    google: { clientId: 'fixture', verify: async () => { checks++; return null; } },
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const port = server.address().port;
  const status = (method, path, headers) => new Promise((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port, method, path: '/api/' + path,
      headers: { host, 'content-type': 'application/json', ...headers } }, res => {
      res.resume();
      res.once('end', () => resolve(res.statusCode));
    });
    req.once('error', reject);
    req.end(method === 'POST' ? JSON.stringify({ credential: 'fixture' }) : undefined);
  });
  return { status, port, checks: () => checks };
}

test('only canonical adult HTTPS and exact local development authorities have an adult origin', () => {
  assert.equal(adultOrigin(host + ':443'), origin);
  assert.equal(adultOrigin('www.' + host), 'https://www.' + host);
  assert.equal(adultOrigin('localhost:80'), 'http://localhost');
  assert.equal(adultOrigin('127.0.0.1:8080'), 'http://127.0.0.1:8080');
  assert.equal(adultOrigin('[::1]:65535'), 'http://[::1]:65535');
  for (const other of [undefined, '', 'localhost:0', 'localhost:080', 'localhost:65536', '127.0.0.2',
    host + ':80', host + ':444', host + '.example', host + '@example.org', 'shop.' + host, 'seniors.' + host]) {
    assert.equal(adultOrigin(other), null, other);
  }
});

test('a foreign origin or misrouted youth host cannot reach an account verifier', async t => {
  const { status, checks, port } = await fixture(t);
  for (const other of ['malign.me', 'malign.tech', 'shop.malign.me', 'shop.malign.tech', 'malign.io', 'shop.' + host]) {
    assert.equal(await status('POST', 'invites/accept', { host: other, origin: 'https://' + other }), 403);
    assert.equal(await status('POST', 'account/google', { host: other, origin: 'https://' + other }), 403);
    assert.equal(await status('POST', 'account/google', { host: other, origin }), 403);
    assert.equal(await status('POST', 'account/google', { origin: 'https://' + other }), 403);
  }
  for (const headers of [{}, { origin: 'null' }, { origin: 'http://' + host }, { origin: 'https://www.' + host },
    { origin, 'sec-fetch-site': 'cross-site' }, { origin, 'sec-fetch-site': 'same-site' },
    { host: 'localhost:' + port, 'x-forwarded-host': host }, { host: 'localhost:' + port, origin: 'http://localhost:1' }]) {
    assert.equal(await status('POST', 'account/google', headers), 403);
  }
  assert.equal(checks(), 0);
  for (const headers of [{ origin, 'sec-fetch-site': 'same-origin' },
    { host: 'www.' + host, origin: 'https://www.' + host }, { host: '127.0.0.1:' + port },
    { host: 'localhost:' + port, origin: 'http://localhost:' + port }]) {
    assert.equal(await status('POST', 'account/google', headers), 401, 'accepted source still needs a valid credential');
  }
  assert.equal(checks(), 4);
});

test('protect private reads, handoffs, wallet challenges and writes without blocking public reads or Android', async t => {
  const { status } = await fixture(t);
  const foreign = { origin: 'https://malign.tech' };
  for (const path of ['account', 'account/export', 'account/worlds', 'dao/challenge']) {
    assert.equal(await status('GET', path, foreign), 403, path);
    assert.equal(await status('GET', path, { 'sec-fetch-site': 'cross-site' }), 403, path);
  }
  for (const path of ['account/password', 'account/password/recover', 'account/wallet/challenge', 'account/wallet',
    'account/firebase', 'app/handoff', 'app/redeem', 'human/check', 'pip/chat', 'player-ids', 'nickname/check',
    'books/challenge', 'dao/book/challenge', 'mosaics', 'oidc/preview', 'oidc/authorize', 'invites', 'invites/accept', 'invites/revoke']) {
    assert.equal(await status('POST', path, foreign), 403, path);
  }
  for (const path of ['oidc/preview', 'oidc/authorize']) {
    assert.equal(await status('POST', path, { host: 'malign.me', origin: 'https://malign.me' }), 403, path);
  }
  for (const path of ['account', 'session', 'mosaics/id', 'players', 'dao/profiles/wallet']) {
    assert.equal(await status('DELETE', path, foreign), 403, path);
  }
  assert.equal(await status('GET', 'account/export', { 'sec-fetch-site': 'same-origin' }), 401);
  for (const path of ['config', 'mosaics', 'world']) assert.equal(await status('GET', path, {}), 200);
  for (const app of ['tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost']) {
    const headers = { origin: app, 'sec-fetch-site': 'cross-site' };
    assert.equal(await status('OPTIONS', 'app/redeem', headers), 204);
    assert.equal(await status('GET', 'account', headers), 401);
    assert.equal(await status('POST', 'account/firebase', headers), 403);
    assert.equal(await status('OPTIONS', 'invites', headers), 403);
    assert.equal(await status('POST', 'app/redeem', { ...headers, host: 'malign.me' }), 403);
  }
  assert.equal(await status('OPTIONS', 'app/redeem', { origin: 'https://tauri.localhost:8000' }), 403);
});
