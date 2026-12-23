// Private adult Share totals. No timestamps, drawings, addresses, answers or identity.
// Only the Share transaction can mark a game as counted. Deletion reverses the same
// contribution, including after a wallet has been detached.
import { BADGES, isFacts } from '../public/traits.js';
import { isAdult } from '../public/gate.js';
import { validGameProof } from './dao.js';

/** @typedef {import('./types.js').Game} Game */
/** @typedef {import('./types.js').GamingTotals} GamingTotals */

/** @returns {GamingTotals} */
function empty() {
  return { schema: 1, sharedGames: 0, correctPredictions: 0, continuations: 0, generations: 0,
    endings: { empty: 0, still: 0, loop: 0, restless: 0 }, badges: {}, linkedGames: 0 };
}

/** Read only known counters from either store. Never spread a stored map into a response.
 * @param {unknown} value @returns {GamingTotals | null} */
export function readTotals(value) {
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { return null; }
  }
  const v = /** @type {GamingTotals | null} */ (value);
  if (v?.schema !== 1 || !v.endings || !v.badges) return null;
  const { sharedGames, correctPredictions, continuations, generations, linkedGames } = v;
  const { empty, still, loop, restless } = v.endings;
  const endings = { empty, still, loop, restless };
  if (!Number.isSafeInteger(generations) || generations < 0 ||
      ![sharedGames, correctPredictions, continuations, linkedGames, ...Object.values(endings)]
        .every(n => Number.isSafeInteger(n) && n >= 0 && n <= sharedGames) ||
      empty + still + loop + restless !== sharedGames) return null;
  /** @type {Record<string, number>} */
  const badges = {};
  for (const id of Object.keys(BADGES)) {
    const n = v.badges[id];
    if (n === undefined) continue;
    if (!Number.isSafeInteger(n) || n < 0 || n > sharedGames) return null;
    if (n) badges[id] = n;
  }
  return { schema: 1, sharedGames, correctPredictions, continuations, generations, endings, badges, linkedGames };
}

/** @param {GamingTotals | null | undefined} previous @param {Game} g @param {1 | -1} sign
 * @returns {GamingTotals | null} */
export function changeTotals(previous, g, sign) {
  const f = g.worldFacts;
  if (g.profileVersion !== 1 || !g.tag || f?.schema !== 1 || !isFacts(f) ||
      f.generations !== g.generations || !validGameProof(g) ||
      (g.ageGroup !== null && !isAdult({ gate: 'ok', ageGroup: g.ageGroup }))) {
    // A damaged record must still be erasable. Discard its unreliable summary.
    if (sign < 0) return null;
    throw new Error('Invalid shared game for the private profile.');
  }
  const next = readTotals(previous) ?? empty();
  next.sharedGames += sign;
  if ((g.guess === 'lives') === g.alive) next.correctPredictions += sign;
  if (g.level > 0) next.continuations += sign;
  if (g.wallet && g.crypto) next.linkedGames += sign;
  next.generations += sign * g.generations;
  next.endings[f.ending] += sign;
  for (const id of new Set(f.badges)) next.badges[id] = (next.badges[id] || 0) + sign;
  return next.sharedGames ? readTotals(next) : null;
}

/** @param {GamingTotals | null | undefined} totals @param {boolean} linked */
export function gamingProfile(totals, linked) {
  const t = readTotals(totals) ?? empty();
  return { format: 'violet-night-gaming-profile/v1', game: 'violet-night',
    sharedGames: t.sharedGames, correctPredictions: t.correctPredictions,
    originals: t.sharedGames - t.continuations, continuations: t.continuations,
    generations: t.generations, endings: t.endings, badges: t.badges,
    crypto: { linked, linkedGames: linked ? t.linkedGames : 0, network: 'off-chain', minted: false } };
}
