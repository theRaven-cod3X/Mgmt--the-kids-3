// Proof of Game of Life, private workshop format. Every peer replays the
// transition from its own head. Votes only certify the resulting block ID.
import { randomBytes, verify } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { canFinalize } from '../../public/consensus.js';
import { catalog, committee, digest, exact } from '../compute/committee.js';
import { nextWorld } from './world.js';
import { advanceStaking, initialStaking, slashDoubleSign, stakeWeights } from './staking.js';
import { emptyMining, mine, miningSet } from './mining.js';

/** @typedef {import('../compute/committee.js').Signer} Signer */
/** @typedef {import('../compute/committee.js').Committee} Committee */
/** @typedef {import('./staking.js').StakeAction} Action */
/** @typedef {import('./mining.js').Certificate} Certificate */
/** @typedef {import('./world.js').World} World */
/** @typedef {{protocol:string, roster:string, salt:string, at:number}} Genesis */
/** @typedef {{chain:string, height:number, parent:string}} Position */
/** @typedef {Position & Action & {nonce:number,signature:string}} Transaction */
/** @typedef {Position & {operator:string, hash:string, signature:string}} Vote */
/** @typedef {{first:Vote, second:Vote}} Fault */
/** @typedef {{stake:Transaction[], work:Certificate|null, fault:Fault|null}} Batch */
/** @typedef {Position & Batch & {at:number, world:World, root:string}} Proposal */
/** @typedef {{proposal:Proposal,votes:Vote[]}} Block */
/** @typedef {{chain:string, height:number, tip:string, world:World|null, nonces:Record<string,number>,
 * staking:import('./staking.js').Staking, mining:import('./mining.js').Mining}} State */
/** @typedef {{set:Committee, initial:State}} Network */

const protocol = 'pip-life-workshop/1';
export const MAX_PACKET = 262144;
export const INTERVAL = 1000;
/** @param {unknown} value */
const hex = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
/** @param {number} at */
const timestamp = at => Number.isSafeInteger(at) && at >= Date.UTC(2000, 0) && at < Date.UTC(10000, 0);

// Reject anything without a single unambiguous representation. Sort objects
// recursively. Arrays preserve the order of application, including transactions.
/** @param {unknown} value @param {number} [depth] @returns {unknown} */
function ordered(value, depth = 0) {
  if (depth > 16) throw new Error('Packet too deep.');
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isSafeInteger(value) && !Object.is(value, -0)) return value;
  if (Array.isArray(value)) return value.map(v => ordered(v, depth + 1));
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const row = /** @type {Record<string,unknown>} */ (value);
    return Object.fromEntries(Object.keys(row).sort().map(k => [k, ordered(row[k], depth + 1)]));
  }
  throw new Error('Invalid wire value.');
}

/** @param {string} domain @param {unknown} value */
const hash = (domain, value) => digest([protocol, domain, ordered(value)]);
/** @param {State} state */
const position = state => ({ chain: state.chain, height: state.height + 1, parent: state.tip });
/** @param {Proposal} proposal */
export const blockId = proposal => hash('generation', proposal);
/** @param {Committee} set @param {string} operator @param {string} role @param {unknown} message @param {string|Signer} proof */
function signature(set, operator, role, message, proof) {
  const node = set.nodes.find(n => n.operator === operator);
  if (!node) throw new Error('Unknown validator.');
  const bytes = Buffer.from([protocol, role, operator, hash(role, message)].join('\n') + '\n');
  const text = typeof proof === 'function' ? proof(operator, bytes).toString('base64') : proof;
  if (typeof text !== 'string' || !/^[A-Za-z0-9+/]{86}==$/.test(text)) throw new Error('Missing signature.');
  const raw = Buffer.from(text, 'base64');
  if (raw.toString('base64') !== text || !verify(null, bytes, node.key, raw)) throw new Error('Invalid validator signature.');
  return text;
}

