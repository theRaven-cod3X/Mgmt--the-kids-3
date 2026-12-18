import test from 'node:test';
import assert from 'node:assert/strict';
import { SHAPES } from '../public/api.js';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { gameProof } from '../server/dao.js';
import { pipOptions, pipPost, pipSignIn, pipWallet } from './support/pip-session.js';

test('a private export previews only games shared under a currently proven DAO wallet', async t => {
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
  const body = { small: '11000000'.repeat(2) + '0'.repeat(48), big: '0'.repeat(256), guess: 'lives', linkWallet: true, wallet: wallet.address };
  const sign = async action => {
    const { message, nonce } = await (await fetch(api + '/dao/challenge?address=' + wallet.address + '&action=' + action, { headers })).json();
    const res = await fetch(api + '/dao/profiles/' + wallet.address, {
      method: action === 'join' ? 'PUT' : 'DELETE', headers,
      body: JSON.stringify({ nonce, publicKey: wallet.publicKey, signature: wallet.sign(message) }),
    });
    assert.ok(res.ok, action + ' ' + res.status);
  };
  assert.equal((await pipPost(api, '/mosaics', body, session)).status, 201);
  assert.equal((await download()).worldPreview, undefined);
  await sign('join');
  assert.deepEqual((await download()).worldPreview.worlds, []);
  const shared = await (await pipPost(api, '/mosaics', body, session)).json();
  const { worldPreview } = await download();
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
});
