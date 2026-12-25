// The timelock: the only key that may change the DAO's contracts and the chain's settings. A model, like the rest of
// public/: the chain's contract must follow it, and test/timelock.test.js is its specification (docs/CHAIN.md,
// docs/CHANGES-BY-VOTE.md). It answers three findings of Claude's DAO audit (16 December 2026):
//
// - D2. Every DAO contract's wasm admin is the timelock, never a person's key, so nobody can migrate a contract to
//   other code, or hand its admin away, without a vote and the wait after it.
// - D3. The bounds no vote may move (public/economy.js, governance.js, consensus.js) are checked here, before any
//   message reaches the chain's standard modules, which would accept any value.
// - D9. The cw4 member list's admin is the timelock too. In the founding term the Founder is its only proposer: he
//   can queue what the Assembly decided, and every queued action is public for the whole wait before it runs.
//
// Nothing here is sent anywhere or stored; every function is pure. Amounts are BigInt micro-dukáty.
import { MONEY_BOUNDS, spendAllowed, spendKind } from './economy.js';
import { changeRules, executionAt, JOIN_TOGETHER, loosens, MAJORITY_OF, reviewOutcome, RULES } from './governance.js';
import { KEEPING } from './consensus.js';

const DAY = 86_400_000;
/** At most 3% of what the treasury held when the year began goes to the validators' reserve (the Charter, Part X). */
const RESERVE_PERCENT = 3n;
/** Members who join by ordinary votes within this many days count together, and so do spends within the next number. */
export const JOIN_DAYS = 30;
export const SPEND_DAYS = 90;

/**
 * An action the timelock may carry out, in the chain's own terms. `joinedLately` and `spentLately` are what ordinary
 * votes decided within JOIN_DAYS and SPEND_DAYS days before.
 * @typedef {{ type: 'mint-params', inflationMin: number, inflationMax: number }
 *   | { type: 'staking-params', maxValidators: number }
 *   | { type: 'store-code', checksum: string }
 *   | { type: 'migrate', contract: string, codeChecksum: string }
 *   | { type: 'instantiate', label: string, codeChecksum: string }
 *   | { type: 'update-admin', contract: string, newAdmin: string | null }
 *   | { type: 'update-members', add: { addr: string, weight: number }[], remove: string[], joinedLately?: number }
 *   | { type: 'spend', amount: bigint, treasury: bigint, spentLately?: bigint, spentThisYear: bigint, treasuryAtYearStart: bigint }
 *   | { type: 'grant-licence', operator: string, until: number, now: number }
 *   | { type: 'revoke-licence', operator: string }
 *   | { type: 'fund-reserve', amount: bigint, reservedThisYear: bigint, treasuryAtYearStart: bigint }
 *   | { type: 'post-task', id: string, reward: bigint, specHash: string, auditor: string, trainersNeeded: number }
 *   | { type: 'cancel-task', id: string }
 *   | { type: 'stake-treasury', amount: bigint, treasury: bigint }
 *   | { type: 'jury-rules', jurySize: number, juryDays: number, verdictShare: number }
 *   | { type: 'rules', changes: Record<string, unknown> }
 *   | { type: 'fact-kinds', kinds: readonly string[] }
 *   | { type: 'set-verdict', world: string, kind: string, value: string, verdict: import('./governance.js').Verdict }
 *   | { type: 'software-upgrade', name: string, height: number }} Action
 */

/** New code, for a contract or for the chain. @param {Action} a */
const isCode = (a) => a.type === 'store-code' || a.type === 'migrate' || a.type === 'software-upgrade';
const CODE = 'New code for the DAO\'s contracts or for the chain is decided like a change to the Charter.';

/**
 * A changed rule: inside its bounds, and by the Charter's majority when it loosens the one in force.
 * @param {Record<string, unknown>} changes @param {Readonly<import('./governance.js').Rules>} now
 * @param {import('./governance.js').ProposalKind} kind
 */
function ruleProblem(changes, now, kind) {
  let next;
  try { next = changeRules(now, changes); } catch (e) { return /** @type {Error} */ (e).message; }
  const what = MAJORITY_OF[kind] === 'charter' ? null : loosens(next, now);
  return what && `This would mean ${what}. Loosening a rule that protects the members is decided like a change to the Charter.`;
}

/**
 * What is wrong with one action, or null when the Charter allows it. The chain's contract runs the same checks
 * before it dispatches anything.
 * @param {Action} action
 * @param {{ timelock: string, storedByVote: readonly string[], kind: import('./governance.js').ProposalKind, rules?: Readonly<import('./governance.js').Rules> }} context
 *   with the rules in force, since a new rule is compared with them
 * @returns {string | null}
 */
