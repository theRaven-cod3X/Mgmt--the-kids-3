import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipTopic, PIP_RETHINK } from '../public/pip-chat.js';
import { createServer } from '../server/server.js';
import { createPipCredits } from '../server/pip-credits.js';
import { pipOptions, pipPost, pipSession, pipSignIn, pipWallet } from './support/pip-session.js';

const ask = (text = 'How do I make the text bigger?') => ({ adult: true, messages: [{ from: 'you', text }] });
const bearer = session => ({ authorization: 'Bearer ' + session });
async function start(t, changes = {}) {
  const server = createServer({ ...pipOptions(), dbPath: ':memory:', requireAccount: true, pipWriter: null,
    pipChat: async () => ({ reply: 'Use Bigger and slower.' }), ...changes });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const post = (s, path, body = {}, origin) => pipPost(base, '/pip/' + path, { adult: true, ...body }, s, origin);
  const proof = async (s, wallet) => {
    const response = await post(s, 'challenge', { address: wallet.address });
    assert.equal(response.status, 200);
    const { message, nonce } = await response.json();
    return { nonce, publicKey: wallet.publicKey, signature: wallet.sign(message) };
  };
  return { base, post, proof, status: async s => (await post(s, 'credits')).json() };
}

test('only signed-in adults on game origins can start a live turn', async t => {
  const { base, post } = await start(t);
  const a = await pipSignIn(base);
  for (const action of ['challenge', 'grant', 'credits', 'chat']) {
    assert.equal((await post(null, action, action === 'chat' ? ask() : {})).status, 401);
    assert.equal((await post(a, action, { adult: false })).status, 403);
    assert.equal((await post(a, action, {}, 'https://malign.tech')).status, 403);
  }
  assert.equal((await post(a, 'chat', ask())).status, 403);
  assert.equal((await post(a, 'chat', { ...ask(), receipt: 'untrusted' })).status, 400);
});

test('the game sign-in is shared and the daily grant unlocks exactly five new reviewed answers', async t => {
  const credential = randomBytes(32).toString('hex');
  const firebase = { config: { projectId: 'demo-sign-in' }, verify: async (token, { reserve }) =>
    token === credential && reserve('local-subject') ? 'local-subject' : null };
  let at = new Date('2027-01-30T06:00:00Z'), calls = 0;
  const { base, post, proof, status } = await start(t, { firebase, now: () => at, pipChat: async data => {
    calls++;
    assert.deepEqual(Object.keys(data).sort(), ['budget', 'language', 'messages', 'pipName']);
    assert.equal(data.pipName, 'Pip');
    return { reply: 'Use Bigger and slower.' };
  } });
  const signIn = async () => (await (await pipPost(base, '/account/firebase', { adult: true, credential })).json()).session;
  const a = await signIn(), b = await signIn(), wallet = pipWallet();
  const claim = await proof(a, wallet);
  assert.equal((await post(a, 'grant', claim)).status, 200);
  assert.equal((await post(a, 'grant', claim)).status, 403);
  assert.equal((await status(b)).remaining, 5);
  for (let i = 0; i < 5; i++) {
    const r = await post(i % 2 ? a : b, 'chat', { ...ask(), pipName: 'Pip #7K3Q' });
    assert.equal((await r.json()).remaining, 4 - i);
  }
  assert.equal((await post(a, 'chat', ask())).status, 429);
  assert.equal((await post(a, 'grant', await proof(a, pipWallet()))).status, 200);
  assert.equal((await status(a)).remaining, 0, 'linking a second wallet never refills');
  assert.equal((await (await post(null, 'chat', ask('Who is Beep?'))).json()).topic, 'beep');
  assert.equal(calls, 5);
  at = new Date('2027-01-31T00:00:01Z');
  assert.equal((await status(a)).active, false);
  assert.equal((await post(a, 'chat', ask())).status, 403);
  assert.equal((await post(a, 'grant', await proof(a, wallet))).status, 200);
  assert.equal((await status(b)).remaining, 5);
});

test('wrong wallet, stale proof, stolen nonce and missing confirmation cannot activate the day', async t => {
  let lookups = 0, time = Date.now();
  const { base, post, proof, status } = await start(t, { now: () => new Date(time),
    pipGrant: { chainId: 'pion-1', check: async () => { lookups++; return null; } } });
  const a = await pipSignIn(base), b = await pipSignIn(base), w = pipWallet();
  const stolen = await proof(a, w);
  assert.equal((await post(b, 'grant', stolen)).status, 403);
  assert.equal((await post(a, 'grant', stolen)).status, 403);
  assert.equal((await post(a, 'grant', { ...await proof(a, w), publicKey: pipWallet().publicKey })).status, 403);
  const stale = await proof(a, w);
  time += 181000;
  assert.equal((await post(a, 'grant', stale)).status, 403);
  assert.equal(lookups, 0);
  assert.equal((await post(a, 'grant', await proof(a, w))).status, 409);
  assert.equal(lookups, 1);
  assert.equal((await status(a)).active, false);
});

test('one grant cannot be reused after erasure, even if another account proves the wallet', async t => {
  const { base, post, proof } = await start(t);
  const w = pipWallet(), a = await pipSession(base, { wallet: w }), b = await pipSignIn(base);
  assert.equal((await post(b, 'grant', await proof(b, w))).status, 409);
  const record = await (await fetch(base + '/account/export', { headers: bearer(a) })).json();
  assert.equal(record.pipAllowance.remaining, 5);
  assert.ok(!JSON.stringify(record).includes(w.address));
  assert.equal((await fetch(base + '/account', { method: 'DELETE', headers: bearer(a) })).status, 200);
  assert.equal((await post(a, 'chat', ask())).status, 401);
  assert.equal((await post(b, 'grant', await proof(b, w))).status, 409);
});

