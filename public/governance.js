// The DAO's rules, written once, so that the chain, the server and the browser all count the same way.
// docs/CHARTER.md says the same in plain words; when the two disagree, that is a bug in one of them.
//
// Three bodies, and nobody above them:
// - The Assembly: every DAO member, one member one vote. It votes on everything that is decided.
// - The Senate: one representative for each field of human life, elected by the Assembly for three years.
//   It proposes, deliberates and explains. It never blocks: what it does not like still goes to the vote.
// - The Founder: during the founding term (the first three years) he steers in the Senate's place; then he
//   hands the control seat over and keeps an honorary chair, with a voice and one vote, like every member.
// Nobody has a veto: not the Senate, not the Founder.
//
// Nothing here is sent anywhere or stored. Times are milliseconds since 1970 (UTC). Every function is pure.

const DAY = 86_400_000;

/**
 * @typedef {object} Seat
 * @property {string} key
 * @property {string} name
 * @property {string} [patron] the Greek figure who watches over the field, where one truly fits
 */
// One seat for each field of human life, one representative in each. 27 seats, as the European Commission has one
// member for each of the 27 member states. A field nobody stands for stays empty until someone does.
/** @type {readonly Seat[]} */
export const SEATS = Object.freeze([
  { key: 'mathematics', name: 'Mathematics' },
  { key: 'physics', name: 'Physics and astronomy', patron: 'Urania' },
  { key: 'chemistry', name: 'Chemistry and materials' },
  { key: 'life', name: 'Life sciences' },
  { key: 'earth', name: 'Earth, climate and environment', patron: 'Gaia' },
  { key: 'medicine', name: 'Medicine and health', patron: 'Asclepius' },
  { key: 'computing', name: 'Computing and artificial intelligence', patron: 'Talos' },
  { key: 'engineering', name: 'Engineering and technology', patron: 'Hephaestus' },
  { key: 'economics', name: 'Economics and work', patron: 'Plutus' },
  { key: 'law', name: 'Law and justice', patron: 'Themis' },
  { key: 'politics', name: 'Politics and public service', patron: 'Eunomia' },
  { key: 'mind', name: 'Psychology and the mind', patron: 'Psyche' },
  { key: 'society', name: 'Society and anthropology' },
  { key: 'education', name: 'Education and teaching' },
  { key: 'philosophy', name: 'Philosophy and ethics', patron: 'Athena' },
  { key: 'history', name: 'History and heritage', patron: 'Clio' },
  { key: 'languages', name: 'Languages and translation', patron: 'Hermes' },
  { key: 'beliefs', name: 'Faiths and beliefs' }, // no patron on purpose: this seat stands for every faith and for none
  { key: 'literature', name: 'Literature and poetry', patron: 'Calliope' },
  { key: 'visual', name: 'Visual arts' },
  { key: 'music', name: 'Music', patron: 'Euterpe' },
  { key: 'stage', name: 'Stage, film and dance', patron: 'Terpsichore' },
  { key: 'architecture', name: 'Architecture and design' },
  { key: 'games', name: 'Games and sport', patron: 'Nike' },
  { key: 'food', name: 'Food, farming and crafts', patron: 'Demeter' },
  { key: 'media', name: 'Journalism and media' },
  { key: 'future', name: 'Children and future generations' }, // held by an adult who speaks for those who cannot vote
]);

/** @typedef {'ordinary' | 'charter' | 'recall'} Majority */
/**
 * @typedef {object} Rules
 * @property {number} termYears
 * @property {number} termLimit consecutive terms one person may serve in the Senate
 * @property {number} nominationsOpenDays days before a term ends that nominations open
 * @property {number} nominationsCloseDays
 * @property {number} votingDays
 * @property {number} runoffDays
 * @property {number} endorsementsToStand
 * @property {number} initiativeShare share of members whose signatures put a members' initiative on the ballot
 * @property {number} initiativeMinimum
 * @property {number} opinionDays the Senate's time to deliberate and publish its opinion; then the vote opens anyway
 * @property {number} votingPeriodDays
 * @property {Record<Majority, number>} quorum share of all members who must take part (abstaining counts)
 * @property {Record<Majority, number>} majority share of yes among yes and no
 * @property {number} charterGapDays at least this long between the two votes on a change to the Charter
 * @property {number} byElectionDays a seat that falls empty with more time than this left gets a by-election
 * @property {number} censureElectionDays after the whole Senate is recalled, the new one is elected within this
 * @property {number} jurySize
 * @property {number} juryDays
 * @property {number} verdictShare share a verdict needs to be true or false; anything less is contested
 * @property {number} pauseDays the longest an emergency pause lasts unless the Assembly ratifies it
 * @property {number} ratifiedPauseDays the longest a ratified pause lasts before the Assembly must vote again
 * @property {number} pauseShare share of seated senators needed for an emergency pause
 * @property {{ perGeneration: number, true: number, contested: number, false: number }} rank
 * @property {number} maturityDays a new member's vote starts this many days after joining…
 * @property {number} maturityPlayDays …and after sharing games on this many different days (proof of game)
 * @property {number} sleepDays a member who neither voted nor played for this long sleeps: not counted for the quorum
 * @property {Record<Majority, number>} executionDelayDays days between counting a vote and carrying it out
 * @property {number} petitionAnswerDays the Senate answers a member's petition in public within this
 * @property {number} panelSize members drawn by lot to advise on a change to the Charter between its two votes
 */
