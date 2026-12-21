import test from 'node:test';
import assert from 'node:assert/strict';
import { encode } from '../public/bech32.js';
import { sizes } from '../public/life.js';
import { gameProof } from '../server/dao.js';
import { worldPreview } from '../server/world-preview.js';

const wallet = encode('cosmos', Array(32).fill(3));
const other = encode('cosmos', Array(32).fill(5));
function share(id, parent = null, changes = {}) {
  const level = parent ? parent.level + 1 : 0;
  const { board, small, big } = sizes(level);
  const g = {
    id, level, parentId: parent?.id ?? null, wallet, crypto: true, ageGroup: null, size: board,
    small: '111'.padEnd(small ** 2, '0'), big: '0'.repeat(big ** 2), alive: true, guess: 'lives',
    generations: 3 + level, createdAt: new Date(Date.UTC(2027, 0, 1, level)).toISOString(),
    worldFacts: { schema: 1, ending: 'still', period: 1, startCells: 3, endCells: 4, peakCells: 4, peakAt: 1, territory: 5, symmetry: null },
    ...changes,
  };
  return Object.freeze({ ...g, proof: gameProof(g) });
}

const root = share('L-ABC234');
const second = share('L-ABC235', root);
const third = share('L-ABC236', second);

test('one unminted world uses original game fingerprints and strictly growing revisions', () => {
  const input = Object.freeze([third, root, second]);
  const preview = worldPreview(input, wallet);
  assert.deepEqual(JSON.parse(JSON.stringify(preview)), preview);
  assert.equal(preview.format, 'violet-night-world-preview/v1');
  assert.equal(preview.network, 'off-chain');
  assert.equal(preview.minted, false);
  assert.equal(preview.worlds.length, 1);
  const [{ id, metadata }] = preview.worlds;
  assert.equal(id, root.id);
  assert.equal(metadata.name, 'World ' + id);
  assert.deepEqual(metadata.history, [root.proof, second.proof, third.proof]);
  assert.deepEqual(metadata.attributes, [
    { trait_type: 'Generations', value: 5 }, { trait_type: 'Revisions', value: 3 }, { trait_type: 'Rank', value: 5 },
  ]);
  assert.deepEqual(worldPreview([root, second, third], wallet), preview);
});

test('preview never includes account details, private answers, raw measurements or invented traits', () => {
  const privateFields = { tag: 'private-tag', userId: 'private-number', publicName: 'private-name', value: 'private-answer',
    ageGroup: '65+', deleteHash: 'private-hash', family: 'private-family', quiz: 'private-quiz', team: 'private-team',
    traits: [{ type: 'Myth', value: 'private-claim' }], worldFacts: { ...root.worldFacts, extra: 'private-field' } };
  const result = worldPreview([{ ...root, ...privateFields }], wallet);
  assert.deepEqual(result, worldPreview([root], wallet));
  for (const field of [wallet, 'private-', '65+', root.createdAt, root.small, root.big, 'symmetry']) {
    assert.ok(!JSON.stringify(result).includes(field));
  }
});

test('a matching wallet, adult Share marker and valid proof are each required, including for legacy games', () => {
  for (const address of [null, other, 'invalid']) assert.deepEqual(worldPreview([root], address).worlds, []);
  const { worldFacts, ...legacy } = root;
  assert.equal(gameProof(legacy), root.proof);
  for (const row of [legacy, { ...root, worldFacts: { ...worldFacts, schema: 2 } }, { ...root, wallet: null },
    { ...root, crypto: false }, { ...root, ageGroup: '16-17' }, { ...root, ageGroup: 'unknown' },
    { ...root, proof: '' }, { ...root, alive: false }, { ...root, guess: 'dies' }, { ...root, small: '' },
    share('private-name'), share(root.id, null, { createdAt: 'invalid' }), share(root.id, null, { generations: 1.5 })]) {
    assert.deepEqual(worldPreview([row, second, third], wallet).worlds, []);
  }
});

test('forks, duplicate IDs, foreign parents and broken continuations cannot create or reorder worlds', () => {
  assert.deepEqual(worldPreview([second, third], wallet).worlds, []);
  assert.deepEqual(worldPreview([root, root, second], wallet).worlds, []);
  const prefix = worldPreview([root], wallet);
  for (const children of [[third], [second, second], [second, share('L-XYZ789', root)],
    [second, share('L-XYZ789', root, { wallet: other })], [{ ...second, wallet: other }, third],
    [{ ...second, proof: third.proof }, third], [share(second.id, root, { createdAt: '2026-01-01T00:00:00.000Z' })],
    [share(second.id, root, { generations: 3 })], [share(second.id, root, { generations: 2 })],
    [share(third.id, second, { parentId: root.id })]]) {
    assert.deepEqual(worldPreview([...children, root], wallet), prefix);
  }
  assert.deepEqual(worldPreview([third, second, root, share('L-XYZ789', second)], wallet), worldPreview([root, second], wallet));
});

test('a full store export has deterministic root order independent of the order of the input', () => {
  const games = Array.from({ length: 5000 }, (_, i) => share('L-AAA' +
    String.fromCharCode(65 + Math.floor(i / 676), 65 + Math.floor(i / 26) % 26, 65 + i % 26)));
  const ids = games.map(g => g.id);
  assert.deepEqual(worldPreview(games.reverse(), wallet).worlds.map(w => w.id), ids);
});

test('private previews retain long historic games without accepting unbounded lengths', () => {
  const old = share(root.id, null, { generations: 33 });
  const grown = share(second.id, old, { generations: 66 });
  const current = share(third.id, grown, { generations: 96 });
  assert.deepEqual(worldPreview([old, grown, current], wallet).worlds[0].metadata.history, [old.proof, grown.proof, current.proof]);
  assert.deepEqual(worldPreview([share(root.id, null, { generations: 34 })], wallet).worlds, []);
});
