// Proposed DUKT v2, offline only. No account IDs, bank messages, signing, wallet API or persistence.
// The Charter draft follows this split from 25 April 2027; GENESIS in economy.js and CosmWasm v1 still use the earlier 51/49.
import { FOUNDING_START, GENESIS, founderVested, spendAllowed, spendKind, spendMovesAt, supplyAfter } from './economy.js';
import { RULES, SEATS, charterAdopted, executionAt, handoverAt, tally } from './governance.js';
import { checkProgramme, fieldBudget, instalments, secondHalfDue } from './civic.js';

const DAY = 86_400_000;
const team = GENESIS.supply / 5n;
export const PILOT = Object.freeze({
  supply: GENESIS.supply, project: GENESIS.supply - team, team, teamStakeable: false,
  inflationBps: 200, maxInflationBps: 500, handover: handoverAt(FOUNDING_START),
});

/** @param {number} ms */
function instant(ms) {
  if (!Number.isSafeInteger(ms) || ms < 0 || ms >= Date.UTC(10000, 0)) throw new RangeError('Use a valid UTC time.');
  return ms;
}

/** @param {bigint} opening */
function budget(opening) {
  if (typeof opening !== 'bigint' || opening < 0n) throw new RangeError('Use a whole opening balance in udukat.');
  const grantPool = opening / 20n, perField = fieldBudget(opening);
  return { annualLimit: opening / 5n, grantPool, perField, perGrant: perField / 4n,
    remainder: grantPool - perField * BigInt(SEATS.length) };
}

/** @param {number} [bps] */
export function pilotSupply(bps = PILOT.inflationBps) {
  if (!Number.isInteger(bps) || bps < 0 || bps > PILOT.maxInflationBps) throw new RangeError('Inflation must be 0–500 basis points.');
  return supplyAfter(PILOT.supply, 3, bps / 10_000);
}

/** Aggregate schedule only. The handover is fixed even when actual genesis is late.
 * @param {number} genesisAt @param {number} at @param {bigint} [opening] */
export function pilotSnapshot(genesisAt, at, opening = PILOT.project) {
  const end = instant(handoverAt(instant(genesisAt)));
  const totalDays = (end - genesisAt) / DAY;
  const elapsedDays = Math.min(totalDays, Math.max(0, Math.floor((instant(at) - genesisAt) / DAY)));
  const vested = founderVested(genesisAt, at, end, team);
  return { end, totalDays, elapsedDays, vested, locked: team - vested, ...budget(opening), supplyAfterThreeYears: pilotSupply() };
}

/** @param {bigint} amount */
export function grantPreview(amount) {
  if (typeof amount !== 'bigint' || amount <= 0n) throw new RangeError('A grant is a positive whole number of udukat.');
  const [first, second] = instalments(amount);
  return { first, second };
}

/** @typedef {'member'|'author'|'senator'|'ineligible'} Role */
/** A role represents an adult with a wallet unless ineligible. This checks only individual limits.
 * @param {bigint} amount @param {Role} role @param {number} at start of vote @param {bigint} [opening]
 * @returns {{eligible:boolean, reason:'eligible'|'amount'|'senator'|'handover'|'adult-wallet'}} */
export function grantEligibility(amount, role, at, opening = PILOT.project) {
  instant(at);
  const { perGrant } = budget(opening);
  const reason = typeof amount !== 'bigint' || amount <= 0n || amount > perGrant ? 'amount'
    : role === 'senator' ? 'senator' : role === 'author' && at < PILOT.handover ? 'handover'
    : role === 'member' || role === 'author' ? 'eligible' : 'adult-wallet';
  return { eligible: reason === 'eligible', reason };
}

/** @typedef {{at:number, members:number, votes:{yes:number,no:number,abstain?:number}}} Ballot */
/** A voted, complete allocation in whole units. Member numbers are fictional and 0 represents the author.
 * @param {number} genesisAt @param {number} at @param {Ballot} decision
 * @param {readonly {member:number, amount:bigint, adult:boolean, wallet:boolean}[]} roster */
export function pilotRoster(genesisAt, at, decision, roster) {
  const { end } = pilotSnapshot(genesisAt, at);
  if (!tally('ordinary', decision.votes, decision.members).passed || executionAt('ordinary', instant(decision.at)) > genesisAt)
    throw Error('The Assembly must approve the roster before genesis.');
  const seen = new Set();
  let total = 0n;
  const rows = roster.map(({ member, amount, adult, wallet }) => {
    if (!Number.isSafeInteger(member) || member < 0 || seen.has(member) || adult !== true || wallet !== true ||
        typeof amount !== 'bigint' || amount <= 0n) throw Error('One positive share per eligible adult.');
    seen.add(member);
    total += amount;
    const vested = founderVested(genesisAt, at, end, amount);
    return { member, amount, vested, locked: amount - vested, stakeable: false };
  });
  if (total !== team) throw Error('The approved roster must account for the entire team pool.');
  return rows;
}

/** @typedef {{member:number, role:Role, amount:bigint, work:'translation'|'lesson'|'study'|'music'|'tool', open:boolean, reviewer?:number, reviewedAt?:number}} Award
 * @typedef {{id:number, vote:Ballot, first?:Ballot, queuedAt:number, at:number,
 *   confirmations:readonly {decision:number, roster:number, seat:number, at:number, deliveryFor?:number}[]}} Motion
 * @typedef {Motion & ({type:'spend',amount:bigint}|{type:'control'}|{type:'programme',seat:string,grants:readonly Award[]})} Decision
 * @typedef {{type:'completion', programme:number, member:number, at:number, published:boolean, struck:boolean, reviewer:number,
 *   confirmations:Motion['confirmations']}} Completion */

