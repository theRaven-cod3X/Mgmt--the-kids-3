import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { api, SHAPES } from '../public/api.js';
import { publicIdentity } from '../public/share.js';
import { encode } from '../public/bech32.js';
import { profileKinds, disclosure, canLinkWallet, revokeSharing, bindAccount, endSession, deviceTotals } from '../public/player-profile.js';
import { gamingProfile } from '../server/gaming-profile.js';
import { readDeviceSummary } from '../server/device-summary.js';

const login = () => ({ session: randomBytes(24).toString('hex'), tag: randomBytes(8).toString('hex'), userId: '3_123456' });
const player = () => ({ gate: 'ok', ageGroup: '25-44', pin: {}, name: 'Cloud', profileTypes: ['anonymous', 'crypto', 'public'] });

test('an ambiguous legacy profile defaults to a generated ID and each private detail has its own switch', () => {
  const p = player();
  assert.deepEqual(profileKinds(p), ['anonymous', 'crypto']);
  assert.equal(publicIdentity(p).nickname, null);
  const wallet = encode('cosmos', Array(32).fill(3));
  Object.assign(p, login(), { share: true, shareValue: true, cryptoReady: true, wallet, dao: { address: wallet } });
  assert.equal(canLinkWallet(p), true);
  assert.equal(canLinkWallet({ ...p, walletCustom: true }), false);
  assert.equal(canLinkWallet({ ...p, cryptoReady: false }), false);
  disclosure(p, true, false);
  assert.equal(publicIdentity(p).nickname, 'Cloud');
  assert.equal(p.linkWallet, false);
  disclosure(p, false, true);
  assert.equal(publicIdentity(p).nickname, null);
  assert.equal(p.linkWallet, true);
  revokeSharing(p);
  assert.deepEqual([p.share, p.shareValue, p.linkWallet, publicIdentity(p).nickname], [false, false, false, null]);
  assert.equal(p.dao.address, wallet);
});

test('Firebase, MetaMask, Google and password sign-ins cannot silently transfer a local player to a different account', () => {
  for (const provider of ['firebase', 'metamask', 'google', 'password']) {
    const p = player(), owner = login();
    assert.equal(bindAccount({ ...p, pin: null }, owner, provider), false);
    assert.equal(bindAccount({ ...p, ageGroup: '16-17' }, owner, provider), false);
    assert.equal(bindAccount(p, owner, provider), true);
    assert.equal(p.share, false);
    assert.equal(bindAccount(p, login(), provider), false);
    disclosure(p, true, true); p.share = p.shareValue = true;
    endSession(p);
    const before = structuredClone(p);
    assert.equal(bindAccount(p, login(), provider), false);
    assert.equal(bindAccount(p, { ...owner, userId: '4_123456' }, provider), false);
    assert.deepEqual(p, before);
    assert.equal(bindAccount(p, { ...owner, session: login().session }, provider), true);
    assert.deepEqual([p.share, p.shareValue, p.linkWallet, publicIdentity(p).nickname], [false, false, false, null]);
  }
});

test('the device summary counts only recent solo results, without transferring any profile or game identifiers', () => {
  const facts = { ending: 'still', generations: 1, period: 1, startCells: 4, endCells: 4,
    peakCells: 4, peakAt: 0, territory: 4, territoryShare: 0, symmetry: 'mirror', badges: ['still-life'], patterns: {} };
  const game = { right: true, generations: 1, worldFacts: facts, team: 'red', name: 'Cloud', parent: 'L-AAAAAA', deleteToken: 'omit' };
  const summary = deviceTotals([game, { ...game, versus: true }, { ...game, worldFacts: undefined, right: false }, { ...game, generations: 133 }]);
  assert.deepEqual(summary, { games: 2, wins: 1, generations: 2, badges: { 'still-life': 1 } });
  assert.deepEqual(readDeviceSummary(summary), summary);
  assert.equal(deviceTotals(Array(52).fill(game)).games, 50);
  assert.equal(SHAPES.savedSummary({ summary }), true);
  assert.equal(SHAPES.savedSummary({ summary: { ...summary, userId: '1_123456' } }), false);
  assert.equal(SHAPES.savedSummary({ summary: { ...summary, badges: { private: 1 } } }), false);
  assert.equal(SHAPES.savedSummary({ summary: null }), false);
  assert.equal(SHAPES.deletedSummary({ summary: null }), true);
});

