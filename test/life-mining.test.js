import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { pipTopic } from '../public/pip-chat.js';
import { workshop } from '../scripts/compute-demo.mjs';
import { committee, issue, order, review, submit } from '../server/compute/committee.js';
import { WORKER_POOL, REVIEW_POOL } from '../server/compute/rewards.js';
import { reviewedQueries, trainRouter } from '../server/compute/training.js';
import { emptyMining, miningSet, issueWork, runWork, mine, preparedAnswer } from '../server/life-chain/mining.js';

const now = Date.UTC(2027, 4, 15), june = Date.UTC(2027, 5, 1);
const chain = 'a'.repeat(64), parent = 'b'.repeat(64), other = 'c'.repeat(64);
const copy = v => JSON.parse(JSON.stringify(v));

function lab(count = 4) {
  const { roster, signer } = workshop(count);
  const base = committee(roster, now);
  const weights = Object.fromEntries(base.nodes.map(n => [n.operator, n.stake]));
  const set = miningSet(base, weights, chain, parent);
  const approve = (set, result, at = now) => ({
    result, approvals: result.ticket.order.reviewers.map(op => review(set, result, op, at, signer)),
  });
  async function complete(item, at = now, target = set) {
    const ticket = issueWork(target, emptyMining(), item, at, signer);
    const work = await runWork(target, ticket, ticket.order.worker, 'cpu', null, () => at, signer);
    return approve(target, work, at);
  }
  return { signer, base, set, weights, approve, complete };
}

test('work uses the active parent stake and the first remaining licenced requester', async () => {
  const { base, weights, complete } = lab(5);
  const old = base.nodes.map(n => n.operator);
  delete weights['node-01'];
  weights['node-02'] += 10n;
  const set = miningSet(base, weights, chain, parent);
  assert.equal(set.nodes[0].operator, 'node-02');
  assert.equal(set.total, 4000000010n);
  assert.deepEqual(base.nodes.map(n => n.operator), old);
  assert.equal(base.nodes[1].stake, 1000000000n);
  const report = mine(emptyMining(), set, await complete(1, now, set), now);
  assert.deepEqual(Object.keys(report.months['2027-05'].earned).sort(), ['node-03', 'node-04', 'node-05']);
  for (const bad of [{ 'node-00': 1000000000n }, { 'node-05': 0n }, { 'node-05': 2000001000n }, { 'node-02': 1e9 }]) {
    assert.throws(() => miningSet(base, { ...weights, ...bad }, chain, parent));
  }
  delete weights['node-05'];
  assert.throws(() => miningSet(base, weights, chain, parent));
});

test('standalone, other-chain, other-parent and different-weight certificates cannot cross the boundary', async () => {
  const { set, base, signer, weights, complete, approve } = lab();
  const cert = await complete(4);
  const state = emptyMining();
  const result = mine(state, set, cert, now);
  assert.deepEqual(state, emptyMining());
  assert.deepEqual(preparedAnswer(set, cert, now), pipTopic('beep'));
  assert.deepEqual(result.months['2027-05'], { worker: '666', review: '110', earned: {
    'node-03': '666', 'node-04': '55', 'node-02': '55',
  } });
  for (const different of [base, miningSet(base, weights, other, parent), miningSet(base, weights, chain, other),
    miningSet(base, { ...weights, 'node-03': weights['node-03'] + 1n }, chain, parent)]) {
    assert.throws(() => mine(state, different, cert, now));
  }
  const legacy = issue(base, order(base, 4, now, '0'.repeat(32)), signer);
  const labCert = approve(base, submit(base, legacy, 'beep', now, signer));
  for (const target of [base, set]) assert.throws(() => mine(state, target, labCert, now));
  for (const invalid of [{ ...cert, extra: 0 }, { ...cert, approvals: [] }, { ...cert, approvals: Array(2).fill(cert.approvals[0]) },
    { ...cert, result: { ...cert.result, output: 'rules' } }]) {
    assert.throws(() => mine(state, set, invalid, now));
    assert.throws(() => preparedAnswer(set, invalid, now));
  }
  assert.throws(() => mine(state, set, cert, cert.result.ticket.order.expires));
});

