// The numbered world format (server/world-format.js): the same world gives the same record from the game and from
// the chain, with a name and a picture drawn from the board, and the exports made before it still open.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { encode } from '../public/bech32.js';
import { sizes } from '../public/life.js';
import { gameProof } from '../server/dao.js';
import { worldPreview } from '../server/world-preview.js';
import { checkWorld, openWorldExport, packCells, revisionHead, unpackCells, worldFromChain, worldFromGame, worldPicture, WORLD_FORMAT, WORLD_VERSION } from '../server/world-format.js';

const sha = (/** @type {string | Uint8Array} */ data) => createHash('sha256').update(data).digest('hex');
/** The board the chain's own code was asked about. @param {number} side */
const cellsOf = (side) => Array.from({ length: side * side }, (_, i) => ((i * i + 3 * i) % 7 === 0 || i % 11 === 3 ? '1' : '0')).join('');
const SOLVER = 'dukat1solverexample', OTHER = 'dukat1other';

test('the board and the history are fingerprinted exactly as the chain does', () => {
  // These values were printed by tools/dukat-chain/mining itself (newBoard(64), set, hash, bytes and grownHead) on
  // 23 Dec 2026, for the board of cellsOf(64) and the two revisions below.
  const packed = packCells(cellsOf(64), 64);
  assert.equal(packed.subarray(0, 16).toString('hex'), '9948241299c422956824138944229358');
  assert.equal(sha(packed), '47f4be299ffb6c5ffcd7ec3c0c19babe9062830c4dd5b826740991ed2683b7f8');
  const first = revisionHead('world-head-0', { number: 1, solver: SOLVER, nonce: 42, generations: 216, boardHash: sha(packed) });
  assert.equal(first, '726528bfb850766751ac438ded85eec50b57276e62df8dc527024016bde47cd9');
  assert.equal(revisionHead(first, { number: 2, solver: OTHER, nonce: '18446744073709551615', generations: 1944, boardHash: sha(packed) }),
    'ba7a5a50021d785c8b3e5ed6b884521d69bbb46f055445b160cbc1ff9d0bb23a', 'the largest number a solver can try keeps every digit');
  assert.equal(unpackCells(packed, 64), cellsOf(64));
  assert.throws(() => packCells('01', 64), /one 0 or 1 for each square/);
  assert.throws(() => packCells('0'.repeat(100), 10), /8 to 256/);
});

/** A world that grew twice, as the chain answers for it and as the game holds it. */
function grownTwice() {
  const b64 = sha(packCells(cellsOf(64), 64)), cells = cellsOf(128), b128 = sha(packCells(cells, 128));
  const h1 = revisionHead('3f'.repeat(32), { number: 1, solver: SOLVER, nonce: 42, generations: 216, boardHash: b64 });
  const h2 = revisionHead(h1, { number: 2, solver: OTHER, nonce: '987654321987', generations: 1944, boardHash: b128 });
  const chain = {
    world: { id: 'w-000017', owner: 'dukat1ownerexample', revision: 2, generations: '1944', head: h2, players: 3,
      match: { player: 'dukat1ownerexample', small: '0'.repeat(64), big: '0'.repeat(256), color: 1, guess: 'lives', seed: 7, lived: true } },
    revisions: [
      { number: 1, solver: SOLVER, nonce: '42', generations: '216', board_hash: b64, head: h1 },
      { number: 2, solver: OTHER, nonce: '987654321987', generations: '1944', board_hash: b128, head: h2 },
    ],
    board: packCells(cells, 128).toString('base64'),
  };
  const game = { id: 'w-000017', side: 128, cells, generations: 1944, head: h2,
    history: [{ number: 1, generations: 216, board: b64, head: h1 }, { number: 2, generations: 1944, board: null, head: h2 }] };
  return { chain, game, cells, h1, h2 };
}

