// The garden's worlds, kept on this device only, and only when the child taps "Keep this world", and the planets that
// somebody named in the garden or the workshop (planet-room.js), kept the same way. The one file of
// Pip's places that uses the browser's storage (a test checks): no account, no name, nothing sent. What is kept is a
// world on paper (world.js, toPaper): the board, the mosaic, the step, the friends' animals and the stickers.
// "Forget" takes a world away; clearing the browser's data takes them all.

import { readPlanets, withPlanet } from './saved-planets.js';

const KEY = 'pip.garden.worlds';
const PLANETS = 'pip.planets';
/** At most this many worlds on one device. When they are all taken, the garden asks the child to forget one first. */
export const MAX_KEPT = 6;

/** @typedef {{ id: string, paper: unknown }} Kept */

/** @returns {Kept[]} */
export function keptWorlds() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list.filter((k) => k && typeof k.id === 'string' && /^[a-z0-9]{8}$/.test(k.id)) : [];
  } catch { return []; }
}

/** @param {Kept[]} list @returns {boolean} */
function write(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; }
}

/**
 * Keeps a world, first in the list: the list starts with the world last played.
 * @param {string | null} id @param {unknown} paper @returns {string | null} the world's id, or null when the device would not keep it
 */
export function keepWorld(id, paper) {
  const list = keptWorlds();
  const at = id ? list.findIndex((k) => k.id === id) : -1;
  if (at >= 0) {
    const kept = { id: list[at].id, paper };
    list.splice(at, 1);
    return write([kept, ...list]) ? kept.id : null;
  }
  if (list.length >= MAX_KEPT) return null; // never drop a world the child kept
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const fresh = Array.from(bytes, (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
  return write([{ id: fresh, paper }, ...list]) ? fresh : null;
}

/** @param {string} id */
export function forgetWorld(id) {
  const list = keptWorlds().filter((k) => k.id !== id);
  if (list.length) write(list);
  else try { localStorage.removeItem(KEY); } catch { /* nothing kept */ }
}

/** @returns {import('./saved-planets.js').SavedPlanet[]} */
function keptPlanets() {
  try { return readPlanets(JSON.parse(localStorage.getItem(PLANETS) || '[]')); } catch { return []; }
}
/** The named planets of this device. A device that will not keep one says so with an error. @type {import('./saved-planets.js').PlanetShelf} */
export const planetShelf = {
  list: keptPlanets,
  save(planet) {
    const list = withPlanet(keptPlanets(), planet);
    if (!list) throw new Error('No room.');
    localStorage.setItem(PLANETS, JSON.stringify(list));
    return list;
  },
  remove(seed) {
    const list = keptPlanets().filter((p) => p.seed !== seed);
    if (list.length) localStorage.setItem(PLANETS, JSON.stringify(list)); else localStorage.removeItem(PLANETS);
    return list;
  },
};
