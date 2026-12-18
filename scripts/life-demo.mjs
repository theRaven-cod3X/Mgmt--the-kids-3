// Disposable workshop. No operator home, wallet or private material on disk.
import { DatabaseSync } from 'node:sqlite';
import { isDeepStrictEqual } from 'node:util';
import { workshop } from './compute-demo.mjs';
import { exact, review } from '../server/compute/committee.js';
import { reviewedQueries } from '../server/compute/training.js';
import { genesis, network, active, build, finalize, stakeOrder } from '../server/life-chain/protocol.js';
import { issueWork, runWork } from '../server/life-chain/mining.js';
import { UNBOND_MS } from '../server/life-chain/staking.js';
import { openNode } from '../server/life-chain/node.js';

/** @param {import('../server/life-chain/protocol.js').State} state
 * @param {import('../server/life-chain/protocol.js').Block} block @param {number} participants */
function frame(state, block, participants) {
  const { height, tip, world, mining, staking } = state;
  const { parent, stake, work, at } = block.proposal;
  if (!world || stake.some(tx => tx.operator !== 'node-02')) throw new Error('Invalid simulation.');
  const beeps = Object.values(mining.months).reduce((sum, m) => sum + Number(m.worker) + Number(m.review), 0);
  const { earned, bonded } = staking.accounts['node-02'];
  return { height, tip, parent, at, votes: block.votes.length, participants, work: work?.result.ticket.order.item ?? null,
    beeps, bonded, earned, action: stake[0]?.action ?? null, world: { cells: world.cells, side: world.side,
      generation: world.generation, limit: world.limit, ending: world.ending, digest: world.digest } };
}

/** @param {number} count */
export async function lifeDemo(count) {
  if (!Number.isInteger(count) || count < 1 || count > 256) throw new Error('Choose 1–256 generations.');
  const { roster, signer } = workshop();
  let time = Date.UTC(2027, 4, 1);
  const clock = () => time;
  const start = genesis(roster, time);
  const net = network(roster, start);
  const stores = roster.map(() => new DatabaseSync(':memory:'));
  try {
    const peers = stores.map((db, i) => openNode(db, net, roster[i].operator, { init: true, clock }));
    const frames = [];
    const blocks = [];
    for (let height = 1; height <= count; height++) {
      const state = peers[0].status();
      time += height === 3 ? UNBOND_MS : 60_000;
      const set = active(net.set, state, time);
      const item = height <= reviewedQueries.length + 1 ? height - 1 : null;
      let work = null;
      if (item !== null) {
        const ticket = issueWork(set, state.mining, item, time, signer);
        const result = await runWork(set, ticket, ticket.order.worker, 'cpu', null, clock, signer);
        const approvals = ticket.order.reviewers.map(id => review(set, result, id, time, signer));
        work = { result, approvals };
      }
      const action = height === 1 ? 'bond' : height === 2 ? 'unbond' : height === 4 ? 'withdraw' : null;
      const stake = action ? [stakeOrder(net.set, state, {
        operator: 'node-02', action, amount: height === 1 ? '10000000' : '5000000',
      }, signer)] : [];
      const { proposal } = build(net.set, state, { stake, work, fault: null }, time);
      const votes = peers.map(peer => peer.vote(proposal, signer));
      const outcomes = peers.map(peer => peer.commit({ proposal, votes }));
      if (outcomes.some(s => !isDeepStrictEqual(s, outcomes[0]))) throw new Error('Peers disagree.');
      const block = { proposal, votes };
      blocks.push(block);
      frames.push(frame(outcomes[0], block, peers.length));
    }
    const last = peers[0].status();
    const checked = openNode(stores[0], net, roster[0].operator, { clock }).status();
    if (JSON.stringify(checked) !== JSON.stringify(last)) throw new Error('Replay mismatch.');
    return { simulation: true, chain: last.chain, height: last.height, tip: last.tip, validators: peers.length,
      verifiedByReplay: true, mining: last.mining, staking: last.staking, frames, proof: { roster, start, blocks } };
  } finally { stores.forEach(db => db.close()); }
}

// Check the public demonstration independently of its original journals.
// The self-contained roster proves consistency only, never real membership.
/** @param {unknown} input */
export function verifyDemo(input) {
  const run = /** @type {Awaited<ReturnType<typeof lifeDemo>>} */ (input);
  exact(run.proof, ['roster','start','blocks']);
  const { roster, start, blocks } = run.proof;
  const { set, initial } = network(roster, start);
  if (set.nodes.length !== 4 || !Array.isArray(blocks) || !blocks.length || blocks.length > 256) {
    throw new Error('Invalid simulation dimensions.');
  }
  let state = initial;
  const frames = blocks.map(block => {
    state = finalize(set, state, block);
    return frame(state, block, set.nodes.length);
  });
  const result = { simulation: true, chain: state.chain, height: state.height, tip: state.tip, validators: set.nodes.length,
    verifiedByReplay: true, mining: state.mining, staking: state.staking, frames, proof: run.proof };
  if (!isDeepStrictEqual(result, input)) throw new Error('Replay mismatch.');
  return result;
}
