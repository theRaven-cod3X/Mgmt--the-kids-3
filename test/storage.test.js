// One scenario, three stores: SQLite, Firestore over an in-memory double, and Firestore over HTTP through the real REST client.
// All three must give the same answers, so the game behaves the same whichever storage the server runs on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { createFirestoreStore } from '../server/storage/firestore.js';
import { createFirestoreClient } from '../server/firestore-rest.js';
import { openStore } from '../server/storage/index.js';
import { createServer } from '../server/server.js';
import { gameProof } from '../server/dao.js';
import { memoryFirestore, startFakeFirestore } from './support/fake-firestore.js';

const A = 'a'.repeat(16), B = 'b'.repeat(16), C = 'c'.repeat(16);
const WALLET = 'cosmos1h806c7khnvmjlywdrkdgk2vrayy2mmvf9rxk2r';
let serial = 0;
function game({ tag = null, guess, right, value = null, ageGroup = null, at, wallet = null, publicName = null, team = null, userId = null, parentId = null, level = 0 }) {
  const size = 32 << level;
  const g = {
    id: `L-T${String(++serial).padStart(5, '0')}`, small: '1'.repeat(4) + '0'.repeat(60), big: '0'.repeat(256), guess, alive: (guess === 'lives') === right, right,
    generations: 7, levels: '0'.repeat(size * size), ageGroup, wallet, deleteHash: 'h'.repeat(64), createdAt: at, tag, value,
    crypto: !!wallet, isPublic: !!publicName, publicName, parentId, level, size, team, userId, end: '0'.repeat(size * size),
  };
  g.proof = gameProof(g);
  return g;
}
const byValue = (list) => list.filter((x) => (x.players ?? x.games) > 0).sort((a, b) => String(a.value).localeCompare(String(b.value)));

