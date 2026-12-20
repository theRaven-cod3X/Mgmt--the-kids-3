import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { SHAPES } from '../public/api.js';
import { createServer } from '../server/server.js';
import { openStore } from '../server/storage/index.js';
import { memoryFirestore, startFakeFirestore } from './support/fake-firestore.js';
import { pipOptions, pipPost, pipSignIn, pipWallet } from './support/pip-session.js';

const block = { small: '11000000'.repeat(2) + '0'.repeat(48), big: '0'.repeat(256), guess: 'lives' };
const headers = session => ({ authorization: 'Bearer ' + session });
const unlinked = { network: 'off-chain', minted: false, linked: false, linkedGames: 0 };

async function fixture(t, kind) {
  const env = { STORAGE: kind };
  if (kind === 'firestore' && process.env.FIRESTORE_EMULATOR_HOST && process.env.GCLOUD_PROJECT === 'demo-profile') {
    // openStore enforces loopback. Never use a real project or pass credentials to tests.
    env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST;
    env.FIREBASE_PROJECT_ID = 'demo-profile';
  } else if (kind === 'firestore') {
    const memory = memoryFirestore();
    const commit = memory.commit.bind(memory);
    let abortShare = true;
    memory.commit = async writes => {
      if (abortShare && writes.some(w => w.set?.gaming_profile)) {
        abortShare = false;
        throw Object.assign(new Error('Retry the Share transaction.'), { status: 409, code: 'ABORTED' });
      }
      return commit(writes);
    };
    const mock = await startFakeFirestore(memory);
    t.after(() => mock.close());
    env.FIRESTORE_EMULATOR_HOST = new URL(mock.url).host;
    env.FIREBASE_PROJECT_ID = 'demo';
  }
  const store = await openStore(env, { dbPath: ':memory:' });
  const { accountSecret, google } = pipOptions();
  const server = createServer({ store, accountSecret, google, requireAccount: true, prefixes: ['cosmos', 'neutron'], pipWriter: null, pipChat: null });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const api = 'http://127.0.0.1:' + server.address().port + '/api';
  const subject = randomUUID();
  const signInAgain = () => pipSignIn(api, subject);
  const session = await signInAgain();
  const profile = async (token = session) => {
    const response = await fetch(api + '/account/profile', { headers: headers(token) });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const data = await response.json();
    assert.ok(SHAPES.gamingProfile(data));
    return data;
  };
  const share = async (changes = {}, token = session, origin) => {
    const response = await pipPost(api, '/mosaics', { ...block, ...changes }, token, origin);
    assert.equal(response.status, 201);
    return response.json();
  };
  const { accountId } = await store.getSession(createHash('sha256').update(session).digest('hex'));
  return { api, session, profile, share, store, signInAgain, accountId };
}

