// Honours, field grants and the Games of Life (public/civic.js), one promise of docs/CHARTER.md Part XI at a time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CIVIC, changeCivic, HONOURS, awardHonour, transferHonour, strikeHonour, honoursOf, voteWeight, honourMetadata,
  fieldBudget, mayProposeProgramme, checkProgramme, instalments, secondHalfDue,
  GAMES_EVENTS, GAMES_PRIZE, gamesWindow, gamesOn, truceHolds, mayEnter, longLife, sharedWorld, mosaicWinner, gamesHonours,
} from '../public/civic.js';
import { SEATS, electionCalendar, handoverAt, tally, byLot } from '../public/governance.js';
import { genesisPools, mayReceive, spendAllowed, spendKind } from '../public/economy.js';
import { createRun, fromDigits } from '../public/life.js';

const DAY = 86_400_000, DUK = 1_000_000n;
const GENESIS = Date.UTC(2027, 0, 1);
const member = { member: true, adult: true };

test('honours: given once for a recorded fact, never sold or passed on, and a member may say no', () => {
  assert.deepEqual(HONOURS.map((h) => h.key).sort(), ['founder', 'grantee', 'juror', 'panelist', 'player', 'senator', 'translator', 'validator', 'wreath']);
  let held = awardHonour([], { kind: 'juror', to: 'ana', fact: 'jury:482', at: GENESIS }, member);
  assert.equal(held.length, 1);
  assert.equal(awardHonour(held, { kind: 'juror', to: 'ana', fact: 'jury:482', at: GENESIS + DAY }, member), held); // once for each fact
  held = awardHonour(held, { kind: 'juror', to: 'ana', fact: 'jury:483', at: GENESIS + DAY }, member);
  assert.equal(honoursOf(held, 'ana').length, 2);
  assert.equal(awardHonour(held, { kind: 'wreath', to: 'bo', fact: 'games:0:mosaic', at: GENESIS }, { ...member, declines: true }), held);
  assert.throws(() => awardHonour(held, { kind: /** @type {any} */ ('knight'), to: 'ana', fact: 'x', at: 0 }, member), /not an honour/);
  assert.throws(() => awardHonour(held, { kind: 'juror', to: 'kid', fact: 'jury:1', at: 0 }, { member: true, adult: false }), /members/);
  assert.throws(() => awardHonour(held, { kind: 'juror', to: 'ana', fact: ' ', at: 0 }, member), /recorded fact/);
  assert.throws(() => transferHonour(), /cannot be sold/);
  assert.ok(Object.isFrozen(held));
  assert.equal(honourMetadata(held[0]).transferable, false);
  assert.equal(honourMetadata(held[0]).name, 'The pebble');
});

test('honours add no weight to a vote, and there is one first stone', () => {
  let held = awardHonour([], { kind: 'founder', to: 'rtpp', fact: 'genesis', at: GENESIS }, member);
  for (const kind of /** @type {const} */ (['senator', 'validator', 'wreath', 'juror'])) held = awardHonour(held, { kind, to: 'rtpp', fact: `${kind}:1`, at: GENESIS }, member);
  assert.equal(voteWeight(held), 1);
  assert.equal(voteWeight([]), 1);
  assert.throws(() => awardHonour(held, { kind: 'founder', to: 'someone', fact: 'genesis-2', at: GENESIS }, member), /one first stone/);
  // a ballot counts the same whoever cast it: the tally takes whole ballots, never honours
  assert.equal(tally('ordinary', { yes: 51, no: 49 }, 1000).passed, true);
});

test('an honour is taken back only when a jury finds it was given for something that never happened', () => {
  const held = awardHonour([], { kind: 'translator', to: 'ana', fact: 'translation:cs:2027-03', at: GENESIS }, member);
  const which = { kind: /** @type {const} */ ('translator'), to: 'ana', fact: 'translation:cs:2027-03' };
  assert.equal(strikeHonour(held, which, 'false'), held);
  assert.equal(strikeHonour(held, which, 'contested'), held);
  assert.equal(strikeHonour(held, which, 'true').length, 0);
});

