// A short-lived proof that a validator key signed a particular local checkpoint.
// It cannot authorize votes, stake changes or rewards, or prove machine ownership.
import { randomBytes, verify } from 'node:crypto';
import { canFinalize } from '../../public/consensus.js';
import { digest, exact } from '../compute/committee.js';
import { active } from './protocol.js';

/** @typedef {import('./protocol.js').Committee} Committee */
/** @typedef {import('./protocol.js').State} State */
/** @typedef {import('./protocol.js').Signer} Signer */
/** @typedef {ReturnType<typeof challenge>} Challenge */
/** @typedef {{operator:string, challenge:string, signature:string}} Attestation */
const domain = 'pip-life-presence/1';
const lifetime = 300_000;

/** @param {Committee} set @param {State} state @param {number} now */
export function challenge(set, state, now) {
  const members = active(set, state, now);
  if (now < state.staking.at) throw new Error('Local clock behind the journal.');
  return {
    protocol: domain, chain: state.chain, height: state.height, tip: state.tip, activeSet: members.id,
    issued: now, expires: Math.min(now + lifetime, ...members.nodes.map(n => n.until)),
    nonce: randomBytes(32).toString('hex'),
  };
}

/** @param {Committee} set @param {State} state @param {Challenge} request @param {number} now */
function inspect(set, state, request, now) {
  exact(request, ['protocol', 'chain', 'height', 'tip', 'activeSet', 'issued', 'expires', 'nonce']);
  const members = active(set, state, now);
  const { protocol, chain, height, tip, activeSet, issued, expires, nonce } = request;
  if (protocol !== domain || chain !== state.chain || height !== state.height || tip !== state.tip ||
      activeSet !== members.id || !Number.isSafeInteger(issued) || issued < state.staking.at || issued > now ||
      expires !== Math.min(issued + lifetime, ...members.nodes.map(n => n.until)) || expires <= now ||
      typeof nonce !== 'string' || !/^[a-f0-9]{64}$/.test(nonce)) throw new Error('Invalid or stale presence challenge.');
  const id = digest([protocol, chain, height, tip, activeSet, issued, expires, nonce]);
  return { members, id };
}

/** @param {string} operator @param {string} id */
const bytes = (operator, id) => Buffer.from([domain, 'attest', operator, id, ''].join('\n'));

/** @param {Committee} set @param {State} state @param {Challenge} request
 * @param {string} operator @param {Signer} sign @param {()=>number} [clock] */
export function attest(set, state, request, operator, sign, clock = Date.now) {
  const { members, id } = inspect(set, state, request, clock());
  if (!members.nodes.some(n => n.operator === operator)) throw new Error('Inactive operator.');
  const signature = sign(operator, bytes(operator, id)).toString('base64');
  const proof = { operator, challenge: id, signature };
  // Reject a wrong key or a response delayed past the deadline.
  verifyPresence(set, state, request, [proof], clock());
  return proof;
}

/** @param {Committee} set @param {State} state @param {Challenge} request
 * @param {Attestation[]} responses @param {number} now */
export function verifyPresence(set, state, request, responses, now) {
  const { members, id } = inspect(set, state, request, now);
  if (!Array.isArray(responses) || responses.length > members.nodes.length) throw new Error('Unexpected responses.');
  const seen = new Set();
  let signed = 0n;
  for (const proof of responses) {
    exact(proof, ['operator', 'challenge', 'signature']);
    const { operator, signature } = proof;
    const node = members.nodes.find(n => n.operator === operator);
    if (!node || seen.has(operator) || proof.challenge !== id || typeof signature !== 'string' ||
        !/^[A-Za-z0-9+/]{86}==$/.test(signature)) throw new Error('Unexpected attestation.');
    const raw = Buffer.from(signature, 'base64');
    if (raw.toString('base64') !== signature || !verify(null, bytes(operator, id), node.key, raw)) {
      throw new Error('Invalid presence signature.');
    }
    signed += node.stake;
    seen.add(operator);
  }
  const operators = members.nodes.map(n => n.operator);
  const missing = operators.filter(op => !seen.has(op));
  return {
    challenge: id, chain: state.chain, height: state.height, tip: state.tip, expires: request.expires,
    present: operators.filter(op => seen.has(op)), missing, allPresent: missing.length === 0,
    signedStake: String(signed), totalStake: String(members.total), stakeFraction: signed + '/' + members.total,
    quorum: canFinalize(signed, members.total), hardwareVerified: false, independentOperatorsVerified: false,
  };
}
