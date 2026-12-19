// Fixed, fictional walkthrough of the adult tutorial proposal in The-forum/PROPOSALS.md.
// A slot has at most one choice. No identities, real ballots, approvals or server input.
import { pathToFileURL } from 'node:url';
import { RULES, electorate, executionAt, proposalStage, reviewOutcome, tally } from '../public/governance.js';

const submitted = Date.UTC(2031, 0, 1);
const { votingOpens, votingCloses } = proposalStage({ kind: 'ordinary', submitted }, submitted);
const firstSeen = Date.UTC(2031, 1, 7);
const verdicts = /** @type {const} */ (['true', 'contested', 'false']);
const cases = { Majority: [12, 8, 2], Tie: [10, 10, 2], 'Low turnout': [10, 6, 2] };

/** @typedef {Parameters<typeof electorate>[0][number] & {choice: 'yes' | 'no' | 'abstain' | null}} Slot */

/** @param {keyof cases} example @returns {Slot[]} */
export function captionSlots(example) {
  if (!Object.hasOwn(cases, example)) throw Error('Unknown example.');
  const [yes, no, abstain] = cases[example];
  const active = { member: true, adult: true, joinedAt: Date.UTC(2029, 0, 1),
    playDays: RULES.maturityPlayDays, lastActiveAt: votingOpens };
  /** @type {Slot[]} */
  const slots = Array.from({ length: 200 }, (_, i) => ({
    ...active, choice: i < yes ? 'yes' : i < yes + no ? 'no' : i < yes + no + abstain ? 'abstain' : null,
  }));
  // The other three slots stay outside the opening snapshot. None casts a ballot.
  slots.push(
    { ...active, choice: null, joinedAt: Date.UTC(2031, 0, 10) },
    { ...active, choice: null, playDays: active.playDays - 1 },
    { ...active, choice: null, lastActiveAt: Date.UTC(2029, 11, 31) },
  );
  return slots;
}

/** @param {Slot[]} slots @param {Parameters<typeof reviewOutcome>[0]} verdict */
export function traceCaption(slots, verdict) {
  if (!verdicts.includes(verdict)) throw Error('Unknown Part I verdict.');
  // A repeated slot is detectable. Anonymous slots cannot prove a person's uniqueness.
  if (new Set(slots).size !== slots.length) throw Error('Use each fictional slot once.');
  if (slots.some(s => !['yes', 'no', 'abstain', null].includes(s.choice))) throw Error('Unknown choice.');
  const review = reviewOutcome(verdict, 'ordinary');
  if (!review.ballot) return { route: 'blocked' };
  if (review.kind !== 'ordinary') return { route: 'charter' };

  // All choices occur at opening. Voting wakes a sleeping member (Part II).
  // Count both turnout and ballots against the same snapshot at that instant.
  const snapshot = slots.map(s => s.choice === null ? s : { ...s, lastActiveAt: votingOpens });
  const eligible = electorate(snapshot, votingOpens);
  /** @param {Slot['choice']} choice */
  const count = choice => electorate(snapshot.filter(slot => slot.choice === choice), votingOpens);
  const votes = { yes: count('yes'), no: count('no'), abstain: count('abstain') };
  const { passed, quorumMet, turnout, yesShare } = tally(review.kind, votes, eligible);
  // This illustrates two clocks only. No commit, signatures or permissions are checked here.
  const waits = passed ? {
    ordinaryEnds: executionAt(review.kind, votingCloses),
    firstSeen,
    releaseWaitEnds: executionAt(review.kind, Math.max(votingCloses, firstSeen)),
  } : null;
  return { route: 'ordinary', submitted, votingOpens, votingCloses, eligible, votes, passed, quorumMet, turnout, yesShare, waits };
}

/** @param {number} time */
const utc = time => new Date(time).toISOString().replace('.000Z', 'Z');

function showExample() {
  console.log('Fictional adult tutorial · Can I replay a caption? No live vote or release authorization.');
  const slots = captionSlots('Majority');
  console.log('One choice per anonymous slot. This exercise cannot establish unique membership.');
  for (const verdict of verdicts) {
    console.log('Part I breach ' + verdict + ' → ' + traceCaption(slots, verdict).route);
  }
  console.log('Submitted ' + utc(submitted) + ' · ballot opens ' + utc(votingOpens) + ' · count ' + utc(votingCloses));
  for (const example of /** @type {(keyof cases)[]} */ (Object.keys(cases))) {
    const row = traceCaption(captionSlots(example), 'false');
    if (!row.votes) throw Error('Expected the ordinary route.');
    const { yes, no, abstain } = row.votes;
    const result = row.passed ? 'thresholds met' : row.quorumMet ? 'no majority' : 'below quorum';
    console.log(example + ' · ' + yes + ' yes, ' + no + ' no, ' + abstain + ' abstain · ' +
      (yes + no + abstain) + ' of ' + row.eligible + ' eligible, awake members took part · ' + row.turnout * 100 +
      '% turnout · ' + row.yesShare * 100 + '% support · ' + result);
    if (row.waits) {
      console.log('Ordinary wait ends ' + utc(row.waits.ordinaryEnds) + '.');
      console.log('If separate signed approval for the exact signed commit were first seen ' + utc(row.waits.firstSeen) +
        ', the release wait would end ' + utc(row.waits.releaseWaitEnds) + ' at the earliest.');
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length === 2) showExample();
  else {
    console.error('Run the offline caption example without arguments.');
    process.exitCode = 2;
  }
}
