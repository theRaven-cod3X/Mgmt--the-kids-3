import test from 'node:test';
import assert from 'node:assert/strict';
import { FOUNDING_START, genesisPools, parseDukat } from '../public/economy.js';
import { PILOT, grantEligibility, grantPreview, pilotLedger, pilotRoster, pilotSnapshot, pilotSupply } from '../public/treasury-pilot.js';

const day = 86_400_000;
const vote = (at, yes = 26) => ({ members: 200, at, votes: { yes, no: 13, abstain: 1 } });
const seats = (decision, at, roster = 1) => [1, 2, 5].map(seat => ({ seat, at, roster, decision }));
const count = PILOT.handover + 14 * day;
const motion = (id, when = count) => ({
  id, vote: vote(when), queuedAt: when + day, at: when + 8 * day, confirmations: seats(id, when + day),
});
const policy = (id, when = count) => ({
  ...motion(id, when), first: vote(when - 44 * day), at: when + 15 * day, type: 'control',
});
const award = { member: 0, role: 'author', reviewer: 3, reviewedAt: PILOT.handover, amount: 101n, work: 'lesson', open: true };
const programme = { ...motion(1), type: 'programme', seat: 'music', grants: [award] };
const completion = { type: 'completion', programme: 1, member: 0, at: count + 12 * day,
  confirmations: seats(1, count + 11 * day).map(c => ({ ...c, deliveryFor: 0 })), published: true, struck: false, reviewer: 3 };
const opening = PILOT.project;
const snapshot = pilotSnapshot(FOUNDING_START, count);

test('v2 is an isolated exact proposal with no changes to v1, no staking and bounded inflation', () => {
  assert.equal(genesisPools().treasury, parseDukat('5950000.17'));
  assert.equal(PILOT.project, parseDukat('9333333.60'));
  assert.equal(PILOT.team, parseDukat('2333333.40'));
  assert.equal(PILOT.project + PILOT.team, parseDukat('11666667'));
  assert.equal(PILOT.teamStakeable, false);
  assert.equal(PILOT.handover, Date.UTC(2030, 3, 25));
  assert.equal(pilotSupply(0), PILOT.supply);
  assert.equal(snapshot.supplyAfterThreeYears, parseDukat('12380760.353736'));
  assert.equal(pilotSupply(500), parseDukat('13505625.385875'));
  for (const bps of [-1, 0.1, 501, NaN]) assert.throws(() => pilotSupply(bps));
});

test('team cliff is one whole day and actual genesis always starts a three-calendar-year vest', () => {
  for (const [genesis, end] of [
    [FOUNDING_START, PILOT.handover], [Date.UTC(2031, 5, 5, 12), Date.UTC(2034, 5, 5, 12)],
    [Date.UTC(2028, 1, 29), Date.UTC(2031, 2, 1)], [Date.UTC(2029, 0, 1), Date.UTC(2032, 0, 1)],
  ]) {
    const get = at => pilotSnapshot(genesis, at);
    assert.equal(get(genesis - 1).vested, 0n);
    assert.equal(get(genesis + day - 1).vested, 0n);
    assert.equal(get(genesis + day).vested, PILOT.team / BigInt((end - genesis) / day));
    assert.equal(get(genesis).end, end);
    assert.ok(get(end - 1).locked > 0n);
    assert.equal(get(end).vested, PILOT.team);
    assert.equal(get(end + day).locked, 0n);
  }
  assert.throws(() => pilotSnapshot(NaN, count));
  assert.throws(() => pilotSnapshot(count, count, -1n));
});

test('only a community-approved roster vests, including an eligible author and no default recipient', () => {
  const genesis = FOUNDING_START, decision = vote(genesis - 3 * day);
  const a = { member: 0, amount: 21n, adult: true, wallet: true };
  const b = { ...a, member: 2, amount: PILOT.team - a.amount };
  const run = (roster, ballot = decision) => pilotRoster(genesis, PILOT.handover, ballot, roster);
  const rows = run([a, b]);
  assert.equal(rows[0].vested, 21n);
  assert.ok(rows.every(row => !row.stakeable && row.locked === 0n));
  for (const invalid of [[a], [a, { ...b, member: 0 }], [{ ...a, adult: false }, b], [a, { ...b, wallet: false }]]) assert.throws(() => run(invalid));
  assert.throws(() => run([a, b], vote(genesis - 2 * day)));
  assert.throws(() => run([a, b], vote(decision.at, 13)));
});

test('the 27 equal fields sit inside the ceiling, with rounding dust kept in the project', () => {
  const { grantPool, perField, perGrant, remainder, annualLimit } = snapshot;
  assert.equal(grantPool, parseDukat('466666.68'));
  assert.equal(annualLimit, grantPool * 4n);
  assert.equal(perField * 27n + remainder, grantPool);
  assert.equal(remainder, 3n);
  assert.equal(perGrant, parseDukat('4320.987777'));
  assert.equal(grantEligibility(perGrant, 'member', 0).eligible, true);
  assert.equal(grantEligibility(perGrant + 1n, 'member', count).reason, 'amount');
  assert.equal(grantEligibility(0n, 'author', count).reason, 'amount');
  assert.equal(grantEligibility(1n, 'author', PILOT.handover - 1).reason, 'handover');
  assert.equal(grantEligibility(1n, 'senator', count).reason, 'senator');
  assert.equal(grantEligibility(1n, 'ineligible', count).reason, 'adult-wallet');
  assert.deepEqual(grantPreview(101n), { first: 50n, second: 51n });
  assert.throws(() => grantPreview(0n));
});

