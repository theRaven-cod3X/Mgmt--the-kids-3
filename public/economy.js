// The dukát: the DAO's own coin. It pays the chain's fees, secures it (validators stake it) and fills the
// treasury the Assembly votes on. docs/CHARTER.md (Part IX) says the same in plain words.
//
// What it is not: not a reward for playing, not a promise that it will be worth anything, not something the
// game ever sells, and never anything a child receives. In the beta it lives on a testnet and is worth nothing.
//
// Amounts are whole micro-dukáty (BigInt), as the chain counts them: 1 dukát = 1,000,000 udukat. No floating
// point ever touches money. Nothing here is sent anywhere or stored; every function is pure.

const DAY = 86_400_000;

export const COIN = Object.freeze({
  name: 'dukát',
  plural: 'dukáty',
  english: 'ducat',
  symbol: 'DUKT', // the owner's choice (22 Dec 2026): DKT belongs to another coin. Check once more before the new epoch
  denom: 'udukat', // the on-chain unit
  decimals: 6,
  motto: 'Counted twice, spent once.',
});
const ONE = 10n ** BigInt(COIN.decimals);

/** Dukáty as written by a person ("12.5", "0.000001", "99000000") → micro-dukáty. @param {string} text @returns {bigint} */
export function parseDukat(text) {
  const m = String(text).trim().replace(/_/g, '').match(/^(\d+)(?:\.(\d{1,6}))?$/);
  if (!m) throw new Error(`"${text}" is not an amount of dukáty (at most ${COIN.decimals} places after the point).`);
  return BigInt(m[1]) * ONE + BigInt((m[2] || '').padEnd(COIN.decimals, '0') || '0');
}
/** Micro-dukáty → "12.5 DUKT". @param {bigint} micro */
export function formatDukat(micro) {
  if (typeof micro !== 'bigint') throw new Error('Amounts are BigInt micro-dukáty.');
  const sign = micro < 0n ? '-' : '';
  const abs = micro < 0n ? -micro : micro;
  const whole = (abs / ONE).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const part = (abs % ONE).toString().padStart(COIN.decimals, '0').replace(/0+$/, '');
  return `${sign}${whole}${part ? '.' + part : ''} ${COIN.symbol}`;
}

// The genesis, the owner's plan of 22 December 2026 (the Charter's Part IX): 11,666,667 dukáty. Shares in basis points
// (1/100 of %). The project's treasury holds 80% and the team 20%, which opens day by day (PLAN below) and pays the
// project's running costs. docs/TOKENOMICS.md explains it, with the earlier 51/49 split it replaced, and what it
// still has to clear (the Charter's promises, MiCA).
/** @typedef {'treasury' | 'team'} Pool */
export const GENESIS = Object.freeze({
  supply: 11_666_667n * ONE,
  shares: Object.freeze(/** @type {Record<Pool, number>} */ ({
    treasury: 8000, // the project's treasury: only the Assembly spends it, by vote
    team: 2000, // the team's: the running costs of the project, locked and opened day by day
  })),
});

/** Each pool's amount at genesis; the parts always add up to the supply exactly. @param {{ supply: bigint, shares: Readonly<Record<Pool, number>> }} [genesis] @returns {Record<Pool, bigint>} */
export function genesisPools(genesis = GENESIS) {
  const keys = /** @type {Pool[]} */ (Object.keys(genesis.shares));
  const total = keys.reduce((s, k) => s + genesis.shares[k], 0);
  if (total !== 10_000) throw new Error(`The genesis shares add up to ${total / 100}%, not 100%.`);
  /** @type {Record<string, bigint>} */
  const out = {};
  let given = 0n;
  for (const k of keys) { out[k] = genesis.supply * BigInt(genesis.shares[k]) / 10_000n; given += out[k]; }
  out.treasury += genesis.supply - given; // any rounding remainder belongs to everyone
  return /** @type {Record<Pool, bigint>} */ (out);
}

/** The founding term begins (the Charter). */
export const FOUNDING_START = Date.parse('2027-04-25T00:00:00Z');

/**
 * A share that opens in equal parts, whole days only: nothing before the first day has passed, all of it at the end.
 * @param {number} from @param {number} at @param {number} to @param {bigint} share
 */
export function openedByDay(from, at, to, share) {
  if (at <= from) return 0n;
  if (at >= to) return share;
  const days = BigInt(Math.floor((at - from) / DAY)), all = BigInt(Math.ceil((to - from) / DAY));
  return share * days / all;
}

