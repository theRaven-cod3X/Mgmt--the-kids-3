import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { SEATS } from '../public/governance.js';
import { createChamberElections } from '../server/chamber-election.js';

const DAY = 86_400_000, genesis = Date.UTC(2027, 3, 25);
const first = Date.UTC(2030, 3, 25), handover = Date.UTC(2031, 3, 25);
const member = n => ({ id: 'private-member-' + n, handle: 'Comet ' + n, canVote: true, author: false });
const founder = { ...member(0), author: true };
const seat = 'music';
const stand = (term, key = seat) => ({ type: 'stand', term, seat: key });
const endorse = (term, ref, key = seat) => ({ type: 'endorse', term, seat: key, ref });
const vote = (term, ...refs) => ({ type: 'vote', term, seat, refs });
const runoff = (term, ref) => ({ type: 'runoff', term, seat, ref });

function fixture(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const secret = randomBytes(32).toString('hex');
  const reopen = () => createChamberElections(db, secret, genesis);
  return { ...reopen(), db, reopen };
}

function nominate(e, clock, who, office = seat) {
  const { term, opens } = clock;
  assert.equal(e.act(who, stand(term, office), opens), true);
  const c = e.view(who, opens).senate.seats[office].candidates.find(c => c.mine);
  for (let i = 1; i <= 10; i++) assert.equal(e.act(member(i + 100), endorse(term, c.ref, office), opens), true);
  return c.ref;
}

function elect(e, who, from = genesis) {
  const clock = e.view(null, from).senate;
  const ref = nominate(e, clock, who);
  assert.equal(e.act(member(22), vote(clock.term, ref), clock.ballotAt), true);
  assert.equal(e.view(who, clock.end).mySeat, seat);
  return clock.end;
}

test('founding clock, 27 seats, one candidacy, qualified endorsements and strict action shapes', t => {
  const e = fixture(t);
  assert.equal(e.view(founder, genesis - 1).imperator, false);
  assert.equal(e.view(founder, genesis).imperator, true);
  const { senate, chair } = e.view(null, genesis);
  assert.deepEqual(Object.keys(senate.seats), SEATS.map(s => s.key));
  assert.equal(Object.keys(senate.seats).length, 27);
  assert.equal(senate.term, 0);
  assert.equal(senate.end, first);
  assert.equal(senate.opens, first - 120 * DAY);
  assert.equal(senate.ballotAt, first - 60 * DAY);
  assert.equal(senate.runoffAt, first - 39 * DAY);
  assert.equal(senate.closes, first - 32 * DAY);
  assert.equal(chair.holder, 'RTPP');
  assert.equal(chair.end, handover);
  assert.equal(e.act(member(1), stand(0), senate.opens - 1), false);
  assert.equal(e.act(founder, stand(0), senate.opens), false);
  for (const bad of [stand(1), stand(0, '__proto__'), stand(0, 'imperator'), { ...stand(0), author: true },
    { ...stand(0), at: first }, { type: 'grant', term: 0, seat }, { type: 'veto', term: 0 }]) {
    assert.equal(e.act(member(1), bad, senate.opens), false);
  }
  assert.equal(e.act(member(1), stand(0), senate.opens), true);
  assert.equal(e.act(member(1), stand(0, 'law'), senate.opens), false);
  const c = e.view(member(1), senate.opens).senate.seats.music.candidates[0];
  assert.equal(c.mine, true);
  assert.equal(e.act(member(1), endorse(0, c.ref), senate.opens), false);
  assert.equal(e.act({ ...member(11), canVote: false }, endorse(0, c.ref), senate.opens), false);
  for (let i = 2; i <= 11; i++) assert.equal(e.act(member(i), endorse(0, c.ref), senate.opens), true);
  assert.equal(e.act(member(2), endorse(0, c.ref), senate.opens), false);
  assert.equal(e.view(member(2), senate.opens).senate.seats.music.candidates[0].endorsed, true);
  e.forget(member(2).id, senate.ballotAt - 1);
  assert.equal(e.view(null, senate.ballotAt).senate.seats.music.candidates[0].qualified, false);
  assert.equal(e.act(member(2), endorse(0, c.ref), senate.ballotAt), false);
  assert.equal(e.act(member(2), vote(0, c.ref), senate.ballotAt), false);
  assert.equal(e.view(null, first).senate.seats.music.holder, null);
});

