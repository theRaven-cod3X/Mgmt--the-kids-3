// One numbered format for a world, the same whether its facts come from the game or from the practice chain.
//
// Before this there were four shapes: the account export's preview (violet-night-world-preview/v1), the NFT draft
// (violet-night-nft-profile/v1), the measurements (violet-night/world-measurements/v1) and the chain's own record
// (tools/dukat-chain/mining: World, Revision and the packed board), which has no name, picture or link. Version 2
// is one record made from a world's id, its board and its history, with a name and a picture drawn from the board:
//
//   worldFromChain(answer)   from what the chain answers for a world (its REST JSON: world, revisions, board)
//   worldFromGame(saved)     from what the game holds: the board as the game writes it, a string of 0 and 1
//   openWorldExport(json)    reads a version 2 record or document, and the two version 1 exports made before it
//
// The same world gives the same record, byte for byte, from either side: the board is packed as the chain packs it
// (one bit a cell, row by row, the lowest bit of each byte first), its fingerprint is the chain's board_hash, and the
// picture and the record's own fingerprint are worked out from those alone. A record names no wallet: the chain's
// owner, solver and player addresses are read to check the history and are then left out.
//
// Pure: no storage, no requests. Nothing here sends a world anywhere; the game server never does, and holds no key.
import { createHash } from 'node:crypto';

export const WORLD_FORMAT = 'violet-night-world';
export const WORLD_VERSION = 2;
export const OLD_EXPORTS = Object.freeze(['violet-night-world-preview/v1', 'violet-night-nft-profile/v1']);
const DESCRIPTION = 'A world of the Game of Life that grows each time it is played on.';
const SIDES = [8, 16, 32, 64, 128, 256]; // the game's two drawings and the boards a world grows through
const HEX = /^[0-9a-f]{64}$/;
const ID = /^[A-Za-z0-9._:-]{1,80}$/;

/** @param {string | Uint8Array} data */
const sha = (data) => createHash('sha256').update(data).digest('hex');
/** @param {boolean} ok @param {string} why @returns {asserts ok} */
function need(ok, why) { if (!ok) throw new Error('Not a world this format can hold: ' + why + '.'); }
/** A count the chain writes as a number or, when it may be large, as text. @param {unknown} v @param {string} name */
function count(v, name) {
  const n = typeof v === 'string' && /^\d{1,16}$/.test(v) ? Number(v) : v === undefined || v === null ? 0 : v;
  need(typeof n === 'number' && Number.isSafeInteger(n) && n >= 0, name + ' is a whole number');
  return /** @type {number} */ (n);
}

/**
 * The game's board, a string of 0 and 1 row by row, packed as the chain packs it.
 * @param {string} cells @param {number} side
 */
export function packCells(cells, side) {
  need(SIDES.includes(side), 'a board is 8 to 256 squares wide, doubling');
  need(typeof cells === 'string' && cells.length === side * side && !/[^01]/.test(cells), 'the board has one 0 or 1 for each square');
  const out = Buffer.alloc(side * side / 8);
  for (let i = 0; i < cells.length; i++) if (cells.charCodeAt(i) === 49) out[i >> 3] |= 1 << (i & 7);
  return out;
}

/** The packed board as the game's string. @param {Uint8Array} packed @param {number} side */
export function unpackCells(packed, side) {
  need(SIDES.includes(side) && packed.length === side * side / 8, 'the packed board fits its width');
  let cells = '';
  for (let i = 0; i < side * side; i++) cells += packed[i >> 3] >> (i & 7) & 1;
  return cells;
}

/**
 * What a grown revision commits to: the history before it and what was found. As grownHead in
 * tools/dukat-chain/mining/keeper.go, sign for sign (a test holds values from that code).
 * @param {string} before @param {{ number: number, solver: string, nonce: string | number | bigint, generations: number, boardHash: string }} r
 */
export const revisionHead = (before, r) => sha(`pip-revision/1\n${before}\n${r.number}\n${r.solver}\n${BigInt(r.nonce)}\n${r.generations}\n${r.boardHash}`);

/**
 * The world's picture, drawn from its board and nothing else: one square for each living cell, joined along rows.
 * The same board always gives the same text, so its fingerprint can be checked.
 * @param {Uint8Array} packed @param {number} side
 */
