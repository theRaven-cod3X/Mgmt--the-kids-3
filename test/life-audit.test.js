import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { workshop } from '../scripts/compute-demo.mjs';
import { lifeDemo, verifyDemo } from '../scripts/life-demo.mjs';
import { reconcileDemo, reconcileStep } from '../server/life-chain/audit.js';
import { build, finalize, genesis, network, signVote } from '../server/life-chain/protocol.js';

const demo = await lifeDemo(17); // every catalogue item, then an empty block
const { roster, start, blocks } = demo.proof;
const { set, initial } = network(roster, start);
const first = finalize(set, initial, blocks[0]);
const second = finalize(set, first, blocks[1]);
const empty = { stake: [], work: null, fault: null };
const add = (value, n) => String(BigInt(value) + BigInt(n));

function cli(t) {
  const dir = mkdtempSync(join(tmpdir(), 'life-audit-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'demo.json');
  return (text) => {
    writeFileSync(file, text);
    const result = spawnSync(process.execPath, ['scripts/life-audit.mjs', file], { encoding: 'utf8' });
    assert.equal(readFileSync(file, 'utf8'), text);
    return result;
  };
}

test('read-only report reconciles every block, DUKT supply, sparse stake and Beep budgets', t => {
  const { status, stdout, stderr } = cli(t)(JSON.stringify(demo));
  assert.equal(status, 0, stderr);
  const report = JSON.parse(stdout);
  assert.equal(report.tip, demo.tip);
  assert.equal(report.checkedBlocks, 17);
  assert.equal(report.simulation && report.verifiedByReplay, true);
  assert.equal(report.yearOneIssueToFinalStakeBasisPoints, '582605');
  assert.match(report.warning, /Sparse test bonding.*582605/);
  const d = report.testMicroDUKT;
  assert.equal(d.yearOneIssue, '233333340000');
  assert.equal(d.yearOneCap, '583333350000');
  assert.equal(d.totalStake, '4005000000');
  assert.equal(d.pending, '0');
  const rows = report.hypotheticalDelegationMicroDUKT;
  assert.deepEqual(rows.map(r => [r.targetPercentOfGenesis, r.yearOneIssueToStakeBasisPoints]), [[10,'2000'],[25,'800']]);
  for (const r of rows) {
    assert.equal(r.hypotheticalOnly, true);
    assert.equal(BigInt(d.totalStake) + 4n * BigInt(r.extraTreasuryPerNode), BigInt(r.totalStake));
    assert.equal(BigInt(r.remainingTreasury) + BigInt(r.totalStake), BigInt(d.treasury) + BigInt(d.totalStake));
    assert.equal(BigInt(r.operatorShare) + BigInt(r.treasuryShare) + BigInt(r.rounding), BigInt(d.yearOneIssue));
  }
  assert.equal(BigInt(d.issued), 233333340000n * (21n * 1440n + 16n) / (365n * 1440n));
  assert.equal(BigInt(d.issued), BigInt(d.rewards) + BigInt(d.rounding) + 3n); // closed-epoch dust
  const pools = [d.founder, d.treasury, d.totalStake, d.pending, d.liquid, d.rounding, d.slashed];
  assert.equal(pools.reduce((n, value) => n + BigInt(value), 0n), BigInt(d.supply));
  assert.deepEqual(report.beeps, {
    credited: '14748', items: 16, accepted: 16, remaining: 0, unissuedReviewRemainder: '15',
    monthlyWorkerLimit: '857142', monthlyReviewLimit: '142858',
    months: { '2027-05': { worker: '12654', review: '2094', unusedWorker: '844488', unusedReview: '140764',
      earned: { 'node-02': '6544', 'node-03': '4102', 'node-04': '4102' } } },
  });
});

test('rejects altered display data, invalid votes and malformed input without echoing file content', t => {
  const run = cli(t);
  const badFrame = structuredClone(demo), badVote = structuredClone(demo);
  badFrame.frames[2].beeps++;
  badVote.proof.blocks[0].votes[0].signature = 'do-not-echo';
  for (const text of [JSON.stringify(badFrame), JSON.stringify(badVote), 'do-not-echo']) {
    const { status, stdout, stderr } = run(text);
    assert.equal(status, 1);
    assert.equal(stdout, '');
    assert.match(stderr, /verification or economic reconciliation failed/);
    assert.doesNotMatch(stderr, /do-not-echo/);
  }
  assert.throws(() => reconcileDemo({ ...verifyDemo(demo), mining: initial.mining }));
});

test('separate reconciliation catches wrong allocations even when total funds balance', () => {
  const proposal = blocks[1].proposal;
  reconcileStep(first, second, proposal);
  for (const change of [
    s => { s.supply = add(s.supply, 1); s.treasury = add(s.treasury, 1); },
    s => { s.rounding = '1'; s.treasury = add(s.treasury, -1); },
    s => { s.accounts['node-02'].earned = add(s.accounts['node-02'].earned, 1); },
    s => { s.accounts['node-02'].unbonding[0].releaseAt--; },
    s => {
      const a = s.accounts['node-02'], b = s.accounts['node-04'];
      a.liquid = add(a.liquid, 1);
      b.liquid = add(b.liquid, -1);
    },
  ]) {
    const altered = structuredClone(second);
    change(altered.staking);
    assert.throws(() => reconcileStep(first, altered, proposal), /reconciliation/);
  }
});

test('work and stake actions reconcile independently, no block-only Beeps or credit swaps', () => {
  const { work, stake, at } = blocks[0].proposal;
  for (const batch of [{ ...empty, stake }, { ...empty, work }, empty]) {
    const { proposal, next } = build(set, initial, batch, at);
    reconcileStep(initial, next, proposal);
    assert.deepEqual(next.mining, batch.work ? first.mining : initial.mining);
    if (batch.stake.length) assert.deepEqual(next.staking, first.staking);
    assert.throws(() => reconcileStep(initial, first, proposal), /reconciliation/);
  }
  const altered = structuredClone(first);
  const month = altered.mining.months['2027-05'];
  [month.earned['node-02'], month.earned['node-04']] = [month.earned['node-04'], month.earned['node-02']];
  assert.throws(() => reconcileStep(initial, altered, blocks[0].proposal), /reconciliation/);
  const repeated = { ...blocks[1].proposal, work };
  assert.throws(() => reconcileStep(first, second, repeated), /reconciliation/);
});

test('treasury exposure rounds the full delegation before calculating the increase', () => {
  const { roster, signer } = workshop();
  for (const node of roster) node.stake = '2000000019';
  const pin = genesis(roster, start.at);
  const { set, initial } = network(roster, pin);
  const { proposal, next } = build(set, initial, empty, start.at + 1000);
  const votes = roster.map(n => signVote(set, proposal, n.operator, signer));
  const report = reconcileDemo({ proof: { roster, start: pin, blocks: [{ proposal, votes }] },
    staking: next.staking, mining: next.mining });
  const row = report.hypotheticalDelegationMicroDUKT[0];
  assert.equal(row.additionalTreasuryAtRiskPerDoubleSign, 14483333750n);
  assert.equal(row.additionalTreasuryAtRiskPerDoubleSign, row.extraTreasuryPerNode / 20n + 1n);
});

test('annual rollover, delegation, penalty and queued principal reconcile without work credits', () => {
  const { roster, signer } = workshop();
  for (const node of roster) node.stake = '2000000019';
  const { set, initial } = network(roster, genesis(roster, start.at));
  const year = 365 * 86_400_000;
  const one = build(set, initial, empty, start.at + year);
  reconcileStep(initial, one.next, one.proposal);
  assert.equal(one.next.staking.supply, '11900000340000');
  const vote = proposal => signVote(set, proposal, 'node-02', signer);
  const fault = { first: vote(one.proposal), second: vote(build(set, initial, empty, start.at + 1000).proposal) };
  const two = build(set, one.next, { ...empty, fault }, start.at + 2 * year);
  reconcileStep(one.next, two.next, two.proposal);
  assert.equal(two.next.staking.slashed, '100000000');
  assert.equal(two.next.staking.accounts['node-02'].unbonding[0].amount, '950000000');
  assert.deepEqual(two.next.mining, initial.mining);
  two.next.staking.slashed = '99999999';
  two.next.staking.treasury = add(two.next.staking.treasury, 1);
  assert.throws(() => reconcileStep(one.next, two.next, two.proposal), /reconciliation/);
});

test('both monthly limits apply before splitting a review, even when the credited sum fits', () => {
  // Synthetic opening balances near each limit exercise reservation independently
  // of the current small catalogue, which cannot exhaust a monthly pool.
  for (const [pool, opening, added, id] of [
    ['worker', 857142 - 665, 666, 'node-03'], ['review', 142858 - 110, 110, 'node-02'],
  ]) {
    const before = structuredClone(first), after = structuredClone(second);
    const a = before.mining.months['2027-05'], b = after.mining.months['2027-05'];
    const extra = opening - Number(a[pool]);
    a[pool] = String(opening);
    b[pool] = String(opening + added);
    for (const m of [a, b]) m.earned[id] = add(m.earned[id], extra);
    assert.throws(() => reconcileStep(before, after, blocks[1].proposal), /reconciliation/);
    for (const m of [a, b]) {
      m[pool] = add(m[pool], -1);
      m.earned[id] = add(m.earned[id], -1);
    }
    reconcileStep(before, after, blocks[1].proposal);
  }
});
