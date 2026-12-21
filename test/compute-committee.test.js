import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { workshop } from '../scripts/compute-demo.mjs';
import { pipTopic } from '../public/pip-chat.js';
import { committee, order, checkTicket, pledge, review, submit } from '../server/compute/committee.js';
import { journal } from '../server/compute/ledger.js';
import { WORKER_POOL, REVIEW_POOL } from '../server/compute/rewards.js';
import { reviewedQueries, trainRouter } from '../server/compute/training.js';

const now = Date.UTC(2027, 4, 15), june = Date.UTC(2027, 5, 1), period = '2027-05';

function lab(t) {
  const { roster, signer } = workshop();
  const set = committee(roster, now);
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const clock = { at: now };
  const ledger = journal(db, set, () => clock.at);
  function work(item) {
    const ticket = ledger.request(item, signer);
    const output = item ? reviewedQueries[item - 1].id : trainRouter();
    const result = submit(set, ticket, output, clock.at, signer);
    const approvals = ticket.order.reviewers.map(id => review(set, result, id, clock.at, signer));
    return { ticket, result, approvals };
  }
  return { db, set, signer, clock, ledger, work };
}

test('the pinned set needs independent adult operators, valid licences and stake outside the locked pools', () => {
  const { roster } = workshop();
  assert.throws(() => committee(roster.slice(1), now), /complete validator set/);
  for (const change of [{ adult: false }, { member: false }, { senator: true }, { revoked: true },
    { playDays: 6 }, { joinedAt: roster[0].grantedAt - 1 }, { until: now }, { grantedAt: now + 1 },
    { selfBond: '999999999' }, { stake: '999999999' }, { stake: '2000000000' }, { selfBond: 1e9 },
    { key: roster[1].key }, { operator: roster[1].operator }, { unknown: true }]) {
    assert.throws(() => committee([{ ...roster[0], ...change }, ...roster.slice(1)], now));
  }
  // Individually within weight caps and below genesis, but above the unlocked 51% together.
  assert.throws(() => committee(roster.map(n => ({ ...n, stake: '1500000000000' })), now), /stake distribution/);
});

test('both total and independent stake must strictly exceed two thirds', () => {
  const { roster } = workshop(6);
  const plan = nodes => order(committee(nodes, now), 0, now, '0'.repeat(32));
  // Worker plus three reviewers is only 4/6 of all stake.
  assert.deepEqual(plan(roster).reviewers, ['node-03', 'node-04', 'node-05', 'node-06']);
  // Worker plus two now has 7/10, but reviewers alone have only 4/6 of eligible stake.
  const weighted = roster.map((n, i) => ({ ...n, stake: String([1, 3, 2, 2, 1, 1][i] * 1e9) }));
  assert.deepEqual(plan(weighted).reviewers, ['node-03', 'node-04', 'node-05']);
  roster[4].until = now + 100;
  assert.equal(plan(roster).expires, now + 100);
});

test('signed results and reviews bind the order, worker, output, reviewers and roster', t => {
  const { set, signer, ledger, work } = lab(t);
  const { ticket, result, approvals: [a, b] } = work(1);
  assert.throws(() => checkTicket(committee(workshop().roster, now), ticket, now));
  assert.throws(() => checkTicket(set, ticket, now - 1));
  for (const change of [{ worker: 'node-01' }, { workerBeeps: '667' }, { item: 2 }, { extra: '' }]) {
    assert.throws(() => checkTicket(set, { ...ticket, order: { ...ticket.order, ...change } }, now));
  }
  assert.throws(() => submit(set, ticket, 'unapproved', now, signer));
  for (const id of ['node-01', ticket.order.worker]) assert.throws(() => review(set, result, id, now, signer));
  for (const pair of [[a], [a, a], [a, b, b], [a, { ...b, signature: a.signature }],
    [a, { ...b, signature: result.signature }], [a, { ...b, extra: true }]]) {
    assert.throws(() => ledger.settle(result, pair));
  }
  for (const change of [{ output: 'wrong' }, { signature: ticket.signature }, { note: 'extra' }]) {
    assert.throws(() => ledger.settle({ ...result, ...change }, [a, b]));
  }
  assert.deepEqual(ledger.balance().earned, {});
  const receipt = ledger.settle(result, [b, a]);
  assert.deepEqual(receipt.response, pipTopic(reviewedQueries[0].id));
  assert.deepEqual(receipt.points, { [ticket.order.worker]: 666n, [a.reviewer]: 55n, [b.reviewer]: 55n });
  assert.throws(() => ledger.settle(result, [a, b]), /reservation/);
  assert.deepEqual(ledger.balance().earned, receipt.points);
});

