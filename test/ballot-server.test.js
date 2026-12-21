import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdtempSync, rmSync, statSync, chmodSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from '../server/server.js';
import { createAccounts } from '../server/auth.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { createFirestoreStore } from '../server/storage/firestore.js';
import { memoryFirestore } from './support/fake-firestore.js';
import { pipPost } from './support/pip-session.js';
import { addressFromPublicKey, adr036SignDoc, dayProof } from '../server/dao.js';
import { BALLOT_MS, ballotMessage, ballotReceipt } from '../public/ballot-words.js';
import { DAY, KEEP_MS, memberKey } from '../server/ballot-audit.js';
import { openBallotJournal } from '../server/ballot-journal.js';
import { reviewExport } from '../server/ballot-admin.js';

const start = Date.parse('2027-01-10T09:00:00.000Z'), close = start + 14 * DAY;
const iso = time => new Date(time).toISOString();
const proposal = { id: 'replay', round: 1, title: 'Caption replay', summary: 'Should captions be replayable?',
  opensAt: iso(start), closesAt: iso(close) };
const route = '/dao/v1/ballot/';
const drawings = { small: '11000000'.repeat(2) + '0'.repeat(48), big: '0'.repeat(256), guess: 'lives' };

// Ephemeral in-process test wallet. No real accounts or external services.
function holder() {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'secp256k1' });
  const { x, y } = publicKey.export({ format: 'jwk' });
  const key = Buffer.concat([Buffer.from([2 + (Buffer.from(y, 'base64url')[31] & 1)]), Buffer.from(x, 'base64url')]);
  const address = addressFromPublicKey(key);
  return { address, accountId: randomBytes(12).toString('hex'), joinedAt: iso(start - 500 * DAY),
    publicKey: key.toString('base64'), sign: text => sign('sha256', adr036SignDoc(address, text),
      { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64') };
}
const entry = ({ accountId, address, joinedAt }) => ({ accountId, address, joinedAt });

async function fixture(t, { backend = 'sqlite', count = 1, realGames = false, enabled = true, file = ':memory:' } = {}) {
  let time = start - 9 * DAY;
  const now = () => new Date(time);
  const participants = Array.from({ length: count }, holder);
  const plan = { proposal, roster: participants.map(entry) };
  const journal = enabled ? openBallotJournal(file, now, plan) : null;
  const store = backend === 'sqlite' ? createSqliteStore({ dbPath: ':memory:' }) : createFirestoreStore({ client: memoryFirestore() });
  const accountSecret = randomBytes(32).toString('hex');
  const accounts = createAccounts({ store, secret: accountSecret, now });
  const server = createServer({ store, accountSecret, now, requireAccount: true, ballotJournal: journal, pipWriter: null, pipChat: null });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.listening && server.close());
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const results = () => fetch(base + route + 'results');
  const games = new Map();
  if (!realGames) t.mock.method(store, 'gamesOf', async (tag, limit) => {
    assert.equal(limit, 64);
    return games.get(tag);
  });
  const voters = [];
  for (const w of participants) {
    const tag = randomBytes(8).toString('hex'), address = w.address;
    const userId = '0_' + String(voters.length).padStart(6, '0');
    const owner = { id: w.accountId, subHash: randomBytes(32).toString('hex'), tag, userId, wallet: address,
      human: 'unverified', humanAt: null, mfa: 'google', createdAt: w.joinedAt, lastAt: now().toISOString() };
    await store.saveAccount(owner);
    await store.saveProfile({ address, publicKey: w.publicKey, name: null, handle: 'Sky', joinedAt: w.joinedAt });
    const session = (await accounts.startSession(owner.id)).token;
    const post = (action, extra = {}, token = session, origin) => pipPost(base, route + action, { adult: true, address, ...extra }, token, origin);
    const input = { id: proposal.id, round: 1, choice: 'yes', disclosed: true };
    const prepare = async (choice = 'yes') => {
      const request = { ...input, choice };
      const challenge = await post('challenge', request);
      assert.equal(challenge.status, 200);
      const body = await challenge.json();
      assert.equal(body.message, ballotMessage({ proposal, choice, address, ...body }));
      const signed = { nonce: body.nonce, publicKey: w.publicKey, signature: w.sign(body.message) };
      return { ...request, ...signed };
    };
    const rows = Array.from({ length: 7 }, (_, i) => {
      const g = { ...drawings, tag, userId, wallet: address, crypto: true, ageGroup: null, profileVersion: 1,
        id: 'L-AAAAA' + (i + 2), createdAt: iso(start - (i + 1) * DAY), alive: true, generations: 1 };
      return { ...g, proof: dayProof(g) };
    });
    games.set(tag, rows);
    voters.push({ post, input, prepare, session, w, owner, rows });
  }
  return { voters, base, results, store, journal, now, server, accounts, at: ms => { time = ms; } };
}

for (const backend of ['sqlite','firestore']) {
  test(backend + ' adult membership and seven actual shares permit one signed advisory vote', async t => {
    const { voters: [v], at, base, results, journal } = await fixture(t, { backend, realGames: true });
    assert.equal((await v.post('challenge', v.input)).status, 409);
    for (let i = 7; i >= 1; i--) {
      at(start - i * DAY);
      const r = await pipPost(base, '/mosaics', { ...drawings, wallet: v.w.address }, v.session);
      assert.equal(r.status, 201);
    }
    at(start);
    const status = await v.post('status');
    assert.equal(status.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await status.json(), { enabled: true, proposal, phase: 'open', eligible: true, receipt: null, totals: null });
    const a = await v.prepare(), b = await v.prepare('no');
    const replies = await Promise.all([v.post('cast', a), v.post('cast', b)]);
    assert.deepEqual(replies.map(r => r.status).sort(), [200,409]);
    const { receipt } = await replies.find(r => r.ok).json();
    assert.equal((await v.post('cast', a)).status, 409);
    assert.equal((await v.post('challenge', v.input)).status, 409);
    assert.equal((await (await v.post('status')).json()).receipt, receipt);
    const proof = await (await v.post('proof')).json();
    assert.deepEqual(Object.keys(proof).sort(), ['message','publicKey','receipt','signature']);
    assert.equal(await ballotReceipt(proof), receipt);
    assert.equal((await results()).status, 404);
    assert.throws(() => journal.exportClosed());
    at(close);
    assert.equal((await results()).status, 404, 'small group stays private');
    assert.equal((await (await v.post('status')).json()).totals, null);
    assert.equal(journal.exportClosed().record.votes.length, 1);
  });
}

test('default off, all v1 reads are adult-only and no web recount exists', async t => {
  const { voters: [v], results, base } = await fixture(t, { enabled: false });
  assert.deepEqual(await (await v.post('status')).json(), { enabled: false });
  assert.equal((await v.post('challenge', v.input)).status, 503);
  assert.equal((await results()).status, 404);
  for (const origin of ['https://malign.me','https://malign.tech']) {
    for (const path of ['overview','ballot/results']) {
      assert.equal((await fetch(base + '/dao/v1/' + path, { headers: { origin } })).status, 403);
    }
    assert.equal((await v.post('status', {}, v.session, origin)).status, 403);
  }
  assert.equal((await v.post('export')).status, 404);
  assert.equal((await v.post('recount')).status, 404);
});

test('require disclosure, correct session, matching proposal and an unaltered single-use proof', async t => {
  const { voters: [v], accounts, at } = await fixture(t);
  at(start);
  assert.equal((await v.post('status', {}, null)).status, 401);
  assert.equal((await v.post('status', { adult: false })).status, 403);
  assert.equal((await v.post('status', { age: 15 })).status, 403);
  assert.equal((await v.post('status', { address: holder().address })).status, 403);
  assert.equal((await v.post('challenge', { ...v.input, disclosed: false })).status, 403);
  assert.equal((await v.post('challenge', { ...v.input, round: 2 })).status, 409);
  assert.equal((await v.post('challenge', { ...v.input, weight: 99 })).status, 400);
  const first = await v.prepare();
  const otherSession = (await accounts.startSession(v.owner.id)).token;
  assert.equal((await v.post('cast', first, otherSession)).status, 403);
  assert.equal((await v.post('cast', { ...first, choice: 'no' })).status, 403);
  assert.equal((await v.post('cast', first)).status, 403);
  const second = await v.prepare();
  assert.equal((await v.post('cast', { ...second, signature: v.w.sign('another purpose') })).status, 403);
  assert.equal((await v.post('cast', second)).status, 403);
  const third = await v.prepare();
  at(start + BALLOT_MS);
  assert.equal((await v.post('cast', third)).status, 403);
  at(close - 1000);
  const last = await v.prepare();
  at(close);
  assert.equal((await v.post('cast', last)).status, 409);
});

test('incomplete history, sleeping, post-opening shares, wallet change and leaving fail closed', async t => {
  const { voters: [v], at, store } = await fixture(t);
  at(start + DAY);
  const eligible = async () => (await (await v.post('status')).json()).eligible;
  const original = v.rows[0];
  for (const change of [{ userId: '0_999999' }, { wallet: holder().address }, { profileVersion: undefined },
    { ageGroup: '16-17' }, { createdAt: v.rows[1].createdAt }, { createdAt: iso(start) }]) {
    v.rows[0] = { ...original, ...change };
    v.rows[0].proof = dayProof(v.rows[0]);
    assert.equal(await eligible(), false);
  }
  v.rows[0] = original;
  const recent = structuredClone(v.rows);
  for (const g of v.rows) {
    g.createdAt = iso(Date.parse(g.createdAt) - 365 * DAY);
    g.proof = dayProof(g);
  }
  assert.equal(await eligible(), false);
  v.rows.splice(0, 7, ...recent);
  const cast = await v.prepare();
  await store.deleteProfile(v.w.address);
  assert.equal((await v.post('cast', cast)).status, 403);
  await store.saveProfile({ address: v.w.address, publicKey: v.w.publicKey, handle: 'Sky', name: null, joinedAt: iso(start) });
  assert.equal((await v.post('cast', cast)).status, 403);
});

test('a different account linking the same address cannot vote or recover another member’s proof', async t => {
  const { voters: [v], at, accounts, store } = await fixture(t);
  at(start);
  const next = { ...v.owner, id: randomBytes(12).toString('hex'), subHash: randomBytes(32).toString('hex'),
    tag: randomBytes(8).toString('hex'), userId: '0_000099' };
  await store.saveAccount(next);
  const other = (await accounts.startSession(next.id)).token;
  assert.equal((await (await v.post('status', {}, other)).json()).eligible, false);
  assert.equal((await v.post('challenge', v.input, other)).status, 403);
  assert.equal((await v.post('cast', await v.prepare())).status, 200);
  assert.equal((await v.post('proof', {}, other)).status, 404);
  assert.equal((await (await v.post('status', {}, other)).json()).receipt, null);
});

test('losing an active link during the eligibility recheck stops a pending cast', async t => {
  const { voters: [v], at, store } = await fixture(t);
  at(start);
  const cast = await v.prepare();
  store.gamesOf.mock.mockImplementationOnce(async () => {
    await store.forgetWallet(v.w.address);
    return v.rows;
  });
  assert.equal((await v.post('cast', cast)).status, 403);
});

test('five signatures survive restart as sorted receipt hashes, private recount ends after 30 days', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'pilot-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'pilot.db');
  const { voters, at, now, journal, server, results } = await fixture(t, { count: 5, file });
  assert.equal(statSync(file).mode & 0o777, 0o600);
  at(start);
  const receipts = [];
  for (const [i, v] of voters.entries()) {
    const vote = await v.prepare(['yes','no','abstain','yes','yes'][i]);
    const response = await v.post('cast', vote);
    assert.equal(response.status, 200);
    receipts.push((await response.json()).receipt);
  }
  assert.equal((await results()).status, 404);
  at(close);
  const published = await results();
  assert.equal(published.headers.get('cache-control'), 'no-store');
  const expected = { proposal, totals: { yes: 3, no: 1, abstain: 1 }, receipts: receipts.sort() };
  assert.deepEqual(await published.json(), expected);
  const review = journal.exportClosed();
  assert.deepEqual(reviewExport(review, close), expected.totals);
  for (const change of [r => r.record.votes.pop(), r => { r.record.votes[0].choice = 'invalid'; },
    r => { r.record.roster[0].member = 'bad'; }, r => { r.result.totals.yes++; }]) {
    const copy = structuredClone(review);
    change(copy);
    assert.throws(() => reviewExport(copy, close));
  }
  await new Promise(resolve => server.close(resolve));
  const reopened = openBallotJournal(file, now);
  assert.deepEqual(reopened.results(), expected);
  const { accountId, address } = voters[0].w;
  const key = memberKey(proposal, accountId);
  assert.ok(reopened.proof(key, address));
  at(close + KEEP_MS);
  reopened.sweep();
  assert.equal(reopened.entry(key, address), null);
  assert.equal(reopened.proof(key, address), null);
  assert.throws(() => reopened.exportClosed());
  assert.throws(() => reviewExport(review, close + KEEP_MS));
  assert.deepEqual(reopened.results(), expected);
  reopened.close();
  assert.equal(readFileSync(file).includes(address), false);
  const retired = openBallotJournal(file, now);
  assert.deepEqual(retired.results(), expected, 'public counts survive reopening after erasure');
  assert.throws(() => retired.exportClosed());
  retired.close();
  chmodSync(file, 0o644);
  assert.throws(() => openBallotJournal(file, now));
});

