import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { createFirestoreStore } from '../server/storage/firestore.js';
import { createFirestoreClient } from '../server/firestore-rest.js';
import { memoryFirestore, startFakeFirestore } from './support/fake-firestore.js';
import { gameProof } from '../server/dao.js';
import { createWorld, place, fromDigits, mosaic, endState } from '../public/life.js';
import { worldFacts } from '../public/traits.js';

const tag = 'a'.repeat(16), other = 'b'.repeat(16), at = '2026-12-17T00:00:00.000Z';
const member = { address: 'fixture-wallet', handle: 'Cloud', name: null, publicKey: 'fixture-public', joinedAt: at };
const small = '11000000'.repeat(2) + '0'.repeat(48), big = '0'.repeat(256);
const start = place(fromDigits(small), fromDigits(big), 1);
const run = createWorld(start.slice()).finish();
const result = { small, big, alive: true, guess: 'lives', right: true, level: 0, size: 32, parentId: null,
  generations: run.gen, levels: mosaic(run), end: endState(run), worldFacts: { schema: 1, ...worldFacts(run, start) },
  profileVersion: 1, team: 'red', deleteHash: 'h'.repeat(64), createdAt: at };
const details = { publicName: 'Starship', isPublic: true, ageGroup: '18-24', value: 'peace', wallet: member.address, crypto: true };
const cleared = { publicName: null, isPublic: false, ageGroup: null, value: null, wallet: null, crypto: false };

async function register(store, id, playerTag) {
  const userId = await store.reserveUserId(at);
  assert.ok(await store.bindUserId(userId, playerTag));
  const owner = { id, tag: playerTag, userId, subHash: 'fixture-' + id, human: 'unchecked', humanAt: null,
    team: 'red', wallet: null, mfa: 'firebase', createdAt: at, lastAt: at };
  await store.saveAccount(owner);
  return owner;
}

async function share(store, owner, id, changes = {}) {
  const g = { ...result, ...details, id, userId: owner.userId, tag: owner.tag, ...changes };
  const game = { ...g, proof: gameProof(g) };
  await store.saveGame(game, owner.id);
  return game;
}

const counts = items => Object.fromEntries(items.filter(row => row.games).map(row => [row.value, row.games]));
async function fixture(t, kind) {
  if (kind === 'sqlite') {
    const store = createSqliteStore({ dbPath: ':memory:' });
    t.after(() => store.close());
    return store;
  }
  const fake = await startFakeFirestore(memoryFirestore(), { abortCommits: 1 });
  t.after(() => fake.close());
  return createFirestoreStore({ client: createFirestoreClient({ projectId: 'demo', baseUrl: fake.url + '/v1' }) });
}

