// Real HTTP, signing and storage code. Google and Firebase return the same
// synthetic subject on purpose. No external connection or persisted credentials.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from '../server/server.js';
import { openStore } from '../server/storage/index.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { createFirestoreStore } from '../server/storage/firestore.js';
import { createNicknameGate } from '../server/nickname.js';
import { readDeviceSummary } from '../server/device-summary.js';
import { MOST_PLANETS, readPlanets, withPlanet } from '../public/saved-planets.js';
import { memoryFirestore } from './support/fake-firestore.js';
import { pipOptions, pipSignIn, pipWallet } from './support/pip-session.js';
import { SHAPES } from '../public/api.js';
import { withPrefix } from '../public/bech32.js';

const board = { small: '11000000'.repeat(2).padEnd(64, '0'), big: '0'.repeat(256), guess: 'lives' };
const summary = { games: 4, wins: 3, generations: 47, badges: { mirror: 2 } };

async function fixture(t, kind, prefixes = ['cosmos', 'neutron']) {
  const local = process.env.FIRESTORE_EMULATOR_HOST;
  const store = kind === 'sqlite' ? createSqliteStore({ dbPath: ':memory:' }) :
    local && process.env.GCLOUD_PROJECT === 'demo-profile' ? await openStore({
      STORAGE: 'firestore', FIREBASE_PROJECT_ID: 'demo-profile', FIRESTORE_EMULATOR_HOST: local,
    }, { dbPath: ':memory:' }) : createFirestoreStore({ client: memoryFirestore() });
  const uid = randomUUID(), credential = randomUUID();
  const firebase = {
    config: { projectId: 'pip-the-bot-dbd88' },
    verify: async (token, { reserve }) => token === credential && reserve(uid) ? uid : null,
  };
  const { google, accountSecret } = pipOptions();
  const server = createServer({ store, google, firebase, accountSecret, prefixes,
    requireAccount: true, nicknames: createNicknameGate(), pipWriter: null, pipChat: null });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.address().port;
  const call = (path, session, method = 'GET', body, site = origin) => fetch(origin + '/api/' + path, {
    method, headers: { origin: site, 'content-type': 'application/json', ...(session ? { authorization: 'Bearer ' + session } : {}) },
    body: JSON.stringify(body),
  });
  const read = async (path, session, method, data) => {
    const res = await call(path, session, method, data);
    assert.ok(res.ok, path + ' returned ' + res.status);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    return res.json();
  };
  const login = () => read('account/firebase', null, 'POST', { adult: true, credential });
  const { session, userId } = await login();
  const other = await pipSignIn(origin + '/api', uid);
  return { store, login, session, userId, other, read, call };
}

test('self-reported scores have a closed schema with bounded counters and known world badges', () => {
  for (const change of [{ games: 0 }, { games: 51 }, { wins: 5 }, { wins: -1 }, { generations: 529 },
    { generations: 0.1 }, { games: '4' }, { badges: [] }, { badges: { mirror: 6 } }, { badges: { constructor: 1 } },
    { badges: { mirror: '1' } }, { badges: { unknown: 1 } }, { account: 'other' }, { timestamp: 0 }]) {
    assert.equal(readDeviceSummary({ ...summary, ...change }), null);
  }
  assert.deepEqual(readDeviceSummary(summary), summary);
});

test('a list of planets has room for so many, keeps the newest name and drops what it cannot read', () => {
  const full = Array.from({ length: MOST_PLANETS }, (_, n) => ({ seed: n.toString(16).padStart(16, '0') + '-0', name: 'Planet ' + n }));
  assert.equal(withPlanet(full, { seed: 'f'.repeat(16) + '-1', name: 'Tarn' }), null);
  assert.deepEqual(withPlanet(full, { ...full[3], name: 'Tarn' })?.slice(0, 2), [{ ...full[3], name: 'Tarn' }, full[0]]);
  assert.deepEqual(readPlanets([full[0], full[0], { ...full[1], more: 1 }, null, 'x', full[2]]), [full[0], full[2]]);
  assert.deepEqual(readPlanets({ 0: full[0] }), []);
});

