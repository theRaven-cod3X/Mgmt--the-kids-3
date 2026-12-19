// Three live bests per player and game. Period + descending score + first arrival
// are one sortable field, so SQLite and Firestore can use a single bounded range.
import { safePlayerNumber } from '../public/handle.js';
/** @typedef {import('./types.js').ArcadeDoc} Doc */
/** @typedef {import('./types.js').ArcadeScore} Score */
/** @typedef {import('./types.js').ArcadeSlot} Slot */

/** @type {Slot[]} */
export const periods = ['today', 'week', 'all'];
// Version 1 public fields are deliberately narrower than a private replay.
// In particular, never reflect arbitrary labels from a restored database.
const metrics = new Set([
  'moves', 'mistakes', 'hearts', 'flowers', 'chains', 'turns', 'accuracy', 'streak', 'perfect',
  'deliveries', 'difficulty', 'precision', 'longest', 'points', 'rescued', 'generations', 'population',
]);
/** @param {string} game @param {Slot} slot @param {string} at */
export function rankPrefix(game, slot, at) {
  const day = Math.floor(Date.parse(at) / 86_400_000);
  // 1970-01-01 was a Thursday. Week changes at 00:00 UTC on Monday.
  const bucket = slot === 'today' ? day : slot === 'week' ? Math.floor((day + 3) / 7) : 0;
  return game + '/' + slot + '/' + bucket + '/';
}

/** @param {string} game @param {Slot} slot @param {Score} result */
export function rankKey(game, slot, result) {
  return rankPrefix(game, slot, result.at) + String(1_000_000_000 - result.score).padStart(10, '0') + '/' + result.at + '/' + result.userId;
}

/** Never replace a better result in the current window or a concurrent newer window.
 * @param {string} tag @param {Doc | null} prior @param {import('./types.js').ArcadeChange} change */
export function applyChange(tag, prior, {id, doc}) {
  if (!/^[\w.-]+$/.test(id) || (doc && doc.tag !== tag) || (prior && prior.tag !== tag)) throw new Error('Invalid arcade binding.');
  if (!doc || !prior || doc.slot === 'save' || prior.slot === 'save') return true;
  const prefix = rankPrefix(doc.game, doc.slot, doc.result.at);
  return prior.rank.startsWith(prefix) ? doc.rank < prior.rank : doc.result.at > prior.result.at;
}

/** Export only reviewed fields. Private checkpoint inputs never belong on a public board.
 * @param {Doc} doc @returns {Score | null} */
export function publicResult(doc) {
  if (!doc || doc.slot === 'save' || !doc.result || !periods.includes(doc.slot)) return null;
  const { userId, score, won, at, stats } = doc.result;
  if (!safePlayerNumber(userId) || !Number.isSafeInteger(score) || score < 0 || score > 1_000_000 ||
      typeof won !== 'boolean' || typeof at !== 'string' || !Number.isFinite(Date.parse(at)) || new Date(at).toISOString() !== at ||
      !stats || typeof stats !== 'object' || Array.isArray(stats) || doc.rank !== rankKey(doc.game, doc.slot, doc.result)) return null;
  const entries = Object.entries(stats);
  if (entries.some(([key, n]) => !metrics.has(key) || !Number.isFinite(n) || n < 0)) return null;
  return { userId, score, won, at, stats: Object.fromEntries(entries) };
}
