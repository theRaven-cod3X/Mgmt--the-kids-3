// A score is one integer. No quiz reply, family choice, birth date, device or clock value.
import { createRun } from './meteor-run.js';
import { flightResult } from './flight-result.js';
export { flightResult };

export const SCORE_GAMES = /** @type {const} */ (['flappy','stars','rocket','flight','ai','music','family','pairs','zodiac']);
/** @typedef {typeof SCORE_GAMES[number]} ScoreGame */
/** @param {unknown} game @returns {game is ScoreGame} */
export function isScoreGame(game) {
  return SCORE_GAMES.some(id => game === id);
}

/** @param {string} game @param {unknown} score @returns {score is number} */
export function validScore(game, score) {
  if (!isScoreGame(game) || typeof score !== 'number' || !Number.isSafeInteger(score)) return false;
  if (game === 'flappy') return score > 0 && score <= 7003 && (score % 10 === 0 || score >= 7001);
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
  return 'score' in body && validScore(game, body.score) ? body.score : null;
}