/** @type {Readonly<Rules>} */
export const RULES = Object.freeze({
  termYears: 3,
  termLimit: 2,
  nominationsOpenDays: 120,
  nominationsCloseDays: 60,
  votingDays: 21,
  runoffDays: 7,
  endorsementsToStand: 10,
  initiativeShare: 0.01,
  initiativeMinimum: 10,
  opinionDays: 21,
  votingPeriodDays: 14,
  quorum: { ordinary: 0.10, charter: 0.20, recall: 0.20 },
  majority: { ordinary: 0.5, charter: 2 / 3, recall: 2 / 3 },
  charterGapDays: 30,
  byElectionDays: 180,
  censureElectionDays: 60,
  jurySize: 25,
  juryDays: 7,
  verdictShare: 0.6,
  pauseDays: 7,
  ratifiedPauseDays: 30,
  pauseShare: 2 / 3,
  rank: { perGeneration: 1, true: 10, contested: 5, false: 0 },
  maturityDays: 30,
  maturityPlayDays: 7,
  sleepDays: 365,
  executionDelayDays: { ordinary: 3, charter: 14, recall: 0 },
  petitionAnswerDays: 30,
  panelSize: 99,
});

/** @type {[number, number]} */
const JURY_SEATS = [9, 501];
/** @type {[number, number]} */
const JURY_SHARE = [0.55, 0.9];
/** @type {[number, number]} */
const INITIATIVE_SHARE = [0.001, 0.05];
/** @type {[number, number]} */
const INITIATIVE_MINIMUM = [1, 10000];

// Rules the Assembly may change by a vote, within these bounds: stricter by an ordinary vote, looser like the Charter. The bounds themselves are entrenched:
// no vote can make the Senate's term other than three years, let a minority pass a law, or a pause last for ever.
/** @type {Partial<Record<keyof Rules, [number, number]>>} */
const BOUNDS = {
  termLimit: [1, 3], nominationsOpenDays: [60, 240], nominationsCloseDays: [30, 120], votingDays: [7, 42], runoffDays: [3, 21],
  endorsementsToStand: [1, 1000], initiativeShare: INITIATIVE_SHARE, initiativeMinimum: INITIATIVE_MINIMUM, opinionDays: [7, 42],
  votingPeriodDays: [7, 42], charterGapDays: [30, 365], byElectionDays: [30, 365], censureElectionDays: [30, 90],
  jurySize: JURY_SEATS, juryDays: [3, 21], verdictShare: JURY_SHARE, pauseDays: [1, 7], ratifiedPauseDays: [7, 60], pauseShare: [0.6, 1],
  // newcomers can be asked to wait and play a little, never locked out: at most 90 days and 30 days of play
  maturityDays: [0, 90], maturityPlayDays: [0, 30], sleepDays: [180, 1095], petitionAnswerDays: [7, 60], panelSize: [25, 999],
};
/** @type {Record<Majority, { quorum: [number, number], majority: [number, number], executionDelayDays: [number, number] }>} */
const VOTE_BOUNDS = {
  ordinary: { quorum: [0.05, 0.5], majority: [0.5, 0.6], executionDelayDays: [1, 14] },
  charter: { quorum: [0.15, 0.6], majority: [2 / 3, 0.8], executionDelayDays: [7, 60] },
  recall: { quorum: [0.15, 0.6], majority: [2 / 3, 0.8], executionDelayDays: [0, 7] },
};
// Entrenched: never changed by any vote. They are the Charter's promises.
export const ENTRENCHED = Object.freeze(['termYears', 'one member one vote', 'no veto', 'one representative per seat',
  'the right to leave', 'no personal data on the chain', 'members are adults', 'democracy is free',
  'no coins for children, no sale, no pay for play', 'no senator runs a validator', 'contracts are uploaded only by vote']);

/**
 * A change to the rules, as a vote would make it (loosens() says which one it takes). Refuses anything entrenched or out of bounds.
 * @param {Readonly<Rules>} rules @param {Record<string, unknown>} changes @returns {Readonly<Rules>}
 */
