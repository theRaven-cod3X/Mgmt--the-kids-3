// The dukát (public/economy.js), one promise of docs/CHARTER.md Part IX at a time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COIN, parseDukat, formatDukat, GENESIS, genesisPools, founderVested, founderShare, FOUNDER_POOLS, MONEY, changeMoney, yearlyIssue, supplyAfter, spendKind, spendAllowed, spendMovesAt, isFree, mayReceive, CHAIN_ROUTE, bridgeBalanced } from '../public/economy.js';
import { handoverAt, ENTRENCHED } from '../public/governance.js';

const GEN = Date.UTC(2027, 0, 1);
const DUK = 1_000_000n;

test('a dukát is a million micro-dukáty, and amounts never pass through floating point', () => {
  assert.equal(COIN.denom, 'udukat');
  assert.equal(parseDukat('1'), DUK);
  assert.equal(parseDukat('12.5'), 12_500_000n);
  assert.equal(parseDukat('0.000001'), 1n);
  assert.equal(parseDukat('99_000_000'), 99_000_000n * DUK);
  for (const bad of ['', '-1', '1.0000001', '1e6', 'abc', '1,5']) assert.throws(() => parseDukat(bad), /not an amount/, bad);
  assert.equal(formatDukat(12_500_000n), '12.5 DUKT');
  assert.equal(formatDukat(99_000_000n * DUK), '99,000,000 DUKT');
  assert.equal(formatDukat(1n), '0.000001 DUKT');
  assert.equal(formatDukat(-DUK), '-1 DUKT');
  assert.throws(() => formatDukat(/** @type {any} */ (1.5)), /BigInt/);
  // 0.1 + 0.2 is exactly 0.3 here
  assert.equal(formatDukat(parseDukat('0.1') + parseDukat('0.2')), '0.3 DUKT');
});

test('the genesis, grab-take-give: 11,666,667 dukáty; 51% treasury; the Founder’s 49% locked as grab 20%, take 60%, give 20%', () => {
  const pools = genesisPools();
  assert.equal(GENESIS.supply, 11_666_667n * DUK);
  assert.equal(pools.treasury + pools.grab + pools.take + pools.give, GENESIS.supply);
  assert.equal(pools.treasury, 5_950_000_170_000n, '51%');
  assert.equal(founderShare(), 5_716_666_830_000n, '49%');
  assert.deepEqual([pools.grab, pools.take, pools.give].map((p) => p * 100n / founderShare()), [20n, 60n, 20n], 'a fifth, three fifths, a fifth of his share');
  assert.equal(pools.grab, 1_143_333_366_000n);
  assert.deepEqual([...FOUNDER_POOLS], ['grab', 'take', 'give']);
  assert.throws(() => genesisPools({ supply: GENESIS.supply, shares: { treasury: 5100, grab: 980, take: 2940, give: 1000 } }), /100%/);
  // an odd supply: the remainder goes to the treasury, never lost
  const odd = genesisPools({ supply: 7n, shares: GENESIS.shares });
  assert.equal(odd.treasury + odd.grab + odd.take + odd.give, 7n);
});

test('the Founder’s share is released day by day over the founding term, nothing early', () => {
  const end = handoverAt(GEN), share = founderShare();
  assert.equal(founderVested(GEN, GEN - 1, end), 0n);
  assert.equal(founderVested(GEN, GEN, end), 0n);
  const half = founderVested(GEN, GEN + (end - GEN) / 2, end);
  assert.ok(half > share * 49n / 100n && half < share * 51n / 100n);
  assert.equal(founderVested(GEN, end, end), share);
  assert.equal(founderVested(GEN, end + 1e10, end), share);
  let last = 0n;
  for (let t = GEN; t < end; t += 30 * 86_400_000) { const v = founderVested(GEN, t, end); assert.ok(v >= last); last = v; }
});