test('field grants: every seat gets the same yearly budget, inside the treasury’s ceiling', () => {
  const treasury = genesisPools().treasury;
  const each = fieldBudget(treasury);
  assert.equal(each, treasury * 5n / 100n / 27n);
  assert.ok(each * 27n <= treasury * 5n / 100n);
  // all 27 budgets together are an ordinary spend and well under the yearly ceiling
  assert.equal(spendAllowed(each * 27n, 0n, treasury), true);
  assert.equal(spendKind(each, treasury), 'ordinary');
  assert.equal(fieldBudget(treasury, changeCivic(CIVIC, { fieldsShare: 0 })), 0n);
  assert.throws(() => changeCivic(CIVIC, { fieldsShare: 0.5 }), /between/);
  assert.throws(() => changeCivic(CIVIC, { prize: 100 }), /not a rule/);
});

test('who may propose a field’s programme: its senator, the Founder while he steers, and always the members', () => {
  assert.equal(mayProposeProgramme({ by: 'senator', seat: 'music', holdsSeat: 'music' }).ok, true);
  assert.match(mayProposeProgramme({ by: 'senator', seat: 'music', holdsSeat: 'law' }).why || '', /own field/);
  assert.equal(mayProposeProgramme({ by: 'founder', seat: 'music', founding: true }).ok, true);
  assert.equal(mayProposeProgramme({ by: 'founder', seat: 'music', founding: false }).ok, false);
  assert.equal(mayProposeProgramme({ by: 'initiative', seat: 'music' }).ok, true);
  assert.equal(mayProposeProgramme({ by: 'initiative', seat: 'alchemy' }).ok, false);
  for (const s of SEATS) assert.equal(mayProposeProgramme({ by: 'initiative', seat: s.key }).ok, true);
});

test('a programme pays for open work, within the budget, and never those who propose programmes', () => {
  const budget = 1_000n * DUK;
  const receiver = { adult: true, wallet: true, senator: false };
  const grant = (to, amount, extra = {}) => ({ to, amount, purpose: 'Translate the handbook into Greek', open: true, receiver, ...extra });
  const good = checkProgramme({ seat: 'languages', grants: [grant('ana', 250n * DUK), grant('bo', 100n * DUK)], budget });
  assert.deepEqual([good.ok, good.total], [true, 350n * DUK]);
  const no = (grants, re, extra = {}) => assert.match(checkProgramme({ seat: 'languages', grants, budget, ...extra }).why || '', re);
  no([grant('ana', 251n * DUK)], /at most 25%/);
  no([grant('ana', 250n * DUK)], /what is left/, { alreadyGranted: 800n * DUK });
  no([grant('ana', 100n * DUK, { open: false })], /published for everyone/);
  no([grant('ana', 100n * DUK, { purpose: '' })], /what will be made/);
  no([grant('ana', 100n * DUK, { receiver: { ...receiver, senator: true } })], /senator/);
  no([grant('ana', 100n * DUK, { receiver: { ...receiver, founderInFoundingTerm: true } })], /Founder/);
  no([grant('ana', 100n * DUK, { receiver: { ...receiver, adult: false } })], /adults/);
  no([grant('ana', 100n * DUK, { receiver: { ...receiver, wallet: false } })], /adults with a wallet/);
  no([grant('ana', 100n * DUK), grant('ana', 50n * DUK)], /One grant per person/);
  no([grant('ana', 0n)], /amount/);
  no([], /at least one/);
  assert.equal(checkProgramme({ seat: 'alchemy', grants: [grant('ana', 1n)], budget }).ok, false);
});

test('a grant is paid in two halves, the second only when the work is published', () => {
  assert.deepEqual(instalments(101n), [50n, 51n]);
  assert.equal(instalments(250n * DUK)[0] + instalments(250n * DUK)[1], 250n * DUK);
  assert.equal(secondHalfDue({ published: false }), false);
  assert.equal(secondHalfDue({ published: true }), true);
  assert.equal(secondHalfDue({ published: true, struck: true }), false);
});