for (const kind of ['sqlite', 'firestore']) {
  test(kind + ' blocks untrusted origins, mismatched ages and extra profile fields', async t => {
    const { call, read, session } = await fixture(t, kind);
    const path = 'account/device-summary';
    for (const [route, method] of [[path, 'GET'], [path, 'PUT'], [path, 'DELETE'], ['account/nft-profile', 'GET'], ['account/game-details', 'DELETE']]) {
      assert.equal((await call(route, null, method)).status, 401);
      for (const site of ['https://malign.me', 'https://malign.tech']) {
        assert.equal((await call(route, session, method, undefined, site)).status, 403);
      }
    }
    assert.equal((await call(path, session, 'PUT', { ...summary, ageGroup: '16-17' })).status, 403);
    for (const key of ['email', 'realName', 'accountId', 'playerTag', 'wallet', 'gamesHistory', 'phone', 'address']) {
      assert.equal((await call(path, session, 'PUT', { ...summary, [key]: 'no' })).status, 400);
    }
    assert.deepEqual(await read(path, session), { summary: null });
  });

  test(kind + ' isolates self-reported private backups by account and sign-in provider', async t => {
    const { call, read, session, other, login } = await fixture(t, kind);
    const path = 'account/device-summary';
    assert.deepEqual(await read(path, session), { summary: null });
    assert.deepEqual(await read(path, session, 'PUT', summary), { summary });
    assert.deepEqual(await read(path, (await login()).session), { summary });
    assert.deepEqual(await read(path, other), { summary: null });
    assert.deepEqual((await read('account/export', session)).deviceSummary, summary);
    assert.deepEqual((await read('account/export', other)).deviceSummary, null);
    assert.deepEqual((await read('account/profile', session)).sharedGames, 0);
    assert.deepEqual((await read('account/nft-profile', session)).worlds, []);
    assert.deepEqual((await read('leaderboard')).players, []);
    assert.equal((await read('world')).games, 0);
    assert.deepEqual((await read('mosaics')).mosaics, []);
    assert.deepEqual(await read(path, session, 'PUT', { ...summary, wins: 0 }), { summary: { ...summary, wins: 0 } });
    assert.deepEqual(await read(path, session, 'DELETE'), { summary: null });
    assert.deepEqual(await read(path, session), { summary: null });
    await read(path, session, 'PUT', summary);
    await read('players', session, 'DELETE');
    assert.deepEqual(await read(path, session), { summary: null });
    await read(path, session, 'PUT', summary);
    await read('account', session, 'DELETE');
    assert.equal((await call(path, session)).status, 401);
    assert.deepEqual(await read(path, (await login()).session), { summary: null });
  });

  test(kind + ' keeps named planets for their player alone, and forgets them with the results or the account', async t => {
    const { call, read, session, other, login } = await fixture(t, kind);
    const path = 'account/planets', tarn = { seed: '0123456789abcdef-7', name: 'Tarn' }, lipa = { seed: 'fedcba9876543210-63', name: 'Lipová Ves' };
    for (const method of ['GET', 'PUT', 'DELETE']) {
      assert.equal((await call(path, null, method)).status, 401);
      assert.equal((await call(path, session, method, undefined, 'https://malign.me')).status, 403);
    }
    assert.equal((await call(path, session, 'PUT', { ...tarn, ageGroup: '13-15' })).status, 403);
    for (const wrong of [{ ...tarn, email: 'no' }, { seed: tarn.seed }, { ...tarn, seed: 'Pip' }, { ...tarn, seed: tarn.seed + '0' }, { ...tarn, name: 'a@b.cz' }, { ...tarn, name: ' Tarn' }, { ...tarn, name: 'x'.repeat(25) }, { ...tarn, name: 'fuck' }]) {
      assert.equal((await call(path, session, 'PUT', wrong)).status, 400, JSON.stringify(wrong));
    }
    assert.deepEqual(await read(path, session), { planets: [] });
    assert.deepEqual(await read(path, session, 'PUT', tarn), { planets: [tarn] });
    assert.deepEqual(await read(path, session, 'PUT', lipa), { planets: [lipa, tarn] });
    assert.deepEqual(await read(path, (await login()).session, 'PUT', { ...tarn, name: 'Bor' }), { planets: [{ ...tarn, name: 'Bor' }, lipa] }, 'a new name for the same planet');
    assert.equal(SHAPES.planets(await read(path, session)), true);
    assert.deepEqual(await read(path, other), { planets: [] });
    assert.equal((await read('account/export', session)).planets.length, 2);
    assert.deepEqual(await read(path + '?seed=' + lipa.seed, session, 'DELETE'), { planets: [{ ...tarn, name: 'Bor' }] });
    await read('players', session, 'DELETE');
    assert.deepEqual(await read(path, session), { planets: [] });
    await read(path, session, 'PUT', tarn);
    await read('account', session, 'DELETE');
    assert.deepEqual(await read(path, (await login()).session), { planets: [] });
  });

  test(kind + ' separates signed DAO membership, approved alias, world draft and historic withdrawal', async t => {
    const { call, read, session, other, userId, store } = await fixture(t, kind);
    const wallet = pipWallet(), address = withPrefix(wallet.address, 'cosmos');
    const member = 'dao/profiles/' + address;
    async function join(who) {
      const { nonce, message } = await read('dao/challenge', who, 'POST', { address: wallet.address, action: 'join' });
      return call('dao/profiles/' + wallet.address, who, 'PUT', { nonce, publicKey: wallet.publicKey, signature: wallet.sign(message) });
    }
    assert.equal((await join(session)).status, 201);
    assert.equal((await join(other)).status, 409);
    const membership = await read(member);
    assert.equal(membership.name, null);
    const { token, name } = await read('nickname/check', session, 'POST', { name: 'FrostComet' });
    assert.ok(token);
    const details = { public: true, name, nameToken: token, wallet: address, linkWallet: true,
      answers: { value: 'peace', ageGroup: '45-64' } };
    const game = await read('mosaics', session, 'POST', { ...board, ...details });
    assert.equal(game.name, name);
    assert.equal(game.crypto, true);
    assert.equal(game.userId, userId);
    const second = await read('mosaics', other, 'POST', { ...board, ...details });
    assert.equal(second.crypto, false);
    const publicGame = await read('mosaics/' + game.id);
    assert.ok(!JSON.stringify(publicGame).includes(address));
    assert.doesNotMatch(JSON.stringify(publicGame), /wallet|ageGroup|answers|phone|value|email|profileVersion|badges/);
    const nft = await read('account/nft-profile', session);
    assert.equal(SHAPES.nftProfile(nft), true);
    assert.equal(SHAPES.gamingProfile(await read('account/profile', session)), true);
    assert.equal(nft.format, 'violet-night-nft-profile/v1');
    assert.equal(nft.minted, false);
    assert.equal(nft.network, 'off-chain');
    assert.deepEqual(nft.worlds.map(w => w.id), [game.id]);
    assert.deepEqual(nft.worlds[0].metadata.history, [game.proof]);
    assert.equal(nft.worlds[0].measurements.ending, 'still');
    for (const secret of [wallet.address, address, name, userId, game.createdAt, token, 'ageGroup', 'answer', 'email', 'account', 'session', 'userId']) {
      assert.ok(!JSON.stringify(nft).includes(secret), 'unexpected field in wallet draft');
    }
    assert.deepEqual((await read('account/nft-profile', other)).worlds, []);
    await read('account/device-summary', session, 'PUT', summary);
    const path = 'account/game-details';
    assert.deepEqual(await read(path + '?userId=' + second.userId, session, 'DELETE'), { changed: 1 });
    assert.deepEqual(await read(path, session, 'DELETE'), { changed: 0 });
    assert.deepEqual(await read(member), membership);
    assert.deepEqual((await read('account/nft-profile', session)).worlds, []);
    assert.deepEqual((await read('account/device-summary', session)).summary, summary);
    const scrubbed = await read('mosaics/' + game.id);
    assert.deepEqual(scrubbed, { ...publicGame, userId: null, crypto: false, name: null });
    assert.equal((await read('mosaics/' + second.id)).name, name);
    const after = await read('account/export', session);
    assert.equal(after.gamingProfile.sharedGames, 1);
    assert.equal(after.gamingProfile.crypto.linkedGames, 0);
    assert.ok(after.games.every(g => g.name === null && g.value === null && g.ageGroup === null && g.wallet === null));
    const owner = (await read('leaderboard')).players.find(p => p.handle.endsWith('_' + userId));
    assert.equal(owner.named, false);
    assert.ok(!owner.handle.includes(name));
    await read('players', session, 'DELETE');
    assert.equal((await read('mosaics', session, 'POST', { ...board, ...details })).userId, userId);
  });
}

