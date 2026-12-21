// Real HTTP and hashed sessions. All accounts, wallet keys and both databases
// are transient. No browser extension, identity service or public host is used.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { request } from 'node:http';
import { createAccounts } from '../server/auth.js';
import { gameProof } from '../server/dao.js';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { withPrefix } from '../public/bech32.js';
import { pipWallet } from './support/pip-session.js';

const host = 'gameoflife.digital', origin = 'https://' + host;
const day = 86_400_000, genesis = Date.parse('2026-03-01T10:00:00.000Z');
const view = { adult: true, type: 'view' };
const join = { adult: true, type: 'join-community' };
const leave = { adult: true, type: 'leave-community' };
const propose = { adult: true, type: 'propose', topic: 'music', reason: 'culture' };

async function fixture(t, { rehearsal, founder = false, configured = true } = {}) {
  const store = createSqliteStore({ dbPath: ':memory:' });
  const accountSecret = randomBytes(32).toString('hex');
  let at = genesis + 45 * day;
  const now = () => new Date(at);
  const sessions = createAccounts({ store, secret: accountSecret, now });
  const authorId = randomBytes(12).toString('hex');
  const binding = createHmac('sha256', accountSecret).update('civic/v1/author/' + authorId).digest('hex');
  const server = createServer({ store, accountSecret: configured ? accountSecret : '', now, requireAccount: true, pipWriter: null, pipChat: null,
    chamberGenesis: genesis, ...(rehearsal === undefined ? {} : { chamberRehearsal: rehearsal }),
    ...(founder ? { chamberAuthor: binding } : {}) });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const local = { hostname: '127.0.0.1', port: server.address().port };

  async function player({ author = false, days = null, mfa = 'firebase' } = {}) {
    const id = author ? authorId : randomBytes(12).toString('hex');
    const subHash = sessions.subHash(mfa + ':' + id);
    const createdAt = new Date(genesis).toISOString();
    const tag = randomBytes(8).toString('hex');
    const userId = await store.reserveUserId(createdAt);
    await store.bindUserId(userId, tag);
    const record = { id, tag, userId, subHash, mfa, createdAt, lastAt: createdAt, human: 'unverified', humanAt: null };
    await store.saveAccount(record);
    let address = null;
    if (days !== null) {
      // DAO signature and canonical prefix handling are tested in dao-standing.
      // Seed the resulting profile, account link and historical signed shares.
      const wallet = pipWallet();
      address = withPrefix(wallet.address, 'cosmos');
      await store.saveProfile({ address, publicKey: wallet.publicKey, name: null,
        joinedAt: createdAt, handle: author ? 'Wise Owl 07' : 'Sunny Dolphin 08' });
      await store.saveAccount({ ...record, wallet: address }, 'wallet');
      for (let n = 1; n <= days; n++) {
        const g = { id: 'L-' + randomBytes(6).toString('hex'), tag, userId, createdAt: new Date(genesis + n * day).toISOString(),
          wallet: address, crypto: true, guess: 'lives', alive: true, right: true, generations: 1,
          small: '11000000'.repeat(2) + '0'.repeat(48), big: '0'.repeat(256), levels: '0'.repeat(1024), size: 32, level: 0,
          deleteHash: randomBytes(32).toString('hex'), team: null, ageGroup: null, value: null, isPublic: false, publicName: null };
        await store.saveGame({ ...g, proof: gameProof(g) }, id);
      }
    }
    const { token, expiresAt } = await sessions.startSession(id);
    return { token, expiresAt, id, subHash, tag, address, userId };
  }

  function call(body = view, who = null, { method = 'POST', path = '/api/chamber', headers: extra } = {}) {
    const bytes = method === 'POST' ? JSON.stringify(body) : undefined;
    const headers = { host, origin, 'content-type': 'application/json', ...extra };
    if (who) headers.authorization = 'Bearer ' + who.token;
    if (!headers.origin) delete headers.origin;
    if (bytes) headers['content-length'] = Buffer.byteLength(bytes);
    return new Promise((resolve, reject) => {
      const req = request({ ...local, method, path, headers }, async res => {
        let data = '';
        for await (const chunk of res) data += chunk;
        resolve({ status: res.statusCode, body: data ? JSON.parse(data) : null, headers: res.headers });
      });
      req.once('error', reject);
      req.end(bytes);
    });
  }
  async function desk(body, who) {
    const response = await call(body, who);
    assert.equal(response.status, 200);
    assert.equal(response.headers['cache-control'], 'no-store');
    return response.body;
  }
  return { player, call, desk, store, sessions, binding, clock: ms => { at = ms; } };
}

function denied(response) {
  assert.ok(response.status >= 400 && response.status < 500, 'expected a client refusal, got ' + response.status);
  assert.equal(response.body?.me, undefined);
}