async function scenario(store) {
  // Player numbers: unique, shaped 0_123456, tied to one tag each, and a tag keeps one number.
  const [n1, n2, n3] = [await store.reserveUserId('2026-12-12T09:00:00.000Z'), await store.reserveUserId('2026-12-12T09:00:00.000Z'), await store.reserveUserId('2026-12-12T09:00:00.000Z')];
  assert.equal(new Set([n1, n2, n3]).size, 3);
  for (const n of [n1, n2, n3]) assert.match(n, /^0_\d{6}$/);
  assert.equal(await store.bindUserId(n1, A), true);
  assert.equal(await store.bindUserId(n1, A), true, 'binding again is fine');
  assert.equal(await store.bindUserId(n1, B), false, 'a number belongs to one player');
  assert.equal(await store.bindUserId(n2, A), false, 'a player keeps one number');
  assert.equal(await store.bindUserId('9_999999', B), false, 'only numbers that were handed out');

  const g1 = game({ tag: A, guess: 'lives', right: true, value: 'peace', ageGroup: '25-44', at: '2026-12-12T10:00:00.000Z', team: 'red', userId: n1 });
  const g2 = game({ tag: A, guess: 'dies', right: false, value: 'love', at: '2026-12-12T10:01:00.000Z', wallet: WALLET, team: 'red', userId: n1 });
  const g3 = game({ tag: B, guess: 'lives', right: true, value: 'peace', at: '2026-12-12T10:02:00.000Z', wallet: WALLET, publicName: 'Bea', team: 'green' });
  const g4 = game({ guess: 'dies', right: true, at: '2026-12-12T10:03:00.000Z' });
  const g5 = game({ tag: C, guess: 'dies', right: false, value: 'peace', at: '2026-12-13T09:00:00.000Z', team: 'blue' });
  const g6 = game({ tag: B, guess: 'lives', right: false, at: '2026-12-13T09:01:00.000Z', team: 'green' }); // B stopped sharing and went private
  const g7 = game({ guess: 'lives', right: true, at: '2026-12-13T09:02:00.000Z', parentId: g3.id, level: 1, team: 'blue' }); // a continued world, 64 x 64
  for (const g of [g1, g2, g3, g4, g5, g6, g7]) await store.saveGame(g);
  await assert.rejects(store.saveGame(g1), 'a game ID is never overwritten');

  assert.deepEqual(await store.getGame(g3.id), g3);
  assert.deepEqual(await store.getGame(g7.id), g7, 'a continued world keeps its parent, level, size and end');
  assert.equal(await store.getGame('L-NOPE22'), null);
  assert.deepEqual((await store.gamesOf(B)).map((g) => g.id), [g6.id, g3.id], 'one player\'s own games, newest first');
  assert.deepEqual((await store.gamesOf(B, 1)).map((g) => g.id), [g6.id]);

  assert.deepEqual(await store.leaderboard(20), [
    { tag: A, wins: 1, games: 2, publicName: null, userId: n1 }, { tag: B, wins: 1, games: 2, publicName: null, userId: null }, { tag: C, wins: 0, games: 1, publicName: null, userId: null }]);
  let world = await store.world();
  assert.deepEqual([world.games, world.wins, world.sides], [5, 2, { lives: { games: 3, lost: 2 }, dies: { games: 2, lost: 0 } }]);
  assert.deepEqual(byValue(world.values), [{ value: 'love', players: 1 }, { value: 'peace', players: 1 }]);
  assert.deepEqual(world.teams, { red: { games: 2, wins: 1 }, green: { games: 2, wins: 1 }, blue: { games: 1, wins: 0 } });
  const stats = await store.stats();
  assert.equal(stats.games, 7);
  assert.deepEqual(byValue(stats.ageGroup), [{ value: '25-44', games: 1 }, { value: null, games: 6 }]);
  assert.deepEqual(byValue(stats.value), [{ value: 'love', games: 1 }, { value: null, games: 3 }, { value: 'peace', games: 3 }]);

  const ids = (list) => list.map((g) => g.id);
  assert.deepEqual(ids(await store.listGames({})), [g7, g6, g5, g4, g3, g2, g1].map((g) => g.id));
  assert.deepEqual(ids(await store.listGames({ limit: 2 })), [g7.id, g6.id]);
  assert.deepEqual(ids(await store.listGames({ before: g5.createdAt, limit: 2 })), [g4.id, g3.id]);
  assert.deepEqual(ids(await store.listGames({ kinds: ['crypto'] })), [g3.id, g2.id]);
  assert.deepEqual(ids(await store.listGames({ kinds: ['public'] })), [g3.id]);
  assert.deepEqual(ids(await store.listGames({ kinds: ['crypto', 'public'] })), [g3.id, g2.id]);

  // Erasing B's latest game brings back B's previous answer and public name. B now has 1 win in 1 game, ahead of A's 1 in 2.
  assert.equal(await store.deleteGame(g6.id), true);
  assert.equal(await store.deleteGame(g6.id), false);
  assert.deepEqual(await store.leaderboard(20), [
    { tag: B, wins: 1, games: 1, publicName: 'Bea', userId: null }, { tag: A, wins: 1, games: 2, publicName: null, userId: n1 }, { tag: C, wins: 0, games: 1, publicName: null, userId: null }]);
  world = await store.world();
  assert.deepEqual([world.games, world.wins, world.sides.lives], [4, 2, { games: 2, lost: 2 }]);
  assert.deepEqual(byValue(world.values), [{ value: 'love', players: 1 }, { value: 'peace', players: 2 }]);
  assert.deepEqual(world.teams.green, { games: 1, wins: 1 });

  // Erasing a player removes their games, their place on the board, their answer and their player number.
  assert.equal(await store.erasePlayer(A), 2);
  assert.equal(await store.erasePlayer(A), 0);
  assert.equal(await store.bindUserId(n1, A), false, 'the number went with the player');
  assert.deepEqual(await store.leaderboard(20), [{ tag: B, wins: 1, games: 1, publicName: 'Bea', userId: null }, { tag: C, wins: 0, games: 1, publicName: null, userId: null }]);
  world = await store.world();
  assert.deepEqual([world.games, world.wins, byValue(world.values), world.teams.red], [2, 1, [{ value: 'peace', players: 2 }], { games: 0, wins: 0 }]);
  assert.equal((await store.stats()).games, 4);

  // The ledger keeps every fingerprint, erased games included, so a published day never changes.
  const day = (await store.ledgerDay('2026-12-12')).sort((a, b) => (a.id < b.id ? -1 : 1));
  assert.deepEqual(day, [g1, g2, g3, g4].map((g) => ({ id: g.id, proof: g.proof })));
  assert.equal((await store.ledgerDay('2026-12-13')).length, 3);
  assert.deepEqual(await store.ledgerEntry(g2.id), { id: g2.id, day: '2026-12-12', proof: g2.proof });
  assert.equal(await store.ledgerEntry('L-NOPE22'), null);

  // Where days were written on a chain.
  const anchor = (d) => ({ day: d, root: 'ab'.repeat(32), games: 4, chainId: 'provider', txHash: 'F'.repeat(64), height: 1234, at: `${d}T00:05:00.000Z` });
  await store.saveAnchor(anchor('2026-12-11')); await store.saveAnchor(anchor('2026-12-12'));
  assert.deepEqual(await store.getAnchor('2026-12-12'), anchor('2026-12-12'));
  assert.equal(await store.getAnchor('2026-12-13'), null);
  assert.deepEqual((await store.listAnchors(5)).map((a) => a.day), ['2026-12-12', '2026-12-11']);
  // A record whose transaction no block has shown yet is kept as waiting, and becomes confirmed in place.
  const waiting = { ...anchor('2026-12-10'), height: null };
  await store.saveAnchor(waiting);
  assert.deepEqual(await store.getAnchor('2026-12-10'), waiting);
  assert.equal((await store.listAnchors(4000)).at(-1).day, '2026-12-10', 'the oldest record is where catching up starts');
  await store.saveAnchor({ ...waiting, height: 77 });
  assert.equal((await store.getAnchor('2026-12-10')).height, 77);

  // DAO profiles, and leavers kept only while the chain still lists them.
  const p1 = { address: WALLET, handle: 'Brave Owl 01', name: null, publicKey: 'AtQaCqFnshaZQp6rIkvAPyzThvCvXSDO+9AzbxVErqJP', joinedAt: '2026-12-12T10:00:00.000Z' };
  const p2 = { address: 'cosmos19rl4cm2hmr8afy4kldpxz3fka4jguq0auqdal4', handle: 'Tiny Titan 02', name: 'Zed', publicKey: 'x', joinedAt: '2026-12-12T09:00:00.000Z' };
  assert.deepEqual(await store.officeCounts(), { games: 4, members: 0 });
  await store.saveProfile(p1); await store.saveProfile(p2);
  assert.deepEqual(await store.officeCounts(), { games: 4, members: 2 });
  assert.deepEqual((await store.listProfiles()).map((p) => p.address), [p2.address, p1.address]);
  await store.saveProfile({ ...p1, name: 'Ada' });
  assert.deepEqual(await store.getProfile(p1.address), { ...p1, name: 'Ada' });
  assert.equal(await store.deleteProfile(p1.address, { at: '2026-12-13T10:00:00.000Z', remember: true }), true);
  assert.deepEqual(await store.listLeavers(), [{ address: p1.address, leftAt: '2026-12-13T10:00:00.000Z' }]);
  await store.saveProfile(p1);
  assert.deepEqual(await store.listLeavers(), [], 'joining again cancels leaving');
  assert.equal(await store.deleteProfile(p1.address, { remember: false }), true);
  assert.deepEqual(await store.listLeavers(), [], 'without a chain, nobody is remembered');
  assert.equal(await store.deleteProfile(p1.address), false);
  await store.deleteProfile(p2.address, { at: '2026-12-13T11:00:00.000Z', remember: true });
  await store.clearLeaver(p2.address);
  assert.deepEqual(await store.listLeavers(), []);
  assert.equal(await store.getProfile(p1.address), null);
  assert.deepEqual(await store.officeCounts(), { games: 4, members: 0 });
  assert.deepEqual(await store.listProfiles(), []);

  // A wallet that left the DAO: no game and no account names it any more.
  const gone = 'cosmos1qyqszqgpqyqszqgpqyqszqgpqyqszqgp8apuk5';
  const withWallet = game({ tag: null, guess: 'lives', right: true, at: '2026-12-14T08:00:00.000Z', wallet: gone });
  await store.saveGame(withWallet);
  const holder = { id: 'acc-w', subHash: 'sub-w', tag: 'T-WALLET', userId: null, human: 'unchecked', humanAt: null, mfa: 'google', createdAt: '2026-12-14T08:00:00.000Z', lastAt: '2026-12-14T08:00:00.000Z', team: null, wallet: gone };
  await store.saveAccount(holder);
  await store.forgetWallet(gone);
  assert.equal((await store.getGame(withWallet.id))?.wallet, null);
  assert.equal((await store.getGame(withWallet.id))?.crypto, false);
  assert.ok(!(await store.listGames({ kinds: ['crypto'] })).some(g => g.id === withWallet.id));
  assert.equal((await store.getAccount('acc-w'))?.wallet, null);

  // Sessions: ending an account's others keeps the one named, and touches no other account.
  const until = '2027-01-01T00:00:00.000Z';
  for (const [hash, accountId] of [['s1', 'acc-1'], ['s2', 'acc-1'], ['s3', 'acc-1'], ['s4', 'acc-2']]) await store.saveSession({ hash, accountId, expiresAt: until });
  await store.deleteSessionsOf('acc-1', 's2');
  assert.deepEqual([await store.getSession('s1'), await store.getSession('s3')], [null, null]);
  assert.equal((await store.getSession('s2'))?.accountId, 'acc-1');
  assert.equal((await store.getSession('s4'))?.accountId, 'acc-2');
  await store.deleteSessionsOf('acc-1', null);
  assert.equal(await store.getSession('s2'), null);
  assert.equal((await store.getSession('s4'))?.accountId, 'acc-2');

  assert.deepEqual(await store.gamesOf('0000000000000000'), [], 'a player with no games');

  // Sessions that ran out go, even when their device never comes back; the others stay.
  await store.saveSession({ hash: 's5', accountId: 'acc-3', expiresAt: '2026-11-01T00:00:00.000Z' });
  await store.saveSession({ hash: 's6', accountId: 'acc-3', expiresAt: '2026-12-01T00:00:00.000Z' });
  assert.equal(await store.pruneSessions('2026-12-15T00:00:00.000Z'), 2);
  assert.deepEqual([await store.getSession('s5'), await store.getSession('s6')], [null, null]);
  assert.equal((await store.getSession('s4'))?.accountId, 'acc-2');
  assert.equal(await store.pruneSessions('2026-12-15T00:00:00.000Z'), 0);
}

