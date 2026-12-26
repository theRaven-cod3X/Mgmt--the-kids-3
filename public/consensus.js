// The validators, and the three proofs that keep the chain honest. docs/CHARTER.md (Part X) says the same in plain
// words; docs/CHAIN.md says how it sits on the Cosmos SDK.
//
// Each proof answers a different question, and none of them can do another's job:
// - Proof of stake: who loses something if they cheat? Validators bond dukáty; the chain takes some away from a
//   validator who signs two different blocks or stays away. This is the standard Cosmos staking, unchanged.
// - Proof of NFT: who may be a validator at all? Only the holder of a licence: an NFT the Assembly grants by vote,
//   that cannot be sold or passed on, and that the Assembly can take back. Buying coins is never enough.
// - Proof of game: what does the chain check, and who is a real member? Every validator replays every shared game
//   by Conway's rules before the chain accepts it, so a false result can never enter a block. And a validator's
//   operator, like every voter, has to be a member who really plays (mayVote in governance.js).
//
// What the mix must never do: let playing games raise a validator's weight or pay anyone. Games can be played by
// a machine a million times; weight has to rest on what can be taken away (stake) and on what the Assembly gave
// (the licence). Nothing here is sent anywhere or stored. Amounts are BigInt micro-dukáty.
import { N, CAP, MAX_LEVEL, sizes, place, placeContinued, createWorld, fromDigits } from './life.js';

const ONE = 1_000_000n;

export const PROOFS = Object.freeze([
  Object.freeze({ proof: 'stake', asks: 'Who loses something if they cheat?', answer: 'Validators bond dukáty, and the chain takes some away for cheating or staying away.' }),
  Object.freeze({ proof: 'nft', asks: 'Who may be a validator at all?', answer: 'The holder of a licence the Assembly granted by vote. It cannot be bought, sold or passed on.' }),
  Object.freeze({ proof: 'game', asks: 'What does the chain check, and who is a real member?', answer: 'Every validator replays every shared game. Operators and voters are members who really play.' }),
]);

/**
 * @typedef {object} Keeping
 * @property {number} minValidators below this the chain is a devnet: it runs, but one failure stops it
 * @property {number} maxValidators
 * @property {bigint} selfBond what every validator bonds of its own
 * @property {number} slashDoubleSign in basis points (1/100 of a percent) of the validator's stake
 * @property {readonly number[]} slashDowntime for the first long absence in a year, the second, and each one after it
 * @property {number} maxCommission the most a validator keeps of its delegators' rewards
 * @property {number} jailsBeforeRecall this many times jailed for staying away in a year puts a recall to the vote
 * @property {number} blockWork how much replaying fits in one block, in cell-steps
 */
/** @type {Readonly<Keeping>} */
export const KEEPING = Object.freeze({
  minValidators: 4,
  maxValidators: 99,
  selfBond: 1_000n * ONE,
  slashDoubleSign: 500, // 5%, as on the Cosmos Hub
  slashDowntime: Object.freeze([10, 100, 500]), // 0.1%, 1%, then 5% (tools/dukat-chain/dukat/ground.go)
  maxCommission: 0.1,
  jailsBeforeRecall: 3,
  blockWork: 100_000_000,
});
/** @type {Partial<Record<keyof Keeping, [number, number]>>} */
const KEEPING_BOUNDS = { maxValidators: [4, 300], slashDoubleSign: [100, 2000], maxCommission: [0, 0.2], jailsBeforeRecall: [1, 12], blockWork: [10_000_000, 1_000_000_000] };

/** A change by an ordinary vote, within bounds. Four validators is the floor no vote can lower. @param {Readonly<Keeping>} rules @param {Record<string, unknown>} changes @returns {Readonly<Keeping>} */
export function changeKeeping(rules, changes) {
  const next = { ...rules };
  for (const [key, value] of Object.entries(changes)) {
    if (key === 'minValidators') throw new Error('Four validators is the least that survives one failure. No vote lowers it.');
    if (key === 'selfBond') {
      if (typeof value !== 'bigint' || value < ONE || value > 1_000_000n * ONE) throw new Error('selfBond must be between 1 and 1,000,000 dukáty.');
      next.selfBond = value;
      continue;
    }
    const range = KEEPING_BOUNDS[/** @type {keyof Keeping} */ (key)];
    if (!range) throw new Error(`"${key}" is not a rule a vote can change.`);
    if (typeof value !== 'number' || !Number.isFinite(value) || value < range[0] || value > range[1]) throw new Error(`${key} must be between ${range[0]} and ${range[1]}.`);
    /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (next))[key] = value;
  }
  return Object.freeze(next);
}

// ---------- Proof of stake: the standard rules of a Cosmos chain ----------

