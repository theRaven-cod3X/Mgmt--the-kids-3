// One UTC month of simulated work. Beeps have no claim on treasury funds.
import { checkProgramme, fieldBudget } from '../../public/civic.js';
import { spendAllowed, spendKind } from '../../public/economy.js';

export const MONTHLY_BEEPS = 1_000_000n;
export const WORKER_POOL = 666n * MONTHLY_BEEPS / 777n;
export const REVIEW_POOL = MONTHLY_BEEPS - WORKER_POOL;

/** Lab weights only. Never count tokens, elapsed time or claimed hardware.
 * @param {'train' | 'classify'} kind */
export function workPrice(kind) {
  if (kind !== 'train' && kind !== 'classify') throw new Error('Unknown compute task.');
  const units = kind === 'train' ? 4n : 1n;
  return { worker: 666n * units, review: 111n * units };
}

/** @param {string} id */
function checkNode(id) {
  if (typeof id !== 'string' || !/^node-(?:0[1-9]|[1-9][0-9])$/.test(id)) throw new Error('Invalid compute node.');
}

/** Only for an accepted job. Equal reviewer shares leave any remainder unearned.
 * @param {'train' | 'classify'} kind @param {string} worker @param {readonly string[]} reviewers
 * @returns {Record<string, bigint>} */
export function splitReward(kind, worker, reviewers) {
  const price = workPrice(kind);
  checkNode(worker);
  if (!Array.isArray(reviewers) || reviewers.length < 2 || reviewers.length > 98) throw new Error('Independent reviewers required.');
  const share = price.review / BigInt(reviewers.length);
  /** @type {Record<string,bigint>} */
  const points = { [worker]: price.worker };
  for (const id of reviewers) {
    checkNode(id);
    if (Object.hasOwn(points, id)) throw new Error('A node may serve only once per job.');
    points[id] = share;
  }
  return points;
}

/**
 * One hypothetical Computing field programme for a closed month. The caller supplies
 * the settled ledger, voluntary pledges and eligibility from the same reviewed roster
 * (one node per operator). No pledge is assumed. The entire point ceiling is the
 * denominator so low participation and rounding both leave money in the treasury.
 * The Assembly still decides, with the usual wait and two publication instalments.
 * @param {{
 *   earned: Record<string,bigint>, pledged?: Record<string,bigint>,
 *   eligible: Record<string,{adult:boolean,wallet:boolean,senator:boolean,founderInFoundingTerm:boolean}>,
 *   budget: bigint, treasury: bigint, spentThisYear: bigint, treasuryAtYearStart: bigint, fieldSpent: bigint
 * }} plan Monetary inputs and outputs are in micro-dukáty.
 * @returns {{amount: bigint, unspent: bigint, grants: Record<string,bigint>, vote: 'ordinary' | 'charter' | null}}
 */
export function grantPreview({ earned, pledged = {}, eligible, budget, treasury, spentThisYear, treasuryAtYearStart, fieldSpent }) {
  if (![budget, treasury, spentThisYear, treasuryAtYearStart, fieldSpent].every(n => typeof n === 'bigint' && n >= 0n) ||
      fieldSpent > spentThisYear || budget > treasury || !spendAllowed(budget, spentThisYear, treasuryAtYearStart)) {
    throw new Error('Invalid or unfunded treasury budget.');
  }
  const field = fieldBudget(treasuryAtYearStart);
  if (budget + fieldSpent > field) throw new Error('Over the computing field budget.');
  let total = 0n;
  for (const [id, points] of Object.entries(earned)) {
    checkNode(id);
    if (typeof points !== 'bigint' || points < 0n) throw new Error('Invalid settled points.');
    total += points;
  }
  if (total > MONTHLY_BEEPS) throw new Error('Over the monthly Beep ceiling.');

  /** @type {import('../../public/civic.js').Grant[]} */
  const grants = [];
  for (const [id, points] of Object.entries(pledged)) {
    checkNode(id);
    if (!Object.hasOwn(earned, id) || typeof points !== 'bigint' || points < 0n || points > earned[id]) {
      throw new Error('Pledge exceeds settled work or is invalid.');
    }
    if (!points) continue;
    const receiver = eligible[id];
    if (!Object.hasOwn(eligible, id) || receiver?.adult !== true || receiver.wallet !== true ||
        receiver.senator !== false || receiver.founderInFoundingTerm !== false) throw new Error('Ineligible grant recipient.');
    const amount = budget * points / MONTHLY_BEEPS;
    if (amount) grants.push({ to: id, amount, receiver, open: true, purpose: 'Publish Pip’s public FAQ model and evaluation results.' });
  }
  if (!grants.length) return { amount: 0n, unspent: budget, grants: {}, vote: null };
  const checked = checkProgramme({ seat: 'computing', grants, budget: field, alreadyGranted: fieldSpent });
  if (!checked.ok) throw new Error(checked.why);
  const amount = checked.total;
  return { amount, unspent: budget - amount, grants: Object.fromEntries(grants.map(g => [g.to, g.amount])), vote: spendKind(amount, treasury) };
}
