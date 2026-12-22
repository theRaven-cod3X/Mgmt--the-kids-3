// Devnet only. State comes from replay of the pinned roster and signed blocks.
// Amounts on the wire are decimal micro-dukáty. Balances never use floats.
import { KEEPING, overCap, slashFor } from '../../public/consensus.js';
import { GENESIS, MONEY, genesisPools, supplyAfter, yearlyIssue } from '../../public/economy.js';
import { RULES } from '../../public/governance.js';
import { committee, exact } from '../compute/committee.js';

const DAY = 86_400_000, YEAR = 365 * DAY;
export const UNBOND_MS = 21 * DAY;
const MAX_PENDING = 32;

/** @typedef {{operator:string, action:'bond'|'unbond'|'withdraw', amount:string}} StakeAction */
/** @typedef {{bonded:string, delegated:string, liquid:string, earned:string, revoked:boolean,
 * unbonding:{amount:string, releaseAt:number}[]}} StakeAccount */
/** @typedef {{genesisAt:number, at:number, supply:string, treasury:string, slashed:string,
 * epochIssued:string, rounding:string, accounts:Record<string,StakeAccount>}} Staking */

/** The lab models all non-self stake as equal treasury delegations with zero commission.
 * Allocate up to 100 test DUKT per operator out of the remaining unlocked pool once.
 * @param {import('../compute/committee.js').Committee} set
 * @param {readonly import('../compute/committee.js').Member[]} roster @param {number} at @returns {Staking} */
export function initialStaking(set, roster, at) {
  const snapshot = committee(roster, at);
  if (set.id !== snapshot.id || at > Number.MAX_SAFE_INTEGER - UNBOND_MS) throw new Error('Invalid staking genesis.');
  const available = genesisPools().treasury - snapshot.total;
  const each = available / BigInt(roster.length);
  const liquid = each > 100_000_000n ? 100_000_000n : each;
  const delegation = BigInt(roster[0].stake) - BigInt(roster[0].selfBond);
  /** @type {Record<string,StakeAccount>} */
  const accounts = {};
  for (const { operator, stake, selfBond } of roster) {
    if (BigInt(stake) - BigInt(selfBond) !== delegation) throw new Error('Treasury delegations must be equal.');
    accounts[operator] = { bonded: selfBond, delegated: String(delegation), liquid: String(liquid),
      earned: '0', revoked: false, unbonding: [] };
  }
  return { genesisAt: at, at, supply: String(GENESIS.supply), treasury: String(available - liquid * BigInt(roster.length)),
    slashed: '0', epochIssued: '0', rounding: '0', accounts };
}

/** @param {Staking} state @returns {Record<string,bigint>} */
export function stakeWeights(state) {
  return Object.fromEntries(Object.entries(state.accounts).filter(([, a]) => !a.revoked)
    .map(([id, a]) => [id, BigInt(a.bonded) + BigInt(a.delegated)]));
}

// The rehearsal keeps the earlier 2% workshop issue. The game's own rule (MONEY.inflation) is 0 in the
// founding term, when the treasury pays validators (docs/REWARDS-PROPOSAL.md). This is a simulation only.
export const WORKSHOP = Object.freeze({ ...MONEY, inflation: 0.02 });

// Absolute elapsed time determines supply. Within a constant-weight interval,
// pay differences of cumulative shares so extra blocks cannot change rounding.
/** @param {Staking} state @param {number} at */
function accrue(state, at) {
  const elapsed = at - state.genesisAt;
  // A workshop uses one fixed set of licences for at most one Senate term.
  if (!Number.isSafeInteger(at) || at < state.at || at > Number.MAX_SAFE_INTEGER - UNBOND_MS ||
      elapsed > RULES.termYears * 366 * DAY) throw new Error('Invalid staking time.');
  const base = supplyAfter(GENESIS.supply, Math.floor(elapsed / YEAR), WORKSHOP.inflation);
  const supply = base + yearlyIssue(base, WORKSHOP) * BigInt(elapsed % YEAR) / BigInt(YEAR);
  const minted = supply - BigInt(state.supply);
  const previous = BigInt(state.epochIssued), current = previous + minted;
  const total = Object.values(stakeWeights(state)).reduce((sum, n) => sum + n, 0n);
  if (!total || minted < 0n) throw new Error('Invalid stake or issue.');
  /** @param {bigint} weight */
  const reward = weight => current * weight / total - previous * weight / total;
  let remainder = BigInt(state.rounding) + minted, delegated = 0n;
  for (const a of Object.values(state.accounts)) {
    if (a.revoked) continue;
    const paid = reward(BigInt(a.bonded));
    a.liquid = String(BigInt(a.liquid) + paid);
    a.earned = String(BigInt(a.earned) + paid);
    delegated += BigInt(a.delegated);
    remainder -= paid;
  }
  const treasuryReward = reward(delegated);
  state.treasury = String(BigInt(state.treasury) + treasuryReward);
  state.rounding = String(remainder - treasuryReward);
  state.epochIssued = String(current);
  state.supply = String(supply);
  state.at = at;
}

