// Public, non-binding projections. Nothing here opens a profile or contacts an operator.
import { PILOT, pilotSnapshot, grantPreview, grantEligibility } from './treasury-pilot.js';
import { GENESIS, parseDukat, spendKind, spendAllowed } from './economy.js';
import { step } from './life.js';
import { ballotProposal } from './ballot-words.js';

export const DAY = 86_400_000;
export const REVIEW_MS = 30 * DAY;
export const EXAMPLE = Date.UTC(2027, 3, 25);
// Checkpoint of lessonChain(42). Changing the operator corpus requires a new publication review.
export const PILOT_WORLD = 'cae13449a37b71a2478639fe3fe9a312616dbbcef748cfca3b9c453b1da85290';
export const BEEP_CAP = 1_000_000;
export const WORKER_CAP = Math.floor(BEEP_CAP * 666 / 777);
export const REVIEW_CAP = BEEP_CAP - WORKER_CAP;
const PROPOSAL_FIELDS = /** @type {const} */ (['id', 'round', 'title', 'summary', 'opensAt', 'closesAt']);
const TOTAL_FIELDS = /** @type {const} */ (['yes', 'no', 'abstain']);
const EXPECTED_FIELDS = new Set(['proposal', 'totals', 'receipt']);
const MAX_TIME = Date.UTC(10000, 0);

/** @param {unknown} value @returns {value is Record<string, unknown>} */
const plainObject = value => !!value && typeof value === 'object' &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
/** @param {unknown} value @param {string[]} keys */
function exact(value, keys) {
  return plainObject(value) &&
    Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));
}
/** @param {unknown} x @returns {x is string} */
const digest = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
/** @param {unknown} value @returns {value is string} */
const iso = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
/** @param {unknown} value @returns {value is {yes:number, no:number, abstain:number}} */
function isTotals(value) {
  if (!exact(value, [...TOTAL_FIELDS])) return false;
  const totals = /** @type {{yes:unknown, no:unknown, abstain:unknown}} */ (value);
  return TOTAL_FIELDS.every(k => Number.isSafeInteger(totals[k]) && /** @type {number} */ (totals[k]) >= 0);
}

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
  return ballotProposal(proposal) && isTotals(totals) &&
    Array.isArray(receipts) && receipts.length >= 5 && receipts.length <= 1000 &&
    totals.yes + totals.no + totals.abstain === receipts.length &&
    receipts.every((h,i) => digest(h) && (i === 0 || h > receipts[i-1]));
}

/** Canonical UTC end of the 30-day private review window. The journal's clock is authoritative;
 * withdrawal, account change or earlier loss of retrieval eligibility can end access sooner.
 * @param {unknown} closesAt @returns {string | null} */
export function reviewEndsAt(closesAt) {
  if (!iso(closesAt)) return null;
  const end = Date.parse(closesAt) + REVIEW_MS;
  if (!Number.isSafeInteger(end) || end < 0 || end >= MAX_TIME) return null;
  const value = new Date(end).toISOString();
  return iso(value) ? value : null;
}

/** @typedef {{proposal?:import('./ballot-words.js').BallotProposal, totals?:{yes:number,no:number,abstain:number}, receipt?:string}} CountExpected */
/** @typedef {'invalid'|'early'|'different-round'|'different-totals'|'included'|'missing'|'published'} CountEvidence */
/** Validate a public count against a local comparison context and UTC clock, in contract order.
 * Keep receipt searches local and ephemeral. Omit missing optional fields in expected.
 * @param {unknown} count @param {unknown} expected @param {unknown} nowMs @returns {CountEvidence} */
