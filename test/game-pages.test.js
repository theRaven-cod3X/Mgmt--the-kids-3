import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { createServer } from '../server/server.js';
import { gameProof } from '../server/dao.js';
import { galleryPage, gamePages } from '../server/game-pages.js';
import { SHAPES } from '../public/api.js';
import { pipOptions, pipPost, pipSignIn } from './support/pip-session.js';

const at = '2026-12-17T14:00:00.001Z';
function id(n) {
  // A non-random tie breaker with the same alphabet as public game IDs.
  return 'L-' + n.toString(8).padStart(6, '0').replace(/[0-7]/g, c => String(Number(c) + 2));
}
async function fixture(t, hidden = []) {
  const store = createSqliteStore({ dbPath: ':memory:' });
  // Seed the same moderation records the server reads on its first request.
  for (const n of hidden) await store.saveModeration({ kind: 'world', target: id(n), state: 'hidden', since: at, statement: null });
  const server = createServer({ store, ...pipOptions(), requireAccount: true, pipWriter: null, pipChat: null });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const session = await pipSignIn(base);
  const headers = { authorization: 'Bearer ' + session };
  const shared = await pipPost(base, '/mosaics', {
    small: '11000000'.repeat(2) + '0'.repeat(48), big: '0'.repeat(256), guess: 'lives',
  }, session);
  assert.equal(shared.status, 201);
  const game = await store.getGame((await shared.json()).id);
  await store.deleteGame(game.id);
  const { accountId } = await store.getSession(createHash('sha256').update(session).digest('hex'));
  const save = async (n, fields = {}) => {
    const row = { ...game, id: id(n), createdAt: at, ...fields };
    row.proof = gameProof(row);
    await store.saveGame(row, accountId);
  };
  return { store, base, headers, save };
}

test('the gallery pages across tied times, hidden batches and a deleted boundary without publishing hidden IDs', async t => {
  const hidden = [26, ...Array.from({ length: 27 }, (_, i) => 50 + i)];
  const { store, base, save } = await fixture(t, hidden);
  for (let n = 1; n <= 76; n++) await save(n, { isPublic: n !== 25, publicName: n !== 25 ? 'Pip' : null });
  const gallery = before => fetch(base + '/mosaics?kinds=public,public&before=' + encodeURIComponent(before));
  const first = await (await gallery('')).json();
  assert.ok(SHAPES.page(first));
  assert.deepEqual(first.mosaics.map(m => m.id), [...Array.from({ length: 23 }, (_, i) => id(49 - i)), id(24)]);
  assert.ok(first.next && !first.next.includes(id(26)));
  const exact = await (await gallery(at + '~' + id(27))).json();
  assert.equal(exact.mosaics.length, 24);
  assert.equal(exact.next, null);
  await store.deleteGame(first.mosaics.at(-1).id);
  const second = await (await gallery(first.next)).json();
  assert.deepEqual(second.mosaics.map(m => m.id), Array.from({ length: 23 }, (_, i) => id(23 - i)));
  assert.equal(second.next, null);
  assert.deepEqual(await (await gallery(at)).json(), { mosaics: [], next: null });
  for (const bad of [at + '~../account', at + '~', '2026-14-01T00:00:00.000Z~' + id(1)]) {
    assert.equal((await gallery(bad)).status, 400);
  }
});