test('the Games are held in the middle of every term, far from the elections, and their truce stops only the Senate’s new proposals', () => {
  const w0 = gamesWindow(GENESIS, 0), w1 = gamesWindow(GENESIS, 1);
  assert.equal(new Date(w0.opens).toISOString().slice(0, 7), '2028-07');
  assert.equal(w0.closes - w0.opens, 30 * DAY);
  assert.equal(new Date(w1.opens).toISOString().slice(0, 7), '2031-07');
  assert.ok(w0.closes < electionCalendar(handoverAt(GENESIS)).nominationsOpen);
  assert.equal(gamesOn(GENESIS, w0.opens), true);
  assert.equal(gamesOn(GENESIS, w0.closes), false);
  assert.equal(gamesOn(GENESIS, GENESIS), false);
  assert.equal(truceHolds('senate-proposal'), true);
  for (const a of ['initiative', 'vote', 'election', 'recall', 'emergency-pause', 'leave', 'petition']) assert.equal(truceHolds(a), false, a);
  assert.equal(mayEnter(member, w0.opens + DAY, w0), true);
  assert.equal(mayEnter(member, w0.opens - 1, w0), false);
  assert.equal(mayEnter({ member: true, adult: false }, w0.opens + DAY, w0), false);
  assert.throws(() => gamesWindow(GENESIS, -1), /counted from 0/);
  assert.throws(() => changeCivic(CIVIC, { gamesDays: 365 }), /between/);
});

// A few small worlds for the events, each run by the game's own rules to learn its true result.
const drawing = (cells, size = 8) => { const c = Array(size * size).fill(0); for (const [x, y] of cells) c[y * size + x] = 1; return c.join(''); };
const EMPTY16 = '0'.repeat(256);
const truth = (small) => { const run = createRun(fromDigits(small), fromDigits(EMPTY16)).finish(); return { alive: run.alive === true, generations: run.gen, ending: run.ending }; };
const BLOCK = drawing([[3, 3], [4, 3], [3, 4], [4, 4]]); // still at once
const BLINKER = drawing([[2, 3], [3, 3], [4, 3]]); // repeats after two
const TEE = drawing([[2, 2], [3, 2], [4, 2], [3, 3]]); // a T of four: it grows into a traffic light of four blinkers, and settles last within the 33 generations

test('the long life: the chain replays every entry; the longest life that settles wins, and a lie counts for nothing', () => {
  const w = gamesWindow(GENESIS, 0), at = w.opens + DAY;
  const block = truth(BLOCK), blinker = truth(BLINKER), tee = truth(TEE);
  assert.ok(tee.generations > blinker.generations && blinker.generations > block.generations);
  assert.notEqual(tee.ending, 'restless');
  const entries = [
    { by: 'ana', small: BLOCK, big: EMPTY16, at, claimed: block },
    { by: 'bo', small: BLINKER, big: EMPTY16, at, claimed: blinker },
    { by: 'cy', small: TEE, big: EMPTY16, at: at + DAY, claimed: tee },
    { by: 'dee', small: BLOCK, big: EMPTY16, at, claimed: { alive: true, generations: 599 } }, // a lie: refused by the replay
    { by: 'eve', small: TEE, big: EMPTY16, at: w.opens - DAY, claimed: tee }, // before the Games
    { by: 'ana', small: BLINKER, big: EMPTY16, at: at + DAY, claimed: blinker }, // Ana's better entry counts
  ];
  const r = longLife(entries, w, 'beacon');
  assert.deepEqual([r.winner, r.generations], ['cy', tee.generations]);
  assert.deepEqual(r.entrants, ['ana', 'bo', 'cy']);
  // a tie in generations: fewer starting cells first, then whoever was first
  const tie = longLife([{ by: 'late', small: BLINKER, big: EMPTY16, at: at + DAY, claimed: blinker }, { by: 'early', small: BLINKER, big: EMPTY16, at, claimed: blinker }], w, 'beacon');
  assert.equal(tie.winner, 'early');
  assert.equal(longLife([], w, 'beacon').winner, null);
});

