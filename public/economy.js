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
  symbol: 'DUK', // a working symbol: check the chain registry for clashes before the new epoch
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
/** Micro-dukáty → "12.5 DUK". @param {bigint} micro */
export function formatDukat(micro) {
  if (typeof micro !== 'bigint') throw new Error('Amounts are BigInt micro-dukáty.');
  const sign = micro < 0n ? '-' : '';
  const abs = micro < 0n ? -micro : micro;
  const whole = (abs / ONE).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const part = (abs % ONE).toString().padStart(COIN.decimals, '0').replace(/0+$/, '');
  return `${sign}${whole}${part ? '.' + part : ''} ${COIN.symbol}`;
}

// The genesis: 99 million dukáty, one million for each of the 99 signed books. Shares in basis points (1/100 of %).
/** @typedef {'treasury' | 'security' | 'founder'} Pool */
export const GENESIS = Object.freeze({
  supply: 99_000_000n * ONE,
  shares: Object.freeze(/** @type {Record<Pool, number>} */ ({
    treasury: 7000, // the community pool: only the Assembly spends it
    security: 2000, // delegated to validators to secure the chain, then returned to the treasury
    founder: 1000, // the Founder's, released day by day over the founding term, nothing before
  })),
});

/** Each pool's amount at genesis; the parts always add up to the supply exactly. @returns {Record<Pool, bigint>} */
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

/**
 * How much of the Founder's share is his at a moment: nothing before the genesis, then day by day until the
 * handover, three years later. It cannot be spent faster, and the rest never moves before its day.
 * @param {number} genesis @param {number} at @param {number} handover @param {bigint} [share]
 */
export function founderVested(genesis, at, handover, share = genesisPools().founder) {
  if (at <= genesis) return 0n;
  if (at >= handover) return share;
  const days = BigInt(Math.floor((at - genesis) / DAY)), all = BigInt(Math.ceil((handover - genesis) / DAY));
  return share * days / all;
}

// The money rules the Assembly may change by an ordinary vote, within bounds that no vote can move.
/**
 * @typedef {object} MoneyRules
 * @property {number} inflation new dukáty a year, as a share of the supply, paid to those who stake (security)
 * @property {number} bigSpendShare a spend above this share of the treasury needs two thirds, twice (like the Charter)
 * @property {bigint} worldMintFee what minting a world's NFT costs on the chain (the DAO can sponsor it)
 * @property {number} yearlySpendShare all spends in one year together stay under this share of the treasury
 * @property {number} spendDelayDays days between a spend being adopted and the dukáty moving
 */
/** @type {Readonly<MoneyRules>} */
export const MONEY = Object.freeze({ inflation: 0.02, bigSpendShare: 0.05, worldMintFee: ONE / 100n, yearlySpendShare: 0.2, spendDelayDays: 7 });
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
