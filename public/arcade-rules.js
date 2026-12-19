// The same rules run in the browser, on the youth hosts and in the score service.
// Only import modules whose top level is pure. A replay is a bounded list of game moves.
import * as falling from './arcade-falling.js';
import * as beat from './arcade-beat.js';
import * as mail from './arcade-mail.js';
import * as comet from './arcade-comet.js';
import * as seed from './arcade-seed.js';
import { verifyClassic, competitiveClassic } from './arcade-classics.js';

/** @typedef {import('./arcade-types.js').Round} Round */
/** @typedef {import('./arcade-types.js').VerifiedRound} VerifiedRound */
/** @typedef {import('./arcade-types.js').Outcome} Outcome */
export const GAMES = Object.freeze({ falling, beat, mail, comet, seed });
export const CLASSICS = Object.freeze(['stars','rocket','flight','ai','music','family','pairs']);
export const EXTRA = Object.freeze(Object.keys(GAMES));
/** @param {string} game @returns {game is keyof typeof GAMES} */
export function isNewGame(game) { return Object.hasOwn(GAMES, game); }
/** @param {string} game */
export function isArcadeGame(game) { return isNewGame(game) || CLASSICS.includes(game); }
/** @param {string} game */
export function canPublish(game) { return isNewGame(game) || (CLASSICS.includes(game) && competitiveClassic(game)); }
/** @param {number} [ms] */
export function challengeDay(ms = Date.now()) { return Math.floor(ms / 86400000); }

/** Never copy client scores, dates, player IDs or display text into the adjudicated result.
 * @param {unknown} input @returns {VerifiedRound|null} */
export function verifyRound(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length !== 5) return null;
  const r = /** @type {Partial<Round>} */ (input);
  if (!['game','version','seed','relaxed','actions'].every(k => Object.hasOwn(r, k)) ||
      r.version !== 1 || typeof r.game !== 'string' || !isArcadeGame(r.game) ||
      typeof r.seed !== 'number' || !Number.isInteger(r.seed) || r.seed < 0 || r.seed > 0xffffffff ||
      typeof r.relaxed !== 'boolean' || !Array.isArray(r.actions) || r.actions.length > 256) return null;
  for (const n of r.actions) if (!Number.isInteger(n) || n < 0 || n > 65535) return null;
  const {game, version, relaxed} = r;
  const actions = [...r.actions];
  /** @type {Outcome|null} */
  const result = isNewGame(game) ? GAMES[game].simulate(r.seed, actions, relaxed) : verifyClassic(game, r.seed, actions, relaxed);
  if (!result || !Number.isSafeInteger(result.score) || result.score < 0 || result.score > 1_000_000 ||
      Object.values(result.stats).some(n => !Number.isFinite(n) || n < 0)) return null;
  const {done, won, score, stats} = result;
  return {version, game, seed: r.seed, relaxed, actions, done, won, score, stats};
}

/** Strip derived data before storage, export or transmission. @param {Round} r @returns {Round} */
export function movesOf({game, seed, actions, relaxed}) {
  return {version: 1, game, seed, relaxed, actions: [...actions]};
}