export function worldPicture(packed, side) {
  let path = '';
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const i = y * side + x;
      if (!(packed[i >> 3] >> (i & 7) & 1)) continue;
      let run = 1;
      while (x + run < side && packed[(i + run) >> 3] >> ((i + run) & 7) & 1) run++;
      path += `M${x} ${y}h${run}v1h-${run}z`;
      x += run;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}" shape-rendering="crispEdges" role="img" aria-label="A world of the Game of Life, ${side} by ${side}">`
    + `<rect width="${side}" height="${side}" fill="#12305C"/><path fill="#FFF8EC" d="${path}"/></svg>`;
}

/** @typedef {{ number: number, generations: number, board: string | null, head: string }} WorldStep */
/**
 * @typedef {object} WorldFacts what both sides know of a world
 * @property {string} id
 * @property {number} side
 * @property {Uint8Array} packed the board now, packed
 * @property {number} generations how long it has been shown to live, in all
 * @property {string} head what commits to its whole history
 * @property {WorldStep[]} history each time it grew, oldest first
 */

/** The record without its own fingerprint, in one fixed order of keys. @param {WorldFacts} w */
function body(w) {
  need(ID.test(w.id), 'its id is a short name without spaces');
  need(typeof w.head === 'string' && w.head.length > 0 && w.head.length <= 80 && !/\s/.test(w.head), 'it has a head');
  need(Number.isSafeInteger(w.generations) && w.generations >= 0, 'generations are a whole number');
  need(w.history.length <= 64, 'a history has at most 64 steps');
  let last = -1, lived = -1;
  for (const s of w.history) {
    need(Number.isSafeInteger(s.number) && s.number > last, 'steps are numbered upwards');
    need(Number.isSafeInteger(s.generations) && s.generations >= lived && s.generations <= w.generations, 'a world only lives longer');
    need((s.board === null || HEX.test(s.board)) && typeof s.head === 'string' && s.head.length > 0 && s.head.length <= 80 && !/\s/.test(s.head), 'each step has its fingerprints');
    [last, lived] = [s.number, s.generations];
  }
  const boardSha = sha(w.packed), svg = worldPicture(w.packed, w.side);
  let living = 0;
  for (const byte of w.packed) for (let b = byte; b; b &= b - 1) living++;
  return {
    format: WORLD_FORMAT, version: WORLD_VERSION,
    id: w.id, name: `World ${w.id}`, description: DESCRIPTION,
    side: w.side, generations: w.generations, head: w.head,
    board: { packing: 'bits-lsb-first', base64: Buffer.from(w.packed).toString('base64'), sha256: boardSha },
    history: w.history.map((s) => ({ number: s.number, generations: s.generations, board: s.board, head: s.head })),
    image: { type: 'image/svg+xml', sha256: sha(svg), svg },
    attributes: [
      { trait_type: 'Generations', value: w.generations }, { trait_type: 'Board', value: `${w.side} × ${w.side}` },
      { trait_type: 'Times grown', value: w.history.length }, { trait_type: 'Living squares', value: living },
    ],
  };
}

/** @typedef {ReturnType<typeof body> & { sha256: string }} WorldRecord */
/** @param {WorldFacts} w @returns {WorldRecord} */
function record(w) {
  const b = body(w);
  return { ...b, sha256: sha(JSON.stringify(b)) };
}

/**
 * A world as the practice chain answers for it (GET …/pip/mining/v1/worlds/<id>, or the same from `dukatd query`):
 * { world, revisions, board }. The board must be the one the last revision names, each revision must follow the one
 * before it, and the last must be the world's head; otherwise the answer is refused.
 * @param {unknown} answer @returns {WorldRecord}
 */
export function worldFromChain(answer) {
  const a = /** @type {any} */ (answer);
  need(!!a && typeof a === 'object' && !!a.world && typeof a.world === 'object', 'the chain\'s answer has a world');
  const w = a.world, grown = count(w.revision, 'revision');
  need(grown <= 3, 'a world grows three times at most');
  const side = 32 << grown;
  need(typeof a.board === 'string' && /^[A-Za-z0-9+/]*={0,2}$/.test(a.board), 'the board is base64');
  const packed = Buffer.from(a.board, 'base64');
  need(packed.length === side * side / 8, 'the board fits its width');
  const list = Array.isArray(a.revisions) ? a.revisions : [];
  need(list.length === grown, 'there is one revision for each time it grew');
  let before = '';
  const history = list.map((/** @type {any} */ r, /** @type {number} */ i) => {
    const step = { number: count(r.number, 'number'), solver: String(r.solver ?? ''), nonce: String(r.nonce ?? '0'),
      generations: count(r.generations, 'generations'), boardHash: String(r.board_hash ?? r.boardHash ?? ''), head: String(r.head ?? '') };
    need(HEX.test(step.boardHash) && HEX.test(step.head) && /^\d{1,20}$/.test(step.nonce), 'a revision has its fingerprints');
    if (i > 0) need(revisionHead(before, step) === step.head, 'each revision follows the one before it');
    before = step.head;
    return { number: step.number, generations: step.generations, board: step.boardHash, head: step.head };
  });
  if (history.length) {
    const last = history[history.length - 1];
    need(last.head === w.head, 'the last revision is the world\'s head');
    need(last.board === sha(packed), 'the board is the one the last revision names');
  }
  return record({ id: String(w.id ?? ''), side, packed, generations: count(w.generations, 'generations'), head: String(w.head ?? ''), history });
}

