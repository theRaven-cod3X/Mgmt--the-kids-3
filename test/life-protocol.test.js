import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { workshop } from '../scripts/compute-demo.mjs';
import { pledge, review } from '../server/compute/committee.js';
import { offer, preview } from '../server/life-chain/grants.js';
import { active, blockId, build, finalize, genesis, network, replay, signVote, stakeOrder, supports } from '../server/life-chain/protocol.js';
import { openNode } from '../server/life-chain/node.js';
import { issueWork, runWork } from '../server/life-chain/mining.js';
import { UNBOND_MS } from '../server/life-chain/staking.js';

const start = Date.UTC(2027, 4, 1);
const empty = { stake: [], work: null, fault: null };
const a = 'node-01', b = 'node-02';
function fixture(t, count = 4) {
  const { roster, signer } = workshop(count);
  const pin = genesis(roster, start);
  const net = network(roster, pin);
  const { set, initial } = net;
  const timer = { at: start + 1000 };
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  function open(me = a, options = {}) {
    return openNode(db, net, me, { clock: () => timer.at, ...options });
  }
  const node = open(a, { init: true });
  function propose(batch = {}, state = initial, at = timer.at) {
    return build(set, state, { ...empty, ...batch }, at).proposal;
  }
  function seal(proposal, voters = set.nodes.map(n => n.operator)) {
    return { proposal, votes: voters.map(id => signVote(set, proposal, id, signer)) };
  }
  const order = (state, action, amount) => stakeOrder(set, state, { operator: a, action, amount }, signer);
  return { pin, roster, signer, set, initial, timer, db, node, open, propose, seal, order };
}

test('the previous stake decides and the voter subset never changes the next world seed', t => {
  const { set, initial, seal, propose, order } = fixture(t, 6);
  const proposal = propose({ stake: [order(initial, 'bond', '1000000')] });
  const voters = set.nodes.map(n => n.operator);
  // Four of six would pass if the new bond could vote for itself.
  assert.throws(() => finalize(set, initial, seal(proposal, voters.slice(0, 4))), /Insufficient/);
  const first = seal(proposal, voters.slice(0, 5));
  const other = seal(proposal, voters.slice(1).reverse());
  const state = finalize(set, initial, first);
  assert.deepEqual(finalize(set, initial, other), state);
  assert.equal(state.staking.accounts[a].bonded, '1001000000');
  assert.equal(state.tip, blockId(proposal));
  assert.deepEqual(state.mining, initial.mining);
  assert.throws(() => finalize(set, initial, { proposal, votes: [...first.votes, first.votes[0]] }), /Duplicate/);
  assert.equal(supports(set, proposal, first.votes[0], b), false);
  assert.equal(supports(set, proposal, { ...first.votes[0], hash: initial.tip }, a), false);
});

test('reject altered proposals, transaction reuse and substitution across independent genesis files', t => {
  const { roster, set, initial, timer, propose, order, seal, signer } = fixture(t);
  const tx = order(initial, 'bond', '5000000');
  const proposal = propose({ stake: [tx] });
  const next = finalize(set, initial, seal(proposal));
  const other = network(roster, genesis(roster, start));
  assert.throws(() => replay(set, other.initial, proposal));
  assert.throws(() => build(set, other.initial, { ...empty, stake: [tx] }, timer.at));
  assert.throws(() => propose({ stake: [tx, tx] }));
  for (const patch of [{ nonce: 0 }, { nonce: 2 }, { operator: b }, { amount: '5000001' }, { private: true }]) {
    assert.throws(() => propose({ stake: [{ ...tx, ...patch }] }));
  }
  for (const patch of [{ root: initial.tip }, { height: 2 }, { at: start }, { metadata: 'unwanted' },
    { world: { ...proposal.world, generation: 2 } }, { world: { ...proposal.world, seen: [] } }]) {
    const changed = { ...proposal, ...patch };
    // A quorum cannot make an incorrect transition valid.
    assert.throws(() => finalize(set, initial, seal(changed)));
  }
  assert.throws(() => propose({ stake: [tx] }, next, timer.at + 1000));
  const forged = { ...tx, parent: next.tip, height: 2, nonce: 2 };
  assert.throws(() => propose({ stake: [forged] }, next, timer.at + 1000), /signature/);
  assert.throws(() => stakeOrder(set, initial, { operator: a, amount: '01', action: 'bond' }, signer));
  assert.throws(() => propose({}, next, roster[0].until), /Licence/);
});

