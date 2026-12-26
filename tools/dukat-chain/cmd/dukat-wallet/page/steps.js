// What a player can do next with a world: always one thing. Everything else the page keeps under "More". Pure, so that
// tests can ask it.
import { BEEP_JOINS } from './beep.js';

export const FIRST = 32, PLANET = 16384;
/** How wide a world is when the lantern game ends. */
export const PLAYED = 256;
/**
 * What this asks about a world, and about the search.
 * @typedef {{ id: string, settled: boolean, side: number, generations: number, stake?: string, asked?: unknown, playing?: unknown, next?: unknown, sought?: { mine: boolean }, opens?: boolean, joins?: boolean, planet?: unknown }} World
 * @typedef {{ world: string, found: boolean, planet?: boolean }} Search
 */

/** Every width a world has on its way to a planet. */
export const WIDTHS = Array.from({ length: Math.log2(PLANET / FIRST) + 1 }, (_, i) => FIRST * 2 ** i);

/**
 * The next step of the player's own world.
 * @param {World} w the world, as dukat-wallet shows it
 * @param {Search | null | undefined} search what this computer looks for now
 * @param {Record<string, { won: boolean }>} met the matches against Beep on this world, by its width
 * @returns {'pip' | 'finish' | 'looking' | 'look' | 'stake' | 'playing' | 'planet-found' | 'planet-looking' | 'planet-look' | 'beep' | 'grow' | 'join' | 'planet' | 'visit' | 'done' | 'vote' | 'empty'}
 */
export function nextStep(w, search, met) {
  const mine = search?.world === w.id ? search : null;
  const bigger = mine && !mine.planet ? mine : null, planet = mine?.planet ? mine : null;
  if (!w.settled) return 'pip';
  if (planet?.found) return 'planet-found';
  if (w.asked) return bigger?.found ? 'finish' : bigger ? 'looking' : w.stake ? 'look' : 'stake';
  if (w.playing) return 'playing';
  if (w.sought?.mine) return planet ? 'planet-looking' : 'planet-look';
  if (w.side >= BEEP_JOINS && !met?.[w.side]) return 'beep';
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