test('replay after serializing a block or reissuing the same item next month cannot earn again', async () => {
  const { set, base, weights, signer, complete } = lab();
  const first = await complete(1);
  const after = copy(mine(emptyMining(), set, first, now));
  assert.throws(() => mine(after, set, copy(first), now), /already credited/);
  const next = miningSet(base, weights, chain, other);
  const replay = await complete(1, june, next);
  assert.throws(() => mine(after, next, replay, june), /already credited/);
  assert.throws(() => issueWork(next, after, 1, june, signer), /already credited/);
  const later = mine(after, next, await complete(2, june, next), june);
  assert.deepEqual(later.months['2027-05'], after.months['2027-05']);
  assert.equal(later.months['2027-06'].worker, '666');
  assert.equal(Object.keys(later.paid).length, 2);
});

test('the assigned worker signs canonical CPU or checked GPU output only for valid, live work', async t => {
  const { set, signer, complete, approve } = lab();
  const cert = await complete(0);
  const { ticket } = cert.result, { worker, expires } = ticket.order;
  const run = (mode, model) => runWork(set, ticket, worker, mode, model, () => now, signer);
  const gpu = await run('gpu', trainRouter());
  assert.deepEqual(gpu, cert.result);
  assert.deepEqual(Object.keys(gpu.output), ['counts', 'version']);
  assert.equal(preparedAnswer(set, cert, now), null);
  const state = mine(emptyMining(), set, cert, now);
  assert.equal(state.months['2027-05'].review, '444');
  const sorted = JSON.parse(JSON.stringify(cert, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v));
  assert.deepEqual(mine(emptyMining(), set, sorted, now), state);
  const noncanonical = approve(set, submit(set, ticket, trainRouter(), now, signer));
  assert.throws(() => mine(emptyMining(), set, noncanonical, now), /encoding/);
  const wrong = trainRouter();
  wrong.counts[0]++;
  await assert.rejects(run('gpu', wrong));
  await assert.rejects(run('cpu', wrong));
  let time = now;
  await assert.rejects(runWork(set, ticket, worker, 'cpu', null, () => { const at = time; time = expires; return at; }, signer));
  const probe = t.mock.method(http, 'request', () => { throw new Error('No external inference in test'); });
  await assert.rejects(run('ollama', null));
  const classify = issueWork(set, emptyMining(), 1, now, signer);
  await assert.rejects(runWork(set, classify, 'node-01', 'ollama', null, () => now, signer));
  await assert.rejects(runWork(set, classify, classify.order.worker, 'ollama', null, () => classify.order.expires, signer));
  assert.equal(probe.mock.callCount(), 0);
});

test('issuance and settlement independently check the full price before crediting only earned whole Beeps', async () => {
  const { set, complete } = lab();
  const cert = await complete(1);
  let calls = 0;
  const counted = () => { calls++; throw new Error('Unexpected signature'); };
  for (const amounts of [{worker: String(WORKER_POOL - 665n)}, {review: String(REVIEW_POOL - 110n)}]) {
    const state = { paid: {}, months: { '2027-05': {worker: '0', review: '0', earned: {}, ...amounts} } };
    assert.throws(() => issueWork(set, state, 1, now, counted), /budget/);
    assert.throws(() => mine(state, set, cert, now), /budget/);
  }
  assert.throws(() => issueWork(set, emptyMining(), 1, set.nodes[0].until, counted));
  assert.equal(calls, 0);
  let state = emptyMining();
  for (let item = 0; item <= reviewedQueries.length; item++) state = mine(state, set, await complete(item), now);
  const report = state.months['2027-05'];
  const earned = Object.values(report.earned).reduce((sum, n) => sum + BigInt(n), 0n);
  assert.equal(BigInt(report.worker) + BigInt(report.review), earned);
  assert.equal(earned, 3108n + 776n * BigInt(reviewedQueries.length));
});
