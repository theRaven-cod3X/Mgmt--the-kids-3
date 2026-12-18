// An operator pins this public devnet snapshot locally. A work packet never supplies
// its own membership, voting power, approval key, endpoint, model or price.
import { createHash, createPublicKey, verify } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { KEEPING, canFinalize, mayOperate, overCap } from '../../public/consensus.js';
import { mayVote } from '../../public/governance.js';
import { genesisPools } from '../../public/economy.js';
import { PIP_FAQ } from '../../public/pip-chat.js';
import { reviewedQueries, trainingBatch, validateRouter } from './training.js';
import { workPrice } from './rewards.js';

/** @typedef {{operator:string, key:string, adult:true, member:true, senator:false, joinedAt:number, playDays:number,
 * selfBond:string, stake:string, grantedAt:number, until:number, revoked:false}} Member */
/** @typedef {{operator:string, key:import('node:crypto').KeyObject, stake:bigint, grantedAt:number, until:number}} Node */
/** @typedef {ReturnType<typeof committee>} Committee */
/** @typedef {'train'|'classify'} Kind */
/** @typedef {{protocol:string, roster:string, catalog:string, item:number, issued:number, expires:number,
 * nonce:string, worker:string, reviewers:string[], workerBeeps:string, reviewBeeps:string}} Order */
/** @typedef {{order:Order, signature:string}} Ticket */
/** @typedef {ReturnType<typeof import('./training.js').trainRouter>|string} Output */
/** @typedef {{ticket:Ticket, output:Output, signature:string}} Result */
/** @typedef {{reviewer:string, signature:string}} Approval */
/** @typedef {(operator:string, bytes:Buffer) => Buffer} Signer */

/** @param {unknown} data */
export const digest = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const protocol = 'pip-compute-lab/1';
const batch = trainingBatch();
export const catalog = digest([protocol, PIP_FAQ, reviewedQueries, batch.classes, batch.width, batch.samples, [...batch.rows]]);
/** @param {number} item @returns {Kind} */
export function kindOf(item) {
  if (!Number.isSafeInteger(item) || item < 0 || item > reviewedQueries.length) throw new Error('Unknown work item.');
  return item === 0 ? 'train' : 'classify';
}

/** @param {unknown} value @param {string[]} keys */
export function exact(value, keys) {
  if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype ||
      !isDeepStrictEqual(Object.keys(value).sort(), [...keys].sort())) throw new Error('Unexpected packet fields.');
}

/** @param {unknown} input @param {number} now */
export function committee(input, now) {
  if (!Array.isArray(input) || input.length < KEEPING.minValidators || input.length > KEEPING.maxValidators) {
    throw new Error('A workshop requires a complete validator set.');
  }
  const seen = new Set();
  /** @type {Node[]} */
  const nodes = [];
  let total = 0n;
  for (const raw of input) {
    const keys = ['operator','key','adult','member','senator','joinedAt','playDays','selfBond','stake','grantedAt','until','revoked'];
    exact(raw, keys);
    const m = /** @type {Member} */ (raw);
    if (m.operator !== 'node-' + String(nodes.length + 1).padStart(2, '0') ||
        ![now, m.joinedAt, m.grantedAt, m.until, m.playDays].every(n => Number.isSafeInteger(n) && n >= 0) ||
        m.joinedAt > m.grantedAt || m.member !== true || m.adult !== true || m.senator !== false || m.revoked !== false ||
        ![m.selfBond, m.stake].every(n => typeof n === 'string' && /^[1-9]\d{0,15}$/.test(n)) ||
        typeof m.key !== 'string' || !/^[A-Za-z0-9+/]{59}=$/.test(m.key) || seen.has(m.key)) throw new Error('Invalid validator snapshot.');
    const key = createPublicKey({ format: 'der', type: 'spki', key: Buffer.from(m.key, 'base64') });
    const selfBond = BigInt(m.selfBond), stake = BigInt(m.stake);
    const licence = { operator: m.operator, grantedAt: m.grantedAt, until: m.until, revoked: m.revoked };
    if (key.asymmetricKeyType !== 'ed25519' || key.export({ type: 'spki', format: 'der' }).toString('base64') !== m.key ||
        stake < selfBond || !mayOperate({ ...m, selfBond, licence, mayVote: mayVote(m, m.grantedAt).ok }, now).ok) {
      throw new Error('Ineligible compute validator.');
    }
    nodes.push({ operator: m.operator, key, stake, grantedAt: m.grantedAt, until: m.until });
    seen.add(m.key);
    total += stake;
  }
  if (total > genesisPools().treasury || overCap(Object.fromEntries(nodes.map(n => [n.operator, n.stake]))).length) {
    throw new Error('Invalid workshop stake distribution.');
  }
  // Pin even the eligibility evidence without depending on JSON object key order.
  const id = digest(input.map(m => Object.keys(m).sort().map(key => [key, m[key]])));
  return { id, nodes, total };
}

