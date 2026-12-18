// Private, reproducible measurements of a shared board. No new fields in the
// database, public gallery, ledger or chain. See WORLD-MEASUREMENTS.md.
import { createHash } from 'node:crypto';
import { isAdult } from '../public/gate.js';
import { MAX_LEVEL, sizes, replayCap } from '../public/life.js';
import { isFacts } from '../public/traits.js';
import { gameProof } from './dao.js';

/** @typedef {import('./types.js').StoredWorldFacts} Facts */
/** @typedef {import('./types.js').Game} Game */
const fields = ['schema', 'generations', 'ending', 'period', 'startCells', 'endCells', 'peakCells',
  'peakAt', 'territory', 'territoryShare', 'patterns', 'symmetry', 'badges'];

/** Both adapters read untrusted stored JSON. Keep the v1 shape closed,
 * including the two nested collections. @param {unknown} value @returns {value is Facts} */
export function storedFacts(value) {
  const f = /** @type {Facts | null} */ (value);
  // Check badge types before checking the known badge names.
  return f?.schema === 1 && Array.isArray(f.badges) && f.badges.length > 0 && f.badges.length <= 10 &&
    f.badges.every(b => typeof b === 'string') && new Set(f.badges).size === f.badges.length && isFacts(f) && Object.keys(f).length === fields.length && fields.every(k => Object.hasOwn(f, k)) &&
    !Array.isArray(f.patterns) && Object.values(f.patterns).every(n => Number.isSafeInteger(n) && n > 0);
}

/** One bounded scan of the existing mosaic, never a simulation per exported
 * game. The checksum binds the measurements to this game's historic proof.
 * It does not assert ownership or authenticate a database.
 * @param {Game} g */
export function measureWorld(g) {
  const f = g.worldFacts;
  if (!storedFacts(f) || (g.ageGroup !== null && !isAdult({ gate: 'ok', ageGroup: g.ageGroup })) ||
      !Number.isInteger(g.level) || g.level < 0 || g.level > MAX_LEVEL) return null;
  const { board, small, big } = sizes(g.level);
  const cap = replayCap(g.level, g.generations);
  const area = board * board;
  if (g.size !== board || typeof g.levels !== 'string' || g.levels.length !== area ||
      typeof g.small !== 'string' || g.small.length !== small * small || /[^01]/.test(g.small) ||
      typeof g.big !== 'string' || g.big.length !== big * big || /[^01]/.test(g.big) ||
      g.generations !== f.generations || f.generations > cap || f.period > f.generations ||
      f.peakAt > f.generations || f.peakCells > f.territory || f.peakCells < Math.max(f.startCells, f.endCells) ||
      f.territoryShare !== Math.round(100 * f.territory / area) || g.alive !== (f.endCells > 0) ||
      (g.guess !== 'lives' && g.guess !== 'dies') || g.right !== (g.alive === (g.guess === 'lives')) ||
      g.proof !== gameProof(g)) return null;
  const ending = !f.endCells ? 'empty' : f.period === 1 ? 'still' : f.period > 1 ? 'loop' : 'restless';
  const patterns = Object.keys(f.patterns).sort().map(k => [k, f.patterns[k]]);
  const groups = Object.values(f.patterns).reduce((sum, n) => sum + n, 0);
  if (ending !== f.ending || (ending === 'empty' && f.period !== 0) ||
      (ending === 'restless' && f.generations !== cap) || groups > f.endCells || !!groups !== g.alive) return null;

  const intensityCells = [0, 0, 0, 0, 0];
  const rows = new Set(), columns = new Set();
  for (let i = 0; i < area; i++) {
    const level = g.levels.charCodeAt(i) - 48;
    if (level < 0 || level > 4) return null;
    intensityCells[level]++;
    if (level) { rows.add(Math.floor(i / board)); columns.add(i % board); }
  }
  if (f.territory !== area - intensityCells[0] || f.endCells !== intensityCells[4]) return null;

  const format = 'violet-night/world-measurements/v1';
  const metrics = {
    intensityCells, touchedRows: rows.size, touchedColumns: columns.size, groups,
    netLiveCells: f.endCells - f.startCells, finalDensityBps: Math.round(f.endCells * 10000 / area),
    peakDensityBps: Math.round(f.peakCells * 10000 / area),
  };
  // Only ordered tuples and sorted pattern names enter the digest. Database
  // map order, language and the account's sign-in method cannot change it.
  const text = JSON.stringify([format, g.proof, board, g.levels, f.schema, f.generations, f.ending,
    f.period, f.startCells, f.endCells, f.peakCells, f.peakAt, f.territory, f.territoryShare,
    patterns, f.symmetry, f.badges, intensityCells, rows.size, columns.size, groups,
    metrics.netLiveCells, metrics.finalDensityBps, metrics.peakDensityBps]);
  return { format, ...metrics, sha256: createHash('sha256').update(text).digest('hex') };
}
