// A replaceable ACCOUNT_SECRET: one key for each purpose, an earlier secret honoured until each player has signed
// in, the forum's and the chamber's keys unchanged, and a rehearsal that replaces the secret without losing an account.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { keyRing, readSecret } from '../server/keys.js';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { createFirestoreStore } from '../server/storage/firestore.js';
import { createOffice } from '../server/office.js';
import { verdictSigner } from '../server/auth.js';
import { galleryCursor } from '../server/gallery-cursor.js';
import { addressOf, personalHash, publicKeyFor, signHash } from '../server/eth.js';
import { memoryFirestore } from './support/fake-firestore.js';

// Throwaway secrets, made for this run only.
const FIRST = randomBytes(32).toString('hex'), SECOND = 'v2:' + randomBytes(32).toString('hex'), THIRD = 'v2:' + randomBytes(32).toString('hex');
const PURPOSES = ['accounts', 'verdicts', 'gallery', 'tickets', 'forum', 'chamber'];

test('the first secret keys everything as before; a replacement gives each purpose its own key', () => {
  const first = keyRing({ current: FIRST });
  for (const purpose of PURPOSES) assert.equal(first.key(purpose), FIRST, purpose);
  assert.deepEqual([first.replacing, first.unpinned, first.earlier('accounts')], [false, [], []]);
  const fresh = keyRing({ current: SECOND });
  const made = PURPOSES.map((purpose) => fresh.key(purpose));
  assert.equal(new Set(made).size, PURPOSES.length, 'no two purposes share a key');
  for (const key of made) { assert.match(key, /^[0-9a-f]{64}$/); assert.ok(!SECOND.includes(key)); }
  assert.deepEqual(made, PURPOSES.map((purpose) => keyRing({ current: SECOND }).key(purpose)), 'and the same after a restart');
  assert.equal(readSecret('short'), null);
  assert.equal(readSecret('v2:' + 'x'.repeat(31)), null);
  assert.throws(() => keyRing({ current: 'short' }), /at least 32 characters/);
  assert.throws(() => keyRing({ current: SECOND, earlier: [SECOND] }), /repeats the current one/);
  assert.throws(() => keyRing({ current: SECOND, earlier: ['short'] }), /Every earlier account secret/);
  assert.throws(() => keyRing({ current: SECOND, forum: 'short' }), /lasting key for the forum/);
});

test('while a secret is replaced, the forum and the chamber keep their key, and the rest accept the earlier one', () => {
  const ring = keyRing({ current: SECOND, earlier: [FIRST] });
  assert.equal(ring.key('forum'), FIRST, 'the numbers the forum knows players by do not change');
  assert.equal(ring.key('chamber'), FIRST);
  assert.deepEqual(ring.unpinned, ['forum', 'chamber'], 'both still lean on the old secret: it cannot be taken away yet');
  assert.notEqual(ring.key('accounts'), FIRST);
  assert.deepEqual(ring.earlier('accounts'), [FIRST]);
  assert.deepEqual([ring.earlier('forum'), ring.earlier('chamber')], [[], []]);
  // with their own lasting settings the old secret can go, and nothing they key moves
  const pinned = keyRing({ current: SECOND, forum: FIRST, chamber: FIRST });
  assert.deepEqual([pinned.key('forum'), pinned.key('chamber'), pinned.unpinned, pinned.earlier('accounts')], [FIRST, FIRST, [], []]);
  // a second replacement: the newest earlier secret first, the oldest still under the forum
  const twice = keyRing({ current: THIRD, earlier: [SECOND, FIRST] });
  assert.equal(twice.key('forum'), FIRST);
  assert.deepEqual(twice.earlier('accounts'), [keyRing({ current: SECOND }).key('accounts'), FIRST]);

  // what was signed shortly before the change still opens, and nothing signed with a stranger's key does
  const old = keyRing({ current: FIRST }), at = Date.now();
  const proof = verdictSigner(old.key('verdicts')).seal('possibly-human', at);
  assert.equal(verdictSigner(ring.key('verdicts'), ring.earlier('verdicts')).open(proof, at)?.verdict, 'possibly-human');
  assert.equal(verdictSigner(ring.key('verdicts')).open(proof, at), null);
  const page = galleryCursor(old.key('gallery')).seal('2026-12-12T10:00:00.000Z~L-AAAAAA');
  assert.ok(galleryCursor(ring.key('gallery'), Date.now, ring.earlier('gallery')).open(page));
  assert.equal(galleryCursor(ring.key('gallery')).open(page), null);
});