test('the author must wait for handover, a prior independent review, a vote and the full wait', () => {
  assert.equal(pilotLedger(opening, []).paid, 0n);
  for (const change of [{ reviewer: 0 }, { reviewer: undefined }, { role: 'member' }, { role: 'senator' }, { work: 'playing' },
    { reviewedAt: PILOT.handover - 1 }, { reviewedAt: PILOT.handover + 1 }, { open: false }]) {
    assert.throws(() => pilotLedger(opening, [{ ...programme, grants: [{ ...award, ...change }] }]));
  }
  for (const change of [{ ...motion(1, count - 1) }, { vote: vote(count, 13) }, { at: programme.at - 1 },
    { seat: 'unknown' }, { grants: [award, award] }, { grants: [{ ...award, amount: snapshot.perGrant + 1n }] }]) {
    assert.throws(() => pilotLedger(opening, [{ ...programme, ...change }]));
  }
  const first = pilotLedger(opening, [programme]);
  assert.equal(first.paid, 50n);
  assert.equal(first.reserved, 51n);
  assert.equal(first.remaining, snapshot.annualLimit - 101n);
  assert.equal(first.fields.get('music'), 101n);
  assert.throws(() => pilotLedger(opening, [programme, programme]));
});

test('completion requires publication, a reviewer and fresh confirmations, with a final jury refusal', () => {
  for (const change of [{ published: false }, { reviewer: 0 }, { member: 1 }, { confirmations: programme.confirmations },
    { confirmations: seats(1, completion.at) }, { confirmations: completion.confirmations.map(c => ({ ...c, deliveryFor: 2 })) }]) {
    assert.throws(() => pilotLedger(opening, [programme, { ...completion, ...change }]));
  }
  assert.throws(() => pilotLedger(opening, [completion]));
  const done = pilotLedger(opening, [programme, completion]);
  assert.equal(done.paid, 101n);
  assert.equal(done.reserved, 0n);
  assert.equal(done.committed, 101n);
  assert.throws(() => pilotLedger(opening, [programme, completion, completion]));
  const refused = { ...completion, published: false, struck: true };
  assert.equal(pilotLedger(opening, [programme, refused]).paid, 50n);
  assert.throws(() => pilotLedger(opening, [programme, refused, completion]));
});

test('every programme and spend counts cumulatively against the original year opening', () => {
  const full = { ...programme, grants: [1, 2, 3, 4].map(member => ({ member, amount: snapshot.perGrant, work: 'music', role: 'member', open: true })) };
  const more = { ...programme, ...motion(2) };
  assert.throws(() => pilotLedger(opening, [full, more]), /field/);
  assert.equal(pilotLedger(opening, [full, { ...more, seat: 'education' }]).fields.size, 27);
  const rest = { ...policy(2), type: 'spend', amount: snapshot.annualLimit - award.amount };
  assert.equal(pilotLedger(opening, [programme, rest]).remaining, 0n);
  assert.throws(() => pilotLedger(opening, [programme, { ...rest, amount: rest.amount + 1n }]), /limit/);
  assert.throws(() => pilotLedger(opening, [programme, { ...rest, at: Date.UTC(2031, 0, 1) }]), /year/);
});

test('spend and control need three distinct current seats bound to this motion and its time', () => {
  const spend = { ...motion(1), type: 'spend', amount: opening / 20n };
  assert.equal(pilotLedger(opening, [spend]).paid, spend.amount);
  const control = policy(1);
  for (const event of [spend, control]) {
    const [a, b] = event.confirmations;
    for (const c of [a, { ...a, seat: 6 }, { ...a, seat: 3, decision: 2 }, { ...a, seat: 3, roster: 2 },
      { ...a, seat: 3, at: count }, { ...a, seat: 3, at: event.at + 1 }]) {
      assert.throws(() => pilotLedger(opening, [{ ...event, confirmations: [a, b, c] }]), /distinct/);
    }
  }
  const next = { ...spend, ...motion(2, count + 16 * day) };
  assert.throws(() => pilotLedger(opening, [control, next]), /distinct/);
  assert.equal(pilotLedger(opening, [control, { ...next, confirmations: seats(2, next.queuedAt, 2) }]).roster, 2);
});

test('above five percent and control need two passing ballots, a 30-day gap, a full second ballot and 14-day wait', () => {
  for (const event of [policy(1), { ...policy(1), type: 'spend', amount: opening / 20n + 1n }]) {
    for (const first of [undefined, vote(count - 44 * day, 13), vote(count - 44 * day + 1)]) {
      assert.throws(() => pilotLedger(opening, [{ ...event, first }]), /vote/);
    }
    assert.throws(() => pilotLedger(opening, [{ ...event, at: event.at - 1 }]), /timelock/);
    assert.equal(pilotLedger(opening, [event]).committed, event.amount ?? 0n);
  }
});

test('treasuryComparison preserves the 51/49 launch draft alongside the 80/20 pilot and keeps rates distinct', async () => {
  const { MONEY, GENESIS } = await import('../public/economy.js');
  const { treasuryComparison } = await import('../public/pilot-data.js');
  const cmp = treasuryComparison();
  assert.equal(cmp.supply, GENESIS.supply);
  assert.equal(cmp.draftTreasury, parseDukat('5950000.17'));
  assert.equal(cmp.draftFounder, parseDukat('5716666.83'));
  assert.equal(cmp.pilotProject, parseDukat('9333333.60'));
  assert.equal(cmp.pilotTeam, parseDukat('2333333.40'));
  assert.equal(cmp.projectDelta, parseDukat('3383333.43'));
  assert.equal(cmp.supply * 29n, cmp.projectDelta * 100n);
  // Launch draft inflation is 0%, illustrative pilot is 2%, validator pay cap on bonded stake is 5%.
  assert.equal(MONEY.inflation, 0);
  assert.equal(PILOT.inflationBps, 200);
  assert.equal(PILOT.maxInflationBps, 500);
});
