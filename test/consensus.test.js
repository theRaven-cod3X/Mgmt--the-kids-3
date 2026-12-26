// The validators and the three proofs (public/consensus.js), one promise of docs/CHARTER.md Part X at a time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PROOFS, KEEPING, changeKeeping, faultsTolerated, canFinalize, networkKind, equalDelegation, overCap, mayDelegate, slashFor, recallDue,
  grantLicence, licenceValid, transferLicence, revokeLicence, mayOperate, mayUploadContract, replayWork, fitsBlock, proveGame, CLASSIC_WORK,
} from '../public/consensus.js';
import { createRun, fromDigits, endState, sizes } from '../public/life.js';
import { mayVote, ENTRENCHED } from '../public/governance.js';
import { genesisPools, mayReceive } from '../public/economy.js';

const DUK = 1_000_000n;
const NOW = Date.UTC(2027, 5, 1), TERM_END = Date.UTC(2030, 0, 1);
const passed = { passed: true };

test('three proofs, three different questions', () => {
  assert.deepEqual(PROOFS.map((p) => p.proof), ['stake', 'nft', 'game']);
  assert.equal(new Set(PROOFS.map((p) => p.asks)).size, 3);
});

test('proof of stake: more than two thirds finalize; four validators survive one failure, one node is a devnet', () => {
  assert.deepEqual([1, 3, 4, 6, 7, 10, 99].map(faultsTolerated), [0, 0, 1, 1, 2, 3, 32]);
  assert.equal(canFinalize(67n, 100n), true);
  assert.equal(canFinalize(66n, 99n), false); // exactly two thirds is not more than two thirds
  assert.equal(canFinalize(0n, 0n), false);
  assert.deepEqual([0, 1, 3, 4, 27].map((n) => networkKind(n)), ['none', 'devnet', 'devnet', 'network', 'network']);
  assert.throws(() => changeKeeping(KEEPING, { minValidators: 1 }), /Four validators/);
  assert.equal(changeKeeping(KEEPING, { maxCommission: 0.05, selfBond: 5n * DUK }).maxCommission, 0.05);
  assert.throws(() => changeKeeping(KEEPING, { maxCommission: 0.5 }), /between/);
  assert.throws(() => changeKeeping(KEEPING, { slashDoubleSign: 0 }), /between/); // lying can never be made free
  assert.throws(() => changeKeeping(KEEPING, { weightByGames: 1 }), /not a rule/);
});

test('what the Assembly delegates from the treasury goes in equal parts, and no validator may grow heavy enough to stop the chain', () => {
  const pool = genesisPools().treasury / 5n; // say a fifth of the treasury, by vote
  const d = equalDelegation(pool, ['a', 'b', 'c', 'd']);
  assert.equal(d.each * 4n + d.left, pool);
  assert.deepEqual(overCap(d.stakes), []);
  // one third or more could halt the chain alone
  assert.deepEqual(overCap({ a: 34n, b: 22n, c: 22n, d: 22n }), ['a']);
  assert.deepEqual(overCap({ a: 33n, b: 23n, c: 22n, d: 22n }), []);
});

test('the cap in numbers: twice an equal share, and always under a third', () => {
  const ten = Object.fromEntries('abcdefghij'.split('').map((k) => [k, 100n]));
  assert.equal(mayDelegate(ten, 'a', 120n), true); // 220 of 1120: 19.6%, exactly twice the equal share of 112 is 224
  assert.equal(mayDelegate(ten, 'a', 130n), false); // 230 of 1130: over twice the equal share of 113
  assert.equal(mayDelegate(ten, 'z', 1n), false);
  assert.equal(mayDelegate(ten, 'a', 0n), false);
  // the Founder's locked pools never stake, whatever the amount (audit D7)
  assert.equal(mayDelegate(ten, 'a', 1n, KEEPING, { from: 'cosmos1team', locked: ['cosmos1team'] }), false);
  assert.equal(mayDelegate(ten, 'a', 1n, KEEPING, { from: 'cosmos1member', locked: ['cosmos1team'] }), true);
  // a devnet has nothing to balance
  assert.deepEqual(overCap({ a: 100n }), []);
  assert.equal(mayDelegate({ a: 1n, b: 1n }, 'a', 1_000n), true);
});