test('a budget or catalog collision never invokes the signer and failed signing releases the hold', t => {
  const { db, ledger, signer } = lab(t);
  let calls = 0;
  const counted = (...args) => { calls++; return signer(...args); };
  assert.throws(() => ledger.request(1, () => { throw new Error('offline'); }), /offline/);
  assert.equal(ledger.balance().pending, 0);
  ledger.request(1, counted);
  assert.throws(() => ledger.request(1, counted), /reserved/);
  // Simulate prior reservations from other catalogues without issuing thousands of tickets.
  db.prepare('UPDATE lab_work SET worker=?').run(WORKER_POOL);
  assert.throws(() => ledger.request(2, counted), /budget/);
  db.prepare('UPDATE lab_work SET worker=666,review=?').run(REVIEW_POOL);
  assert.throws(() => ledger.request(2, counted), /budget/);
  assert.equal(calls, 1);
});

test('an expired or interrupted job cannot double-credit its replacement', t => {
  const { db, ledger, clock, work } = lab(t);
  const first = work(1);
  assert.equal(ledger.balance().availableReview, REVIEW_POOL - 111n);
  clock.at = first.ticket.order.expires;
  assert.equal(ledger.balance().availableReview, REVIEW_POOL);
  clock.at = june - 1;
  const late = work(1);
  assert.equal(late.ticket.order.expires, june);
  clock.at = june;
  const next = work(1);
  assert.throws(() => ledger.settle(late.result, late.approvals), /expired/);
  assert.throws(() => ledger.settle(next.result, late.approvals), /signature/);
  db.exec("CREATE TRIGGER interrupt BEFORE INSERT ON lab_points WHEN NEW.points=55 BEGIN SELECT RAISE(ABORT,'interrupt'); END");
  assert.throws(() => ledger.settle(next.result, next.approvals), /interrupt/);
  assert.deepEqual(ledger.balance().earned, {});
  assert.equal(ledger.balance().pending, 1);
  db.exec('DROP TRIGGER interrupt');
  ledger.settle(next.result, next.approvals);
  assert.equal(ledger.balance().availableReview, REVIEW_POOL - 110n);
  assert.equal(ledger.balance(period).accepted, 0);
});

test('only a complete verified catalogue exports public aliases and previously credited work stays closed', t => {
  const { ledger, work, clock, signer } = lab(t);
  for (let item = 0; item <= reviewedQueries.length; item++) {
    const { result, approvals } = work(item);
    assert.throws(() => ledger.exportAliases(), /Incomplete/);
    ledger.settle(result, approvals);
  }
  assert.deepEqual(ledger.exportAliases(), reviewedQueries.map(q => [q.question, q.id]));
  assert.equal(ledger.balance().availableWorker, WORKER_POOL - 2664n - BigInt(reviewedQueries.length) * 666n);
  clock.at = june;
  assert.throws(() => ledger.request(0, signer), /accepted/);
});

test('only a signed, voluntary pledge against the original closed epoch can preview a grant', t => {
  const { db, ledger, set, signer, work, clock } = lab(t);
  const { result, approvals } = work(0);
  ledger.settle(result, approvals);
  const worker = result.ticket.order.worker;
  const plan = { eligible: { [worker]: { adult: true, wallet: true, senator: false, founderInFoundingTerm: false } },
    budget: 100_000_000n, treasury: 1_000_000_000_000n, spentThisYear: 0n, treasuryAtYearStart: 1_000_000_000_000n, fieldSpent: 0n };
  const offer = pledge(set, period, worker, '1000', signer);
  assert.throws(() => ledger.preview(period, [offer], plan), /closed/);
  const other = workshop();
  const rotated = journal(db, committee(other.roster, now), () => clock.at);
  assert.throws(() => rotated.request(1, other.signer), /Roster/);
  clock.at = june;
  assert.throws(() => rotated.preview(period, [offer], plan), /original committee/);
  const before = ledger.balance(period);
  for (const offers of [[offer, offer], [{ ...offer, points: '1001' }], [{ ...offer, month: '2027-04' }],
    [{ ...offer, signature: result.signature }], [pledge(set, period, worker, '2665', signer)]]) {
    assert.throws(() => ledger.preview(period, offers, plan));
  }
  assert.equal(ledger.preview(period, [], plan).amount, 0n);
  assert.deepEqual(ledger.preview(period, [offer], plan).grants, { [worker]: 100_000n });
  assert.deepEqual(ledger.balance(period), before);
});
