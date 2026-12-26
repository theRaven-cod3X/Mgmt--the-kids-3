// The planets a player has named: the seed that draws each one, and its name. A planet is worked out from its seed, so
// nothing else needs keeping. The same check serves the player's own device, the game account and the answers from it.
import { planetName } from './planet-atlas.js';
import { rudeText } from './nickname.js';
import { shapeIn } from './planet-map.js';

/** At most so many for one player, the newest first. */
export const MOST_PLANETS = 24;
/** @typedef {{ seed: string, name: string }} SavedPlanet */
/** Where a page keeps them. Each answers with the list as it is then. `said` tells the player where a planet went,
 * if it is not on this device.
 * @typedef {{ said?: (name: string) => string, list: () => SavedPlanet[] | Promise<SavedPlanet[]>, save: (planet: SavedPlanet) => SavedPlanet[] | Promise<SavedPlanet[]>, remove: (seed: string) => SavedPlanet[] | Promise<SavedPlanet[]> }} PlanetShelf */

/** One planet as it is kept, or null. @param {unknown} value @returns {SavedPlanet | null} */
export function readPlanet(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 2) return null;
  const { seed, name } = /** @type {Record<string, unknown>} */ (value);
  if (typeof seed !== 'string' || !/^[0-9a-f]{16}-(?:\d|[1-5]\d|6[0-3])$/.test(seed) && !(/^[0-9a-f]{16}~[0-9a-z]{1,4096}(~[0-9a-z]{1,4096})?$/.test(seed) && shapeIn(seed))) return null; // as shapedSeed in planet-map.js gives it, or planetOf before it
  return typeof name === 'string' && name.length < 100 && planetName(name) === name && !rudeText(name) ? { seed, name } : null;
}
/** A whole list, without what cannot be read. @param {unknown} value @returns {SavedPlanet[]} */
export function readPlanets(value) {
  /** @type {SavedPlanet[]} */
  const list = [];
  for (const one of Array.isArray(value) ? value : []) {
    const planet = readPlanet(one);
    if (planet && list.length < MOST_PLANETS && !list.some((p) => p.seed === planet.seed)) list.push(planet);
  }
  return list;
}
/** The list with this planet first, under its newest name, or null when there is no room for another one.
 * @param {readonly SavedPlanet[]} list @param {SavedPlanet} planet @returns {SavedPlanet[] | null} */
export function withPlanet(list, planet) {
  const others = list.filter((p) => p.seed !== planet.seed);
  return others.length < MOST_PLANETS ? [planet, ...others] : null;
}