/** How many validators may fail or lie at once without the chain stopping or forking. @param {number} validators */
export const faultsTolerated = (validators) => (validators < 1 ? 0 : Math.floor((validators - 1) / 3));
/** A block is final when more than two thirds of the stake signed it. @param {bigint} signed @param {bigint} total */
export const canFinalize = (signed, total) => total > 0n && signed * 3n > total * 2n;
/** One node is a devnet: fine for building, not a network anyone should rely on. @param {number} validators @param {Readonly<Keeping>} [rules] */
export const networkKind = (validators, rules = KEEPING) => (validators < 1 ? 'none' : validators < rules.minValidators ? 'devnet' : 'network');

/**
 * What the Assembly delegates from the treasury to keep the chain secure, in equal parts, so every validator weighs the same to begin with.
 * @param {bigint} pool @param {string[]} operators @returns {{ each: bigint, left: bigint, stakes: Record<string, bigint> }}
 */
export function equalDelegation(pool, operators) {
  const names = [...new Set(operators)];
  if (!names.length) return { each: 0n, left: pool, stakes: {} };
  const each = pool / BigInt(names.length);
  return { each, left: pool - each * BigInt(names.length), stakes: Object.fromEntries(names.map((n) => [n, each])) };
}

/**
 * Validators who weigh too much: a third of all stake or more (enough to stop the chain alone), or more than
 * twice an equal share. On a devnet (fewer than four validators) there is nothing to balance yet.
 * @param {Record<string, bigint>} stakes @param {Readonly<Keeping>} [rules] @returns {string[]}
 */
export function overCap(stakes, rules = KEEPING) {
  const names = Object.keys(stakes), n = BigInt(names.length);
  if (names.length < rules.minValidators) return [];
  const total = names.reduce((s, k) => s + stakes[k], 0n);
  return names.filter((k) => stakes[k] * 3n >= total || stakes[k] * n > total * 2n);
}

/**
 * May this delegation go through? Not if it would lift the validator over the cap: stake spreads out instead.
 * And never from the team's locked pool: Cosmos vesting accounts may delegate even coins that are still locked,
 * and 20% of the supply on one validator would break the cap on day one. The chain's
 * delegation check refuses those addresses (Claude's DAO audit, D7).
 * @param {Record<string, bigint>} stakes @param {string} to @param {bigint} amount @param {Readonly<Keeping>} [rules]
 * @param {{ from?: string, locked?: readonly string[] }} [who] the delegator, and the addresses that never stake
 */
export function mayDelegate(stakes, to, amount, rules = KEEPING, { from = '', locked = [] } = {}) {
  if (from && locked.includes(from)) return false;
  if (!(to in stakes) || amount <= 0n) return false;
  return !overCap({ ...stakes, [to]: stakes[to] + amount }, rules).includes(to);
}

/**
 * What a fault costs. Signing two different blocks at one height is lying: 5% of the stake is taken, and the
 * licence is gone for good. Staying away costs a part of the stake, and more each time
 * in a year: the validator rests until its operator brings it back, and the licence stays.
 * @param {'double-sign' | 'downtime'} fault @param {bigint} stake @param {Readonly<Keeping>} [rules]
 * @param {number} [absences] the long absences within a year, this one included
 */
export function slashFor(fault, stake, rules = KEEPING, absences = 1) {
  if (fault === 'double-sign') return { slashed: stake * BigInt(rules.slashDoubleSign) / 10_000n, jailed: true, licenceRevoked: true };
  if (fault === 'downtime') return { slashed: stake * BigInt(rules.slashDowntime[Math.min(Math.max(absences, 1), rules.slashDowntime.length) - 1]) / 10_000n, jailed: true, licenceRevoked: false };
  throw new Error(`Unknown fault: ${fault}`);
}
/** @param {number} jailsThisYear @param {Readonly<Keeping>} [rules] */
export const recallDue = (jailsThisYear, rules = KEEPING) => jailsThisYear >= rules.jailsBeforeRecall;

// ---------- Proof of NFT: the licence ----------

/**
 * @typedef {object} Licence
 * @property {string} operator the member who runs the validator
 * @property {number} grantedAt
 * @property {number} until the end of the Senate's term it was granted in: then the Assembly confirms it again
 * @property {boolean} revoked
 */
/**
 * Grants a licence after the Assembly's vote. One licence per operator, and never more than there are seats.
 * @param {{ operator: string, at: number, termEnd: number, vote: { passed: boolean }, held: readonly Licence[] }} grant
 * @param {Readonly<Keeping>} [rules] @returns {Licence}
 */