for (const kind of ['sqlite', 'firestore-rest']) {
  test(kind + ' keeps the account, login and player tag bound one-to-one', async t => {
    const store = await fixture(t, kind);
    const owner = await register(store, 'one', tag);
    await assert.rejects(store.saveAccount({ ...owner, id: 'two', subHash: 'another' }));
    await assert.rejects(store.saveAccount({ ...owner, subHash: 'another' }));
    await assert.rejects(store.saveAccount({ ...owner, tag: other }));
    assert.deepEqual(await store.accountBySub(owner.subHash), owner);
    assert.equal(await store.accountBySub('another'), null);
  });

  test(kind + ' isolates a replaceable owner-only device summary from public and verified records', async t => {
    const store = await fixture(t, kind);
    const one = await register(store, 'one', tag);
    await register(store, 'two', other);
    const summary = { games: 5, wins: 3, generations: 23, badges: { 'still-life': 2 } };
    await assert.rejects(store.saveDeviceSummary('one', other, summary));
    await assert.rejects(store.saveDeviceSummary('one', tag, { ...summary, extra: true }));
    await assert.rejects(store.saveDeviceSummary('one', tag, { ...summary, wins: 6 }));
    await store.saveAccount({ ...one, deviceSummary: summary });
    assert.equal((await store.getAccount('one')).deviceSummary, undefined);
    await store.saveDeviceSummary('one', tag, summary);
    assert.deepEqual((await store.accountBySub(one.subHash)).deviceSummary, summary);
    assert.equal((await store.getAccount('two')).deviceSummary, undefined);
    assert.deepEqual(await store.leaderboard(), []);
    assert.equal((await store.world()).games, 0);
    assert.deepEqual(await store.ledgerDay(at.slice(0, 10)), []);
    const next = { games: 1, wins: 0, generations: 5, badges: {} };
    await store.saveDeviceSummary('one', tag, next);
    await store.saveAccount(one, 'login');
    await store.saveLinkedProfile('one', member);
    await share(store, one, 'L-T00005');
    await store.withdrawGameDetails('one', tag);
    const after = await store.getAccount('one');
    assert.deepEqual(after.deviceSummary, next);
    assert.equal(after.gamingTotals.sharedGames, 1);
    assert.equal(after.gamingTotals.correctPredictions, 1);
    assert.equal((await store.world()).games, 1);
    await assert.rejects(store.saveDeviceSummary('two', tag, null));
    await store.saveDeviceSummary('one', tag, null);
    assert.equal((await store.getAccount('one')).deviceSummary, undefined);
    assert.deepEqual((await store.getAccount('one')).gamingTotals, after.gamingTotals);
    await store.saveDeviceSummary('one', tag, summary);
    await store.erasePlayer(tag, { keepNumber: true });
    assert.equal((await store.getAccount('one')).deviceSummary, undefined);
    await store.saveDeviceSummary('one', tag, summary);
    await store.erasePlayer(tag, { keepNumber: true });
    assert.equal((await store.getAccount('one')).deviceSummary, undefined, 'clear even without prior shares');
    await store.saveDeviceSummary('one', tag, summary);
    await store.deleteAccount('one');
    await assert.rejects(store.saveDeviceSummary('one', tag, summary));
    assert.equal(await store.getAccount('one'), null);
  });

  test(kind + ' links signed membership to exactly one account without modifying another member', async t => {
    const store = await fixture(t, kind);
    await register(store, 'one', tag);
    await register(store, 'two', other);
    assert.equal(await store.saveLinkedProfile('missing', member), false);
    assert.equal(await store.getProfile(member.address), null);
    assert.equal(await store.saveLinkedProfile('one', member), true);
    assert.equal(await store.saveLinkedProfile('two', { ...member, name: 'Other' }), false);
    assert.equal(await store.saveLinkedProfile('one', { ...member, address: 'elsewhere' }), false);
    assert.deepEqual(await store.listProfiles(), [member]);
    assert.equal((await store.getAccount('two')).wallet, null);
    assert.equal((await store.getAccount('one')).wallet, member.address);
    assert.ok(await store.saveLinkedProfile('one', { ...member, name: 'Orbit', joinedAt: 'later' }));
    assert.deepEqual(await store.getProfile(member.address), { ...member, name: 'Orbit' });
    await store.deleteProfile(member.address);
    assert.equal(await store.saveLinkedProfile('two', member), false, 'cleanup still in progress');
    await store.forgetWallet(member.address);
    assert.ok(await store.saveLinkedProfile('two', member));
    assert.equal((await store.getAccount('one')).wallet, null);
  });

  test(kind + ' detects another wallet owner in a pre-migration account restore', async t => {
    const store = await fixture(t, kind);
    const one = await register(store, 'one', tag);
    const two = await register(store, 'two', other);
    assert.equal(await store.hasOtherWalletOwner(one.id, member.address), false);
    await store.saveLinkedProfile(one.id, member);
    assert.equal(await store.hasOtherWalletOwner(one.id, member.address), false);
    assert.equal(await store.hasOtherWalletOwner(two.id, member.address), true);
    // Older releases permitted more than one owner for a single membership.
    await store.saveAccount({ ...two, wallet: member.address });
    for (const id of [one.id, two.id]) {
      assert.equal(await store.hasOtherWalletOwner(id, member.address), true);
      assert.equal(await store.hasOtherWalletOwner(id, 'another-wallet'), false);
    }
    await store.deleteAccount(one.id);
    assert.equal(await store.hasOtherWalletOwner(two.id, member.address), false);
    assert.deepEqual(await store.getProfile(member.address), member);
  });

  test(kind + ' withdraws the owner’s game details only, retaining the score, proof, DAO and number', async t => {
    const store = await fixture(t, kind);
    const one = await register(store, 'one', tag);
    const two = await register(store, 'two', other);
    assert.ok(await store.saveLinkedProfile('one', member));
    const a = await share(store, one, 'L-T00001');
    const b = await share(store, one, 'L-T00002', { ...cleared, isPublic: true, publicName: 'Moon' });
    const c = await share(store, two, 'L-T00003', { ...cleared, value: 'love', ageGroup: '65+' });
    const before = await store.getAccount('one');
    assert.equal(before.gamingTotals.linkedGames, 1);
    assert.equal((await store.leaderboard())[0].publicName, 'Moon');
    await assert.rejects(store.withdrawGameDetails('two', tag));
    assert.deepEqual(await store.getGame(a.id), a);
    assert.equal(await store.withdrawGameDetails('one', tag), 2);
    assert.equal(await store.withdrawGameDetails('one', tag), 0);
    assert.deepEqual(await store.getGame(c.id), c);
    assert.deepEqual(await store.getGame(a.id), { ...a, ...cleared });
    assert.deepEqual(await store.getGame(b.id), { ...b, ...cleared });
    assert.deepEqual(await store.getAccount('one'), { ...before, gamingTotals: { ...before.gamingTotals, linkedGames: 0 } });
    assert.deepEqual(await store.getProfile(member.address), member);
    assert.deepEqual(await store.listGames({ kinds: ['public', 'crypto'] }), []);
    assert.deepEqual((await store.world()).values, [{ value: 'love', players: 1 }]);
    const stats = await store.stats();
    assert.deepEqual(counts(stats.value), { null: 2, love: 1 });
    assert.deepEqual(counts(stats.ageGroup), { null: 2, '45+': 1 });
    assert.equal((await store.ledgerEntry(a.id)).proof, a.proof);
    await store.deleteGame(b.id);
    assert.equal((await store.leaderboard()).find(r => r.tag === tag).publicName, null);
    assert.equal((await store.getAccount('one')).gamingTotals.sharedGames, 1);
    assert.equal(await store.erasePlayer(tag, { keepNumber: true }), 1);
    assert.equal(await store.bindUserId(one.userId, tag), true);
    await share(store, one, 'L-T00004', cleared);
    assert.equal((await store.leaderboard()).find(r => r.tag === tag).userId, one.userId);
    await store.erasePlayer(tag);
    assert.equal(await store.bindUserId(one.userId, tag), false);
    assert.deepEqual(await store.getGame(c.id), c);
  });

  test(kind + ' orders nickname consent by the latest game, including delayed writes and equal timestamps', async t => {
    const store = await fixture(t, kind);
    const one = await register(store, 'one', tag);
    await share(store, one, 'L-T00003', { ...cleared, publicName: 'Hidden' });
    await share(store, one, 'L-T00002', { ...cleared, isPublic: true, publicName: 'Star', value: 'peace' });
    await share(store, one, 'L-T00004', { ...cleared, isPublic: true, publicName: 'Orbit', createdAt: '2025-01-01T00:00:00.000Z' });
    assert.equal((await store.leaderboard())[0].publicName, null);
    assert.deepEqual((await store.world()).values, []);
    assert.equal((await store.getGame('L-T00003')).publicName, null);
    await store.deleteGame('L-T00003');
    assert.equal((await store.leaderboard())[0].publicName, 'Star');
    assert.deepEqual((await store.world()).values, [{ value: 'peace', players: 1 }]);
  });
}

