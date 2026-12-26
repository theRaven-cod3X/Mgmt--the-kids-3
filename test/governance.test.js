// The DAO's rules (public/governance.js), one promise of docs/CHARTER.md at a time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  juryHeard, juryOpeningDays, loosens, mayPause, noticesADay,
  SEATS, RULES, ENTRENCHED, changeRules, termOf, handoverAt, founderRole, electionCalendar, mayStand, initiativeThreshold,
  MAJORITY_OF, proposalStage, tally, charterAdopted, byLot, countSeat, countRunoff, byElectionNeeded, pauseInForce, pauseCovers,
  reviewOutcome, mayVote, isAwake, electorate, petitionDue, executionAt, drawPanel, drawLantern, STARTING_TRAITS, newBoard, growBoard, drawJury, verdictOf, addTrait, rankOf, boardMetadata,
} from '../public/governance.js';

const DAY = 86_400_000;
const GENESIS = Date.UTC(2027, 0, 1);

test('one seat for each field of human life, one representative each, every faith and none in one seat', () => {
  assert.equal(SEATS.length, 27);
  assert.equal(new Set(SEATS.map((s) => s.key)).size, 27);
  for (const key of ['mathematics', 'physics', 'medicine', 'law', 'philosophy', 'literature', 'music', 'visual', 'games', 'future', 'beliefs']) assert.ok(SEATS.some((s) => s.key === key), key);
  assert.equal(SEATS.find((s) => s.key === 'beliefs')?.patron, undefined); // neutral: no god watches over the seat of faiths
  assert.equal(SEATS.find((s) => s.key === 'earth')?.patron, 'Gaia');
  assert.ok(Object.isFrozen(SEATS));
});

test('the Senate sits for three years, always; the founding term is the first three', () => {
  const t0 = termOf(GENESIS, GENESIS);
  assert.deepEqual([t0.term, t0.founding, t0.end], [0, true, Date.UTC(2030, 0, 1)]);
  assert.equal(termOf(GENESIS, Date.UTC(2029, 11, 31, 23, 59)).term, 0);
  const t1 = termOf(GENESIS, Date.UTC(2030, 0, 1));
  assert.deepEqual([t1.term, t1.founding, t1.start, t1.end], [1, false, Date.UTC(2030, 0, 1), Date.UTC(2033, 0, 1)]);
  assert.equal(termOf(GENESIS, Date.UTC(2036, 5, 1)).term, 3);
  assert.throws(() => termOf(GENESIS, GENESIS - 1), /genesis/);
  assert.throws(() => changeRules(RULES, { termYears: 4 }), /three years/);
  assert.ok(ENTRENCHED.includes('termYears') && ENTRENCHED.includes('no veto') && ENTRENCHED.includes('one member one vote'));
});

test('the Founder steers the founding term, then hands the control seat over; he never has a veto, and always one vote', () => {
  assert.equal(handoverAt(GENESIS), Date.UTC(2030, 0, 1));
  const before = founderRole(GENESIS, Date.UTC(2029, 6, 1)), after = founderRole(GENESIS, Date.UTC(2030, 0, 1));
  assert.deepEqual([before.holdsAdminKey, before.stewardsSenate, before.honoraryChair], [true, true, false]);
  assert.deepEqual([after.holdsAdminKey, after.stewardsSenate, after.honoraryChair], [false, false, true]);
  for (const r of [before, after]) { assert.equal(r.veto, false); assert.equal(r.votes, 1); }
  // the handover is for good: no later moment gives the key back
  for (let y = 2030; y < 2060; y += 3) assert.equal(founderRole(GENESIS, Date.UTC(y, 3, 1)).holdsAdminKey, false);
});

test('elections run inside the old term and seat the new Senate the day the old one ends', () => {
  const c = electionCalendar(handoverAt(GENESIS));
  assert.ok(c.nominationsOpen < c.nominationsClose && c.nominationsClose <= c.votingOpen && c.votingOpen < c.votingClose && c.votingClose < c.runoffClose && c.runoffClose < c.seated);
  assert.ok(c.nominationsOpen >= GENESIS); // the first election happens within the founding term
  assert.ok(c.seated - c.runoffClose >= 7 * DAY); // a week to hand over
});

