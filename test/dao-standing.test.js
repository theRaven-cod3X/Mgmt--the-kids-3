// Local signed joins and real Share transactions. No external login, chain or live database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from '../server/server.js';
import { openStore } from '../server/storage/index.js';
import { createFirestoreClient } from '../server/firestore-rest.js';
import { createFirestoreStore } from '../server/storage/firestore.js';
import { gameProof } from '../server/dao.js';
import { withPrefix } from '../public/bech32.js';
import { memoryFirestore, startFakeFirestore } from './support/fake-firestore.js';
import { pipOptions, pipPost, pipSignIn, pipWallet } from './support/pip-session.js';

async function fixture(t, kind) {
  const env = { STORAGE: kind };
  if (kind === 'firestore') {
    if (process.env.GCLOUD_PROJECT === 'demo-standing' && process.env.FIRESTORE_EMULATOR_HOST) {
      env.FIREBASE_PROJECT_ID = 'demo-standing';
      env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST; // openStore verifies loopback
    } else {
      const mock = await startFakeFirestore(memoryFirestore());
      t.after(() => mock.close());
      env.FIREBASE_PROJECT_ID = 'demo';
      env.FIRESTORE_EMULATOR_HOST = new URL(mock.url).host;
    }
  }
  const store = await openStore(env, { dbPath: ':memory:' });
  let ms = Date.parse('2026-03-01T10:00:00.000Z');
  const { accountSecret, google } = pipOptions();
  const server = createServer({ store, accountSecret, google, now: () => new Date(ms), requireAccount: true,
    prefixes: ['cosmos', 'neutron'], pipWriter: null, pipChat: null });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const api = 'http://127.0.0.1:' + server.address().port + '/api';
  const session = await pipSignIn(api);
  const headers = { authorization: 'Bearer ' + session };
  const { accountId } = await store.getSession(createHash('sha256').update(session).digest('hex'));
  const wallet = pipWallet();
  const address = withPrefix(wallet.address, 'cosmos');
  async function membership(action) {
    const challenge = await fetch(api + '/dao/challenge?address=' + wallet.address + '&action=' + action, { headers });
    assert.equal(challenge.status, 200);
    const { message, nonce } = await challenge.json();
    const res = await fetch(api + '/dao/profiles/' + wallet.address, {
      method: action === 'join' ? 'PUT' : 'DELETE', headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ nonce, publicKey: wallet.publicKey, signature: wallet.sign(message) }),
    });
    assert.equal(res.status, action === 'join' ? 201 : 204);
  }
  async function share() {
    const response = await pipPost(api, '/mosaics', {
      small: '11000000'.repeat(2) + '0'.repeat(48), big: '0'.repeat(256), guess: 'lives',
    }, session);
    assert.equal(response.status, 201);
    return store.getGame((await response.json()).id);
  }
  function advance(delta) { ms += delta; }
  return { store, accountId, address, membership, share, advance, standing: () => store.memberStanding(accountId, ms) };
}

