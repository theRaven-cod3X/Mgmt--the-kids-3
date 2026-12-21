import test from 'node:test';
import assert from 'node:assert/strict';
import { createFirestoreStore } from '../server/storage/firestore.js';
import { createFirestoreClient } from '../server/firestore-rest.js';
import { gameProof } from '../server/dao.js';
import { createWorld, place, fromDigits, mosaic, endState } from '../public/life.js';
import { worldFacts } from '../public/traits.js';
import { memoryFirestore, startFakeFirestore } from './support/fake-firestore.js';

const tag = 'a'.repeat(16), other = 'b'.repeat(16), at = '2026-12-17T00:00:00.000Z';
const small = '11000000'.repeat(2) + '0'.repeat(48), big = '0'.repeat(256);
const start = place(fromDigits(small), fromDigits(big), 1);
const run = createWorld(start.slice()).finish();
const block = { small, big, alive: true, level: 0, size: 32, parentId: null, ageGroup: '18-24',
  generations: run.gen, levels: mosaic(run), end: endState(run), worldFacts: { schema: 1, ...worldFacts(run, start) },
  team: 'red', wallet: null, crypto: false, deleteHash: 'h'.repeat(64) };

test('an interrupted Firestore erasure leaves public and private data consistent, including on retry', async t => {
  const memory = memoryFirestore(), seed = createFirestoreStore({ client: memory });
  const userId = await seed.reserveUserId(at);
  await seed.bindUserId(userId, tag);
  await seed.saveAccount({ id: 'owner', subHash: 'owner-sub', tag, userId, human: 'unchecked', humanAt: null,
    team: 'red', wallet: null, mfa: 'google', createdAt: at, lastAt: at });
  // The newest 100 games sort first by document ID. Only the earliest, unnamed game survives the first batch.
  for (let i = 100; i >= 0; i--) {
    const game = { ...block, tag, userId, profileVersion: 1, id: 'L-T' + String(i).padStart(5, '0'),
      createdAt: new Date(Date.parse(at) - i).toISOString(), guess: i === 100 ? 'dies' : 'lives', right: i !== 100,
      isPublic: i === 0, publicName: i === 0 ? 'Fixture' : null, value: i === 100 ? 'peace' : 'love' };
    await seed.saveGame({ ...game, proof: gameProof(game) }, 'owner');
  }
  const fake = await startFakeFirestore(memory, { abortCommits: 1 });
  t.after(() => fake.close());
  const store = createFirestoreStore({ client: createFirestoreClient({ projectId: 'demo', baseUrl: fake.url + '/v1' }) });
  const commit = memory.commit;
  let attempts = 0;
  memory.commit = async writes => {
    if (++attempts === 2) throw Object.assign(new Error('Interrupted'), { status: 503, code: 'UNAVAILABLE' });
    await commit(writes);
  };
  await assert.rejects(store.erasePlayer(tag), { code: 'UNAVAILABLE' });
  assert.equal(fake.seen.aborted, 1);
  assert.deepEqual((await store.gamesOf(tag)).map(g => g.id), ['L-T00100']);
  assert.deepEqual(await store.leaderboard(), [{ tag, userId, games: 1, wins: 0, publicName: null }]);
  assert.equal((await store.getAccount('owner')).gamingTotals.sharedGames, 1);
  assert.equal((await store.stats()).games, 1);
  const world = await store.world();
  assert.deepEqual(world.teams.red, { games: 1, wins: 0 });
  assert.deepEqual(world.values, [{ value: 'peace', players: 1 }]);
  assert.equal(memory.docs.get('player_ids/' + userId).tag, tag);

  assert.equal(await store.erasePlayer(tag), 1);
  assert.equal(await store.erasePlayer(tag), 0);
  assert.deepEqual(await store.leaderboard(), []);
  assert.equal((await store.getAccount('owner')).gamingTotals, undefined);
  assert.equal(memory.docs.has('player_ids/' + userId), false);
  assert.equal((await store.stats()).games, 0);
  assert.equal((await store.world()).games, 0);
  assert.deepEqual((await store.world()).values, []);
  assert.equal([...memory.docs.keys()].filter(k => k.startsWith('ledger/')).length, 101);
  assert.equal(fake.seen.commits, 2, 'the last game and all dependent records leave in a single commit');
});

test('Firestore erases orphaned totals and duplicate number bindings in bounded transactions', async () => {
  const client = memoryFirestore(), store = createFirestoreStore({ client });
  client.docs.set('accounts/owner', { tag, gaming_profile: { sharedGames: 3 } });
  client.docs.set('players/' + tag, { games: 3, wins: 2, value: 'love' });
  client.docs.set('world/values', { value_love: 1 });
  client.docs.set('player_ids/unrelated', { tag: other });
  for (let i = 0; i < 510; i++) client.docs.set('player_ids/' + i, { tag });
  const commit = client.commit;
  client.commit = async (writes, options) => {
    assert.ok(options?.tx && writes.length <= 500);
    await commit(writes);
  };
  assert.equal(await store.erasePlayer(tag), 0);
  assert.equal(client.docs.get('accounts/owner').gaming_profile, null);
  assert.deepEqual(await store.leaderboard(), []);
  assert.deepEqual((await store.world()).values, []);
  assert.deepEqual((await client.query({ collection: 'player_ids' })).map(d => d.id), ['unrelated']);
});

test('a restored game without a timestamp stays erasable even though ordered queries omit it', async () => {
  const client = memoryFirestore(), store = createFirestoreStore({ client });
  const game = { ...block, tag, id: 'L-T00001', createdAt: at, guess: 'lives', right: true,
    isPublic: false, publicName: null, value: null, userId: null };
  await store.saveGame({ ...game, proof: gameProof(game) });
  delete client.docs.get('mosaics/' + game.id).created_at;
  assert.equal(await store.erasePlayer(tag), 1);
  assert.equal(await store.getGame(game.id), null);
  assert.equal((await store.world()).games, 0);
  assert.deepEqual(await store.leaderboard(), []);
});
