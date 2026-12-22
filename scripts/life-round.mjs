// An explicit, finite round over an operator-provided private packet folder.
// Only public protocol files cross machines. No secrets, listeners or peer URLs.
import { randomUUID } from 'node:crypto';
import { linkSync, lstatSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, sep } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import { active, build, INTERVAL, MAX_PACKET, supports } from '../server/life-chain/protocol.js';
import { canFinalize } from '../public/consensus.js';
import { catalog, checkTicket, digest, review } from '../server/compute/committee.js';
import { issueWork, runWork } from '../server/life-chain/mining.js';
import { load } from './validator-runtime.mjs';

/** @typedef {import('../server/life-chain/protocol.js').Proposal} Proposal */
/** @typedef {import('../server/life-chain/protocol.js').Vote} Vote */
/** @typedef {import('../server/life-chain/protocol.js').Batch} Batch */
/** @typedef {ReturnType<typeof import('../server/life-chain/node.js').openNode>} LifeNode */
/** @typedef {ReturnType<typeof import('./validator-runtime.mjs').operatorRuntime>} Operator */

/** @param {string} path @param {unknown} data */
function publish(path, data) {
  const part = path + '.' + randomUUID();
  writeFileSync(part, JSON.stringify(data), { flag: 'wx', mode: 0o600 });
  try {
    linkSync(part, path);
  } catch (e) {
    // Retries may publish the exact same vote, never replace another operator's packet.
    if (!isDeepStrictEqual(load(path, MAX_PACKET), data)) throw e;
  } finally { unlinkSync(part); }
}

/** @param {LifeNode} node @param {import('../server/compute/committee.js').Committee} set
 * @param {Operator} operator @param {number|null} item @param {Batch['stake']} stake */
export async function round(node, set, { dir, me, sign }, item, stake) {
  const relay = process.env.PIP_LIFE_RELAY;
  if (!relay || !isAbsolute(relay) || realpathSync(relay) !== relay || (relay + sep).startsWith(dir + sep) ||
      (dir + sep).startsWith(relay + sep) || !lstatSync(relay).isDirectory() || (lstatSync(relay).mode & 0o077)) {
    throw new Error('Use an isolated private relay.');
  }
  const state = node.status();
  // A timer may end up to a millisecond early, and the protocol refuses a block that is even that much too soon.
  const next = state.staking.at + INTERVAL;
  while (Date.now() < next) await wait(next - Date.now());
  const members = active(set, state, Date.now());
  const requester = item === null && process.env.PIP_LIFE_LEADER || members.nodes[0].operator;
  if (![me, requester].every(id => members.nodes.some(n => n.operator === id))) throw new Error('Inactive operator.');
  if (item !== null && Object.hasOwn(state.mining.paid, catalog + '/' + item)) throw new Error('Already mined.');
  // Reject invalid or stale local orders before asking anyone to run work.
  build(set, state, { stake, work: null, fault: null }, Date.now());
  // A fresh attempt can replace an expired, unsigned order. It has no
  // influence on the journal's strictly one-vote-per-height rule.
  const attempt = process.env.PIP_LIFE_ATTEMPT ?? '0';
  if (!/^\d{1,8}$/.test(attempt)) throw new Error('Invalid attempt.');
  const slot = digest([state.chain, state.tip, item, stake.map(tx => tx.signature), requester, attempt]);
  const deadline = performance.now() + 120000;
  /** @param {string} name */
  const path = name => join(relay, slot + '-' + name + '.json');
  /** @param {string} name */
  const available = name => !!lstatSync(path(name), { throwIfNoEntry: false });
  async function pause() {
    if (performance.now() >= deadline) throw new Error('Round expired.');
    await wait(100);
  }
  /** @param {string} name */
  async function read(name) {
    while (!available(name)) await pause();
    return load(path(name), MAX_PACKET);
  }
  /** @param {number} at */
  async function waitForClock(at) {
    if (!Number.isSafeInteger(at) || at > Date.now() + 5000) throw new Error('Check clock synchronization.');
    while (at > Date.now()) await pause();
  }
  /** @type {Batch['work']} */
  let work = null;
  if (item !== null) {
    if (me === requester && !available('order')) publish(path('order'), issueWork(members, state.mining, item, Date.now(), sign));
    const ticket = /** @type {import('../server/compute/committee.js').Ticket} */ (await read('order'));
    await waitForClock(ticket.order.issued);
    const job = checkTicket(members, ticket, Date.now());
    if (job.item !== item || job.issued < state.staking.at) throw new Error('Wrong order.');
    if (me === job.worker && !available('result')) {
      const mode = process.env.PIP_LIFE_WORKER ?? 'cpu';
      if (mode !== 'cpu' && mode !== 'gpu' && mode !== 'ollama') throw new Error('Unknown compute mode.');
      const model = mode === 'gpu' ? load(join(dir, 'model.json')) : null;
      const result = await runWork(members, ticket, me, mode, model, Date.now, sign);
      publish(path('result'), result);
    }
    const result = /** @type {import('../server/compute/committee.js').Result} */ (await read('result'));
    if (!isDeepStrictEqual(result.ticket, ticket)) throw new Error('Wrong work result.');
    if (job.reviewers.includes(me)) publish(path('review-' + me), review(members, result, me, Date.now(), sign));
    const approvals = /** @type {import('../server/compute/committee.js').Approval[]} */ (
      await Promise.all(job.reviewers.map(id => read('review-' + id))));
    work = { result, approvals };
  }
  if (me === requester && !available('proposal')) {
    publish(path('proposal'), build(set, state, { stake, work, fault: null }, Date.now()).proposal);
  }
  const proposal = /** @type {Proposal} */ (await read('proposal'));
  if (!isDeepStrictEqual(stake, proposal.stake) || !isDeepStrictEqual(work, proposal.work) || proposal.fault !== null) {
    throw new Error('Unexpected transactions.');
  }
  await waitForClock(proposal.at);
  publish(path('vote-' + me), node.vote(proposal, sign));
  /** @type {Map<string,Vote>} */
  const checked = new Map();
  let weight = 0n;
  while (true) {
    for (const { operator: id, stake: power } of members.nodes) {
      if (checked.has(id) || !available('vote-' + id)) continue;
      try {
        const vote = /** @type {Vote} */ (load(path('vote-' + id), 2048));
        if (!supports(members, proposal, vote, id)) continue;
        checked.set(id, vote);
        weight += power;
      } catch { /* Partial or unavailable peer file. A valid quorum can continue. */ }
    }
    if (canFinalize(weight, members.total)) {
      // The node independently verifies every signature, the weight and the
      // complete transition. Arrival order cannot alter the next seed.
      return node.commit({ proposal, votes: [...checked.values()] });
    }
    await pause();
  }
}