test('chamber views require an explicit adult POST on a trusted host and reject forged authority', async t => {
  const { call, desk, player } = await fixture(t, { rehearsal: true });
  const a = await player();
  const guest = await desk(view);
  assert.equal(guest.me, null);
  assert.equal(guest.genesis, genesis);
  assert.deepEqual(guest.motions, []);
  for (const body of [join, leave, propose, { adult: true, type: 'ballot', ref: 'made-up', choice: 'yes' }]) {
    assert.equal((await call(body)).status, 401);
  }
  for (const body of [{ type: 'view' }, { ...view, adult: false }, { ...view, ageGroup: '16-17' },
    { ...view, wallet: 'claim' }, { ...join, author: true }, { ...join, accountId: a.id },
    { ...propose, canVote: true }, [], null]) denied(await call(body, a));
  for (const method of ['GET', 'DELETE', 'PUT']) assert.equal((await call(view, a, { method })).status, 405);
  assert.equal((await call(view, a, { path: '/api/chamber?adult=true' })).status, 404);
  assert.equal((await call(view, a, { headers: { 'content-type': 'text/plain' } })).status, 415);
  for (const other of ['malign.me', 'malign.tech', 'shop.malign.me', 'shop.malign.tech', 'malign.io', 'shop.' + host]) {
    const external = 'https://' + other;
    for (const path of ['/chamber.html','/chamber.js','/chamber-auth.js']) {
      const response = await call(view, null, { method:'GET',path,headers:{host:other, origin:external} });
      assert.equal(response.status,404);
    }
    for (const headers of [{ origin: external }, { host: other, origin: external }]) {
      assert.equal((await call(join, a, { headers })).status, 403);
    }
  }
  for (const headers of [{ origin: null }, { origin: 'null' }, { 'sec-fetch-site': 'cross-site' }]) {
    assert.equal((await call(view, a, { headers })).status, 403);
  }
  const own = await desk(view, a);
  assert.equal(own.me.community, false);
  assert.equal(own.me.author, false);
  assert.equal(own.me.member, null);
  assert.deepEqual(own.motions, []);
});

test('community membership is opt-in per account and grants no DAO or author powers', async t => {
  const { player, call, desk } = await fixture(t, { rehearsal: true });
  const a = await player(), b = await player({ mfa: 'metamask' });
  const follow = { adult: true, type: 'follow', seat: 'music' };
  denied(await call(follow, a));
  assert.equal((await desk(view, a)).me.community, false);
  const joined = await desk(join, a);
  assert.equal(joined.me.community, true);
  assert.equal(joined.me.address, null);
  assert.equal(joined.me.member, null);
  denied(await call({ ...follow, seat:'founder' }, a));
  denied(await call({ ...follow, person:b.id }, a));
  assert.deepEqual((await desk(follow,a)).me.following,['music']);
  assert.deepEqual((await desk(follow,a)).me.following,['music']);
  assert.deepEqual((await desk(view,b)).me.following,[]);
  assert.deepEqual((await desk({ ...follow, type:'unfollow' },a)).me.following,[]);
  assert.deepEqual((await desk(follow,a)).me.following,['music']);
  assert.equal((await desk(join, a)).me.community, true);
  assert.equal((await desk(view, b)).me.community, false);
  assert.equal((await desk(view)).me, null);
  denied(await call(propose, a));
  assert.equal((await desk(leave, a)).me.community, false);
  assert.deepEqual((await desk(view,a)).me.following,[]);
  assert.equal((await desk(view, a)).me.community, false);
  assert.deepEqual((await desk(view)).motions, []);
});

test('rehearsal is off by default even for the bound founder with seven days of play', async t => {
  const { player, desk, call, binding } = await fixture(t, { founder: true });
  const a = await player({ author: true, days: 7 });
  const own = await desk(view, a);
  assert.equal(own.rehearsal, false);
  assert.equal(own.me.binding, binding);
  assert.equal(own.me.author, true);
  assert.equal(own.me.member.canVote, true);
  denied(await call(propose, a));
  assert.deepEqual((await desk(view)).motions, []);
});