test('refusals, failures, prepared answers and narrator suggestions cost no answers', async t => {
  const records = [];
  const library = { suggest: async id => id === 'name' ? 'teams' : null,
    remember: async id => records.push(id), narrate: async (...ids) => records.push(ids) };
  const results = [{ reply: null }, { reply: pipTopic('rules').answer }, { reply: 'incorrect', topic: 'name' },
    { reply: 'invalid', next: 'untrusted' }, { moderated: 'unkind' }, { reply: PIP_RETHINK, fallback: true },
    { reply: pipTopic('name').answer, topic: 'name', next: 'teams' }];
  const { base, post, status } = await start(t, { pipLibrary: library, pipChat: async () => {
    if (!results.length) throw Error();
    return results.shift();
  } });
  const s = await pipSession(base);
  for (let i = results.length; i >= 0; i--) assert.equal((await (await post(s, 'chat', ask())).json()).remaining, 5);
  const answer = await (await post(null, 'chat', ask('What is your name?'))).json();
  assert.equal(answer.next, 'teams');
  assert.deepEqual(records, ['name', ['name', 'teams']]);
  assert.equal((await status(s)).remaining, 5);
});

test('free questions do not wait for Firestore and repeated requests share a refresh', async t => {
  let reads = 0, time = Date.now();
  const first = Promise.withResolvers();
  const { post } = await start(t, { now: () => new Date(time),
    pipLibrary: { suggest: async () => ++reads === 1 ? first.promise : 'malformed' } });
  const askName = async () => (await (await post(null, 'chat', ask('What is your name?'))).json()).next;
  assert.equal(await askName(), 'beep');
  assert.equal(await askName(), 'beep');
  first.resolve('teams');
  assert.equal(await askName(), 'teams');
  assert.equal(reads, 1);
  time += 60001;
  await askName();
  assert.equal(await askName(), 'beep');
  assert.equal(reads, 2);
});

test('concurrent submissions do not spend twice, signing out cancels a pending answer', async t => {
  const started = Promise.withResolvers(), output = Promise.withResolvers();
  const { base, post, status } = await start(t, { pipChat: async () => { started.resolve(); return output.promise; } });
  const s = await pipSession(base, { subject: 'pending' });
  const pending = post(s, 'chat', ask());
  await started.promise;
  assert.equal((await post(s, 'chat', ask())).status, 409);
  assert.equal((await fetch(base + '/session', { method: 'DELETE', headers: bearer(s) })).status, 204);
  output.resolve({ reply: 'A late reply.' });
  assert.equal((await pending).status, 401);
  assert.equal((await status(await pipSignIn(base, 'pending'))).remaining, 5);
});

test('disconnecting releases an answer immediately and a late reply cannot touch its replacement', { timeout: 10000 }, async t => {
  const first = Promise.withResolvers(), second = Promise.withResolvers(), closed = Promise.withResolvers();
  const late = Promise.withResolvers(), answer = Promise.withResolvers();
  let turns = 0;
  const { base, post, status } = await start(t, { pipChat: async (_, signal) => {
    if (++turns === 1) {
      signal.addEventListener('abort', () => closed.resolve(), { once: true });
      first.resolve();
      return late.promise; // A transport that ignores cancellation.
    }
    second.resolve();
    return answer.promise;
  } });
  const session = await pipSession(base);
  const controller = new AbortController();
  const pending = fetch(base + '/pip/chat', {
    method: 'POST', headers: { ...bearer(session), origin: new URL(base).origin, 'content-type': 'application/json' },
    body: JSON.stringify(ask()), signal: controller.signal,
  });
  await first.promise;
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  await closed.promise;
  const replacement = post(session, 'chat', ask());
  await second.promise;
  late.resolve({ reply: 'Abandoned answer' });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal((await status(session)).remaining, 5);
  assert.equal((await post(session, 'chat', ask())).status, 409);
  answer.resolve({ reply: 'Replacement' });
  assert.deepEqual(await (await replacement).json(), { reply: 'Replacement', remaining: 4 });
  assert.equal(turns, 2);
});

test('daily grant survives a server restart, ignores late settlement and forgets old receipts', t => {
  const dir = mkdtempSync(join(tmpdir(), 'daily-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dbPath = join(dir, 'office.db');
  let time = Date.parse('2027-01-05T05:00:00Z');
  const now = () => new Date(time);
  let db = new DatabaseSync(dbPath), ledger = createPipCredits(db, now);
  assert.ok(ledger.claim('2027-01-05', 'a', 'w', 'r'));
  assert.ok(!ledger.claim('2027-01-05', 'b', 'v', 'r'));
  const turn = ledger.reserve('a');
  assert.equal(turn(true), 4);
  assert.equal(turn(true), null);
  const expired = ledger.reserve('a');
  time += 120000;
  assert.equal(expired(true), null);
  const late = ledger.reserve('a');
  time += 121000;
  const fresh = ledger.reserve('a');
  assert.equal(late(true), null);
  assert.equal(fresh(false), 4);
  db.close();
  db = new DatabaseSync(dbPath);
  ledger = createPipCredits(db, now);
  assert.equal(ledger.balance('a').remaining, 4);
  time += 86400000;
  ledger.prune();
  assert.equal(db.prepare('SELECT count(*) AS n FROM pip_credits').get().n, 0);
  db.close();
});
