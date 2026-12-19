// Real loopback server and accounts. External sign-in and the default Firestore
// process are local fixtures. Opt into the official emulator using demo-invites.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { openStore } from '../server/storage/index.js';
import { createFirestoreStore } from '../server/storage/firestore.js';
import { createFirestoreClient } from '../server/firestore-rest.js';
import { memoryFirestore, startFakeFirestore } from './support/fake-firestore.js';
import { pipOptions, pipSignIn } from './support/pip-session.js';

const start = '2026-12-19T13:00:00.000Z', end = '2026-12-20T13:00:00.000Z';
const board = { game: 'comet', seed: 0xffffffff };
const withCode = code => ({ adult: true, code });

async function setup(t, kind) {
  let store;
  if (kind === 'sqlite') store = createSqliteStore({ dbPath: ':memory:' });
  else if (process.env.GCLOUD_PROJECT === 'demo-invites' && process.env.FIRESTORE_EMULATOR_HOST) {
    // openStore accepts only loopback emulator addresses. Never load credentials.
    store = await openStore({ STORAGE: 'firestore', FIREBASE_PROJECT_ID: 'demo-invites',
      FIRESTORE_EMULATOR_HOST: process.env.FIRESTORE_EMULATOR_HOST }, { dbPath: ':memory:' });
  } else {
    const fake = await startFakeFirestore(memoryFirestore(), { abortCommits: 1 });
    t.after(() => fake.close());
    store = createFirestoreStore({ client: createFirestoreClient({ projectId: 'demo', baseUrl: fake.url + '/v1' }) });
  }
  const { accountSecret, google } = pipOptions();
  let time = start;
  const server = createServer({ store, accountSecret, google, requireAccount: false, now: () => new Date(time), pipWriter: null, pipChat: null });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.address().port, base = origin + '/api';
  async function send(session, path, body, expected = 200, method = body ? 'POST' : 'GET', from = origin) {
    const response = await fetch(base + path, { method, headers: {
      ...(from ? { origin: from } : {}), 'content-type': 'application/json',
      ...(session ? { authorization: 'Bearer ' + session } : {}),
    }, body: body && JSON.stringify(body) });
    assert.ok([expected].flat().includes(response.status), method + ' ' + path + ' returned ' + response.status);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return response.json();
  }
  const sender = await pipSignIn(base), recipient = await pipSignIn(base);
  const target = (await send(recipient, '/account')).userId;
  const invite = { adult: true, recipient: target, ...board };
  const make = async () => (await send(sender, '/invites', invite)).code;
  const accept = (code, expected = 200) => send(recipient, '/invites/accept', withCode(code), expected);
  const pending = async () => (await send(sender, '/account/export')).invitation;
  return { store, send, sender, recipient, invite, make, accept, pending, expire: () => { time = end; } };
}

