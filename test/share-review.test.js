import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { withPrefix } from '../public/bech32.js';
import { pipWallet } from './support/pip-session.js';
import { handleFor } from '../public/handle.js';
import { eligible, publication, publicIdentity, review, shareMessage } from '../public/share.js';

const random = size => randomBytes(size).toString('hex');
const small = '11'.padEnd(64, '0'), big = '1'.padEnd(256, '0');
const drawing = { small, big, guess: 'dies', language: 'en', team: 'green' };

// Each review gets a separate synthetic account, result and in-memory publisher.
function fixture() {
  const game = {
    small, big, guess: 'dies', team: 'green', parent: null, right: true, generations: 1,
    id: 'local', levels: '0'.repeat(1024), shared: false, deleteToken: null,
  };
  const player = {
    id: 'device-player', tag: random(8), userId: '4_123456', gate: 'ok', ageGroup: '25-44',
    session: random(24), pin: { hash: random(16) }, share: true, games: [game],
    profileTypes: ['anonymous'], name: 'Amber Fern', nameToken: random(16),
    wallet: 'typed-on-device', walletCustom: true, value: 'family', shareValue: false,
    answers: { value: 'love' }, humanCheck: { proof: random(16) },
  };
  const approval = { ok: true, name: player.name, token: random(16) };
  const saved = {
    id: 'L-ABC234', right: true, generations: 1, guess: 'dies', deleteToken: random(16),
    name: null, team: game.team, parent: null,
  };
  const calls = [];
  const api = {
    async checkNickname(...args) { calls.push(['check', ...args]); return approval; },
    async saveGame(...args) { calls.push(['save', ...args]); return saved; },
    async deleteGame(...args) { calls.push(['delete', ...args]); },
  };
  const open = (stillHere = () => true) => publication(player, game, 'en', stillHere, api);
  return { player, game, api, approval, saved, calls, open };
}

test('a private nickname, typed wallet, local answers and identifiers stay off the wire', async () => {
  const { player, game, saved, calls, open } = fixture();
  player.dao = { address: 'another-wallet' };
  const original = structuredClone(player);
  const request = open();
  const alias = handleFor(player.tag).split(' ').slice(0, 2).join('');
  assert.deepEqual(request.preview, { handle: alias + '_' + player.userId, body: drawing });
  assert.deepEqual(calls, []);
  assert.equal(eligible(player, game), true, 'three cells are enough');
  assert.deepEqual(await request.confirm(), { state: 'shared', saved });
  assert.deepEqual(calls, [['save', drawing, player.session]]);
  assert.deepEqual(player, original, 'only the caller updates the stored result');
});

test('a public nickname requires fresh approval and only reviewed options are sent', async () => {
  const { player, game, approval, saved, calls, open } = fixture();
  const wallet = withPrefix(pipWallet().address, 'cosmos');
  Object.assign(player, {
    profileTypes: ['public', 'crypto'], linkWallet: true, shareValue: true, values: ['family', 'friends'],
    wallet, cryptoReady: true, walletCustom: false, dao: { address: wallet },
  });
  game.parent = 'L-PQR567';
  game.parentPublic = true;
  Object.assign(saved, { name: player.name, userId: player.userId, parent: game.parent });
  const request = open();
  const body = {
    ...drawing, parent: game.parent, public: true, name: player.name,
    answers: { value: 'family', ageGroup: '25-44' }, wallet: player.wallet, linkWallet: true,
  };
  assert.deepEqual(request.preview, { handle: 'AmberFern_4_123456', body });
  assert.deepEqual(calls, [], 'even nickname approval waits for consent');
  assert.deepEqual(await request.confirm(), { state: 'shared', saved });
  assert.deepEqual(calls, [['check', player.name], ['save', { ...body, nameToken: approval.token }, player.session]]);
});