// The first node is the fixed requester for this lab. Rotate the worker by
// task, then take the smallest cyclic committee meeting BOTH thresholds.
// The requester never earns, reviews or contributes to the finality count.
/** @param {Committee} set @param {number} item @param {number} issued @param {string} nonce @returns {Order} */
export function order(set, item, issued, nonce) {
  const price = workPrice(kindOf(item));
  if (typeof nonce !== 'string' || !/^[a-f0-9]{32}$/.test(nonce) || !Number.isSafeInteger(issued) ||
      set.nodes.some(n => issued < n.grantedAt || issued >= n.until)) throw new Error('Invalid order.');
  const workers = set.nodes.slice(1);
  const worker = workers[item % workers.length];
  const independent = set.total - set.nodes[0].stake - worker.stake;
  let reviewed = 0n;
  const reviewers = [];
  for (let i = 1; i < workers.length; i++) {
    const reviewer = workers[(item + i) % workers.length];
    reviewers.push(reviewer.operator);
    reviewed += reviewer.stake;
    if (reviewers.length >= 2 && canFinalize(reviewed, independent) && canFinalize(reviewed + worker.stake, set.total)) break;
  }
  if (!canFinalize(reviewed + worker.stake, set.total) || !canFinalize(reviewed, independent)) throw new Error('No review quorum.');
  const d = new Date(issued);
  const expires = Math.min(issued + 15 * 60_000, Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1), ...set.nodes.map(n => n.until));
  return { protocol, roster: set.id, catalog, item, issued, expires, nonce, worker: worker.operator, reviewers,
    workerBeeps: String(price.worker), reviewBeeps: String(price.review) };
}

/** @param {Committee} set @param {string} who @param {string} role @param {unknown} payload @param {Signer|string} proof */
function authenticate(set, who, role, payload, proof) {
  const node = set.nodes.find(n => n.operator === who);
  if (!node) throw new Error('Unknown operator.');
  const bytes = Buffer.from([protocol, role, who, digest(payload)].join('\n') + '\n');
  const signature = typeof proof === 'function' ? proof(who, bytes).toString('base64') : proof;
  if (typeof signature !== 'string' || !/^[A-Za-z0-9+/]{86}==$/.test(signature)) throw new Error('Missing signature.');
  const raw = Buffer.from(signature, 'base64');
  if (raw.toString('base64') !== signature || !verify(null, bytes, node.key, raw)) throw new Error('Invalid compute signature.');
  return signature;
}

/** @param {Committee} set @param {Order} job @param {Signer} sign */
export function issue(set, job, sign) {
  return { order: job, signature: authenticate(set, set.nodes[0].operator, 'request', job, sign) };
}

/** @param {Committee} set @param {Ticket} ticket @param {number} now */
export function checkTicket(set, ticket, now) {
  exact(ticket, ['order','signature']);
  const job = ticket.order;
  const expected = order(set, job.item, job.issued, job.nonce);
  if (!isDeepStrictEqual(job, expected) || !Number.isSafeInteger(now) || now < expected.issued || now >= expected.expires) {
    throw new Error('Invalid or expired request.');
  }
  authenticate(set, set.nodes[0].operator, 'request', expected, ticket.signature);
  return expected;
}

/** @param {Order} job @param {Output} output */
function correct(job, output) {
  if (job.item === 0 ? !validateRouter(output) : output !== reviewedQueries[job.item - 1].id) {
    throw new Error('Unverified work product.');
  }
}

/** @param {Committee} set @param {Ticket} ticket @param {Output} output @param {number} now @param {Signer} sign */
export function submit(set, ticket, output, now, sign) {
  const job = checkTicket(set, ticket, now);
  correct(job, output);
  return { ticket, output, signature: authenticate(set, job.worker, 'work', [job, output], sign) };
}

/** @param {Committee} set @param {Result} result @param {number} now */
function inspect(set, result, now) {
  exact(result, ['ticket','output','signature']);
  const job = checkTicket(set, result.ticket, now);
  correct(job, result.output);
  authenticate(set, job.worker, 'work', [job, result.output], result.signature);
  return job;
}

/** @param {Committee} set @param {Result} result @param {string} reviewer @param {number} now @param {Signer} sign */
export function review(set, result, reviewer, now, sign) {
  const job = inspect(set, result, now);
  if (!job.reviewers.includes(reviewer)) throw new Error('Not an independent reviewer.');
  return { reviewer, signature: authenticate(set, reviewer, 'review', [job, result.output, result.signature], sign) };
}

/** @param {Committee} set @param {Result} result @param {Approval[]} approvals @param {number} now */
export function certify(set, result, approvals, now) {
  const job = inspect(set, result, now);
  if (!Array.isArray(approvals) || approvals.length !== job.reviewers.length) throw new Error('Missing reviews.');
  for (const reviewer of job.reviewers) {
    const proof = approvals.find(a => a.reviewer === reviewer);
    if (!proof) throw new Error('Missing independent review.');
    exact(proof, ['reviewer','signature']);
    authenticate(set, reviewer, 'review', [job, result.output, result.signature], proof.signature);
  }
  return job;
}

// A one-time expression of interest in a future programme. This message cannot
// authorize a wallet transaction or reserve a share of the treasury.
/** @param {Committee} set @param {string} month @param {string} operator @param {string} points @param {Signer|string} proof */
export function pledge(set, month, operator, points, proof) {
  if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
      typeof points !== 'string' || !/^[1-9]\d{0,5}$/.test(points)) throw new Error('Invalid pledge.');
  const signature = authenticate(set, operator, 'voluntary-preview', [set.id, month, points], proof);
  return { month, operator, points, signature };
}
