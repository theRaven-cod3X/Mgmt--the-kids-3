import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from '../server/server.js';
import { withPrefix } from '../public/bech32.js';
import { dayProof, gameProof, validGameProof } from '../server/dao.js';
import { openStore } from '../server/storage/index.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { memoryFirestore, startFakeFirestore } from './support/fake-firestore.js';
import { pipOptions, pipPost, pipSignIn, pipWallet } from './support/pip-session.js';

const block = { small: '11000000'.repeat(2) + '0'.repeat(48), big: '0'.repeat(256), guess: 'lives' };

async function gameServer(t, store, requireAccount = true) {
  const { accountSecret, google } = pipOptions();
  const server = createServer({ store, accountSecret, google, requireAccount, pipWriter: null, pipChat: null });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  return 'http://127.0.0.1:' + server.address().port + '/api';
}

for (const kind of ['sqlite', 'firestore']) {
  test(kind + ' keeps only replayed world measurements with an adult share until erasure', async t => {
    const memory = memoryFirestore();
    const env = { STORAGE: kind };
    if (kind === 'firestore') {
      const mock = await startFakeFirestore(memory);
      t.after(() => mock.close());
      env.FIRESTORE_EMULATOR_HOST = new URL(mock.url).host;
      env.FIREBASE_PROJECT_ID = 'demo';
    }
    const store = await openStore(env, { dbPath: ':memory:' });
    const api = await gameServer(t, store);
    const session = await pipSignIn(api);
    const copy = async token => (await fetch(api + '/account/export', { headers: { authorization: 'Bearer ' + token } })).json();
    const fake = { schema: 1, ending: 'empty', peakCells: 999, unrelated: 'discard this' };
    const response = await pipPost(api, '/mosaics', { ...block, facts: fake, worldFacts: fake, world_facts: fake }, session);
    assert.equal(response.status, 201);
    const game = await response.json();
    assert.equal(game.facts.ending, 'still');
    assert.equal(Object.hasOwn(game, 'worldFacts'), false, 'the result response shape is unchanged');
    const expected = {
      schema: 1, generations: game.generations, territoryShare: 0, patterns: game.facts.patterns, badges: game.facts.badges,
      ending: 'still', period: 1, startCells: 4, endCells: 4, peakCells: 4,
      peakAt: 0, territory: 4, symmetry: 'mirror',
    };
    const row = await store.getGame(game.id);
    assert.deepEqual(row.worldFacts, expected);
    assert.deepEqual(row.worldFacts, { schema: 1, ...game.facts });
    assert.match(row.createdAt, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
    assert.equal(game.createdAt, row.createdAt.slice(0, 10));
    assert.equal(game.proof, dayProof(row));
    assert.notEqual(game.proof, gameProof(row), 'the public hash does not commit to a guessable sub-day time');
    assert.ok(validGameProof(row));
    assert.equal(validGameProof({ ...row, createdAt: game.createdAt + 'Tinvalid' }), false);
    assert.equal(validGameProof({ ...row, createdAt: '2000-01-01T00:00:00.000Z' }), false);
    const { worldFacts, ...without } = row;
    assert.equal(game.proof, dayProof(without), 'facts do not change game fingerprints');
    if (kind === 'firestore') {
      assert.deepEqual(memory.docs.get('mosaics/' + game.id).world_facts, worldFacts);
      assert.equal(JSON.stringify([...memory.docs.values()]).includes('discard this'), false);
    }
    const personal = (await copy(session)).games[0];
    assert.deepEqual(personal.worldFacts, expected);
    assert.equal(personal.createdAt, row.createdAt);
    assert.equal(personal.proof, game.proof);
    assert.deepEqual((await copy(await pipSignIn(api))).games, []);
    for (const path of ['/mosaics', '/mosaics/' + game.id]) {
      const result = await fetch(api + path);
      assert.equal(result.status, 200);
      assert.doesNotMatch(await result.text(), /worldFacts|world_facts|peakCells/);
    }

    // The native app uses the same signed-in Share action. A continued world
    // measures the parent's final board together with the player's new drawings.
    const grown = await pipPost(api, '/mosaics', {
      parent: game.id, small: '1100000000000000'.repeat(2) + '0'.repeat(224),
      big: '0'.repeat(1024), guess: 'lives', answers: { ageGroup: '25-44' },
    }, session, 'https://tauri.localhost');
    assert.equal(grown.status, 201);
    const child = await grown.json();
    const stored = await store.getGame(child.id);
    assert.equal(stored.worldFacts.startCells, 8);
    assert.equal(stored.worldFacts.ending, child.facts.ending);
    assert.equal(stored.proof, dayProof(stored));
    assert.equal((await fetch(api + '/mosaics/' + child.id, {
      method: 'DELETE', headers: { 'x-delete-token': child.deleteToken },
    })).status, 204);
    assert.equal(await store.getGame(child.id), null);
    assert.equal((await copy(session)).games.length, 1);
    assert.equal((await fetch(api + '/account', {
      method: 'DELETE', headers: { authorization: 'Bearer ' + session },
    })).status, 200);
    assert.equal(await store.getGame(game.id), null);
    assert.deepEqual(await store.ledgerEntry(game.id), { id: game.id, day: game.createdAt.slice(0, 10), proof: game.proof });
    assert.equal(JSON.stringify([...memory.docs.values()]).includes('world_facts'), false);
  });
}

test('anonymous shares, other origins and legacy youth answers cannot save additional world facts', async t => {
  const store = createSqliteStore({ dbPath: ':memory:' });
  const api = await gameServer(t, store, false);
  const session = await pipSignIn(api);
  for (const [token, origin, ageGroup] of [
    [undefined, undefined, '25-44'], [session, 'https://malign.me'], [session, 'https://malign.tech'],
    [session, undefined, '16-17'], [session, undefined, 'unknown'],
  ]) {
    const result = await pipPost(api, '/mosaics', { ...block, answers: { ageGroup } }, token, origin);
    if (token) {
      assert.equal(result.status, 403);
      continue;
    }
    assert.equal(result.status, 201);
    assert.equal(Object.hasOwn(await store.getGame((await result.json()).id), 'worldFacts'), false);
  }
  assert.equal((await store.listGames()).length, 1, 'only the adult anonymous fixture was stored');
});

test('SQLite opens legacy games without backfilling metadata or altering fingerprints', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'vn-old-games-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dbPath = join(dir, 'life.db');
  const fresh = createSqliteStore({ dbPath });
  await fresh.close();
  const db = new DatabaseSync(dbPath);
  try {
    db.exec('DELETE FROM schema_changes'); // an older database holds no note of any numbered change
    db.exec('DROP TABLE visitor_cards'); // and none of the tables that only a numbered change makes
    db.exec('ALTER TABLE mosaics DROP COLUMN world_facts');
    db.exec('ALTER TABLE mosaics DROP COLUMN profile_version');
    db.exec('ALTER TABLE accounts DROP COLUMN gaming_profile');
    db.prepare(`INSERT INTO mosaics (id,small,big,guess,alive,right,generations,levels,delete_hash,created_at,proof)
      VALUES (?,?,?,?,1,1,1,?,?,?,?)`).run('L-AAAAAA', block.small, block.big, block.guess, '0'.repeat(1024),
      'h'.repeat(64), '2026-12-16T10:00:00.000Z', 'a'.repeat(64));
    for (const id of ['L-BBBBBB', 'L-CCCCCC']) {
      db.prepare(`INSERT INTO mosaics (id,small,big,guess,alive,right,generations,levels,delete_hash,created_at)
        SELECT ?,small,big,guess,alive,right,generations,levels,delete_hash,created_at FROM mosaics WHERE id='L-AAAAAA'`).run(id);
    }
    db.prepare('INSERT INTO ledger (id,day,proof) VALUES (?,?,?)').run('L-BBBBBB', '2026-12-16',
      gameProof({ ...block, id: 'L-BBBBBB', alive: true, generations: 1, createdAt: '2026-12-16T10:00:00.000Z' }));
  } finally { db.close(); }
  const reopened = createSqliteStore({ dbPath });
  t.after(() => reopened.close());
  const game = await reopened.getGame('L-AAAAAA');
  assert.equal(game.proof, 'a'.repeat(64));
  assert.equal(Object.hasOwn(game, 'worldFacts'), false);
  assert.equal(Object.hasOwn(game, 'profileVersion'), false);
  const restored = await reopened.getGame('L-BBBBBB'), unissued = await reopened.getGame('L-CCCCCC');
  assert.equal(restored.proof, gameProof(restored));
  assert.equal(unissued.proof, dayProof(unissued));
  for (const row of [restored, unissued]) assert.equal((await reopened.ledgerEntry(row.id)).proof, row.proof);
  const api = await gameServer(t, reopened);
  const session = await pipSignIn(api);
  assert.equal((await pipPost(api, '/mosaics', block, session)).status, 201);
  const again = createSqliteStore({ dbPath });
  t.after(() => again.close());
  const current = (await again.listGames()).find(g => g.profileVersion === 1);
  assert.ok(current);
  assert.equal((await again.getGame('L-AAAAAA')).proof, game.proof);
});

test('anonymous mode never stores a typed wallet, even alongside a signed-in Share', async t => {
  const store = createSqliteStore({ dbPath: ':memory:' });
  const api = await gameServer(t, store, false);
  const wallet = withPrefix(pipWallet().address, 'cosmos');
  for (const session of [undefined, await pipSignIn(api)]) {
    const response = await pipPost(api, '/mosaics', { ...block, wallet }, session);
    assert.equal(response.status, 201);
    const game = await response.json();
    assert.equal(game.crypto, false);
    assert.equal((await store.getGame(game.id)).wallet, null);
  }
});