test('the shared world: the world most members grew wins, and they win together', () => {
  const w = gamesWindow(GENESIS, 0), at = w.opens + DAY;
  const r = sharedWorld([
    { board: 'L-AAA', by: 'ana', at, generations: 700 }, { board: 'L-AAA', by: 'bo', at: at + DAY, generations: 1500 }, { board: 'L-AAA', by: 'ana', at: at + 2 * DAY, generations: 2000 },
    { board: 'L-BBB', by: 'cy', at, generations: 9000 }, { board: 'L-BBB', by: 'cy', at: at + DAY, generations: 9900 },
    { board: 'L-CCC', by: 'dee', at: w.closes + DAY, generations: 5 },
  ], w, 'beacon');
  assert.deepEqual([r.board, r.winners], ['L-AAA', ['ana', 'bo']]);
  assert.deepEqual(r.entrants, ['ana', 'bo', 'cy']);
  // as many members: the world that lived longer
  const tie = sharedWorld([{ board: 'x', by: 'a', at, generations: 10 }, { board: 'y', by: 'b', at, generations: 20 }], w, 'beacon');
  assert.equal(tie.board, 'y');
  assert.deepEqual(sharedWorld([], w, 'beacon'), { board: null, winners: [], entrants: [] });
});

test('the mosaic: one entry and one ballot each, your own entry does not count, a struck entry is out, a tie goes to the lot', () => {
  const entries = [{ id: 'm1', by: 'ana' }, { id: 'm2', by: 'bo' }, { id: 'm3', by: 'cy' }, { id: 'm4', by: 'ana' }];
  const ballots = [
    { by: 'ana', approves: ['m1', 'm2'] }, // her own m1 counts for nothing
    { by: 'bo', approves: ['m1', 'm3'] }, { by: 'cy', approves: ['m1'] }, { by: 'dee', approves: ['m2', 'm2', 'm9'] },
    { by: 'dee', approves: ['m3'] }, // a second ballot from the same member is not counted
  ];
  const r = mosaicWinner(entries, ballots, 'beacon');
  assert.deepEqual(r.approvals, { m1: 2, m2: 2, m3: 1 });
  // m1 and m2 are level: the lot decides, and anyone can redo the draw
  const first = byLot(['m1', 'm2', 'm3'], 'beacon').find((id) => id !== 'm3');
  assert.equal(r.entry, first);
  assert.equal(r.winner, first === 'm1' ? 'ana' : 'bo');
  assert.deepEqual(r.entrants, ['ana', 'bo', 'cy']);
  const struck = mosaicWinner(entries, ballots, 'beacon', ['m1', 'm4']);
  assert.deepEqual([struck.winner, struck.entry], ['bo', 'm2']);
  assert.deepEqual(mosaicWinner([], [], 'beacon'), { winner: null, entry: null, approvals: {}, entrants: [] });
});

test('the Games give an olive wreath and a place at the starting line, and never a single dukát', () => {
  assert.equal(GAMES_EVENTS.length, 3);
  assert.match(GAMES_PRIZE, /nothing else/);
  const awards = gamesHonours(0, {
    'long-life': { winners: ['cy'], entrants: ['ana', 'bo', 'cy'] },
    'shared-world': { winners: ['ana', 'bo'], entrants: ['ana', 'bo', 'cy'] },
  }, GENESIS);
  assert.deepEqual(awards.filter((a) => a.kind === 'wreath').map((a) => [a.to, a.fact]), [['cy', 'games:0:long-life'], ['ana', 'games:0:shared-world'], ['bo', 'games:0:shared-world']]);
  assert.deepEqual(awards.filter((a) => a.kind === 'player').map((a) => a.to), ['ana', 'bo', 'cy']);
  let held = /** @type {readonly import('../public/civic.js').Honour[]} */ ([]);
  for (const a of awards) held = awardHonour(held, a, member);
  assert.equal(held.length, 6);
  assert.equal(mayReceive({ adult: true, wallet: true }, 'reward-for-playing'), false);
  // nothing in the Games' vocabulary names a protected word
  const words = JSON.stringify([GAMES_EVENTS, GAMES_PRIZE, HONOURS]).toLowerCase();
  for (const w of ['olymp', 'torch', 'rings']) assert.equal(words.includes(w), false, w);
});
