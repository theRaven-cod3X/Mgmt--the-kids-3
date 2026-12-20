// Three alternative outcomes of the same fictional members’ initiative.
// The motion is to change one contested Myth to True. It is an ordinary
// decision in this exercise. Nobody has challenged a promise of Part I.
import {
  RULES, STARTING_TRAITS, addTrait, electorate, executionAt, initiativeThreshold, proposalStage, rankOf, tally,
} from './governance.js';

/** @typedef {'passes' | 'tie' | 'turnout'} AppealOutcome */
/** @typedef {ReturnType<ReturnType<import('./jury.js').juryGame>['read']>} Scene */

// Keep the names of the ballot choices exact, including in the animal modes.
export const APPEAL_WORDS = {
  title: 'Try an Assembly appeal',
  motion: 'The proposal would change the verdict from Contested to True.',
  question: 'Does the proposal pass?',
  abstain: 'Abstentions', yes: 'Votes for', no: 'Votes against',
  passes: 'Passes', tie: 'Tie', turnout: 'Too few votes',
  minimum: 'At least {n} of {total} must vote. Abstentions count toward turnout.',
  majority: 'The proposal needs more yes votes than no votes.',
  signatures: 'Endorsements', opens: 'Voting opens', closes: 'Voting ends', effective: 'After the wait',
  day: 'Day {n}', history: 'The original verdict stays in the history.',
};

// Day zero is the submission of the endorsed motion, after the jury has
// decided. The clock follows the worked example in docs/DAO.md.
const day = 86_400_000;
const submitted = Date.UTC(2031, 0, 1);
const { votingOpens, votingCloses } = proposalStage({ kind: 'ordinary', submitted }, submitted);
const effectiveAt = executionAt('ordinary', votingCloses);

function exampleAssembly() {
  const active = { member: true, adult: true, joinedAt: Date.UTC(2029, 0, 1),
    playDays: RULES.maturityPlayDays, lastActiveAt: votingOpens };
  // The new member, the member with six play days and the sleeping member
  // count for the initiative. None casts a ballot in these examples.
  const members = [
    ...Array.from({ length: 200 }, () => ({ ...active })),
    { ...active, joinedAt: Date.UTC(2030, 11, 31) },
    { ...active, playDays: active.playDays - 1 },
    { ...active, lastActiveAt: Date.UTC(2029, 11, 31) },
  ];
  const eligible = electorate(members, votingOpens);
  return Object.freeze({
    members: members.length, eligible, signatures: initiativeThreshold(members.length),
    quorum: Math.ceil(eligible * RULES.quorum.ordinary),
    opens: (votingOpens - submitted) / day,
    closes: (votingCloses - submitted) / day,
    effective: (effectiveAt - submitted) / day,
  });
}
const assembly = exampleAssembly();

/** @param {Scene} scene @param {() => number} [random] */
export function appealGame(scene, random = Math.random) {
  if (!scene.complete || scene.total !== 3 || scene.results.length !== 3) return null;
  const { board } = scene.world;
  const myths = ['House', 'Heart', 'Rocket'];
  const story = board.traits.findIndex(t => t.verdict === 'contested');
  if (board.id !== 'practice' || story < 0 || board.traits.length !== 3 ||
      new Set(board.traits.map(t => t.verdict)).size !== 3 ||
      board.traits.some((t, i) => t.type !== 'Myth' || t.value !== myths[i] || t.verdict !== scene.results[i].verdict)) return null;
  const before = rankOf(board);
  const ballots = [
    Object.freeze({ yes: 10, no: 9, abstain: 1 }),
    Object.freeze({ yes: 10, no: 10, abstain: 0 }),
    Object.freeze({ yes: 10, no: 9, abstain: 0 }),
  ];
  for (let i = ballots.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [ballots[i], ballots[j]] = [ballots[j], ballots[i]];
  }
  let round = 0, score = 0;
  /** @type {AppealOutcome | null} */
  let choice = null;
  /** @type {AppealOutcome | null} */
  let outcome = null;

  // Each alternative starts with the original jury record. An adopted
  // motion changes one fact after the wait. It never adds a new revision.
  /** @param {number} elapsedDays */
  function boardAt(elapsedDays) {
    if (outcome !== 'passes' || !Number.isSafeInteger(elapsedDays) || elapsedDays < assembly.effective) return board;
    const { type, value } = board.traits[story];
    return addTrait(board, { type, value, verdict: 'true', decidedAt: effectiveAt }, STARTING_TRAITS);
  }

  function read() {
    return { ...assembly, story, round, total: ballots.length, votes: ballots[round], choice, outcome, score,
      resultDay: outcome === 'passes' ? assembly.effective : assembly.closes,
      before, after: rankOf(boardAt(assembly.effective)) };
  }

  /** @param {number} from @param {AppealOutcome} prediction */
  function choose(from, prediction) {
    if (from !== round || outcome || !['passes', 'tie', 'turnout'].includes(prediction)) return false;
    choice = prediction;
    return true;
  }

  /** @param {number} from */
  function reveal(from) {
    if (from !== round || outcome || !choice) return false;
    const result = tally('ordinary', ballots[round], assembly.eligible);
    outcome = !result.quorumMet ? 'turnout' : result.passed ? 'passes' : 'tie';
    if (choice === outcome) score++;
    return true;
  }

  /** @param {number} from */
  function next(from) {
    if (from !== round || !outcome || round + 1 >= ballots.length) return false;
    round++;
    choice = null;
    outcome = null;
    return true;
  }

  return { read, choose, reveal, next, boardAt };
}
