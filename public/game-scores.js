// A score is one integer. No quiz reply, family choice, birth date, device or clock value.
import { createRun } from './meteor-run.js';
import { flightResult } from './flight-result.js';
import * as falling from './arcade-falling.js';
import * as beat from './arcade-beat.js';
import * as mail from './arcade-mail.js';
import * as comet from './arcade-comet.js';
import * as seed from './arcade-seed.js';
export { flightResult };

export const SCORE_GAMES = /** @type {const} */ (['flappy','stars','rocket','flight','ai','music','family','pairs','zodiac',
  'falling','beat','mail','comet','seed']);
// Games 8 to 12 replay their moves. Everyone gets the same board each UTC day.
const ARCADE = Object.freeze({ falling, beat, mail, comet, seed });
/** @param {string} game @returns {game is keyof typeof ARCADE} */
export const isDailyGame = game => Object.hasOwn(ARCADE, game);
/** @param {number} [ms] */
export const challengeDay = (ms = Date.now()) => Math.floor(ms / 86400000);
/** The day's shared board. Replay deals other boards from the same day. @param {number} day @param {number} [variant] */
export const dailyRound = (day, variant = 0) => (day * 7 + variant * 131) >>> 0;
/** Replay today's board from its moves alone, never a score the browser sends.
 * @param {string} game @param {unknown} actions @param {number} [ms] @returns {number|null} */
export function replayDaily(game, actions, ms = Date.now()) {
  if (!isDailyGame(game) || !Array.isArray(actions) || actions.length > 256 ||
      !actions.every(n => Number.isInteger(n) && n >= 0 && n <= 65535)) return null;
  const result = ARCADE[game].simulate(dailyRound(challengeDay(ms)), [...actions], false);
  return result?.done && Number.isSafeInteger(result.score) && result.score > 0 && result.score <= 1_000_000 ? result.score : null;
}
/** @typedef {typeof SCORE_GAMES[number]} ScoreGame */
/** @param {unknown} game @returns {game is ScoreGame} */
export function isScoreGame(game) {
  return SCORE_GAMES.some(id => game === id);
}

/** @param {string} game @param {unknown} score @returns {score is number} */
export function validScore(game, score) {
  if (!isScoreGame(game) || typeof score !== 'number' || !Number.isSafeInteger(score)) return false;
  if (game === 'flappy') return score > 0 && score <= 7003 && (score % 10 === 0 || score >= 7001);
  if (isDailyGame(game)) return score > 0 && score <= 1_000_000;
  // These are completion scores only. Never infer a family or a child's preferences.
  if (game === 'family' || game === 'ai') return score === 100;
  return score >= 10 && score <= 100 && score % 10 === 0;
}

// Replay an adult flight with fixed geometry, the same physics as the client and no wall clock.
// Only game ticks where the jet fires, never a device time, pointer coordinates or device width.
// One action per tick, first at launch. A seven-gate flight cannot last 16 seconds.
/** @param {unknown} taps */
export function replayFlight(taps) {
  const limit = 16 * 120;
  if (!Array.isArray(taps) || taps.length > limit || taps[0] !== 0) return null;
  const run = createRun(0, 720);
  let previous = -1;
  for (const tick of taps) {
    if (!Number.isSafeInteger(tick) || tick <= previous || tick >= limit) return null;
    if (previous !== -1) run.step((tick - previous) / 120);
    if (run.state.status !== 'playing') return null;
    run.flap();
    previous = tick;
  }
  run.step(16);
  return run.state.status === 'playing' ? null : flightResult(run.state);
}

/** @param {string} game @param {unknown} body @returns {number|null} */
export function scoreFromEntry(game, body) {
  if (!isScoreGame(game) || !body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== 1) return null;
  if (game === 'flappy') return 'flaps' in body ? replayFlight(body.flaps)?.score ?? null : null;
  if (isDailyGame(game)) return 'actions' in body ? replayDaily(game, body.actions) : null;
  return 'score' in body && validScore(game, body.score) ? body.score : null;
}