for (const kind of ['sqlite', 'firestore']) {
  test(kind + ' private invite binds only the target account and is redeemed once, including simultaneous clicks', async t => {
    const { send, sender, recipient, invite, accept, pending } = await setup(t, kind);
    const issued = await send(sender, '/invites', invite);
    assert.deepEqual(Object.keys(issued).sort(), ['code', 'expiresAt']);
    assert.ok(/^[a-f0-9]{32}$/.test(issued.code));
    assert.equal(issued.expiresAt, end);
    const copy = await send(sender, '/account/export');
    assert.deepEqual(copy.invitation, { ...board, expiresAt: end });
    for (const secret of [issued.code, createHash('sha256').update(issued.code).digest('hex'), invite.recipient])
      assert.ok(!JSON.stringify(copy).includes(secret));
    assert.equal((await send(recipient, '/account/export')).invitation, undefined);
    await send(sender, '/invites/accept', withCode(issued.code), 404);
    await send(recipient, '/invites/revoke', withCode(issued.code)); // cannot revoke another sender's invite
    const results = await Promise.all([1, 2].map(() => accept(issued.code, [200, 404, 423])));
    assert.deepEqual(results.filter(item => !item.error), [board]);
    await accept(issued.code, 404);
    assert.equal(await pending(), undefined);
    assert.deepEqual((await send(sender, '/arcade?game=comet')).rows, []);
  });

  test(kind + ' latest only, code-specific and blanket withdrawal, neutral unknown numbers, exact expiry and pruning', async t => {
    const { store, send, sender, invite, accept, make, pending, expire } = await setup(t, kind);
    const first = await make(), next = await make();
    assert.ok(first !== next);
    const unavailable = await accept(first, 404);
    await send(sender, '/invites/revoke', withCode(first));
    assert.deepEqual(await accept(next), board);
    const revoked = await make();
    assert.deepEqual(await send(sender, '/invites/revoke', withCode(revoked)), { deleted: true });
    assert.deepEqual(await accept(revoked, 404), unavailable);
    const outstanding = await make();
    await send(sender, '/invites/revoke', { adult: true });
    await accept(outstanding, 404);
    const unknown = await send(sender, '/invites', { ...invite, recipient: '999999_123456' });
    assert.deepEqual(await pending(), { ...board, expiresAt: end });
    assert.deepEqual(await accept(unknown.code, 404), unavailable);
    const { code } = await send(sender, '/invites', { ...invite, game: 'life', seed: 0 });
    expire();
    assert.deepEqual(await accept(code, 404), unavailable);
    assert.equal(await pending(), undefined);
    await store.pruneInvites(end);
    await accept(code, 404);
  });

  test(kind + ' erasing an account removes both incoming and outgoing invitations', async t => {
    const { send, sender, recipient, invite, make, pending } = await setup(t, kind);
    await make();
    const back = await send(recipient, '/invites', { ...invite, recipient: (await send(sender, '/account')).userId });
    await send(recipient, '/account', undefined, 200, 'DELETE');
    assert.equal(await pending(), undefined);
    await send(sender, '/invites/accept', withCode(back.code), 404);
  });
}

test('private invitations require a signed-in adult on the same origin and allow only board fields', async t => {
  const { send, sender, invite } = await setup(t, 'sqlite');
  for (const from of [null, 'https://malign.me', 'https://malign.tech', 'tauri://localhost', 'https://gameoflife.digital'])
    await send(sender, '/invites', invite, 403, 'POST', from);
  await send(null, '/invites', invite, 401);
  await send(sender, '/invites', undefined, 404);
  await send(sender, '/invites?game=pip', invite, 400);
  await send(sender, '/invites', { ...invite, adult: false }, 403);
  await send(sender, '/invites', { ...invite, ageGroup: '16-17' }, 403);
  const self = (await send(sender, '/account')).userId;
  for (const change of [{ recipient: self }, { recipient: 'name' }, { game: 'unknown' }, { game: 'pip' },
    { seed: -1 }, { seed: 2 ** 32 }, { seed: 1.5 }, { seed: '1' }, { score: 3 }, { message: 'Hello' }])
    await send(sender, '/invites', { ...invite, ...change }, 400);
  await send(sender, '/invites/accept', { adult: true }, 400);
  await send(sender, '/invites/revoke', { adult: true, code: null }, 400);
});

test('making links has its own daily allowance and reaching it does not block revocation', async t => {
  const { send, sender, invite, pending } = await setup(t, 'sqlite');
  for (let i = 0; i < 20; i++) await send(sender, '/invites', invite);
  await send(sender, '/invites', invite, 429);
  await send(sender, '/invites/revoke', { adult: true });
  assert.equal(await pending(), undefined);
});

test('Firestore cleanup spans multiple batches and leaves other live invitations alone', async () => {
  const client = memoryFirestore(), store = createFirestoreStore({ client });
  const account = { id: 'target', tag: 'b'.repeat(16), userId: '0_123456', subHash: 'target-sub', human: 'unchecked',
    humanAt: null, mfa: 'google', createdAt: start, lastAt: start };
  await store.saveAccount(account);
  const commit = client.commit;
  client.commit = (writes, options) => {
    assert.ok(options.tx && writes.length <= 500);
    return commit(writes);
  };
  const seed = (id, recipient, expiresAt) => client.docs.set('invites/' + id, { ...board, expiresAt, recipient,
    digest: createHash('sha256').update(id).digest('hex') });
  for (let i = 0; i < 501; i++) {
    seed('incoming' + i, account.id, end);
    seed('expired' + i, null, start);
  }
  seed('other', 'unrelated', end);
  await store.pruneInvites(start);
  assert.equal((await client.query({ collection: 'invites' })).length, 502);
  await store.deleteAccount(account.id);
  assert.deepEqual((await client.query({ collection: 'invites' })).map(doc => doc.id), ['other']);
});