export function grantLicence({ operator, at, termEnd, vote, held }, rules = KEEPING) {
  if (!vote || vote.passed !== true) throw new Error('A licence is granted by a vote of the Assembly, and by nothing else.');
  const live = held.filter((l) => licenceValid(l, at));
  if (live.some((l) => l.operator === operator)) throw new Error('One operator, one licence.');
  if (live.length >= rules.maxValidators) throw new Error(`There are ${rules.maxValidators} seats, and all are taken.`);
  if (termEnd <= at) throw new Error('A licence runs to the end of the term it is granted in.');
  return Object.freeze({ operator, grantedAt: at, until: termEnd, revoked: false });
}
/** @param {Licence} licence @param {number} now */
export const licenceValid = (licence, now) => !licence.revoked && now >= licence.grantedAt && now < licence.until;
/** A licence is the Assembly's trust in one operator. It cannot be sold, lent or inherited. @returns {never} */
export function transferLicence() { throw new Error('A licence cannot be sold or passed on. The Assembly grants a new one by vote.'); }
/** @param {Licence} licence @returns {Licence} */
export const revokeLicence = (licence) => Object.freeze({ ...licence, revoked: true });

/**
 * May this member run a validator right now? All three proofs at once, and the separation of offices: whoever
 * sits in the Senate does not also keep the chain.
 * @param {{ member: boolean, adult: boolean, mayVote: boolean, senator: boolean, licence: Licence | null, selfBond: bigint }} who
 * @param {number} now @param {Readonly<Keeping>} [rules] @returns {{ ok: boolean, why?: string }}
 */
export function mayOperate(who, now, rules = KEEPING) {
  if (!who.member || !who.adult) return { ok: false, why: 'Only adult members run validators.' };
  if (!who.mayVote) return { ok: false, why: 'Proof of game: an operator is a member who has played long enough to vote.' };
  if (who.senator) return { ok: false, why: 'A senator does not run a validator: those who propose do not also keep the chain.' };
  if (!who.licence || !licenceValid(who.licence, now)) return { ok: false, why: 'Proof of NFT: a validator needs a licence granted by the Assembly.' };
  if (who.selfBond < rules.selfBond) return { ok: false, why: 'Proof of stake: a validator bonds its own dukáty first.' };
  return { ok: true };
}

/** New contracts reach the chain only by a vote of the Assembly, never by anyone who simply uploads one. @param {string} by */
export const mayUploadContract = (by) => by === 'assembly-vote';

// ---------- Proof of game: the chain replays every game ----------

/** The work of replaying one game, in cell-steps: every cell of the board, for every generation it may run. @param {number} level */
export const replayWork = (level) => { const s = sizes(level); return s.board * s.board * s.cap; };
/** Do these games fit in one block? Big worlds cost more, so fewer fit. @param {number[]} levels @param {Readonly<Keeping>} [rules] */
export const fitsBlock = (levels, rules = KEEPING) => levels.reduce((sum, l) => sum + replayWork(l), 0) <= rules.blockWork;

/**
 * Proof of game. Replays a game from its drawings alone (and, for a continued world, how the earlier one ended)
 * and compares the result with what was claimed. Every validator does this before a game enters a block, so a
 * block with a false result is refused by every honest validator.
 * @param {{ small: string, big: string, level?: number, parentEnd?: string | null, claimed: { alive: boolean, generations: number } }} game
 * @returns {{ ok: boolean, alive?: boolean, generations?: number, ending?: string | null, why?: string }}
 */
export function proveGame({ small, big, level = 0, parentEnd = null, claimed }) {
  if (!Number.isInteger(level) || level < 0 || level > MAX_LEVEL) return { ok: false, why: 'No such level.' };
  const s = sizes(level), half = s.board / 2;
  const drawing = (/** @type {unknown} */ text, /** @type {number} */ cells) => typeof text === 'string' && text.length === cells && /^[01]+$/.test(text);
  if (!drawing(small, s.small * s.small) || !drawing(big, s.big * s.big)) return { ok: false, why: 'The drawings are not the right size.' };
  if (level > 0 && !(typeof parentEnd === 'string' && parentEnd.length === half * half && /^[0-3]+$/.test(parentEnd))) return { ok: false, why: 'A continued world needs the end of the world before it.' };
  const start = level > 0
    ? placeContinued(fromDigits(/** @type {string} */ (parentEnd)), fromDigits(small), fromDigits(big), level, 1)
    : place(fromDigits(small), fromDigits(big), 1);
  const run = createWorld(start, s.board, s.cap).finish();
  const alive = run.alive === true, generations = run.gen;
  if (alive !== claimed.alive || generations !== claimed.generations) return { ok: false, alive, generations, ending: run.ending, why: 'The game did not end as claimed.' };
  return { ok: true, alive, generations, ending: run.ending };
}

// The classic board, for anyone reading the numbers: 32 x 32 cells for up to 24 generations.
export const CLASSIC_WORK = N * N * CAP;
