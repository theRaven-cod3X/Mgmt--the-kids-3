import test from 'node:test';
import assert from 'node:assert/strict';
import { SHAPES } from '../public/api.js';
import { verifyReplay } from '../public/world-replay.js';
import { exampleFrames } from '../public/jury.js';
import { revisionPaths } from '../public/collection.js';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { gameProof } from '../server/dao.js';
import { pipOptions, pipPost, pipSignIn, pipWallet } from './support/pip-session.js';

async function signedAccount(t) {
  const store = createSqliteStore({ dbPath: ':memory:' });
  const { accountSecret, google } = pipOptions();
  let offset = 0;
  const server = createServer({ store, accountSecret, google, now: () => new Date(Date.now() + offset),
    requireAccount: true, prefixes: ['cosmos', 'neutron'], pipWriter: null, pipChat: null });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const api = 'http://127.0.0.1:' + server.address().port + '/api';
  const session = await pipSignIn(api);
  const wallet = pipWallet();
  const headers = { authorization: 'Bearer ' + session, 'content-type': 'application/json' };
  const download = async () => (await fetch(api + '/account/export', { headers })).json();
  const body = { small: '11000000'.repeat(2) + '0'.repeat(48), big: '0'.repeat(256), guess: 'lives', wallet: wallet.address };
  const sign = async action => {
    const { message, nonce } = await (await fetch(api + '/dao/challenge?address=' + wallet.address + '&action=' + action, { headers })).json();
    const res = await fetch(api + '/dao/profiles/' + wallet.address, {
      method: action === 'join' ? 'PUT' : 'DELETE', headers,
      body: JSON.stringify({ nonce, publicKey: wallet.publicKey, signature: wallet.sign(message) }),
    });
    assert.ok(res.ok, action + ' ' + res.status);
  };
  const readReceipts = () => fetch(api + '/account/worlds?receipts=1', { headers }).then(r => r.json());
  return { store, api, session, wallet, headers, download, body, sign, readReceipts };
}