export function changeRules(rules, changes) {
  /** @type {Rules} */
  const next = structuredClone(/** @type {Rules} */ (rules));
  for (const [key, value] of Object.entries(changes)) {
    if (key === 'termYears') throw new Error('The Senate’s term is three years. The Charter does not let a vote change it.');
    if (key === 'quorum' || key === 'majority' || key === 'executionDelayDays') {
      const kinds = /** @type {Record<string, unknown>} */ (value);
      for (const [kind, share] of Object.entries(kinds || {})) {
        const range = VOTE_BOUNDS[/** @type {Majority} */ (kind)]?.[key];
        if (!range || typeof share !== 'number' || !Number.isFinite(share) || share < range[0] || share > range[1]) throw new Error(`${key} for ${kind} must be between ${range?.[0]} and ${range?.[1]}.`);
        next[key][/** @type {Majority} */ (kind)] = share;
      }
      continue;
    }
    if (key === 'rank') {
      const r = /** @type {Record<string, unknown>} */ (value);
      for (const [part, n] of Object.entries(r || {})) {
        if (!(part in next.rank) || typeof n !== 'number' || n < 0 || n > 1000) throw new Error(`rank.${part} must be a number from 0 to 1000.`);
        next.rank[/** @type {keyof Rules['rank']} */ (part)] = n;
      }
      continue;
    }
    const range = BOUNDS[/** @type {keyof Rules} */ (key)];
    if (!range) throw new Error(`"${key}" is not a rule a vote can change.`);
    if ((key === 'jurySize' || key === 'initiativeMinimum') && !Number.isInteger(value)) throw new Error(key + ' must be a whole number.');
    if (typeof value !== 'number' || !Number.isFinite(value) || value < range[0] || value > range[1]) throw new Error(`${key} must be between ${range[0]} and ${range[1]}.`);
    /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (next))[key] = value;
  }
  if (next.nominationsCloseDays >= next.nominationsOpenDays) throw new Error('Nominations must close after they open.');
  if (next.nominationsCloseDays < next.votingDays + next.runoffDays + 7) throw new Error('Nominations must close early enough for the vote, a runoff and a week to hand over.');
  return Object.freeze(next);
}

/**
 * Does a change of the rules loosen what protects the members? Then it is decided like a change to the Charter: two
 * votes, two thirds each time. A stricter rule stays an ordinary decision. The new rules are compared with the ones in
 * force, and the first thing that would give way is named. contracts/dao-common/src/guard.rs is the same list.
 * @param {Readonly<Rules>} next @param {Readonly<Rules>} [now] @returns {string | null}
 */
export function loosens(next, now = RULES) {
  /** @param {'quorum' | 'majority' | 'executionDelayDays'} key */
  const lower = (key) => /** @type {Majority[]} */ (['ordinary', 'charter', 'recall']).some((k) => next[key][k] < now[key][k]);
  /** @param {(keyof Rules)[]} keys */
  const less = (...keys) => keys.some((k) => next[k] < now[k]);
  /** @param {(keyof Rules)[]} keys */
  const more = (...keys) => keys.some((k) => next[k] > now[k]);
  /** @type {[boolean, string][]} */
  const checks = [
    [less('opinionDays'), 'less time to discuss a proposal'],
    [less('votingPeriodDays'), 'less time to vote'],
    [less('charterGapDays'), 'less time between the two votes on the Charter'],
    [lower('quorum'), 'a decision by fewer members'],
    [lower('majority'), 'a decision by a smaller majority'],
    [lower('executionDelayDays'), 'a shorter wait before a decision is carried out'],
    [more('initiativeShare', 'initiativeMinimum'), 'more signatures for a members’ initiative'],
    [less('jurySize'), 'smaller juries'],
    [less('juryDays'), 'less time for a jury'],
    [less('verdictShare'), 'a verdict by fewer jurors'],
    [less('panelSize'), 'a smaller citizens’ panel'],
    [next.nominationsOpenDays - next.nominationsCloseDays < now.nominationsOpenDays - now.nominationsCloseDays, 'less time to stand for the Senate'],
    [less('votingDays', 'runoffDays'), 'less time to elect the Senate'],
    [more('endorsementsToStand'), 'more signatures to stand for the Senate'],
    [more('termLimit'), 'more terms in a row for a senator'],
    [more('byElectionDays', 'censureElectionDays'), 'longer empty seats in the Senate'],
    [more('petitionAnswerDays'), 'a later answer to a petition'],
    [less('pauseShare'), 'an emergency pause by fewer senators'],
    [more('pauseDays', 'ratifiedPauseDays'), 'a longer emergency pause'],
    [less('maturityDays', 'maturityPlayDays'), 'a shorter wait before a new member votes'],
    [less('sleepDays'), 'members who stop being counted sooner'],
  ];
  return checks.find(([looser]) => looser)?.[1] ?? null;
}

// ---------- What no vote and no key can do alone ----------

/** No vote ends a membership. The game's server may give notice to a member it added: seven days to say "I stay". */
export const NOTICE_DAYS = 7;
/** Notices the server may give in a day: 1% of the members, at least one. @param {number} members */
export const noticesADay = (members) => Math.max(1, Math.floor(members / 100));
/** More members than this at once join by the Charter's majority. */
export const JOIN_TOGETHER = 50;
/** New code that a jury finds urgent is voted once, for this long, by the Charter's quorum and majority. */
export const URGENT_VOTING_DAYS = 7;

/** @param {number} ms @param {number} years */
const addYears = (ms, years) => { const d = new Date(ms); d.setUTCFullYear(d.getUTCFullYear() + years); return d.getTime(); };

/**
 * Which term a moment falls in. Term 0 is the founding term, when the Founder steers; terms 1, 2, … are the
 * elected Senates. Each lasts exactly three years from the genesis date.
 * @param {number} genesis @param {number} at @param {Readonly<Rules>} [rules]
 * @returns {{ term: number, start: number, end: number, founding: boolean }}
 */
