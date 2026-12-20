// An advisory ballot only. Keep the consent, signed text and private proof in the open wallet.
import { ballotProposal, ballotMessage, ballotReceipt, BALLOT_MS } from './ballot-words.js';
import { isCosmosAddress } from './bech32.js';
import { signBallot } from './wallet.js';

/** @typedef {import('./ballot-words.js').BallotProposal} Proposal */
/** @typedef {import('./ballot-words.js').BallotChoice} Choice */
/** @typedef {{id:string, round:number, choice:Choice}} Vote */
/** @typedef {Record<Choice, number>} Totals */
/** @typedef {{enabled:true, proposal:Proposal, phase:'upcoming'|'open'|'closed', eligible:boolean, receipt:string|null, totals:Totals|null}} Round */
/** @typedef {{enabled:false}|Round} Status */
/** @typedef {{proposal:Proposal, totals:Totals, receipts:string[]}} Results */
/** @typedef {{nonce:string, message:string, issuedAt:string, expiresAt:string}} Challenge */
/** @typedef {import('./ballot-words.js').SignedBallot & {receipt:string}} Proof */
/** @typedef {Pick<typeof import('./api.js').api,'ballotChallenge'|'ballotCast'>} Service */
/** @typedef {{state:'recorded', proof:Proof}|{state:'cancelled'|'not-sent'|'unknown'|'sign-in'|'refresh'}} Outcome */

/** @type {Choice[]} */
export const choices = ['yes', 'no', 'abstain'];
/** @param {unknown} a @param {number} n @returns {a is Record<string,unknown>} */
const fields = (a, n) => !!a && typeof a === 'object' && !Array.isArray(a) && Object.keys(a).length === n;
/** @param {unknown} value */
const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
/** @param {unknown} value */
const instant = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
/** @param {unknown} value */
const message = value => typeof value === 'string' && value.length > 0 && value.length <= 4096;
/** @param {unknown} key @param {unknown} signature */
const signed = (key, signature) => typeof key === 'string' && /^[A-Za-z0-9+/]{44}$/.test(key) &&
  [2,3].includes(atob(key).charCodeAt(0)) && typeof signature === 'string' && /^[A-Za-z0-9+/]{86}==$/.test(signature);
/** @param {unknown} value */
function count(value) {
  if (!fields(value, 3) || !choices.every(k => Number.isSafeInteger(value[k]) && Number(value[k]) >= 0)) return 0;
  const n = choices.reduce((sum, k) => sum + Number(value[k]), 0);
  return n >= 5 && n <= 1000 ? n : 0;
}

export const ballotShapes = {
  /** @param {unknown} a */
  ballotStatus: a => (fields(a, 1) && a.enabled === false) || (fields(a, 6) && a.enabled === true &&
    ballotProposal(a.proposal) && (a.phase === 'upcoming' || a.phase === 'open' || a.phase === 'closed') &&
    typeof a.eligible === 'boolean' && (a.receipt === null || hash(a.receipt)) &&
    (a.totals === null || (a.phase === 'closed' && count(a.totals) > 0))),
  /** @param {unknown} a */
  ballotChallenge: a => fields(a, 4) && typeof a.nonce === 'string' && /^[0-9a-f]{32}$/.test(a.nonce) &&
    message(a.message) && instant(a.issuedAt) && instant(a.expiresAt),
  /** @param {unknown} a */
  ballotCast: a => fields(a, 1) && hash(a.receipt),
  /** @param {unknown} a */
  ballotProof: a => fields(a, 4) && hash(a.receipt) && message(a.message) && signed(a.publicKey, a.signature),
  /** @param {unknown} a */
  ballotResults: a => fields(a, 3) && ballotProposal(a.proposal) && Array.isArray(a.receipts) &&
    a.receipts.length >= 5 && count(a.totals) === a.receipts.length &&
    a.receipts.every((v, i, all) => hash(v) && (!i || all[i - 1] < v)),
};

/** Verify the receipt locally, including whose ballot and which proposal the download contains.
 * @param {Proof} proof @param {string} address @param {Proposal} proposal @param {string} receipt */
export async function proofMatches(proof, address, proposal, receipt) {
  if (!ballotShapes.ballotProof(proof) || proof.receipt !== receipt) return false;
  const nonce = /^Nonce: ([a-f0-9]{32})$/m.exec(proof.message)?.[1];
  const issuedAt = /^Issued At: (.+)$/m.exec(proof.message)?.[1];
  const expiresAt = /^Expiration Time: (.+)$/m.exec(proof.message)?.[1];
  return !!nonce && !!issuedAt && !!expiresAt && instant(issuedAt) && instant(expiresAt) &&
    choices.some(choice => ballotMessage({address, proposal, choice, nonce, issuedAt, expiresAt}) === proof.message) &&
    await ballotReceipt(proof) === receipt;
}

/** A decision is bound to the displayed proposal and choice. Never sign the server's own free text.
 * @param {{address:string, provider:string, session:string, round:Round, choice:Choice, consent:boolean}} decision
 * @param {() => boolean} current @param {AbortSignal} signal @param {Service} service
 * @param {typeof signBallot} [sign] @param {() => void} [onSend] @returns {Promise<Outcome>} */
export async function voteRequest(decision, current, signal, service, sign = signBallot, onSend = () => {}) {
  const { address, provider, session, round, choice, consent } = decision;
  const { proposal } = round;
  const active = () => !signal.aborted && current();
  if (!active()) return {state:'cancelled'};
  if (consent !== true || !session || !['keplr','leap'].includes(provider) || !isCosmosAddress(address) ||
      !ballotShapes.ballotStatus(round) || round.phase !== 'open' || !round.eligible || round.receipt ||
      !choices.includes(choice) || Date.now() >= Date.parse(proposal.closesAt)) return {state:'not-sent'};
  const vote = { id: proposal.id, round: proposal.round, choice };
  let sent = false;
  try {
    const challenge = await service.ballotChallenge(session, address, vote, signal);
    if (!active()) return {state:'cancelled'};
    if (!ballotShapes.ballotChallenge(challenge)) return {state:'not-sent'};
    const { message, issuedAt, expiresAt, nonce } = challenge;
    const issued = Date.parse(issuedAt), expires = Date.parse(expiresAt);
    const valid = () => active() && issued <= Date.now() + 30_000 && Date.now() < expires;
    if (!valid() || issuedAt < proposal.opensAt || issued >= expires ||
        expires !== Math.min(issued + BALLOT_MS, Date.parse(proposal.closesAt)) ||
        message !== ballotMessage({ address, proposal, choice, nonce, issuedAt, expiresAt })) return {state:'not-sent'};
    const { publicKey, signature } = await sign(provider, address, message, valid);
    if (!active()) return {state:'cancelled'};
    if (!valid() || !signed(publicKey, signature)) return {state:'not-sent'};
    const proof = {message, publicKey, signature};
    const receipt = await ballotReceipt(proof);
    if (!valid()) return {state:'not-sent'};
    sent = true;
    onSend();
    const result = await service.ballotCast(session, address, vote, {nonce, publicKey, signature}, signal);
    if (!active()) return {state:'cancelled'};
    return result.receipt === receipt ? {state:'recorded', proof:{...proof, receipt}} : {state:'unknown'};
  } catch (error) {
    if (!active()) return {state:'cancelled'};
    const status = /** @type {import('./api.js').ApiError} */ (error)?.status;
    if (status === 401) return {state:'sign-in'};
    if (status === 403 || status === 409) return {state:'refresh'};
    return {state: sent ? 'unknown' : 'not-sent'};
  }
}
