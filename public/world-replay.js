// The account supplies one root-first path. All drawings come from the
// unlocked player's device. This checks a replay, never ownership or a mint.
import { MAX_LEVEL, TEAMS, colorOf, createWorld, fromDigits, mosaic, place, placeContinued, population, shrinkLevels, sizes, replayCap } from './life.js';
import { isFacts, worldFacts } from './traits.js';
import { matchesGameProof } from './fair-play.js';

/** @typedef {import('./traits.js').Facts} Facts */
/** @typedef {import('./store.js').GameRecord} GameRecord */
/** @typedef {{readonly levels: string, readonly generations: number}} Frame */

// Keep the scope of a check readable even with animal sounds selected.
export const REPLAY_WORDS = {
  action: 'Replay this history',
  missing: 'A drawing is missing from this device.',
  mismatch: 'The history could not be verified.',
  limited: 'The boards match. Some game fingerprints could not be checked.',
  confirmed: 'The boards and game fingerprints match.',
};

/** Map order can differ between stores. Badge order comes from worldFacts.
 * @param {Facts} saved @param {Facts} actual */
function sameFacts(saved, actual) {
  const keys = /** @type {(keyof Facts)[]} */ (Object.keys(actual));
  return Object.keys(saved).length === keys.length + 1 &&
    keys.every(k => k === 'patterns' || k === 'badges' || actual[k] === saved[k]) &&
    !Array.isArray(saved.patterns) && Object.keys(saved.patterns).length === Object.keys(actual.patterns).length &&
    Object.entries(actual.patterns).every(([k, n]) => saved.patterns[k] === n) &&
    actual.badges.length === saved.badges.length && actual.badges.every((badge, i) => saved.badges[i] === badge);
}

/** @param {string} bits @param {number} side */
const drawing = (bits, side) => typeof bits === 'string' && bits.length === side * side && !/[^01]/.test(bits);

/** A missing parent can simply have rolled off this device. Never fetch it
 * or substitute a thumbnail for the full, coloured cells of a parent.
 * @param {readonly import('./api.js').SharedWorld[]} path
 * @param {readonly GameRecord[]} games
 * @returns {{status: 'missing' | 'mismatch'} | {status: 'matched', frames: readonly Frame[]}} */
export function replayCollection(path, games) {
  if (!Array.isArray(path) || !Array.isArray(games) || !path.length || path.length > MAX_LEVEL + 1) return { status: 'mismatch' };
  /** @type {Set<string>} */
  const ids = new Set();
  for (const [level, row] of path.entries()) {
    if (!row || typeof row.id !== 'string' || !/^L-[A-Z2-9]{6}$/.test(row.id) || ids.has(row.id) ||
        row.root !== path[0].id || !isFacts(row.facts) || !('schema' in row.facts) || row.facts.schema !== 1 ||
        row.facts.generations > replayCap(level, row.facts.generations) || (level > 0 && row.facts.generations <= path[level - 1].facts.generations)) {
      return { status: 'mismatch' };
    }
    ids.add(row.id);
  }
  /** @type {Map<string, GameRecord>} */
  const selected = new Map();
  for (const game of games) {
    if (!game || !ids.has(game.id)) continue;
    if (selected.has(game.id)) return { status: 'mismatch' };
    selected.set(game.id, game);
  }
  if (selected.size !== path.length) return { status: 'missing' };

  const frames = [];
  /** @type {Uint8Array | undefined} */
  let end;
  for (const [level, row] of path.entries()) {
    const game = selected.get(row.id);
    const { board, small, big } = sizes(level), cap = replayCap(level, row.facts.generations);
    if (!game || game.shared !== true || game.versus || game.level !== level || game.size !== board ||
        game.parent !== (level ? path[level - 1].id : null) || (level > 0 && game.parentPublic === false) ||
        (game.team !== null && !TEAMS.includes(game.team)) || (game.guess !== 'lives' && game.guess !== 'dies') ||
        !drawing(game.small, small) || !drawing(game.big, big)) {
      return { status: 'mismatch' };
    }
    const a = fromDigits(game.small), b = fromDigits(game.big), colour = colorOf(game.team);
    if (population(a) + population(b) < 3) return { status: 'mismatch' }; // The Share minimum excludes the parent.
    const start = end ? placeContinued(end, a, b, level, colour) : place(a, b, colour);
    const run = createWorld(start, board, cap).finish();
    const levels = shrinkLevels(mosaic(run), board);
    if (game.generations !== run.gen || game.right !== (run.alive === (game.guess === 'lives')) ||
        game.levels !== levels || !sameFacts(row.facts, worldFacts(run, start))) return { status: 'mismatch' };
    frames.push(Object.freeze({ levels, generations: run.gen }));
    end = run.board;
  }
  return { status: 'matched', frames: Object.freeze(frames) };
}

/** Rebuild the entire history first. The server may omit an older receipt
 * whose final field used to be a private time. Still check every available
 * receipt. No lookups, wallet requests or local timestamps are needed.
 * @param {readonly import('./api.js').SharedWorld[]} path
 * @param {readonly GameRecord[]} games
 * @returns {Promise<{status: 'missing' | 'mismatch'} | {status: 'matched', frames: readonly Frame[], confirmed: boolean}>} */
export async function verifyReplay(path, games) {
  const result = replayCollection(path, games);
  if (result.status !== 'matched') return result;
  const checks = await Promise.all(path.map(async ({ id, receipt }) => {
    if (!receipt || !globalThis.crypto?.subtle) return null;
    const game = games.find(g => g?.id === id);
    if (!game) return false;
    const { level, parent, small, big, guess, right, generations } = game;
    try {
      return await matchesGameProof({ id, level, parent, small, big, guess, alive: right === (guess === 'lives'),
        generations, createdAt: receipt.day, proof: receipt.proof });
    } catch { return null; } // A platform without a working digest can still replay the boards.
  }));
  if (checks.includes(false)) return { status: 'mismatch' };
  return { ...result, confirmed: !checks.includes(null) };
}
