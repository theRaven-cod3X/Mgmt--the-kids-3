// Test the rehearsal against SQLite with a controlled clock. These are
// synthetic, already verified identities at the chamber's internal boundary.
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createChamber } from '../server/chamber.js';

const DAY = 86_400_000, genesis = Date.UTC(2027, 3, 25), start = genesis + 40 * DAY;
function member(n, { joined = genesis, playDays = 7 } = {}) {
  const account = { id: 'login-' + n, wallet: 'wallet-' + n };
  return { account, standing: { address: account.wallet, handle: 'Comet ' + n, joinedAt: new Date(joined).toISOString(), playDays } };
}
const founder = member(0);
const proposal = topic => ({ type: 'propose', topic, reason: 'open' });
const sign = ref => ({ type: 'support', ref });
const opinion = (ref, choice) => ({ type: 'position', ref, choice, reason: 'access' });
const ballot = (ref, choice) => ({ type: 'ballot', ref, choice });

function fixture(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const secret = randomBytes(32).toString('hex');
  const author = createHmac('sha256', secret).update('civic/v1/author/' + founder.account.id).digest('hex');
  const options = { secret, author, genesis, rehearsal: true };
  let chamber = createChamber(db, options);
  const run = (who, at, action, members = 20) =>
    chamber.run(who?.account ?? null, who?.standing ?? null, at, members, action);
  return { db, run, forgetAccount: chamber.forgetAccount, forgetWallet: chamber.forgetWallet,
    reopen() { chamber = createChamber(db, options); } };
}

test('initiatives require reviewed choices and distinct wallet signatures before submission', t => {
  const { run, forgetWallet } = fixture(t);
  const proposer = member(1);
  assert.equal(run(proposer, genesis - 1, proposal('guide')), null);
  for (const action of [proposal('other'), { ...proposal('guide'), reason: 'free text' },
    { ...proposal('guide'), submitted: start }, { ...proposal('guide'), seat: 'founder' }]) {
    assert.equal(run(proposer, start, action), null);
  }
  const [m] = run(proposer, start, proposal('guide'), 1001).motions;
  assert.equal(m.proposer, 'Comet 1');
  assert.deepEqual([m.stage, m.needed, m.signatures, m.signed, m.opens, m.closes], ['initiative', 11, 1, true, null, null]);
  assert.equal(run(founder, start, proposal('guide')), null);
  assert.equal(run(founder, start, opinion(m.ref, 'for')), null);
  const alias = { ...proposer, account: { ...proposer.account, id: 'other-login' } };
  assert.equal(run(alias, start, sign(m.ref)), null);
  for (let i = 2; i <= 10; i++) run(member(i), start, sign(m.ref), 1001);
  forgetWallet(member(2).account.wallet, start);
  assert.equal(run(null, start).motions[0].signatures, 9);
  const [waiting] = run(member(11), start, sign(m.ref), 1001).motions;
  assert.equal(waiting.stage, 'initiative');
  const submitted = start + 2 * DAY;
  const [ready] = run(member(12), submitted, sign(m.ref), 1001).motions;
  assert.deepEqual([ready.stage, ready.signatures, ready.opens, ready.closes],
    ['deliberation', 11, submitted + 21 * DAY, submitted + 35 * DAY]);
  assert.equal(run(member(13), submitted, sign(m.ref)), null);
  forgetWallet(proposer.account.wallet, submitted);
  assert.equal(run(null, submitted).motions[0].signatures, 11);
  assert.equal(run(null, ready.opens).motions[0].stage, 'voting', 'a missing opinion never blocks the vote');
});

test('a founding opinion names its seat and reason, with one public recusal and no client-supplied identity', t => {
  const { run } = fixture(t);
  const [m] = run(founder, start, proposal('access')).motions;
  assert.equal(m.stage, 'deliberation');
  assert.equal(m.needed, 0);
  assert.equal(run(member(1), start, opinion(m.ref, 'for')), null);
  for (const action of [opinion(m.ref, 'unknown'), { ...opinion(m.ref, 'for'), reason: 'private message' },
    { ...opinion(m.ref, 'for'), seat: 'music' }, { ...opinion(m.ref, 'for'), handle: 'someone else' }]) {
    assert.equal(run(founder, start, action), null);
  }
  const [recused] = run(founder, m.opens - 1, opinion(m.ref, 'recuse')).motions;
  assert.equal(recused.position, true);
  assert.equal(run(founder, m.opens - 1, opinion(m.ref, 'against')), null);
  const guest = run(null, m.opens).motions[0];
  assert.equal(guest.position, false);
  assert.deepEqual(guest.opinions, [{ seat: 'founder', handle: 'Comet 0', position: 'recuse', reason: 'access' }]);
  assert.deepEqual(guest.ballots, []);
  assert.equal(guest.stage, 'voting');
});