test('SQLite store', async () => {
  const store = createSqliteStore({ dbPath: ':memory:' });
  await scenario(store);
  await store.close();
});

for (const kind of ['sqlite', 'firestore-memory', 'firestore-rest']) test(`${kind}: gallery and account cursors retain timestamp ties`, async t => {
  let store;
  if (kind === 'sqlite') store = createSqliteStore({ dbPath: ':memory:' });
  else if (kind === 'firestore-memory') store = createFirestoreStore({ client: memoryFirestore() });
  else {
    // An optional run with a fresh local emulator. openStore enforces loopback.
    const env = { STORAGE: 'firestore', FIREBASE_PROJECT_ID: 'demo-cursor', FIRESTORE_EMULATOR_HOST: process.env.FIRESTORE_EMULATOR_HOST };
    if (!env.FIRESTORE_EMULATOR_HOST || process.env.GCLOUD_PROJECT !== env.FIREBASE_PROJECT_ID) {
      const mock = await startFakeFirestore(memoryFirestore(), { projectId: env.FIREBASE_PROJECT_ID });
      t.after(() => mock.close());
      env.FIRESTORE_EMULATOR_HOST = new URL(mock.url).host;
    }
    store = await openStore(env, { dbPath: ':memory:' });
  }
  t.after(() => store.close());
  const at = '2026-12-12T10:00:00.001Z';
  const shared = { at, tag: A, guess: 'lives', right: true, publicName: 'Owl' };
  const first = game(shared), middle = game({ ...shared, publicName: null, wallet: WALLET });
  const foreign = game({ ...shared, tag: B }), last = game(shared);
  const old = game({ ...shared, at: '2026-12-12T10:00:00.000Z' });
  for (const g of [middle, last, first, old, foreign]) await store.saveGame(g);

  const ids = games => games.map(g => g.id);
  const after = { createdAt: at, id: last.id };
  assert.deepEqual(ids(await store.listGames({ limit: 1 })), [last.id]);
  assert.deepEqual(ids(await store.gamesOf(A, 1)), [last.id]);
  assert.equal(await store.deleteGame(last.id), true);
  assert.deepEqual(ids(await store.listGames({ after, limit: 2 })), [foreign.id, middle.id]);
  assert.deepEqual(ids(await store.gamesOf(A, 2, after)), [middle.id, first.id]);
  assert.deepEqual(ids(await store.listGames({ after, kinds: ['public'] })), [foreign.id, first.id, old.id]);
  assert.deepEqual(ids(await store.listGames({ after, kinds: ['crypto', 'public'] })), [foreign.id, middle.id, first.id, old.id]);
  assert.deepEqual(ids(await store.listGames({ before: at, after })), [old.id]);
  assert.deepEqual(ids(await store.gamesOf(A, 2, first)), [old.id]);
  assert.deepEqual(await store.gamesOf(A, 2, old), []);
  assert.deepEqual(await store.listGames({ after: old }), []);
});