for (const kind of ['sqlite', 'firestore']) test(`${kind}: an account's hash is written again once, and only over the hash it had`, async () => {
  const store = kind === 'sqlite' ? createSqliteStore({ dbPath: ':memory:' }) : createFirestoreStore({ client: memoryFirestore() });
  const at = '2026-12-23T10:00:00.000Z', old = 'a'.repeat(64), next = 'b'.repeat(64);
  const userId = await store.reserveUserId(at);
  await store.bindUserId(userId, 't'.repeat(16));
  await store.saveAccount({ id: 'acc1acc1acc1', subHash: old, tag: 't'.repeat(16), userId, human: 'human', humanAt: at, mfa: 'password', createdAt: at, lastAt: at });
  assert.equal(await store.rekeyAccount('acc1acc1acc1', 'c'.repeat(64), next), false, 'not under a hash it does not have');
  assert.equal(await store.rekeyAccount('acc1acc1acc1', old, next), true);
  assert.equal(await store.accountBySub(old), null);
  const found = await store.accountBySub(next);
  assert.deepEqual([found.id, found.subHash, found.tag, found.userId], ['acc1acc1acc1', next, 't'.repeat(16), userId]);
  assert.equal(await store.rekeyAccount('acc1acc1acc1', old, next), false, 'and not twice');
  await store.saveAccount({ ...found, lastAt: '2026-12-24T10:00:00.000Z' }, 'login'); // the account still saves under its new hash
  await store.close?.();
});

test('a rehearsal: the secret is replaced and no account is lost', async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'keys-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  // One start of the server on the same two database files, with the secrets of that day.
  const start = async (secrets) => {
    const server = createServer({ store: createSqliteStore({ dbPath: path.join(dir, 'life.db') }), office: createOffice({ dbPath: path.join(dir, 'office.db') }),
      pipWriter: null, pipChat: null, requireAccount: true, officeDomain: 'gameoflife.digital', ...secrets });
    await new Promise((resolve) => server.listen(0, resolve));
    const base = `http://localhost:${server.address().port}/api`;
    const call = async (p, body) => { const r = await fetch(base + p, { method: 'POST', body: JSON.stringify(body) }); const text = await r.text(); return { status: r.status, body: text ? JSON.parse(text) : null }; };
    return { call, close: () => new Promise((resolve) => server.close(resolve)) };
  };
  const hashes = () => {
    const life = new DatabaseSync(path.join(dir, 'life.db')), office = new DatabaseSync(path.join(dir, 'office.db'));
    try { return { accounts: life.prepare('SELECT sub_hash FROM accounts ORDER BY created_at, id').all().map((r) => r.sub_hash), names: office.prepare('SELECT sub_hash FROM credentials ORDER BY created_at, sub_hash').all().map((r) => r.sub_hash) }; }
    finally { life.close(); office.close(); }
  };
  const wallet = randomBytes(32), address = addressOf(publicKeyFor(wallet));
  const withWallet = async (s) => {
    const c = (await s.call('/account/wallet/challenge', { address })).body;
    return s.call('/account/wallet', { nonce: c.nonce, signature: '0x' + signHash(personalHash(c.message), wallet).toString('hex') });
  };
  const password = 'a long password here';

  // Before: three players under the first secret.
  let s = await start({ accountSecret: FIRST });
  const owl = await s.call('/account/password', { name: 'kind.owl', password, create: true });
  const fox = await s.call('/account/password', { name: 'quiet.fox', password, create: true });
  const hedgehog = await s.call('/account/password', { name: 'slow.hedgehog', password, create: true });
  const signer = await withWallet(s);
  assert.deepEqual([owl.status, fox.status, hedgehog.status, signer.status], [201, 201, 201, 201]);
  const before = hashes();
  assert.equal(before.accounts.length, 4);
  await s.close();

  // The secret is replaced; the first one is kept beside it.
  s = await start({ accountSecret: SECOND, accountSecretsBefore: [FIRST] });
  assert.equal((await s.call('/account/password', { name: 'kind.owl', password: 'not the password' })).status, 401);
  assert.deepEqual(hashes(), before, 'a wrong password moves nothing');
  const owlBack = await s.call('/account/password', { name: 'kind.owl', password });
  assert.deepEqual([owlBack.status, owlBack.body.userId, owlBack.body.tag, owlBack.body.created], [200, owl.body.userId, owl.body.tag, false]);
  const signerBack = await withWallet(s);
  assert.deepEqual([signerBack.status, signerBack.body.userId], [200, signer.body.userId]);
  const foxBack = await s.call('/account/password/recover', { name: 'quiet.fox', recoveryCode: fox.body.recoveryCode, password: 'another long password' });
  assert.deepEqual([foxBack.status, foxBack.body.userId], [200, fox.body.userId], 'the recovery code finds the account as well');
  assert.equal((await s.call('/account/password', { name: 'slow.hedgehog', password: 'someone else here', create: true })).status, 409, 'a name still under the old secret is not free');
  const during = hashes();
  assert.equal(during.accounts.length, 4, 'nobody was made twice');
  assert.equal(during.accounts.filter((h) => before.accounts.includes(h)).length, 1, 'three accounts are written again; the hedgehog has not signed in yet');
  assert.equal(during.names.filter((h) => before.names.includes(h)).length, 1);
  assert.equal((await s.call('/account/password', { name: 'kind.owl', password })).body.userId, owl.body.userId, 'and a second sign-in finds the new hash');
  await s.close();

  // Later the first secret is taken away. Whoever signed in meanwhile is still there.
  s = await start({ accountSecret: SECOND, forumIdSecret: FIRST, chamberSecret: FIRST });
  assert.equal((await s.call('/account/password', { name: 'kind.owl', password })).body.userId, owl.body.userId);
  assert.equal((await s.call('/account/password', { name: 'quiet.fox', password: 'another long password' })).body.userId, fox.body.userId);
  assert.equal((await withWallet(s)).body.userId, signer.body.userId);
  // The one who never signed in while both secrets stood cannot be found any more: that is what taking the old secret away means.
  assert.equal((await s.call('/account/password', { name: 'slow.hedgehog', password })).status, 401);
  assert.deepEqual(hashes(), during);
  await s.close();

  // And the hedgehog is not lost: with the first secret back beside the new one, the account is found.
  s = await start({ accountSecret: SECOND, accountSecretsBefore: [FIRST] });
  const hedgehogBack = await s.call('/account/password', { name: 'slow.hedgehog', password });
  assert.deepEqual([hedgehogBack.status, hedgehogBack.body.userId], [200, hedgehog.body.userId]);
  assert.equal(hashes().accounts.filter((h) => before.accounts.includes(h)).length, 0, 'now every account is under the new secret');
  await s.close();
});

