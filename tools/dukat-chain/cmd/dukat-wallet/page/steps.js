// What a player can do next with a world: always one thing. Everything else the page keeps under "More". Pure, so that
// tests can ask it.
/** How wide a planet is. A world grows no wider. */
export const PLANET = 16384;
/**
 * What this asks about a world, and about the search.
 * @typedef {{ id: string, settled: boolean, side: number, generations: number, stake?: string, asked?: unknown, playing?: unknown, next?: unknown, waits?: unknown, sought?: { mine: boolean }, opens?: boolean, joins?: boolean, planet?: unknown }} World
 * @typedef {{ world: string, found: boolean, planet?: boolean }} Search
 */

/** How many of a step's three stages are done: opened by a transaction, mined by a computer, checked by all validators.
 * @param {string} step @returns {number | undefined} */
export const stageOf = (step) => /** @type {Record<string, number>} */ ({ lanterns: 0, grow: 0, stake: 1, look: 1, looking: 1, finish: 2, playing: 2 })[step];

/**
 * The next step of the player's own world.
 * @param {World} w the world, as dukat-wallet shows it
 * @param {Search | null | undefined} search what this computer looks for now
 * @returns {'pip' | 'finish' | 'looking' | 'look' | 'stake' | 'playing' | 'planet-found' | 'planet-looking' | 'planet-look' | 'lanterns' | 'grow' | 'join' | 'planet' | 'visit' | 'done' | 'vote' | 'empty'}
 */
export function nextStep(w, search) {
  const mine = search?.world === w.id ? search : null;
  const bigger = mine && !mine.planet ? mine : null, planet = mine?.planet ? mine : null;
  if (!w.settled) return 'pip';
  if (planet?.found) return 'planet-found';
  if (w.asked) return bigger?.found ? 'finish' : bigger ? 'looking' : w.stake ? 'look' : 'stake';
  if (w.playing) return 'playing';
  if (w.sought?.mine) return planet ? 'planet-looking' : 'planet-look';
  if (w.waits) return 'lanterns'; // before anything else, also on the widest board
  if (w.next) return 'grow';
  if (!w.generations) return 'empty';
  if (w.side < PLANET) return 'vote';
  if (w.joins) return 'join';
  return w.opens ? 'planet' : w.planet ? 'visit' : 'done';
}

/** Which of a player's worlds needs them first: one that waits for a signature, then the widest. @template {World} W @param {W[]} worlds @param {Search | null | undefined} [search] @returns {W | undefined} */
export function first(worlds, search) {
  const waits = (/** @type {World} */ w) => (search?.found && search.world === w.id ? 2 : w.settled ? 0 : 1);
  return worlds.toSorted((a, b) => waits(b) - waits(a) || b.side - a.side || b.generations - a.generations || (a.id < b.id ? -1 : 1))[0];
}