test('Firestore fails a page with a mismatched game ID or broken query response', async () => {
  const client = memoryFirestore();
  client.docs.set('mosaics/L-AAAAAA', { id: 'L-BBBBBB', created_at: '2026-12-12T10:00:00.000Z', player_tag: A });
  const store = createFirestoreStore({ client });
  await assert.rejects(store.listGames(), /Invalid Firestore game ID/);
  await assert.rejects(store.gamesOf(A), /Invalid Firestore game ID/);
  for (const body of ['[', '{}', '[{}]', '[{"error":"unavailable"}]']) {
    const api = createFirestoreClient({ projectId: 'demo', fetch: async () => new Response(body) });
    await assert.rejects(api.query({ collection: 'mosaics' }), /Invalid Firestore query/);
  }
});

test('SQLite store on disk: WAL and a busy timeout, so a backup never makes a save fail', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const dir = mkdtempSync(path.join(tmpdir(), 'life-wal-'));
  try {
    const store = createSqliteStore({ dbPath: path.join(dir, 'life.db') });
    await store.close();
    const db = new DatabaseSync(path.join(dir, 'life.db'));
    assert.equal(/** @type {{ journal_mode: string }} */ (db.prepare('PRAGMA journal_mode').get()).journal_mode, 'wal');
    db.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('SQLite store on disk: what is erased is overwritten in the file, not only unlinked (GDPR Art. 17)', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'life-erase-'));
  try {
    const file = path.join(dir, 'life.db');
    const store = createSqliteStore({ dbPath: file });
    const g = game({ guess: 'lives', right: true, at: '2026-12-16T10:00:00.000Z', publicName: 'Quokka-erase-me-7731', wallet: 'cosmos1erasemewalletmarker' });
    await store.saveGame(g);
    await store.close();
    assert.ok(readFileSync(file).includes('Quokka-erase-me-7731'), 'the marker is in the file before');
    const again = createSqliteStore({ dbPath: file });
    assert.ok(await again.deleteGame(g.id));
    await again.close();
    const bytes = readFileSync(file);
    assert.ok(!bytes.includes('Quokka-erase-me-7731') && !bytes.includes('cosmos1erasemewalletmarker'), 'an erased game leaves nothing readable behind');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the office counts profiles in Firestore without reading any names or the first 10,000 rows', async () => {
  const client = memoryFirestore();
  client.docs.set('world/stats', { games: 21 });
  for (let i = 0; i < 10_001; i++) client.docs.set('dao_profiles/' + i, {});
  client.docs.set('dao_profiles/0/other/one', {});
  client.docs.set('other/dao_profiles', {});
  const store = createFirestoreStore({ client: {
    ...client, query: async () => assert.fail('summary requested a list'),
    get: path => { assert.equal(path, 'world/stats'); return client.get(path); },
  } });
  assert.deepEqual(await store.officeCounts(), { games: 21, members: 10_001 });
});

