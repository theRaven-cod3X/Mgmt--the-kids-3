import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workshop } from '../scripts/compute-demo.mjs';
import { committee } from '../server/compute/committee.js';
import { GENESIS, founderShare, genesisPools, supplyAfter, yearlyIssue } from '../public/economy.js';
import { KEEPING, slashFor } from '../public/consensus.js';
import { initialStaking, advanceStaking, stakeWeights, slashDoubleSign, UNBOND_MS, WORKSHOP } from '../server/life-chain/staking.js';

const DAY = 86_400_000, YEAR = DAY * 365, now = Date.UTC(2027, 0, 1);
const DKT = 1_000_000n, id = 'node-01';
const action = (action, amount, operator = id) => ({ operator, action, amount: String(amount) });
function genesis(owned = [1000, 1000, 1000, 1000], delegation = 0n) {
  const members = workshop(owned.length).roster.map((row, i) => {
    const self = BigInt(owned[i]) * DKT;
    return { ...row, selfBond: String(self), stake: String(self + delegation) };
  });
  return initialStaking(committee(members, now), members, now);
}

function conserved(state) {
  let total = founderShare() + BigInt(state.treasury) + BigInt(state.slashed) + BigInt(state.rounding);
  for (const a of Object.values(state.accounts)) {
    for (const value of [a.bonded, a.delegated, a.liquid, ...a.unbonding.map(lot => lot.amount)]) {
      assert.match(value, /^(0|[1-9]\d*)$/);
      total += BigInt(value);
    }
  }
  assert.equal(String(total), state.supply);
  assert.deepEqual(JSON.parse(JSON.stringify(state)), state);
}

test('only the pinned committee may stake, with equal DAO delegations and no founder funds', () => {
  const roster = workshop().roster, set = committee(roster, now);
  const unequal = structuredClone(roster);
  unequal[0].stake = '1100000000';
  assert.throws(() => initialStaking(set, unequal, now), /genesis/);
  assert.throws(() => initialStaking(committee(unequal, now), unequal, now), /equal/);
  const state = genesis();
  assert.equal(state.accounts[id].liquid, String(100n * DKT));
  assert.equal(stakeWeights(state)[id], KEEPING.selfBond);
  assert.equal(BigInt(state.treasury), genesisPools().treasury - 4400n * DKT);
  const full = genesis(undefined, genesisPools().treasury / 4n - KEEPING.selfBond);
  assert.equal(full.accounts[id].liquid, '0');
  assert.equal(full.treasury, '0');
  conserved(full);
  conserved(state);
});

test('reward precision depends on elapsed time and active stake, never block cadence or extra drawings', () => {
  const state = genesis([1100, 1000, 1300, 1200], 10n * DKT);
  const first = advanceStaking(state, [], now + YEAR);
  const issue = yearlyIssue(GENESIS.supply, WORKSHOP);
  assert.equal(first.supply, String(GENESIS.supply + issue));
  const paid = issue * 1100n / 4640n;
  assert.equal(first.accounts[id].earned, String(paid));
  assert.equal(first.accounts[id].liquid, String(100n * DKT + paid));
  assert.equal(BigInt(first.treasury) - BigInt(state.treasury), issue * 40n / 4640n);
  assert.deepEqual(stakeWeights(first), stakeWeights(state));
  const halfway = advanceStaking(state, [], now + YEAR / 2);
  assert.equal(BigInt(halfway.supply), GENESIS.supply + issue / 2n);
  const end = advanceStaking(state, [], now + 3 * YEAR);
  assert.equal(BigInt(end.supply), supplyAfter(GENESIS.supply, 3, WORKSHOP.inflation));
  let split = state;
  for (const step of [0, 1, 2027, DAY, YEAR - 1, YEAR, YEAR + 1, YEAR * 2, YEAR * 3]) {
    split = advanceStaking(split, [], now + step);
    conserved(split);
  }
  assert.deepEqual(split, end);
  for (const at of [now - 1, NaN, Infinity, now + 0.1, now + 5 * YEAR]) {
    assert.throws(() => advanceStaking(state, [], at), /time/);
  }
});