test('inflation is the Assembly’s to set, never above 5% a year', () => {
  // The founding term makes no new dukáty: the treasury pays the validators (docs/REWARDS-PROPOSAL.md, option A).
  assert.equal(yearlyIssue(GENESIS.supply), 0n);
  assert.equal(supplyAfter(GENESIS.supply, 3), GENESIS.supply);
  assert.equal(yearlyIssue(GENESIS.supply, { ...MONEY, inflation: 0.02 }), 233_333_340_000n); // 2% of 11,666,667: 233,333.34 dukáty
  // 11,666,667 is the supply at genesis, not a cap (audit D10): about 12.38 million after three years at 2%, at most 13.51 million at 5%
  assert.equal(supplyAfter(GENESIS.supply, 0), GENESIS.supply);
  assert.equal(supplyAfter(GENESIS.supply, 3, 0.02) / DUK, 12_380_760n);
  assert.equal(supplyAfter(GENESIS.supply, 3, 0.05) / DUK, 13_505_625n);
  const r = changeMoney(MONEY, { inflation: 0.05, worldMintFee: 0n });
  assert.deepEqual([r.inflation, r.worldMintFee, MONEY.inflation], [0.05, 0n, 0]);
  assert.throws(() => changeMoney(MONEY, { inflation: 0.06 }), /between/);
  assert.throws(() => changeMoney(MONEY, { inflation: -0.01 }), /between/);
  assert.throws(() => changeMoney(MONEY, { worldMintFee: 1 }), /worldMintFee/); // a number, not BigInt: refused
  assert.throws(() => changeMoney(MONEY, { supply: 1n }), /not a money rule/);
});

test('the treasury is spent only by vote; a big spend is decided like a change to the Charter', () => {
  const treasury = 1_000n * DUK;
  assert.equal(spendKind(50n * DUK, treasury), 'ordinary'); // exactly 5%
  assert.equal(spendKind(50n * DUK + 1n, treasury), 'charter');
  assert.throws(() => spendKind(0n, treasury), /more than nothing/);
  assert.throws(() => spendKind(treasury + 1n, treasury), /does not hold/);
});

test('democracy is free, the game never sells dukáty or pays for play, and children never receive any', () => {
  for (const a of ['vote', 'stand', 'endorse', 'sign-initiative', 'leave', 'jury', 'appeal']) assert.equal(isFree(a), true, a);
  assert.equal(isFree('mint-world'), false);
  const adult = { adult: true, wallet: true };
  assert.equal(mayReceive(adult, 'grant'), true);
  assert.equal(mayReceive(adult, 'jury-pay'), true);
  assert.equal(mayReceive(adult, 'reward-for-playing'), false);
  assert.equal(mayReceive(adult, 'sale'), false);
  assert.equal(mayReceive({ adult: false, wallet: true }, 'grant'), false);
  assert.equal(mayReceive({ adult: true, wallet: false }, 'grant'), false);
  assert.ok(ENTRENCHED.includes('democracy is free'));
  assert.ok(ENTRENCHED.includes('no coins for children, no sale, no pay for play'));
});

test('the yearly ceiling: a fifth of the treasury a year at most, and a week before any spend moves', () => {
  const start = 1_000n * DUK;
  assert.equal(spendAllowed(200n * DUK, 0n, start), true);
  assert.equal(spendAllowed(200n * DUK + 1n, 0n, start), false);
  assert.equal(spendAllowed(50n * DUK, 150n * DUK, start), true);
  assert.equal(spendAllowed(51n * DUK, 150n * DUK, start), false);
  assert.equal(spendAllowed(0n, 0n, start), false);
  assert.equal(spendMovesAt(GEN), GEN + 7 * 86_400_000);
  assert.throws(() => changeMoney(MONEY, { yearlySpendShare: 0.5 }), /between/); // no vote can open the treasury wide
  assert.throws(() => changeMoney(MONEY, { spendDelayDays: 0 }), /between/);
  assert.equal(changeMoney(MONEY, { yearlySpendShare: 0.1 }).yearlySpendShare, 0.1);
});

test('across chains: Cosmos first, then Ethereum, BNB Chain and Solana; every bridged dukát is locked at home', async () => {
  assert.deepEqual([...CHAIN_ROUTE], ['cosmos', 'ethereum', 'bnb', 'solana']);
  const D = (n) => BigInt(n) * 10n ** BigInt(COIN.decimals);
  assert.deepEqual(bridgeBalanced(D(1000), { ethereum: D(600), bnb: D(400) }), { ok: true, outside: D(1000), missing: 0n });
  assert.deepEqual(bridgeBalanced(D(1000), { ethereum: D(600), bnb: D(401) }), { ok: false, outside: D(1001), missing: D(1) });
  assert.equal(bridgeBalanced(0n, {}).ok, true);
  const { readFileSync } = await import('node:fs');
  const plan = readFileSync(new URL('../docs/BRIDGE.md', import.meta.url), 'utf8');
  for (const words of ['Ethereum', 'BNB Chain', 'Solana', 'PancakeSwap', 'flow limit', 'multisig', 'cw721', 'There is no live bridge or transfer service', 'DUKT', 'against other coins']) assert.ok(plan.includes(words), words);
  assert.ok(plan.indexOf('**Ethereum**') < plan.indexOf('**BNB Chain**') && plan.indexOf('**BNB Chain**') < plan.indexOf('**Solana**'), 'the order the Founder chose');
});