export function actionProblem(action, { timelock, storedByVote, kind, rules = RULES }) {
  if (isCode(action) && MAJORITY_OF[kind] === 'ordinary') return CODE;
  switch (action.type) {
    case 'mint-params': {
      // x/mint moves inflation between a floor and a ceiling on its own. The Charter fixes one number, so both are set to it.
      const [lo, hi] = MONEY_BOUNDS.inflation;
      if (action.inflationMin !== action.inflationMax) return 'Inflation is one number the Assembly sets: inflation_min and inflation_max must be equal.';
      if (!(action.inflationMin >= lo && action.inflationMin <= hi)) return `Inflation must be between ${lo * 100}% and ${hi * 100}% a year.`;
      return null;
    }
    case 'staking-params':
      if (!Number.isInteger(action.maxValidators) || action.maxValidators < KEEPING.minValidators || action.maxValidators > 300) return 'The chain keeps between four and 300 validator seats.';
      return null;
    case 'store-code':
      return /^[0-9a-f]{64}$/.test(action.checksum) ? null : 'New code is named by its SHA-256 checksum.';
    case 'migrate':
      if (!storedByVote.includes(action.codeChecksum)) return 'A contract is migrated only to code the Assembly stored by vote.';
      return null;
    case 'instantiate':
      if (!storedByVote.includes(action.codeChecksum)) return 'A contract is started only from code the Assembly stored by vote.';
      return action.label.trim() && action.label.length <= 128 ? null : 'A new contract has a name of up to 128 signs.';
    case 'update-admin':
      if (action.newAdmin !== timelock) return 'A DAO contract\'s admin is the timelock and nothing else: no person\'s key, and never no admin at all.';
      return null;
    case 'update-members':
      if (action.remove.length) return 'No vote ends a membership. A member leaves, and a jury ends one that a person holds twice.';
      if (action.add.some((m) => m.weight !== 1)) return 'One member, one vote: every member weighs 1.';
      if (action.add.length + (action.joinedLately ?? 0) > JOIN_TOGETHER && MAJORITY_OF[kind] === 'ordinary') return `Adding this many members at once is decided like a change to the Charter. What ordinary votes decided within ${JOIN_DAYS} days counts together.`;
      return null;
    case 'spend': {
      if (!spendAllowed(action.amount, action.spentThisYear, action.treasuryAtYearStart)) return 'Over the treasury\'s yearly ceiling.';
      if (action.amount > action.treasury) return 'The treasury does not hold that much.';
      const lately = action.spentLately ?? 0n;
      // Compared with what the treasury held before those spends.
      if (spendKind(action.amount + lately, action.treasury + lately) === 'charter' && MAJORITY_OF[kind] !== 'charter') return `A spend this big is decided like a change to the Charter. What ordinary votes decided within ${SPEND_DAYS} days counts together.`;
      return null;
    }
    // Licences, the reserve and training tasks belong to our own chain (tools/dukat-chain), which checks the rest:
    // seats, members, a lie in the past, and whether the contributor pool can pay.
    case 'grant-licence':
      return action.operator && action.until > action.now ? null : 'A licence names its operator and ends in the future.';
    case 'revoke-licence':
      return MAJORITY_OF[kind] === 'recall' ? null : 'A licence is taken back by a recall, with two thirds.';
    case 'fund-reserve':
      // Also a spend: the same proposal passes the checks of 'spend' too.
      return (action.reservedThisYear + action.amount) * 100n <= action.treasuryAtYearStart * RESERVE_PERCENT ? null : 'At most 3% of the treasury goes to the validators\' reserve in a year.';
    case 'post-task':
      return action.reward > 0n && /^[0-9a-f]{64}$/.test(action.specHash) && action.trainersNeeded >= 2 && action.trainersNeeded <= 9 ? null : 'A task has a reward, a SHA-256 of its description, and 2 to 9 trainers who must agree.';
    case 'cancel-task':
      return null;
    case 'stake-treasury':
      // The whole stake, in equal parts; it replaces the amount decided before. Not spent, so no yearly ceiling.
      if (action.amount === 0n) return null;
      if (action.amount > action.treasury) return 'The treasury does not hold that much.';
      return spendKind(action.amount, action.treasury) === 'charter' && MAJORITY_OF[kind] !== 'charter' ? 'Stake this big is decided like a change to the Charter.' : null;
    case 'jury-rules':
      return ruleProblem({ jurySize: action.jurySize, juryDays: action.juryDays, verdictShare: action.verdictShare }, rules, kind);
    case 'rules':
      return ruleProblem(action.changes, rules, kind);
    case 'fact-kinds': {
      const names = new Set(action.kinds.map((k) => k.toLowerCase()));
      return names.size >= 1 && names.size <= 50 && names.size === action.kinds.length && action.kinds.every((k) => k && k.trim() === k && [...k].length <= 40) ? null : 'A world has 1 to 50 kinds of facts, each with its own name of up to 40 letters.';
    }
    case 'set-verdict':
      // An appeal. The juries' contract checks that a jury decided this fact.
      return ['true', 'false', 'contested'].includes(action.verdict) ? null : 'A verdict is true, false or contested.';
    case 'software-upgrade':
      return action.name && Number.isInteger(action.height) && action.height > 0 ? null : 'An upgrade names its plan and its height.';
    default:
      return 'Not an action the timelock carries out.';
  }
}

