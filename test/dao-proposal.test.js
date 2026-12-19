import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { captionSlots, traceCaption } from '../scripts/dao-proposal.mjs';

test('a Part I objection either blocks the proposal, requires the Charter route or leaves the ordinary route open', () => {
  const slots = captionSlots('Majority');
  assert.deepEqual(traceCaption(slots, 'true'), { route: 'blocked' });
  assert.deepEqual(traceCaption(slots, 'contested'), { route: 'charter' });
  assert.equal(traceCaption(slots, 'false').route, 'ordinary');
});

test('one choice per eligible slot, irrespective of job, game score or coin balance', () => {
  const slots = captionSlots('Majority');
  const first = traceCaption(slots, 'false');
  assert.equal(slots.length, 203);
  assert.equal(first.eligible, 200);
  assert.deepEqual(first.votes, { yes: 12, no: 8, abstain: 2 });
  assert.equal(first.turnout, 0.11);
  assert.equal(first.yesShare, 0.60);
  assert.equal(first.passed, true);
  const decorated = slots.map(s => s.choice === 'no' ? { ...s, role: 'senator', gameScore: 9999, coins: 9999 } : s);
  assert.deepEqual(traceCaption(decorated, 'false'), first);
  const visitor = { ...slots[0], member: false };
  assert.deepEqual(traceCaption([...slots, visitor], 'false'), first);
  assert.deepEqual(traceCaption(slots.reverse(), 'false'), first);
});

test('the exercise rejects a repeated slot, an unknown verdict and any unrecognized choice', () => {
  const slots = captionSlots('Majority');
  assert.throws(() => traceCaption([...slots, slots[0]], 'false'), /slot once/);
  assert.throws(() => Reflect.apply(traceCaption, null, [slots, 'other']), /Unknown Part I verdict/);
  for (const choice of ['other', 0, undefined, ['yes', 'no']]) {
    assert.throws(() => Reflect.apply(traceCaption, null, [[{ ...slots[0], choice }], 'false']), /Unknown choice/);
  }
});

test('voting wakes a sleeping member for the same count without changing the source slots', () => {
  const slots = captionSlots('Majority');
  const sleeper = slots[slots.length - 1];
  const before = sleeper.lastActiveAt;
  sleeper.choice = 'yes';
  const result = traceCaption(slots, 'false');
  assert.equal(result.eligible, 201);
  assert.equal(result.turnout, 23 / 201);
  assert.deepEqual(result.votes, { yes: 13, no: 8, abstain: 2 });
  assert.equal(sleeper.lastActiveAt, before);
});

test('only the passing example illustrates both waits, with the server clock starting later', () => {
  const majority = traceCaption(captionSlots('Majority'), 'false');
  assert.equal(majority.submitted, Date.UTC(2031, 0, 1));
  assert.equal(majority.votingOpens, Date.UTC(2031, 0, 22));
  assert.equal(majority.votingCloses, Date.UTC(2031, 1, 5));
  assert.deepEqual(majority.waits, {
    ordinaryEnds: Date.UTC(2031, 1, 8), firstSeen: Date.UTC(2031, 1, 7), releaseWaitEnds: Date.UTC(2031, 1, 10),
  });
  const tie = traceCaption(captionSlots('Tie'), 'false');
  assert.deepEqual(tie.votes, { yes: 10, no: 10, abstain: 2 });
  assert.equal(tie.quorumMet, true);
  assert.equal(tie.passed, false);
  assert.equal(tie.waits, null);
  const low = traceCaption(captionSlots('Low turnout'), 'false');
  assert.deepEqual(low.votes, { yes: 10, no: 6, abstain: 2 });
  assert.equal(low.quorumMet, false);
  assert.equal(low.passed, false);
  assert.equal(low.waits, null);
});

test('the offline example prints no approval record and refuses extra input without echoing it', () => {
  const file = fileURLToPath(new URL('../scripts/dao-proposal.mjs', import.meta.url));
  const ok = spawnSync(process.execPath, [file], { encoding: 'utf8' });
  assert.equal(ok.status, 0);
  assert.match(ok.stdout, /Fictional adult tutorial.*No live vote or release authorization/);
  assert.match(ok.stdout, /11% turnout · 60% support/);
  assert.equal(ok.stdout.match(/release wait would end/g)?.length, 1);
  assert.doesNotMatch(ok.stdout, /Result: adopted|approval\/v1|\b[\da-f]{40}\b/i);
  const extra = spawnSync(process.execPath, [file, 'ignored-input'], { encoding: 'utf8' });
  assert.equal(extra.status, 2);
  assert.equal(extra.stdout, '');
  assert.doesNotMatch(extra.stderr, /ignored-input/);
});