test('staking actions are atomic, canonical, limited to available funds and checked for concentration both ways', () => {
  const state = genesis(), original = structuredClone(state);
  const one = action('bond', 1);
  assert.throws(() => advanceStaking(state, '', now), /batch/);
  for (const amount of ['0', '01', '-1', '+1', '1e3', ' 1', '1.0', '1\n', '9'.repeat(17), 1, 1n, null, false]) {
    assert.throws(() => advanceStaking(state, [{ ...one, amount }], now));
  }
  for (const operator of ['grab', 'take', 'give', 'treasury', '__proto__', 'node-05']) {
    assert.throws(() => advanceStaking(state, [{ ...one, operator }], now));
  }
  assert.throws(() => advanceStaking(state, [{ ...one, score: 5 }], now));
  assert.throws(() => advanceStaking(state, [action('sell', 1)], now));
  assert.throws(() => advanceStaking(state, [one, action('bond', 100n * DKT)], now), /liquid/);
  assert.throws(() => advanceStaking(state, [action('unbond', 1)], now), /self-bond/);
  assert.throws(() => advanceStaking(state, [action('bond', 500n * DKT)], now + YEAR), /cap/);
  const weighted = genesis([1400, 1100, 1100, 1670]);
  assert.throws(() => advanceStaking(weighted, [action('unbond', 400n * DKT)], now), /cap/);
  assert.deepEqual(state, original);
});

test('bond changes affect future rewards only; matured withdrawals are partial, oldest first and spend once', () => {
  const state = genesis();
  const after = advanceStaking(state, [action('bond', 20n * DKT)], now + DAY);
  const before = advanceStaking(state, [], now + DAY);
  assert.equal(after.accounts[id].earned, before.accounts[id].earned);
  assert.equal(stakeWeights(after)[id], 1020n * DKT);
  const later = advanceStaking(after, [], now + 2 * DAY);
  assert.ok(BigInt(later.accounts[id].earned) > BigInt(later.accounts['node-02'].earned));
  const first = advanceStaking(later, [action('unbond', 3), action('unbond', 7)], later.at);
  const second = advanceStaking(first, [action('unbond', 6)], later.at + DAY);
  assert.equal(stakeWeights(second)[id], 1020n * DKT - 16n);
  const due = later.at + UNBOND_MS;
  assert.deepEqual(second.accounts[id].unbonding, [{ amount: '10', releaseAt: due }, { amount: '6', releaseAt: due + DAY }]);
  assert.throws(() => advanceStaking(second, [action('withdraw', 1)], due - 1), /matured/);
  assert.throws(() => advanceStaking(second, [action('withdraw', 11)], due), /matured/);
  const partial = advanceStaking(second, [action('withdraw', 4)], due);
  assert.equal(partial.accounts[id].unbonding[0].amount, '6');
  const end = advanceStaking(partial, [action('withdraw', 12)], due + DAY);
  const baseline = advanceStaking(second, [], due + DAY);
  assert.equal(BigInt(end.accounts[id].liquid), BigInt(baseline.accounts[id].liquid) + 16n);
  assert.deepEqual(end.accounts[id].unbonding, []);
  assert.throws(() => advanceStaking(end, [action('withdraw', 1)], end.at), /matured/);
  for (const step of [after, later, first, second, partial, end]) conserved(step);
});

test('a bounded queue admits fresh unbonds once matured principal has been withdrawn', () => {
  let state = genesis([1100, 1000, 1000, 1000]);
  const release = action('unbond', 1);
  for (let i = 0; i < 32; i++) state = advanceStaking(state, [release], now + i);
  assert.throws(() => advanceStaking(state, [release], now + 32), /queue/);
  const next = advanceStaking(state, [action('withdraw', 1), release], now + UNBOND_MS);
  assert.equal(next.accounts[id].unbonding.length, 32);
  assert.equal(next.accounts[id].unbonding.at(-1).releaseAt, now + 2 * UNBOND_MS);
  conserved(next);
});

test('only proven double-signing sequesters five percent, including queued principal, and revokes weight', () => {
  const state = genesis([1100, 1000, 1000, 1000, 1000], 11n * DKT);
  const first = advanceStaking(state, [action('unbond', 19)], now);
  const queued = advanceStaking(first, [action('unbond', 1)], now + 1);
  const penalty = slashFor('double-sign', 1111n * DKT).slashed;
  const revoked = slashDoubleSign(queued, id);
  assert.equal(revoked.slashed, String(penalty));
  assert.equal(revoked.accounts[id].revoked, true);
  assert.ok(!(id in stakeWeights(revoked)));
  assert.equal(BigInt(revoked.treasury) - BigInt(queued.treasury), 11n * DKT * 95n / 100n + BigInt(queued.rounding));
  assert.throws(() => slashDoubleSign(revoked, id), /revoked/);
  assert.throws(() => slashDoubleSign(queued, 'node-06'), /Unknown/);
  assert.throws(() => advanceStaking(revoked, [action('bond', 1)], revoked.at), /revoked/i);
  const amount = 1100n * DKT * 95n / 100n;
  const end = advanceStaking(revoked, [action('withdraw', amount)], revoked.at + UNBOND_MS);
  assert.equal(end.accounts[id].earned, queued.accounts[id].earned);
  assert.deepEqual(end.accounts[id].unbonding, []);
  assert.equal(queued.accounts[id].revoked, false);
  for (const step of [state, first, queued, revoked, end]) conserved(step);
});