/** A seat confirms only this motion on the current roster, after queueing. No real identities or signatures.
 * @param {Motion['confirmations']} confirmations @param {number} id @param {number} roster @param {number} start @param {number} at
 * @param {number} [deliveryFor] a published instalment needs confirmations specific to this recipient */
function confirm(confirmations, id, roster, start, at, deliveryFor) {
  const seats = new Set();
  for (const c of confirmations) {
    if (c.decision === id && c.deliveryFor === deliveryFor && c.roster === roster && Number.isInteger(c.seat) && c.seat >= 1 && c.seat <= 5 &&
        Number.isSafeInteger(c.at) && c.at >= start && c.at <= at) seats.add(c.seat);
  }
  if (seats.size < 3) throw Error('Three distinct current seats must confirm this motion.');
}

/** Replay one UTC budget year. Commit the full grant at adoption so pending halves cannot be promised twice.
 * A completion either pays the reserved balance or records a final jury refusal. No transfers are created.
 * @param {bigint} opening @param {readonly (Decision|Completion)[]} events */
export function pilotLedger(opening, events) {
  const { perField, annualLimit } = budget(opening);
  const fields = new Map(SEATS.map(seat => [seat.key, 0n]));
  const decisions = new Set();
  /** @type {Map<string, {second:bigint, started:number}>} */
  const pending = new Map();
  let committed = 0n, paid = 0n, reserved = 0n, roster = 1, rosterSince = 0, last = 0;
  for (const event of events) {
    const at = instant(event.at);
    if (at < last || new Date(at).getUTCFullYear() !== new Date(events[0].at).getUTCFullYear()) throw Error('Replay one year in time order.');
    last = at;
    if (event.type === 'completion') {
      const key = event.programme + '/' + event.member, award = pending.get(key);
      if (!award || !Number.isSafeInteger(event.programme) || !Number.isSafeInteger(event.member)) throw Error('No matching unpaid second half.');
      if (event.struck !== true) {
        if (event.struck !== false || !secondHalfDue(event) || !independent(event.member, event.reviewer))
          throw Error('Publish the work and obtain an independent review.');
        confirm(event.confirmations, event.programme, roster, Math.max(rosterSince, award.started), at, event.member);
        paid += award.second;
      }
      pending.delete(key);
      reserved -= award.second;
      continue;
    }
    const { vote, first, id } = event;
    if (!Number.isSafeInteger(id) || id < 1 || decisions.has(id)) throw Error('Use a fresh motion number.');
    decisions.add(id);
    const start = Math.max(instant(vote.at), instant(event.queuedAt));
    let amount = 0n;
    if (event.type === 'programme') {
      const opened = vote.at - RULES.votingPeriodDays * DAY;
      const grants = event.grants.map(g => {
        if (!Number.isSafeInteger(g.member) || g.member < 0 || (g.member === 0) !== (g.role === 'author') ||
            !grantEligibility(g.amount, g.role, opened, opening).eligible ||
            (g.role === 'author' && (!independent(g.member, g.reviewer) || g.reviewedAt === undefined ||
              instant(g.reviewedAt) < PILOT.handover || g.reviewedAt > opened)) ||
            !['translation', 'lesson', 'study', 'music', 'tool'].includes(g.work)) throw Error('Ineligible grant or deliverable.');
        return { to: String(g.member), purpose: g.work, amount: g.amount, open: g.open,
          receiver: { adult: true, wallet: true, senator: false } };
      });
      const prior = fields.get(event.seat) ?? 0n;
      const check = checkProgramme({ seat: event.seat, grants, budget: perField, alreadyGranted: prior });
      if (!check.ok) throw Error(check.why);
      amount = check.total;
      fields.set(event.seat, prior + amount);
      for (const g of event.grants) {
        const { first, second } = grantPreview(g.amount);
        paid += first;
        reserved += second;
        pending.set(id + '/' + g.member, { second, started: at });
      }
    } else if (event.type === 'spend') {
      amount = event.amount;
      if (typeof amount !== 'bigint' || amount <= 0n) throw Error('Positive whole spend required.');
      paid += amount;
    } else if (event.type !== 'control') throw Error('Unknown motion.');
    if (amount && !spendAllowed(amount, committed, opening)) throw Error('Over annual limit.');
    const kind = event.type === 'control' ? 'charter' : spendKind(amount, opening - committed);
    const approved = kind === 'ordinary' ? tally('ordinary', vote.votes, vote.members).passed :
      first && vote.at - instant(first.at) >= (RULES.charterGapDays + RULES.votingPeriodDays) * DAY && charterAdopted(first, vote).passed;
    if (!approved) throw Error('Assembly vote requirements not met.');
    if (at < Math.max(executionAt(kind, start), amount ? spendMovesAt(start) : start)) throw Error('Wait for the timelock.');
    confirm(event.confirmations, id, roster, Math.max(rosterSince, start), at);
    committed += amount;
    if (event.type === 'control') { roster++; rosterSince = at; }
  }
  return { committed, paid, reserved, remaining: annualLimit - committed, fields, roster };
}

/** @param {number} member @param {number|undefined} reviewer */
function independent(member, reviewer) {
  return reviewer !== undefined && Number.isSafeInteger(reviewer) && reviewer >= 0 && reviewer !== member;
}