/**
 * A world as the game holds it: the board as a string of 0 and 1, row by row.
 * @param {{ id: string, side: number, cells: string, generations: number, head: string, history?: WorldStep[] }} saved @returns {WorldRecord}
 */
export function worldFromGame(saved) {
  need(!!saved && typeof saved === 'object', 'it is a saved world');
  const history = (saved.history || []).map((s) => ({ number: s.number, generations: s.generations, board: s.board ?? null, head: s.head }));
  const packed = packCells(saved.cells, saved.side);
  const last = history[history.length - 1];
  if (last) {
    last.board ??= sha(packed); // the board now is the last step's board, whoever wrote it down
    need(last.head === saved.head && last.board === sha(packed), 'the last step is the world as it is now');
  }
  return record({ id: saved.id, side: saved.side, packed, generations: saved.generations, head: saved.head, history });
}

/** Checks a version 2 record against its own fingerprints. @param {unknown} value @returns {WorldRecord} */
export function checkWorld(value) {
  const r = /** @type {any} */ (value);
  need(!!r && r.format === WORLD_FORMAT && r.version === WORLD_VERSION, 'it is a version 2 world');
  need(typeof r.board?.base64 === 'string' && Number.isInteger(r.side) && Array.isArray(r.history), 'it has a board and a history');
  const made = record({ id: r.id, side: r.side, packed: Buffer.from(r.board.base64, 'base64'), generations: r.generations, head: r.head, history: r.history });
  need(JSON.stringify(made) === JSON.stringify(r), 'its name, picture and fingerprints are the ones its board gives');
  return made;
}

/**
 * Opens a world export of any version. Version 2 records are checked. The two version 1 exports were made without a
 * board, so they open with what they hold (id, name, description, attributes, the history of game fingerprints and
 * any measurements) and say so: `board` and `image` are null, and `from` names the old format.
 * @param {unknown} doc @returns {{ format: string, version: number, worlds: (WorldRecord | { format: string, version: 1, from: string, id: string, name: string, description: string, generations: number | null, head: string | null, board: null, image: null, history: { number: number, head: string }[], attributes: unknown[], measurements?: unknown })[] }}
 */
export function openWorldExport(doc) {
  const d = /** @type {any} */ (doc);
  need(!!d && typeof d === 'object', 'it is a world export');
  if (d.format === WORLD_FORMAT && d.version === WORLD_VERSION) {
    const worlds = Array.isArray(d.worlds) ? d.worlds.map(checkWorld) : [checkWorld(d)];
    return { format: WORLD_FORMAT, version: WORLD_VERSION, worlds };
  }
  need(OLD_EXPORTS.includes(d.format) && Array.isArray(d.worlds), 'its format is one this game has written');
  const worlds = d.worlds.map((/** @type {any} */ w) => {
    const m = w?.metadata;
    need(typeof w?.id === 'string' && !!m && Array.isArray(m.attributes) && Array.isArray(m.history) && m.history.every((/** @type {unknown} */ p) => typeof p === 'string'), 'each old world has its id and history');
    const lived = m.attributes.find((/** @type {any} */ x) => x?.trait_type === 'Generations')?.value;
    return {
      format: WORLD_FORMAT, version: /** @type {1} */ (1), from: /** @type {string} */ (d.format),
      id: w.id, name: String(m.name ?? `World ${w.id}`), description: String(m.description ?? ''),
      generations: Number.isSafeInteger(lived) ? lived : null, head: m.history.length ? m.history[m.history.length - 1] : null,
      board: null, image: null,
      history: m.history.map((/** @type {string} */ head, /** @type {number} */ number) => ({ number, head })),
      attributes: m.attributes,
      ...(w.measurements ? { measurements: w.measurements } : {}),
    };
  });
  return { format: WORLD_FORMAT, version: WORLD_VERSION, worlds };
}