test('old single profile types still work, but the latest choice takes precedence', () => {
  const { player, game } = fixture();
  player.profileType = 'public';
  assert.equal(publicIdentity(player).nickname, null);
  delete player.profileTypes;
  assert.equal(publicIdentity(player).nickname, player.name);
  player.name = null;
  player.userId = null;
  assert.deepEqual(review(player, game, 'en'), { handle: handleFor(player.tag), body: drawing });
});

test('malformed local preferences cannot disclose a nickname or send arbitrary answers', async () => {
  for (const change of [
    { profileTypes: 'public' }, { profileTypes: ['public', null] }, { profileTypes: { public: true } }, { shareValue: 'false' },
    { shareValue: true, value: 'unrecognised answer' }, { shareValue: true, value: { text: 'private' } },
  ]) {
    const { player, open, calls } = fixture();
    Object.assign(player, change);
    const request = open();
    assert.deepEqual(request.preview.body, drawing);
    await request.confirm();
    assert.deepEqual(calls, [['save', drawing, player.session]]);
  }
});

test('only an opted-in, PIN-protected adult can submit their own unshared single-player result', async () => {
  for (const changes of [
    { share: false }, { share: 'false' }, { share: 1 }, { gate: 'young' }, { ageGroup: '16-17' }, { ageGroup: null },
    { pin: null }, { session: null }, { sessionUntil: new Date(0).toISOString() },
  ]) {
    const { player, game, open, calls } = fixture();
    Object.assign(player, changes);
    assert.equal(eligible(player, game), false);
    assert.deepEqual(await open().confirm(), { state: 'cancelled' });
    assert.deepEqual(calls, []);
  }
  const { player, game } = fixture();
  assert.equal(eligible(player, { ...game }), false, 'a matching copy is not this saved result');
  for (const change of [{ shared: true }, { versus: true }, { big: '0'.repeat(256) }]) {
    const record = { ...game, ...change };
    player.games = [record];
    assert.equal(eligible(player, record), false);
  }
});

test('changed session or disclosures invalidate an open preview before any request', async () => {
  for (const change of [
    { session: random(24) }, { share: false }, { profileTypes: ['public'] },
    { userId: '8_654321' }, { shareValue: true }, { games: [] },
  ]) {
    const { player, open, calls } = fixture();
    const request = open();
    Object.assign(player, change);
    assert.deepEqual(await request.confirm(), { state: 'cancelled' });
    assert.deepEqual(calls, []);
  }
  for (const change of [{ big: '11'.padEnd(256, '0') }, { guess: 'lives' }, { parent: 'L-PQR567' }, { team: 'red' }]) {
    const { game, open, calls } = fixture();
    const request = open();
    Object.assign(game, change);
    assert.deepEqual(await request.confirm(), { state: 'cancelled' });
    assert.deepEqual(calls, []);
  }
});

test('leaving, replacing the session or changing the profile while approval is pending prevents publication', async () => {
  for (const change of [null, { session: random(24) }, { name: 'Blue Fern' }, { share: false }, { games: [] }]) {
    const { player, api, approval, open, calls } = fixture();
    player.profileTypes = ['public'];
    const pending = Promise.withResolvers();
    api.checkNickname = () => pending.promise;
    let present = true;
    const result = open(() => present).confirm();
    if (change) Object.assign(player, change);
    else present = false;
    pending.resolve(approval);
    assert.deepEqual(await result, { state: 'cancelled' });
    assert.deepEqual(calls, []);
  }
});

test('a rejected, unapproved or substituted name never silently changes the public identity', async () => {
  for (const change of [{ ok: false }, { token: null }, { name: 'Blue Fern' }]) {
    const { player, approval, open, calls } = fixture();
    player.profileTypes = ['public'];
    Object.assign(approval, change);
    assert.deepEqual(await open().confirm(), { state: 'name' });
    assert.deepEqual(calls, [['check', player.name]]);
  }
});

