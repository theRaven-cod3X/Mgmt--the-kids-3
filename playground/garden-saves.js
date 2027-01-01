// The garden's worlds, kept on this device only, and only when the child taps "Keep this world", and the planets that
// somebody named in the garden or the workshop (planet-room.js), kept the same way. The workshop's solved puzzles are here too, by their station's number. The one file of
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

// ---------- the workshop's solved puzzles ----------
// Only the numbers of the solved stations, "01" to "12": never when, how often or how they were solved.
const SOLVED = 'pip.workshop.solved';
/** @returns {string[]} */
export function solvedPuzzles() {
  try { const list = JSON.parse(localStorage.getItem(SOLVED) || '[]'); return Array.isArray(list) ? [...new Set(list.filter((id) => /^(?:0[1-9]|1[0-2])$/.test(id)))] : []; } catch { return []; }
}
/** @param {readonly string[]} ids */
export function keepSolved(ids) { try { localStorage.setItem(SOLVED, JSON.stringify([...ids].sort())); } catch { /* they stay until the page closes */ } }
export function forgetSolved() { try { localStorage.removeItem(SOLVED); } catch { /* nothing kept */ } }

// ---------- the garden's move from malign.me to malign.tech (30 Dec 2026) ----------
// A browser keeps each site's storage apart, so worlds kept at malign.me have to be carried to malign.tech/garden/ once.
// They travel after the # of the address, which no server receives (garden-move.js, garden-moved.js). malign.me keeps
// its own copy until the garden says that it has the parcel, so a trip that breaks off loses nothing.
const TRIP = 'pip.garden.trip', MOVED = 'pip.garden.moved';
/** A parcel holds what fits in this many letters, and always one thing at least. The next trip takes the rest. */
export const PARCEL = 60_000;
/** The most worlds the garden takes in from a parcel: whatever is already kept, all of an old garden's fit. */
const MOST_CARRIED = MAX_KEPT * 2;
/** @typedef {{ worlds: Kept[], planets: import('./saved-planets.js').SavedPlanet[] }} Parcel */
const word = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');

/** On malign.me: the next parcel for the garden, as the end of its address, or '' when nothing waits.
 * @param {string} [place] the place on the page the visitor was going to, kept here until the garden has everything */
export function packParcel(place = '') {
  /** @type {Parcel} */
  const parcel = { worlds: [], planets: [] };
  let size = 0;
  const fits = (/** @type {unknown} */ one) => { const more = encodeURIComponent(JSON.stringify(one)).length; if (size && size + more > PARCEL) return false; size += more; return true; };
  for (const world of keptWorlds()) if (fits(world)) parcel.worlds.push(world);
  for (const planet of keptPlanets()) if (fits(planet)) parcel.planets.push(planet);
  if (!size) return '';
  const id = word();
  try {
    localStorage.setItem(TRIP, JSON.stringify({ id, place, worlds: parcel.worlds.map((w) => w.id), planets: parcel.planets.map((p) => p.seed) }));
  } catch { return ''; }
  return `#worlds-${id}~${encodeURIComponent(JSON.stringify(parcel))}`;
}

/** On malign.me: the garden has the parcel with this word on it, so its copy here can go. Any other word changes nothing.
 * @param {string} id @returns {string | null} the place the visitor was going to, or null for another word */
export function parcelArrived(id) {
  try {
    const trip = JSON.parse(localStorage.getItem(TRIP) || 'null');
    if (!trip || trip.id !== id) return null;
    for (const world of trip.worlds) forgetWorld(world);
    for (const seed of trip.planets) planetShelf.remove(seed);
    localStorage.removeItem(TRIP);
    return typeof trip.place === 'string' && /^[\w-]{1,60}$/.test(trip.place) ? trip.place : '';
  } catch { return null; }
}

/** In the garden: takes a parcel in, checked piece by piece like a world file. Nothing kept here is replaced.
 * @param {string} hash @param {(paper: unknown) => boolean} isWorld
 * @returns {string} the parcel's word when everything in it is kept here, or '' */
export function unpackParcel(hash, isWorld) {
  const found = /^#worlds-([a-z0-9]{12})~(.+)$/.exec(hash);
  if (!found) return '';
  try {
    const parcel = JSON.parse(decodeURIComponent(found[2])), here = keptWorlds();
    const worlds = (Array.isArray(parcel?.worlds) ? parcel.worlds : []).filter((/** @type {any} */ w) => typeof w?.id === 'string' && /^[a-z0-9]{8}$/.test(w.id));
    // What the garden could not open here, it could not open there either: it is left out, and nobody misses it.
    const fresh = worlds.filter((/** @type {Kept} */ w) => isWorld(w.paper) && !here.some((k) => k.id === w.id)).map((/** @type {Kept} */ w) => ({ id: w.id, paper: w.paper }));
    if (here.length + fresh.length > MOST_CARRIED || (fresh.length && !write([...here, ...fresh]))) return '';
    for (const planet of readPlanets(parcel?.planets).reverse()) if (!keptPlanets().some((p) => p.seed === planet.seed)) planetShelf.save(planet);
    return found[1];
  } catch { return ''; }
}

/** In the garden: whether this device has looked for older worlds at malign.me. It is asked once, ever. */
export const lookedBack = () => { try { return localStorage.getItem(MOVED) === '1'; } catch { return true; } };
/** Notes that it has. A browser that keeps nothing says false, and is never sent anywhere. */
export const lookBack = () => { try { localStorage.setItem(MOVED, '1'); return localStorage.getItem(MOVED) === '1'; } catch { return false; } };