async function walletAction(f, wallet, action) {
  const { address, sign, publicKey } = wallet;
  const { nonce, message } = await f.read('dao/challenge', f.session, 'POST', { address, action });
  return f.call('dao/profiles/' + address, f.session, action === 'join' ? 'PUT' : 'DELETE', { nonce, publicKey, signature: sign(message) });
}

test('a failed wallet cleanup must finish before rejoining, even with one non-Cosmos signing prefix', async t => {
  const f = await fixture(t, 'sqlite', ['neutron']);
  const wallet = pipWallet(), canonical = withPrefix(wallet.address, 'cosmos');
  assert.equal((await walletAction(f, wallet, 'join')).status, 201);
  assert.deepEqual((await f.read('dao/export')).profiles.map(p => p.address), [canonical]);
  assert.deepEqual((await f.read('dao/export?format=cw4&prefix=neutron')).members, [{ addr: wallet.address, weight: 1 }]);
  const game = await f.read('mosaics', f.session, 'POST', { ...board, wallet: wallet.address, linkWallet: true });
  assert.equal(game.crypto, true);
  const forget = f.store.forgetWallet;
  f.store.forgetWallet = async () => { throw new Error('Simulate interruption.'); };
  assert.equal((await walletAction(f, wallet, 'leave')).status, 500);
  assert.deepEqual((await f.read('account/nft-profile', f.session)).worlds, []);
  f.store.forgetWallet = forget;
  assert.equal((await walletAction(f, wallet, 'join')).status, 201);
  assert.deepEqual((await f.read('account/nft-profile', f.session)).worlds, []);
  assert.equal((await f.store.getGame(game.id)).wallet, null);
  assert.equal((await f.read('account/profile', f.session)).crypto.linkedGames, 0);
});

test('erasing a legacy account leaves another owner’s signed wallet and games intact', async t => {
  const f = await fixture(t, 'sqlite');
  const wallet = pipWallet(), address = withPrefix(wallet.address, 'cosmos');
  assert.equal((await walletAction(f, wallet, 'join')).status, 201);
  const owned = await f.read('mosaics', f.session, 'POST', { ...board, wallet: address, linkWallet: true });
  const { accountId } = await f.store.getSession(createHash('sha256').update(f.other).digest('hex'));
  const other = await f.store.getAccount(accountId);
  await f.store.saveAccount({ ...other, wallet: address }, 'wallet');
  assert.equal((await f.read('account', f.other, 'DELETE')).dao, false);
  assert.equal((await f.read('dao/profiles/' + address)).address, address);
  assert.equal((await f.store.getGame(owned.id)).wallet, address);
  assert.equal((await f.read('account', f.session, 'DELETE')).dao, true);
});