test('the lock survives a signer failure, a stale process and a restart before or after commit', t => {
  const { open, node, propose, seal, timer, signer, db } = fixture(t);
  const other = open();
  const proposal = propose();
  const alternate = propose({}, undefined, timer.at + 1000);
  let called = 0;
  const broken = () => { called++; throw new Error('device unavailable'); };
  assert.throws(() => node.vote(alternate, broken), /Future/);
  assert.throws(() => node.vote(proposal, broken), /unavailable/);
  assert.deepEqual(open().pending(), proposal);
  timer.at += 1000;
  assert.throws(() => other.vote(alternate, broken), /double sign/);
  assert.equal(called, 1);
  const signed = open().vote(proposal, signer);
  assert.deepEqual(signed, node.vote(proposal, signer));
  const block = seal(proposal);
  db.exec("CREATE TRIGGER stop_write BEFORE UPDATE ON life_head BEGIN SELECT RAISE(ABORT,'disk fault'); END");
  assert.throws(() => node.commit(block), /disk fault/);
  db.exec('DROP TRIGGER stop_write');
  assert.equal(open().status().height, 0);
  assert.deepEqual(open().pending(), proposal);
  node.commit(block);
  assert.throws(() => other.commit(block), /stale/);
  assert.throws(() => other.vote(proposal, broken), /stale/);
  assert.equal(called, 1);
  assert.equal(open().pending(), null);
  assert.throws(() => open(b));
  assert.throws(() => open(a, { init: true }));
});

test('new signatures require a recent proposal, historical replay accepts the original certified time and a pinned checkpoint', t => {
  const { open, node, propose, seal, timer, signer, db } = fixture(t);
  const proposal = propose();
  timer.at += 3600000;
  assert.throws(() => node.vote(proposal, signer), /Stale/);
  const state = node.commit(seal(proposal));
  const checkpoint = { height: state.height, tip: state.tip };
  assert.equal(open(a, { checkpoint }).status().tip, state.tip);
  assert.throws(() => open(a, { checkpoint: { ...checkpoint, height: 2 } }));
  assert.throws(() => open(a, { checkpoint: { ...checkpoint, tip: proposal.parent } }));
  db.prepare("UPDATE life_blocks SET packet='{}'").run();
  assert.throws(() => open());
});

test('only two genuine conflicting votes authorize a penalty, which can halt an undersized network', t => {
  for (const count of [4, 5]) {
    const { initial, set, signer, timer, node, open, propose, seal } = fixture(t, count);
    const proposal = propose();
    const first = node.vote(proposal, signer);
    node.commit(seal(proposal));
    const state = node.status();
    timer.at += 1000;
    const second = signVote(set, propose({}, initial, timer.at), a, signer);
    const fault = { first, second };
    for (const other of [first, { ...second, operator: b }, { ...second, signature: first.signature }]) {
      assert.throws(() => propose({ fault: { first, second: other } }, state));
    }
    const proof = propose({ fault }, state);
    node.commit(seal(proof));
    const penalized = open().status();
    assert.equal(penalized.staking.slashed, '50000000');
    assert.equal(penalized.staking.accounts[a].revoked, true);
    timer.at += 1000;
    assert.throws(() => propose({ fault }, penalized));
    if (count === 4) assert.throws(() => propose({}, penalized), /active mining stake/);
    else {
      const next = propose({}, penalized);
      assert.throws(() => node.vote(next, signer), /No vote/);
      assert.throws(() => node.commit(seal(next)), /certificate/);
      node.commit(seal(next, set.nodes.slice(1).map(n => n.operator)));
      assert.equal(open().status().height, 3);
    }
  }
});