test('a lie costs 5% and the licence for good; staying away costs more each time; three jails in a year go to a vote', () => {
  const stake = 1_000_000n * DUK;
  assert.deepEqual(slashFor('double-sign', stake), { slashed: 50_000n * DUK, jailed: true, licenceRevoked: true });
  assert.deepEqual([1, 2, 3, 4].map((n) => slashFor('downtime', stake, undefined, n).slashed), [1_000n * DUK, 10_000n * DUK, 50_000n * DUK, 50_000n * DUK]);
  assert.deepEqual(slashFor('downtime', stake), { slashed: 1_000n * DUK, jailed: true, licenceRevoked: false });
  assert.throws(() => slashFor(/** @type {any} */ ('rudeness'), stake), /Unknown fault/);
  assert.deepEqual([2, 3].map((n) => recallDue(n)), [false, true]);
});

test('proof of NFT: a licence comes only from a vote, one per operator, never sold or passed on', () => {
  const l = grantLicence({ operator: 'ana', at: NOW, termEnd: TERM_END, vote: passed, held: [] });
  assert.equal(licenceValid(l, NOW), true);
  assert.equal(licenceValid(l, TERM_END), false); // confirmed again with every new Senate
  assert.equal(licenceValid(revokeLicence(l), NOW), false);
  assert.throws(() => grantLicence({ operator: 'bo', at: NOW, termEnd: TERM_END, vote: { passed: false }, held: [] }), /vote of the Assembly/);
  assert.throws(() => grantLicence({ operator: 'bo', at: NOW, termEnd: TERM_END, vote: /** @type {any} */ (null), held: [] }), /vote of the Assembly/);
  assert.throws(() => grantLicence({ operator: 'ana', at: NOW, termEnd: TERM_END, vote: passed, held: [l] }), /One operator/);
  assert.equal(grantLicence({ operator: 'ana', at: NOW, termEnd: TERM_END, vote: passed, held: [revokeLicence(l)] }).operator, 'ana');
  const full = Array.from({ length: 99 }, (_, i) => grantLicence({ operator: `v${i}`, at: NOW, termEnd: TERM_END, vote: passed, held: [] }));
  assert.throws(() => grantLicence({ operator: 'late', at: NOW, termEnd: TERM_END, vote: passed, held: full }), /all are taken/);
  assert.throws(() => transferLicence(), /cannot be sold/);
});

test('to run a validator takes all three proofs, and no seat in the Senate', () => {
  const licence = grantLicence({ operator: 'ana', at: NOW, termEnd: TERM_END, vote: passed, held: [] });
  const voter = { member: true, adult: true, joinedAt: NOW - 400 * 86_400_000, playDays: 30 };
  const ok = { member: true, adult: true, mayVote: mayVote(voter, NOW).ok, senator: false, licence, selfBond: KEEPING.selfBond };
  assert.equal(mayOperate(ok, NOW).ok, true);
  assert.match(mayOperate({ ...ok, mayVote: false }, NOW).why || '', /Proof of game/);
  assert.match(mayOperate({ ...ok, licence: null }, NOW).why || '', /Proof of NFT/);
  assert.match(mayOperate({ ...ok, licence: revokeLicence(licence) }, NOW).why || '', /Proof of NFT/);
  assert.match(mayOperate({ ...ok, selfBond: KEEPING.selfBond - 1n }, NOW).why || '', /Proof of stake/);
  assert.match(mayOperate({ ...ok, senator: true }, NOW).why || '', /senator/);
  assert.equal(mayOperate({ ...ok, adult: false }, NOW).ok, false);
  // a mountain of coins buys nothing without the Assembly's licence
  assert.equal(mayOperate({ ...ok, licence: null, selfBond: 10n ** 18n }, NOW).ok, false);
  assert.ok(ENTRENCHED.includes('no senator runs a validator'));
  // keeping the chain is work, and may be paid; playing is not
  assert.equal(mayReceive({ adult: true, wallet: true }, 'validator-pay'), true);
});

