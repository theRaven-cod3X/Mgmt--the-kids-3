// Reconciliation for the four-operator simulation. Replay provides actual
// balances. Expected cash flows come from fixed workshop terms, independently
// of the functions which issue DUKT, split rewards and apply transactions.
import { isDeepStrictEqual } from 'node:util';
import { catalog } from '../compute/committee.js';
import { reviewedQueries } from '../compute/training.js';
import { network, finalize } from './protocol.js';

/** @typedef {import('./protocol.js').State} State */
/** @typedef {import('./protocol.js').Proposal} Proposal */
/** @typedef {State['staking']} Staking */
/** @typedef {ReturnType<typeof import('../../scripts/life-demo.mjs').verifyDemo>} Demo */

const DAY = 86_400_000, YEAR = 365 * DAY;
const genesis = 11_666_667_000_000n, founder = genesis * 49n / 100n;
const workerLimit = 666n * 1_000_000n / 777n, reviewLimit = 1_000_000n - workerLimit;
const items = reviewedQueries.length + 1;

/** @param {boolean} ok */
function check(ok) {
  if (!ok) throw new Error('Economic reconciliation failed.');
}

/** @param {string} value */
function amount(value) {
  check(typeof value === 'string' && /^(0|[1-9]\d{0,15})$/.test(value));
  return BigInt(value);
}

/** @param {Staking} s */
function totals(s) {
  let bonded = 0n, delegated = 0n, pending = 0n, liquid = 0n, rewards = 0n;
  const active = [];
  for (const a of Object.values(s.accounts)) {
    if (a.revoked) check(a.bonded === '0' && a.delegated === '0');
    else {
      check(amount(a.bonded) >= 1_000_000_000n);
      active.push(amount(a.bonded) + amount(a.delegated));
    }
    bonded += amount(a.bonded);
    delegated += amount(a.delegated);
    liquid += amount(a.liquid);
    rewards += amount(a.earned);
    for (const lot of a.unbonding) pending += amount(lot.amount);
  }
  // Four licences are required to progress. A terminal penalty may leave three.
  check(active.length === 3 || (active.length === 4 && active.every(w => w * 3n < bonded + delegated)));
  const treasury = amount(s.treasury), rounding = amount(s.rounding), slashed = amount(s.slashed);
  const supply = amount(s.supply);
  // Earned is cumulative income already included in liquid or re-bonded funds.
  check(founder + treasury + bonded + delegated + pending + liquid + rounding + slashed === supply);
  return { supply, founder, treasury, bonded, delegated, pending, liquid, rounding, slashed, rewards };
}

/** @param {State} initial @param {Demo['proof']['roster']} roster */
function opening(initial, roster) {
  const s = initial.staking, t = totals(s);
  check(t.supply === genesis && s.epochIssued === '0' && s.at === s.genesisAt && !t.rounding && !t.slashed);
  check(isDeepStrictEqual(initial.mining, { paid: {}, months: {} }));
  const share = (genesis - founder - t.bonded - t.delegated) / 4n;
  check(Object.keys(s.accounts).length === 4 && roster.length === 4);
  for (const node of roster) {
    const a = s.accounts[node.operator];
    check(!a.revoked && !a.unbonding.length && !amount(a.earned) && a.bonded === node.selfBond);
    check(amount(a.delegated) * 4n === t.delegated && amount(a.bonded) + amount(a.delegated) === amount(node.stake));
    check(amount(a.liquid) === (share < 100_000_000n ? share : 100_000_000n));
  }
}

