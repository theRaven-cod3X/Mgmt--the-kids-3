import test from 'node:test';
import assert from 'node:assert/strict';
import { encode } from '../public/bech32.js';
import { createWorld, endState, fromDigits, mosaic, place, placeContinued, sizes } from '../public/life.js';
import { worldFacts } from '../public/traits.js';
import { gameProof } from '../server/dao.js';
import { nftHistory, nftProfile, worldPreview } from '../server/world-preview.js';

const wallet = encode('cosmos', Array(32).fill(3));
const otherWallet = encode('cosmos', Array(32).fill(5));
const tag = 'ab'.repeat(8), otherTag = 'cd'.repeat(8);

function measured(id, parent = null) {
  const level = parent ? 1 : 0;
  const { board, small: side, big: width, cap } = sizes(level);
  const small = (parent ? '111' : '11'.padEnd(side, '0') + '11').padEnd(side ** 2, '0');
  const big = '0'.repeat(width ** 2);
  const start = parent
    ? placeContinued(fromDigits(parent.end), fromDigits(small), fromDigits(big), level, 1)
    : place(fromDigits(small), fromDigits(big), 1);
  const run = createWorld(start.slice(), board, cap).finish();
  const g = {
    id, level, parentId: parent?.id ?? null, wallet, tag, crypto: true, profileVersion: 1,
    size: board, small, big, guess: 'lives', alive: run.alive, right: run.alive, generations: run.gen,
    createdAt: new Date(Date.UTC(2027, 0, 1, level)).toISOString(), levels: mosaic(run), end: endState(run),
    worldFacts: { schema: 1, ...worldFacts(run, start) }, ageGroup: '65+', value: 'private-value',
    team: 'private-team', publicName: 'private-name', userId: 'private-number', email: 'private-contact',
    metadata: { description: 'private-description' }, traits: [{ type: 'private-trait' }],
  };
  return { ...g, proof: gameProof(g) };
}

const root = measured('L-ABC224'), child = measured('L-ABC225', root);

test('the private NFT profile separates observed world facts from DAO metadata and personal records', () => {
  const results = [child, root];
  const { metadata } = worldPreview(results, wallet).worlds[0];
  const draft = nftProfile(results, wallet, tag);
  assert.deepEqual(metadata.history, [root.proof, child.proof]);
  assert.deepEqual(draft, {
    format: 'violet-night-nft-profile/v1', network: 'off-chain', minted: false,
    worlds: [{ id: root.id, metadata, measurements: { size: 64, ending: 'loop', startCells: 7, peakCells: 7,
      endCells: 7, territory: 9, badges: ['heartbeat'] } }],
  });
  const text = JSON.stringify(draft);
  for (const omitted of [wallet, tag, '65+', 'private-', 'createdAt', root.createdAt, child.createdAt,
    root.small, child.small, 'worldFacts', 'userId', 'address', 'email', 'team', 'wallet']) assert.ok(!text.includes(omitted));
});

test('one verified player, explicit wallet linkage and measured adult Shares are required throughout', () => {
  for (const address of [null, 'unverified', otherWallet]) assert.deepEqual(nftProfile([root], address, tag).worlds, []);
  for (const owner of [undefined, '', otherTag]) assert.deepEqual(nftProfile([root], wallet, owner).worlds, []);
  for (const patch of [{ tag: otherTag }, { tag: null }, { profileVersion: undefined }, { profileVersion: '1' },
    { crypto: false }, { wallet: null }, { wallet: otherWallet }, { ageGroup: '16-17' }, { proof: child.proof },
    { levels: '0'.repeat(1024) }, { worldFacts: { ...root.worldFacts, extra: 'private' } },
    { worldFacts: { ...root.worldFacts, badges: ['unknown'] } }, { worldFacts: { ...root.worldFacts, peakCells: 9000 } }]) {
    assert.deepEqual(nftProfile([{ ...root, ...patch }, child], wallet, tag).worlds, []);
  }
  const legacy = { ...root, profileVersion: undefined };
  assert.equal(worldPreview([legacy], wallet).worlds.length, 1);
  assert.deepEqual(nftProfile([legacy], wallet, tag).worlds, []);
});

test('the compact history stops at forks and damaged revisions across batches', () => {
  const history = nftHistory(wallet, tag);
  history.add(child);
  assert.deepEqual(history.preview().worlds, []);
  history.add(root);
  assert.deepEqual(history.preview(), nftProfile([root, child], wallet, tag));
  history.add({ ...measured('L-ABC226', root), profileVersion: undefined });
  const first = nftProfile([root], wallet, tag);
  assert.deepEqual(history.preview(), first);
  history.add(root);
  assert.deepEqual(history.preview().worlds, []);
  for (const changes of [{ tag: otherTag }, { profileVersion: undefined }, { proof: root.proof },
    { worldFacts: { ...child.worldFacts, endCells: 0 } }]) {
    assert.deepEqual(nftProfile([root, { ...child, ...changes }], wallet, tag), first);
  }
});