test('the count query reads one unbounded aggregate and refuses missing or ambiguous totals', async () => {
  const count = integerValue => ({ result: { aggregateFields: { total: { integerValue } } } });
  const api = rows => createFirestoreClient({ projectId: 'demo', fetch: async (url, init) => {
    assert.ok(String(url).endsWith('/databases/(default)/documents:runAggregationQuery'));
    assert.equal(init.method, 'POST');
    assert.deepEqual(JSON.parse(init.body), { structuredAggregationQuery: {
      structuredQuery: { from: [{ collectionId: 'dao_profiles' }] },
      aggregations: [{ alias: 'total', count: {} }],
    } });
    return new Response(JSON.stringify(rows));
  } });
  assert.equal(await api([count('0')]).countProfiles(), 0);
  assert.equal(await api([{ readTime: '2026-01-01T00:00:00Z' }, count('12345')]).countProfiles(), 12345);
  for (const rows of [null, {}, [], [null], [count('7'), {}], [count('7'), count('7')], [{ result: {} }],
    ...[null, '01', '-1', '+4', '3.2', 'NaN', '1e3', '9007199254740992', 7].map(n => [count(n)])]) {
    await assert.rejects(api(rows).countProfiles(), /Invalid Firestore/);
  }
});

test('Firestore store, in memory', async () => {
  await scenario(createFirestoreStore({ client: memoryFirestore() }));
});