test('profile requests use a bearer token without cookies, caching or redirects, and only send allowed counts', async t => {
  const session = login().session, summary = { games: 2, wins: 1, generations: 8, badges: { heartbeat: 1 } };
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(init.headers.authorization, 'Bearer ' + session);
    assert.equal(init.credentials, 'omit');
    assert.equal(init.cache, 'no-store');
    assert.equal(init.redirect, 'error');
    calls.push([String(url).split('/api/')[1], init.method || 'GET', init.body && JSON.parse(init.body)]);
    if (url.endsWith('game-details')) return Response.json({ changed: 1 });
    if (url.endsWith('dao/challenge')) return Response.json({ nonce: 'one', message: 'preview', expiresAt: 'later' });
    return Response.json({ summary: init.method === 'PUT' ? summary : null });
  });
  assert.deepEqual(await api.deviceSummary(session), { summary: null });
  await assert.rejects(api.saveDeviceSummary(session, { ...summary, badges: { notAllowed: 1 } }));
  await api.saveDeviceSummary(session, { ...summary, privateData: 'excluded' });
  await api.deleteDeviceSummary(session);
  await api.removeGameDetails(session);
  await api.daoChallenge('wallet', 'join', session);
  assert.deepEqual(calls, [
    ['account/device-summary', 'GET', undefined], ['account/device-summary', 'PUT', summary],
    ['account/device-summary', 'DELETE', undefined], ['account/game-details', 'DELETE', undefined],
    ['dao/challenge', 'POST', { address: 'wallet', action: 'join' }],
  ]);
});

test('world histories, gaming totals and NFT previews reject untrusted numbers, badges and cursors', () => {
  const profile = gamingProfile(null, false);
  assert.equal(SHAPES.gamingProfile(profile), true);
  assert.equal(SHAPES.gamingProfile({ ...profile, email: 'redacted' }), false);
  assert.equal(SHAPES.gamingProfile({ ...profile, crypto: { ...profile.crypto, wallet: 'redacted' } }), false);
  assert.equal(SHAPES.gamingProfile({ ...profile, correctPredictions: 1 }), false);
  const id = 'L-ABC224', metadata = { history: ['a'.repeat(64)], attributes: ['Generations', 'Revisions', 'Rank'].map(trait_type => ({ trait_type, value: 1 })) };
  const measurements = { size: 32, ending: 'still', startCells: 4, peakCells: 4, endCells: 4, territory: 4, badges: ['still-life'] };
  const draft = { format: 'violet-night-nft-profile/v1', network: 'off-chain', minted: false, worlds: [{ id, metadata, measurements }] };
  assert.equal(SHAPES.nftProfile(draft), true);
  assert.equal(SHAPES.nftProfile({ ...draft, account: 'redacted' }), false);
  assert.equal(SHAPES.nftProfile({ ...draft, worlds: [{ id, metadata: { ...metadata, email: 'redacted' }, measurements }] }), false);
  assert.equal(SHAPES.nftProfile({ ...draft, worlds: [{ id, metadata, measurements: { ...measurements, tag: 'redacted' } }] }), false);
  assert.equal(SHAPES.nftProfile({ ...draft, minted: true }), false);
  assert.equal(SHAPES.nftProfile({ ...draft, worlds: [{ id, metadata, measurements: { ...measurements, badges: ['other'] } }] }), false);
  assert.equal(SHAPES.accountWorlds({ worlds: [], next: 'untrusted' }), false);
});