test('the server reads the earlier secrets and the two lasting keys from its settings, as the renewal writes them', async (t) => {
  const names = ['ACCOUNT_SECRET', 'ACCOUNT_SECRET_OLD', 'FORUM_ID_SECRET', 'CHAMBER_SECRET'];
  const kept = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  t.after(() => { for (const name of names) if (kept[name] === undefined) delete process.env[name]; else process.env[name] = kept[name]; });
  const dir = mkdtempSync(path.join(tmpdir(), 'keys-env-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const start = async () => {
    const server = createServer({ store: createSqliteStore({ dbPath: path.join(dir, 'life.db') }), office: createOffice({ dbPath: path.join(dir, 'office.db') }), pipWriter: null, pipChat: null, requireAccount: true, officeDomain: 'gameoflife.digital' });
    await new Promise((resolve) => server.listen(0, resolve));
    const call = async (body) => { const r = await fetch(`http://localhost:${server.address().port}/api/account/password`, { method: 'POST', body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
    return { call, close: () => new Promise((resolve) => server.close(resolve)) };
  };
  for (const name of names) delete process.env[name];
  process.env.ACCOUNT_SECRET = FIRST;
  let s = await start();
  const made = await s.call({ name: 'kind.owl', password: 'a long password here', create: true });
  assert.equal(made.status, 201);
  await s.close();
  // what "renew ACCOUNT_SECRET" leaves in the file: a new v2 secret, the one before it, and the two lasting keys
  Object.assign(process.env, { ACCOUNT_SECRET: SECOND, ACCOUNT_SECRET_OLD: `${FIRST}`, FORUM_ID_SECRET: FIRST, CHAMBER_SECRET: FIRST });
  s = await start();
  const back = await s.call({ name: 'kind.owl', password: 'a long password here' });
  assert.deepEqual([back.status, back.body.userId], [200, made.body.userId]);
  await s.close();
  // a second renewal: two earlier secrets, with a comma
  Object.assign(process.env, { ACCOUNT_SECRET: THIRD, ACCOUNT_SECRET_OLD: `${SECOND},${FIRST}` });
  s = await start();
  assert.equal((await s.call({ name: 'kind.owl', password: 'a long password here' })).body.userId, made.body.userId);
  await s.close();
  // the current secret among the earlier ones is a mistake the game refuses to start with
  process.env.ACCOUNT_SECRET_OLD = `${THIRD},${FIRST}`;
  assert.throws(() => createServer({ store: createSqliteStore({ dbPath: ':memory:' }), pipWriter: null, pipChat: null }), /repeats the current one/);
});