/** Locally pinned at initialization. A peer can never substitute its own roster.
 * @param {unknown} roster @param {number} at @returns {Genesis} */
export function genesis(roster, at) {
  if (!timestamp(at)) throw new Error('Invalid genesis time.');
  return { protocol, at, salt: randomBytes(32).toString('hex'), roster: committee(roster, at).id };
}

/** @param {unknown} roster @param {Genesis} start @returns {Network} */
export function network(roster, start) {
  exact(start, ['protocol','at','salt','roster']);
  if (!timestamp(start.at) || start.protocol !== protocol || !hex(start.salt)) throw new Error('Invalid genesis.');
  const set = committee(roster, start.at);
  if (set.id !== start.roster) throw new Error('Unexpected roster.');
  const staking = initialStaking(set, /** @type {import('../compute/committee.js').Member[]} */ (roster), start.at);
  const chain = hash('genesis', { start, catalog, staking });
  const nonces = Object.fromEntries(set.nodes.map(n => [n.operator, 0]));
  return { set, initial: { chain, height: 0, tip: chain, staking, nonces, world: null, mining: emptyMining() } };
}

/** Stake from the parent decides the block. New bonds cannot certify themselves.
 * @param {Committee} set @param {State} state @param {number} at */
export function active(set, state, at) {
  const live = miningSet(set, stakeWeights(state.staking), state.chain, state.tip);
  if (!timestamp(at) || live.nodes.some(n => at < n.grantedAt || at >= n.until)) throw new Error('Licence term ended.');
  return live;
}

/** @param {Committee} set @param {State} state @param {Action} action @param {Signer} sign @returns {Transaction} */
export function stakeOrder(set, state, action, sign) {
  // A preflight never signs an invalid amount or a withdrawal before maturity.
  advanceStaking(state.staking, [action], state.staking.at);
  const tx = { ...position(state), ...action, nonce: state.nonces[action.operator] + 1 };
  return { ...tx, signature: signature(set, action.operator, 'stake', tx, sign) };
}

/** @param {Committee} set @param {State} state @param {Transaction[]} txs */
function transactions(set, state, txs) {
  if (!Array.isArray(txs) || txs.length > set.nodes.length) throw new Error('Invalid transaction count.');
  const nonces = { ...state.nonces };
  let prior = '';
  const actions = txs.map(tx => {
    exact(tx, ['chain','height','parent','operator','action','amount','nonce','signature']);
    const { signature: proof, ...intent } = tx;
    const { operator, action, amount } = intent;
    if (typeof operator !== 'string' || operator <= prior || !Object.hasOwn(nonces, operator) ||
        intent.chain !== state.chain || intent.height !== state.height + 1 || intent.parent !== state.tip ||
        intent.nonce !== nonces[operator] + 1) throw new Error('Unexpected stake order.');
    signature(set, operator, 'stake', intent, proof);
    prior = operator;
    nonces[operator]++;
    return { operator, action, amount };
  });
  return { nonces, actions };
}

/** @param {Committee} set @param {Vote} vote */
function checkVote(set, vote) {
  exact(vote, ['chain','height','parent','operator','hash','signature']);
  const { signature: proof, ...statement } = vote;
  if (!hex(vote.chain) || !hex(vote.parent) || !hex(vote.hash) || !Number.isSafeInteger(vote.height) || vote.height < 1) {
    throw new Error('Invalid vote.');
  }
  signature(set, statement.operator, 'finalize', statement, proof);
}

/** An invalid or unrelated relay packet carries zero weight. The final block
 * still has to verify every included vote on its own. @param {Committee} members
 * @param {Proposal} proposal @param {Vote} vote @param {string} operator */
export function supports(members, proposal, vote, operator) {
  try {
    checkVote(members, vote);
    return vote.operator === operator && vote.chain === proposal.chain && vote.parent === proposal.parent &&
      vote.height === proposal.height && vote.hash === blockId(proposal);
  } catch { return false; }
}