/**
 * The owner's plan of 22 December 2026, the Charter's Part IX. Two stages:
 * - Until 25 April 2027, what opens is shared 65% for the project, 35% for the team. The team's part is the seed: it
 *   opens day by day from 25 December 2026, about 4,697 dukáty a day (the owner confirmed the start and the pace).
 * - From 25 April 2027 the whole supply is shared 80% for the project, 20% for the team, the seed included. The rest of
 *   the team's part opens day by day until the handover and pays the running costs, whose budget is not set yet.
 * It is a plan on paper: there is no coin, and nothing can be spent before a real chain starts. The dates are fixed: a
 * chain that starts later finds the days that have passed already open. contracts/dukat-vesting counts the same way.
 */
export const PLAN = Object.freeze({
  supply: GENESIS.supply,
  opens: Date.parse('2026-12-25T00:00:00Z'), turns: FOUNDING_START, ends: Date.parse('2030-04-25T00:00:00Z'),
  seedTeam: 35, // percent of what opens before the turn
  seedPace: 49, // percent of the supply that this pace would open from the first day to the last
});
/** The plan in micro-dukáty. The seed and what is set aside beside it are parts of the 20% and the 80%, not extra. */
export function planPools() {
  const days = (/** @type {number} */ from, /** @type {number} */ to) => BigInt((to - from) / DAY);
  const { treasury: project, team } = genesisPools();
  const seed = PLAN.supply * BigInt(PLAN.seedPace) / 100n * days(PLAN.opens, PLAN.turns) / days(PLAN.opens, PLAN.ends);
  const setAside = seed * BigInt(100 - PLAN.seedTeam) / BigInt(PLAN.seedTeam);
  return { project, team, seed, later: team - seed, setAside, waiting: PLAN.supply - seed - setAside };
}
/** How much of the team's part is open at a moment: the seed first, then the rest, whole days only. @param {number} at */
export function teamOpened(at) {
  const { seed, later } = planPools();
  return at < PLAN.turns ? openedByDay(PLAN.opens, at, PLAN.turns, seed) : seed + openedByDay(PLAN.turns, at, PLAN.ends, later);
}

// The money rules the Assembly may change by an ordinary vote, within bounds that no vote can move.
/**
 * @typedef {object} MoneyRules
 * @property {number} inflation new dukáty a year, as a share of the supply: 0 in the founding term, when the treasury
 *   pays the validators (docs/REWARDS-PROPOSAL.md); from the handover the Assembly sets it, a fifth to contributors
 * @property {number} bigSpendShare a spend above this share of the treasury needs two thirds, twice (like the Charter)
 * @property {bigint} worldMintFee what minting a world's NFT costs on the chain (the DAO can sponsor it)
 * @property {number} yearlySpendShare all spends in one year together stay under this share of the treasury
 * @property {number} spendDelayDays days between a spend being adopted and the dukáty moving
 */
/** @type {Readonly<MoneyRules>} */
export const MONEY = Object.freeze({ inflation: 0, bigSpendShare: 0.05, worldMintFee: ONE / 100n, yearlySpendShare: 0.2, spendDelayDays: 7 });
export const MONEY_BOUNDS = Object.freeze({ inflation: [0, 0.05], bigSpendShare: [0.01, 0.1], worldMintFee: [0n, 10n * ONE], yearlySpendShare: [0.05, 0.25], spendDelayDays: [3, 30] });

/** @param {Readonly<MoneyRules>} rules @param {Record<string, unknown>} changes @returns {Readonly<MoneyRules>} */
export function changeMoney(rules, changes) {
  const next = { ...rules };
  for (const [key, value] of Object.entries(changes)) {
    if (key === 'inflation' || key === 'bigSpendShare' || key === 'yearlySpendShare' || key === 'spendDelayDays') {
      const [lo, hi] = MONEY_BOUNDS[key];
      if (typeof value !== 'number' || !Number.isFinite(value) || value < lo || value > hi) throw new Error(`${key} must be between ${lo} and ${hi}.`);
      next[key] = value;
    } else if (key === 'worldMintFee') {
      const [lo, hi] = MONEY_BOUNDS.worldMintFee;
      if (typeof value !== 'bigint' || value < lo || value > hi) throw new Error(`worldMintFee must be between ${formatDukat(lo)} and ${formatDukat(hi)}.`);
      next.worldMintFee = value;
    } else {
      throw new Error(`"${key}" is not a money rule a vote can change.`);
    }
  }
  return Object.freeze(next);
}