test('one encrypted approval ballot per member per seat, aggregates at close and no early seating', t => {
  const e = fixture(t), clock = e.view(null, genesis).senate;
  const a = nominate(e, clock, member(1)), b = nominate(e, clock, member(2));
  const other = nominate(e, clock, member(3), 'law');
  const at = clock.ballotAt;
  for (const action of [vote(0, a, a), vote(0, other), vote(0, 'unknown'), { ...vote(0, a), id: 'other' }]) {
    assert.equal(e.act(member(8), action, at), false);
  }
  assert.equal(e.act({ ...member(8), canVote: false }, vote(0, a), at), false);
  assert.equal(e.act(founder, vote(0, a, b), at), true);
  assert.equal(e.act(founder, vote(0, a), at), false);
  assert.equal(e.act(founder, { ...vote(0, other), seat: 'law' }, at), true);
  assert.equal(e.act(member(8), vote(0, a), at), true);
  assert.equal(e.act(member(9), vote(0), at), true);
  assert.equal(e.view(founder, at).senate.seats.music.voted, true);
  const visible = e.view(null, clock.runoffAt - 1);
  assert.equal(visible.senate.seats.music.voted, false);
  assert.ok(visible.senate.seats.music.candidates.every(c => c.votes === null));
  assert.doesNotMatch(JSON.stringify(visible), /private-member/);
  const rows = e.db.prepare('SELECT * FROM chamber_ballots WHERE sealed IS NOT NULL').all();
  assert.equal(rows.length, 4);
  assert.equal(new Set(rows.map(r => r.sealed.length)).size, 1);
  assert.equal(new Set(rows.map(r => r.receipt)).size, 4);
  assert.ok(rows.every(r => !Buffer.from(r.sealed).includes(a)));
  const restarted = e.reopen();
  const result = restarted.view(member(1), clock.runoffAt);
  assert.deepEqual(result.senate.seats.music.candidates.map(c => c.votes), [2, 1]);
  assert.equal(result.senate.seats.music.winner, member(1).handle);
  assert.equal(result.mySeat, null);
  assert.equal(e.db.prepare('SELECT COUNT(*) AS n FROM chamber_ballots WHERE sealed IS NOT NULL').get().n, 0);
  assert.equal(restarted.act(member(6), vote(0, b), at), false);
  assert.equal(restarted.act(member(6), runoff(0, b), clock.runoffAt), false);
  assert.equal(restarted.view(member(1), first - 1).mySeat, null);
  assert.equal(restarted.view(member(1), first).mySeat, seat);
  assert.equal(restarted.view(member(3), first).mySeat, 'law');
  assert.equal(restarted.act(member(6), vote(0, b), first), false);
});

test('a tied first pair requires a fresh single-choice runoff with a distinct sealed vote', t => {
  const e = fixture(t), clock = e.view(null, genesis).senate;
  const a = nominate(e, clock, member(1)), b = nominate(e, clock, member(2));
  const c = nominate(e, clock, member(3));
  assert.equal(e.act(member(4), vote(0, a, b), clock.ballotAt), true);
  const finals = e.view(null, clock.runoffAt).senate.seats.music;
  assert.deepEqual(finals.candidates.map(candidate => candidate.finalist), [true, true, false]);
  assert.equal(e.act(member(4), runoff(0, c), clock.runoffAt), false);
  assert.equal(e.act(member(4), runoff(0, b), clock.runoffAt), true);
  assert.equal(e.act(member(4), runoff(0, a), clock.runoffAt), false);
  assert.equal(e.view(null, clock.closes - 1).senate.seats.music.candidates[1].finalVotes, null);
  assert.equal(e.view(null, clock.closes).senate.seats.music.winner, member(2).handle);
  assert.equal(e.act(member(5), runoff(0, a), clock.closes), false);
  assert.equal(e.view(member(2), first).mySeat, seat);
});