// Model a restored private file using generated fixtures only. The handle is
// always closed before the journal is reopened by the service.
function restoredFile(file, operation) {
  const db = new DatabaseSync(file);
  try { return operation(db); } finally { db.close(); }
}

test('a restored active round checks the complete roster and the 14-day window before serving', t => {
  const dir = mkdtempSync(join(tmpdir(), 'pilot-restore-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'round.db');
  const roster = [entry(holder())];
  openBallotJournal(file, () => new Date(start - DAY), { proposal, roster }).close();
  const reopen = () => openBallotJournal(file, () => new Date(start));
  const active = reopen();
  assert.equal(active.phase(), 'open');
  active.close();
  restoredFile(file, db => db.prepare('UPDATE roster SET joinedAt=?').run(iso(start - DAY)));
  assert.throws(reopen, /Cannot open pilot journal/);
  restoredFile(file, db => {
    db.prepare('UPDATE roster SET joinedAt=?').run(roster[0].joinedAt);
    db.prepare('UPDATE pilot SET proposal=?').run(JSON.stringify({ ...proposal, closesAt: iso(close - DAY) }));
  });
  assert.throws(reopen, /Cannot open pilot journal/);
});

test('small private counts remain reviewable until expiry, then disappear even from older purged files', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'pilot-small-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'round.db');
  const { voters: [v], at, now, server } = await fixture(t, { file });
  at(start);
  const { receipt } = await (await v.post('cast', await v.prepare())).json();
  await new Promise(resolve => server.close(resolve));
  const reopened = openBallotJournal(file, now);
  assert.equal(reopened.phase(), 'open');
  assert.equal(reopened.proof(memberKey(proposal, v.w.accountId), v.w.address).receipt, receipt);
  at(close + KEEP_MS - 1);
  const review = reopened.exportClosed();
  assert.deepEqual(reviewExport(review, now().getTime()), { yes: 1, no: 0, abstain: 0 });
  assert.equal(reopened.results(), null);
  at(close + KEEP_MS);
  assert.equal(reopened.entry(memberKey(proposal, v.w.accountId), v.w.address), null);
  assert.throws(() => reopened.exportClosed());
  reopened.close();
  const cleared = () => {
    assert.equal(restoredFile(file, db => db.prepare('SELECT result FROM pilot').get().result), 'null');
    assert.equal(readFileSync(file).includes(receipt), false);
  };
  cleared();
  // An older version kept the private result while erasing the votes.
  restoredFile(file, db => db.prepare('UPDATE pilot SET result=?').run(JSON.stringify(review.result)));
  for (let i = 0; i < 2; i++) {
    const retired = openBallotJournal(file, now);
    assert.equal(retired.results(), null);
    at(start);
    assert.equal(retired.phase(), 'closed', 'a clock correction cannot reopen the round');
    retired.close();
    cleared();
  }
});

test('a restored count must match its records but a mismatch cannot delay overdue erasure', t => {
  const dir = mkdtempSync(join(tmpdir(), 'pilot-seal-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'round.db');
  const roster = [entry(holder())];
  let time = start - DAY;
  const now = () => new Date(time);
  const journal = openBallotJournal(file, now, { proposal, roster });
  time = close;
  const { result } = journal.exportClosed();
  journal.close();
  result.totals.yes++;
  restoredFile(file, db => db.prepare('UPDATE pilot SET result=?').run(JSON.stringify(result)));
  assert.throws(() => openBallotJournal(file, now), /Cannot open pilot journal/);
  time = close + KEEP_MS;
  const retired = openBallotJournal(file, now);
  assert.equal(retired.results(), null);
  assert.equal(retired.entry(memberKey(proposal, roster[0].accountId), roster[0].address), null);
  assert.throws(() => retired.exportClosed());
  retired.close();
});

test('a late or duplicate roster cannot open or reset the round', () => {
  const first = entry(holder()), second = entry(holder());
  const open = (roster, time = start - 1) => openBallotJournal(':memory:', () => new Date(time), { proposal, roster });
  assert.throws(() => open([first], start));
  assert.throws(() => open([{ ...first, joinedAt: iso(start - 29 * DAY) }]));
  assert.throws(() => open([first,{ ...second, address: first.address }]));
  assert.throws(() => open([first,{ ...second, accountId: first.accountId }]));
  assert.throws(() => open([{ ...first, extra: true }]));
});

for (const backend of ['sqlite', 'firestore']) {
  test(backend + ' lost replies, threshold, changed rounds, withdrawal/rejoin and exact review expiry agree with shared helpers', async t => {
    const { countEvidence, reviewEndsAt } = await import('../public/pilot-data.js');
    // 4-vote round remains unpublished at close and after review expiry.
    const small = await fixture(t, { backend, count: 4 });
    small.at(start - 1);
    assert.equal((await (await small.voters[0].post('status')).json()).phase, 'upcoming');
    small.at(start);
    for (const v of small.voters) {
      const cast = await v.post('cast', await v.prepare('yes'));
      assert.equal(cast.status, 200);
      await cast.body.cancel();
    }
    small.at(close);
    assert.equal((await small.results()).status, 404);
    assert.equal((await (await small.voters[0].post('status')).json()).totals, null);
    small.at(Date.parse(reviewEndsAt(proposal.closesAt)));
    const smallSession = (await small.accounts.startSession(small.voters[0].owner.id)).token;
    assert.equal((await small.voters[0].post('proof', {}, smallSession)).status, 404);
    assert.equal((await small.results()).status, 404);

    // 5-vote round: undelivered cast, lost reply recovery, changed round, withdrawal/rejoin, exact expiry, retained aggregate.
    const { voters, at, results, store, accounts } = await fixture(t, { backend, count: 5 });
    at(start);
    // Undelivered request: challenge issued, cast never sent; status still reports eligible with no receipt.
    const unsent = await voters[0].prepare('abstain');
    const beforeCast = await (await voters[0].post('status')).json();
    assert.equal(beforeCast.eligible, true);
    assert.equal(beforeCast.receipt, null);
    // Changed round id/number rejected with 409.
    assert.equal((await voters[0].post('challenge', { ...voters[0].input, id: 'other' })).status, 409);
    assert.equal((await voters[0].post('cast', { ...unsent, round: 2 })).status, 409);
    // Accepted cast whose reply is dropped: recovered via status read only; repeat cast & new challenge refused (one final vote).
    const dropped = await voters[0].post('cast', unsent);
    assert.equal(dropped.status, 200);
    await dropped.body.cancel();
    const recovered = await (await voters[0].post('status')).json();
    assert.equal(recovered.eligible, false);
    assert.match(recovered.receipt, /^[a-f0-9]{64}$/);
    assert.equal((await voters[0].post('cast', unsent)).status, 409);
    assert.equal((await voters[0].post('challenge', voters[0].input)).status, 409);

    for (const [i, choice] of ['yes', 'yes', 'no', 'abstain'].entries()) {
      assert.equal((await voters[i + 1].post('cast', await voters[i + 1].prepare(choice))).status, 200);
    }
    // Withdrawal and rejoining end retrieval rights for voters[1] while preserving their vote in the aggregate.
    at(start + DAY);
    await store.deleteProfile(voters[1].w.address);
    assert.equal((await voters[1].post('proof')).status, 403);
    assert.equal((await voters[1].post('status')).status, 403);
    await store.saveProfile({ address: voters[1].w.address, publicKey: voters[1].w.publicKey, handle: 'Sky', name: null, joinedAt: iso(start + DAY) });
    assert.equal((await voters[1].post('proof')).status, 403);
    assert.equal((await voters[1].post('status')).status, 403);

    // 14-day boundary: unpublished 1 ms before closing, published at exact closing instant.
    at(close - 1);
    assert.equal((await results()).status, 404);
    at(close);
    const pubResp = await results();
    assert.equal(pubResp.status, 200);
    const pub = await pubResp.json();
    const closedStatus = await (await voters[0].post('status')).json();
    assert.equal(countEvidence(pub, { proposal: closedStatus.proposal, totals: closedStatus.totals, receipt: closedStatus.receipt }, close), 'included');
    assert.equal(countEvidence(pub, { proposal: { ...closedStatus.proposal, round: 2 }, totals: closedStatus.totals, receipt: closedStatus.receipt }, close), 'different-round');

    // Exact 30-day expiry boundary matches reviewEndsAt(proposal.closesAt).
    const deadlineMs = Date.parse(reviewEndsAt(proposal.closesAt));
    assert.equal(deadlineMs, close + KEEP_MS);
    at(deadlineMs - 1);
    const reviewSession = (await accounts.startSession(voters[0].owner.id)).token;
    assert.equal((await voters[0].post('proof', {}, reviewSession)).status, 200);
    at(deadlineMs);
    assert.equal((await voters[0].post('proof', {}, reviewSession)).status, 404);
    const afterExpiry = await (await voters[0].post('status', {}, reviewSession)).json();
    assert.equal(afterExpiry.receipt, null);
    assert.deepEqual(afterExpiry.totals, pub.totals);
    assert.deepEqual(await (await results()).json(), pub);
  });
}
