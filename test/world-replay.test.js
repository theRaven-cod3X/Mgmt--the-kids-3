import test from 'node:test';
import assert from 'node:assert/strict';
import { exampleFrames } from '../public/jury.js';
import { replayCollection, verifyReplay } from '../public/world-replay.js';
import { dayProof } from '../server/dao.js';

// The same three drawings as Pip's example. Mix colours, predictions, and
// the order of the pattern names as can happen on a database round trip.
const ids = ['L-AAA222', 'L-BBB333', 'L-CCC444'];
const expected = exampleFrames();
const facts = [
  { ending: 'still', period: 1, startCells: 4, territory: 4, patterns: { block: 1 }, symmetry: 'mirror',
    badges: ['still-life', 'mirror'] },
  { ending: 'loop', period: 2, startCells: 7, territory: 9, patterns: { block: 1, blinker: 1 }, symmetry: null,
    badges: ['heartbeat'] },
  { ending: 'restless', period: 0, startCells: 12, territory: 148, patterns: { glider: 1, block: 1, blinker: 1 }, symmetry: null,
    badges: ['still-going', 'methuselah', 'glider', 'zoo'] },
];
const path = ids.map((id, i) => ({ id, root: ids[0], facts: { schema: 1, ...facts[i], generations: [1, 2, 132][i],
  endCells: facts[i].startCells, peakCells: facts[i].startCells, peakAt: 0, territoryShare: i === 2 ? 1 : 0 } }));
const small = [[0, 1, 8, 9], [0, 1, 2], [1, 34, 64, 65, 66]].map((indices, level) => {
  const cells = Array((8 << level) ** 2).fill('0');
  for (const index of indices) cells[index] = '1';
  return cells.join('');
});
const games = ids.map((id, i) => Object.freeze({
  id, shared: true, parent: ids[i - 1] ?? null, parentPublic: i > 0, size: 32 << i, level: i,
  small: small[i],
  big: '0'.repeat((16 << i) ** 2), team: ['green', 'blue', 'red'][i], ...expected[i],
  guess: i === 1 ? 'dies' : 'lives', right: i !== 1,
}));
const [a, b, c] = path;
const [first, second, third] = games;
const mismatch = { status: 'mismatch' };
const receipted = path.map((row, i) => {
  const { parent, right, guess } = games[i];
  const day = '2030-07-0' + (i + 1);
  const proof = dayProof({ ...games[i], parentId: parent, alive: right === (guess === 'lives'), createdAt: day + 'T20:45:00.000Z' });
  return { ...row, receipt: { day, proof } };
});

