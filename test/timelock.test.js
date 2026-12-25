// The timelock (public/timelock.js): the only admin of the DAO's contracts and the chain's settings. Audit D2, D3, D9.
import test from 'node:test';
import assert from 'node:assert/strict';
import { actionProblem, contractAdminOk, execute, hold, mayPropose, queue, settle, waitDays } from '../public/timelock.js';
import { changeRules, RULES } from '../public/governance.js';

const DAY = 86_400_000;
const ctx = { founding: true, founder: 'cosmos1founder', assembly: 'cosmos1assembly', timelock: 'cosmos1timelock', storedByVote: ['a'.repeat(64)] };
const T = Date.parse('2027-06-01T00:00:00Z');

test('D2: a contract is migrated only to code stored by vote, and its admin is only ever the timelock', () => {
  const c = { ...ctx, kind: /** @type {const} */ ('charter') };
  assert.equal(actionProblem({ type: 'migrate', contract: 'cosmos1vote', codeChecksum: 'a'.repeat(64) }, c), null);
  assert.match(String(actionProblem({ type: 'migrate', contract: 'cosmos1vote', codeChecksum: 'b'.repeat(64) }, c)), /stored by vote/);
  assert.equal(actionProblem({ type: 'instantiate', label: 'guests', codeChecksum: 'a'.repeat(64) }, c), null);
  assert.match(String(actionProblem({ type: 'instantiate', label: 'guests', codeChecksum: 'b'.repeat(64) }, c)), /stored by vote/);
  assert.match(String(actionProblem({ type: 'instantiate', label: ' ', codeChecksum: 'a'.repeat(64) }, c)), /has a name/);
  assert.equal(actionProblem({ type: 'update-admin', contract: 'cosmos1vote', newAdmin: 'cosmos1timelock' }, c), null);
  assert.match(String(actionProblem({ type: 'update-admin', contract: 'cosmos1vote', newAdmin: 'cosmos1founder' }, c)), /admin is the timelock/);
  assert.match(String(actionProblem({ type: 'update-admin', contract: 'cosmos1vote', newAdmin: null }, c)), /never no admin/);
  assert.ok(contractAdminOk('cosmos1timelock', 'cosmos1timelock'));
  assert.ok(!contractAdminOk('cosmos1founder', 'cosmos1timelock'));
});

test('D3: the bounds no vote may move are checked before the chain sees a message', () => {
  const c = { ...ctx, kind: /** @type {const} */ ('ordinary') };
  assert.equal(actionProblem({ type: 'mint-params', inflationMin: 0.02, inflationMax: 0.02 }, c), null);
  assert.match(String(actionProblem({ type: 'mint-params', inflationMin: 0.07, inflationMax: 0.07 }, c)), /between 0% and 5%/);
  assert.match(String(actionProblem({ type: 'mint-params', inflationMin: 0.01, inflationMax: 0.2 }, c)), /must be equal/);
  assert.match(String(actionProblem({ type: 'staking-params', maxValidators: 3 }, c)), /four/);
  assert.match(String(actionProblem({ type: 'update-members', add: [{ addr: 'x', weight: 1000 }], remove: [] }, c)), /weighs 1/);
  assert.match(String(actionProblem({ type: 'update-members', add: [], remove: ['x'] }, { ...c, kind: 'charter' })), /No vote ends/);
  const many = { type: /** @type {const} */ ('update-members'), add: Array.from({ length: 51 }, (_, i) => ({ addr: 'm' + i, weight: 1 })), remove: [] };
  assert.match(String(actionProblem(many, c)), /this many members/);
  assert.equal(actionProblem(many, { ...c, kind: 'charter' }), null);
  const few = { ...many, add: many.add.slice(0, 10) };
  assert.equal(actionProblem({ ...few, joinedLately: 40 }, c), null);
  assert.match(String(actionProblem({ ...few, joinedLately: 41 }, c)), /within 30 days counts/);
  const treasury = 1_000_000n;
  assert.equal(actionProblem({ type: 'spend', amount: 10_000n, treasury, spentThisYear: 0n, treasuryAtYearStart: treasury }, c), null);
  assert.match(String(actionProblem({ type: 'spend', amount: 100_000n, treasury, spentThisYear: 0n, treasuryAtYearStart: treasury }, c)), /Charter/);
  const later = { type: /** @type {const} */ ('spend'), amount: 20_000n, treasury: treasury - 30_000n, spentThisYear: 30_000n, treasuryAtYearStart: treasury };
  assert.equal(actionProblem({ ...later, spentLately: 30_000n }, c), null, 'exactly 5% of what it held before both');
  assert.match(String(actionProblem({ ...later, amount: 20_001n, spentLately: 30_000n }, c)), /within 90 days counts/);
  assert.match(String(actionProblem({ type: 'spend', amount: 100_000n, treasury, spentThisYear: 150_000n, treasuryAtYearStart: treasury }, { ...c, kind: 'charter' })), /ceiling/);
  assert.match(String(actionProblem(/** @type {any} */ ({ type: 'mint-tokens', amount: 1n }), c)), /Not an action/);
});