test('one private JSON export includes every game beyond 5,000 and the older world facts can be requested separately', async t => {
  const { store, base, headers, save } = await fixture(t);
  const count = 5001;
  for (let i = 1; i <= count; i++) await save(i);
  const original = store.gamesOf;
  let reads = 0;
  store.gamesOf = async (tag, limit, after) => {
    reads++;
    assert.ok(limit > 0 && limit <= 256, 'bounded storage reads');
    return original(tag, limit, after);
  };
  const response = await fetch(base + '/account/export', { headers });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const copy = await response.json();
  assert.equal(copy.format, 'violent-night-account/v1');
  assert.equal(copy.games.length, count);
  assert.deepEqual(copy.games.map(g => g.id), Array.from({ length: count }, (_, i) => id(count - i)));
  assert.ok(reads > 1);
  assert.ok(copy.games.every(g => g.measurements && !('tag' in g || 'deleteHash' in g || 'end' in g)));
  const first = await (await fetch(base + '/account/worlds', { headers })).json();
  assert.equal(first.worlds.length, 5000);
  assert.equal(first.worlds.at(-1).id, id(2));
  assert.ok(SHAPES.accountWorlds(first));
  assert.ok(!SHAPES.accountWorlds({ ...first, next: 'not-a-cursor' }));
  assert.ok(!SHAPES.accountWorlds({ ...first, next: at + '~' + id(1) }));
  assert.ok(!SHAPES.accountWorlds({ worlds: [], next: first.next }));
  const url = base + '/account/worlds?before=' + encodeURIComponent(first.next);
  const older = await (await fetch(url, { headers })).json();
  assert.ok(SHAPES.accountWorlds(older));
  assert.deepEqual(older.worlds.map(w => w.id), [id(1)]);
  assert.equal(older.next, undefined);
  assert.equal((await fetch(url)).status, 401);
  const other = await pipSignIn(base);
  assert.deepEqual(await (await fetch(url, { headers: { authorization: 'Bearer ' + other } })).json(), { worlds: [] });
});

test('storage failures never produce a complete-looking partial account export', async t => {
  const { store, base, headers, save } = await fixture(t);
  const read = () => fetch(base + '/account/export', { headers });
  const failure = () => { throw new Error('test interruption'); };
  const original = store.gamesOf;
  store.gamesOf = failure;
  assert.equal((await read()).status, 500);
  for (let i = 1; i <= 130; i++) await save(i);
  store.gamesOf = async (tag, limit, after) => after ? failure() : original(tag, limit);
  await assert.rejects(async () => (await read()).json());
  store.gamesOf = original;
  assert.equal((await (await read()).json()).games.length, 130);
});

test('a moderation change during a later read also hides an earlier result and its cursor', async () => {
  for (const extra of [0, 3]) {
    const hidden = new Map([[id(1), 'hidden']]);
    const row = n => ({ id: id(n), createdAt: at });
    const store = { listGames: async ({ after }) => {
      if (!after) return Array.from({ length: 25 }, (_, i) => row(25 - i));
      hidden.set(id(2), 'removed');
      return Array.from({ length: extra }, (_, i) => ({ id: id(30 - i), createdAt: '2025-01-01T00:00:00.000Z' }));
    } };
    const result = await galleryPage(store, {}, hidden, () => false);
    assert.ok(result.games.every(g => !hidden.has(g.id)));
    assert.equal(result.games.length, extra ? 24 : 23);
    assert.equal(result.next, extra ? '2025-01-01T00:00:00.000Z~' + id(30) : null);
  }
});

test('a stopped reader requests no more batches and a stale cursor fails closed', async () => {
  const first = { id: id(1), createdAt: at };
  let reads = 0, stopped = false;
  const read = async () => { reads++; return [first]; };
  for await (const page of gamePages(read, 1, () => stopped)) { assert.deepEqual(page, [first]); stopped = true; }
  assert.equal(reads, 1);
  const pages = gamePages(read, 1, () => false);
  await pages.next();
  await assert.rejects(pages.next(), /Invalid game page/);
  const overlap = gamePages(async () => [first, { ...first, id: id(0) }], 2, () => false, first);
  await assert.rejects(overlap.next(), /Invalid game page/);
  const shuffled = gamePages(async () => [4, 2, 3, 1].map(n => ({ id: id(n), createdAt: at })), 4, () => false);
  await assert.rejects(shuffled.next(), /Invalid game page/);
});

test('a fast store lets a disconnect interrupt a long scan between batches', async () => {
  let stopped = false, reads = 0;
  const read = async () => {
    if (++reads === 1) setImmediate(() => { stopped = true; });
    return reads <= 100 ? [{ id: id(101 - reads), createdAt: at }] : [];
  };
  for await (const batch of gamePages(read, 1, () => stopped)) assert.equal(batch.length, 1);
  assert.equal(reads, 1);
});
