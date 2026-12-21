import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipTopic, PIP_RETHINK, PIP_FAQ } from '../public/pip-chat.js';
import { createServer } from '../server/server.js';
import { createPipCredits, dailyAnswers } from '../server/pip-credits.js';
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

test('reviewed FAQ aliases cost no chat grant and never trigger a live call', async t => {
  let calls = 0;
  const { post } = await start(t, { pipChat: async () => { calls++; return { reply: null }; } });
  const alias = 'How can my team score?';
  const response = await post(null, 'chat', ask(alias));
  assert.equal(response.status, 200);
  const { answer: reply, next } = pipTopic('teams');
  assert.deepEqual(await response.json(), { topic: 'teams', reply, next });
  const name = await post(null, 'chat', ask('What should I call you?'));
  assert.equal((await name.json()).topic, 'name');
  assert.equal((await post(null, 'chat', ask(alias + ' And what else?'))).status, 401);
  assert.equal((await post(null, 'chat', ask(alias), 'https://malign.me')).status, 403);
  assert.equal(calls, 0);
});

test('only signed-in adults on game origins can start a live turn', async t => {
  const { base, post } = await start(t);
  const a = await pipSignIn(base);
  for (const action of ['challenge', 'grant', 'credits', 'chat']) {
    assert.equal((await post(null, action, action === 'chat' ? ask() : {})).status, 401);
    assert.equal((await post(a, action, { adult: false })).status, 403);
    assert.equal((await post(a, action, {}, 'https://malign.tech')).status, 403);
  }
  assert.equal((await (await post(a, 'chat', ask())).json()).remaining, 0);
  assert.equal((await post(a, 'chat', ask())).status, 429);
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
  assert.deepEqual(await status(a), { day: '2027-01-31', active: true, limit: 3, remaining: 3, granted: false, canGrant: true, enabled: true });
  for (const expected of [2, 1, 0]) assert.equal((await (await post(b, 'chat', ask())).json()).remaining, expected);
  assert.equal((await post(a, 'chat', ask())).status, 429);
  assert.equal((await post(a, 'grant', await proof(a, wallet))).status, 200);
  assert.equal((await status(b)).remaining, 2);
  assert.equal((await status(a)).canGrant, false);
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
  assert.equal((await status(a)).granted, false);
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
  const library = { lookup: async () => null,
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
  assert.equal(answer.next, 'beep');
  assert.deepEqual(records, []);
  assert.equal((await status(s)).remaining, 5);
});

test('a single read-only preload is independent of every visitor and never blocks free questions', async t => {
  const reads = [];
  const first = Promise.withResolvers();
  const { post } = await start(t, { pipLibrary: { lookup: async id => { reads.push(id); return first.promise; } } });
  const askName = async () => (await (await post(null, 'chat', ask('What is your name?'))).json()).next;
  assert.deepEqual(reads, PIP_FAQ.map(entry => entry.id));
  assert.equal(await askName(), 'beep');
  first.resolve({ ...pipTopic('name'), next: 'teams', answer: 'Not reviewed' });
  assert.equal(await askName(), 'beep');
  assert.equal(reads.length, PIP_FAQ.length);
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

test('other accounts have one UTC answer without a grant or quiz, and cannot choose a sign-in method in the request', async t => {
  const { base, post, status } = await start(t, { pipGrant: null });
  const a = await pipSignIn(base, 'shared'), b = await pipSignIn(base, 'shared');
  assert.equal((await status(a)).remaining, 1);
  assert.equal((await status(a)).canGrant, false);
  assert.equal((await post(a, 'challenge', { address: 'unverified' })).status, 503);
  assert.equal((await post(a, 'chat', { ...ask(), mfa: 'firebase' })).status, 400);
  assert.equal((await (await post(a, 'chat', ask())).json()).remaining, 0);
  assert.equal((await post(b, 'chat', ask())).status, 429);
  assert.equal((await status(await pipSignIn(base))).remaining, 1);
  assert.equal((await (await fetch(base + '/account/export', { headers: bearer(a) })).json()).pipAllowance.remaining, 0);
  assert.equal((await fetch(base + '/account', { method: 'DELETE', headers: bearer(a) })).status, 200);
  assert.equal((await post(b, 'chat', ask())).status, 401);
});

test('operator limits fail closed on invalid input and cannot exceed the reviewed limits', () => {
  const policy = value => dailyAnswers({ PIP_FIREBASE_DAILY_ANSWERS: value, PIP_REGISTERED_DAILY_ANSWERS: value });
  for (const bad of ['', ' ', '-3', '3.2', '4days', '100', '0']) {
    assert.equal(policy(bad)('firebase'), 0);
    assert.equal(policy(bad)('google'), 0);
  }
  assert.equal(policy('2')('firebase'), 2);
  assert.equal(policy('9')('firebase'), 3);
  assert.equal(policy('2')('google'), 1);
  assert.equal(dailyAnswers()('Firebase'), 1);
});

test('a late grant preserves pending turns, erasure removes the base record and invalidates outstanding work', t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  let time = Date.parse('2027-01-05T05:00:00Z');
  const ledger = createPipCredits(db, () => new Date(time));
  const size = () => db.prepare('SELECT COUNT(*) AS n FROM pip_credits').get().n;
  const { day } = ledger.balance('a', 3);
  assert.equal(size(), 0);
  assert.equal(ledger.reserve('a', 3, day)(true), 2);
  const pending = ledger.reserve('a', 3, day);
  assert.ok(ledger.claim(day, 'a', 'w', 'r'));
  assert.equal(ledger.reserve('a', 3, day), null);
  assert.equal(pending(true), 3);
  const another = ledger.reserve('b', 1, day);
  assert.equal(ledger.claim(day, 'b', 'w', 'x'), false);
  assert.equal(ledger.claim(day, 'b', 'v', 'r'), false);
  ledger.erase('b');
  assert.equal(another(true), null);
  assert.equal(size(), 1);
  ledger.erase('a');
  const orphan = db.prepare('SELECT owner,used,pending,expires FROM pip_credits').get();
  assert.deepEqual({ ...orphan }, { owner: null, used: 0, pending: null, expires: 0 });
  assert.equal(ledger.claim(day, 'b', 'w', 'r'), false);
  const beforeMidnight = ledger.reserve('c', 1);
  time += 86400000;
  assert.equal(beforeMidnight(true), null);
  assert.equal(ledger.reserve('c', 1, day), null);
  assert.equal(size(), 0);
});

test('every prepared answer works before login, after exhaustion and offline, with no paid call', async t => {
  let calls = 0;
  const { base, post } = await start(t, { pipChat: async () => { calls++; return { reply: 'A new answer' }; } });
  const s = await pipSignIn(base);
  assert.equal((await post(s, 'chat', ask())).status, 200);
  for (const session of [null, s]) {
    for (const topic of PIP_FAQ) {
      const result = await (await post(session, 'chat', ask(topic.question))).json();
      assert.deepEqual(result, { reply: topic.answer, topic: topic.id, next: topic.next });
    }
  }
  assert.equal(calls, 1);
});

test('a prepared reply without a planner still has its public topic, and only the answer reaches the player', async t => {
  const fixed = pipTopic('rules');
  const results = [{ reply: ' ' + fixed.answer + '  ' }, { reply: '  ' }, { reply: PIP_RETHINK },
    { reply: null, voiceless: { until: 'not a date' } }, { reply: 'Follow the guide.', next: 'beep' }];
  const { base, post } = await start(t, { pipChat: async () => ({ ...results.shift(), debug: 'internal' }) });
  const session = await pipSignIn(base);
  const request = async () => (await post(session, 'chat', ask())).json();
  assert.deepEqual(await request(), { reply: fixed.answer, topic: 'rules', next: fixed.next, remaining: 1 });
  assert.deepEqual(await request(), { reply: null, remaining: 1 });
  assert.deepEqual(await request(), { reply: PIP_RETHINK, fallback: true, remaining: 1 });
  assert.deepEqual(await request(), { reply: null, remaining: 1 });
  assert.deepEqual(await request(), { reply: 'Follow the guide.', next: 'beep', remaining: 0 });
});

test('two connections see the same daily allowance, even while the other one confirms a grant or erases a player', t => {
  const dir = mkdtempSync(join(tmpdir(), 'shared-turn-'));
  const file = join(dir, 'office.db');
  const db1 = new DatabaseSync(file), db2 = new DatabaseSync(file);
  t.after(() => { db1.close(); db2.close(); rmSync(dir, { recursive: true, force: true }); });
  const now = () => new Date('2027-01-05T05:00:00Z');
  const a = createPipCredits(db1, now), b = createPipCredits(db2, now);
  const { day } = a.balance('player', 3);
  assert.equal(a.reserve('player', 3, day)(true), 2);
  const pending = b.reserve('player', 3, day);
  assert.equal(a.reserve('player', 3, day), null);
  assert.equal(a.claim(day, 'player', 'wallet', 'proof'), true);
  assert.equal(b.balance('player', 3).remaining, 4);
  assert.equal(a.reserve('player', 3, day), null);
  assert.equal(pending(true), 3);
  assert.equal(b.claim(day, 'player', 'another', 'different'), false);
  assert.equal(a.reserve('player', 3, day)(false), 3);
  const finishing = a.reserve('player', 3, day);
  b.erase('player');
  assert.equal(finishing(true), null);
  assert.equal(a.claim(day, 'other', 'wallet', 'proof'), false);
  assert.equal(b.balance('other', 1).remaining, 1);
});

test('the public pool and signed grants pause together without losing personal credit or contacting the chain', async t => {
  let day = 1, lookedUp = 0;
  const { base, post, status, proof } = await start(t, {
    now: () => new Date(Date.UTC(2027, 0, day)), chatDailyCap: 1,
    pipGrant: { chainId: 'pion-1', check: async () => { lookedUp++; return null; } },
  });
  const a = await pipSignIn(base), b = await pipSignIn(base), wallet = pipWallet();
  const pool = async () => (await (await fetch(base + '/pip/love-pool')).json()).state;
  assert.equal(await pool(), 'open');
  assert.equal((await status(b)).canGrant, true);
  const started = await proof(b, wallet);
  assert.equal((await (await post(a, 'chat', ask())).json()).remaining, 0);
  assert.equal(await pool(), 'day');
  const paused = await status(b);
  assert.equal(paused.enabled, false);
  assert.equal(paused.canGrant, false);
  assert.equal(paused.remaining, 1);
  assert.equal((await post(b, 'challenge', { address: wallet.address })).status, 503);
  assert.equal((await post(b, 'grant', started)).status, 503);
  assert.equal(lookedUp, 0);
  assert.equal((await (await post(b, 'chat', ask('Who is Beep?'))).json()).topic, 'beep');
  day++;
  assert.equal(await pool(), 'open');
  assert.equal((await status(b)).canGrant, true);
  assert.equal((await status(b)).remaining, 1);
});

test('a short look-alike of one reviewed question is answered for free, anything wider still goes live', async t => {
  let calls = 0;
  const { base, post } = await start(t, { pipChat: async () => { calls++; return { reply: 'A new answer' }; } });
  for (const [text, id] of [['how can i play', 'rules'], ['tell me about the dao', 'dao'], ['how does the love pool work exactly', 'pool']]) {
    const topic = pipTopic(id);
    assert.deepEqual(await (await post(null, 'chat', ask(text))).json(), { reply: topic.answer, topic: id, next: topic.next }, text);
  }
  assert.equal(calls, 0);
  for (const text of ['how do teams work in the dao', 'help me', 'what is your favourite colour']) {
    const s = await pipSignIn(base); // a fresh account, since other adults have one live answer a day
    assert.equal((await (await post(s, 'chat', ask(text))).json()).reply, 'A new answer', text);
  }
  assert.equal(calls, 3);
});