test('Firestore rejects a restored account or login pointing to another owner', async () => {
  const client = memoryFirestore(), store = createFirestoreStore({ client });
  const one = await register(store, 'one', tag);
  const two = await register(store, 'two', other);
  client.docs.get('account_subs/' + one.subHash).account_id = two.id;
  await assert.rejects(store.accountBySub(one.subHash));
  client.docs.get('accounts/one').id = two.id;
  await assert.rejects(store.getAccount(one.id));
  assert.deepEqual(await store.accountBySub(two.subHash), two);
});

test('Firestore blocks both sessions and sign-in on an ambiguous or malformed restored player tag', async () => {
  const client = memoryFirestore(), store = createFirestoreStore({ client });
  const one = await register(store, 'one', tag);
  const two = await register(store, 'two', other);
  await share(store, one, 'L-T00007', cleared);
  const restored = client.docs.get('accounts/two');
  restored.tag = tag;
  for (const account of [one, two]) {
    await assert.rejects(store.getAccount(account.id));
    await assert.rejects(store.accountBySub(account.subHash));
    await assert.rejects(store.withdrawGameDetails(account.id, tag));
  }
  for (const invalid of ['', ' ', null, undefined, ['another'], '../another']) {
    restored.tag = invalid;
    await assert.rejects(store.getAccount(two.id));
    await assert.rejects(store.accountBySub(two.subHash));
  }
  restored.tag = other;
  assert.equal((await store.getAccount(one.id)).gamingTotals.sharedGames, 1);
  assert.deepEqual(await store.accountBySub(two.subHash), two);
});

