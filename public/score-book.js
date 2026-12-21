import { isDailyGame, isScoreGame, replayDaily, replayFlight, validScore, SCORE_GAMES } from './game-scores.js';

/** @typedef {import('./game-scores.js').ScoreGame} ScoreGame */
/** @typedef {Partial<Record<ScoreGame, number[]>>} Results */
/** @typedef {import('./store.js').Player} Player */

/** Reload only bounded, numeric scores from this player, never device-wide standings.
 * @param {Results} [source] @returns {Results} */
export function cleanResults(source) {
  /** @type {Results} */
  const scores = {};
  for (const id of SCORE_GAMES) {
    const list = source?.[id];
    if (!Array.isArray(list)) continue;
    const valid = list.slice(0, 10).filter(n => validScore(id, n));
    if (valid.length) scores[id] = valid.sort((a, b) => b - a);
  }
  return scores;
}

/** One active seat. The completed flight's moves are only for an immediate voluntary share.
 * @param {() => Player|null} current @param {() => void} save */
export function createScoreBook(current, save) {
  /** @type {Results} */
  let guest = {};
  /** @type {Partial<Record<ScoreGame, number>>} */
  let latest = {};
  /** @type {number[]|null} */
  let moves = null;
  // Today's verified board moves for games 8 to 12, kept only for a voluntary share.
  /** @type {Partial<Record<ScoreGame, number[]>>} */
  let daily = {};
  let generation = 0;
  /** @type {Player|null} */
  let owner = null;
  /** @type {ScoreGame} */
  let recent = 'flappy';
  function reset() {
    guest = {};
    latest = {};
    moves = null;
    daily = {};
    recent = 'flappy';
    owner = current();
    generation++;
  }
  function bind() {
    if (owner !== current()) reset();
    const version = generation;
    const active = () => version === generation && current() === owner;
    /** @param {string} game @param {number} score */
    function record(game, score) {
      if (!active() || !isScoreGame(game) || !validScore(game, score)) return;
      const scores = cleanResults(owner ? owner.arcade : guest);
      scores[game] = [score, ...(scores[game] || [])].sort((a,b) => b - a).slice(0, 10);
      latest[game] = score;
      recent = game;
      if (owner) {
        owner.arcade = scores;
        save();
      } else guest = scores;
    }
    return {
      active,
      get recent() { return recent; },
      /** @param {string} game @param {number} score */
      /** @param {string} game @param {number} score @param {number[]} [actions] */
      onScore(game, score, actions) {
        if (game === 'flappy' || !active()) return;
        if (isDailyGame(game) && actions) {
          // Keep the best of today's verified boards. Other boards stay local.
          const replayed = replayDaily(game, actions);
          const kept = daily[game] && replayDaily(game, daily[game]);
          if (replayed === score && (!kept || score > kept)) daily[game] = actions.slice();
        }
        record(game, score);
      },
      /** @param {number[]} flaps */
      finishFlight(flaps) {
        if (!active()) return;
        const result = replayFlight(flaps);
        if (!result) return;
        moves = flaps.slice();
        record('flappy', result.score);
      },
      /** @param {ScoreGame} game */
      read(game) {
        const scores = active() ? cleanResults(owner ? owner.arcade : guest)[game] || [] : [];
        const last = active() ? latest[game] : undefined;
        const today = active() && isDailyGame(game) ? daily[game] : undefined;
        const entry = game === 'flappy' ? (active() && moves ? { flaps: moves.slice() } : null)
          : isDailyGame(game) ? (today && replayDaily(game, today) !== null ? { actions: today.slice() } : null)
          : scores.length ? { score: scores[0] } : null;
        return { scores, last, entry };
      },
    };
  }
  return { bind, reset };
}
