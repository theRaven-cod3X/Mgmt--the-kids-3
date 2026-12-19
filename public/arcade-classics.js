// Version 1 of the film games. The board and the verifier share their layouts.
// A seed is a layout index, never a player ID. Only game moves enter a replay.
export const CLASSIC_TILES = [[0,1,2,1,2,0],[1,2,0,0,1,2],[2,1,0,2,0,1]];
export const CLASSIC_TUNES = [[1,3,2,4],[4,2,3,1],[1,2,4,3],[2,3,1,4]];
export const CLASSIC_COURSE = [0,2,1,0,1];

/** @param {string} game */
export function competitiveClassic(game) {
  return game === 'stars' || game === 'rocket' || game === 'flight' || game === 'music' || game === 'pairs';
}

/**
 * A flight ends at the fifth lane or the third meteor. Pip lands either way.
 * @param {number} seed @param {readonly number[]} actions
 * @returns {import('./arcade-types.js').Outcome | null}
 */
function flight(seed, actions) {
  if (seed >= 3 || actions.length > CLASSIC_COURSE.length) return null;
  let hearts = 3;
  for (let turn = 0; turn < actions.length; turn++) {
    if (!hearts || actions[turn] >= 3) return null;
    if (actions[turn] !== (CLASSIC_COURSE[turn] + seed) % 3) hearts--;
  }
  const moves = actions.length, mistakes = 3 - hearts;
  if (hearts && moves !== CLASSIC_COURSE.length) return null;
  const score = Math.max(1, Math.round(100 * (moves - mistakes) / CLASSIC_COURSE.length));
  return { done: true, won: hearts > 0, score, stats: { moves, mistakes, hearts } };
}

/**
 * Check a completed scene. A puzzle keeps the first attempt at each step and
 * its correction, if needed. Extra practice is free. One move in pairs is two
 * tile positions. This caps even an unhurried game at twelve small integers.
 * @param {string} game @param {number} seed @param {readonly number[]} actions @param {boolean} relaxed
 * @returns {import('./arcade-types.js').Outcome | null}
 */
export function verifyClassic(game, seed, actions, relaxed) {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff || typeof relaxed !== 'boolean' ||
      !Array.isArray(actions) || actions.length > 12) return null;
  if (!competitiveClassic(game)) {
    // A quiz has a local completion mark only. There is no replay of its answers.
    if ((game !== 'ai' && game !== 'family') || !relaxed || seed || actions.length) return null;
    return { done: true, won: true, score: 1, stats: {} };
  }
  for (const move of actions) if (!Number.isInteger(move) || move < 0 || move > 5) return null;
  if (game === 'flight') return flight(seed, actions);

  const pairs = game === 'pairs', tune = game === 'music';
  if (seed >= (pairs ? CLASSIC_TILES.length : tune ? CLASSIC_TUNES.length : 1)) return null;
  const target = game === 'stars' ? 5 : tune ? CLASSIC_TUNES[seed].length : 3;
  const stride = pairs ? 2 : 1;
  if (actions.length % stride) return null;
  let step = 0, retry = false;
  /** @type {Set<number>} */
  const matched = new Set();
  for (let i = 0; i < actions.length; i += stride) {
    if (step === target) return null;
    const move = actions[i];
    let correct;
    if (pairs) {
      const other = actions[i + 1];
      if (move === other || matched.has(move) || matched.has(other)) return null;
      correct = CLASSIC_TILES[seed][move] === CLASSIC_TILES[seed][other];
      if (correct) { matched.add(move); matched.add(other); }
    } else if (tune) {
      if (move >= 4) return null;
      correct = move + 1 === CLASSIC_TUNES[seed][step];
    } else {
      // Stars and rocket parts stay locked once connected.
      if (move < step || move >= target) return null;
      correct = move === step;
    }
    if (!correct && retry) return null;
    if (correct) step++;
    retry = !correct;
  }
  if (step !== target) return null;
  const moves = actions.length / stride;
  return { done: true, won: true, score: Math.round(100 * target / moves), stats: { moves, mistakes: moves - target } };
}
