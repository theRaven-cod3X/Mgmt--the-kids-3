// The browser and the private pilot journal reconstruct the same ADR-036 text.
// Never use a membership, grant, office or account sign-in as a ballot.
import { SITE_URL } from './config.js';

/** @typedef {{id:string, round:number, title:string, summary:string, opensAt:string, closesAt:string}} BallotProposal */
/** @typedef {'yes'|'no'|'abstain'} BallotChoice */
/** @typedef {{message:string, publicKey:string, signature:string}} SignedBallot */
export const BALLOT_MS = 5 * 60_000;

/** @param {unknown} value */
const instant = value => typeof value === 'string' && /^\d{4}-/.test(value) && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString() === value;
/** @param {unknown} value @param {number} limit */
const line = (value, limit) => typeof value === 'string' && !!value && value.length <= limit &&
  value.trim() === value && !/[\p{C}\p{Zl}\p{Zp}<>]/u.test(value);

/** @param {unknown} value @returns {value is BallotProposal} */
export function ballotProposal(value) {
  const p = /** @type {BallotProposal} */ (value);
  return !!p && typeof p === 'object' && !Array.isArray(p) && Object.keys(p).length === 6 &&
    typeof p.id === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(p.id) &&
    Number.isSafeInteger(p.round) && p.round > 0 && p.round <= 9999 &&
    line(p.title, 140) && line(p.summary, 1000) && instant(p.opensAt) && instant(p.closesAt) && p.opensAt < p.closesAt;
}

/** @param {{address:string, proposal:BallotProposal, choice:BallotChoice, nonce:string, issuedAt:string, expiresAt:string}} ballot */
export function ballotMessage({ address, proposal, choice, nonce, issuedAt, expiresAt }) {
  return [
    'PIP the Bot LLM DAO / advisory ballot v1',
    'One final advisory vote. Signing costs nothing, moves no funds and grants no authority.',
    'Private reviewers can see my wallet, choice and signature until 30 days after closing.',
    'Only totals and receipt hashes may be published after closing. Leaving does not cancel my vote.',
    'Proposal: ' + proposal.id, 'Round: ' + proposal.round, 'Title: ' + proposal.title, 'Summary: ' + proposal.summary,
    'Opens: ' + proposal.opensAt, 'Closes: ' + proposal.closesAt, 'Choice: ' + choice, 'Address: ' + address,
    'URI: ' + new URL(SITE_URL).origin + '/', 'Nonce: ' + nonce, 'Issued At: ' + issuedAt, 'Expiration Time: ' + expiresAt,
  ].join('\n');
}

/** The signed random nonce keeps a published receipt from identifying a choice.
 * @param {SignedBallot} proof */
export const receiptText = ({ message, publicKey, signature }) =>
  JSON.stringify(['pip/advisory/receipt/v1', message, publicKey, signature]);

/** @param {SignedBallot} proof */
export async function ballotReceipt(proof) {
  const bytes = new TextEncoder().encode(receiptText(proof));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, b => b.toString(16).padStart(2, '0')).join('');
}
