import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createPreview, createWorld, endState, fromDigits, place, placeContinued, sizes, step } from '../public/life.js';
import { KEEPING, proveGame } from '../public/consensus.js';
import { nextWorld } from '../server/life-chain/world.js';

const root = '0'.repeat(64);

test('one committed generation at a time, independent of clock, object key order or local state', () => {
  const first = nextWorld(null, root);
  assert.equal(first.cells, '1111000101000101011011101111001111001110000110001111110000001000');
  assert.equal(first.digest, 'dbe1a0531b059d24e2102da2abdbd681748c76495754d6a93dfc4de4fa5ea679');
  assert.notEqual(nextWorld(null, '1'.repeat(64)).digest, first.digest);
  const copy = JSON.parse(JSON.stringify(first));
  const next = nextWorld(first, first.digest);
  assert.deepEqual(first, copy);
  assert.deepEqual(next, nextWorld(Object.fromEntries(Object.entries(copy).reverse()), first.digest));
  assert.equal(next.cells, step(fromDigits(first.cells), 8).join(''));
  assert.equal(next.generation, 2);
});

test('a complete cycle replays as two standalone previews and three legal Life layouts', () => {
  // Independent reproduction of the synthetic inputs for this fixed trace.
  function draw(seed, side) {
    const bytes = [];
    for (let i = 0; i < side ** 2; i += 32) {
      bytes.push(...createHash('sha256').update(JSON.stringify(['life-world/1', 'drawing', seed, side, i])).digest());
    }
    return Uint8Array.from(bytes, byte => Number(byte < 80));
  }
  let prev = null;
  // The game's own preview and run lengths (public/life.js), so the chain follows the game.
  const { hints } = sizes();
  const stages = [[-2, 8, hints[0]], [-1, 16, hints[1]], ...[0, 1, 2].map(l => [l, sizes(l).board, sizes(l).cap])];
  for (const [level, side, limit] of stages) {
    const seed = level > 0 ? prev.digest : root;
    const parentEnd = level > 0 ? prev.cells : null;
    const initial = level >= 0 ? sizes(level) : null;
    const small = initial && draw(seed, initial.small), big = initial && draw(seed, initial.big);
    const start = level < 0 ? draw(seed, side) : level === 0 ? place(small, big, 1)
      : placeContinued(fromDigits(parentEnd), small, big, level, level + 1);
    const run = createWorld(start, side, limit);
    assert.ok(side * side * limit <= KEEPING.blockWork);
    for (let i = 1; i <= limit; i++) {
      const current = nextWorld(prev, prev?.digest ?? root);
      assert.deepEqual([current.side, current.seed, current.limit, current.generation], [side, seed, limit, i]);
      assert.equal(current.cells, endState(run.tick()));
      assert.equal(current.ending, i < limit ? null : 'restless');
      assert.ok(JSON.stringify(current).length < 40000); // 33 full-board repeat keys at 32 × 32 still fit a block
      prev = current;
    }
    assert.equal(prev.ending, run.finish().ending);
    if (level < 0) {
      const preview = createPreview(start, side, limit);
      while (!preview.done) preview.tick();
      assert.equal(prev.cells, preview.board.join(''));
    } else {
      const claimed = { alive: run.alive, generations: prev.generation };
      assert.equal(proveGame({ level, parentEnd, small: small.join(''), big: big.join(''), claimed }).ok, true);
    }
  }
  const reset = nextWorld(prev, prev.digest);
  assert.deepEqual(reset, nextWorld(null, prev.digest));
  assert.notEqual(reset.seed, root);
});

test('an early loop, still life or empty preview moves on without emitting idle generations', () => {
  for (const [n, ending, generation] of [[21,'loop',5],[27,'still',4],[154,'empty',5]]) {
    const seed = n.toString(16).padStart(64, '0');
    let frame = nextWorld(null, seed);
    while (!frame.ending && frame.generation < 6) frame = nextWorld(frame, frame.digest);
    assert.deepEqual([frame.ending, frame.generation], [ending, generation]);
    const next = nextWorld(frame, frame.digest);
    assert.deepEqual([next.side, next.generation, next.seed], [16, 1, seed]);
  }
});

test('invalid headers, extra data and altered parent frames are refused before further work', () => {
  for (const hash of ['', root + '0', 'z'.repeat(64), true, null]) assert.throws(() => nextWorld(null, hash));
  const first = nextWorld(null, root);
  for (const change of [{ cells: '1'.repeat(64) }, { cells: '9'.repeat(64) }, { limit: first.limit + 1 }, { generation: -1 },
    { seen: [] }, { seen: ['x'.repeat(5000)] }, { side: 256 }, { ending: 'empty' }, { seed: first.digest },
    { digest: root }, { player: true }]) {
    assert.throws(() => nextWorld({ ...first, ...change }, first.digest), /Invalid parent/);
  }
});