/** How long the Founder has to queue a decision. After it any member may, so a lost key stops no decision. */
export const FOUNDER_DAYS = 14;

/**
 * Who may queue at a moment: the Founder in the founding term (only what the Assembly decided), and any member once
 * 14 days have passed since the count; then the Assembly's own contract. After the handover the Founder queues nothing.
 * @param {string} by
 * @param {{ founding: boolean, founder: string, assembly: string, members?: readonly string[] }} who
 * @param {number} [waited] milliseconds since the count
 */
export const mayPropose = (by, { founding, founder, assembly, members = [] }, waited = 0) => (founding
  ? by === founder || (waited >= FOUNDER_DAYS * 86_400_000 && members.includes(by))
  : by === assembly);

/**
 * @typedef {object} Queued
 * @property {string} proposal
 * @property {import('./governance.js').ProposalKind} kind
 * @property {readonly Action[]} actions
 * @property {number} queuedAt
 * @property {number} readyAt
 * @property {boolean} done
 * @property {boolean} [held] a jury is looking at it
 * @property {boolean} [dropped] a review ended it
 */
/**
 * Queues an adopted proposal's actions. Each is checked now; the wait counts from the later of the count and the
 * queueing, so nobody can queue late and run early.
 * New code that a jury found urgent waits only as long as an ordinary decision.
 * @param {{ proposal: string, kind: import('./governance.js').ProposalKind, passed: boolean, countedAt: number, actions: Action[], by: string, at: number, urgent?: boolean }} q
 * @param {{ founding: boolean, founder: string, assembly: string, members?: readonly string[], timelock: string, storedByVote: readonly string[], rules?: Readonly<import('./governance.js').Rules> }} context
 * @returns {Queued}
 */
export function queue({ proposal, kind, passed, countedAt, actions, by, at, urgent = false }, context) {
  if (!mayPropose(by, context, at - countedAt)) throw new Error(context.founding ? 'In the founding term only the Founder queues, and only what the Assembly decided. Any member may, 14 days after the vote.' : 'Only the Assembly\'s contract queues.');
  if (passed !== true) throw new Error('Only an adopted proposal is carried out.');
  if (MAJORITY_OF[kind] === 'recall' && actions.some((a) => a.type !== 'revoke-licence')) throw new Error('A recall or a censure removes a person; it changes no contract and no setting. Only a validator\'s licence is taken back here.');
  if (!actions.length) throw new Error('A proposal with nothing to do needs no timelock.');
  for (const a of actions) {
    const why = actionProblem(a, { ...context, kind });
    if (why) throw new Error(why);
  }
  if (urgent && (MAJORITY_OF[kind] !== 'charter' || !actions.every(isCode))) throw new Error('Only new code is ever urgent, by the Charter\'s majority.');
  const ready = executionAt(urgent ? 'ordinary' : kind, Math.max(countedAt, at), context.rules);
  return Object.freeze({ proposal, kind, actions: Object.freeze([...actions]), queuedAt: at, readyAt: ready, done: false });
}

/**
 * Carries out a queued proposal once its wait is over. Anyone may press the button then; nobody before.
 * @param {Queued} q @param {number} now @returns {Queued}
 */
export function execute(q, now) {
  if (q.done) throw new Error('Already carried out.');
  if (q.held) throw new Error('A jury is looking at this decision.');
  if (q.dropped) throw new Error('This decision was dropped after a review.');
  if (now < q.readyAt) throw new Error(`Not before ${new Date(q.readyAt).toISOString()}: the wait after the vote is not over.`);
  return Object.freeze({ ...q, done: true });
}

/**
 * A member claims that a decision would break a promise of the Charter. While it waits, it can still be stopped.
 * @param {Queued} q @param {number} now @returns {Queued}
 */
export function hold(q, now) {
  if (q.done || q.held || q.dropped || now >= q.readyAt) throw new Error('Its wait is over.');
  return Object.freeze({ ...q, held: true });
}

/**
 * The jury has answered. It goes on if the claim was false. A true claim ends it, and a contested one sends an
 * ordinary decision back to be voted as a change to the Charter, so it does not run from here either.
 * @param {Queued} q @param {import('./governance.js').Verdict} verdict @returns {Queued}
 */
export function settle(q, verdict) {
  if (!q.held) throw new Error('No jury reviews this.');
  const { ballot, kind } = reviewOutcome(verdict, q.kind);
  return Object.freeze({ ...q, held: false, dropped: !ballot || kind !== q.kind });
}

/** Is this contract's admin as the Charter wants it? Only the timelock. @param {string | null} admin @param {string} timelock */
export const contractAdminOk = (admin, timelock) => admin === timelock;

/** Days a queued action waits, by kind, as the Charter sets them. @param {import('./governance.js').ProposalKind} kind */
export const waitDays = (kind) => executionAt(kind, 0) / DAY;