/**
 * The supply after some whole years of inflation, compounded yearly and rounded down. 11,666,667 is the supply at
 * genesis, not a cap: at 2% it is about 12.38 million after three years, and no vote can make it grow faster than
 * 5% a year (Claude's DAO audit, D10).
 * @param {bigint} supply @param {number} years @param {number} [inflation]
 */
export function supplyAfter(supply, years, inflation = MONEY.inflation) {
  let s = supply;
  for (let y = 0; y < years; y++) s += yearlyIssue(s, { ...MONEY, inflation });
  return s;
}

/** New dukáty for one year at the current inflation, rounded down. @param {bigint} supply @param {Readonly<MoneyRules>} [rules] */
export const yearlyIssue = (supply, rules = MONEY) => supply * BigInt(Math.round(rules.inflation * 1_000_000)) / 1_000_000n;

/**
 * Which majority a spend from the treasury needs. Small spends are ordinary decisions; a big one (more than 5% of
 * the treasury) is decided like a change to the Charter. Nobody spends the treasury without a vote.
 * @param {bigint} amount @param {bigint} treasury @param {Readonly<MoneyRules>} [rules]
 * @returns {'ordinary' | 'charter'}
 */
export function spendKind(amount, treasury, rules = MONEY) {
  if (amount <= 0n) throw new Error('A spend is more than nothing.');
  if (amount > treasury) throw new Error('The treasury does not hold that much.');
  return amount * 1_000_000n > treasury * BigInt(Math.round(rules.bigSpendShare * 1_000_000)) ? 'charter' : 'ordinary';
}

/**
 * The yearly ceiling: everything spent in one year stays under a fifth of what the treasury held when the year
 * began. Even a captured vote cannot empty the treasury: it would take years, and the members would see it coming.
 * @param {bigint} amount @param {bigint} spentThisYear @param {bigint} treasuryAtYearStart @param {Readonly<MoneyRules>} [rules]
 */
export function spendAllowed(amount, spentThisYear, treasuryAtYearStart, rules = MONEY) {
  if (amount <= 0n || spentThisYear < 0n) return false;
  const ceiling = treasuryAtYearStart * BigInt(Math.round(rules.yearlySpendShare * 1_000_000)) / 1_000_000n;
  return spentThisYear + amount <= ceiling;
}

/** When an adopted spend moves: a week later, so a review jury can still be called. @param {number} adoptedAt @param {Readonly<MoneyRules>} [rules] */
export const spendMovesAt = (adoptedAt, rules = MONEY) => adoptedAt + rules.spendDelayDays * DAY;

/**
 * Democracy is free: these never cost a member a single dukát. Their fees are paid by the treasury (a fee grant).
 * @param {string} action
 */
export const isFree = (action) => ['vote', 'stand', 'endorse', 'sign-initiative', 'leave', 'jury', 'appeal'].includes(action);

/**
 * May this person receive dukáty from the game or the DAO? Adults with a wallet only. The game never sells
 * dukáty and never turns a rank, a win or a world into dukáty.
 * Validators are paid for keeping the chain running, which is work, not play.
 * @param {{ adult: boolean, wallet: boolean }} who @param {'grant' | 'jury-pay' | 'validator-pay' | 'reward-for-playing' | 'sale'} why
 */
export function mayReceive(who, why) {
  if (why === 'reward-for-playing' || why === 'sale') return false;
  return who.adult && who.wallet;
}

// The dukát across chains (docs/BRIDGE.md): born on our Cosmos chain, then Ethereum, BNB Chain and Solana, in that
// order, through one bridge. A dukát outside exists only while one is locked at home for it.
export const CHAIN_ROUTE = Object.freeze(['cosmos', 'ethereum', 'bnb', 'solana']);
/**
 * Is every bridged dukát covered? Locked at home must be at least all bridged copies together (in udukat).
 * @param {bigint} lockedAtHome @param {Record<string, bigint>} outside per chain
 * @returns {{ ok: boolean, outside: bigint, missing: bigint }}
 */
export function bridgeBalanced(lockedAtHome, outside) {
  if (typeof lockedAtHome !== 'bigint' || lockedAtHome < 0n ||
      Object.values(outside).some(v => typeof v !== 'bigint' || v < 0n)) {
    throw new RangeError('Bridge balances must be non-negative whole micro-dukáty.');
  }
  const total = Object.values(outside).reduce((s, v) => s + v, 0n);
  return { ok: total <= lockedAtHome, outside: total, missing: total > lockedAtHome ? total - lockedAtHome : 0n };
}
