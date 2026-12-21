// Run by default against SQLite and the local REST double. An explicitly
// selected demo-arcade emulator can replace the double without credentials.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { openStore } from '../server/storage/index.js';
import { createFirestoreStore } from '../server/storage/firestore.js';
import { memoryFirestore, startFakeFirestore } from './support/fake-firestore.js';

function account(index) {
  const id = randomBytes(12).toString('hex');
  const at = '2026-12-16T12:00:00.000Z';
  return { id, subHash: 'sub-' + id, tag: index.toString(16).padStart(16, '0'), userId: null,
    human: 'unverified', humanAt: null, mfa: 'google', createdAt: at, lastAt: at };
}

async function fixture(t, kind) {
  const env = { STORAGE: kind };
  if (kind === 'firestore') {
    if (process.env.GCLOUD_PROJECT === 'demo-arcade' && process.env.FIRESTORE_EMULATOR_HOST) {
      env.FIREBASE_PROJECT_ID = 'demo-arcade';
      env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST; // openStore verifies loopback
    } else {
      const mock = await startFakeFirestore(memoryFirestore(), { abortCommits: 1 });
      t.after(() => mock.close());
      env.FIREBASE_PROJECT_ID = 'demo';
      env.FIRESTORE_EMULATOR_HOST = new URL(mock.url).host;
    }
  }
  const store = await openStore(env, { dbPath: ':memory:' });
  t.after(() => store.close());
  return store;
}

for (const kind of ['sqlite', 'firestore']) {
  test(kind + ' isolates opted-in arcade bests, private exports and withdrawals from Life', async t => {
    const store = await fixture(t, kind);
    const a = account(100), b = account(101);
    assert.equal(await store.saveArcadeScore(a.id, 'stars', 60), false);
    await store.saveAccount(a);
    await store.saveAccount(b);
    const before = await store.getAccount(a.id);
    for (const [game, score] of [['__proto__', 100], ['sessions/other', 100], ['family', 80], ['ai', 50], ['stars', NaN],
      ['stars', 1.5], ['stars', '90'], ['stars', -10], ['stars', 110], ['flappy', 7004]]) {
      assert.equal(await store.saveArcadeScore(a.id, game, score), false);
    }
    assert.deepEqual(await store.arcadeScoresOf(a.id), {});
    assert.equal(await store.saveArcadeScore(a.id, 'stars', 60), true);
    assert.equal(await store.saveArcadeScore(a.id, 'stars', 80), true);
    assert.equal(await store.saveArcadeScore(a.id, 'stars', 80), false);
    assert.equal(await store.saveArcadeScore(a.id, 'stars', 70), false);
    const extra = { flappy: 7003, rocket: 20, flight: 30, ai: 100, music: 40, family: 100, pairs: 50, zodiac: 90 };
    for (const [game, score] of Object.entries(extra)) assert.equal(await store.saveArcadeScore(a.id, game, score), true);
    assert.equal(await store.saveArcadeScore(b.id, 'stars', 40), true);
    assert.deepEqual(await store.arcadeScoresOf(a.id), { stars: 80, ...extra });
    assert.deepEqual(await store.arcadeScoresOf(b.id), { stars: 40 });
    assert.deepEqual(await store.arcadeLeaders('stars'), [{ tag: a.tag, score: 80 }, { tag: b.tag, score: 40 }]);
    assert.deepEqual(await store.arcadeLeaders('rocket'), [{ tag: a.tag, score: 20 }]);
    assert.deepEqual(await store.getAccount(a.id), before);
    assert.deepEqual(await store.leaderboard(), []);
    assert.deepEqual(await store.gamesOf(a.tag), []);
    assert.equal((await store.world()).games, 0);
    assert.equal((await store.stats()).games, 0);
    assert.deepEqual(await store.ledgerDay('2026-12-16'), []);

    await store.removeArcadeScore(a.id, 'stars');
    await store.removeArcadeScore(a.id, 'stars');
    assert.deepEqual(await store.arcadeLeaders('stars'), [{ tag: b.tag, score: 40 }]);
    assert.equal(await store.erasePlayer(a.tag, { keepArcade: true }), 0);
    assert.deepEqual(await store.arcadeScoresOf(a.id), extra, 'anonymous tag-only erase cannot withdraw registered scores');
    assert.equal(await store.erasePlayer(a.tag), 0, 'arcade shares never count as Life games');
    assert.deepEqual(await store.arcadeScoresOf(a.id), {});
    for (const game of Object.keys(extra)) assert.deepEqual(await store.arcadeLeaders(game), []);
    assert.equal(await store.deleteAccount(b.id), true);
    assert.deepEqual(await store.arcadeLeaders('stars'), []);
    assert.equal(await store.saveArcadeScore(b.id, 'stars', 90), false);
    assert.deepEqual(await store.arcadeScoresOf(b.id), {});
    await store.deleteAccount(a.id);
  });

  test(kind + ' sorts tied scores by private tag descending before the twenty-row cut', async t => {
    const store = await fixture(t, kind);
    const players = Array.from({ length: 22 }, (_, i) => account(i + 1));
    for (const player of players) {
      await store.saveAccount(player);
      await store.saveArcadeScore(player.id, 'pairs', 50);
    }
    const expected = players.slice(-20).reverse().map(({ tag }) => ({ tag, score: 50 }));
    assert.deepEqual(await store.arcadeLeaders('pairs'), expected);
    assert.deepEqual(await store.arcadeLeaders('pairs', 200), expected);
    assert.deepEqual(await store.arcadeLeaders('pairs', 2), expected.slice(0, 2));
    assert.deepEqual(await store.arcadeLeaders('pairs', 0), []);
    assert.deepEqual(await store.arcadeLeaders('__name__'), []);
    for (const player of players) await store.deleteAccount(player.id);
  });
}

test('Firestore retries reread owner and best, and persist only the approved integer fields', async () => {
  const client = memoryFirestore();
  const store = createFirestoreStore({ client });
  const a = account(110);
  const path = 'arcade_scores/' + a.tag;
  await store.saveAccount(a);
  await store.saveArcadeScore(a.id, 'stars', 20);
  assert.deepEqual(client.docs.get(path), { stars: 20 });
  const commit = client.commit.bind(client);
  let onConflict;
  client.commit = async (writes, options) => {
    if (onConflict && writes.some(w => w.path === path && w.set)) {
      assert.ok(options?.tx);
      const change = onConflict;
      onConflict = null;
      await change();
      throw Object.assign(new Error('Retry'), { code: 'ABORTED' });
    }
    return commit(writes);
  };
  onConflict = () => store.saveArcadeScore(a.id, 'stars', 90);
  assert.equal(await store.saveArcadeScore(a.id, 'stars', 80), false);
  assert.deepEqual(client.docs.get(path), { stars: 90 });
  await store.saveArcadeScore(a.id, 'pairs', 30);
  onConflict = () => store.saveArcadeScore(a.id, 'pairs', 70);
  await store.removeArcadeScore(a.id, 'stars');
  assert.deepEqual(client.docs.get(path), { pairs: 70 });
  await store.removeArcadeScore(a.id, 'pairs');
  assert.equal(client.docs.has(path), false, 'withdrawal leaves no empty personal document');
  onConflict = () => store.deleteAccount(a.id);
  assert.equal(await store.saveArcadeScore(a.id, 'stars', 100), false);
  assert.equal(client.docs.size, 0);
});