test('the elected seat can publish an opinion after the founding term, only before voting opens', t => {
  const { run } = fixture(t);
  const senator = member(1);
  const { term, opens, ballotAt, end } = run(null, start).elections.senate;
  const candidate = run(senator, opens, { type: 'stand', term, seat: 'music' }).elections.senate.seats.music.candidates[0];
  for (let n = 2; n <= 11; n++) run(member(n), opens, { type: 'endorse', term, seat: 'music', ref: candidate.ref });
  run(member(12), ballotAt, { type: 'vote', term, seat: 'music', refs: [candidate.ref] });
  assert.equal(run(senator, end).elections.mySeat, 'music');
  const [m] = run(senator, end, proposal('music')).motions;
  assert.equal(m.stage, 'deliberation');
  assert.equal(run(founder, end, opinion(m.ref, 'for')), null);
  const [response] = run(senator, end, opinion(m.ref, 'against')).motions;
  assert.deepEqual(response.opinions, [{ seat: 'music', handle: 'Comet 1', position: 'against', reason: 'access' }]);
  const next = run(senator, end + 1, proposal('reports')).motions.find(r => r.topic === 'reports');
  assert.equal(run(senator, next.opens, opinion(next.ref, 'for')), null);
});

test('ballots use the exact voting interval, maturity and seven days, one per wallet including after departure', t => {
  const { run, forgetWallet } = fixture(t);
  const [m] = run(founder, start, proposal('guide')).motions;
  const yes = ballot(m.ref, 'yes'), voter = member(3, { joined: m.opens - 30 * DAY });
  assert.equal(run(member(2), m.opens - 1, yes), null);
  assert.equal(run(member(2, { joined: m.opens - 30 * DAY + 1 }), m.opens, yes), null);
  assert.equal(run(member(4, { playDays: 6 }), m.opens, yes), null);
  assert.equal(run({ account: voter.account, standing: member(2).standing }, m.opens, yes), null);
  assert.equal(run(voter, m.opens, { ...yes, weight: 99 }), null);
  assert.equal(run(voter, m.opens, yes).motions[0].voted, true);
  forgetWallet(voter.account.wallet, m.opens);
  const alias = { ...voter, account: { ...voter.account, id: 'another-account' } };
  assert.equal(run(alias, m.opens + 1, ballot(m.ref, 'no')), null);
  assert.equal(run(member(1), m.closes - 1, ballot(m.ref, 'abstain')).motions[0].voted, true);
  assert.equal(run(member(2), m.closes, yes), null);
  const [result] = run(null, m.closes).motions;
  assert.deepEqual(result.ballots, [{ handle: 'Comet 1', choice: 'abstain' }, { handle: 'Comet 3', choice: 'yes' }]);
  assert.equal(result.passed, true, 'abstention counts for quorum only');
  assert.equal(result.voted, false);
});

test('zero, tie, insufficient quorum and adopted outcomes retain the original electorate across reopen', t => {
  const { run, reopen } = fixture(t);
  const topics = ['music', 'guide', 'access', 'reports'];
  const [empty, tied, low, passed] = topics.map(topic => run(founder, start, proposal(topic), 20).motions.find(m => m.topic === topic));
  const { opens, closes } = empty;
  for (const item of [tied, low, passed]) run(member(1), opens, ballot(item.ref, 'yes'));
  run(member(2), opens, ballot(tied.ref, 'no'));
  run(member(2), opens, ballot(passed.ref, 'yes'));
  for (const m of run(null, closes - 1).motions) assert.equal(m.passed, null);
  const read = members => Object.fromEntries(run(null, closes, undefined, members).motions.map(m => [m.topic, m.passed]));
  const expected = { music: false, guide: false, access: false, reports: true };
  assert.deepEqual(read(1), expected);
  reopen();
  assert.deepEqual(read(2000), expected);
  const repeat = run(founder, closes + 1, proposal('music')).motions.filter(m => m.topic === 'music');
  assert.equal(repeat.length, 2);
  assert.equal(repeat.find(m => m.ref === empty.ref).passed, false);
  assert.equal(repeat.find(m => m.ref !== empty.ref).stage, 'deliberation');
});

test('clock rollback after reopening cannot add a ballot to an already counted result', t => {
  const { run, reopen } = fixture(t);
  const [m] = run(founder, start, proposal('music')).motions;
  assert.equal(run(null, m.closes).motions[0].passed, false);
  reopen();
  assert.equal(run(member(1), m.closes - 1, ballot(m.ref, 'yes')), null);
  const [result] = run(null, m.opens).motions;
  assert.equal(result.stage, 'counted');
  assert.equal(result.passed, false);
  assert.deepEqual(result.ballots, []);
});

test('community enrollment is account-scoped, idempotent and forgotten separately from wallet activity', t => {
  const { db, run, forgetWallet, forgetAccount, reopen } = fixture(t);
  const a = member(1), b = member(2);
  const join = { type: 'join-community' }, leave = { type: 'leave-community' };
  const withoutWallet = { account: { id: 'no-wallet' } };
  assert.equal(run(null, start, join), null);
  assert.equal(run(withoutWallet, start, join).me.member, null);
  assert.equal(run(withoutWallet, start, leave).me.community, false);
  for (const who of [a, a, b]) assert.equal(run(who, start, join).me.community, true);
  const records = db.prepare('SELECT * FROM civic_community').all();
  assert.equal(records.length, 2);
  for (const row of records) {
    assert.deepEqual(Object.keys(row), ['person']);
    assert.match(row.person, /^[0-9a-f]{64}$/);
  }
  forgetWallet(a.account.wallet, start);
  assert.equal(run(a, start).me.community, true);
  forgetAccount(a.account.id);
  reopen();
  assert.equal(run(a, start).me.community, false);
  assert.equal(run(b, start).me.community, true);
  assert.equal(run(b, start, leave).me.community, false);
  assert.equal(db.prepare('SELECT count(*) AS n FROM civic_community').get().n, 0);
});
