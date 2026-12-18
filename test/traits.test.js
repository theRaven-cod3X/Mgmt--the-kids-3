// World facts: measured from a world's run, the same on the device and on the server, and only ever about the world.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, endState, N as SIDE, CAP } from '../public/life.js';
import { worldFacts, shapeKey, groups, symmetryOf, isFacts, BADGES } from '../public/traits.js';
import { createServer } from '../server/server.js';

const N = 32;
/** @param {[number, number][]} cells @param {[number, number]} [at] */
const boardWith = (cells, at = [10, 10]) => { const b = new Uint8Array(N * N); for (const [x, y] of cells) b[(y + at[1]) * N + x + at[0]] = 1; return b; };
const measure = (/** @type {Uint8Array} */ b) => worldFacts(createWorld(b.slice(), N, 600).finish(), b);

test('a shape has one name however it is turned, mirrored or moved', () => {
  const glider = /** @type {[number, number][]} */ ([[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]]);
  const mirrored = glider.map(([x, y]) => /** @type {[number, number]} */ ([-x, y]));
  const turned = glider.map(([x, y]) => /** @type {[number, number]} */ ([y, -x]));
  const moved = glider.map(([x, y]) => /** @type {[number, number]} */ ([x + 7, y - 3]));
  assert.equal(shapeKey(mirrored), shapeKey(glider));
  assert.equal(shapeKey(turned), shapeKey(glider));
  assert.equal(shapeKey(moved), shapeKey(glider));
  assert.notEqual(shapeKey([[0, 0], [1, 0], [2, 0]]), shapeKey(glider));
});

test('the patterns left at the end are named: blocks, blinkers in either phase, gliders, beacons', () => {
  const two = boardWith([[0, 0], [1, 0], [0, 1], [1, 1], [10, 0], [10, 1], [10, 2]]); // a block and a standing blinker
  assert.deepEqual(measure(two).patterns, { block: 1, blinker: 1 });
  const beacon = boardWith([[0, 0], [1, 0], [0, 1], [1, 1], [2, 2], [3, 2], [2, 3], [3, 3]]);
  assert.deepEqual(measure(beacon).patterns, { beacon: 1 });
  const glider = measure(boardWith([[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]]));
  assert.deepEqual(glider.patterns, { glider: 1 });
  assert.ok(glider.badges.includes('glider'));
  // groups follow the board round its wrapping edges: a block split by the edge is still one block
  const edge = new Uint8Array(N * N);
  for (const [x, y] of [[N - 1, 5], [0, 5], [N - 1, 6], [0, 6]]) edge[y * N + x] = 1;
  assert.equal(groups(edge, N).length, 1);
  assert.equal(shapeKey(groups(edge, N)[0]), shapeKey([[0, 0], [1, 0], [0, 1], [1, 1]]));
});

test('five cells, a long story: the R-pentomino is a Methuselah and a boom, still changing when the 24 generations are up', () => {
  const f = worldFacts(createWorld(boardWith([[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]], [14, 14]), SIDE, CAP).finish(), boardWith([[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]], [14, 14]));
  assert.equal(f.startCells, 5);
  assert.equal(f.generations, 24);
  assert.equal(f.ending, 'restless');
  for (const badge of ['methuselah', 'boom']) assert.ok(f.badges.includes(/** @type {any} */ (badge)), badge);
  // Run longer, it settles into a zoo: and then it is no Methuselah, because it is no longer changing.
  const long = measure(boardWith([[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]], [14, 14]));
  assert.ok(long.generations >= 200 && long.badges.includes('wide') && !long.badges.includes('methuselah'));
  assert.ok(f.peakCells > 20 && f.peakAt > 0 && f.peakAt <= f.generations);
  assert.ok(f.territory <= N * N && f.territoryShare === Math.round((f.territory / (N * N)) * 100));
  assert.ok(isFacts(f));
});

test('how a world ends gives its first badge, and a symmetric start is noticed', () => {
  assert.equal(measure(boardWith([[0, 0]])).badges[0], 'empty-sky');
  assert.equal(measure(boardWith([[0, 0], [1, 0], [0, 1], [1, 1]])).badges[0], 'still-life');
  assert.equal(measure(boardWith([[0, 0], [1, 0], [2, 0]])).badges[0], 'heartbeat');
  assert.equal(measure(boardWith([[0, 0], [1, 0], [2, 0]])).period, 2);
  assert.equal(symmetryOf(boardWith([[0, 0], [1, 0], [2, 0]]), N), 'mirror');
  assert.equal(symmetryOf(boardWith([[0, 0], [1, 1]]), N), 'mirror');
  assert.equal(symmetryOf(boardWith([[0, 0], [1, 0], [1, 1], [2, 1]]), N), 'turn'); // an S: the same turned half way round, never a mirror
  assert.equal(symmetryOf(boardWith([[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]]), N), null);
});

test('measuring changes nothing about the run, and an unfinished world is not measured', () => {
  let seed = 5;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 10; i++) {
    const b = Uint8Array.from({ length: N * N }, () => (rand() < 0.3 ? 1 : 0));
    const run = createWorld(b.slice(), N, 600).finish();
    // the same end as running the rules by hand
    let g = b.slice();
    for (let k = 0; k < run.gen; k++) g = step(g, N);
    assert.equal(endState(run), endState({ ...run, board: g }));
    const f = worldFacts(run, b);
    assert.equal(f.generations, run.gen);
    assert.ok(f.peakCells >= f.startCells && f.peakCells >= f.endCells);
  }
  assert.throws(() => worldFacts(createWorld(boardWith([[0, 0], [1, 0], [2, 0]]), N, 600), new Uint8Array(N * N)), /when it has finished/);
});

test('facts are about the world only, and the browser refuses facts in any other shape', () => {
  const f = measure(boardWith([[0, 0], [1, 0], [0, 1], [1, 1]]));
  assert.deepEqual(Object.keys(f).sort(), ['badges', 'endCells', 'ending', 'generations', 'patterns', 'peakAt', 'peakCells', 'period', 'startCells', 'symmetry', 'territory', 'territoryShare']);
  assert.ok(isFacts(f));
  assert.equal(isFacts({ ...f, badges: ['champion'] }), false);
  assert.equal(isFacts({ ...f, peakCells: -1 }), false);
  assert.equal(isFacts({ ...f, patterns: { 'a player': 1 } }), false);
  assert.equal(isFacts(null), false);
  for (const name of Object.values(BADGES)) assert.ok(name.length < 24, name);
});

test('the server sends a shared game back with its facts, measured as the device measures them', async () => {
  const server = createServer({ dbPath: ':memory:', minGroup: 1 });
  await new Promise((resolve) => server.listen(0, () => resolve(undefined)));
  try {
    const address = /** @type {import('node:net').AddressInfo} */ (server.address());
    const small = '11000000' + '11000000' + '0'.repeat(48);
    const res = await fetch(`http://localhost:${address.port}/api/mosaics`, { method: 'POST', body: JSON.stringify({ small, big: '0'.repeat(256), guess: 'lives' }) });
    assert.equal(res.status, 201);
    const game = await res.json();
    assert.ok(isFacts(game.facts));
    assert.deepEqual(game.facts.patterns, { block: 1 });
    assert.equal(game.facts.generations, game.generations);
    // the facts are not stored: the gallery's copy has none
    const one = await (await fetch(`http://localhost:${address.port}/api/mosaics/${game.id}`)).json();
    assert.equal('facts' in one, false);
  } finally { server.close(); }
});
