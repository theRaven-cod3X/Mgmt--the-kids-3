import test from 'node:test';
import assert from 'node:assert/strict';
import { api, SHAPES } from '../public/api.js';
import { withPrefix } from '../public/bech32.js';
import { RULES } from '../public/governance.js';
import { dayProof } from '../server/dao.js';
import { membershipProgress } from '../server/dao-membership.js';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { createFirestoreStore } from '../server/storage/firestore.js';
import { memoryFirestore } from './support/fake-firestore.js';
import { pipOptions, pipPost, pipSignIn, pipWallet } from './support/pip-session.js';

const start = Date.parse('2026-01-02T23:59:59.000Z'), day = 86_400_000;
const path = '/dao/membership';
const drawings = { small: '11000000'.repeat(2) + '0'.repeat(48), big: '0'.repeat(256), guess: 'lives' };

async function fixture(t, backend, requireAccount = true) {
  const store = backend === 'SQLite' ? createSqliteStore({ dbPath: ':memory:' }) : createFirestoreStore({ client: memoryFirestore() });
  let time = start;
  const { google, accountSecret } = pipOptions();
  const server = createServer({ store, google, accountSecret, requireAccount, now: () => new Date(time),
    prefixes: ['cosmos', 'neutron'], pipWriter: null, pipChat: null });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const wallet = pipWallet(), address = withPrefix(wallet.address, 'cosmos');
  const subject = 'fixture';
  const session = await pipSignIn(base, subject);
  const read = (token = session) => pipPost(base, path, { adult: true, address }, token);
  const change = async action => {
    const challenge = await pipPost(base, '/dao/challenge', { address: wallet.address, action }, session);
    assert.equal(challenge.status, 200);
    const { nonce, message } = await challenge.json();
    const res = await fetch(base + '/dao/profiles/' + wallet.address, {
      method: action === 'join' ? 'PUT' : 'DELETE', headers: { authorization: 'Bearer ' + session, origin: new URL(base).origin },
      body: JSON.stringify({ nonce, publicKey: wallet.publicKey, signature: wallet.sign(message) }),
    });
    assert.ok(res.ok, action + ' ' + res.status);
  };
  const share = async (claimed = address, token = session) => {
    const res = await pipPost(base, '/mosaics', { ...drawings, wallet: claimed }, token);
    assert.equal(res.status, 201);
    return res.json();
  };
  return { base, session, subject, store, address, read, change, share, advance: ms => { time += ms; } };
}

for (const backend of ['SQLite', 'Firestore']) {
  test(backend + ' counts only this signed account’s linked UTC days, including after erasure and rejoining', async t => {
    const { read, share, change, advance, base, address } = await fixture(t, backend);
    assert.equal((await read()).status, 403);
    await change('join');
    const other = await pipSignIn(base);
    assert.equal((await read(other)).status, 403);
    const check = async (days, playDays) => {
      const res = await read();
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('cache-control'), 'no-store');
      assert.deepEqual(await res.json(), { days, playDays });
    };
    await check(0, 0);
    await share();
    await share();
    await check(0, 1);
    advance(1000); // UTC midnight, well before a full membership day.
    await share(null);
    await share(address, other);
    await share(pipWallet().address);
    await check(0, 1);
    const next = await share();
    await check(0, 2);
    const erase = await fetch(base + '/mosaics/' + next.id, { method: 'DELETE', headers: { 'x-delete-token': next.deleteToken } });
    assert.equal(erase.status, 204);
    await check(0, 1);
    advance(day);
    await check(1, 1);
    await change('leave');
    assert.equal((await read()).status, 403);
    await change('join');
    await check(0, 0);
  });

  test(backend + ' caps progress and requires a fresh session after expiry', async t => {
    const { read, share, change, advance, base, subject } = await fixture(t, backend);
    await change('join');
    for (let i = 0; i <= RULES.maturityPlayDays; i++) { await share(); advance(day); }
    advance(RULES.maturityDays * day);
    assert.equal((await read()).status, 401); // original session expired
    const res = await read(await pipSignIn(base, subject));
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { days: RULES.maturityDays, playDays: RULES.maturityPlayDays });
  });
}

