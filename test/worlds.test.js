// Growing worlds and teams: a player continues someone's world on a board twice as wide, with twice the generations.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../server/server.js';
import { gameProof } from '../server/dao.js';
import { createWorld, createRun, placeContinued, sizes, mosaic, fromDigits, endState, step, MAX_LEVEL } from '../public/life.js';

const server = createServer({ dbPath: ':memory:', pipWriter: null });
await new Promise((resolve) => server.listen(0, resolve));
const base = `http://localhost:${server.address().port}/api`;
test.after(() => server.close());
const post = (body) => fetch(`${base}/mosaics`, { method: 'POST', body: JSON.stringify(body) });
const square = (n, cells) => { const g = '0'.repeat(n * n).split(''); for (const [x, y] of cells) g[y * n + x] = '1'; return g.join(''); };

test('colour never changes who lives: a new cell takes most of its parents’ colour', () => {
  const n = 8, g = new Uint8Array(n * n);
  g[1 * n + 1] = 1; g[1 * n + 2] = 2; g[1 * n + 3] = 2; // red, green, green in a row: a blinker
  const next = step(g, n);
  assert.deepEqual([next[0 * n + 2], next[1 * n + 2], next[2 * n + 2]], [2, 2, 2], 'the two born cells are green, the middle one stays green');
  const black = step(g.map((v) => (v ? 1 : 0)), n);
  assert.deepEqual([...next].map((v) => (v ? 1 : 0)), [...black], 'same shape as in black and white');
});

test('a continued world grows from where the other one ended, and anyone can check it', async () => {
  const red = await (await post({ small: square(8, [[0, 0], [1, 0], [0, 1], [1, 1]]), big: '0'.repeat(256), guess: 'lives', team: 'red' })).json();
  const first = await (await fetch(`${base}/mosaics/${red.id}`)).json();
  assert.deepEqual([first.level, first.size, first.team, first.end.length], [0, 32, 'red', 1024]);
  assert.match(first.end, /^[01]+$/, 'red cells are 1');

  // Level 1: drawings of 16 x 16 and 32 x 32, a 64 x 64 board, 48 generations.
  const { small, big, board, cap } = sizes(1);
  assert.deepEqual([small, big, board, cap], [16, 32, 64, 48]);
  const s = square(16, [[5, 5], [6, 5], [7, 5]]), b = square(32, [[3, 3], [4, 3], [3, 4], [4, 4]]);
  const grown = await (await post({ parent: red.id, small: s, big: b, guess: 'dies', team: 'blue' })).json();
  assert.deepEqual([grown.level, grown.size, grown.parent, grown.team, grown.levels.length], [1, 64, red.id, 'blue', 4096]);
  // The same game, played here: the server decided it from the drawings and how the earlier world ended.
  const run = createWorld(placeContinued(fromDigits(first.end), fromDigits(s), fromDigits(b), 1, 3), board, cap).finish();
  assert.deepEqual([grown.alive, grown.generations, grown.levels], [run.alive, run.gen, mosaic(run)]);
  const detail = await (await fetch(`${base}/mosaics/${grown.id}`)).json();
  assert.equal(gameProof({ ...detail, parentId: detail.parent }), grown.proof, 'the fingerprint covers the parent and level too');
  assert.equal(detail.end, endState(run));
  assert.ok(detail.end.includes('1') && detail.end.includes('3'), 'red from the first world and blue from the new drawings');

  // The gallery shows big worlds shrunk to 32 x 32, without their drawings.
  const listed = (await (await fetch(`${base}/mosaics`)).json()).mosaics.find((m) => m.id === grown.id);
  assert.deepEqual([listed.levels.length, listed.preview, 'small' in listed], [1024, true, false]);

  // It can grow once more (128 x 128 in Alpha), then no further.
  const s2 = '0'.repeat(32 * 32), b2 = square(64, [[0, 0], [1, 0], [0, 1], [1, 1]]);
  const third = await (await post({ parent: grown.id, small: s2, big: b2, guess: 'lives', team: 'green' })).json();
  assert.deepEqual([third.level, third.size], [2, 128]);
  assert.equal(MAX_LEVEL, 2);
  assert.equal((await post({ parent: third.id, small: '0'.repeat(64 * 64), big: '0'.repeat(128 * 128), guess: 'lives' })).status, 400);
  assert.equal((await post({ parent: red.id, small: '0'.repeat(64), big: '0'.repeat(256), guess: 'lives' })).status, 400, 'a continued world needs the bigger drawings');
  assert.equal((await post({ parent: 'L-NOPE22', small: s, big: b, guess: 'lives' })).status, 404);
});

