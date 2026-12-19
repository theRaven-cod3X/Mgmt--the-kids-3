// An offline discussion of 3-of-5 confirmation *after* an Assembly decision.
// No accounts, keys, messages to sign or execution path. The current contracts have no such signer check.
import { pathToFileURL } from 'node:url';
import { parseDukat, spendAllowed, spendKind, spendMovesAt } from '../public/economy.js';
import { RULES, charterAdopted, executionAt, tally } from '../public/governance.js';
import { actionProblem } from '../public/timelock.js';

const DAY = 86_400_000;
const ONE = parseDukat('1');
const counted = Date.UTC(2031, 1, 5);
const queued = Date.UTC(2031, 1, 7);
const opening = 1_000n * ONE;
const roster = Object.freeze(['A', 'B', 'C', 'D', 'E']);
const threshold = 3;
const reviewedBuild = 'a'.repeat(64);

// Each name identifies one fixed fictional motion. Include funded calls in the total.
// For this proposal only, use the more conservative two-ballot route for control changes.
const examples = {
  grant: { spend: 50n * ONE },
  call: { fundedCall: ONE },
  combined: { spend: 50n * ONE, fundedCall: 1n },
  replace: { control: 'replace one signer' },
  rules: { control: 'change the time lock' },
  approveBuild: { control: 'approve the treasury build' },
  upgrade: { control: 'upgrade the treasury', build: reviewedBuild },
  changed: { control: 'different build', build: 'b'.repeat(64) },
  transfer: { control: 'hand administration to one person' },
  overBudget: { spend: 2n * ONE, spent: 199n * ONE },
  tied: { spend: ONE },
  failedFirst: { spend: 51n * ONE },
  failedSecond: { spend: 51n * ONE },
};
const support = { yes: 26, no: 13, abstain: 1 };
const tie = { yes: 19, no: 19, abstain: 2 };

/** @typedef {keyof examples} Example */
/** @typedef {{seat:string, motion:Example, roster:number, at:number}} Confirmation */

/**
 * Every seat is invented. A seat label cannot establish real independence or prove a signature.
 * @param {Example} motion
 * @param {Confirmation[]} confirmations
 * @param {number} now UTC milliseconds
 */
export function reviewTreasury(motion, confirmations, now) {
  if (typeof motion !== 'string' || !Object.hasOwn(examples, motion) || !Array.isArray(confirmations) ||
      !Number.isSafeInteger(now)) throw Error('Use a fixed example and a whole time.');
  /** @type {{spend?:bigint, fundedCall?:bigint, control?:string, build?:string, spent?:bigint}} */
  const example = examples[motion];
  const amount = (example.spend ?? 0n) + (example.fundedCall ?? 0n);
  const spent = example.spent ?? 0n;
  const kind = example.control ? 'charter' : spendKind(amount, opening - spent);
  // In the trial, the second poll opens after the gap and then runs its own voting period.
  const first = counted - (RULES.charterGapDays + RULES.votingPeriodDays) * DAY;
  const passed = kind === 'ordinary'
    ? tally('ordinary', motion === 'tied' ? tie : support, 200).passed
    : charterAdopted({ at: first, votes: motion === 'failedFirst' ? tie : support, members: 200 },
      { at: counted, votes: motion === 'failedSecond' ? tie : support, members: 200 }).passed;
  const context = { timelock: 'lock', storedByVote: [reviewedBuild], kind };
  let problem = null;
  if (example.build) {
    problem = actionProblem({ type: 'migrate', contract: 'lock', codeChecksum: example.build }, context);
  } else if (motion === 'approveBuild') {
    problem = actionProblem({ type: 'store-code', checksum: reviewedBuild }, context);
  } else if (motion === 'transfer') {
    problem = actionProblem({ type: 'update-admin', contract: 'lock', newAdmin: 'person' }, context);
  } else if (amount && !spendAllowed(amount, spent, opening)) {
    problem = 'Over budget.';
  }

  // Mirror the trial wait. The spend floor overlaps the ordinary or Charter delay.
  const start = Math.max(counted, queued);
  const ends = Math.max(executionAt(kind, start), amount ? spendMovesAt(start) : start);
  const seats = new Set();
  for (const c of confirmations) {
    if (!c || !roster.includes(c.seat) || c.motion !== motion || c.roster !== 1 ||
        !Number.isSafeInteger(c.at) || c.at < start || c.at > now) continue;
    seats.add(c.seat);
  }
  const elapsed = now >= ends;
  const observed = seats.size;
  const outcome = now < counted ? 'before count' : !passed ? 'vote failed' : problem ? 'outside rules'
    : now < queued ? 'before queue' : !elapsed ? 'waiting' : observed < threshold ? 'short of confirmations'
      : 'example complete';
  return { kind, amount, counted, queued, passed: now >= counted && passed, observed, elapsed, ends, outcome };
}

function showExamples() {
  console.log('Offline proposal only. No signing, custody evidence, execution or publication.');
  console.log('Count 2031-02-05 and queue 2031-02-07 at 00:00 UTC. Three of five independent seats proposed.');
  for (const motion of /** @type {Example[]} */ (Object.keys(examples))) {
    const confirmations = roster.slice(0, threshold).map(seat => ({ seat, motion, roster: 1, at: queued }));
    const end = reviewTreasury(motion, [], queued).ends;
    const two = reviewTreasury(motion, confirmations.slice(0, 2), end);
    const three = reviewTreasury(motion, confirmations, end);
    console.log(motion + ' · ' + three.kind + ' · ' +
      (three.passed && three.outcome !== 'outside rules' ? 'wait ends ' + new Date(end).toISOString().slice(0, 10) : 'no execution') +
      ' · two seats → ' + two.outcome + ' · three seats → ' + three.outcome);
  }
  console.log('If three seats cannot confirm, keep the decision on record and refer recovery to the Assembly.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length === 2) showExamples();
  else {
    console.error('This offline exercise accepts no arguments.');
    process.exitCode = 2;
  }
}