/** Do not transfer a prior weight set's rounding remainder to new stakers.
 * @param {Staking} state */
function closeEpoch(state) {
  state.treasury = String(BigInt(state.treasury) + BigInt(state.rounding));
  state.rounding = state.epochIssued = '0';
}

/** @param {StakeAccount} account @param {bigint} amount @param {number} at */
function withdraw(account, amount, at) {
  let left = amount;
  while (left > 0n) {
    const lot = account.unbonding[0];
    if (!lot || at < lot.releaseAt) throw new Error('Insufficient matured stake.');
    const available = BigInt(lot.amount);
    if (available > left) { lot.amount = String(available - left); break; }
    account.unbonding.shift();
    left -= available;
  }
  account.liquid = String(BigInt(account.liquid) + amount);
}

/** Apply an authenticated ordered batch atomically. The caller checks signatures,
 * nonces and block time. A withdrawal returns funds to the same test account.
 * @param {Staking} previous @param {readonly StakeAction[]} txs @param {number} at @returns {Staking} */
export function advanceStaking(previous, txs, at) {
  if (!Array.isArray(txs)) throw new Error('Invalid staking batch.');
  const state = structuredClone(previous);
  accrue(state, at);
  for (const tx of txs) {
    exact(tx, ['operator', 'action', 'amount']);
    if (typeof tx.operator !== 'string' || !Object.hasOwn(state.accounts, tx.operator) ||
        typeof tx.amount !== 'string' || !/^[1-9]\d{0,15}$/.test(tx.amount)) throw new Error('Invalid stake action.');
    const a = state.accounts[tx.operator], amount = BigInt(tx.amount);
    if (tx.action === 'withdraw') { withdraw(a, amount, at); continue; }
    if (a.revoked) throw new Error('Revoked validator.');
    const bonded = BigInt(a.bonded);
    if (tx.action === 'bond') {
      if (amount > BigInt(a.liquid)) throw new Error('Insufficient liquid stake.');
      a.liquid = String(BigInt(a.liquid) - amount);
      a.bonded = String(bonded + amount);
    } else if (tx.action === 'unbond') {
      if (bonded - amount < KEEPING.selfBond) throw new Error('Minimum self-bond required.');
      const last = a.unbonding.at(-1), releaseAt = at + UNBOND_MS;
      if (last && last.releaseAt === releaseAt) last.amount = String(BigInt(last.amount) + amount);
      else {
        if (a.unbonding.length >= MAX_PENDING) throw new Error('Unbonding queue full.');
        a.unbonding.push({ amount: tx.amount, releaseAt });
      }
      a.bonded = String(bonded - amount);
    } else throw new Error('Unknown stake action.');
    if (overCap(stakeWeights(state)).length) throw new Error('Stake concentration cap exceeded.');
    closeEpoch(state);
  }
  return state;
}

/** Call only after verifying conflicting signatures. Preserve all funds in the
 * supply ledger, sequester the penalty and permanently remove this licence.
 * @param {Staking} previous @param {string} operator @returns {Staking} */
export function slashDoubleSign(previous, operator) {
  const state = structuredClone(previous);
  if (typeof operator !== 'string' || !Object.hasOwn(state.accounts, operator) || state.accounts[operator].revoked) {
    throw new Error('Unknown or revoked validator.');
  }
  closeEpoch(state);
  const a = state.accounts[operator];
  // Cumulative rounding makes the penalty independent of how stake was split.
  let exposed = 0n, taken = 0n;
  /** @param {string} value */
  function afterPenalty(value) {
    exposed += BigInt(value);
    const penalty = slashFor('double-sign', exposed).slashed;
    const left = BigInt(value) - (penalty - taken);
    taken = penalty;
    return String(left);
  }
  state.treasury = String(BigInt(state.treasury) + BigInt(afterPenalty(a.delegated)));
  for (const lot of a.unbonding) lot.amount = afterPenalty(lot.amount);
  a.unbonding = a.unbonding.filter(lot => lot.amount !== '0');
  a.unbonding.push({ amount: afterPenalty(a.bonded), releaseAt: state.at + UNBOND_MS });
  state.slashed = String(BigInt(state.slashed) + taken);
  a.bonded = a.delegated = '0';
  a.revoked = true;
  return state;
}