export function termOf(genesis, at, rules = RULES) {
  if (at < genesis) throw new Error('Before the genesis there is no DAO.');
  let term = Math.floor((new Date(at).getUTCFullYear() - new Date(genesis).getUTCFullYear()) / rules.termYears);
  while (addYears(genesis, (term + 1) * rules.termYears) <= at) term++;
  while (term > 0 && addYears(genesis, term * rules.termYears) > at) term--;
  return { term, start: addYears(genesis, term * rules.termYears), end: addYears(genesis, (term + 1) * rules.termYears), founding: term === 0 };
}

/** The moment the Founder hands the control seat to the first elected Senate. @param {number} genesis @param {Readonly<Rules>} [rules] */
export const handoverAt = (genesis, rules = RULES) => addYears(genesis, rules.termYears);

/**
 * What the Founder may do at a moment. In the founding term he steers in the Senate's place: he proposes, publishes
 * the opinion, may call an emergency pause, and holds the contract's admin key, which he must use only to carry out
 * what the Assembly decided. After the handover the key belongs to the DAO's own contract, and he is a member with
 * an honorary chair: a voice in the Senate, one vote like everyone, no veto, ever.
 * @param {number} genesis @param {number} at @param {Readonly<Rules>} [rules]
 */
export function founderRole(genesis, at, rules = RULES) {
  const founding = at < handoverAt(genesis, rules);
  return Object.freeze({
    founding,
    holdsAdminKey: founding,
    stewardsSenate: founding,
    honoraryChair: !founding,
    votes: 1,
    veto: false,
  });
}

/**
 * The election that seats a Senate on `seatedAt` (the end of the term before).
 * @param {number} seatedAt @param {Readonly<Rules>} [rules]
 */
export function electionCalendar(seatedAt, rules = RULES) {
  const nominationsOpen = seatedAt - rules.nominationsOpenDays * DAY;
  const nominationsClose = seatedAt - rules.nominationsCloseDays * DAY;
  const votingClose = nominationsClose + rules.votingDays * DAY;
  return { nominationsOpen, nominationsClose, votingOpen: nominationsClose, votingClose, runoffClose: votingClose + rules.runoffDays * DAY, seated: seatedAt };
}

/**
 * May this member stand for a seat? Every adult member may, the Founder too after the founding term.
 * @param {{ member: boolean, adult: boolean, endorsements: number, consecutiveTerms: number, standingElsewhere: boolean }} who
 * @param {Readonly<Rules>} [rules]
 * @returns {{ ok: boolean, why?: string }}
 */
export function mayStand(who, rules = RULES) {
  if (!who.member) return { ok: false, why: 'Only members of the DAO can stand.' };
  if (!who.adult) return { ok: false, why: 'Members are adults; so are senators.' };
  if (who.standingElsewhere) return { ok: false, why: 'One person, one seat.' };
  if (who.consecutiveTerms >= rules.termLimit) return { ok: false, why: `No more than ${rules.termLimit} terms in a row.` };
  if (who.endorsements < rules.endorsementsToStand) return { ok: false, why: `${rules.endorsementsToStand} members must endorse a candidate.` };
  return { ok: true };
}

/** Charter II measures signatures against all members when the initiative opens.
 * The electorate for the later vote can be smaller.
 * @param {number} members @param {Readonly<Rules>} [rules] */
export function initiativeThreshold(members, rules = RULES) {
  if (!Number.isSafeInteger(members) || members < 0) throw new Error('Members must be a nonnegative safe whole number.');
  const minimum = rules.initiativeMinimum;
  if (!Number.isInteger(minimum) || minimum < INITIATIVE_MINIMUM[0] || minimum > INITIATIVE_MINIMUM[1]) {
    throw new Error('Invalid initiative minimum.');
  }
  return Math.max(minimum, ballotsNeeded(members, rules.initiativeShare, INITIATIVE_SHARE));
}

/**
 * May this member vote yet? Proof of game: a new member's vote starts once they have been a member for 30 days
 * and have shared games on 7 different days. It makes a crowd of fake members slow and costly to build, and it
 * can never lock anyone out for long: the Charter caps the wait.
 * @param {{ member: boolean, adult: boolean, joinedAt: number, playDays: number }} who @param {number} now
 * @param {Readonly<Rules>} [rules] @returns {{ ok: boolean, why?: string }}
 */
export function mayVote(who, now, rules = RULES) {
  if (!who.member) return { ok: false, why: 'Only members of the DAO vote.' };
  if (!who.adult) return { ok: false, why: 'Members are adults.' };
  const waited = Math.floor((now - who.joinedAt) / DAY);
  if (waited < rules.maturityDays) return { ok: false, why: `A new member's vote starts after ${rules.maturityDays} days: ${rules.maturityDays - waited} to go.` };
  if (who.playDays < rules.maturityPlayDays) return { ok: false, why: `A new member's vote starts after playing on ${rules.maturityPlayDays} different days: ${rules.maturityPlayDays - who.playDays} to go.` };
  return { ok: true };
}

