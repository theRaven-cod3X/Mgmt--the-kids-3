// An explicit local export of a completed game. Never use a gallery lookup to fill gaps.
// Replay verifies consistency, not authorship or public ledger inclusion.
import { MAX_LEVEL, TEAMS, colorOf, createWorld, fromDigits, mosaic, place, placeContinued, shrinkLevels, sizes, replayCap } from './life.js';
import { replayBatch, solveWorld } from './world-block.js';
import { walletReady } from './wallet-quiz.js';

export const WORLD_EXPORT_WORDS = {
  title: 'Export world replay',
  disclosure: 'This file keeps the drawings and team colours of every world in this history. It contains no profile ID or wallet. Nothing is sent to a blockchain or used for training.',
};

/** @typedef {import('./store.js').GameRecord} Game */
/** @typedef {import('./store.js').Player} Player */
/** @typedef {import('./world-block.js').WorldBlock} Block */

/** Look only at the selected player's own records. A matching public ID alone cannot establish ownership.
 * @param {Player} player @param {Game} record */
export function canExportWorld(player, record) {
  return walletReady(player) && !!record && !record.versus && Array.isArray(player.games) &&
    player.games.includes(record) && typeof record.at === 'string' && !('createdAt' in record);
}

/** @param {Player} player @param {Game} record */
function lineage(player, record) {
  if (!canExportWorld(player, record) || !Number.isInteger(record.level) || record.level < 0 || record.level > MAX_LEVEL) return null;
  /** @type {Game[]} */
  const path = [];
  let id = record.id;
  for (let level = record.level; level >= 0; level--) {
    if (typeof id !== 'string' || !/^L-[A-Z2-9]{6}$/.test(id)) return null;
    const matches = player.games.filter(g => g?.id === id);
    if (matches.length !== 1) return null;
    const game = matches[0], child = path[0];
    if (game.level !== level || game.size !== sizes(level).board || !canExportWorld(player, game) ||
        typeof game.shared !== 'boolean' || (child && child.parentPublic !== game.shared) ||
        (game.team !== null && !TEAMS.includes(game.team)) || !['lives','dies'].includes(game.guess) ||
        (level === 0 && (game.parent !== null || game.parentPublic === true)) ||
        (level > 0 && (!game.parent || typeof game.parentPublic !== 'boolean'))) return null;
    path.unshift(game);
    if (game.parent) id = game.parent;
  }
  return path;
}

/** Compare against what the game actually kept, including the smaller gallery mosaic for large boards.
 * Never grow the next level from that smaller picture, which has lost the cell colours.
 * @param {Game} game @param {Block|null} parent @param {Block} block */
function matches(game, parent, block) {
  const {board} = sizes(game.level), cap = replayCap(game.level, game.generations);
  const a = fromDigits(block.small), b = fromDigits(block.big);
  const start = parent ? placeContinued(fromDigits(parent.end), a, b, block.level, block.color) : place(a, b, block.color);
  const run = createWorld(start, board, cap).finish();
  return game.level === block.level && game.small === block.small && game.big === block.big &&
    colorOf(game.team) === block.color && game.generations === block.generations &&
    game.right === ((game.guess === 'lives') === run.alive) && game.levels === shrinkLevels(mosaic(run), board);
}

/** Return only canonical Cosmos replay claims. IDs, drawings, colours and local ownership must still
 * match after every asynchronous digest, including when a second tab removed or replaced a record.
 * @param {Player} player @param {Game} record @param {() => boolean} current
 * @returns {Promise<Block[] | null>} */
export async function exportWorld(player, record, current) {
  if (!current()) return null;
  const games = lineage(player, record);
  if (!games) return null;
  const snapshot = games.map(({id, level, parent, parentPublic, shared, small, big, size, team, guess, right, generations, levels}) =>
    ({id, level, parent, parentPublic, shared, small, big, size, team, guess, right, generations, levels}));
  const unchanged = () => {
    if (!current()) return false;
    const path = lineage(player, record);
    return !!path && path.length === games.length && path.every((g,i) => g === games[i] &&
      (/** @type {(keyof typeof snapshot[number])[]} */ (Object.keys(snapshot[i]))).every(k => g[k] === snapshot[i][k]));
  };
  /** @type {Block[]} */
  const blocks = [];
  try {
    for (const game of games) {
      const parent = blocks.at(-1) || null;
      const block = await solveWorld(parent, game.small, game.big, colorOf(game.team));
      if (!unchanged() || !matches(game, parent, block)) return null;
      blocks.push(block);
    }
    await replayBatch(blocks);
    return unchanged() ? blocks : null;
  } catch { return null; }
}