test('every adult member may stand, for one seat, for at most two terms in a row, with ten endorsements', () => {
  const ok = { member: true, adult: true, endorsements: 10, consecutiveTerms: 0, standingElsewhere: false };
  assert.equal(mayStand(ok).ok, true);
  assert.equal(mayStand({ ...ok, consecutiveTerms: 1 }).ok, true); // re-election is allowed
  assert.match(mayStand({ ...ok, consecutiveTerms: 2 }).why || '', /2 terms/);
  assert.equal(mayStand({ ...ok, adult: false }).ok, false);
  assert.equal(mayStand({ ...ok, member: false }).ok, false);
  assert.equal(mayStand({ ...ok, standingElsewhere: true }).ok, false);
  assert.equal(mayStand({ ...ok, endorsements: 9 }).ok, false);
});

test('members can always put a question on the ballot themselves: 1% of members, at least 10', () => {
  assert.equal(initiativeThreshold(50), 10);
  assert.equal(initiativeThreshold(5000), 50);
  assert.equal(initiativeThreshold(123456), 1235);
});

test('initiatives count the full membership and round the approved share up exactly once', () => {
  assert.equal(initiativeThreshold(1000), 10);
  assert.equal(initiativeThreshold(1001), 11);
  const rules = changeRules(RULES, { initiativeShare: 0.035 });
  assert.equal(initiativeThreshold(400, rules), 14);
  assert.equal(initiativeThreshold(401, rules), 15);
  assert.equal(initiativeThreshold(400, changeRules(rules, { initiativeShare: 0.03500000000000001 })), 15);
  assert.equal(initiativeThreshold(0, rules), 10);
  for (const n of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => initiativeThreshold(n), /members/i);
  }
  assert.throws(() => changeRules(RULES, { initiativeMinimum: 3.5 }), /whole/);
  for (const initiativeMinimum of [0, 3.5, NaN, 10001]) {
    assert.throws(() => initiativeThreshold(400, { ...rules, initiativeMinimum }), /minimum/i);
  }
  for (const initiativeShare of [0, 0.1, NaN]) {
    assert.throws(() => initiativeThreshold(400, { ...rules, initiativeShare }), /share/i);
  }
});

test('no veto in time: when the Senate’s deliberation ends, the vote opens, with or without its opinion', () => {
  const p = { kind: /** @type {const} */ ('ordinary'), submitted: GENESIS };
  assert.equal(proposalStage(p, GENESIS + DAY).stage, 'deliberation');
  assert.equal(proposalStage(p, GENESIS + 21 * DAY).stage, 'voting');
  assert.equal(proposalStage(p, GENESIS + 35 * DAY).stage, 'counted');
  // the stage does not even look at an opinion: there is no way to pass one that holds the vote back
  assert.equal(proposalStage(/** @type {any} */ ({ ...p, senateOpinion: 'against', founder: 'against' }), GENESIS + 21 * DAY).stage, 'voting');
  assert.throws(() => proposalStage(/** @type {any} */ ({ kind: 'decree', submitted: GENESIS }), GENESIS), /Unknown/);
});

test('counting: one member one vote, quorum by everyone who took part, majority by yes against no', () => {
  assert.equal(tally('ordinary', { yes: 51, no: 49 }, 1000).passed, true);
  assert.equal(tally('ordinary', { yes: 50, no: 50 }, 1000).passed, false); // a tie is not a majority
  assert.equal(tally('ordinary', { yes: 60, no: 30 }, 1000).passed, false); // 9% turnout, 10% needed
  assert.equal(tally('ordinary', { yes: 60, no: 30, abstain: 10 }, 1000).passed, true); // abstaining counts for the quorum
  assert.equal(tally('charter', { yes: 200, no: 101 }, 1000).passed, false); // 66.4%
  assert.equal(tally('charter', { yes: 200, no: 100 }, 1000).passed, true); // exactly two thirds
  assert.equal(tally('censure', { yes: 150, no: 50 }, 1000).passed, true);
  assert.equal(tally('censure', { yes: 150, no: 50 }, 1001).passed, false); // under 20% of members took part
  assert.throws(() => tally('ordinary', { yes: 600, no: 600 }, 1000), /More ballots/);
  assert.throws(() => tally('ordinary', { yes: 1.5, no: 0 }, 10), /whole/);
  assert.equal(MAJORITY_OF.dissolution, 'charter');
  assert.equal(MAJORITY_OF.recall, 'recall');
});