test('A licence is granted by an ordinary vote and taken back only by a recall, at once', () => {
  const ordinary = { ...ctx, kind: /** @type {const} */ ('ordinary') };
  const recall = { type: /** @type {const} */ ('revoke-licence'), operator: 'dukatvaloper1x' };
  const grant = { type: /** @type {const} */ ('grant-licence'), operator: 'dukatvaloper1x', until: T + 1000 * DAY, now: T };
  assert.equal(actionProblem(grant, ordinary), null);
  assert.match(String(actionProblem({ ...grant, until: T }, ordinary)), /future/);
  assert.match(String(actionProblem(recall, ordinary)), /two thirds/);
  const by = { proposal: 'P-2', passed: true, countedAt: T, by: 'cosmos1founder', at: T };
  assert.equal(queue({ ...by, kind: 'recall', actions: [recall] }, ctx).readyAt, T);
  assert.throws(() => queue({ ...by, kind: 'recall', actions: [recall, grant] }, ctx), /removes a person/);
});

test('Training tasks need two trainers or more, and the reserve gets at most 3% a year', () => {
  const c = { ...ctx, kind: /** @type {const} */ ('ordinary') };
  const task = { type: /** @type {const} */ ('post-task'), id: 'faq-1', reward: 1n, specHash: 'a'.repeat(64), auditor: 'dukat1x', trainersNeeded: 2 };
  assert.equal(actionProblem(task, c), null);
  assert.match(String(actionProblem({ ...task, trainersNeeded: 1 }, c)), /2 to 9/);
  assert.equal(actionProblem({ type: 'cancel-task', id: 'faq-1' }, c), null);
  const fund = { type: /** @type {const} */ ('fund-reserve'), amount: 10n, reservedThisYear: 20n, treasuryAtYearStart: 1000n };
  assert.equal(actionProblem(fund, c), null);
  assert.match(String(actionProblem({ ...fund, amount: 11n }, c)), /At most 3%/);
});

test('The treasury stakes up to 5% by an ordinary vote, more by the Charter\'s majority, and takes everything back freely', () => {
  const c = { ...ctx, kind: /** @type {const} */ ('ordinary') };
  const stake = (/** @type {bigint} */ amount) => ({ type: /** @type {const} */ ('stake-treasury'), amount, treasury: 1000n });
  assert.equal(actionProblem(stake(0n), c), null);
  assert.equal(actionProblem(stake(50n), c), null);
  assert.match(String(actionProblem(stake(51n), c)), /change to the Charter/);
  assert.equal(actionProblem(stake(500n), { ...c, kind: 'charter' }), null);
  assert.match(String(actionProblem(stake(1001n), { ...c, kind: 'charter' })), /does not hold/);
});

test('D9: the Founder queues in the founding term, any member after 14 days, nobody runs early, and a back-dated queue still waits', () => {
  assert.ok(mayPropose('cosmos1founder', ctx));
  assert.ok(!mayPropose('cosmos1assembly', ctx));
  assert.ok(mayPropose('cosmos1assembly', { ...ctx, founding: false }));
  assert.ok(!mayPropose('cosmos1founder', { ...ctx, founding: false }), 'after the handover the Founder queues nothing');
  const add = { type: /** @type {const} */ ('update-members'), add: [{ addr: 'cosmos1new', weight: 1 }], remove: [] };
  assert.throws(() => queue({ proposal: 'P-1', kind: 'ordinary', passed: true, countedAt: T, actions: [add], by: 'cosmos1stranger', at: T }, ctx), /only the Founder/);
  assert.throws(() => queue({ proposal: 'P-1', kind: 'ordinary', passed: false, countedAt: T, actions: [add], by: 'cosmos1founder', at: T }, ctx), /adopted/);
  assert.throws(() => queue({ proposal: 'P-1', kind: 'recall', passed: true, countedAt: T, actions: [add], by: 'cosmos1founder', at: T }, ctx), /recall/);
  const q = queue({ proposal: 'P-1', kind: 'ordinary', passed: true, countedAt: T - 30 * DAY, actions: [add], by: 'cosmos1founder', at: T }, ctx);
  const alice = { ...ctx, members: ['cosmos1alice'] };
  const late = { proposal: 'P-1', kind: /** @type {const} */ ('ordinary'), passed: true, countedAt: T - 14 * DAY, actions: [add], at: T };
  assert.equal(queue({ ...late, by: 'cosmos1alice' }, alice).readyAt, T + 3 * DAY, 'a lost Founder key stops no decision');
  assert.throws(() => queue({ ...late, by: 'cosmos1alice', countedAt: T - 14 * DAY + 1 }, alice), /14 days/);
  assert.throws(() => queue({ ...late, by: 'cosmos1stranger' }, alice), /14 days/);
  assert.equal(q.readyAt, T + 3 * DAY, 'counted a month ago, queued today: three days from today');
  assert.throws(() => execute(q, T + 3 * DAY - 1), /Not before/);
  const done = execute(q, T + 3 * DAY);
  assert.ok(done.done);
  assert.throws(() => execute(done, T + 4 * DAY), /Already/);
  assert.equal(waitDays('charter'), 14);
});