test('Firestore: erasing an account ends every one of its sessions, past one commit\'s 500 writes', async () => {
  const store = createFirestoreStore({ client: memoryFirestore() });
  const at = '2026-12-16T10:00:00.000Z';
  await store.saveAccount({ id: 'acc-many', subHash: 'sub-many', tag: '0123456789abcdef', userId: null, human: 'unchecked', humanAt: null, mfa: 'google', createdAt: at, lastAt: at, team: null, wallet: null });
  for (let i = 0; i < 600; i++) await store.saveSession({ hash: `h${i}`, accountId: 'acc-many', expiresAt: '2027-01-15T00:00:00.000Z' });
  assert.equal(await store.deleteAccount('acc-many'), true);
  assert.deepEqual([await store.getSession('h0'), await store.getSession('h599')], [null, null]);
  assert.equal(await store.getAccount('acc-many'), null);
});

function serviceAccount(fake) {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  return { publicKey: publicKey.export({ type: 'spki', format: 'pem' }),
    credentials: { client_email: 'game@demo.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }), token_uri: `${fake ? fake.url : ''}/token`, project_id: 'demo' } };
}

test('Firestore store over the REST API: signs in with a service account and retries an aborted transaction', async () => {
  const keys = serviceAccount();
  const memory = memoryFirestore();
  const fake = await startFakeFirestore(memory, { projectId: 'demo', publicKey: keys.publicKey, abortCommits: 1 });
  const client = createFirestoreClient({ projectId: 'demo', credentials: { ...keys.credentials, token_uri: `${fake.url}/token` }, baseUrl: `${fake.url}/v1` });
  try {
    await scenario(createFirestoreStore({ client }));
    assert.equal(fake.seen.tokens, 1, 'the access token is reused');
    assert.equal(fake.seen.aborted, 1, 'one transaction was aborted and tried again');
    assert.ok(fake.seen.requests.some(r => r.method === 'POST' && r.path.endsWith(':batchGet') &&
      JSON.parse(r.body).transaction), 'transactional reads use the emulator-compatible request body');
    assert.equal(memory.docs.has('players/' + A), false, 'an erased player leaves no document behind');
    // The browser-facing secrets never reach Firestore: no request carries the delete token, only its hash.
    assert.equal(fake.seen.requests.some((r) => r.body.includes('deleteToken')), false);
  } finally { await fake.close(); }
});

test('Firestore startup requires the requested database and a verified EU location', async t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'vn-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'service-account.json');
  const project = 'demo-game';
  const account = { ...serviceAccount().credentials, type: 'service_account', project_id: project, token_uri: undefined };
  writeFileSync(file, JSON.stringify(account));
  const env = { STORAGE: 'firestore', FIREBASE_CREDENTIALS_FILE: file };
  const start = (overrides = {}) => openStore({ ...env, ...overrides }, { dbPath: ':memory:' });
  const name = `projects/${project}/databases/(default)`;
  const calls = [];
  let metadata;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([url, options.redirect]);
    if (url === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'offline' });
    if (metadata instanceof Error) throw metadata;
    return metadata;
  });
  for (const [database, locationId] of [['(default)', 'eur3'], ['players', 'europe-west1'], ['players', 'europe-west3']]) {
    const resource = `projects/${project}/databases/${database}`;
    metadata = Response.json({ name: resource, locationId });
    const settings = database === '(default)' ? {} : { FIREBASE_PROJECT_ID: project, FIRESTORE_DATABASE: database };
    assert.equal((await start(settings)).kind, 'firestore');
    assert.deepEqual(calls.splice(0), [
      ['https://oauth2.googleapis.com/token', 'error'],
      [`https://firestore.googleapis.com/v1/${resource}`, 'error'],
    ]);
  }
  for (metadata of [
    Response.json({ name, locationId: 'nam5' }), Response.json({ name, locationId: 'europe-west2' }),
    Response.json({ name }), Response.json({ locationId: 'eur3' }), Response.json(null), new Response('bad json'),
    Response.json({ name: 'projects/another/databases/(default)', locationId: 'eur3' }),
    Response.json({ name: `projects/${project}/databases/pip-memory`, locationId: 'eur3' }),
    Response.json({ name, locationId: 'eur3' }, { status: 403 }), new Error('private upstream details'),
  ]) {
    await assert.rejects(start(), { message: /^The game requires a verified Firestore database in an approved EU location for this project\.$/ });
    assert.equal(calls.splice(0).length, 2, 'only a token request and the metadata check');
  }

  for (const settings of [
    { FIREBASE_PROJECT_ID: 'other-game' }, { FIREBASE_PROJECT_ID: '../demo-game' }, { FIRESTORE_DATABASE: 'pip-memory' },
    { FIRESTORE_DATABASE: '../players' }, { FIRESTORE_ALLOW_LOCATION: 'nam5' }, { FIRESTORE_BASE_URL: 'https://unused.invalid' },
    { FIRESTORE_EMULATOR_HOST: '127.0.0.1:8789' },
  ]) await assert.rejects(start(settings), /FIREBASE_|FIRESTORE_DATABASE|overrides/);

  for (const value of ['invalid json', JSON.stringify({ ...account, token_uri: 'https://unused.invalid' }),
    JSON.stringify({ ...account, type: 'unexpected' }), JSON.stringify({ ...account, project_id: undefined })]) {
    writeFileSync(file, value);
    await assert.rejects(start(), /external service account file/);
  }
  assert.deepEqual(calls, [], 'invalid settings cannot send credentials');
});

