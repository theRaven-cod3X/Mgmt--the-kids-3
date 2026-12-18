// Registration: the bot check, Google sign-in, sessions, and "only registered players' games are kept".
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSign, generateKeyPairSync } from 'node:crypto';
import { createServer } from '../server/server.js';
import { createGoogleVerifier, createTurnstile, verdictSigner } from '../server/auth.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { createFirestoreStore } from '../server/storage/firestore.js';
import { memoryFirestore } from './support/fake-firestore.js';

const CLIENT = 'game-client.apps.googleusercontent.com';
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
const googleFetch = async () => ({ ok: true, json: async () => ({ keys: [jwk] }) });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const idToken = (claims, { kid = 'k1', key = privateKey } = {}) => {
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'RS256', kid, typ: 'JWT' }), body = b64({ iss: 'https://accounts.google.com', aud: CLIENT, iat: now, exp: now + 3600, ...claims });
  return `${head}.${body}.${createSign('RSA-SHA256').update(`${head}.${body}`).sign(key).toString('base64url')}`;
};
const square = (n) => '0'.repeat(n * n).split('').map((c, i) => (i < 4 ? '1' : c)).join('');

test('Google ID tokens are checked: signature, audience, issuer and expiry', async () => {
  const google = createGoogleVerifier({ clientId: CLIENT, fetchImpl: googleFetch });
  assert.equal((await google.verify(idToken({ sub: '123' }))).sub, '123');
  assert.equal(await google.verify(idToken({ sub: '123', aud: 'someone-else' })), null, 'meant for another app');
  assert.equal(await google.verify(idToken({ sub: '123', iss: 'evil.example' })), null, 'not from Google');
  assert.equal(await google.verify(idToken({ sub: '123', exp: 1000 })), null, 'expired');
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  assert.equal(await google.verify(idToken({ sub: '123' }, { key: other })), null, 'signed by another key');
  assert.equal(await google.verify('not.a.token'), null);
  assert.equal(createGoogleVerifier({ clientId: '' }), null);
});

test('the bot check verdict is signed, short-lived and cannot be changed', async () => {
  const seal = verdictSigner('s'.repeat(32)), at = Date.now();
  assert.deepEqual(seal.open(seal.seal('possibly-human', at), at).verdict, 'possibly-human');
  assert.equal(seal.open(seal.seal('unverified', at).replace('unverified', 'possibly-human'), at), null, 'tampered');
  assert.equal(seal.open(seal.seal('ai', at), at + 25 * 3600_000), null, 'too old');
  assert.equal(verdictSigner('x'.repeat(32)).open(seal.seal('ai', at), at), null, 'another server');
  const valid = seal.seal('possibly-human', at);
  for (const invalid of [[valid], valid + '.', valid + '.extra', valid.replace('.', '.0'), true, null]) {
    assert.equal(seal.open(invalid, at), null, 'one signed verdict has one encoding');
  }
  const seen = [];
  const turnstile = createTurnstile({ secret: 'sec', siteKey: 'site', fetchImpl: async (url, init) => { seen.push(JSON.parse(init.body)); return { json: async () => ({ success: JSON.parse(init.body).response === 'good' }) }; } });
  assert.equal(await turnstile.passes('good'), true);
  assert.equal(await turnstile.passes('bad'), false);
  assert.equal(await turnstile.passes(''), false);
  assert.deepEqual(seen[0], { secret: 'sec', response: 'good' });
});

for (const [name, makeStore] of [['SQLite', () => createSqliteStore({ dbPath: ':memory:' })], ['Firestore', () => createFirestoreStore({ client: memoryFirestore() })]]) {
  test(`only registered players' games are kept, and an account can be erased whole (${name})`, async () => {
    const turnstile = { siteKey: 'site', passes: async (t) => t === 'good' };
    const server = createServer({ store: makeStore(), pipWriter: null, requireAccount: true, turnstile, google: createGoogleVerifier({ clientId: CLIENT, fetchImpl: googleFetch }), accountSecret: 'a'.repeat(64) });
    await new Promise((resolve) => server.listen(0, resolve));
    const base = `http://localhost:${server.address().port}/api`;
    const post = (path, body, session) => fetch(base + path, { method: 'POST', headers: session ? { authorization: `Bearer ${session}` } : {}, body: JSON.stringify(body) });
    try {
      assert.deepEqual(await (await fetch(`${base}/config`)).json(), { turnstileSiteKey: 'site', googleClientId: CLIENT, accountsRequired: true });
      const game = { small: square(8), big: square(16), guess: 'lives', team: 'red', tag: 'aaaabbbbccccdddd' };
      assert.equal((await post('/mosaics', game)).status, 401, 'no account, nothing kept');

      const pass = await (await post('/human/check', { token: 'good' })).json();
      assert.equal(pass.verdict, 'possibly-human');
      assert.equal((await (await post('/human/check', { token: 'bad' })).json()).verdict, 'unverified');
      assert.equal((await (await post('/human/check', { ai: true })).json()).verdict, 'ai');

      const signUp = await post('/account/google', { credential: idToken({ sub: 'g-1' }), human: pass.proof, tag: 'aaaabbbbccccdddd' });
      assert.equal(signUp.status, 201);
      const account = await signUp.json();
      assert.match(account.userId, /^\d+_\d{6}$/);
      assert.match(account.tag, /^[0-9a-f]{16}$/);
      assert.notEqual(account.tag, 'aaaabbbbccccdddd', 'the tag is made by the server, never taken from the browser');
      assert.equal(account.human, 'possibly-human');

      const saved = await post('/mosaics', { ...game, tag: 'ffffeeeeddddcccc', userId: '9_999999' }, account.session);
      assert.equal(saved.status, 201);
      const board = await (await fetch(`${base}/leaderboard`)).json();
      assert.ok(board.players[0].handle.endsWith('_' + account.userId), 'the number comes from the account, not the browser');

      const me = await (await fetch(`${base}/account`, { headers: { authorization: `Bearer ${account.session}` } })).json();
      assert.deepEqual(Object.keys(me).sort(), ['createdAt', 'human', 'humanAt', 'lastAt', 'mfa', 'userId']);
      assert.equal(me.mfa, 'google');

      const again = await (await post('/account/google', { credential: idToken({ sub: 'g-1' }), tag: '1111222233334444' })).json();
      assert.equal(again.created, false);
      assert.deepEqual([again.userId, again.tag], [account.userId, account.tag], 'the same Google account finds the same player');

      assert.equal((await post('/account/google', { credential: idToken({ sub: 'g-2', aud: 'x' }) })).status, 401);
      assert.equal((await post('/player-ids', {})).status, 410);

      const erased = await (await fetch(`${base}/account`, { method: 'DELETE', headers: { authorization: `Bearer ${account.session}` } })).json();
      assert.equal(erased.erased, 1);
      assert.equal((await fetch(`${base}/account`, { headers: { authorization: `Bearer ${again.session}` } })).status, 401, 'every session ends with the account');
      assert.equal((await (await fetch(`${base}/leaderboard`)).json()).players.length, 0);
    } finally { server.close(); }
  });
}