test('a private export previews only games shared under a currently proven DAO wallet', async t => {
  const { store, api, session, wallet, headers, download, body, sign, readReceipts } = await signedAccount(t);
  assert.equal((await pipPost(api, '/mosaics', body, session)).status, 201);
  assert.equal((await download()).worldPreview, undefined);
  await sign('join');
  assert.deepEqual((await download()).worldPreview.worlds, []);
  const shared = await (await pipPost(api, '/mosaics', body, session)).json();
  const { worldPreview, dao } = await download();
  assert.match(dao.joinedAt, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  assert.equal(dao.joinedAt, (await store.getProfile(dao.address)).joinedAt);
  const profile = await (await fetch(api + '/dao/profiles/' + wallet.address)).json();
  assert.equal(profile.joinedAt, dao.joinedAt.slice(0, 10));
  assert.equal(worldPreview.minted, false);
  assert.equal(worldPreview.network, 'off-chain');
  assert.deepEqual(worldPreview.worlds.map(w => w.id), [shared.id]);
  assert.ok(!JSON.stringify(worldPreview).includes(wallet.address));
  assert.doesNotMatch(JSON.stringify(worldPreview), /ageGroup|worldFacts|nickname|userId/);
  const other = await pipSignIn(api);
  const otherCopy = await fetch(api + '/account/export', { headers: { authorization: 'Bearer ' + other } });
  assert.equal((await otherCopy.json()).worldPreview, undefined);
  assert.equal((await fetch(api + '/account/worlds')).status, 401);
  const own = await (await fetch(api + '/account/worlds', { headers })).json();
  assert.ok(SHAPES.accountWorlds(own));
  assert.equal(own.worlds.length, 2);
  assert.equal(own.worlds.filter(w => w.root).length, 1);
  assert.equal(own.worlds.find(w => w.id === shared.id).root, shared.id);
  assert.equal((await fetch(api + '/account/worlds?receipts=1')).status, 401);
  assert.ok(own.worlds.every(w => !('receipt' in w)));
  const detailed = await readReceipts();
  assert.ok(SHAPES.accountWorlds(detailed));
  assert.deepEqual(detailed.worlds, own.worlds.map(w => w.root === shared.id
    ? { ...w, receipt: { day: shared.createdAt, proof: shared.proof } } : w));
  for (const query of ['receipts=0', 'receipts=1&receipts=0', 'receipts=true']) {
    assert.deepEqual(await (await fetch(api + '/account/worlds?' + query, { headers })).json(), own);
  }
  assert.doesNotMatch(JSON.stringify(own), /wallet|ageGroup|account|tag|userId|humanAt|profile|nonce/);
  const otherWorlds = await (await fetch(api + '/account/worlds', { headers: { authorization: 'Bearer ' + other } })).json();
  assert.deepEqual(otherWorlds, { worlds: [] });
  assert.equal(SHAPES.accountWorlds({ worlds: [{ ...own.worlds[0], root: wallet.address }] }), false);
  assert.equal(SHAPES.accountWorlds({ worlds: [{ ...own.worlds[0], facts: { schema: 1 } }] }), false);
  // Place 127 older-format games between the root and a real continuation.
  // The download must resolve the root even when it arrives in the second batch.
  const root = await store.getGame(shared.id);
  for (let i = 1; i < 128; i++) {
    const game = { ...root, id: 'L-' + i.toString(8).padStart(6, '0').replace(/[0-7]/g, c => String(Number(c) + 2)),
      createdAt: new Date(Date.parse(root.createdAt) + i).toISOString(), profileVersion: undefined, worldFacts: undefined };
    await store.saveGame({ ...game, proof: gameProof(game) });
  }
  offset = 1000;
  const child = await pipPost(api, '/mosaics', { ...body, parent: shared.id,
    small: '010'.padEnd(16, '0') + '001'.padEnd(16, '0') + '111'.padEnd(224, '0'), big: '0'.repeat(1024) }, session);
  assert.equal(child.status, 201);
  const continued = await child.json();
  const copy = await download();
  assert.equal(copy.games.length, 130);
  assert.deepEqual(copy.worldPreview.worlds[0].metadata.history, [root.proof, continued.proof]);
  const updated = await (await fetch(api + '/account/worlds', { headers })).json();
  assert.equal(updated.worlds.find(w => w.id === continued.id).root, shared.id);
  await sign('leave');
  assert.equal((await download()).worldPreview, undefined);
  assert.ok((await readReceipts()).worlds.every(w => !w.root && !w.receipt));
});

test('a joined account can replay three revisions using the original drawing of each shared game', async t => {
  const { api, session, body, sign, readReceipts } = await signedAccount(t);
  await sign('join');
  const shared = await (await pipPost(api, '/mosaics', body, session)).json();
  // Continue the signed account's world to the 64 and 128 cell boards.
  // Only 32 × 32 mosaics will be available on the player's device.
  const frames = exampleFrames();
  const local = [{ ...body, id: shared.id, team: null, level: 0, parent: null, size: 32, shared: true,
    levels: frames[0].levels, generations: shared.generations, right: shared.right }];
  for (const [i, points] of [[0, 1, 2], [1, 34, 64, 65, 66]].entries()) {
    const level = i + 1, cells = Array((8 << level) ** 2).fill('0');
    for (const p of points) cells[p] = '1';
    const next = { ...body, small: cells.join(''), big: '0'.repeat((16 << level) ** 2), parent: local[i].id };
    const response = await pipPost(api, '/mosaics', next, session);
    assert.equal(response.status, 201);
    const { id, generations, right } = await response.json();
    local.push({ ...next, id, team: null, level, size: 32 << level, shared: true, parentPublic: true,
      levels: frames[level].levels, generations, right });
  }
  const { worlds } = await readReceipts();
  const chain = revisionPaths(worlds).get(shared.id).map(i => worlds[i]);
  assert.deepEqual(chain.map(g => g.id), local.map(g => g.id));
  assert.deepEqual(await verifyReplay(chain, local.reverse()), { status: 'matched', frames, confirmed: true });
});

test('private downloads go past 5,000 games, preserve ties and fail closed on a stalled page', async t => {
  const store = createSqliteStore({ dbPath: ':memory:' });
  const { accountSecret, google } = pipOptions();
  const server = createServer({ store, accountSecret, google, requireAccount: true, pipWriter: null, pipChat: null });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const api = 'http://127.0.0.1:' + server.address().port + '/api';
  const session = await pipSignIn(api);
  const headers = { authorization: 'Bearer ' + session };
  const id = i => 'L-' + i.toString(8).padStart(6, '0').replace(/[0-7]/g, c => String(Number(c) + 2));
  const createdAt = '2026-12-01T10:00:00.001Z';
  const ids = Array.from({ length: 5003 }, (_, i) => id(5003 - i));
  const starts = [];
  let stall = false;
  store.gamesOf = async (tag, limit, after) => {
    assert.ok(tag);
    assert.equal(limit, 128);
    if (after) assert.equal(after.createdAt, createdAt);
    const start = after && !stall ? ids.indexOf(after.id) + 1 : 0;
    starts.push(start);
    return ids.slice(start, start + limit).map(id => ({
      tag: id === ids[128] ? 'other-player' : tag, createdAt, id, deleteHash: 'never-export',
    }));
  };
  const download = () => fetch(api + '/account/export', { headers });
  const response = await download();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const data = await response.json();
  assert.equal(data.format, 'violent-night-account/v1');
  assert.deepEqual(starts, Array.from({ length: 40 }, (_, i) => 128 * i));
  assert.deepEqual(data.games, ids.filter(id => id !== ids[128]).map(id => ({ id, createdAt })));
  stall = true;
  await assert.rejects(async () => (await download()).json());
  assert.equal(starts.length, 42);
});