test('a failed quorum reports the exact turnout and smallest passing count', () => {
  const short = tally('charter', { yes: 26, no: 13 }, 200);
  assert.equal(short.passed, false);
  assert.equal(short.turnout, 0.195);
  assert.equal(short.why, '39 of 200 eligible members voted. Quorum required 40 ballots.');
  assert.equal(tally('charter', { yes: 26, no: 13, abstain: 1 }, 200).passed, true);
  assert.equal(tally('censure', { yes: 150, no: 50 }, 1001).why,
    '200 of 1001 eligible members voted. Quorum required 201 ballots.');
  assert.equal(tally('ordinary', { yes: 0, no: 0 }, 0).why, 'No eligible members.');
  assert.equal(tally('ordinary', { yes: 0, no: 0 }, 1).why,
    'The only eligible member did not vote. Quorum required 1 ballot.');
  assert.equal(tally('ordinary', { yes: 0, no: 1 }, 1).why,
    'The only decisive ballot was no. The motion needed 1 yes vote.');
  assert.equal(tally('ordinary', { yes: 0, no: 0, abstain: 20 }, 20).why, 'No yes or no votes.');
});

test('count yes against no without a rounding allowance at the majority threshold', () => {
  const close = tally('charter', { yes: 200, no: 101 }, 1000);
  assert.equal(close.why, '200 of 301 decisive ballots were yes. The motion needed 201.');
  assert.equal(tally('ordinary', { yes: 50, no: 50, abstain: 2 }, 200).why,
    '50 of 100 decisive ballots were yes. The motion needed 51.');
  // Even an extra fraction in the approved threshold matters to a small electorate.
  const tighter = changeRules(RULES, { majority: { charter: 0.666666666667 } });
  const a = { yes: 26, no: 13, abstain: 1 };
  assert.equal(tally('charter', a, 200, tighter).passed, false);
  assert.equal(tally('charter', { ...a, yes: 27 }, 200, tighter).passed, true);
  const first = { votes: { yes: 27, no: 13 }, at: 0, members: 200 };
  const failed = charterAdopted(first, { ...first, votes: a, at: 44 * DAY }, 'charter', tighter);
  assert.equal(failed.passed, false);
  assert.match(failed.why, /Second vote.*26 of 39.*needed 27/);
});

test('decimal cutoffs give whole ballot counts even when multiplication would round', () => {
  const rules = changeRules(RULES, { quorum: { ordinary: 0.14 }, majority: { ordinary: 0.58 } });
  assert.equal(tally('ordinary', { yes: 14, no: 0 }, 100, rules).passed, true);
  assert.equal(tally('ordinary', { yes: 58, no: 42 }, 100, rules).passed, false);
  assert.equal(tally('ordinary', { yes: 59, no: 41 }, 100, rules).passed, true);
  assert.throws(() => changeRules(RULES, { quorum: { ordinary: NaN } }), /between/);
  assert.throws(() => tally('charter', { yes: 1, no: 0 }, 10,
    { ...RULES, quorum: { ...RULES.quorum, charter: 1.01 } }), /bounds/);
  assert.throws(() => tally('ordinary', { yes: 1, no: 0 }, 2 ** 53), /whole/);
  assert.throws(() => tally('ordinary', { yes: 2 ** 53, no: 0 }, 2 ** 53), /whole/);
});

test('large electorates still need the full two thirds in every applicable motion', () => {
  const no = 2 ** 50;
  for (const kind of ['charter', 'dissolution', 'recall', 'censure']) {
    assert.equal(tally(kind, { yes: 2 * no, no }, 3 * no).passed, true);
    assert.equal(tally(kind, { yes: 2 * no - 1, no }, 3 * no).passed, false);
  }
});

test('the Charter changes only by two thirds, twice, at least 30 days apart', () => {
  const yes = { yes: 300, no: 100 }, members = 1000;
  assert.equal(charterAdopted({ at: 0, votes: yes, members }, { at: 30 * DAY, votes: yes, members }).passed, true);
  assert.match(charterAdopted({ at: 0, votes: yes, members }, { at: 29 * DAY, votes: yes, members }).why, /30 days/);
  assert.equal(charterAdopted({ at: 0, votes: yes, members }, { at: 40 * DAY, votes: { yes: 200, no: 150 }, members }).passed, false);
  assert.equal(charterAdopted({ at: 0, votes: yes, members }, { at: 40 * DAY, votes: yes, members }, 'dissolution').passed, true);
});

