// Public, non-binding projections. Nothing here opens a profile or contacts an operator.
import { PILOT, pilotSnapshot, grantPreview, grantEligibility } from './treasury-pilot.js';
import { parseDukat, spendKind, spendAllowed } from './economy.js';
import { step } from './life.js';
import { ballotProposal } from './ballot-words.js';

export const DAY = 86_400_000;
export const EXAMPLE = Date.UTC(2027, 3, 25);
// Checkpoint of lessonChain(42). Changing the operator corpus requires a new publication review.
export const PILOT_WORLD = 'cae13449a37b71a2478639fe3fe9a312616dbbcef748cfca3b9c453b1da85290';
export const BEEP_CAP = 1_000_000;
export const WORKER_CAP = Math.floor(BEEP_CAP * 666 / 777);
export const REVIEW_CAP = BEEP_CAP - WORKER_CAP;

/** @param {unknown} value @param {string[]} keys */
function exact(value, keys) {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));
}
/** @param {unknown} x */
const digest = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);

/** @typedef {{schema:'pip-pool-summary/v1',status:'verified', mode:'complementary'|'replicated',
 * round:string,generation:number,world:string,operators:number,artifact:string,
 * evaluation:{baseLoss:number,candidateLoss:number,tokens:number},
 * beeps:{earned:number,transferable:false},grant:{previewOnly:true},live:false}} RoundReport */
/** Only an aggregate with reviewed field types can cross from the private operator lab.
 * @param {unknown} value @returns {value is RoundReport} */
export function isReport(value) {
  if (!exact(value,['schema','status','mode','round','generation','world','operators','artifact','evaluation','beeps','grant','live'])) return false;
  const r = /** @type {RoundReport} */ (value);
  return r.schema === 'pip-pool-summary/v1' && r.status === 'verified' && r.live === false &&
    (r.mode === 'complementary' || r.mode === 'replicated') && [4,6,8,10].includes(r.operators) &&
    [r.world,r.artifact,r.round].every(digest) && r.world === PILOT_WORLD && r.generation === 132 &&
    exact(r.evaluation,['baseLoss','candidateLoss','tokens']) &&
    [r.evaluation.baseLoss,r.evaluation.candidateLoss].every(x => Number.isFinite(x) && x >= 0) &&
    r.evaluation.candidateLoss < r.evaluation.baseLoss && r.evaluation.tokens === 324 &&
    exact(r.beeps,['earned','transferable']) && r.beeps.transferable === false &&
    r.beeps.earned === 3108 &&
    exact(r.grant,['previewOnly']) && r.grant.previewOnly === true;
}

/** @typedef {{proposal:import('./ballot-words.js').BallotProposal, totals:{yes:number,no:number,abstain:number}, receipts:string[]}} Count */
/** @param {unknown} value @returns {value is Count} */
export function isCount(value) {
  if (!exact(value, ['proposal','totals','receipts'])) return false;
  const {proposal,totals,receipts} = /** @type {Count} */ (value);
  return ballotProposal(proposal) && exact(totals,['yes','no','abstain']) &&
    [totals.yes,totals.no,totals.abstain].every(x => Number.isSafeInteger(x) && x >= 0) &&
    Array.isArray(receipts) && receipts.length >= 5 && receipts.length <= 1000 &&
    totals.yes + totals.no + totals.abstain === receipts.length &&
    receipts.every((h,i) => digest(h) && (i === 0 || h > receipts[i-1]));
}

/** @param {string} amount */
function money(amount) {
  if (!/^\d{1,8}(?:[.,]\d{1,6})?$/.test(amount)) return null;
  return parseDukat(amount.replace(',', '.'));
}

/** Proposed spending, in micro-DKT. Each amount includes all instalments.
 * @param {string} requested @param {string} used @param {number} at @param {'member'|'author'|'senator'|'project'} recipient */
export function budget(requested, used, at, recipient) {
  const amount = money(requested), spent = money(used);
  if (!Number.isSafeInteger(at) || at < EXAMPLE || at >= Date.UTC(2101,0)) return null;
  const snapshot = pilotSnapshot(EXAMPLE, at);
  if (!amount || spent == null || spent > snapshot.annualLimit) return null;
  const balance = PILOT.project - spent;
  if (amount > balance) return null;
  const kind = spendKind(amount, balance);
  const field = recipient !== 'project';
  const eligibility = grantEligibility(amount, field ? recipient : 'member', at);
  const reason = !spendAllowed(amount,spent,PILOT.project) ? 'ceiling' : field ? eligibility.reason : 'eligible';
  return { amount, spent, balance, kind, reason, field, remaining: snapshot.annualLimit - spent,
    proposed: balance - amount, parts: grantPreview(amount) };
}

/** Two workers and four reviewers split each accepted batch. Idle capacity is never paid.
 * @param {number} batches @param {string} monthlyBudget */
export function workPreview(batches, monthlyBudget) {
  const pool = money(monthlyBudget);
  const limits = pilotSnapshot(EXAMPLE,EXAMPLE);
  if (pool === null || pool > limits.perField || !Number.isInteger(batches) || batches < 0 ||
      batches * 2664 > WORKER_CAP || batches * 444 > REVIEW_CAP) return null;
  const points = batches * 1332;
  const estimate = BigInt(points) * pool / BigInt(BEEP_CAP);
  return {points, reviewPoints: batches * 111, total: batches * 3108, estimate, over: estimate > limits.perGrant};
}

/** Small fixed glider on an eight by eight torus. This is the game's own Life rule.
 * @param {number} generation */
export function exampleCells(generation) {
  if (!Number.isInteger(generation) || generation < 0 || generation > 32) throw new RangeError('Choose a displayed generation.');
  let cells = /** @type {Uint8Array} */ (new Uint8Array(64));
  for (const i of [10,19,25,26,27]) cells[i] = 1;
  for (let i=0; i<generation; i++) cells = step(cells,8);
  return cells;
}