export function countEvidence(count, expected, nowMs) {
  if (!isCount(count) || typeof nowMs !== 'number' || !Number.isSafeInteger(nowMs) || nowMs < 0 || nowMs >= MAX_TIME) {
    return 'invalid';
  }
  if (!plainObject(expected)) return 'invalid';
  const keys = Object.keys(expected);
  if (keys.some(k => !EXPECTED_FIELDS.has(k))) return 'invalid';
  const hasProposal = Object.hasOwn(expected, 'proposal');
  const hasTotals = Object.hasOwn(expected, 'totals');
  const hasReceipt = Object.hasOwn(expected, 'receipt');
  if ((hasProposal && !ballotProposal(expected.proposal)) ||
      (hasTotals && !isTotals(expected.totals)) ||
      (hasReceipt && !digest(expected.receipt))) return 'invalid';
  if (nowMs < Date.parse(count.proposal.closesAt)) return 'early';
  if (hasProposal) {
    const proposal = /** @type {import('./ballot-words.js').BallotProposal} */ (expected.proposal);
    if (PROPOSAL_FIELDS.some(k => proposal[k] !== count.proposal[k])) return 'different-round';
  }
  if (hasTotals) {
    const totals = /** @type {{yes:number, no:number, abstain:number}} */ (expected.totals);
    if (TOTAL_FIELDS.some(k => totals[k] !== count.totals[k])) return 'different-totals';
  }
  if (hasReceipt) {
    return count.receipts.includes(/** @type {string} */ (expected.receipt)) ? 'included' : 'missing';
  }
  return 'published';
}

/** The first split, 51% treasury and 49% Founder, which the plan replaced on 22 December 2026. */
const EARLIER_TREASURY = 51n;
/** Exact micro-dukát comparison between the earlier 51/49 split and the 80/20 plan.
 * Both rows divide the same supply. */
export function treasuryComparison() {
  const supply = GENESIS.supply;
  const draftTreasury = supply * EARLIER_TREASURY / 100n;
  const draftFounder = supply - draftTreasury;
  const pilotProject = PILOT.project;
  const pilotTeam = PILOT.team;
  return {
    supply,
    draftTreasury,
    draftFounder,
    pilotProject,
    pilotTeam,
    projectDelta: pilotProject - draftTreasury,
  };
}

/** @typedef {'reviewed'|'absent'|'invalid'} ReportEvidence */
/** Validate the v1 non-executable proposal overview envelope and its optional approved report.
 * An explicit null report in a valid envelope means absent; a failed fetch belongs in a separate UI state.
 * @param {unknown} overview @returns {ReportEvidence} */
export function reportEvidence(overview) {
  if (!exact(overview, ['version', 'status', 'executable', 'treasury', 'grants', 'validators'])) return 'invalid';
  const o = /** @type {Record<string, unknown>} */ (overview);
  if (o.version !== 1 || o.status !== 'proposal' || o.executable !== false) return 'invalid';
  if (!exact(o.treasury, ['unit', 'supply', 'project', 'team', 'vestingYears', 'inflationBps', 'maxInflationBps']) ||
      !exact(o.grants, ['exampleOnly', 'annualLimit', 'fieldPool', 'perField', 'perGrant', 'authorEligibleFrom']) ||
      !exact(o.validators, ['pointsPerMonth', 'workerLimit', 'reviewLimit', 'transferable', 'lastApprovedReport'])) {
    return 'invalid';
  }
  const treasury = /** @type {Record<string, unknown>} */ (o.treasury);
  const grants = /** @type {Record<string, unknown>} */ (o.grants);
  const validators = /** @type {Record<string, unknown>} */ (o.validators);
  const limits = pilotSnapshot(EXAMPLE, EXAMPLE);
  const validEnvelope = treasury.unit === 'udukat' &&
    treasury.supply === String(PILOT.supply) &&
    treasury.project === String(PILOT.project) &&
    treasury.team === String(PILOT.team) &&
    treasury.vestingYears === 3 &&
    treasury.inflationBps === PILOT.inflationBps &&
    treasury.maxInflationBps === PILOT.maxInflationBps &&
    grants.exampleOnly === true &&
    grants.annualLimit === String(limits.annualLimit) &&
    grants.fieldPool === String(limits.grantPool) &&
    grants.perField === String(limits.perField) &&
    grants.perGrant === String(limits.perGrant) &&
    grants.authorEligibleFrom === new Date(PILOT.handover).toISOString() &&
    validators.pointsPerMonth === BEEP_CAP &&
    validators.workerLimit === WORKER_CAP &&
    validators.reviewLimit === REVIEW_CAP &&
    validators.transferable === false;
  if (!validEnvelope) return 'invalid';
  if (validators.lastApprovedReport === null) return 'absent';
  return isReport(validators.lastApprovedReport) ? 'reviewed' : 'invalid';
}

/** @param {string} amount */
function money(amount) {
  if (!/^\d{1,8}(?:[.,]\d{1,6})?$/.test(amount)) return null;
  return parseDukat(amount.replace(',', '.'));
}

/** Proposed spending, in micro-DUKT. Each amount includes all instalments.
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