test('the private replay checks both receipt formats on this device without a lookup', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected lookup'));
  const verified = { status: 'matched', frames: expected, confirmed: true };
  assert.deepEqual(await verifyReplay(receipted, [second, first, third]), verified);
  assert.deepEqual(await verifyReplay(path, games), { ...verified, confirmed: false });
  const olderParent = [a, ...receipted.slice(1)];
  assert.deepEqual(await verifyReplay(olderParent, games), { ...verified, confirmed: false });
  assert.deepEqual(await verifyReplay(olderParent, [first]), { status: 'missing' });
  // The same images could be played with another prediction.
  const different = [first, { ...second, guess: 'lives', right: true }, third];
  assert.equal(replayCollection(path, different).status, 'matched');
  assert.deepEqual(await verifyReplay(olderParent, different), mismatch);
  for (const change of [{ day: '2030-07-04' }, { proof: 'a'.repeat(64) }]) {
    const changed = { ...a, receipt: { ...receipted[0].receipt, ...change } };
    assert.deepEqual(await verifyReplay([changed], games), mismatch);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('a platform that cannot compute a digest may show only a limited check', async t => {
  t.mock.method(crypto.subtle, 'digest', async () => { throw Error('unavailable'); });
  assert.deepEqual(await verifyReplay(receipted, games), { status: 'matched', frames: expected, confirmed: false });
});

test('one to three revisions reconstruct the saved thumbnails without a lookup or personal fields', t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected network request'));
  const extra = { id: 'L-DDD555', parent: first.id, shared: false };
  const guarded = { ...first,
    get at() { throw new Error('A replay should not read a timestamp.'); },
    get deleteToken() { throw new Error('A replay should not read deletion data.'); } };
  const local = Object.freeze([third, extra, second, guarded]);
  for (const length of [1, 2, 3]) {
    const result = replayCollection(Object.freeze(path.slice(0, length)), local);
    assert.deepEqual(result, { status: 'matched', frames: expected.slice(0, length) });
    assert.ok(Object.isFrozen(result.frames) && result.frames.every(Object.isFrozen));
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('an expired or missing local result gives no partial history', () => {
  for (const subset of [[], [first, second], [first, third], [second, third]]) {
    assert.deepEqual(replayCollection(path, subset), { status: 'missing' });
  }
});

test('a shared game can die out, including a game without a team', () => {
  const picture = Array(1024).fill('0');
  for (const cell of [387, 389, 391]) picture[cell] = '3';
  const levels = picture.join('');
  const local = { ...first, small: '10101'.padEnd(64, '0'), guess: 'dies', team: null, levels };
  const row = { ...a, facts: { ...a.facts, ending: 'empty', period: 0, startCells: 3, endCells: 0, peakCells: 3,
    territory: 3, patterns: {}, badges: ['empty-sky', 'mirror'] } };
  assert.deepEqual(replayCollection([row], [local]), { status: 'matched', frames: [{ levels, generations: 1 }] });
});

test('two valid still lifes are not a growing NFT history', () => {
  const picture = Array(1024).fill('0');
  for (const cell of [148, 193, 194]) picture[cell] = '4';
  const repeated = { ...second, small: '110000000000000011'.padEnd(256, '0'), generations: 1, levels: picture.join('') };
  const row = { ...b, facts: { ...a.facts, startCells: 8, endCells: 8, peakCells: 8,
    territory: 8, patterns: { block: 2 }, symmetry: 'turn' } };
  assert.deepEqual(replayCollection([a, row], [first, repeated]), mismatch);
});

test('the account must supply a single increasing root-first path', () => {
  for (const bad of [[], [b], [a, b, c, c], [a, { ...b, id: a.id }], [a, { ...b, root: null }],
    [a, { ...b, root: b.id }], [a, c, b], [a, { ...b, facts: a.facts }], [a, c],
    [{ ...a, root: 'other', id: 'other' }], [null], [a, { ...b, facts: null }]]) {
    assert.deepEqual(replayCollection(bad, games), mismatch);
  }
  assert.deepEqual(replayCollection(path, [...games, second]), mismatch);
});

test('a different outcome, thumbnail, drawing, parent or local eligibility fails the whole replay', () => {
  const altered = '0'.repeat(1024);
  for (const change of [{ shared: false }, { versus: true }, { parent: c.id }, { parentPublic: false },
    { level: 2 }, { size: 32 }, { team: 'other' }, { guess: 'unknown' }, { right: true }, { generations: 3 },
    { small: '1' }, { small: '10101'.padEnd(256, '0') }, { big: 'x'.repeat(1024) }, { levels: altered }]) {
    assert.deepEqual(replayCollection(path, [first, { ...second, ...change }, third]), mismatch);
  }
});

test('a matching thumbnail is insufficient if any recorded measurement differs', () => {
  for (const change of [{ schema: 2 }, { generations: 2 }, { ending: 'loop' }, { period: 2 },
    { startCells: 3 }, { endCells: 3 }, { peakCells: 7 }, { peakAt: 1 }, { territory: 5 }, { territoryShare: 1 },
    { patterns: { block: 2 } }, { patterns: { block: 1, blinker: 1 } }, { symmetry: 'turn' },
    { badges: ['still-life'] }, { badges: ['mirror', 'still-life'] }]) {
    assert.deepEqual(replayCollection([{ ...a, facts: { ...a.facts, ...change } }], games), mismatch);
  }
});
