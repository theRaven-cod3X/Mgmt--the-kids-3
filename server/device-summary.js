// An optional snapshot of the device's last 50 solo results. Self-reported,
// never used for scoring, proofs, AI, DAO membership or wallet activity.
import { BADGES } from '../public/traits.js';

/** Reject extra fields at the write boundary and on reads of stored snapshots.
 * @param {unknown} value @returns {import('./types.js').DeviceSummary | null} */
export function readDeviceSummary(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 4 ||
      !['games', 'wins', 'generations', 'badges'].every(key => Object.hasOwn(value, key))) return null;
  const { games, wins, generations, badges } = /** @type {import('./types.js').DeviceSummary} */ (value);
  if (!Number.isSafeInteger(games) || games < 1 || games > 50 ||
      !Number.isSafeInteger(wins) || wins < 0 || wins > games ||
      // Historic 128 × 128 games could run 132 generations.
      !Number.isSafeInteger(generations) || generations < 0 || generations > games * 132 ||
      !badges || typeof badges !== 'object' || Array.isArray(badges)) return null;
  /** @type {Record<string,number>} */
  const counters = {};
  for (const [id, count] of Object.entries(badges)) {
    if (!Object.hasOwn(BADGES, id) || !Number.isSafeInteger(count) || count < 1 || count > games) return null;
    counters[id] = count;
  }
  return { games, wins, generations, badges: counters };
}