/** @param {Staking} before @param {Staking} after @param {Proposal} p */
function checkStake(before, after, p) {
  const old = totals(before), next = totals(after);
  check(after.genesisAt === before.genesisAt && after.at === p.at && after.at > before.at);
  let elapsed = after.at - before.genesisAt, base = genesis;
  check(Number.isSafeInteger(elapsed) && elapsed >= 0 && elapsed <= 3 * 366 * DAY);
  while (elapsed >= YEAR) { base += base / 50n; elapsed -= YEAR; }
  const issued = next.supply - base;
  check(issued === (base / 50n) * BigInt(elapsed) / BigInt(YEAR));
  check(issued * 20n * BigInt(YEAR) <= base * BigInt(elapsed)); // hard 5% annual bound

  const total = old.bonded + old.delegated;
  const prior = amount(before.epochIssued), current = prior + next.supply - old.supply;
  // Check cumulative floors with the PREVIOUS active weights. Altering blocks
  // between two stake changes cannot compound earnings or create extra dust.
  /** @param {bigint} weight */
  const income = weight => current * weight / total - prior * weight / total;
  let dust = current - current * old.delegated / total, penalty = 0n;
  check(isDeepStrictEqual(Object.keys(before.accounts).sort(), Object.keys(after.accounts).sort()));
  for (const [id, a] of Object.entries(before.accounts)) {
    const b = after.accounts[id], reward = income(amount(a.bonded));
    dust -= current * amount(a.bonded) / total;
    check(amount(b.earned) === amount(a.earned) + reward);
    const tx = p.stake.find(t => t.operator === id);
    const n = tx ? amount(tx.amount) : 0n;
    const bond = tx?.action === 'bond' ? n : tx?.action === 'unbond' ? -n : 0n;
    const taken = tx?.action === 'withdraw' ? n : 0n;
    check(amount(b.liquid) === amount(a.liquid) + reward - (bond > 0n ? bond : 0n) + taken);
    const removed = p.fault?.first.operator === id;
    check(b.revoked === (a.revoked || removed));
    let lots = structuredClone(a.unbonding);
    if (removed) {
      // The sequestered penalty includes queued principal. Round once over
      // cumulative exposure, starting with the DAO delegation.
      let exposed = amount(a.delegated);
      lots.push({ amount: a.bonded, releaseAt: p.at + 21 * DAY });
      for (const lot of lots) {
        const value = amount(lot.amount);
        lot.amount = String(value - ((exposed + value) / 20n - exposed / 20n));
        exposed += value;
      }
      penalty = exposed / 20n;
      check(b.bonded === '0' && b.delegated === '0' && !bond);
    } else {
      check(b.delegated === a.delegated && amount(b.bonded) === amount(a.bonded) + bond);
      if (bond < 0n) lots.push({ amount: String(-bond), releaseAt: p.at + 21 * DAY });
    }
    let outstanding = taken;
    for (const lot of lots) {
      if (!outstanding || lot.releaseAt > p.at) break;
      const available = amount(lot.amount);
      const debit = available < outstanding ? available : outstanding;
      lot.amount = String(available - debit);
      outstanding -= debit;
    }
    lots = lots.filter(lot => amount(lot.amount) > 0n);
    check(!outstanding && isDeepStrictEqual(lots, b.unbonding));
  }
  const changed = !!p.fault || p.stake.some(t => t.action !== 'withdraw');
  check(next.slashed - old.slashed === penalty);
  check(next.rounding === (changed ? 0n : dust) && amount(after.epochIssued) === (changed ? 0n : current));
  const returned = old.delegated - next.delegated;
  check(next.treasury - old.treasury === income(old.delegated) + returned - returned / 20n + (changed ? dust : 0n));
}

/** Cross-check an already replayed transition. No AI, Life or voting state
 * influences DUKT. Only an eligible work certificate can produce Beeps.
 * @param {State} before @param {State} after @param {Proposal} p */
export function reconcileStep(before, after, p) {
  checkStake(before.staking, after.staking, p);
  const mining = structuredClone(before.mining);
  if (p.work) {
    const order = p.work.result.ticket.order;
    const key = catalog + '/' + order.item;
    check(order.catalog === catalog && Number.isSafeInteger(order.item) && order.item >= 0 && order.item < items &&
      !Object.hasOwn(mining.paid, key));
    const month = new Date(p.at).toISOString().slice(0, 7);
    const ids = Object.keys(before.staking.accounts).sort().slice(1);
    const worker = ids[order.item % ids.length];
    const reviewers = ids.filter(id => id !== worker);
    check(order.worker === worker && isDeepStrictEqual([...order.reviewers].sort(), reviewers));
    const units = order.item === 0 ? 4n : 1n;
    const work = 666n * units, review = 111n * units, each = review / 2n;
    check(amount(order.workerBeeps) === work && amount(order.reviewBeeps) === review);
    const m = mining.months[month] ??= { worker: '0', review: '0', earned: {} };
    check(amount(m.worker) + work <= workerLimit && amount(m.review) + review <= reviewLimit);
    m.worker = String(amount(m.worker) + work);
    m.review = String(amount(m.review) + each * 2n);
    for (const id of ids) m.earned[id] = String(amount(m.earned[id] ?? '0') + (id === worker ? work : each));
    mining.paid[key] = month;
  }
  check(isDeepStrictEqual(mining, after.mining));
}