test('rules change by an ordinary vote only inside entrenched bounds', () => {
  const r = changeRules(RULES, { votingPeriodDays: 21, quorum: { ordinary: 0.15 }, rank: { true: 20 } });
  assert.deepEqual([r.votingPeriodDays, r.quorum.ordinary, r.rank.true, RULES.quorum.ordinary], [21, 0.15, 20, 0.10]);
  assert.ok(Object.isFrozen(r));
  assert.throws(() => changeRules(RULES, { majority: { ordinary: 0.4 } }), /between/); // a minority can never pass a law
  assert.throws(() => changeRules(RULES, { majority: { charter: 0.6 } }), /between/);
  assert.throws(() => changeRules(RULES, { pauseDays: 30 }), /between/); // a pause can never be made long
  assert.throws(() => changeRules(RULES, { veto: 1 }), /not a rule/);
  assert.throws(() => changeRules(RULES, { nominationsCloseDays: 30, votingDays: 42 }), /early enough/);
});

test('loosening a rule that protects the members is told apart from making it stricter', () => {
  const with_ = (/** @type {Record<string, unknown>} */ changes) => changeRules(RULES, changes);
  assert.equal(loosens(RULES), null);
  for (const stricter of [{ opinionDays: 28 }, { quorum: { ordinary: 0.2 } }, { majority: { charter: 0.75 } }, { jurySize: 51 }, { verdictShare: 0.7 }, { initiativeMinimum: 5 },
    { termLimit: 1 }, { pauseDays: 5 }, { pauseShare: 0.8 }, { maturityDays: 60 }, { executionDelayDays: { ordinary: 7 } }]) assert.equal(loosens(with_(stricter)), null, JSON.stringify(stricter));
  for (const looser of [{ opinionDays: 20 }, { votingPeriodDays: 7 }, { quorum: { recall: 0.15 } }, { executionDelayDays: { charter: 7 } }, { jurySize: 9 }, { juryDays: 3 }, { verdictShare: 0.55 },
    { panelSize: 25 }, { initiativeShare: 0.02 }, { votingDays: 14 }, { nominationsOpenDays: 100 }, { endorsementsToStand: 20 }, { termLimit: 3 }, { byElectionDays: 365 },
    { petitionAnswerDays: 60 }, { pauseShare: 0.6 }, { ratifiedPauseDays: 60 }, { maturityDays: 0 }, { sleepDays: 180 }]) assert.ok(loosens(with_(looser)), JSON.stringify(looser));
  assert.ok(loosens(with_({ opinionDays: 42, jurySize: 9 })), 'stricter in one thing does not buy a looser one');
  assert.ok(loosens(RULES, with_({ opinionDays: 28 })), 'and the way back is loosening');
});

test('lots are drawn the same way by everyone, and differently for a different seed', () => {
  const names = ['a', 'b', 'c', 'd', 'e', 'f'];
  assert.deepEqual(byLot(names, 'round-1'), byLot([...names].reverse(), 'round-1'));
  assert.notDeepEqual(byLot(names, 'round-1'), byLot(names, 'round-2'));
  assert.deepEqual([...byLot(names, 'x')].sort(), names);
  assert.throws(() => byLot(names, ''), /seed/);
});

test('a seat goes to a candidate approved by more than half, else a runoff between the top two', () => {
  const ballots = [['ana', 'bo'], ['ana'], ['ana', 'cy'], ['bo'], ['cy']];
  assert.deepEqual(countSeat(['ana', 'bo', 'cy'], ballots, 's'), { winner: 'ana', runoff: null, approvals: { ana: 3, bo: 2, cy: 2 } });
  const close = countSeat(['ana', 'bo', 'cy'], [['ana'], ['bo'], ['cy'], ['ana', 'bo']], 's');
  assert.equal(close.winner, null);
  assert.deepEqual([...(close.runoff || [])].sort(), ['ana', 'bo']);
  // a lone candidate still needs more than half of the ballots
  assert.equal(countSeat(['ana'], [['ana'], [], []], 's').winner, null);
  assert.equal(countSeat(['ana'], [['ana'], ['ana'], []], 's').winner, 'ana');
  assert.equal(countSeat([], [], 's').winner, null); // nobody stood: the seat stays empty
  // approving someone twice on one ballot counts once; names that are not candidates count nothing
  assert.equal(countSeat(['ana', 'bo'], [['ana', 'ana', 'zed']], 's').approvals.ana, 1);
  assert.equal(countRunoff(['ana', 'bo'], ['ana', 'bo', 'bo'], 's'), 'bo');
  const tie = countRunoff(['ana', 'bo'], ['ana', 'bo'], 's');
  assert.equal(tie, byLot(['ana', 'bo'], 's')[0]);
});

