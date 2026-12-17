import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { firebaseAccess } from '../server/firebase-access.js';
import { adultOrigin } from '../server/adult-origin.js';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { createFirestoreStore } from '../server/storage/firestore.js';
import { memoryFirestore } from './support/fake-firestore.js';

const projectId = 'pip-the-bot-dbd88';
const proof = () => randomBytes(30).toString('hex');
const settings = { FIREBASE_AUTH_PROJECT_ID: projectId, FIREBASE_AUTH_APP_ID: '1:123:web:sample', FIREBASE_AUTH_WEB_API_KEY: proof(), FIREBASE_AUTH_SERVER_API_KEY: proof() };
const config = firebaseAccess(settings).config;
const accepted = proof(), uid = proof();
const provider = { config, verify: async (token, { reserve }) => token === accepted && reserve(uid) ? uid : null, remove: async token => token === accepted };
const headers = session => ({ authorization: 'Bearer ' + session });

async function game(t, firebase, store = createSqliteStore({ dbPath: ':memory:' })) {
  const server = createServer({ store, pipWriter: null, requireAccount: true, firebase,
    google: { clientId: 'fixture', verify: async () => ({ sub: uid }) }, accountSecret: proof() });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = (path, body, extra) => fetch(base + '/api/' + path, { method: 'POST', headers: {
    origin: base, 'content-type': 'application/json', ...extra }, body: JSON.stringify(body) });
  return { base, post, exchange: (body, extra) => post('account/firebase', body, extra) };
}

test('Firebase activation needs the right web app, stable account hashing and an adult site', () => {
  assert.equal(firebaseAccess({}), null);
  assert.throws(() => firebaseAccess({ ...settings, FIREBASE_AUTH_PROJECT_ID: 'other' }));
  assert.throws(() => firebaseAccess({ ...settings, FIREBASE_AUTH_APP_ID: '1:123:android:sample' }));
  assert.throws(() => createServer({ dbPath: ':memory:', accountSecret: '', firebase: provider }), /ACCOUNT_SECRET/);
  assert.deepEqual(config, { projectId, authDomain: projectId + '.firebaseapp.com', appId: settings.FIREBASE_AUTH_APP_ID, apiKey: settings.FIREBASE_AUTH_WEB_API_KEY });
  for (const host of ['malign.me', 'malign.tech', 'shop.malign.tech', 'malign.io', 'gameoflife.digital.example', 'gameoflife.digital:1234', 'app.localhost']) {
    assert.equal(adultOrigin(host), null);
  }
  for (const host of ['gameoflife.digital', 'www.gameoflife.digital']) assert.equal(adultOrigin(host), 'https://' + host);
});

test('Firebase is absent by default and cannot be enabled by a fragment', async t => {
  const { base, exchange } = await game(t, null);
  assert.equal((await (await fetch(base + '/api/config')).json()).firebaseAuth, undefined);
  assert.equal((await fetch(base + '/firebase-access.html#adults')).status, 404);
  assert.equal((await exchange({ adult: true, credential: accepted })).status, 404);
});

test('Only the separate sign-in window gets Firebase permissions. Both endpoints guard data before verification.', async t => {
  let calls = 0;
  const { base, post } = await game(t, { config, verify: async () => { calls++; return uid; } });
  assert.equal((await (await fetch(base + '/api/config')).json()).firebaseAuth, true);
  const popup = await fetch(base + '/firebase-access.html');
  assert.equal(popup.status, 200);
  assert.equal(popup.headers.get('cache-control'), 'no-store');
  assert.match(popup.headers.get('content-security-policy'), /identitytoolkit\.googleapis\.com/);
  assert.doesNotMatch((await fetch(base + '/')).headers.get('content-security-policy'), /identitytoolkit|firebasejs/);
  assert.equal((await fetch(base + '/firebase-access.html?adult=true')).status, 404);
  for (const path of ['account/firebase', 'account/firebase/config', 'account/firebase/delete']) {
    for (const origin of ['', 'https://malign.me', 'https://malign.tech', 'tauri://localhost', 'null']) {
      assert.equal((await post(path, { adult: true }, { origin })).status, 403);
    }
    assert.equal((await post(path, { adult: true }, { 'sec-fetch-site': 'cross-site' })).status, 403);
    assert.equal((await post(path, { adult: 'true' })).status, 403);
    assert.equal((await post(path, {})).status, 403);
    assert.equal((await post(path, { adult: true, uid })).status, 400);
    assert.equal((await post(path, { adult: true }, { 'content-type': 'text/plain' })).status, 415);
  }
  const client = await post('account/firebase/config', { adult: true });
  assert.equal(client.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await client.json(), config);
  assert.equal(calls, 0);
});