for (const kind of ['sqlite', 'firestore']) {
  test(kind + ' requires a real DAO profile, canonical key and one unambiguous account binding', async t => {
    const { store, accountId, address, membership, standing } = await fixture(t, kind);
    const initial = await store.countProfiles();
    assert.equal(await store.memberStanding('missing'), null);
    assert.equal(await standing(), null);
    await membership('join');
    assert.equal(await store.countProfiles(), initial + 1);
    const profile = await store.getProfile(address);
    const before = { address, handle: profile.handle, joinedAt: profile.joinedAt, playDays: 0 };
    assert.deepEqual(await standing(), before);
    assert.equal(await store.memberStanding(accountId, NaN), null);
    assert.equal(await store.memberStanding(accountId, Date.parse(profile.joinedAt) - 1), null);
    const owner = await store.getAccount(accountId);
    const other = { ...owner, id: randomBytes(12).toString('hex'), subHash: randomBytes(32).toString('hex'),
      tag: randomBytes(8).toString('hex'), userId: '9_123456', mfa: 'firebase' };
    await store.saveAccount(other);
    assert.equal(await store.countProfiles(), initial + 1, 'two account links are still one wallet profile');
    assert.equal(await standing(), null);
    assert.equal(await store.memberStanding(other.id), null);
    await store.deleteAccount(other.id);
    assert.deepEqual(await standing(), before);
    await store.saveProfile({ ...profile, publicKey: pipWallet().publicKey });
    assert.equal(await standing(), null);
    await store.saveProfile(profile);
    await store.deleteProfile(address);
    assert.equal(await store.countProfiles(), initial);
    assert.equal(await standing(), null, 'the account link alone does not establish membership');
    await store.saveProfile({ ...profile, joinedAt: '2026-02-31T12:00:00.000Z' });
    assert.equal(await standing(), null);
    await store.deleteProfile(address);
    await store.saveProfile(profile);
    await store.forgetWallet(address);
    assert.equal(await standing(), null, 'a public profile alone does not establish membership');
  });

  test(kind + ' counts seven distinct UTC days after joining, excluding anonymous, erased and future play', async t => {
    const { store, accountId, address, membership, share, advance, standing } = await fixture(t, kind);
    const day = 86_400_000;
    const template = await share();
    advance(1000);
    await membership('join');
    const joined = await standing();
    assert.equal(joined.playDays, 0);
    // Historical records have no profile marker. Only a verified wallet pair
    // can prove a share then. A tag and player number alone are insufficient.
    async function historical(createdAt, changes = {}) {
      const row = { ...template, profileVersion: undefined, id: 'L-' + randomBytes(5).toString('hex'), createdAt, ...changes };
      row.proof = gameProof(row);
      await store.saveGame(row);
      return row;
    }
    await historical('2026-03-01T10:00:01.000Z', { wallet: address, crypto: true });
    await historical('2026-03-01T11:00:00.000Z');
    await historical('2026-03-01T12:00:00.000Z', { wallet: address, crypto: false });
    await historical('2026-03-01T13:00:00.000Z', { wallet: address, crypto: true, userId: '9_123456' });
    await historical('2026-03-01T14:00:00.000Z', { wallet: address, crypto: true, tag: 'b'.repeat(16) });
    await historical('2026-03-01T15:00:00.000Z', { wallet: 'different', crypto: true });
    const first = await historical('2026-03-02T23:59:59.999Z', { wallet: address, crypto: true });
    advance(day);
    assert.equal((await standing()).playDays, 0);
    advance(day);
    assert.equal((await standing()).playDays, 1);
    await share();
    assert.equal((await standing()).playDays, 2);
    for (let n = 0; n < 4; n++) { advance(day); await share(); }
    const last = await share();
    for (let n = 0; n < 12; n++) await historical(last.createdAt, { wallet: address, crypto: true });
    assert.equal((await standing()).playDays, 6, 'a busy day counts once even across Firestore pages');
    advance(day);
    await share();
    assert.deepEqual(await standing(), { ...joined, playDays: 7 });
    await store.deleteGame(first.id);
    assert.equal((await standing()).playDays, 6);
    for (let n = 0; n < 3; n++) { advance(day); await share(); }
    assert.equal((await standing()).playDays, 7);
    await membership('leave');
    assert.equal(await standing(), null);
    advance(1000);
    await membership('join');
    assert.equal((await standing()).playDays, 0);
    advance(1000);
    await share();
    assert.equal((await standing()).playDays, 1);
    await store.erasePlayer(template.tag);
    assert.equal((await standing()).playDays, 0);
    await store.deleteAccount(accountId);
    assert.equal(await standing(), null);
  });
}

test('Firestore counts all profiles in a single aggregate above the 10,000-row list limit', async t => {
  const memory = memoryFirestore();
  for (let i = 0; i < 10_001; i++) memory.docs.set('dao_profiles/member-' + i, {});
  memory.docs.set('dao_profiles/member-7/private/other', {});
  memory.docs.set('dao_leavers/gone', {});
  const fake = await startFakeFirestore(memory);
  t.after(() => fake.close());
  const store = await openStore({ STORAGE: 'firestore', FIREBASE_PROJECT_ID: 'demo',
    FIRESTORE_EMULATOR_HOST: new URL(fake.url).host }, { dbPath: ':memory:' });
  assert.equal(await store.countProfiles(), 10_001);
  assert.equal(fake.seen.requests.length, 1);
  const [request] = fake.seen.requests;
  assert.equal(request.method, 'POST');
  assert.match(request.path, /\/documents:runAggregationQuery$/);
  assert.deepEqual(JSON.parse(request.body), { structuredAggregationQuery: {
    structuredQuery: { from: [{ collectionId: 'dao_profiles' }] },
    aggregations: [{ alias: 'total', count: {} }],
  } });
});

test('Firestore never treats malformed, ambiguous or unsafe counts as a valid electorate', async () => {
  const row = total => ({ result: { aggregateFields: { total } } });
  const result = integerValue => row({ integerValue });
  const count = response => {
    const client = createFirestoreClient({ projectId: 'demo-standing', emulatorHost: '127.0.0.1:1',
      fetch: async () => response });
    return createFirestoreStore({ client }).countProfiles();
  };
  assert.equal(await count(Response.json([result('0')])), 0);
  for (const data of [null, {}, [], [null], ['partial'], [result('1'), result('2')], [{ readTime: 'now' }],
    [{ ...result('1'), error: {} }], [row({ doubleValue: 1 })], [row({ integerValue: '1', doubleValue: 1 })],
    ...[undefined, null, 0, true, '-1', '+1', '00', '2 ', '2.5', '2e3', '9007199254740993'].map(n => [result(n)])]) {
    await assert.rejects(count(Response.json(data)), /Invalid Firestore (profile )?count/);
  }
  await assert.rejects(count(new Response('broken')), /Invalid Firestore (profile )?count/);
  await assert.rejects(count(Response.json({}, { status: 403 })), /Firestore answered 403/);
});
