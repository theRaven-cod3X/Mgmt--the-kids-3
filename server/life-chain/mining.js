// Only verified public compute is eligible for Beeps. Life frames, signatures
// on blocks, elapsed time and claimed hardware never count as compute jobs.
import { KEEPING, overCap } from '../../public/consensus.js';
import { pipTopic } from '../../public/pip-chat.js';
import { catalog, certify, checkTicket, digest, exact, issue, kindOf, order, submit } from '../compute/committee.js';
import { REVIEW_POOL, WORKER_POOL, splitReward, workPrice } from '../compute/rewards.js';
import { reviewedQueries, trainRouter, predictTopic, validateRouter } from '../compute/training.js';
import { generateTopic, LOCAL_MODEL } from '../compute/ollama.js';

/** @typedef {import('../compute/committee.js').Committee} Committee */
/** @typedef {import('../compute/committee.js').Signer} Signer */
/** @typedef {import('../compute/committee.js').Ticket} Ticket */
/** @typedef {import('../compute/committee.js').Result} Result */
/** @typedef {{result:Result, approvals:import('../compute/committee.js').Approval[]}} Certificate */
/** @typedef {{worker:string, review:string, earned:Record<string,string>}} Earnings */
/** @typedef {{paid:Record<string,string>, months:Record<string,Earnings>}} Mining */

/** @returns {Mining} */
export const emptyMining = () => ({ paid: {}, months: {} });

// Pin the active set in original roster order. A revoked operator has no
// weight entry. The first active operator requests, the rest do or check work.
const domain = 'life-work/1:';
/** @param {Committee} set @param {Record<string,bigint>} weights @param {string} chain @param {string} parent @returns {Committee} */
export function miningSet(set, weights, chain, parent) {
  if (typeof chain !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(chain) ||
      typeof parent !== 'string' || !/^[a-f0-9]{64}$/.test(parent)) throw new Error('Invalid mining context.');
  const nodes = set.nodes.filter(n => Object.hasOwn(weights, n.operator)).map(n => ({ ...n, stake: weights[n.operator] }));
  if (nodes.length !== Object.keys(weights).length || nodes.length < KEEPING.minValidators ||
      nodes.some(n => typeof n.stake !== 'bigint' || n.stake < KEEPING.selfBond) || overCap(weights).length) {
    throw new Error('Invalid active mining stake.');
  }
  const id = domain + digest([chain, parent, set.id, catalog, nodes.map(n => [n.operator, String(n.stake)])]);
  return { id, nodes, total: nodes.reduce((sum, n) => sum + n.stake, 0n) };
}

/** @param {Committee} set @param {number} item @param {number} at */
function nonce(set, item, at) {
  if (!set.id.startsWith(domain) || Object.is(item, -0) || !Number.isSafeInteger(at) || at < 0 ||
      at >= Date.UTC(10000, 0)) throw new Error('Expected a chain work order.');
  return digest([set.id, item, at]).slice(0, 32);
}

/** A job's maximum spend must fit before requesting and before committing.
 * The block transition books at most one certificate, atomically with its credits.
 * @param {Mining} state @param {number} item @param {number} at */
function reserve(state, item, at) {
  const kind = kindOf(item), price = workPrice(kind);
  const key = catalog + '/' + item;
  if (Object.hasOwn(state.paid, key)) throw new Error('Work already credited.');
  const month = new Date(at).toISOString().slice(0, 7);
  const prior = state.months[month] ?? { worker: '0', review: '0', earned: {} };
  if (BigInt(prior.worker) + price.worker > WORKER_POOL || BigInt(prior.review) + price.review > REVIEW_POOL) {
    throw new Error('Monthly Beep budget exhausted.');
  }
  return { kind, key, month, prior };
}

/** @param {Committee} set @param {Mining} state @param {number} item @param {number} now @param {Signer} sign */
export function issueWork(set, state, item, now, sign) {
  const job = order(set, item, now, nonce(set, item, now));
  reserve(state, item, now);
  return issue(set, job, sign);
}

/** @param {Committee} set @param {Ticket} ticket @param {string} operator
 * @param {'cpu'|'gpu'|'ollama'} mode @param {unknown} model @param {()=>number} now @param {Signer} sign @returns {Promise<Result>} */
export async function runWork(set, ticket, operator, mode, model, now, sign) {
  const job = checkTicket(set, ticket, now());
  if (operator !== job.worker || job.nonce !== nonce(set, job.item, job.issued)) throw new Error('Wrong worker or order.');
  const checked = { order: job, signature: ticket.signature };
  const i = job.item - 1;
  let output;
  if (mode === 'cpu' && model == null) {
    const router = trainRouter();
    output = job.item ? predictTopic(router, reviewedQueries[i].question) : router;
  } else if (mode === 'ollama' && job.item && model == null) {
    output = await generateTopic(i, LOCAL_MODEL);
  } else if (mode === 'gpu' && !job.item && validateRouter(model)) {
    output = /** @type {ReturnType<typeof trainRouter>} */ (model);
  }
  if (!output) throw new Error('Unsupported or invalid work product.');
  // The model signature must survive a sorted-key JSON round trip.
  const product = typeof output === 'string' ? output : { counts: output.counts, version: output.version };
  return submit(set, checked, product, now(), sign);
}

/** @param {Committee} set @param {Certificate} certificate @param {number} at */
function verify(set, certificate, at) {
  exact(certificate, ['result', 'approvals']);
  const job = certify(set, certificate.result, certificate.approvals, at);
  if (job.nonce !== nonce(set, job.item, job.issued)) throw new Error('Non-canonical work order.');
  if (!job.item && Object.keys(certificate.result.output).join(',') !== 'counts,version') {
    throw new Error('Non-canonical model encoding.');
  }
  return job;
}

/** Never display peer-provided text. Resolve an approved ID locally after verification.
 * @param {Committee} set @param {Certificate} certificate @param {number} at */
export function preparedAnswer(set, certificate, at) {
  const job = verify(set, certificate, at);
  return job.item ? pipTopic(reviewedQueries[job.item - 1].id) ?? null : null;
}

/** Recompute the same state on every validator. Only the finalized branch
 * counts. A different nonce, parent, requester or UTC month cannot earn twice.
 * @param {Mining} state @param {Committee} set @param {Certificate} certificate @param {number} at @returns {Mining} */
export function mine(state, set, certificate, at) {
  const job = verify(set, certificate, at);
  const { kind, key, month, prior } = reserve(state, job.item, at);
  const points = splitReward(kind, job.worker, job.reviewers);
  const earned = { ...prior.earned };
  for (const [operator, amount] of Object.entries(points)) earned[operator] = String(BigInt(earned[operator] ?? '0') + amount);
  const worker = BigInt(prior.worker) + points[job.worker];
  const review = job.reviewers.reduce((sum, op) => sum + points[op], BigInt(prior.review));
  return {
    paid: { ...state.paid, [key]: month },
    months: { ...state.months, [month]: { worker: String(worker), review: String(review), earned } },
  };
}