for (const [kind, storage] of [
  ['SQLite', () => createSqliteStore({ dbPath: ':memory:' })],
  ['Firestore', () => createFirestoreStore({ client: memoryFirestore() })],
]) test(kind + ' links verified Firebase UID privately, preserves legacy Google, app handoff and erasure', async t => {
  const { base, post, exchange } = await game(t, provider, storage());
  const payload = { adult: true, credential: accepted };
  assert.equal((await exchange({ ...payload, credential: proof() })).status, 401);
  const deletion = 'account/firebase/delete';
  const confirmed = { ...payload, confirm: true };
  assert.equal((await post(deletion, { ...confirmed, credential: proof() })).status, 401);
  assert.equal((await post(deletion, payload)).status, 400);
  assert.equal((await exchange(confirmed)).status, 400);
  const created = await exchange(payload);
  assert.equal(created.status, 201);
  const account = await created.json();
  assert.equal((await post(deletion, confirmed)).status, 409);
  assert.equal(account.method, 'firebase');
  const again = await (await exchange(payload)).json();
  assert.equal(again.created, false);
  assert.equal(again.userId, account.userId);
  const legacy = await (await post('account/google', { credential: proof() })).json();
  assert.notEqual(legacy.userId, account.userId);
  const data = await (await fetch(base + '/api/account/export', { headers: headers(account.session) })).json();
  for (const secret of [uid, accepted, account.session, config.apiKey]) assert.ok(!JSON.stringify(data).includes(secret));
  const verifier = proof(), challenge = createHash('sha256').update(verifier).digest('base64url');
  const { code } = await (await post('app/handoff', { challenge }, headers(account.session))).json();
  const app = await (await post('app/redeem', { code, verifier })).json();
  assert.equal(app.method, 'firebase');
  assert.equal(app.userId, account.userId);
  assert.equal((await post('app/redeem', { code, verifier })).status, 400);
  const url = base + '/api/account';
  assert.equal((await fetch(url, { method: 'DELETE', headers: headers(account.session) })).status, 200);
  assert.deepEqual(await (await post(deletion, confirmed)).json(), { deleted: true });
  for (const session of [again.session, app.session]) assert.equal((await fetch(url, { headers: headers(session) })).status, 401);
  assert.equal((await fetch(url, { headers: headers(legacy.session) })).status, 200);
});

test('Two tabs cannot create a game account while deleting the same sign-in', async t => {
  const started = Promise.withResolvers(), complete = Promise.withResolvers();
  let active = true;
  const { post, exchange } = await game(t, {
    config,
    verify: async (token, { reserve }) => reserve(token) && active ? token : null,
    remove: async () => { started.resolve(); await complete.promise; active = false; return true; },
  });
  const payload = { adult: true, credential: accepted };
  const deleting = post('account/firebase/delete', { ...payload, confirm: true });
  await started.promise;
  try {
    assert.equal((await exchange(payload)).status, 423);
    assert.equal((await exchange({ ...payload, credential: proof() })).status, 201);
  } finally { complete.resolve(); }
  assert.equal((await deleting).status, 200);
  assert.equal((await exchange(payload)).status, 401);
});

test('Firebase deletion fails safely if the provider is unavailable and releases the reservation', async t => {
  const { post, exchange } = await game(t, { ...provider, remove: async () => false });
  const payload = { adult: true, credential: accepted };
  assert.equal((await post('account/firebase/delete', { ...payload, confirm: true })).status, 502);
  assert.equal((await exchange(payload)).status, 201);
});
