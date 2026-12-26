// The one map on which all planets lie: squares side by side, each a planet of 16,384 squares, and Slovjacko in the middle.
// The rule of who lies beside whom (docs/JOINED-MAP.md):
//
// - Next in the chain. The world of a lantern game gets its place as soon as the chain has recorded it: beside the world
//   recorded before it, on a side that the hashes of its transaction and block choose. Nobody picks it.
// - Two and one. Whoever has a new planet of full width is offered three places: two beside players' planets, one in the nearer half of
//   the map (home) and one in the farther half (frontier), and one beside a planet that nobody owns (middle). They pick one.
//   Where no such place is free, the middle one is a place that brings a common planet to life right beside it.
// - Birth. An empty place with planets on three of its sides becomes a common planet, which nobody owns.
// - Next door. Who grows a second planet is offered the free sides of their own.
// - Eight around you. A player sees the planet they stand for and the eight places around it, corners too. When their flag
//   stands on all eight, they may move on to one of them and see the next places. Nobody loses a planet by it.
// - The edge. A ship that sails to an empty place finds a common planet there.
//
// Everything follows from the planets that are there and one line of text, in whole numbers. So every computer comes to the
// same offer, and on the chain the text is the hash of the block after the request. A place is given once and never moves.
import { chanceOf, mix } from './planet-map.js';

/**
 * @typedef {'common' | 'player'} Kind
 * @typedef {{ e: number, s: number, kind: Kind, seed: string, name: string }} Spot a planet, so many places east and south of the middle
 * @typedef {{ e: number, s: number }} Place
 * @typedef {{ kind: 'home' | 'frontier' | 'middle' | 'beside', place: Place }} Offer
 */

/** North, east, south and west, as a ship counts the edges. */
export const SIDES = Object.freeze(/** @type {[number, number][]} */ ([[0, -1], [1, 0], [0, 1], [-1, 0]]));
/** So many planets around an empty place make a common one. */
export const BIRTH = 3;
/** @returns {Spot} */
export const first = () => ({ e: 0, s: 0, kind: 'common', seed: 'Pip', name: 'Slovjacko' });

const key = (/** @type {Place} */ p) => `${p.e},${p.s}`;
/** How many crossings lie between two places. @param {Place} a @param {Place} [b] */
export const crossings = (a, b = { e: 0, s: 0 }) => Math.abs(a.e - b.e) + Math.abs(a.s - b.s);
/** @param {readonly Spot[]} map @param {Place} place */
export const at = (map, place) => map.find((p) => p.e === place.e && p.s === place.s);
/** What lies on the four sides of a place, in the order of SIDES. @param {readonly Spot[]} map @param {Place} place */
export const around = (map, place) => SIDES.map(([e, s]) => at(map, { e: place.e + e, s: place.s + s }));

/** The eight places around one, from the north-west, row by row. @param {Place} place @returns {Place[]} */
export const ring = ({ e, s }) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((x) => ({ e: e + x, s: s + y }))).filter((p) => p.e !== e || p.s !== s);
/** The places around a player where their flag does not stand yet. When there are none, they may move on to one of the eight.
 * @param {readonly Place[]} flags their own planets count too @param {Place} base */
export const left = (flags, base) => ring(base).filter((p) => !flags.some((f) => f.e === p.e && f.s === p.s));

/** @typedef {Place & { beside: Spot[] }} Free */
/** All empty places beside a planet, the nearest to the middle first. @param {readonly Spot[]} map @returns {Free[]} */
export function free(map) {
  const taken = new Set(map.map(key)), /** @type {Map<string, Free>} */ found = new Map();
  for (const p of map) for (const [e, s] of SIDES) {
    const place = { e: p.e + e, s: p.s + s }, k = key(place);
    if (taken.has(k)) continue;
    const known = found.get(k);
    if (known) known.beside.push(p); else found.set(k, { ...place, beside: [p] });
  }
  return [...found.values()].sort((a, b) => crossings(a) - crossings(b) || a.s - b.s || a.e - b.e);
}

/** Whole numbers below n, one after the other, from a line of text. @param {string} text */
function dice(text) {
  let now = chanceOf(text);
  return (/** @type {number} */ n) => { now = BigInt.asUintN(64, now + 0x9e3779b97f4a7c15n); return Number(mix(now) % BigInt(n)); };
}

/**
 * The three places for a new planet. While the map is small, a kind can be missing. Then another free place takes its
 * turn, so there are always three.
 * @param {readonly Spot[]} map @param {string} chance @returns {Offer[]}
 */