test('Firestore withdraws retired details even if they are the only optional values still present', async t => {
  const memory = memoryFirestore(), fake = await startFakeFirestore(memory);
  t.after(() => fake.close());
  const store = createFirestoreStore({ client: createFirestoreClient({ projectId: 'demo', baseUrl: fake.url + '/v1' }) });
  const one = await register(store, 'one', tag);
  for (const [i, old] of [{ gender: 'old' }, { country: 'old' }, { country: 'old', gender: 'old' }, {}].entries()) {
    const game = await share(store, one, 'L-T0001' + i, cleared);
    Object.assign(memory.docs.get('mosaics/' + game.id), old);
  }
  const before = await store.stats();
  assert.equal(await store.withdrawGameDetails(one.id, tag), 3);
  assert.equal(await store.withdrawGameDetails(one.id, tag), 0);
  for (const i of [0, 1, 2, 3]) {
    const record = memory.docs.get('mosaics/L-T0001' + i);
    assert.equal(record.gender, i === 0 || i === 2 ? null : undefined);
    assert.equal(record.country, i === 1 || i === 2 ? null : undefined);
  }
  assert.deepEqual(await store.stats(), before);
  assert.equal((await store.getAccount(one.id)).gamingTotals.sharedGames, 4);
});

test('Firestore keeps damaged stored summaries and stale player names out of account and public data', async () => {
  const client = memoryFirestore(), store = createFirestoreStore({ client });
  const one = await register(store, 'one', tag);
  client.docs.get('accounts/one').device_summary = { games: 1, wins: 1, generations: 1, badges: {}, extra: true };
  assert.equal((await store.getAccount('one')).deviceSummary, undefined);
  await share(store, one, 'L-T00006', cleared);
  const cached = client.docs.get('players/' + tag);
  cached.public_name = 'Stale';
  for (const consent of [false, undefined, 'false', 1]) {
    cached.is_public = consent;
    assert.equal((await store.leaderboard())[0].publicName, null);
  }
});

test('Firestore withdrawal resumes after a failure, even with missing timestamps and an aborted transaction', async t => {
  const memory = memoryFirestore(), seed = createFirestoreStore({ client: memory });
  const one = await register(seed, 'one', tag);
  await seed.saveLinkedProfile('one', member);
  for (let i = 0; i < 102; i++) await share(seed, one, 'L-T' + String(i).padStart(5, '0'));
  delete memory.docs.get('mosaics/L-T00101').created_at;
  const fake = await startFakeFirestore(memory, { abortCommits: 1 });
  t.after(() => fake.close());
  const store = createFirestoreStore({ client: createFirestoreClient({ projectId: 'demo', baseUrl: fake.url + '/v1' }) });
  let attempts = 0;
  const commit = memory.commit;
  memory.commit = async writes => {
    assert.ok(writes.length <= 500);
    if (++attempts === 2) throw Object.assign(new Error('Interrupted'), { status: 503, code: 'UNAVAILABLE' });
    await commit(writes);
  };
  await assert.rejects(store.withdrawGameDetails('one', tag), { code: 'UNAVAILABLE' });
  assert.equal(fake.seen.aborted, 1);
  assert.equal((await store.getAccount('one')).gamingTotals.linkedGames, 2);
  assert.deepEqual(counts((await store.stats()).value), { null: 100, peace: 2 });
  assert.equal((await store.leaderboard())[0].publicName, null);
  assert.equal(await store.withdrawGameDetails('one', tag), 2);
  assert.equal(await store.withdrawGameDetails('one', tag), 0);
  assert.equal((await store.getGame('L-T00101')).wallet, null);
  assert.equal((await store.getAccount('one')).gamingTotals.linkedGames, 0);
  assert.equal((await store.getAccount('one')).gamingTotals.sharedGames, 102);
  assert.deepEqual(counts((await store.stats()).ageGroup), { null: 102 });
  assert.deepEqual((await store.world()).values, []);
  assert.equal(memory.docs.get('world/values').value_peace, 0);
  assert.equal((await store.ledgerDay(at.slice(0, 10))).length, 102);
});