test('A jury can stop a decision while it waits, and the Assembly sets the juries inside the bounds', () => {
  const add = { type: /** @type {const} */ ('update-members'), add: [{ addr: 'cosmos1new', weight: 1 }], remove: [] };
  const by = { proposal: 'P-3', passed: true, countedAt: T, actions: [add], by: 'cosmos1founder', at: T };
  const q = queue({ ...by, kind: 'ordinary' }, ctx);
  const held = hold(q, T + DAY);
  assert.throws(() => execute(held, T + 9 * DAY), /jury/);
  assert.throws(() => hold(held, T + DAY), /over/);
  assert.throws(() => hold(q, T + 3 * DAY), /over/);
  assert.ok(execute(settle(held, 'false'), T + 9 * DAY).done);
  for (const verdict of /** @type {const} */ (['true', 'contested'])) assert.throws(() => execute(settle(held, verdict), T + 9 * DAY), /dropped/);
  const charter = hold(queue({ ...by, kind: 'charter' }, ctx), T + DAY);
  assert.ok(execute(settle(charter, 'contested'), T + 20 * DAY).done, 'two votes with two thirds already');
  assert.throws(() => settle(q, 'false'), /No jury/);

  const c = { ...ctx, kind: /** @type {const} */ ('ordinary') };
  const rules = { type: /** @type {const} */ ('jury-rules'), jurySize: 25, juryDays: 7, verdictShare: 0.6 };
  assert.equal(actionProblem(rules, c), null);
  assert.match(String(actionProblem({ ...rules, jurySize: 8 }, c)), /between 9 and 501/);
  assert.match(String(actionProblem({ ...rules, verdictShare: 0.5 }, c)), /between 0.55 and 0.9/);
  assert.equal(actionProblem({ type: 'fact-kinds', kinds: ['Myth', 'Colour'] }, c), null);
  assert.match(String(actionProblem({ type: 'fact-kinds', kinds: ['Myth', 'myth'] }, c)), /its own name/);
  assert.equal(actionProblem({ type: 'set-verdict', world: 'a'.repeat(64), kind: 'Myth', value: 'Icarus', verdict: 'true' }, c), null);
});

test('A stricter rule and a decision of every day take an ordinary vote, a looser rule and new code the Charter\'s', () => {
  const ordinary = { ...ctx, kind: /** @type {const} */ ('ordinary') }, charter = { ...ctx, kind: /** @type {const} */ ('charter') };
  const rule = (/** @type {Record<string, unknown>} */ changes) => ({ type: /** @type {const} */ ('rules'), changes });
  assert.equal(actionProblem(rule({ opinionDays: 28 }), ordinary), null);
  assert.match(String(actionProblem(rule({ opinionDays: 14 }), ordinary)), /less time to discuss a proposal\. Loosening/);
  assert.equal(actionProblem(rule({ opinionDays: 14 }), charter), null);
  assert.match(String(actionProblem(rule({ opinionDays: 6 }), charter)), /between 7 and 42/, 'the bounds hold for everyone');
  // compared with the rule in force, not with the first one
  const now = changeRules(RULES, { opinionDays: 28 });
  assert.match(String(actionProblem(rule({ opinionDays: 21 }), { ...ordinary, rules: now })), /less time/);

  const code = { type: /** @type {const} */ ('store-code'), checksum: 'c'.repeat(64) };
  const next = { type: /** @type {const} */ ('software-upgrade'), name: 'second', height: 9 };
  for (const action of [code, next]) {
    assert.match(String(actionProblem(action, ordinary)), /New code/);
    assert.equal(actionProblem(action, charter), null);
  }
  const by = { proposal: 'P-4', kind: /** @type {const} */ ('charter'), passed: true, countedAt: T, by: 'cosmos1founder', at: T };
  assert.equal(queue({ ...by, actions: [next] }, ctx).readyAt, T + 14 * DAY);
  assert.equal(queue({ ...by, actions: [next], urgent: true }, ctx).readyAt, T + 3 * DAY, 'a jury found that it cannot wait');
  assert.throws(() => queue({ ...by, actions: [next, rule({ opinionDays: 14 })], urgent: true }, ctx), /Only new code/);
});
