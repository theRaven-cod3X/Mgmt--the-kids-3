// The back office's analytics (server/analytics.js, GET /api/office/analytics): the owner and the viewers he named
// read counts, never a person; a viewer reads nothing else; small counts about people are hidden.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { addressOf, personalHash, publicKeyFor, signHash } from '../server/eth.js';
import { buildAnalytics, shown, FOUNDING_TERM } from '../server/analytics.js';
import { createOffice } from '../server/office.js';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { GENESIS, founderShare } from '../public/economy.js';

function ethWallet() {
  const key = randomBytes(32);
  const address = addressOf(publicKeyFor(key));
  return { address, sign: (/** @type {string} */ message) => '0x' + signHash(personalHash(message), key).toString('hex') };
}

/** @param {Record<string, unknown>} options */
async function officeServer(options) {
  const store = createSqliteStore({ dbPath: ':memory:' });
  const server = createServer({ store, pipWriter: null, pipChat: null, nicknames: undefined, ...options });
  await new Promise((resolve) => server.listen(0, () => resolve(null)));
  const base = `http://localhost:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}/api`;
  const call = async (/** @type {string} */ method, /** @type {string} */ p, /** @type {unknown} */ body, /** @type {string} */ token) => {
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
  // A year into the three-year founding term, about a third of the Founder's 49% is his, and the rest is still locked.
  const vested = BigInt(a.token.founder.vested), share = founderShare();
  assert.equal(BigInt(a.token.founder.locked) + vested, share);
  assert.ok(vested > share * 32n / 100n && vested < share * 34n / 100n);
  assert.equal(a.token.founder.vestingStart, FOUNDING_TERM.start);
  assert.equal(a.chain.enabled, false);
  assert.equal(a.token.onChain, false);
  // Nothing in it is a person: no handle, no network address, and only the shown badge's address.
  const text = JSON.stringify(a);
  assert.doesNotMatch(text, /Owl|Fox|cosmos1later|cosmos1member[12]/);
  assert.doesNotMatch(text, /\b\d{1,3}(\.\d{1,3}){3}\b/);
  office.close();
});

test('GET /api/office/analytics: the owner and viewers read it; a viewer reads nothing else; members and strangers nothing', async () => {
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
    // A viewer reads, and only reads: no money details, no wallets, no postcards, no tags given, no export.
    for (const p of ['/office/money', '/office/calls', '/office/wallets', '/office/postcards', '/office/export', '/office/mints']) {
      assert.equal((await t.call('GET', p, undefined, v.token)).status, 403, p);
    }
    assert.equal((await t.call('PUT', `/office/wallets/${stranger.address}/tags/funder`, {}, v.token)).status, 403);
    assert.equal((await t.call('GET', '/office/me', undefined, v.token)).body.role, 'viewer');
  } finally { await t.close(); }
});