export function offers(map, chance) {
  const next = dice(`pip-atlas/1\0${chance}`), all = free(map), /** @type {Set<Free>} */ used = new Set();
  const take = (/** @type {Free[]} */ from) => { const left = from.filter((p) => !used.has(p)); if (!left.length) return null; const one = left[next(left.length)]; used.add(one); return one; };
  const players = all.filter((p) => p.beside.some((b) => b.kind === 'player')), half = Math.ceil(players.length / 2);
  const ripe = new Set(all.filter((p) => p.beside.length === BIRTH - 1).map(key)); // one planet more, and a common one is born there
  const middle = take(all.filter((p) => p.beside.some((b) => b.kind === 'common'))) || take(all.filter((p) => SIDES.some(([e, s]) => ripe.has(key({ e: p.e + e, s: p.s + s })))));
  const near = all.slice(0, Math.ceil(all.length / 2)), far = all.slice(near.length);
  const home = take(players.slice(0, half)) || take(near) || take(all), frontier = take(players.slice(half)) || take(far) || take(all);
  const last = middle || take(near) || take(all);
  const offer = (/** @type {Offer['kind']} */ kind, /** @type {Free | null} */ p) => (p ? [{ kind, place: { e: p.e, s: p.s } }] : []);
  return [...offer('home', home), ...offer('frontier', frontier), ...offer(middle ? 'middle' : 'home', last)];
}

/** Up to three free sides of a player's own planets, for the next one. If they are all taken, the usual three.
 * @param {readonly Spot[]} map @param {readonly Place[]} own @param {string} chance @returns {Offer[]} */
export function nextDoor(map, own, chance) {
  const next = dice(`pip-atlas/1 next door\0${chance}`), mine = new Set(own.map(key)), sides = free(map).filter((p) => p.beside.some((b) => mine.has(key(b))));
  if (!sides.length) return offers(map, chance);
  /** @type {Offer[]} */
  const out = [];
  while (sides.length && out.length < 3) { const [p] = sides.splice(next(sides.length), 1); out.push({ kind: 'beside', place: { e: p.e, s: p.s } }); }
  return out;
}

/** The place for the continent of a new world: beside the one before it, on a side that a line of text chooses. If none of the four
 * sides is free, it is one of the nearest free places. @param {readonly Spot[]} map @param {Place} before @param {string} chance @returns {Place} */
export function nextTo(map, before, chance) {
  const all = free(map), near = Math.min(...all.map((p) => crossings(p, before))), some = all.filter((p) => crossings(p, before) === near), { e, s } = some[dice(`pip-atlas/1 next to\0${chance}`)(some.length)];
  return { e, s };
}

/** What a planet that nobody made grows from. @param {Place} place */
export const commonSeed = (place) => `common ${place.e} ${place.s}`;

/**
 * Lays a planet on the map, and then every common planet that this brings. Their names come from `named`.
 * @param {Spot[]} map it grows @param {Spot} planet @param {(place: Place) => string} named @returns {Spot[]} the common planets that were born
 */
export function lay(map, planet, named) {
  if (at(map, planet)) throw new Error('This place is taken');
  if (map.length && !around(map, planet).some(Boolean)) throw new Error('A planet lies beside another one');
  map.push(planet);
  const born = [];
  for (let around = free(map).find((p) => p.beside.length >= BIRTH); around; around = free(map).find((p) => p.beside.length >= BIRTH)) {
    const place = { e: around.e, s: around.s }, /** @type {Spot} */ one = { ...place, kind: 'common', seed: commonSeed(place), name: named(place) };
    map.push(one);
    born.push(one);
  }
  return born;
}

/** Tidies up a planet's name, or returns null if it cannot be one: the chain's own rule (realm/planet.go). @param {string} text */
export function planetName(text) {
  const name = text.trim().split(/\s+/u).join(' '), long = [...name].length;
  return long >= 2 && long <= 24 && NAME.test(name) ? name : null;
}
// A letter may carry up to three marks, such as the vowel signs of Hindi and Thai, and a joiner parts letters in Persian.
const NAME = /^(?:\p{L}(?:(?![\p{VS}\u034F])[\p{Mn}\p{Mc}]){0,3}(?:\u200C(?=\p{L}))?|[\p{Nd} \-'’])+$/u;

const FRONT = ['Bor', 'Jas', 'Lip', 'Vel', 'Mor', 'Kal', 'Zor', 'Dub', 'Hav', 'Sit', 'Ruž', 'Bre', 'Čer', 'Lub', 'Mod', 'Tis'], BACK = ['ovo', 'inka', 'ava', 'any', 'enec', 'isko', 'ina', 'avec', 'ovica', 'ín'];
/** A made-up name that is ready to take. @param {string} chance */
export function readyName(chance) { const next = dice(`pip-name/1\0${chance}`); return FRONT[next(FRONT.length)] + BACK[next(BACK.length)]; }