test('an empty seat gets a by-election only if more than half a year is left', () => {
  const end = handoverAt(GENESIS);
  assert.equal(byElectionNeeded(end - 400 * DAY, end), true);
  assert.equal(byElectionNeeded(end - 100 * DAY, end), false);
});

test('an emergency pause: two thirds of the senators, seven days at most unless the Assembly ratifies, never over a vote', () => {
  const start = GENESIS;
  assert.equal(pauseInForce({ start, for: 18, seated: 27 }, start + DAY), true);
  assert.equal(pauseInForce({ start, for: 17, seated: 27 }, start + DAY), false);
  assert.equal(pauseInForce({ start, for: 18, seated: 27 }, start + 7 * DAY), false); // it lapses by itself
  assert.equal(pauseInForce({ start, for: 18, seated: 27, ratifiedAt: start + 5 * DAY }, start + 20 * DAY), true);
  assert.equal(pauseInForce({ start, for: 18, seated: 27, ratifiedAt: start + 5 * DAY }, start + 36 * DAY), false);
  assert.equal(pauseInForce({ start, for: 18, seated: 27, lifted: true }, start + DAY), false);
  assert.equal(pauseInForce({ start, for: 1, seated: 1 }, start + DAY), true); // the Founder alone, in the founding term
  for (const a of ['vote', 'count', 'election', 'leave', 'lift-pause']) assert.equal(pauseCovers(a), false, a);
  assert.equal(pauseCovers('anchor'), true);
});

test('a world is one NFT that grows: revisions follow each other, only forward, never twice', () => {
  let b = newBoard({ id: 'L-ABC234', proof: 'p1', generations: 120, at: GENESIS });
  b = growBoard(b, { proof: 'p2', prev: 'p1', generations: 900, at: GENESIS + DAY });
  assert.equal(b.revisions.length, 2);
  assert.throws(() => growBoard(b, { proof: 'p3', prev: 'p1', generations: 1000, at: GENESIS + 2 * DAY }), /follow/);
  assert.throws(() => growBoard(b, { proof: 'p3', prev: 'p2', generations: 900, at: GENESIS + 2 * DAY }), /grows/);
  assert.throws(() => growBoard(b, { proof: 'p1', prev: 'p2', generations: 1000, at: GENESIS + 2 * DAY }), /already/);
  assert.throws(() => growBoard(b, { proof: 'p3', prev: 'p2', generations: 1000, at: GENESIS }), /before/);
  assert.ok(Object.isFrozen(b) && Object.isFrozen(b.revisions));
  assert.throws(() => newBoard({ id: '', proof: 'p', generations: 1, at: 0 }), /id/);
});

test('a verdict needs 15 of the full 25 seats, including when some jurors do not answer', () => {
  for (let yes = 0; yes <= 25; yes++) {
    for (let no = 0; no <= 25 - yes; no++) {
      for (let between = 0; between <= 25 - yes - no; between++) {
        const votes = { true: yes, false: no, between };
        assert.equal(verdictOf(votes), yes >= 15 ? 'true' : no >= 15 ? 'false' : 'contested');
      }
    }
  }
});

test('jury rules count whole seats, including just above a threshold', () => {
  const custom = changeRules(RULES, { jurySize: 10, verdictShare: 0.6000000000000001 });
  assert.equal(verdictOf({ true: 6, false: 4 }, custom), 'contested');
  assert.equal(verdictOf({ true: 3, false: 7 }, custom), 'false');
  assert.equal(verdictOf({ true: 7, false: 0 }, custom), 'true');
  assert.equal(verdictOf({ true: 6, false: 0 }, changeRules(RULES, { jurySize: 9, verdictShare: 2 / 3 })), 'true');
  assert.throws(() => changeRules(RULES, { jurySize: 10.1 }), /jurySize/);
});