test('contracts reach the chain only by a vote', () => {
  assert.equal(mayUploadContract('assembly-vote'), true);
  for (const by of ['anyone', 'founder', 'senate', 'validator', '']) assert.equal(mayUploadContract(by), false, by);
  assert.ok(ENTRENCHED.includes('contracts are uploaded only by vote'));
});

test('proof of game: the chain replays the game and refuses a false result', () => {
  const blinker = (() => { const c = Array(64).fill(0); c[27] = c[28] = c[29] = 1; return c.join(''); })();
  const empty = '0'.repeat(256);
  const run = createRun(fromDigits(blinker), fromDigits(empty)).finish();
  const truth = { alive: run.alive === true, generations: run.gen };
  assert.equal(truth.alive, true);
  const good = proveGame({ small: blinker, big: empty, claimed: truth });
  assert.deepEqual([good.ok, good.ending], [true, 'loop']);
  // the lie every cheat would tell: "it died" when it lives, or a different length of life
  assert.equal(proveGame({ small: blinker, big: empty, claimed: { alive: false, generations: truth.generations } }).ok, false);
  assert.equal(proveGame({ small: blinker, big: empty, claimed: { alive: true, generations: truth.generations + 1 } }).ok, false);
  // nothing drawn: nothing lives, and the chain says so
  assert.deepEqual(proveGame({ small: '0'.repeat(64), big: empty, claimed: { alive: false, generations: 0 } }).ok, true);
  // malformed games never reach the replay
  assert.match(proveGame({ small: '1', big: empty, claimed: truth }).why || '', /right size/);
  assert.match(proveGame({ small: blinker.replace('1', '2'), big: empty, claimed: truth }).why || '', /right size/);
  assert.match(proveGame({ small: blinker, big: empty, level: 9, claimed: truth }).why || '', /level/);
  assert.match(proveGame({ small: '0'.repeat(256), big: '0'.repeat(1024), level: 1, claimed: truth }).why || '', /world before/);
});

test('proof of game for a continued world: the earlier world’s end is part of the proof', () => {
  const blinker = (() => { const c = Array(64).fill(0); c[27] = c[28] = c[29] = 1; return c.join(''); })();
  const parentEnd = endState(createRun(fromDigits(blinker), fromDigits('0'.repeat(256))).finish());
  const s = sizes(1);
  const game = { small: '0'.repeat(s.small * s.small), big: '0'.repeat(s.big * s.big), level: 1, parentEnd };
  const first = proveGame({ ...game, claimed: { alive: false, generations: 0 } });
  assert.equal(first.ok, false); // the parent's blinker lives on in the new world
  assert.equal(proveGame({ ...game, claimed: { alive: /** @type {boolean} */ (first.alive), generations: /** @type {number} */ (first.generations) } }).ok, true);
});

test('big worlds cost more to replay, so fewer fit in a block', () => {
  assert.equal(replayWork(0), CLASSIC_WORK);
  assert.equal(replayWork(0), 24_576, '1,024 cells for 24 generations');
  assert.equal(replayWork(1), 8 * replayWork(0));
  assert.equal(replayWork(2), 64 * replayWork(0));
  assert.equal(fitsBlock(Array(4069).fill(0)), true);
  assert.equal(fitsBlock(Array(4070).fill(0)), false);
  assert.equal(fitsBlock(Array(63).fill(2)), true);
  assert.equal(fitsBlock(Array(64).fill(2)), false);
});
