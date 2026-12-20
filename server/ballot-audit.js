// One ordinary advisory question per journal. The review file is sensitive:
// only an operator may open it. None of the audit rows are public API records.
import { createHash } from 'node:crypto';
import { isAccountAddress } from '../public/bech32.js';
import { BALLOT_MS, ballotMessage, ballotProposal, receiptText } from '../public/ballot-words.js';
import { RULES } from '../public/governance.js';
import { verifyWalletSignature } from './dao.js';

/** @typedef {import('../public/ballot-words.js').BallotProposal} Proposal */
/** @typedef {import('../public/ballot-words.js').BallotChoice} Choice */
/** @typedef {{member:string,address:string,joinedAt:string}} Entry */
/** @typedef {{member:string,address:string,choice:Choice,nonce:string,issuedAt:string,expiresAt:string,castAt:string,publicKey:string,signature:string,receipt:string}} Vote */
/** @typedef {{yes:number,no:number,abstain:number}} Totals */
/** @typedef {{proposal:Proposal,totals:Totals,receipts:string[]}} Results */
/** @typedef {{proposal:Proposal,roster:Entry[],votes:Vote[]}} Audit */
export const DAY = 86_400_000;
export const MAX_ROSTER = 1000;
export const MIN_PUBLIC = 5;
export const KEEP_MS = 30 * DAY;

/** @param {unknown} value @param {string[]} keys */
export function exact(value, keys) {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));
}
/** @param {unknown} value @returns {value is Choice} */
export const isChoice = value => value === 'yes' || value === 'no' || value === 'abstain';
/** @param {unknown} value @returns {value is string} */
export const iso = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString() === value;
/** @param {string} text */
const hash = text => createHash('sha256').update(text).digest('hex');
/** Account IDs are random 96-bit values. Scope their references to one round.
 * @param {Proposal} p @param {string} id */
export const memberKey = (p, id) => hash(JSON.stringify(['pip/advisory/member/v1', p.id, p.round, id]));
/** @param {import('../public/ballot-words.js').SignedBallot} proof */
export const receiptFor = proof => hash(receiptText(proof));
/** @param {Proposal} proposal @param {Vote} vote */
export function signedProof(proposal, vote) {
  const { address, choice, nonce, issuedAt, expiresAt, publicKey, signature, receipt } = vote;
  return { message: ballotMessage({ proposal, address, choice, nonce, issuedAt, expiresAt }), publicKey, signature, receipt };
}
/** @param {unknown} value @param {number} size */
const base64 = (value, size) => typeof value === 'string' && value.length < 100 &&
  Buffer.from(value, 'base64').length === size && Buffer.from(value, 'base64').toString('base64') === value;

/** @param {Proposal} p @param {Vote} v */
export function validVote(p, v) {
  if (!exact(v, ['member','address','choice','nonce','issuedAt','expiresAt','castAt','publicKey','signature','receipt']) ||
      !isChoice(v.choice) || typeof v.nonce !== 'string' || !/^[0-9a-f]{32}$/.test(v.nonce) ||
      !iso(v.issuedAt) || !iso(v.expiresAt) || !iso(v.castAt) ||
      v.issuedAt < p.opensAt || v.castAt < v.issuedAt || v.castAt >= v.expiresAt ||
      Date.parse(v.expiresAt) !== Math.min(Date.parse(v.issuedAt) + BALLOT_MS, Date.parse(p.closesAt)) ||
      !base64(v.publicKey, 33) || !base64(v.signature, 64)) return false;
  const proof = signedProof(p, v);
  return receiptFor(proof) === v.receipt && verifyWalletSignature({ address: v.address, ...proof });
}

/** Rebuild each signed text from the fixed proposal. A malformed record
 * invalidates the whole count instead of silently dropping a ballot.
 * @param {Audit} data @returns {Results} */
export function recount(data) {
  if (!exact(data, ['proposal','roster','votes']) || !ballotProposal(data.proposal) ||
      Date.parse(data.proposal.closesAt) - Date.parse(data.proposal.opensAt) !== RULES.votingPeriodDays * DAY ||
      !Array.isArray(data.roster) || !data.roster.length || data.roster.length > MAX_ROSTER ||
      !Array.isArray(data.votes) || data.votes.length > data.roster.length) throw new Error('Invalid pilot record.');
  const { proposal, roster, votes } = data;
  /** @type {Map<string,string>} */
  const members = new Map();
  const wallets = new Set();
  for (const row of roster) {
    if (!exact(row, ['member','address','joinedAt']) || typeof row.member !== 'string' ||
        !/^[a-f0-9]{64}$/.test(row.member) || !isAccountAddress(row.address) || !iso(row.joinedAt) ||
        Date.parse(row.joinedAt) + RULES.maturityDays * DAY > Date.parse(proposal.opensAt) ||
        members.has(row.member) || wallets.has(row.address)) throw new Error('Invalid pilot roster.');
    members.set(row.member, row.address);
    wallets.add(row.address);
  }
  const totals = { yes: 0, no: 0, abstain: 0 };
  const receipts = [], nonces = new Set();
  for (const vote of votes) {
    if (!vote || !members.has(vote.member) || members.get(vote.member) !== vote.address ||
        nonces.has(vote.nonce) || !validVote(proposal, vote)) throw new Error('Invalid signed pilot ballot.');
    members.delete(vote.member);
    nonces.add(vote.nonce);
    receipts.push(vote.receipt);
    totals[vote.choice]++;
  }
  return { proposal, totals, receipts: receipts.sort() };
}