test('a juror has at most one answer and a partial count must fit the panel', () => {
  for (const bad of [NaN, Infinity, -1, 0.5, '1', null, 26]) {
    for (const field of ['true', 'false', 'between']) {
      assert.throws(() => verdictOf({ true: 0, false: 0, [field]: bad }), /jury|jurors/i);
    }
  }
  assert.throws(() => verdictOf({ true: 15, false: 10, between: 1 }), /jury|jurors/i);
  assert.throws(() => verdictOf({ true: 1, false: 0 }, { ...RULES, jurySize: 0 }), /jury/i);
});

test('facts about a world: only kinds the DAO approved, decided true, false or in between, never erased', () => {
  assert.deepEqual([...STARTING_TRAITS], ['Pattern', 'Myth', 'Epoch']);
  assert.equal(verdictOf({ true: 15, false: 5 }), 'true');
  assert.equal(verdictOf({ true: 5, false: 15 }), 'false');
  assert.equal(verdictOf({ true: 10, false: 8, between: 7 }), 'contested');
  assert.equal(verdictOf({ true: 0, false: 0 }), 'contested');
  let b = newBoard({ id: 'L-ABC234', proof: 'p1', generations: 100, at: GENESIS });
  b = addTrait(b, { type: 'Myth', value: ' The labours of Heracles ', verdict: 'contested', decidedAt: GENESIS }, STARTING_TRAITS);
  assert.equal(b.traits[0].value, 'The labours of Heracles');
  assert.throws(() => addTrait(b, { type: 'Owner', value: 'x', verdict: 'true', decidedAt: 0 }, STARTING_TRAITS), /approved/);
  assert.throws(() => addTrait(b, { type: 'Myth', value: 'x', verdict: /** @type {any} */ ('maybe'), decidedAt: 0 }, STARTING_TRAITS), /verdict/);
  assert.throws(() => addTrait(b, { type: 'Myth', value: 'x'.repeat(81), verdict: 'true', decidedAt: 0 }, STARTING_TRAITS), /short/);
  assert.equal(rankOf(b), 100 + 5);
  // an appeal decides it again: the newer verdict counts, the older stays in the record
  b = addTrait(b, { type: 'Myth', value: 'The labours of Heracles', verdict: 'true', decidedAt: GENESIS + DAY }, STARTING_TRAITS);
  assert.equal(b.traits.length, 2);
  assert.equal(rankOf(b), 100 + 10);
  // the longer you play, the better
  const longer = growBoard(b, { proof: 'p2', prev: 'p1', generations: 1100, at: GENESIS + 2 * DAY });
  assert.ok(rankOf(longer) > rankOf(b));
  const meta = boardMetadata(longer);
  assert.deepEqual(meta.history, ['p1', 'p2']);
  assert.deepEqual(meta.attributes.find((a) => a.trait_type === 'Myth'), { trait_type: 'Myth', value: 'The labours of Heracles', verdict: 'true' });
  assert.equal(meta.attributes.find((a) => a.trait_type === 'Rank')?.value, 1110);
});

test('a jury is drawn by lot from the members, the same for everyone who redoes the draw', () => {
  const members = Array.from({ length: 100 }, (_, i) => `m${i}`);
  const jury = drawJury(members, 'beacon-42');
  assert.equal(jury.length, RULES.jurySize);
  assert.deepEqual(jury, drawJury([...members].reverse(), 'beacon-42'));
  assert.equal(new Set(jury).size, jury.length);
  assert.equal(drawJury(['a', 'b'], 'x').length, 2); // fewer members than seats: everyone sits
});

test('a proposal that may break an entrenched promise is judged by a jury, never by the Senate or the Founder', () => {
  assert.deepEqual(reviewOutcome('true', 'ordinary'), { ballot: false, kind: 'ordinary' });
  assert.deepEqual(reviewOutcome('contested', 'ordinary'), { ballot: true, kind: 'charter' }); // only by two thirds, twice
  assert.deepEqual(reviewOutcome('contested', 'censure'), { ballot: true, kind: 'censure' });
  assert.deepEqual(reviewOutcome('false', 'rules'), { ballot: true, kind: 'rules' });
});

test('a jury that stays silent gives no verdict, and its answers are opened in the last days', () => {
  assert.equal(juryHeard({ true: 5, false: 4, between: 3 }), false);
  assert.equal(juryHeard({ true: 5, false: 4, between: 4 }), true, '13 of 25');
  assert.deepEqual([3, 7, 21].map((d) => juryOpeningDays(d)), [1, 3, 9]);
});