test('no predetermined lot at a tied runoff or a tie for the second runoff place', t => {
  for (const cutoff of [true, false]) {
    const e = fixture(t), clock = e.view(null, genesis).senate;
    const a = nominate(e, clock, member(1)), b = nominate(e, clock, member(2));
    if (cutoff) nominate(e, clock, member(3));
    assert.equal(e.act(member(4), vote(0, a), clock.ballotAt), true);
    assert.equal(e.act(member(5), vote(0, ...(cutoff ? [] : [b])), clock.ballotAt), true);
    assert.equal(e.act(member(4), runoff(0, a), clock.runoffAt), !cutoff);
    assert.equal(e.act(member(5), runoff(0, b), clock.runoffAt), !cutoff);
    const result = e.view(null, clock.closes).senate.seats.music;
    assert.equal(result.pendingLot, true);
    assert.equal(result.winner, null);
    assert.equal(e.view(null, first).senate.seats.music.holder, null);
  }
});

test('two consecutive terms apply across seats, including after leaving and returning', t => {
  const e = fixture(t);
  const a = member(1);
  const termOne = elect(e, a), termTwo = elect(e, a, termOne);
  const third = e.view(a, termTwo).senate;
  e.forget(a.id, third.opens - 1);
  assert.equal(e.act(a, stand(third.term, 'law'), third.opens), false);
  assert.equal(e.act(founder, stand(third.term, 'law'), third.opens), true);
  const fourth = e.view(a, third.end).senate;
  assert.equal(e.act(a, stand(fourth.term, 'law'), fourth.opens), true);
});

test('vacancies use a bound by-election until 180 days remain and preserve the regular end date', t => {
  const e = fixture(t);
  elect(e, member(1));
  e.forget(member(1).id, first + DAY);
  const clock = e.view(null, first + DAY).senate;
  const by = clock.seats.music.byElection;
  assert.equal(clock.seats.music.holder, null);
  assert.equal(by.opens, first + DAY);
  assert.equal(by.closes - by.opens, 88 * DAY);
  assert.equal(e.act(member(1), stand(by.term), by.opens), false);
  assert.equal(e.act(member(2), stand(clock.term), by.opens), false);
  const ref = nominate(e, by, member(2));
  assert.equal(e.act(member(3), vote(by.term, ref), by.ballotAt), true);
  assert.equal(e.view(member(2), by.closes).mySeat, seat);
  assert.equal(e.act(member(4), vote(by.term, ref), by.closes), false);
  e.forget(member(2).id, clock.end - 180 * DAY);
  const late = e.view(null, clock.end - 180 * DAY).senate;
  assert.equal(late.end, clock.end);
  assert.equal(late.seats.music.holder, null);
  assert.equal(late.seats.music.byElection, undefined);
});

test('a late by-election leaves the full regular nominations window open and cannot replay across it', t => {
  const e = fixture(t);
  elect(e, member(1));
  const clock = e.view(null, first).senate;
  const vacancy = clock.end - 181 * DAY;
  e.forget(member(1).id, vacancy);
  const by = e.view(null, vacancy).senate.seats.music.byElection;
  assert.equal(by.closes, clock.opens);
  assert.equal(by.closes - by.ballotAt, 28 * DAY);
  const ref = nominate(e, by, member(2));
  assert.equal(e.act(member(3), vote(by.term, ref), by.ballotAt), true);
  assert.equal(e.act(member(4), stand(by.term), clock.opens), false);
  assert.equal(e.act(member(4), stand(clock.term), clock.opens), true);
  assert.equal(e.view(member(2), clock.opens).mySeat, seat);
});

test('departure drops the candidate but never reassigns an existing ballot or gives the voter a second vote', t => {
  const e = fixture(t), clock = e.view(null, genesis).senate;
  const a = nominate(e, clock, member(1));
  nominate(e, clock, member(2));
  const voter = member(3);
  assert.equal(e.act(voter, vote(0, a), clock.ballotAt), true);
  e.forget(voter.id, clock.ballotAt + 1);
  assert.equal(e.act(voter, vote(0, a), clock.ballotAt + 2), false);
  e.forget(member(1).id, clock.ballotAt + 3);
  const closed = e.view(null, clock.runoffAt).senate.seats.music;
  assert.equal(closed.candidates.length, 1);
  assert.equal(closed.candidates[0].votes, 0);
  assert.equal(closed.winner, null);
  assert.equal(e.view(null, first).senate.seats.music.holder, null);
});

