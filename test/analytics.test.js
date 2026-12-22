// Office analytics include counts, published DAO wallets and addresses that opted into public badges.
// Small positive counts about people stay hidden. The owner alone can open the private directory and export.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { addressOf, personalHash, publicKeyFor, signHash } from '../server/eth.js';
import { buildAnalytics, shown } from '../server/analytics.js';
import { createOffice } from '../server/office.js';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { encode } from '../public/bech32.js';
import { GENESIS, genesisPools, teamOpened } from '../public/economy.js';

function ethWallet() {
  const key = randomBytes(32);
  const address = addressOf(publicKeyFor(key));
  return { address, sign: (/** @type {string} */ message) => '0x' + signHash(personalHash(message), key).toString('hex') };
}

/** @param {Record<string, unknown>} options */
async function officeServer(options) {
  const store = createSqliteStore({ dbPath: ':memory:' });
  const server = createServer({ store, pipWriter: null, pipChat: null, nicknames: undefined, ...options });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(null)));
  const base = `http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}/api`;
  const call = async (/** @type {string} */ method, /** @type {string} */ p, /** @type {unknown} */ body = undefined, /** @type {string} */ token = '') => {
    const r = await fetch(base + p, { method, headers: token ? { authorization: `Bearer ${token}` } : {}, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text();
    return { status: r.status, body: text ? JSON.parse(text) : null };
  };
  const signIn = async (/** @type {{ address: string, sign: (m: string) => string }} */ w) => {
    const c = (await call('POST', '/office/challenge', { address: w.address })).body;
    return call('POST', '/office/session', { nonce: c.nonce, signature: w.sign(c.message) });
  };
  return { store, call, signIn, close: () => new Promise((resolve) => server.close(() => resolve(null))) };
}

test('shown(): nothing and five or more are shown; one to four are hidden', () => {
  assert.equal(shown(0, 5), 0);
  assert.equal(shown(1, 5), null);
  assert.equal(shown(4, 5), null);
  assert.equal(shown(5, 5), 5);
  assert.equal(shown(120, 5), 120);
});

test('analytics: worlds as they are, people only from five up, the dukát from the model, nothing stored', async () => {
  const store = createSqliteStore({ dbPath: ':memory:' });
  const office = createOffice({ dbPath: ':memory:', now: () => new Date('2028-04-25T00:00:00Z') });
  for (let i = 0; i < 3; i++) await store.saveProfile({ address: `cosmos1member${i}`, handle: `Owl ${i}`, name: null, publicKey: 'x', joinedAt: '2027-05-01T00:00:00.000Z' });
  for (let i = 0; i < 6; i++) await store.saveProfile({ address: `cosmos1later${i}`, handle: `Fox ${i}`, name: null, publicKey: 'x', joinedAt: '2027-06-02T00:00:00.000Z' });
  const a = await buildAnalytics({ store, office, tagCounts: async () => ({ member: 9, funder: 2, founder: 0 }), shownBadges: ['cosmos1member0'], minGroup: 5,
    now: new Date('2028-04-25T00:00:00Z'), days: 7 });
  assert.equal(a.format, 'violent-night-analytics/v1');
  assert.equal(a.dao.members, 9);
  assert.deepEqual(a.dao.joinedByMonth, [{ month: '2027-05', members: null }, { month: '2027-06', members: 6 }], 'three who joined in May cannot be picked out');
  assert.deepEqual(a.dao.tags, { member: 9, funder: null, founder: 0 });
  assert.deepEqual(a.dao.badgesShown, ['cosmos1member0']);
  assert.equal(a.game.ledger.length, 7);
  assert.equal(a.token.supplyAtGenesis, GENESIS.supply.toString());
  // A year into the founding term the seed and a third of the rest are open, and the remainder is still locked.
  const opened = BigInt(a.token.team.opened), share = genesisPools().team;
  assert.equal(opened, teamOpened(Date.parse('2028-04-25T00:00:00Z')));
  assert.equal(BigInt(a.token.team.locked) + opened, share);
  assert.ok(opened > share * 49n / 100n && opened < share * 51n / 100n);
  assert.equal(a.token.team.opens, '2026-12-25T00:00:00.000Z');
  assert.equal(a.chain.enabled, false);
  assert.equal(a.token.onChain, false);
  // No handle or network address. Only the opted-in holder's wallet appears here.
  const text = JSON.stringify(a);
  assert.doesNotMatch(text, /Owl|Fox|cosmos1later|cosmos1member[12]/);
  assert.doesNotMatch(text, /\b\d{1,3}(\.\d{1,3}){3}\b/);
  office.close();
});

test('office viewers can read analytics and manage their own session and badges', async () => {
  const owner = ethWallet(), viewer = ethWallet(), stranger = ethWallet();
  const t = await officeServer({ owners: [owner.address], viewers: [viewer.address], officeDomain: 'gameoflife.digital' });
  try {
    assert.equal((await t.call('GET', '/office/analytics')).status, 401);
    const o = (await t.signIn(owner)).body;
    const v = (await t.signIn(viewer)).body;
    assert.equal(o.role, 'owner');
    assert.equal(v.role, 'viewer');
    assert.equal((await t.signIn(stranger)).status, 403);
    const mine = await t.call('GET', '/office/analytics?days=3', undefined, o.token);
    assert.equal(mine.status, 200);
    assert.equal(mine.body.game.ledger.length, 3);
    const theirs = await t.call('GET', '/office/analytics', undefined, v.token);
    assert.equal(theirs.status, 200);
    assert.equal(theirs.body.game.ledger.length, 30);
    assert.equal((await t.call('GET', '/office/analytics?days=9999', undefined, v.token)).body.game.ledger.length, 90, 'at most 90 days');
    // Viewer access excludes the private directory, detailed calls, grants and exports.
    for (const p of ['/office/money', '/office/calls', '/office/wallets', '/office/postcards', '/office/export', '/office/mints']) {
      assert.equal((await t.call('GET', p, undefined, v.token)).status, 403, p);
    }
    assert.equal((await t.call('PUT', `/office/wallets/${stranger.address}/tags/funder`, {}, v.token)).status, 403);
    assert.equal((await t.call('GET', '/office/me', undefined, v.token)).body.role, 'viewer');
    assert.equal((await t.call('PUT', '/office/badges', { show: true }, v.token)).status, 200);
    assert.equal((await t.call('GET', '/office/me', undefined, v.token)).body.badgesPublic, true);
    assert.equal((await t.call('DELETE', '/office/session', undefined, v.token)).status, 204);
    assert.equal((await t.call('GET', '/office/analytics', undefined, v.token)).status, 401);
    assert.equal((await t.call('GET', '/office/analytics/summary', undefined, v.token)).status, 401);
  } finally { await t.close(); }
});

test('the office summary gives only game and protected member counts to the owner and viewer', async () => {
  const owner = ethWallet(), viewer = ethWallet(), funder = ethWallet();
  const t = await officeServer({ owners: [owner.address], viewers: [viewer.address], officeDomain: 'gameoflife.digital', minGroup: 2 });
  const path = '/office/analytics/summary';
  try {
    assert.equal((await t.call('GET', path)).status, 401);
    const o = (await t.signIn(owner)).body, v = (await t.signIn(viewer)).body;
    const totals = async (/** @type {number} */ games, /** @type {number | null} */ members) => {
      for (const token of [o.token, v.token]) {
        assert.deepEqual(await t.call('GET', path, undefined, token), { status: 200, body: { games, members } });
      }
    };
    await totals(0, 0);
    const game = { small: '11000000'.repeat(2) + '0'.repeat(48), big: '0'.repeat(256), guess: 'lives' };
    assert.equal((await t.call('POST', '/mosaics', game)).status, 201);
    const profile = (/** @type {number} */ i) => ({ address: encode('cosmos', Array(32).fill(i)), handle: `Owl ${i}`, name: null, publicKey: 'x', joinedAt: '2027-05-01T00:00:00.000Z' });
    const first = profile(1);
    await t.store.saveProfile(first);
    await totals(1, null);
    assert.deepEqual((await t.call('GET', path + '?days=1&minGroup=1', undefined, v.token)).body, { games: 1, members: null });
    await t.store.saveProfile(profile(2));
    await totals(1, 2);

    const wallet = `/office/wallets/${funder.address}`;
    assert.equal((await t.call('PUT', wallet + '/tags/funder', {}, o.token)).status, 200);
    assert.equal((await t.call('PUT', wallet + '/link', { linked: first.address }, o.token)).status, 200);
    const f = (await t.signIn(funder)).body;
    assert.equal(f.role, 'funder');
    assert.equal((await t.call('GET', path, undefined, f.token)).status, 403);
  } finally { await t.close(); }
});

test('badge consent controls which member addresses the owner and viewer see in analytics', async () => {
  const owner = ethWallet(), viewer = ethWallet(), member = ethWallet();
  const holder = member.address.toLowerCase(), hidden = ethWallet().address.toLowerCase();
  const t = await officeServer({ owners: [owner.address], viewers: [viewer.address], officeDomain: 'gameoflife.digital' });
  try {
    const o = (await t.signIn(owner)).body, v = (await t.signIn(viewer)).body;
    for (const address of [holder, hidden]) {
      assert.equal((await t.call('PUT', `/office/wallets/${address}/tags/community`, {}, o.token)).status, 200);
    }
    const directory = await t.call('GET', '/office/wallets', undefined, o.token);
    assert.equal(directory.status, 200);
    assert.ok(directory.body.wallets.some((/** @type {{ address: string }} */ w) => w.address === hidden));
    const m = (await t.signIn(member)).body;
    assert.equal(m.role, 'member');
    assert.equal((await t.call('GET', '/office/analytics', undefined, m.token)).status, 403);
    assert.equal((await t.call('GET', '/office/analytics/summary', undefined, m.token)).status, 403);

    const checkVisibility = async (/** @type {boolean} */ show) => {
      const badge = await t.call('GET', `/dao/badges/${holder}`);
      assert.equal(badge.status, show ? 200 : 404);
      if (show) assert.equal(badge.body.wallet, holder);
      assert.equal((await t.call('GET', `/dao/badges/${hidden}`)).status, 404);
      const exported = await t.call('GET', '/office/export', undefined, o.token);
      assert.equal(exported.status, 200);
      assert.deepEqual(exported.body.badges, show ? [badge.body] : []);
      for (const { token } of [o, v]) {
        const stats = await t.call('GET', '/office/analytics', undefined, token);
        assert.equal(stats.status, 200);
        assert.equal(stats.body.dao.tags.community, null, 'small counts stay hidden even with a public badge');
        assert.deepEqual(stats.body.dao.badgesShown, show ? [holder] : []);
        const text = JSON.stringify(stats.body).toLowerCase();
        assert.equal(text.includes(hidden), false);
        assert.equal(text.includes(holder), show);
        assert.deepEqual(await t.call('GET', '/office/analytics/summary', undefined, token), { status: 200, body: { games: 0, members: 0 } });
      }
    };
    await checkVisibility(false);
    for (const show of [true, false]) {
      assert.equal((await t.call('PUT', '/office/badges', { show }, m.token)).status, 200);
      await checkVisibility(show);
    }
  } finally { await t.close(); }
});