test('the server gives notice to few members a day, and pauses do not follow each other', () => {
  assert.deepEqual([1, 199, 1000].map(noticesADay), [1, 1, 10]);
  assert.equal(mayPause(null, 0), true);
  assert.equal(mayPause(10 * DAY, 39 * DAY), false);
  assert.equal(mayPause(10 * DAY, 40 * DAY), true);
});

test('proof of game for voters: a new member’s vote starts after 30 days and 7 days of play, and the wait is capped', () => {
  const who = { member: true, adult: true, joinedAt: GENESIS, playDays: 7 };
  assert.match(mayVote(who, GENESIS + 29 * DAY).why || '', /1 to go/);
  assert.equal(mayVote(who, GENESIS + 30 * DAY).ok, true);
  assert.match(mayVote({ ...who, playDays: 5 }, GENESIS + 60 * DAY).why || '', /2 to go/);
  assert.equal(mayVote({ ...who, adult: false }, GENESIS + 60 * DAY).ok, false);
  assert.equal(mayVote({ ...who, member: false }, GENESIS + 60 * DAY).ok, false);
  // no vote can lock newcomers out: 90 days and 30 days of play at the very most
  assert.throws(() => changeRules(RULES, { maturityDays: 365 }), /between/);
  assert.throws(() => changeRules(RULES, { maturityPlayDays: 100 }), /between/);
  assert.equal(changeRules(RULES, { maturityDays: 0, maturityPlayDays: 0 }).maturityDays, 0);
});

test('sleeping members keep every right but are not counted for the quorum', () => {
  const now = GENESIS + 800 * DAY;
  assert.equal(isAwake(now - 364 * DAY, now), true);
  assert.equal(isAwake(now - 365 * DAY, now), false);
  const m = (lastActiveAt, extra = {}) => ({ member: true, adult: true, joinedAt: GENESIS, playDays: 10, lastActiveAt, ...extra });
  const members = [m(now - DAY), m(now - 30 * DAY), m(now - 500 * DAY), m(now - DAY, { joinedAt: now - 3 * DAY }), m(now - DAY, { playDays: 0 })];
  assert.equal(electorate(members, now), 2); // one asleep, one too new, one has not played yet
  // the sleeper's vote still counts the moment they cast it: mayVote never asks when they were last seen
  assert.equal(mayVote(members[2], now).ok, true);
  assert.throws(() => changeRules(RULES, { sleepDays: 30 }), /between/); // nobody is put to sleep after a month away
});

test('a decision waits before it is carried out, so a review can still be called; a recall acts at once', () => {
  assert.equal(executionAt('ordinary', GENESIS), GENESIS + 3 * DAY);
  assert.equal(executionAt('rules', GENESIS), GENESIS + 3 * DAY);
  assert.equal(executionAt('charter', GENESIS), GENESIS + 14 * DAY);
  assert.equal(executionAt('recall', GENESIS), GENESIS);
  assert.throws(() => changeRules(RULES, { executionDelayDays: { ordinary: 0 } }), /between/);
  assert.equal(changeRules(RULES, { executionDelayDays: { charter: 30 } }).executionDelayDays.charter, 30);
  assert.throws(() => executionAt(/** @type {any} */ ('decree'), GENESIS), /Unknown/);
});

test('a petition is answered in public within 30 days; a citizens’ panel of 99 is drawn by lot', () => {
  assert.equal(petitionDue(GENESIS), GENESIS + 30 * DAY);
  const members = Array.from({ length: 500 }, (_, i) => `m${i}`);
  const panel = drawPanel(members, 'beacon-7');
  assert.equal(panel.length, 99);
  assert.equal(new Set(panel).size, 99);
  assert.deepEqual(panel, drawPanel([...members].reverse(), 'beacon-7'));
  assert.notDeepEqual(panel.slice(0, 25), drawJury(members, 'beacon-7')); // a different draw from the jury's
});

test('the lantern goes to one member by lot, never to the proposer or to those who give the opinion', () => {
  const members = Array.from({ length: 30 }, (_, i) => `m${i}`);
  const first = /** @type {string} */ (drawLantern(members, 'beacon-7', ['m0']));
  assert.ok(first !== 'm0' && members.includes(first));
  assert.equal(drawLantern([...members].reverse(), 'beacon-7', ['m0']), first);
  assert.notEqual(drawLantern(members, 'beacon-7', ['m0', first]), first);
  assert.equal(drawLantern(['m0'], 'beacon-7', ['m0']), null); // nobody left, and the vote goes on
});
