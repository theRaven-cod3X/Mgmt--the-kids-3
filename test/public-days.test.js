import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { checkGame } from '../public/fair-play.js';
import { api, SHAPES } from '../public/api.js';
import { dayProof, gameProof, validGameProof, verifyMerklePath } from '../server/dao.js';
import { galleryCursor } from '../server/gallery-cursor.js';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { createFirestoreStore } from '../server/storage/firestore.js';
import { memoryFirestore } from './support/fake-firestore.js';

const at = '2026-12-17T14:00:00.001Z';
const id = n => 'L-' + n.toString(8).padStart(6, '0').replace(/[0-7]/g, c => String(Number(c) + 2));
const alter = s => (s[0] === 'A' ? 'B' : 'A') + s.slice(1);

test('only servers with the same secret can resume a gallery link, even after restart', () => {
  const secret = randomBytes(32).toString('hex');
  const first = galleryCursor(secret), next = galleryCursor(secret);
  const position = at + '~' + id(1), token = first.seal(position);
  assert.notEqual(token, first.seal(position));
  assert.deepEqual(next.open(token), { after: { createdAt: at, id: id(1) } });
  assert.equal(next.open(alter(token)), null);
  assert.equal(galleryCursor(randomBytes(32).toString('hex')).open(token), null);
  assert.equal(first.seal(null), null);
});

test('old installed clients get short, reusable handles with a fixed expiry and size cap', () => {
  let now = 0;
  const cursor = galleryCursor(randomBytes(32).toString('hex'), () => now);
  const position = at + '~' + id(1), short = cursor.seal(position, true);
  assert.match(short, /^[\w-]{24}$/);
  assert.equal(cursor.open(alter(short)), null);
  const durable = cursor.seal(position);
  assert.deepEqual(cursor.open(short), cursor.open(durable));
  now += 899999;
  assert.deepEqual(cursor.open(short), cursor.open(durable));
  now++;
  assert.equal(cursor.open(short), null);
  const oldest = cursor.seal(position, true);
  for (let i = 0; i < 4096; i++) cursor.seal(position, true);
  assert.equal(cursor.open(oldest), null);
  assert.ok(cursor.open(durable));
});

for (const kind of ['sqlite', 'firestore']) {
  test(kind + ' public pages keep the day, skip hidden rows, and resume after a deleted tie', async t => {
    const store = kind === 'sqlite' ? createSqliteStore({ dbPath: ':memory:' })
      : createFirestoreStore({ client: memoryFirestore() });
    for (let n = 1; n <= 76; n++) {
      const game = {
        id: id(n), small: '11000000'.repeat(2) + '0'.repeat(48), big: '0'.repeat(256), guess: 'lives',
        alive: true, right: true, generations: 1, levels: '0'.repeat(1024), ageGroup: null, wallet: null,
        deleteHash: 'a'.repeat(64), createdAt: n === 1 ? '2026-12-16T23:59:59.999Z' : at,
        tag: null, value: null, crypto: false, isPublic: n !== 25, publicName: n !== 25 ? 'Pip' : null,
        parentId: null, level: 0, size: 32, team: null, userId: null, end: null,
      };
      game.proof = n === 1 ? gameProof(game) : dayProof(game);
      await store.saveGame(game);
      if (n === 26 || n >= 50) await store.saveModeration({ kind: 'world', target: id(n), state: 'hidden', since: at, statement: null });
    }

    const server = createServer({ store, pipWriter: null, pipChat: null });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(() => server.close());
    const base = 'http://127.0.0.1:' + server.address().port + '/api';
    const gallery = (before, legacy = false) => fetch(base + '/mosaics?kinds=public,public&before=' + encodeURIComponent(before) + (legacy ? '' : '&paging=2'));
    const legacy = await (await gallery('', true)).json();
    assert.ok(legacy.next && legacy.next.length <= 40);
    const first = await (await gallery('')).json();
    assert.deepEqual(first.mosaics.map(m => m.id), [...Array.from({ length: 23 }, (_, i) => id(49 - i)), id(24)]);
    assert.ok(first.mosaics.every(g => g.createdAt === '2026-12-17' && gameProof(g) === g.proof));
    assert.match(first.next, /^[\w-]{56}$/);
    assert.ok(SHAPES.page(first));
    await store.deleteGame(id(24));
    const second = await (await gallery(first.next)).json();
    assert.deepEqual(second.mosaics.map(m => m.id), Array.from({ length: 23 }, (_, i) => id(23 - i)));
    assert.equal(second.next, null);
    assert.deepEqual(legacy.mosaics, first.mosaics);
    assert.deepEqual(await (await gallery(legacy.next, true)).json(), second);
    for (const bad of [at, at + '~' + id(27), '2026-02-31', alter(first.next), first.next + '!', 'nonsense']) {
      assert.equal((await gallery(bad)).status, 400);
    }

    const old = await store.getGame(id(1));
    assert.ok(validGameProof(old));
    const detail = await (await fetch(base + '/mosaics/' + old.id)).json();
    assert.equal(detail.createdAt, '2026-12-16');
    assert.equal(detail.legacyProof, true);
    assert.equal(detail.proof, old.proof);
    assert.notEqual(gameProof(detail), old.proof);
    const receipt = await (await fetch(base + '/ledger/proof/' + old.id)).json();
    assert.equal(receipt.proof, old.proof);
    assert.ok(verifyMerklePath(receipt.proof, receipt.path, receipt.root));
    const read = t.mock.method(api, 'ledgerProof', async () => receipt);
    assert.equal((await checkGame(detail)).limited, true);
    assert.equal(await checkGame({ ...detail, legacyProof: false }), false);
    assert.equal(await checkGame({ ...detail, right: !detail.right }), false);
    read.mock.mockImplementation(async () => ({ ...receipt, id: id(2) }));
    assert.equal(await checkGame(detail), false);
    const fresh = await (await fetch(base + '/mosaics/' + id(2))).json();
    const current = await (await fetch(base + '/ledger/proof/' + id(2))).json();
    read.mock.mockImplementation(async () => current);
    assert.equal((await checkGame(fresh)).limited, false);
    assert.equal(await checkGame({ ...fresh, big: '1'.repeat(256) }), false);
    const previousDay = await (await gallery('2026-12-17')).json();
    assert.deepEqual(previousDay.mosaics.map(g => [g.id, g.createdAt, g.legacyProof]), [[old.id, '2026-12-16', true]]);
    assert.equal(previousDay.next, null);

    // A new child can use a day-based receipt while a historical parent's check stays limited.
    const fetchGame = async gameId => (await fetch(base + '/mosaics/' + gameId)).json();
    const fetchParent = t.mock.method(api, 'getMosaic', fetchGame);
    read.mock.mockImplementation(async gameId => (await fetch(base + '/ledger/proof/' + gameId)).json());
    for (const parent of [detail, fresh]) {
      const saved = await fetch(base + '/mosaics', { method: 'POST', body: JSON.stringify({
        parent: parent.id, small: '1100000000000000'.repeat(2) + '0'.repeat(224), big: '0'.repeat(1024), guess: 'lives',
      }) });
      assert.equal(saved.status, 201);
      const child = await fetchGame((await saved.json()).id);
      assert.equal(child.legacyProof, undefined);
      assert.equal((await checkGame(child)).limited, parent === detail);
      fetchParent.mock.mockImplementation(async () => ({ ...parent, end: '0'.repeat(1024) }));
      assert.equal(await checkGame(child), false);
      fetchParent.mock.mockImplementation(fetchGame);
    }
  });
}