test('the proposed four-year chair passes only after the Assembly shortlist and a seated Senate vote', t => {
  const e = fixture(t), senator = member(8);
  elect(e, senator);
  const chair = e.view(null, first).chair;
  assert.equal(chair.opens, handover - 90 * DAY);
  assert.equal(chair.ballotAt, handover - 60 * DAY);
  assert.equal(chair.senateAt, handover - 30 * DAY);
  for (let i = 1; i <= 4; i++) assert.equal(e.act(member(i), { type: 'stand-chair', term: 0 }, chair.opens), true);
  const [a, b, c, d] = e.view(null, chair.opens).chair.candidates.map(c => c.ref);
  const pick = ref => ({ type: 'shortlist', term: 0, ref });
  const choose = ref => ({ type: 'elect-chair', term: 0, ref });
  assert.equal(e.act({ ...member(9), canVote: false }, pick(a), chair.ballotAt), false);
  assert.equal(e.act(member(10), pick(a), chair.ballotAt), true);
  assert.equal(e.act(member(10), pick(b), chair.ballotAt), false);
  assert.equal(e.act(member(11), pick(b), chair.ballotAt), true);
  assert.equal(e.act(member(12), pick(c), chair.ballotAt), true);
  assert.equal(e.view(null, chair.senateAt - 1).chair.candidates[0].votes, null);
  const shortlist = e.view(null, chair.senateAt).chair;
  assert.equal(shortlist.phase, 'senate');
  assert.deepEqual(shortlist.candidates.map(c => c.finalist), [true, true, true, false]);
  assert.equal(e.act(founder, choose(c), chair.senateAt), false);
  assert.equal(e.act(member(10), choose(c), chair.senateAt), false);
  assert.equal(e.act(senator, choose(d), chair.senateAt), false);
  assert.equal(e.act(senator, choose(c), chair.senateAt), true);
  assert.equal(e.act(senator, choose(b), chair.senateAt), false);
  assert.equal(e.view(founder, handover - 1).imperator, true);
  assert.equal(e.view(null, handover - 1).chair.candidates[2].finalVotes, null);
  const elected = e.view(member(3), handover);
  assert.equal(elected.chair.holder, member(3).handle);
  assert.equal(elected.chair.winner, member(3).handle);
  assert.deepEqual(elected.chair.candidates.map(c => c.finalVotes), [0, 0, 1, null]);
  assert.equal(elected.chair.candidates.some(c => c.mine), false);
  assert.equal(elected.chair.term, 1);
  assert.equal(elected.imperator, true);
  assert.equal(elected.mySeat, null);
  assert.equal(e.view(founder, handover).imperator, false);
  assert.equal(e.act(senator, choose(a), handover), false);
  e.forget(member(3).id, handover);
  assert.equal(e.view(null, handover).chair.holder, null);
  assert.equal(e.view(null, handover).chair.candidates.some(c => c.handle === member(3).handle), false);
  assert.deepEqual(e.view(null, elected.chair.opens).chair.candidates, []);
});

test('chair shortlist ties across the cutoff cannot be decided by the author or by a predictable lot', t => {
  const e = fixture(t), clock = e.view(null, genesis).chair;
  for (let i = 1; i <= 4; i++) e.act(member(i), { type: 'stand-chair', term: 0 }, clock.opens);
  const { candidates } = e.view(null, clock.opens).chair;
  candidates.forEach((c, i) => assert.equal(e.act(member(i + 10), { type: 'shortlist', term: 0, ref: c.ref }, clock.ballotAt), true));
  assert.equal(e.view(null, clock.senateAt).chair.pendingLot, true);
  assert.equal(e.view(null, handover).chair.holder, null);
});

test('tampered ballots abort closure and never create a winner', t => {
  const e = fixture(t), clock = e.view(null, genesis).senate;
  const ref = nominate(e, clock, member(1));
  assert.equal(e.act(member(5), vote(0, ref), clock.ballotAt), true);
  e.db.exec("UPDATE chamber_ballots SET sealed=zeroblob(length(sealed)) WHERE stage='first'");
  assert.throws(() => e.view(null, clock.runoffAt));
  assert.throws(() => createChamberElections(e.db, randomBytes(32).toString('hex'), genesis));
  assert.throws(() => e.view(null, first));
});