/**
 * Does a member count towards the quorum? A member who has neither voted nor played for a year is asleep: they
 * keep every right and wake the moment they vote or play, but a vote does not fail because of those who left
 * without saying so.
 * @param {number} lastActiveAt @param {number} now @param {Readonly<Rules>} [rules]
 */
export const isAwake = (lastActiveAt, now, rules = RULES) => now - lastActiveAt < rules.sleepDays * DAY;

/**
 * The number a quorum is measured against: members who may vote and are awake.
 * @param {{ member: boolean, adult: boolean, joinedAt: number, playDays: number, lastActiveAt: number }[]} members
 * @param {number} now @param {Readonly<Rules>} [rules]
 */
export const electorate = (members, now, rules = RULES) => members.filter((m) => mayVote(m, now, rules).ok && isAwake(m.lastActiveAt, now, rules)).length;

/** When the Senate's public answer to a member's petition is due. @param {number} submitted @param {Readonly<Rules>} [rules] */
export const petitionDue = (submitted, rules = RULES) => submitted + rules.petitionAnswerDays * DAY;

// What a proposal decides, and which majority it needs.
/** @typedef {'ordinary' | 'rules' | 'trait-type' | 'continuation' | 'charter' | 'dissolution' | 'recall' | 'censure' | 'discharge'} ProposalKind */
/** @type {Record<ProposalKind, Majority>} */
export const MAJORITY_OF = Object.freeze({
  ordinary: 'ordinary', rules: 'ordinary', 'trait-type': 'ordinary', continuation: 'ordinary', discharge: 'ordinary',
  charter: 'charter', dissolution: 'charter',
  recall: 'recall', censure: 'recall',
});

/**
 * Where a proposal stands. The Senate's opinion is published and shown with the ballot, but it never stops the
 * vote: when the deliberation time is over, the vote opens, opinion or not. That is what "no veto" means in time.
 * The rules are the ones in force when its deliberation began. A later change of the rules counts for later proposals.
 * @param {{ kind: ProposalKind, submitted: number }} proposal @param {number} now @param {Readonly<Rules>} [rules]
 * @returns {{ stage: 'deliberation' | 'voting' | 'counted', votingOpens: number, votingCloses: number }}
 */
export function proposalStage(proposal, now, rules = RULES) {
  if (!(proposal.kind in MAJORITY_OF)) throw new Error(`Unknown kind of proposal: ${proposal.kind}`);
  const votingOpens = proposal.submitted + rules.opinionDays * DAY;
  const votingCloses = votingOpens + rules.votingPeriodDays * DAY;
  return { stage: now < votingOpens ? 'deliberation' : now < votingCloses ? 'voting' : 'counted', votingOpens, votingCloses };
}

/**
 * When an adopted decision is carried out. The wait is there so that a mistake, or a vote captured by fake
 * members, can still be taken to a review jury before anything moves. Recalls take effect at once.
 * @param {ProposalKind} kind @param {number} countedAt @param {Readonly<Rules>} [rules]
 */
export function executionAt(kind, countedAt, rules = RULES) {
  const need = MAJORITY_OF[kind];
  if (!need) throw new Error(`Unknown kind of proposal: ${kind}`);
  return countedAt + rules.executionDelayDays[need] * DAY;
}

/**
 * How many whole ballots meet a share? The Charter's two thirds is a fraction.
 * Other approved shares are decimals between 0.001 and 0.9. Count them as written
 * so, for example, 14% of 100 cannot round up to a requirement of 15.
 * @param {number} total @param {number} share @param {[number, number]} bounds @param {boolean} [strict]
 */
function ballotsNeeded(total, share, bounds, strict = false) {
  if (!Number.isFinite(share) || share < bounds[0] || share > bounds[1]) throw new Error('Voting share outside the approved bounds.');
  const decimals = String(share).split('.')[1];
  const [numerator, denominator] = share === 2 / 3
    ? [2n, 3n] : [BigInt(decimals), 10n ** BigInt(decimals.length)];
  const scaled = BigInt(total) * numerator;
  // Ordinary decisions need more than the given share. All other cutoffs include equality.
  return Number(strict ? scaled / denominator + 1n : (scaled + denominator - 1n) / denominator);
}

/**
 * Counts a vote of the Assembly. Every member's ballot weighs one, the Founder's and the senators' too.
 * Abstaining counts towards the quorum, not towards the majority.
 * @param {ProposalKind} kind @param {{ yes: number, no: number, abstain?: number }} votes @param {number} members
 * @param {Readonly<Rules>} [rules]
 * @returns {{ passed: boolean, turnout: number, quorumMet: boolean, yesShare: number, why: string }}
 */