test('the same world gives the same record from the game and from the chain, with a name and a picture from the board', () => {
  const { chain, game, cells, h2 } = grownTwice();
  const fromChain = worldFromChain(chain), fromGame = worldFromGame(game);
  assert.deepEqual(fromGame, fromChain);
  assert.equal(JSON.stringify(fromGame), JSON.stringify(fromChain), 'byte for byte, keys in the same order');
  assert.deepEqual([fromChain.format, fromChain.version, fromChain.name, fromChain.side, fromChain.generations, fromChain.head],
    [WORLD_FORMAT, WORLD_VERSION, 'World w-000017', 128, 1944, h2]);
  // The picture is drawn from the board alone, and its fingerprint and the record's can be checked by anyone.
  assert.equal(fromChain.image.svg, worldPicture(packCells(cells, 128), 128));
  assert.equal(fromChain.image.sha256, sha(fromChain.image.svg));
  assert.match(fromChain.image.svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 128 128"/);
  assert.doesNotMatch(fromChain.image.svg, /<script|href|style=|on\w+=/i);
  assert.equal(fromChain.board.sha256, chain.revisions[1].board_hash, 'the board\'s fingerprint is the chain\'s own');
  const { sha256, ...rest } = fromChain;
  assert.equal(sha256, sha(JSON.stringify(rest)));
  assert.equal(fromChain.attributes.find((a) => a.trait_type === 'Living squares')?.value, cells.split('1').length - 1);
  // The chain's JSON may write names and numbers either way; the record is the same.
  const camel = { ...chain, world: { ...chain.world, generations: 1944 }, revisions: chain.revisions.map(({ board_hash, ...r }) => ({ ...r, boardHash: board_hash, generations: Number(r.generations) })) };
  assert.deepEqual(worldFromChain(camel), fromChain);
  // No wallet: the owner, the solvers and the player are read to check the history and then left out.
  const text = JSON.stringify(fromChain);
  for (const address of ['dukat1ownerexample', SOLVER, OTHER]) assert.ok(!text.includes(address), 'the record names no ' + address);
  assert.deepEqual(checkWorld(JSON.parse(text)), fromChain, 'a record that went through a file still checks');
});

test('a different board, a broken history or a changed record is refused', () => {
  const { chain, game } = grownTwice();
  const other = packCells(cellsOf(128).replace('1', '0'), 128).toString('base64');
  assert.throws(() => worldFromChain({ ...chain, board: other }), /the board is the one the last revision names/);
  assert.throws(() => worldFromChain({ ...chain, revisions: [chain.revisions[0], { ...chain.revisions[1], nonce: '1' }] }), /follows the one before/);
  assert.throws(() => worldFromChain({ ...chain, revisions: [chain.revisions[1]] }), /one revision for each time it grew/);
  assert.throws(() => worldFromChain({ ...chain, world: { ...chain.world, head: 'ab'.repeat(32) } }), /the world's head/);
  assert.throws(() => worldFromChain({ ...chain, world: { ...chain.world, revision: 4 } }), /three times at most/);
  assert.throws(() => worldFromGame({ ...game, cells: cellsOf(128).replace('1', '0'), history: [game.history[0], { ...game.history[1], board: sha(packCells(cellsOf(128), 128)) }] }), /as it is now/);
  assert.throws(() => worldFromGame({ ...game, id: 'two words' }), /short name/);
  const good = worldFromGame(game);
  for (const changed of [{ ...good, name: 'World of mine' }, { ...good, generations: 9999 }, { ...good, image: { ...good.image, svg: good.image.svg.replace('#FFF8EC', '#000000') } },
    { ...good, attributes: [...good.attributes, { trait_type: 'Owner', value: 'dukat1ownerexample' }] }, { ...good, sha256: '0'.repeat(64) }]) {
    assert.throws(() => checkWorld(changed), /the ones its board gives|only lives longer/);
  }
});

test('a world that never grew, and the game\'s own smaller boards', () => {
  const cells = cellsOf(32);
  const chain = { world: { id: 'w-1', owner: 'dukat1ownerexample', generations: '24', head: 'w-1' }, board: packCells(cells, 32).toString('base64') };
  const record = worldFromChain(chain); // the chain leaves out a revision of 0 and an empty list
  assert.deepEqual(record, worldFromGame({ id: 'w-1', side: 32, cells, generations: 24, head: 'w-1' }));
  assert.deepEqual([record.side, record.history, record.attributes[2]], [32, [], { trait_type: 'Times grown', value: 0 }]);
  assert.equal(worldFromGame({ id: 'L-ABC234', side: 8, cells: '1'.repeat(64), generations: 0, head: 'ab'.repeat(32) }).image.svg.match(/M/g)?.length, 8, 'a full row is one stroke');
});

test('exports made before version 2 still open, and say what they lack', () => {
  const wallet = encode('cosmos', Array(32).fill(3));
  /** @param {string} id @param {any} [parent] */
  const share = (id, parent = null) => {
    const level = parent ? parent.level + 1 : 0;
    const { board, small, big } = sizes(level);
    const g = { id, level, parentId: parent?.id ?? null, wallet, crypto: true, ageGroup: null, size: board,
      small: '111'.padEnd(small ** 2, '0'), big: '0'.repeat(big ** 2), alive: true, guess: 'lives', generations: 3 + level,
      createdAt: new Date(Date.UTC(2027, 0, 1, level)).toISOString(),
      worldFacts: { schema: 1, ending: 'still', period: 1, startCells: 3, endCells: 4, peakCells: 4, peakAt: 1, territory: 5, symmetry: null } };
    return Object.freeze({ ...g, proof: gameProof(/** @type {any} */ (g)) });
  };
  const root = share('L-ABC234'), second = share('L-ABC235', root);
  const preview = JSON.parse(JSON.stringify(worldPreview(/** @type {any} */ ([root, second]), wallet)));
  assert.equal(preview.format, 'violet-night-world-preview/v1');
  const opened = openWorldExport(preview);
  assert.deepEqual([opened.format, opened.version, opened.worlds.length], [WORLD_FORMAT, WORLD_VERSION, 1]);
  assert.deepEqual(opened.worlds[0], {
    format: WORLD_FORMAT, version: 1, from: 'violet-night-world-preview/v1', id: 'L-ABC234', name: 'World L-ABC234',
    description: preview.worlds[0].metadata.description, generations: 4, head: second.proof, board: null, image: null,
    history: [{ number: 0, head: root.proof }, { number: 1, head: second.proof }], attributes: preview.worlds[0].metadata.attributes,
  });
  // The NFT draft keeps its measurements.
  const draft = { format: 'violet-night-nft-profile/v1', network: 'off-chain', minted: false,
    worlds: [{ ...preview.worlds[0], measurements: { size: 32, ending: 'still', startCells: 3, peakCells: 4, endCells: 4, territory: 5, badges: ['still'] } }] };
  const old = /** @type {any} */ (openWorldExport(draft).worlds[0]);
  assert.deepEqual([old.from, old.measurements.badges], ['violet-night-nft-profile/v1', ['still']]);
  // Version 2 documents: one record, or a list of them, each checked.
  const { game } = grownTwice(), record = worldFromGame(game);
  assert.deepEqual(openWorldExport(JSON.parse(JSON.stringify(record))).worlds, [record]);
  assert.deepEqual(openWorldExport({ format: WORLD_FORMAT, version: WORLD_VERSION, worlds: [record, record] }).worlds.length, 2);
  assert.throws(() => openWorldExport({ format: WORLD_FORMAT, version: WORLD_VERSION, worlds: [{ ...record, head: 'x' }] }), /as it is now|the ones its board gives/);
  assert.throws(() => openWorldExport({ format: 'violet-night-world-preview/v9', worlds: [] }), /one this game has written/);
  assert.throws(() => openWorldExport({ format: 'violet-night-world-preview/v1', worlds: [{ id: 'L-ABC234' }] }), /id and history/);
});