test('the private DAO read requires the adult game, declaration, session and exact canonical link', async t => {
  const { base, session, address, change, store, read } = await fixture(t, 'SQLite');
  await change('join');
  const input = { adult: true, address };
  const readGames = t.mock.method(store, 'gamesOf');
  assert.equal((await fetch(base + path)).status, 404);
  assert.equal((await read(null)).status, 401);
  for (const origin of ['https://malign.me', 'https://malign.tech']) {
    assert.equal((await pipPost(base, path, input, session, origin)).status, 403);
  }
  for (const body of [{ address }, { ...input, adult: false }, { ...input, gate: 'kids' }]) {
    assert.equal((await pipPost(base, path, body, session)).status, 403);
  }
  for (const body of [{ adult: true }, { ...input, address: withPrefix(address, 'neutron') }, { ...input, tag: 'other' }]) {
    assert.equal((await pipPost(base, path, body, session)).status, 400);
  }
  assert.equal((await pipPost(base, path + '?from=0', input, session)).status, 400);
  assert.equal((await pipPost(base, path, { ...input, address: withPrefix(pipWallet().address, 'cosmos') }, session)).status, 403);
  assert.equal(readGames.mock.callCount(), 0);
  const anonymous = await fixture(t, 'SQLite', false);
  await anonymous.change('join');
  assert.equal((await anonymous.read()).status, 403);
});

test('leaving during the game read discards the pending response', async t => {
  const { store, read, change, share } = await fixture(t, 'SQLite');
  await change('join');
  await share();
  const games = store.gamesOf;
  t.mock.method(store, 'gamesOf', async (...args) => {
    const rows = await games(...args);
    await change('leave');
    return rows;
  });
  assert.equal((await read()).status, 403);
});

test('one indexed page, exact join instant, no uncertain or legacy totals and no stale session', async () => {
  const owner = { id: 'one', tag: 'a'.repeat(16), userId: '0_000001', wallet: 'linked' };
  const profile = { address: owner.wallet, joinedAt: new Date(start).toISOString(), publicKey: 'fixture' };
  const game = { ...drawings, id: 'L-AAAAAA', tag: owner.tag, userId: owner.userId, wallet: owner.wallet,
    profileVersion: 1, ageGroup: null, crypto: true, createdAt: profile.joinedAt, alive: true, generations: 1 };
  game.proof = dayProof(game);
  const read = async (rows, current = async () => owner) => {
    let queries = 0;
    const summary = await membershipProgress({ getProfile: async () => profile,
      gamesOf: async (tag, limit) => {
        assert.equal(tag, owner.tag);
        assert.ok(limit > 0 && limit <= 100);
        queries++;
        return rows.slice(0, limit);
      } }, owner, start + 40 * day, current);
    assert.equal(queries, 1);
    return summary?.playDays;
  };
  for (const change of [{ createdAt: new Date(start - 1).toISOString() }, { tag: 'other' }, { userId: '0_000002' }, { wallet: 'other' }]) {
    assert.equal(await read([{ ...game, ...change }]), 0);
  }
  for (const change of [{ profileVersion: undefined }, { proof: 'broken' }, { ageGroup: '16-17' }, { createdAt: 'bad' }]) {
    assert.equal(await read([{ ...game, ...change }]), null);
  }
  assert.equal(await read(Array(101).fill(game)), null);
  assert.equal(await read([game], async () => undefined), undefined);
  assert.equal(await read([game], async () => ({ ...owner, wallet: null })), undefined);
});

test('the browser accepts only capped counters, follows no redirects and cancels private reads', async t => {
  const valid = { days: 0, playDays: 2 };
  for (const change of [{ vote: false }, { wallet: 'other' }, { days: 31 }, { days: -1 }, { days: 0.1 },
    { playDays: 3 }, { playDays: -1 }, { playDays: '0' }, { days: 30, playDays: 8 }]) {
    assert.equal(SHAPES.daoMembership({ ...valid, ...change }), false);
  }
  assert.ok(SHAPES.daoMembership({ days: 4, playDays: null }));
  let pending = false;
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.ok(url.endsWith(path));
    assert.equal(opts.method, 'POST');
    assert.equal(opts.cache, 'no-store');
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.referrerPolicy, 'no-referrer');
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.headers.authorization, 'Bearer fixture');
    assert.deepEqual(JSON.parse(opts.body), { adult: true, address: 'linked' });
    if (!pending) return Response.json(valid);
    return new Promise((_, reject) => opts.signal.addEventListener('abort', () => reject(opts.signal.reason)));
  });
  assert.deepEqual(await api.daoMembership('fixture', 'linked'), valid);
  const controller = new AbortController();
  pending = true;
  const response = api.daoMembership('fixture', 'linked', controller.signal);
  controller.abort();
  await assert.rejects(response, { name: 'AbortError' });
});