export function tally(kind, votes, members, rules = RULES) {
  const need = MAJORITY_OF[kind];
  if (!need) throw new Error(`Unknown kind of proposal: ${kind}`);
  const { yes, no, abstain = 0 } = votes;
  for (const n of [yes, no, abstain, members]) if (!Number.isSafeInteger(n) || n < 0) throw new Error('Votes and members must be safe whole numbers.');
  const decisive = yes + no;
  const ballots = decisive + abstain;
  if (ballots > members) throw new Error('More ballots than members.');
  const minimum = ballotsNeeded(members, rules.quorum[need], VOTE_BOUNDS[need].quorum);
  const support = ballotsNeeded(decisive, rules.majority[need], VOTE_BOUNDS[need].majority, need === 'ordinary');
  const quorumMet = members > 0 && ballots >= minimum;
  const passed = quorumMet && decisive > 0 && yes >= support;
  // Ratios remain available for display. Only counts decide the result.
  const turnout = members ? ballots / members : 0;
  const yesShare = decisive ? yes / decisive : 0;
  let why = 'Adopted.';
  if (!members) why = 'No eligible members.';
  else if (!quorumMet) {
    const count = members === 1 ? 'The only eligible member did not vote.' : `${ballots} of ${members} eligible members voted.`;
    why = `${count} Quorum required ${minimum} ${minimum === 1 ? 'ballot' : 'ballots'}.`;
  } else if (!decisive) why = 'No yes or no votes.';
  else if (!passed) {
    why = decisive === 1 ? 'The only decisive ballot was no. The motion needed 1 yes vote.'
      : `${yes} of ${decisive} decisive ballots were yes. The motion needed ${support}.`;
  }
  return { passed, turnout, quorumMet, yesShare, why };
}

/**
 * A change to the Charter (or the end of the DAO) needs the same two-thirds twice, at least 30 days apart, so that
 * nobody can change the foundations in one heated week.
 * @param {{ at: number, votes: { yes: number, no: number, abstain?: number }, members: number }} first
 * @param {{ at: number, votes: { yes: number, no: number, abstain?: number }, members: number }} second
 * @param {'charter' | 'dissolution'} [kind] @param {Readonly<Rules>} [rules]
 */
export function charterAdopted(first, second, kind = 'charter', rules = RULES) {
  if (second.at - first.at < rules.charterGapDays * DAY) return { passed: false, why: `The second vote must come at least ${rules.charterGapDays} days after the first.` };
  const a = tally(kind, first.votes, first.members, rules), b = tally(kind, second.votes, second.members, rules);
  if (!a.passed) return { passed: false, why: `First vote: ${a.why}` };
  if (!b.passed) return { passed: false, why: `Second vote: ${b.why}` };
  return { passed: true, why: 'Adopted twice.' };
}