test('the Firestore emulator is available only on an explicit loopback port', async () => {
  const start = host => openStore({ STORAGE: 'firestore', FIREBASE_PROJECT_ID: 'demo-game', FIRESTORE_EMULATOR_HOST: host }, { dbPath: ':memory:' });
  for (const host of ['127.0.0.1:8789', '[::1]:8789', 'localhost:8789']) assert.equal((await start(host)).kind, 'firestore');
  for (const host of ['external.invalid:1234', 'localhost', '127.0.0.1:0', '127.0.0.1:65536', 'localhost:80/path', 'localhost:80@elsewhere']) {
    await assert.rejects(start(host), /loopback/);
  }
});

test('the whole server runs on the Firestore store', async () => {
  const server = createServer({ store: createFirestoreStore({ client: memoryFirestore() }), pipWriter: null, minGroup: 1 });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://localhost:${server.address().port}/api`;
  try {
    const block = '11000000' + '11000000' + '0'.repeat(48);
    const approval = await (await fetch(base + '/nickname/check', { method: 'POST', body: JSON.stringify({ name: ' Ada  Lovelace ' }) })).json();
    assert.deepEqual([approval.ok, approval.name], [true, 'Ada Lovelace']);
    const { id: number } = await (await fetch(base + '/player-ids', { method: 'POST' })).json();
    const saved = await (await fetch(base + '/mosaics', { method: 'POST', body: JSON.stringify({ small: block, big: '0'.repeat(256), guess: 'lives', tag: A, team: 'green',
      answers: { value: 'peace' }, public: true, name: 'Ada Lovelace', nameToken: approval.token, userId: number }) })).json();
    assert.deepEqual([saved.right, saved.name, saved.team, saved.userId], [true, 'Ada Lovelace', 'green', number]);
    const board = await (await fetch(base + '/leaderboard')).json();
    assert.deepEqual(board.players, [{ handle: `AdaLovelace_${number}`, named: true, wins: 1, games: 1 }]);
    const world = await (await fetch(base + '/world')).json();
    assert.deepEqual([world.games, world.worldWins, world.values, world.teams.green], [1, 1, [{ value: 'peace', players: 1 }], { games: 1, wins: 1 }]);
    assert.equal((await fetch(`${base}/mosaics/${saved.id}`, { method: 'DELETE', headers: { 'x-delete-token': saved.deleteToken } })).status, 204);
    assert.deepEqual((await (await fetch(base + '/leaderboard')).json()).players, []);
  } finally { server.close(); }
});
