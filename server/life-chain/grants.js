// Read-only Computing programme estimates. Only a replayed, closed UTC month
// can supply points. The resulting signature cannot move or reserve funds.
import { digest, exact, pledge } from '../compute/committee.js';
import { grantPreview } from '../compute/rewards.js';

/** @typedef {import('./protocol.js').State} State */
/** @typedef {import('../compute/committee.js').Committee} Committee */
/** @typedef {ReturnType<typeof pledge>} Offer */
/** @typedef {Parameters<typeof grantPreview>[0]['eligible']} Eligibility */

/** @param {Committee} set @param {State} state @param {string} month */
function statement(set, state, month) {
  if (typeof month !== 'string' || !Object.hasOwn(state.mining.months, month) ||
      month >= new Date(state.staking.at).toISOString().slice(0, 7)) throw new Error('No closed work month.');
  const rows = Object.entries(state.mining.months[month].earned).sort(([a],[b]) => a < b ? -1 : a === b ? 0 : 1);
  // A subsequent block doesn't invalidate an offer. Another network, a
  // different statement or a detached lab signature cannot authorize one.
  const id = digest(['life-grant/1', state.chain, set.id, month, rows]);
  const earned = Object.fromEntries(rows.map(([id, n]) => [id, BigInt(n)]));
  return { members: { ...set, id }, earned };
}

/** @param {State} state @param {Record<string,bigint>} earned @param {string} operator @param {string} points */
function check(state, earned, operator, points) {
  if (typeof operator !== 'string' || !Object.hasOwn(earned, operator) || state.staking.accounts[operator].revoked ||
      typeof points !== 'string' || !/^[1-9]\d{0,5}$/.test(points) || BigInt(points) > earned[operator]) {
    throw new Error('Invalid pledge against settled work.');
  }
}

/** @param {Committee} set @param {State} state @param {string} month @param {string} operator
 * @param {string} points @param {import('./protocol.js').Signer} sign */
export function offer(set, state, month, operator, points, sign) {
  const { members, earned } = statement(set, state, month);
  check(state, earned, operator, points);
  return pledge(members, month, operator, points, sign);
}

/** @param {unknown} value */
function amount(value) {
  if (typeof value !== 'string' || !/^(?:0|[1-9]\d{0,15})$/.test(value)) throw new Error('Invalid amount.');
  return BigInt(value);
}

/** @param {Committee} set @param {State} state @param {string} month @param {Offer[]} offers
 * @param {unknown} input */
export function preview(set, state, month, offers, input) {
  const { members, earned } = statement(set, state, month);
  if (!Array.isArray(offers) || !offers.length || offers.length > set.nodes.length) throw new Error('Missing or excess offers.');
  exact(input, ['budget','treasuryAtYearStart','spentThisYear','fieldSpent','eligible']);
  const plan = /** @type {Record<string,unknown>} */ (input);
  const eligible = /** @type {Eligibility} */ (plan.eligible);
  /** @type {Record<string,bigint>} */
  const pledged = {};
  for (const row of offers) {
    exact(row, ['month','operator','points','signature']);
    const { operator, points, signature } = row;
    if (row.month !== month || Object.hasOwn(pledged, operator) || typeof signature !== 'string') throw new Error('Unexpected pledge.');
    check(state, earned, operator, points);
    pledge(members, month, operator, points, signature);
    pledged[operator] = BigInt(points);
    exact(eligible[operator], ['adult','wallet','senator','founderInFoundingTerm']);
  }
  exact(eligible, Object.keys(pledged));
  const result = grantPreview({ earned, pledged, eligible, budget: amount(plan.budget),
    treasury: BigInt(state.staking.treasury), treasuryAtYearStart: amount(plan.treasuryAtYearStart),
    spentThisYear: amount(plan.spentThisYear), fieldSpent: amount(plan.fieldSpent) });
  return { simulation: true, transferred: 0, month, chain: state.chain, tip: state.tip, ...result };
}
