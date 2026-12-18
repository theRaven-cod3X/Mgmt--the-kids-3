import test from 'node:test';
import assert from 'node:assert/strict';
import { SHAPES } from '../public/api.js';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { pipOptions, pipPost, pipSignIn, pipWallet } from './support/pip-session.js';

test('a private export previews only games shared under a currently proven DAO wallet', async t => {
  const store = createSqliteStore({ dbPath: ':memory:' });
  const { accountSecret, google } = pipOptions();
  const server = createServer({ store, accountSecret, google, requireAccount: true, prefixes: ['cosmos', 'neutron'], pipWriter: null, pipChat: null });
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
  assert.doesNotMatch(JSON.stringify(own), /wallet|ageGroup|account|tag|userId|humanAt|profile|nonce/);
  const otherWorlds = await (await fetch(api + '/account/worlds', { headers: { authorization: 'Bearer ' + other } })).json();
  assert.deepEqual(otherWorlds, { worlds: [] });
  assert.equal(SHAPES.accountWorlds({ worlds: [{ ...own.worlds[0], root: wallet.address }] }), false);
  assert.equal(SHAPES.accountWorlds({ worlds: [{ ...own.worlds[0], facts: { schema: 1 } }] }), false);
  await sign('leave');
  assert.equal((await download()).worldPreview, undefined);
});