test('teams race: wins count for the colour each player chose', async () => {
  const tag = (c) => c.repeat(16);
  const block = '11000000' + '11000000' + '0'.repeat(48);
  await post({ small: block, big: '0'.repeat(256), guess: 'lives', tag: tag('1'), team: 'red' });
  await post({ small: block, big: '0'.repeat(256), guess: 'dies', tag: tag('2'), team: 'green' });
  await post({ small: block, big: '0'.repeat(256), guess: 'lives', tag: tag('3'), team: 'purple' }); // not a team: counts for nobody
  const { teams } = await (await fetch(`${base}/world`)).json();
  assert.deepEqual(teams, { red: { games: 1, wins: 1 }, green: { games: 1, wins: 0 }, blue: { games: 0, wins: 0 } });
});

test('player numbers are handed out once each and shown on the leaderboard as name_number', async () => {
  const own = createServer({ dbPath: ':memory:', pipWriter: null }); // its own server: the request limit is per server
  await new Promise((resolve) => own.listen(0, resolve));
  const base = `http://localhost:${own.address().port}/api`, post = (body) => fetch(`${base}/mosaics`, { method: 'POST', body: JSON.stringify(body) });
  test.after(() => own.close());
  const numbers = new Set();
  for (let i = 0; i < 20; i++) numbers.add((await (await fetch(`${base}/player-ids`, { method: 'POST' })).json()).id);
  assert.equal(numbers.size, 20);
  const [mine] = numbers;
  const block = '11000000' + '11000000' + '0'.repeat(48);
  await post({ small: block, big: '0'.repeat(256), guess: 'lives', tag: 'f'.repeat(16), userId: mine });
  const row = (await (await fetch(`${base}/leaderboard`)).json()).players.find((p) => p.handle.endsWith(`_${mine}`));
  assert.match(row.handle, /^[A-Z][a-z]+[A-Z][a-z]+_\d+_\d{6}$/);
  const stolen = await (await post({ small: block, big: '0'.repeat(256), guess: 'lives', tag: 'e'.repeat(16), userId: mine })).json();
  assert.equal(stolen.userId, null, 'another player cannot use a number that is taken');
});

test('the classic game keeps its exact results', () => {
  const small = new Uint8Array(64); [9, 10, 11].forEach((i) => (small[i] = 1));
  const run = createRun(small, new Uint8Array(256), 2).finish();
  assert.deepEqual([run.alive, run.ending, run.gen], [true, 'loop', 2]);
});

test('a shared glider starts at 24 and doubles through both continuations, regardless of client limits', async () => {
  // A separate store keeps these boards out of the team standings tested above.
  const instance = createServer({ dbPath: ':memory:', pipWriter: null });
  await new Promise(resolve => instance.listen(0, '127.0.0.1', resolve));
  try {
    let parent;
    for (const [level, generations] of [24, 48, 96].entries()) {
      const { small, big } = sizes(level);
      const response = await fetch('http://127.0.0.1:' + instance.address().port + '/api/mosaics', {
        method: 'POST', body: JSON.stringify({ parent, small: square(small, []),
          big: square(big, [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]]),
          guess: 'lives', cap: 33, generations: 33 }),
      });
      assert.equal(response.status, 201);
      const result = await response.json();
      assert.equal(result.generations, generations);
      parent = result.id;
    }
  } finally { instance.close(); }
});
