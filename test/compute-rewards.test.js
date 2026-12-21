import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fieldBudget } from '../public/civic.js';
import { MONTHLY_BEEPS, WORKER_POOL, REVIEW_POOL, workPrice, splitReward, grantPreview } from '../server/compute/rewards.js';

const a = 'node-01', b = 'node-02', c = 'node-03';
const earned = splitReward('classify', a, [b, c]);
const person = { adult: true, wallet: true, senator: false, founderInFoundingTerm: false };
const plan = {
  earned, eligible: { [a]: person, [b]: person, [c]: person },
  budget: 100_000_013n, treasury: 1_000_000_000n, spentThisYear: 0n,
  treasuryAtYearStart: 540_000_000_000n, fieldSpent: 0n,
};

test('one monthly ceiling covers compute and review with integer prices', () => {
  assert.equal(MONTHLY_BEEPS, 1_000_000n);
  assert.equal(WORKER_POOL, 857_142n);
  assert.equal(REVIEW_POOL, 142_858n);
  assert.deepEqual(workPrice('classify'), { worker: 666n, review: 111n });
  assert.deepEqual(workPrice('train'), { worker: 2664n, review: 444n });
  assert.throws(() => workPrice('game'));
});

test('the worker cannot review, all reviews weigh equally and dust stays unearned', () => {
  assert.deepEqual(earned, { [a]: 666n, [b]: 55n, [c]: 55n });
  for (const kind of ['train', 'classify']) {
    const price = workPrice(kind);
    for (let n = 2; n <= 98; n++) {
      const ids = Array.from({ length: n }, (_, i) => 'node-' + String(i + 2).padStart(2, '0'));
      const paid = splitReward(kind, a, ids);
      assert.equal(paid[a], price.worker);
      assert.ok(ids.every(id => paid[id] === price.review / BigInt(n)));
      const total = Object.values(paid).reduce((sum, p) => sum + p, 0n);
      assert.equal(price.worker + price.review - total, price.review % BigInt(n));
    }
  }
  for (const invalid of [[], [b], [b, b], [a, b], [b, 'node-00'], [b, 'node-100'], [b, '__proto__']]) {
    assert.throws(() => splitReward('classify', a, invalid));
  }
});

test('a pledge is voluntary and a quiet month leaves most of the grant budget alone', () => {
  const before = structuredClone(plan);
  assert.deepEqual(grantPreview(plan), { grants: {}, amount: 0n, unspent: plan.budget, vote: null });
  const trial = grantPreview({ ...plan, pledged: { [a]: 100n, [b]: 55n } });
  assert.deepEqual(trial.grants, { [a]: 10_000n, [b]: 5_500n });
  assert.equal(trial.amount, 15_500n);
  assert.equal(trial.vote, 'ordinary');
  assert.equal(trial.amount + trial.unspent, plan.budget);
  assert.equal(grantPreview({ ...plan, budget: 1n, pledged: earned }).unspent, 1n);
  assert.deepEqual(plan, before);
});

test('the aggregate vote and every rounding remainder follow the treasury rules', () => {
  const points = { [a]: 700_000n, [b]: 100_000n, [c]: 100_000n };
  const trial = grantPreview({ ...plan, earned: points, pledged: points });
  assert.equal(trial.vote, 'charter');
  assert.equal(trial.amount, 90_000_011n);
  assert.equal(trial.unspent, 10_000_002n);
  assert.equal(Object.values(trial.grants).reduce((x,y) => x + y, 0n), trial.amount);
});

test('grants reject invalid, unknown, excessive or ineligible pledges', () => {
  for (const points of [-1n, 667n, 1, '1']) assert.throws(() => grantPreview({ ...plan, pledged: { [a]: points } }));
  assert.throws(() => grantPreview({ ...plan, earned: { [a]: MONTHLY_BEEPS, [b]: 1n } }));
  assert.throws(() => grantPreview({ ...plan, earned: { [a]: -1n } }));
  assert.throws(() => grantPreview({ ...plan, pledged: { 'node-99': 1n } }));
  for (const field of Object.keys(person)) {
    const invalid = { ...person, [field]: !person[field] };
    assert.throws(() => grantPreview({ ...plan, eligible: { [a]: invalid }, pledged: { [a]: 1n } }));
    delete invalid[field];
    assert.throws(() => grantPreview({ ...plan, eligible: { [a]: invalid }, pledged: { [a]: 1n } }));
  }
});

test('the proposal must fit the reserve, field, individual grant and overall annual caps', () => {
  const field = fieldBudget(plan.treasuryAtYearStart);
  for (const invalid of [
    { treasury: plan.budget - 1n }, { budget: 1 }, { budget: -1n }, { fieldSpent: -1n },
    { fieldSpent: field, spentThisYear: field }, { fieldSpent: 1n },
    { spentThisYear: plan.treasuryAtYearStart / 5n - plan.budget + 1n },
    { budget: field, earned: { [a]: 250_001n }, pledged: { [a]: 250_001n } },
  ]) assert.throws(() => grantPreview({ ...plan, pledged: earned, ...invalid }));
});