// Illustrative sensitivity to equal treasury delegations. Never change the
// ledger or imply these funds have been approved. The denominator includes
// delegated stake, whose zero-commission income goes back to the treasury.
/** @param {Staking} state */
function sensitivity(state) {
  const { bonded, delegated, treasury } = totals(state);
  const active = Object.values(state.accounts).filter(a => !a.revoked);
  if (active.length !== 4) return [];
  const current = bonded + delegated;
  const annual = genesis / 50n;
  return [10n, 25n].flatMap(percent => {
    const gap = genesis * percent / 100n - current;
    if (gap <= 0n) return [];
    const each = (gap + 3n) / 4n;
    const extra = each * 4n;
    if (extra > treasury) return [];
    const total = current + extra;
    const operatorShare = active.reduce((sum, a) => sum + annual * amount(a.bonded) / total, 0n);
    const treasuryShare = annual * (delegated + extra) / total;
    return [{ targetPercentOfGenesis: Number(percent), hypotheticalOnly: true,
      extraTreasuryPerNode: each, totalStake: total, remainingTreasury: treasury - extra,
      additionalTreasuryAtRiskPerDoubleSign: (delegated / 4n + each) / 20n - (delegated / 4n) / 20n,
      yearOneIssueToStakeBasisPoints: annual * 10_000n / total,
      operatorShare, treasuryShare, rounding: annual - operatorShare - treasuryShare }];
  });
}

/** Called only after verifyDemo authenticates the input against its embedded
 * simulation roster. The second pass exposes all intermediate balances.
 * @param {Demo} demo */
export function reconcileDemo(demo) {
  const { roster, start, blocks } = demo.proof;
  const { set, initial } = network(roster, start);
  opening(initial, roster);
  let state = initial;
  for (const block of blocks) {
    const next = finalize(set, state, block);
    reconcileStep(state, next, block.proposal);
    state = next;
  }
  check(isDeepStrictEqual(state.staking, demo.staking) && isDeepStrictEqual(state.mining, demo.mining));
  const dkt = totals(state.staking);
  const totalStake = dkt.bonded + dkt.delegated;
  const yearOneIssue = genesis / 50n;
  const ratio = 10_000n * yearOneIssue / totalStake;
  const months = Object.fromEntries(Object.entries(state.mining.months).map(([month, m]) => [month,
    { ...m, unusedWorker: String(workerLimit - amount(m.worker)), unusedReview: String(reviewLimit - amount(m.review)) }]));
  const credited = Object.values(months).reduce((sum, m) => sum + amount(m.worker) + amount(m.review), 0n);
  const count = Object.keys(state.mining.paid).length;
  const unissuedReviewRemainder = BigInt(count - Number(Object.hasOwn(state.mining.paid, catalog + '/0')));
  return { simulation: true, verifiedByReplay: true, checkedBlocks: blocks.length, chain: state.chain, tip: state.tip,
    testMicroDUKT: { ...dkt, issued: dkt.supply - genesis, totalStake, yearOneIssue, yearOneCap: genesis / 20n },
    yearOneIssueToFinalStakeBasisPoints: String(ratio),
    hypotheticalDelegationMicroDUKT: sensitivity(state.staking),
    warning: (yearOneIssue > totalStake ? 'Sparse test bonding magnifies rewards. ' : '') +
      `Year-one test issuance equals ${ratio} basis points of final active stake, rounded down. ` +
      'This comparison excludes operating costs and predicts no return.',
    beeps: { credited, items, accepted: count, remaining: items - count, unissuedReviewRemainder,
      monthlyWorkerLimit: workerLimit, monthlyReviewLimit: reviewLimit, months } };
}