for (const kind of ['sqlite', 'firestore']) {
  test(kind + ' keeps only server-measured adult results in each private gaming profile', async t => {
    const { api, session, profile, share, store, signInAgain, accountId } = await fixture(t, kind);
    const other = await pipSignIn(api);
    assert.equal((await fetch(api + '/account/profile')).status, 401);
    for (const origin of ['https://malign.me', 'https://malign.tech']) {
      assert.equal((await fetch(api + '/account/profile', { headers: { ...headers(session), origin } })).status, 403);
    }
    const empty = await profile();
    assert.equal(empty.sharedGames, 0);
    const legacy = await pipPost(api, '/mosaics', { ...block, answers: { ageGroup: '16-17' }, profileVersion: 1, profile_version: 1 }, session);
    assert.equal(legacy.status, 403);
    assert.deepEqual(await profile(), empty);
    const forged = { sharedGames: 999, linkedGames: 999, badges: { invented: 999 }, private: 'forged' };
    const first = await share({ right: false, alive: false, generations: 999, gamingProfile: forged, gaming_profile: forged });
    const one = await profile();
    assert.deepEqual(one, {
      format: 'violet-night-gaming-profile/v1', game: 'violet-night',
      sharedGames: 1, correctPredictions: 1, originals: 1, continuations: 0, generations: first.generations,
      endings: { empty: 0, still: 1, loop: 0, restless: 0 }, badges: { 'still-life': 1, mirror: 1 }, crypto: unlinked,
    });
    assert.deepEqual(await profile(other), empty);
    const row = await store.getGame(first.id);
    assert.equal(row.profileVersion, 1);
    // Duplicate document IDs fail the whole transaction, including all counters.
    await assert.rejects(store.saveGame({ ...row, team: 'red' }, accountId));
    assert.equal((await store.getAccount(accountId)).team, null);
    assert.deepEqual(await profile(), one);
    await share({ tag: row.tag, userId: row.userId, guess: 'dies' }, other);
    assert.equal((await profile(other)).correctPredictions, 0);
    assert.deepEqual(await profile(), one);
    const next = await share({ parent: first.id, small: '1100000000000000'.repeat(2) + '0'.repeat(224),
      big: '0'.repeat(1024), guess: 'dies', answers: { ageGroup: '65+' } }, session, 'https://tauri.localhost');
    const two = await profile();
    assert.deepEqual([two.sharedGames, two.correctPredictions, two.originals, two.continuations], [2, 1, 1, 1]);
    assert.equal(two.generations, first.generations + next.generations);
    assert.equal(two.badges['still-life'], 2);
    assert.deepEqual(await profile(await signInAgain()), two);
    const copy = await (await fetch(api + '/account/export', { headers: headers(session) })).json();
    assert.deepEqual(copy.gamingProfile, two);
    assert.equal(copy.games.length, 2);
    for (const g of copy.games) {
      assert.equal(g.measurements.format, 'violet-night/world-measurements/v1');
      assert.match(g.measurements.sha256, /^[0-9a-f]{64}$/);
      assert.equal(g.measurements.intensityCells[4], g.worldFacts.endCells);
      assert.equal(g.measurements.intensityCells.reduce((a, b) => a + b), g.size ** 2);
      assert.doesNotMatch(JSON.stringify(g.measurements), /wallet|userId|tag|ageGroup|email|device|nickname/);
    }
    const original = store.gamesOf;
    try {
      // A damaged optional row cannot add arbitrary fields to the response.
      // Keep the user's own game exportable and drop rows from a different owner.
      store.gamesOf = async () => [
        { ...row, worldFacts: { ...row.worldFacts, unwanted: 'discard' } },
        { ...row, tag: 'another-owner', id: 'L-CCCCCC', createdAt: '2020-01-01T00:00:00.000Z' },
      ];
      const damaged = await (await fetch(api + '/account/export', { headers: headers(session) })).json();
      assert.deepEqual(damaged.games.map(g => g.id), [first.id]);
      assert.equal(damaged.games[0].measurements, undefined);
      assert.equal(damaged.games[0].worldFacts, undefined);
      assert.equal(damaged.games[0].proof, row.proof);
      assert.deepEqual(await (await fetch(api + '/account/worlds', { headers: headers(session) })).json(), { worlds: [] });
    } finally { store.gamesOf = original; }
    for (const path of ['/mosaics', '/mosaics/' + first.id, '/leaderboard']) {
      const response = await fetch(api + path);
      assert.equal(response.status, 200);
      assert.doesNotMatch(await response.text(), /measurements|intensityCells|gamingProfile|gaming_profile|profileVersion|profile_version|linkedGames|correctPredictions|sharedGames|badges/);
    }
    assert.equal((await fetch(api + '/mosaics/' + next.id, { method: 'DELETE', headers: { 'x-delete-token': next.deleteToken } })).status, 204);
    assert.deepEqual(await profile(), one);
    assert.equal((await fetch(api + '/players', { method: 'DELETE', headers: headers(session) })).status, 200);
    assert.deepEqual(await profile(), empty);
    assert.equal((await profile(other)).sharedGames, 1);
  });

  test(kind + ' counts only shares made with a proven wallet and clears the link on leave', async t => {
    const { api, session, profile, share, store, signInAgain, accountId } = await fixture(t, kind);
    const { address, publicKey, sign } = pipWallet();
    const change = async action => {
      const challenge = await fetch(api + '/dao/challenge?address=' + address + '&action=' + action, { headers: headers(session) });
      assert.equal(challenge.status, 200);
      const { nonce, message } = await challenge.json();
      const res = await fetch(api + '/dao/profiles/' + address, {
        method: action === 'join' ? 'PUT' : 'DELETE', headers: { ...headers(session), 'content-type': 'application/json' },
        body: JSON.stringify({ nonce, publicKey, signature: sign(message) }),
      });
      assert.ok(res.ok, action + ' ' + res.status);
    };
    await share({ wallet: address, crypto: true });
    const before = await profile();
    assert.deepEqual(before.crypto, unlinked);
    await change('join');
    assert.deepEqual((await profile()).crypto, { ...unlinked, linked: true });
    const proven = await share({ wallet: address });
    const linked = await profile();
    assert.deepEqual(linked.crypto, { ...unlinked, linked: true, linkedGames: 1 });
    assert.ok(!JSON.stringify(linked).includes(address));
    const extra = await share({ wallet: address });
    assert.equal((await profile()).crypto.linkedGames, 2);
    assert.equal((await fetch(api + '/mosaics/' + extra.id, { method: 'DELETE', headers: { 'x-delete-token': extra.deleteToken } })).status, 204);
    assert.deepEqual(await profile(), linked);
    const stale = await store.getAccount(accountId);
    await change('leave');
    await store.saveAccount(stale, 'login');
    assert.equal((await store.getAccount(accountId)).wallet, null);
    assert.deepEqual(await profile(), { ...linked, crypto: unlinked });
    assert.equal((await store.getGame(proven.id)).wallet, null);
    await change('join');
    assert.deepEqual((await profile()).crypto, { ...unlinked, linked: true });
    assert.equal((await fetch(api + '/account', { method: 'DELETE', headers: headers(session) })).status, 200);
    assert.equal((await fetch(api + '/account/profile', { headers: headers(session) })).status, 401);
    assert.equal(await store.getGame(proven.id), null);
    assert.equal((await store.ledgerEntry(proven.id)).proof, proven.proof);
    assert.equal((await profile(await signInAgain())).sharedGames, 0);
  });

  test(kind + ' closes the account erasure window to concurrent Share attempts', async t => {
    const { api, session, store, share, accountId } = await fixture(t, kind);
    const first = await share();
    const before = await store.getAccount(accountId);
    const swept = Promise.withResolvers(), proceed = Promise.withResolvers();
    const erase = store.erasePlayer.bind(store);
    store.erasePlayer = async tag => {
      const n = await erase(tag);
      swept.resolve();
      await proceed.promise;
      return n;
    };
    const removing = fetch(api + '/account', { method: 'DELETE', headers: headers(session) });
    try {
      await Promise.race([swept.promise, removing.then(() => assert.fail('erasure stopped before the sweep'))]);
      const late = await pipPost(api, '/mosaics', { ...block, team: 'green' }, session);
      assert.equal(late.status, 423);
      assert.equal((await store.getAccount(accountId)).gamingTotals, undefined);
    } finally { proceed.resolve(); }
    assert.equal((await removing).status, 200);
    await assert.rejects(store.saveAccount(before, 'login'));
    assert.equal(await store.getAccount(accountId), null);
    assert.deepEqual(await store.gamesOf(before.tag), []);
    assert.equal((await store.ledgerEntry(first.id)).proof, first.proof);
  });
}