test('two confirmations in the same turn and a later click use the approval and publish once', async () => {
  const { player, open, calls, saved } = fixture();
  player.profileTypes = ['public'];
  Object.assign(saved, { name: player.name, userId: player.userId });
  const { confirm } = open();
  const [first, second] = await Promise.all([confirm(), confirm()]);
  assert.deepEqual(first, { state: 'shared', saved });
  assert.deepEqual(second, { state: 'cancelled' });
  assert.deepEqual(await confirm(), { state: 'cancelled' });
  assert.deepEqual(calls.map(call => call[0]), ['check', 'save']);
});

test('a lost nickname check is safe to retry, a lost publication response is uncertain', async () => {
  const { player, api, open, calls } = fixture();
  player.profileTypes = ['public'];
  api.checkNickname = async () => { throw new Error('Offline'); };
  assert.deepEqual(await open().confirm(), { state: 'failed' });
  assert.deepEqual(calls, []);
  assert.match(shareMessage('unknown'), /check the gallery/i);
  for (const [status, state] of [[401, 'expired'], [400, 'failed'], [429, 'failed'], [503, 'unknown'], [undefined, 'unknown']]) {
    const { game, api, open } = fixture();
    let attempts = 0;
    api.saveGame = async () => { attempts++; throw Object.assign(new Error('Interrupted'), { status }); };
    const { confirm } = open();
    assert.deepEqual(await confirm(), { state });
    assert.deepEqual(await confirm(), { state: 'cancelled' });
    assert.equal(attempts, 1);
    assert.equal(game.shared, false);
  }
});

test('a conflicting server result is removed using its receipt, with uncertainty if cleanup fails', async () => {
  for (const change of [{ right: false }, { generations: 2 }, { guess: 'lives' }]) {
    const { saved, open, calls, game } = fixture();
    Object.assign(saved, change);
    assert.deepEqual(await open().confirm(), { state: 'failed' });
    assert.deepEqual(calls.slice(1), [['delete', saved.id, saved.deleteToken]]);
    assert.equal(game.shared, false);
  }
  const { api, saved, open } = fixture();
  saved.generations++;
  api.deleteGame = async () => { throw new Error('Offline'); };
  assert.deepEqual(await open().confirm(), { state: 'unknown' });
});

test('an unpublished or unknown parent can never be sent as part of a larger world', async () => {
  for (const source of [undefined, false, 'true']) {
    const { player, game, calls, open } = fixture();
    game.parent = 'private-parent';
    game.parentPublic = source;
    assert.equal(eligible(player, game), false);
    assert.deepEqual(await open().confirm(), { state: 'cancelled' });
    assert.deepEqual(calls, []);
  }
});

test('a stored game longer than the current rules cannot be shared as a new result', async () => {
  const { player, game, calls, open } = fixture();
  game.generations = 33;
  assert.equal(eligible(player, game), false);
  assert.equal((await open().confirm()).state, 'cancelled');
  assert.deepEqual(calls, []);
});

test('wallet disclosure is independent of the nickname, opt-in and bound to the reviewed game', async () => {
  const { player, game, calls, open } = fixture();
  const wallet = withPrefix(pipWallet().address, 'cosmos');
  Object.assign(player, { profileTypes: ['anonymous', 'public', 'crypto'], wallet, cryptoReady: true, walletCustom: false, dao: { address: wallet } });
  for (const linkWallet of [undefined, false, 'true', 1]) {
    player.linkWallet = linkWallet;
    assert.deepEqual(review(player, game, 'en').body, drawing);
  }
  player.linkWallet = true;
  const request = open();
  assert.deepEqual(request.preview.body, { ...drawing, wallet, linkWallet: true });
  player.linkWallet = false;
  assert.equal((await request.confirm()).state, 'cancelled');
  assert.deepEqual(calls, []);
  Object.assign(player, { profileTypes: ['public'], linkWallet: true, name: 'me@example.test', userId: 'private' });
  assert.deepEqual(review(player, game, 'en'), { handle: handleFor(player.tag), body: drawing });
});