// A fixed, public way to draw lots: everyone can redo it. The seed must be public randomness that nobody knew when
// the names were fixed (for example a beacon round or a block hash announced in advance).
/** @param {string} text */
function fnv(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
/** @param {string[]} names @param {string} seed @returns {string[]} the names in the order the lot put them */
export function byLot(names, seed) {
  if (!seed) throw new Error('Drawing lots needs a public seed.');
  return [...new Set(names)].map((n) => ({ n, k: fnv(`${seed}:${n}`), t: fnv(`${n}:${seed}`) })).sort((a, b) => a.k - b.k || a.t - b.t || (a.n < b.n ? -1 : 1)).map((x) => x.n);
}

/**
 * Counts one seat's election. Approval voting: each ballot approves any number of the seat's candidates. A
 * candidate approved on more than half of the ballots, and ahead of everyone, wins. Otherwise the two with most
 * approvals meet in a runoff. Ties are broken by lot.
 * @param {string[]} candidates @param {string[][]} ballots @param {string} seed
 * @returns {{ winner: string | null, runoff: string[] | null, approvals: Record<string, number> }}
 */
export function countSeat(candidates, ballots, seed) {
  /** @type {Record<string, number>} */
  const approvals = Object.fromEntries(candidates.map((c) => [c, 0]));
  for (const ballot of ballots) for (const c of new Set(ballot)) if (c in approvals) approvals[c]++;
  if (!candidates.length) return { winner: null, runoff: null, approvals };
  if (candidates.length === 1) return approvals[candidates[0]] * 2 > ballots.length ? { winner: candidates[0], runoff: null, approvals } : { winner: null, runoff: null, approvals };
  const lot = byLot(candidates, seed);
  const order = [...candidates].sort((a, b) => approvals[b] - approvals[a] || lot.indexOf(a) - lot.indexOf(b));
  const [first, second] = order;
  if (approvals[first] * 2 > ballots.length && approvals[first] > approvals[second]) return { winner: first, runoff: null, approvals };
  return { winner: null, runoff: [first, second], approvals };
}

/**
 * Counts a runoff: one choice per ballot, more votes wins, an exact tie is drawn by lot.
 * @param {[string, string]} pair @param {string[]} choices @param {string} seed
 */
export function countRunoff(pair, choices, seed) {
  const a = choices.filter((c) => c === pair[0]).length, b = choices.filter((c) => c === pair[1]).length;
  return a > b ? pair[0] : b > a ? pair[1] : byLot([...pair], seed)[0];
}

/** Does an empty seat get a by-election, or stay empty until the next Senate? @param {number} vacatedAt @param {number} termEnd @param {Readonly<Rules>} [rules] */
export const byElectionNeeded = (vacatedAt, termEnd, rules = RULES) => termEnd - vacatedAt > rules.byElectionDays * DAY;

/**
 * Is an emergency pause in force? Two thirds of the seated senators (the Founder alone in the founding term) may
 * pause the game's writes to the chain for at most 7 days, to stop an attack. Only the Assembly can make it longer,
 * and never for ever. A pause never touches voting, counting, elections or a member's right to leave.
 * @param {{ start: number, for: number, seated: number, ratifiedAt?: number | null, lifted?: boolean }} pause
 * @param {number} now @param {Readonly<Rules>} [rules]
 */
export function pauseInForce(pause, now, rules = RULES) {
  if (pause.lifted || now < pause.start) return false;
  if (pause.seated < 1 || pause.for / pause.seated < rules.pauseShare - 1e-12) return false;
  if (pause.ratifiedAt != null) return now < pause.ratifiedAt + rules.ratifiedPauseDays * DAY;
  return now < pause.start + rules.pauseDays * DAY;
}
/** After a pause has ended, 30 days pass before the next one. Only the Assembly can vote one sooner. */
export const PAUSE_REST_DAYS = 30;
/** @param {number | null} lastEnded @param {number} now */
export const mayPause = (lastEnded, now) => lastEnded === null || now >= lastEnded + PAUSE_REST_DAYS * DAY;
/** @param {string} action */
export const pauseCovers = (action) => !['vote', 'count', 'election', 'leave', 'lift-pause'].includes(action);

/**
 * Does a proposal break one of the Charter's entrenched promises? Not the Senate and not the Founder decide that,
 * but a jury drawn by lot, as Athens judged. True: it is not put to a vote. Contested: it may go to the vote, but
 * only as a change to the Charter (two thirds, twice). False: it goes to the vote as proposed.
 * @param {Verdict} verdict @param {ProposalKind} kind
 * @returns {{ ballot: boolean, kind: ProposalKind }}
 */
export function reviewOutcome(verdict, kind) {
  if (verdict === 'true') return { ballot: false, kind };
  if (verdict === 'contested') return { ballot: true, kind: MAJORITY_OF[kind] === 'ordinary' ? 'charter' : kind };
  return { ballot: true, kind };
}

// ---------- Worlds as NFTs, growing with the metadata the DAO decides ----------

/** @typedef {'true' | 'false' | 'contested'} Verdict */
/**
 * @typedef {object} Revision
 * @property {string} proof the game's fingerprint (server/dao.js gameProof), never anything personal
 * @property {string | null} prev the proof of the revision before, so the history is a chain nobody can reorder
 * @property {number} generations how far the world has lived, in total
 * @property {number} at
 */
/** @typedef {{ type: string, value: string, verdict: Verdict, decidedAt: number }} Trait */
/** @typedef {{ id: string, revisions: readonly Revision[], traits: readonly Trait[] }} Board */

// The kinds of facts a world can carry. The Founder proposes these at genesis; the Assembly's first vote confirms or
// changes them, and every new kind is a 'trait-type' proposal.
export const STARTING_TRAITS = Object.freeze(['Pattern', 'Myth', 'Epoch']);

/**
 * A new board: one NFT, minted once, when its first game is shared.
 * @param {{ id: string, proof: string, generations: number, at: number }} first @returns {Board}
 */
export function newBoard({ id, proof, generations, at }) {
  if (!id || !proof) throw new Error('A board needs an id and its first game’s proof.');
  if (!Number.isInteger(generations) || generations < 0) throw new Error('Generations are a whole number.');
  return Object.freeze({ id, revisions: Object.freeze([Object.freeze({ proof, prev: null, generations, at })]), traits: Object.freeze([]) });
}

/**
 * The world lived on: a new revision of the same NFT, never a new token. It must follow the last revision,
 * live longer, and come later. The old revisions stay, so the board's whole life can be checked.
 * @param {Board} board @param {{ proof: string, prev: string, generations: number, at: number }} next @returns {Board}
 */
export function growBoard(board, next) {
  const last = board.revisions[board.revisions.length - 1];
  if (next.prev !== last.proof) throw new Error('A revision must follow the last one.');
  if (board.revisions.some((r) => r.proof === next.proof)) throw new Error('This game is already in the board’s history.');
  if (!Number.isInteger(next.generations) || next.generations <= last.generations) throw new Error('A world only grows: more generations than before.');
  if (next.at < last.at) throw new Error('A revision cannot come before the one it follows.');
  return Object.freeze({ ...board, revisions: Object.freeze([...board.revisions, Object.freeze({ ...next })]) });
}

/**
 * The jury that decides a trait: members drawn by lot, as Athens chose its council. Any member can take the
 * verdict to the whole Assembly with a members' initiative.
 * @param {string[]} members @param {string} seed @param {Readonly<Rules>} [rules]
 */
export const drawJury = (members, seed, rules = RULES) => byLot(members, seed).slice(0, rules.jurySize);

/**
 * The citizens' panel: 99 members drawn by lot who study a change to the Charter between its two votes and
 * publish what they recommend, as the European Union's citizens' panels do. They advise; the Assembly decides.
 * @param {string[]} members @param {string} seed @param {Readonly<Rules>} [rules]
 */
export const drawPanel = (members, seed, rules = RULES) => byLot(members, `panel:${seed}`).slice(0, rules.panelSize);

/**
 * The Lantern: one member drawn by lot writes the best case against a proposal. The proposer and those who give the
 * official opinion are not drawn. It stops nothing, so there may be nobody.
 * @param {string[]} members @param {string} seed @param {string[]} except the proposer, and the Founder or the senators
 * @returns {string | null}
 */
export const drawLantern = (members, seed, except) => byLot(members.filter((m) => !except.includes(m)), `lantern:${seed}`)[0] ?? null;

/** Charter VIII counts the entire jury. Missing replies never lower the bar.
 * @param {Readonly<Rules>} [rules] */
export function juryThreshold(rules = RULES) {
  const { jurySize, verdictShare } = rules;
  if (!Number.isInteger(jurySize) || jurySize < JURY_SEATS[0] || jurySize > JURY_SEATS[1]) throw new Error('Invalid jury size.');
  return ballotsNeeded(jurySize, verdictShare, JURY_SHARE);
}

/**
 * The jurors seal their answers first and open them in the last days, so nobody answers to follow the others.
 * @param {number} [days] the whole time of a jury @returns {number} how many of them are for opening
 */
export const juryOpeningDays = (days = RULES.juryDays) => Math.max(1, Math.floor((days * 3) / 7));

/**
 * Was the jury heard? More than half of its seats have to answer. If not, its silence is no answer: a second jury is
 * drawn, and if that one is silent too, the case ends without a verdict and what it held goes on.
 * @param {{ true: number, false: number, between?: number }} votes @param {Readonly<Rules>} [rules]
 */
export const juryHeard = ({ true: yes, false: no, between = 0 }, rules = RULES) => (yes + no + between) * 2 > rules.jurySize;

/**
 * Count a jury at the end of deliberation. A contested verdict is valid.
 * @param {{ true: number, false: number, between?: number }} votes @param {Readonly<Rules>} [rules] @returns {Verdict}
 */
export function verdictOf({ true: yes, false: no, between = 0 }, rules = RULES) {
  const threshold = juryThreshold(rules);
  if (![yes, no, between].every(n => Number.isSafeInteger(n) && n >= 0)) throw new Error('Jury counts must be whole and nonnegative.');
  if (yes + no + between > rules.jurySize) throw new Error('More answers than jurors.');
  if (yes >= threshold) return 'true';
  if (no >= threshold) return 'false';
  return 'contested';
}

/**
 * Adds a decided trait to a board. Only kinds the DAO approved; traits are never removed. A later verdict on the
 * same fact (after an appeal) is added on top, and the latest one counts.
 * @param {Board} board @param {Trait} trait @param {readonly string[]} vocabulary @returns {Board}
 */
export function addTrait(board, trait, vocabulary) {
  if (!vocabulary.includes(trait.type)) throw new Error(`"${trait.type}" is not a kind of fact the DAO has approved.`);
  if (!['true', 'false', 'contested'].includes(trait.verdict)) throw new Error('A verdict is true, false or contested.');
  const value = String(trait.value || '').trim();
  if (!value || value.length > 80) throw new Error('A trait has a short value, at most 80 letters.');
  return Object.freeze({ ...board, traits: Object.freeze([...board.traits, Object.freeze({ ...trait, value })]) });
}

/**
 * A board's rank: the longer the world has lived and the more facts the DAO has found true about it, the higher.
 * A rank is an honour, not money: it pays nothing and promises nothing.
 * @param {Board} board @param {Readonly<Rules>} [rules]
 */
export function rankOf(board, rules = RULES) {
  const last = board.revisions[board.revisions.length - 1];
  /** @type {Map<string, Verdict>} */
  const latest = new Map();
  for (const t of board.traits) latest.set(`${t.type}\u0000${t.value}`, t.verdict);
  let score = last.generations * rules.rank.perGeneration;
  for (const v of latest.values()) score += rules.rank[v];
  return score;
}

/**
 * The NFT's metadata as a marketplace reads it: the newest revision and the decided traits, each with its verdict.
 * @param {Board} board @param {Readonly<Rules>} [rules]
 */
export function boardMetadata(board, rules = RULES) {
  const last = board.revisions[board.revisions.length - 1];
  /** @type {Map<string, Trait>} */
  const latest = new Map();
  for (const t of board.traits) latest.set(`${t.type}\u0000${t.value}`, t);
  return {
    name: `World ${board.id}`,
    description: 'A world of the Game of Life that grows each time it is played on. Its facts are decided by the DAO: true, false, or in between.',
    attributes: [
      { trait_type: 'Generations', value: last.generations },
      { trait_type: 'Revisions', value: board.revisions.length },
      { trait_type: 'Rank', value: rankOf(board, rules) },
      ...[...latest.values()].map((t) => ({ trait_type: t.type, value: t.value, verdict: t.verdict })),
    ],
    history: board.revisions.map((r) => r.proof),
  };
}
