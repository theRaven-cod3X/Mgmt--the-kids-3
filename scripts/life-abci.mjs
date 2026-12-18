// Private CometBFT integration test. The parent speaks local pipes only.
// No RPC listener, real balances or signer in this process.
import { createInterface } from 'node:readline';
import { network, build, replay, MAX_PACKET } from '../server/life-chain/protocol.js';
import { stakeWeights, UNBOND_MS } from '../server/life-chain/staking.js';

/** @typedef {import('../server/life-chain/protocol.js').State} State */
/** @typedef {import('../server/life-chain/protocol.js').Batch} Batch */
/** @typedef {{start:import('../server/life-chain/protocol.js').Genesis, roster:unknown}} Genesis */
/** @typedef {{op:'prepare'|'process'|'finalize'|'commit',height:number,batch?:Batch,tx?:string}} Request */

/** Generate a queue of signed, public test jobs and stake instructions.
 * Never send the demo's Life votes or expected world frames to the app. */
async function fixture() {
  const { lifeDemo } = await import('./life-demo.mjs');
  const { proof, frames } = await lifeDemo(16);
  return {
    genesis: { start: proof.start, roster: proof.roster },
    queue: proof.blocks.map(({ proposal: { stake, work } }) => ({ stake, work, fault: null })),
    expected: frames.map(f => f.tip),
  };
}

/** @param {Genesis} genesis */
export function application(genesis) {
  const { set, initial } = network(genesis.roster, genesis.start);
  if (set.nodes.length !== 4) throw new Error('Expected the four-validator test.');
  let current = initial;
  /** @type {State|null} */
  let pending = null;

  /** @param {State} state */
  function snapshot(state) {
    const weights = stakeWeights(state.staking);
    const powers = set.nodes.map(n => String(weights[n.operator] ?? 0n));
    const beeps = Object.values(state.mining.months).reduce((sum, m) => sum + Number(m.worker) + Number(m.review), 0);
    return { ok: true, height: state.height, hash: state.tip, powers, beeps };
  }

  /** @param {Request} req */
  function transition({ op, height, batch, tx }) {
    if (height !== current.height + 1) throw new Error('Wrong height.');
    if (op === 'commit') {
      if (!pending) throw new Error('No finalized block.');
      current = pending;
      pending = null;
      return snapshot(current);
    }
    if (pending) throw new Error('Commit the previous transition first.');
    // Rehearsal time. A real network must use agreed block time.
    const at = current.staking.at + (height === 3 ? UNBOND_MS : 60_000);
    if (op === 'prepare') {
      const offer = batch ?? { stake: [], work: null, fault: null };
      const { proposal } = build(set, current, offer, at);
      return { ok: true, tx: JSON.stringify(proposal) };
    }
    if ((op !== 'process' && op !== 'finalize') || typeof tx !== 'string' || Buffer.byteLength(tx) > MAX_PACKET / 2) {
      throw new Error('Refused transaction.');
    }
    const proposed = /** @type {import('../server/life-chain/protocol.js').Proposal} */ (JSON.parse(tx));
    if (proposed.at !== at || proposed.fault !== null || JSON.stringify(proposed) !== tx) {
      throw new Error('Unexpected rehearsal packet.');
    }
    // ProcessProposal can be called repeatedly, in any round. Only Commit
    // advances the local state. CometBFT performs the consensus vote checks.
    const next = replay(set, current, proposed);
    if (op === 'finalize') pending = next;
    return snapshot(next);
  }
  return { initial: snapshot(current), transition };
}

async function serve() {
  const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
  /** @type {ReturnType<typeof application>|undefined} */
  let app;
  for await (const line of input) {
    try {
      if (Buffer.byteLength(line) > MAX_PACKET) throw new Error();
      const request = JSON.parse(line);
      if (!app) {
        app = application(request);
        console.log(JSON.stringify(app.initial));
      } else {
        console.log(JSON.stringify(app.transition(request)));
      }
    } catch { console.log('{"ok":false}'); }
  }
}

if (process.argv[2] === '--rehearsal-worker') await serve();
if (process.argv[2] === '--rehearsal-queue') console.log(JSON.stringify(await fixture()));
