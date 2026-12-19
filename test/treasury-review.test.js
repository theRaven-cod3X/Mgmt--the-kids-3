import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { reviewTreasury } from '../scripts/treasury-review.mjs';

const queue = Date.UTC(2031, 1, 7);
const week = Date.UTC(2031, 1, 14);
const fortnight = Date.UTC(2031, 1, 21);
const roster = ['A', 'B', 'C', 'D', 'E'];
const marks = (motion, seats = roster.slice(0, 3)) => seats.map(seat => ({ seat, motion, roster: 1, at: queue }));

test('all 32 combinations of the five seats leave the ballot untouched and require three after the wait', () => {
  for (const motion of ['grant', 'call', 'combined', 'replace', 'rules', 'approveBuild', 'upgrade']) {
    const end = ['grant', 'call'].includes(motion) ? week : fortnight;
    for (let mask = 0; mask < 32; mask++) {
      const confirmed = marks(motion, roster.filter((_, n) => mask & (1 << n)));
      const before = reviewTreasury(motion, confirmed, end - 1);
      const after = reviewTreasury(motion, confirmed, end);
      assert.equal(before.ends, end);
      assert.equal(before.elapsed, false);
      assert.equal(before.outcome, 'waiting');
      assert.equal(after.elapsed, true);
      assert.equal(after.passed, true);
      assert.equal(after.observed, confirmed.length);
      assert.equal(after.outcome, confirmed.length < 3 ? 'short of confirmations' : 'example complete');
    }
  }
});

test('the count, queue and confirmation dates remain distinct', () => {
  const count = Date.UTC(2031, 1, 5);
  const grant = marks('grant');
  assert.equal(reviewTreasury('grant', grant, count - 1).passed, false);
  assert.equal(reviewTreasury('grant', grant, count).outcome, 'before queue');
  assert.equal(reviewTreasury('grant', grant, queue - 1).observed, 0);
  assert.equal(reviewTreasury('grant', grant, queue).observed, 3);
  assert.equal(reviewTreasury('grant', grant, Date.UTC(2031, 1, 12)).outcome, 'waiting');
  grant[2].at = week + 1;
  assert.equal(reviewTreasury('grant', grant, week).outcome, 'short of confirmations');
  assert.equal(reviewTreasury('grant', grant, week + 1).outcome, 'example complete');
});

test('one micro-unit in a funded call on top of a five percent grant changes the route', () => {
  const small = reviewTreasury('grant', [], week);
  const large = reviewTreasury('combined', [], week);
  assert.equal(small.amount, 50_000_000n);
  assert.equal(small.kind, 'ordinary');
  assert.equal(large.amount, small.amount + 1n);
  assert.equal(large.kind, 'charter');
  assert.equal(large.ends, fortnight);
  assert.equal(large.elapsed, false);
});

test('duplicates, other rosters, other motions and out-of-window entries add no seats', () => {
  const [a, b, c] = marks('replace');
  const data = [a, b, { ...a }, { ...c, seat: 'F' }, { ...c, at: queue - 1 }, { ...c, at: fortnight + 1 },
    { ...c, at: NaN }, { ...c, at: queue + .5 }, { ...c, roster: 2 }, { ...c, motion: 'upgrade' }, null];
  const result = reviewTreasury('replace', data, fortnight);
  assert.equal(result.observed, 2);
  assert.equal(result.outcome, 'short of confirmations');
  assert.equal(reviewTreasury('replace', [...data, c], fortnight).outcome, 'example complete');
});

test('unanimous signers cannot adopt a failed vote or change spending and upgrade restrictions', () => {
  for (const motion of ['tied', 'failedFirst', 'failedSecond']) {
    const result = reviewTreasury(motion, marks(motion, roster), fortnight);
    assert.equal(result.passed, false);
    assert.equal(result.outcome, 'vote failed');
  }
  for (const motion of ['changed', 'transfer', 'overBudget']) {
    const result = reviewTreasury(motion, marks(motion, roster), fortnight);
    assert.equal(result.passed, true);
    assert.equal(result.outcome, 'outside rules');
  }
});

test('unknown scenarios and malformed inputs are rejected without echoing user input', () => {
  for (const name of ['unknown', '__proto__', 'constructor', ['grant']]) {
    assert.throws(() => reviewTreasury(name, [], week), /fixed example/);
  }
  assert.throws(() => reviewTreasury('grant', null, week), /fixed example/);
  assert.throws(() => reviewTreasury('grant', [], NaN), /whole time/);
});

test('the command uses only fixed cases with no operator data, even with an empty environment', () => {
  const path = fileURLToPath(new URL('../scripts/treasury-review.mjs', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [path, ...args], { encoding: 'utf8', env: { PATH: '' } });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Offline proposal only/);
  assert.match(result.stdout, /Three of five/);
  assert.match(result.stdout, /upgrade · charter · wait ends 2031-02-21/);
  assert.match(result.stdout, /refer recovery to the Assembly/);
  const extra = run('unexpected-example');
  assert.equal(extra.status, 2);
  assert.doesNotMatch(extra.stdout + extra.stderr, /unexpected-example/);
});