test('a complete training round, stake withdrawal and historical replay conserve rewards', async t => {
  const { set, initial, signer, timer, node, open, order, propose, seal } = fixture(t);
  const members = active(set, initial, timer.at);
  const ticket = issueWork(members, initial.mining, 0, timer.at, signer);
  const result = await runWork(members, ticket, ticket.order.worker, 'cpu', null, () => timer.at, signer);
  const approvals = ticket.order.reviewers.map(id => review(members, result, id, timer.at, signer));
  const work = { result, approvals };
  const tx = order(initial, 'bond', '10000000');
  const full = seal(propose({ work, stake: [tx] }));
  assert.throws(() => node.commit({ ...full, votes: full.votes.slice(0, 2) }));
  assert.deepEqual(node.status(), initial);
  node.commit(full);
  timer.at += 1000;
  assert.throws(() => propose({ work }, node.status()));
  const unbond = order(node.status(), 'unbond', '5000000');
  node.commit(seal(propose({ stake: [unbond] }, node.status())));
  assert.throws(() => order(node.status(), 'withdraw', '5000000'), /matured/);
  timer.at += UNBOND_MS;
  node.commit(seal(propose({}, node.status())));
  timer.at += 1000;
  const withdraw = order(node.status(), 'withdraw', '5000000');
  node.commit(seal(propose({ stake: [withdraw] }, node.status())));
  const state = node.status();
  assert.deepEqual(open().status(), state);
  assert.equal(state.staking.accounts[a].bonded, '1005000000');
  assert.equal(state.staking.accounts[a].unbonding.length, 0);
  assert.equal(state.nonces[a], 3);
  assert.equal(state.mining.months['2027-05'].worker, '2664');
  assert.equal(state.mining.months['2027-05'].review, '444');
});

test('a signed closed-month grant preview uses only finalized Beeps and leaves funds untouched', async t => {
  const { set, initial, signer, timer, node, open, propose, seal } = fixture(t);
  const members = active(set, initial, timer.at);
  const ticket = issueWork(members, initial.mining, 0, timer.at, signer);
  const result = await runWork(members, ticket, b, 'cpu', null, () => timer.at, signer);
  const approvals = ticket.order.reviewers.map(id => review(members, result, id, timer.at, signer));
  node.commit(seal(propose({ work: { result, approvals } })));
  const month = '2027-05';
  assert.throws(() => offer(set, node.status(), month, b, '1000', signer), /closed/);
  timer.at = Date.UTC(2027, 5, 1);
  node.commit(seal(propose({}, node.status())));
  const closed = open().status();
  assert.throws(() => offer(set, closed, month, b, '2665', signer));
  assert.throws(() => offer(set, closed, month, a, '1', signer));
  const row = offer(set, closed, month, b, '1000', signer);
  timer.at += 1000;
  node.commit(seal(propose({}, closed)));
  const state = open().status();
  const eligible = { [b]: { adult: true, wallet: true, senator: false, founderInFoundingTerm: false } };
  const plan = { budget: '100000000', spentThisYear: '0', fieldSpent: '0', treasuryAtYearStart: initial.staking.treasury, eligible };
  const estimate = preview(set, state, month, [row], plan);
  assert.equal(estimate.amount, 100000n);
  assert.equal(estimate.transferred, 0);
  assert.equal(estimate.tip, state.tip);
  for (const offers of [[row, row], [pledge(set, month, b, '1000', signer)], [{ ...row, points: '1001' }]]) {
    assert.throws(() => preview(set, state, month, offers, plan));
  }
  assert.throws(() => preview(set, { ...state, chain: state.tip }, month, [row], plan));
  assert.throws(() => preview(set, state, month, [row], { ...plan, treasury: '999999999999' }));
  assert.throws(() => preview(set, state, month, [row], { ...plan, eligible: { [b]: { ...eligible[b], senator: true } } }));
  assert.throws(() => preview(set, { ...state, staking: { ...state.staking, treasury: '1' } }, month, [row], plan));
  assert.deepEqual(state, open().status());
});