test('only a bound founder speaks for that seat, and one mature wallet casts one public ballot in time', async t => {
  const { player, desk, call, clock, sessions, store } = await fixture(t, { founder: true, rehearsal: true });
  const a = await player({ author: true, days: 7 }), b = await player({ days: 6, mfa: 'metamask' });
  assert.equal((await desk(view, b)).me.author, false);
  assert.equal((await desk(view, b)).me.member.canVote, false);
  const proposed = await desk(propose, a);
  const [motion] = proposed.motions;
  assert.equal(motion.stage, 'deliberation');
  assert.equal(motion.proposer, proposed.me.member.handle);
  assert.equal((await call(propose, a)).status, 409);
  const position = { adult: true, type: 'position', ref: motion.ref, choice: 'for', reason: 'culture' };
  const ballot = { adult: true, type: 'ballot', ref: motion.ref, choice: 'yes' };
  assert.equal((await call(position, b)).status, 409);
  assert.equal((await call({ ...position, seat: 'founder' }, b)).status, 409);
  assert.equal((await desk(position, a)).motions[0].position, true);
  assert.equal((await call(position, a)).status, 409);
  clock(motion.opens - 1);
  assert.equal((await call(ballot, a)).status, 409);
  clock(motion.opens);
  assert.equal((await call(ballot, b)).status, 409);
  assert.equal((await call({ ...ballot, playDays: 7 }, b)).status, 409);
  const voted = await desk(ballot, a);
  assert.equal(voted.motions[0].voted, true);
  const anotherSession = await sessions.startSession(a.id);
  assert.equal((await call({ ...ballot, choice: 'no' }, anotherSession)).status, 409);
  const guest = await desk(view);
  assert.equal(guest.me, null);
  const [shown] = guest.motions;
  assert.equal(shown.position, false);
  assert.equal(shown.voted, false);
  assert.deepEqual(shown.ballots, [{ handle: motion.proposer, choice: 'yes' }]);
  assert.deepEqual(shown.opinions, [{ seat: 'founder', handle: motion.proposer, position: 'for', reason: 'culture' }]);
  const publicJson = JSON.stringify(guest);
  for (const p of [a, b]) {
    const profile = await store.getProfile(p.address);
    for (const hidden of [p.address, profile.publicKey, p.token, p.id, p.userId, p.tag, p.subHash, proposed.me.binding]) {
      assert.equal(publicJson.includes(hidden), false);
    }
  }
  assert.doesNotMatch(publicJson, /"(?:binding|wallet|address|actor|owner|subHash|publicKey|token|userId|tag|accountId)":/);
  clock(motion.closes);
  assert.equal((await call(ballot, anotherSession)).status, 409);
  assert.equal((await desk(view)).motions[0].stage, 'counted');
});

test('unsupported, revoked and expired sessions cannot view private state or act', async t => {
  const { player, desk, call, clock } = await fixture(t, { rehearsal: true });
  for (const mfa of ['google', 'password']) {
    const unsupported = await player({ mfa });
    assert.equal((await call(view, unsupported)).status, 401);
    assert.equal((await call(join, unsupported)).status, 401);
  }
  const a = await player(), b = await player({ mfa: 'metamask' });
  assert.equal((await desk(join, a)).me.community, true);
  assert.equal((await call(undefined, a, { method: 'DELETE', path: '/api/session' })).status, 204);
  assert.equal((await call(view, a)).status, 401);
  assert.equal((await call(leave, a)).status, 401);
  assert.equal((await desk(join, b)).me.community, true);
  clock(Date.parse(b.expiresAt) + 1);
  assert.equal((await call(view, b)).status, 401);
  assert.equal((await call(leave, b)).status, 401);
  assert.equal((await desk(view)).me, null);
});

test('logout while membership is being read cancels the pending proposal', async t => {
  const { player, call, desk, store } = await fixture(t, { founder: true, rehearsal: true });
  const author = await player({ author: true, days: 7 });
  const read = store.memberStanding.bind(store);
  const started = Promise.withResolvers(), resume = Promise.withResolvers();
  store.memberStanding = async (...args) => {
    const result = await read(...args);
    started.resolve();
    await resume.promise;
    return result;
  };
  const pending = call(propose, author);
  try {
    await Promise.race([started.promise, pending.then(() => assert.fail('proposal skipped the standing check'))]);
    assert.equal((await call(undefined, author, { method: 'DELETE', path: '/api/session' })).status, 204);
  } finally { resume.resolve(); }
  assert.equal((await pending).status, 401);
  assert.deepEqual((await desk(view)).motions, []);
});

test('without the lasting account secret the desk stays unavailable', async t => {
  const { call } = await fixture(t, { rehearsal: true, configured: false });
  assert.equal((await call(view)).status, 503);
});

test('a member proposal starts as an initiative and each verified wallet can sign it only once', async t => {
  const { player, call, desk, sessions, store } = await fixture(t, { rehearsal: true });
  const a = await player({ days: 7 }), b = await player({ days: 7, mfa: 'metamask' });
  const [motion] = (await desk(propose, a)).motions;
  assert.equal(motion.stage, 'initiative');
  assert.equal(motion.signed, true);
  assert.equal(motion.signatures, 1);
  const support = { type: 'support', adult: true, ref: motion.ref };
  assert.equal((await call(support, a)).status, 409);
  const [signed] = (await desk(support, b)).motions;
  assert.equal(signed.signatures, 2);
  assert.equal((await call(support, await sessions.startSession(b.id))).status, 409);
  assert.equal((await desk(view)).motions[0].signed, false);
  // Two sign-in methods linked to a single wallet must not double its standing.
  const second = await player();
  await store.saveAccount({ ...await store.getAccount(second.id), wallet: b.address }, 'wallet');
  for (const who of [b, second]) {
    assert.equal((await desk(view, who)).me.member, null);
    assert.equal((await call({ ...propose, topic: 'reports' }, who)).status, 409);
  }
  assert.equal((await desk(view)).motions.length, 1);
});