/** Evidence must be two authenticated block votes. A missing signature is
 * never enough to infer downtime or a fault. @param {Committee} set @param {State} state @param {Fault} fault */
function offender(set, state, fault) {
  exact(fault, ['first','second']);
  const { first, second } = fault;
  checkVote(set, first);
  checkVote(set, second);
  if (first.chain !== state.chain || second.chain !== state.chain || first.height !== second.height ||
      first.height > state.height || first.operator !== second.operator || first.hash === second.hash) {
    throw new Error('No double-sign evidence.');
  }
  return first.operator;
}

/** @param {Committee} set @param {State} state @param {Batch} batch @param {number} at */
export function build(set, state, batch, at) {
  exact(batch, ['stake','work','fault']);
  if (!timestamp(at) || at < state.staking.at + INTERVAL) throw new Error('A generation must advance time.');
  const members = active(set, state, at);
  const { stake, work, fault } = batch;
  if (work !== null && work.result.ticket.order.issued < state.staking.at) throw new Error('Work predates parent.');
  const { nonces, actions } = transactions(set, state, stake);
  let staking = advanceStaking(state.staking, [], at);
  if (fault !== null) staking = slashDoubleSign(staking, offender(set, state, fault));
  if (actions.length) staking = advanceStaking(staking, actions, at);
  const mining = work === null ? state.mining : mine(state.mining, members, work, at);
  const world = nextWorld(state.world, state.tip);
  const root = hash('state', { nonces, staking, mining, world: world.digest });
  const proposal = { ...position(state), at, stake, work, fault, world, root };
  const tip = blockId(proposal);
  const next = { chain: state.chain, height: proposal.height, tip, staking, nonces, mining, world };
  return { proposal, next };
}

/** @param {Committee} set @param {State} state @param {Proposal} proposal */
export function replay(set, state, proposal) {
  exact(proposal, ['chain','height','parent','at','stake','work','fault','world','root']);
  if (proposal.chain !== state.chain || proposal.height !== state.height + 1 || proposal.parent !== state.tip ||
      Buffer.byteLength(JSON.stringify(proposal)) > MAX_PACKET / 2) throw new Error('Unexpected block position or size.');
  const { stake, work, fault, at } = proposal;
  const { proposal: expected, next } = build(set, state, { stake, work, fault }, at);
  if (!isDeepStrictEqual(expected, proposal)) throw new Error('Incorrect world or state commitment.');
  return next;
}

/** Only after replay and a durable vote lock in the operator journal.
 * @param {Committee} set @param {Proposal} proposal @param {string} operator @param {Signer} sign @returns {Vote} */
export function signVote(set, proposal, operator, sign) {
  const { chain, height, parent } = proposal;
  const statement = { chain, height, parent, operator, hash: blockId(proposal) };
  return { ...statement, signature: signature(set, operator, 'finalize', statement, sign) };
}

/** @param {Committee} set @param {State} state @param {Block} block */
export function finalize(set, state, block) {
  exact(block, ['proposal','votes']);
  const { proposal, votes } = block;
  const next = replay(set, state, proposal);
  const members = active(set, state, proposal.at);
  if (!Array.isArray(votes) || votes.length > members.nodes.length) throw new Error('Invalid finality certificate.');
  const voters = new Set();
  let approved = 0n;
  for (const vote of votes) {
    checkVote(members, vote);
    if (vote.chain !== next.chain || vote.parent !== state.tip || vote.height !== next.height || vote.hash !== next.tip ||
        voters.has(vote.operator)) throw new Error('Duplicate or unrelated vote.');
    voters.add(vote.operator);
    approved += members.nodes.find(n => n.operator === vote.operator)?.stake ?? 0n;
  }
  if (!canFinalize(approved, members.total)) throw new Error('Insufficient stake for finality.');
  return next;
}
