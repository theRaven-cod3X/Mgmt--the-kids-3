// What a journey is, and how a grown-up's is locked before it is kept: their own password makes a key (PBKDF2), and the
// key seals the whole journey (AES-GCM), birth date included. Without the password nobody can read it, Pip neither, and a
// forgotten password cannot be reset. This file keeps nothing itself (passport-store.js does) and sends nothing.
import { FOCUSES } from './bazi-roadmap.js';

export const LOOKS = /** @type {const} */ (['chinese', 'vietnamese', 'signs']);
export const HORIZONS = /** @type {const} */ ([1, 3, 12, 60]);
export const DIRECTIONS = /** @type {const} */ (['none', 'forward', 'reverse', 'both']);
/** `horizon` is a number of years or a day as YYYY-MM-DD. `notes` are the journal, by the id of a month.
 * @typedef {{ v: 1, birth: import('./bazi-chart.js').BirthInput | null, animal: number | null, focus: import('./bazi-roadmap.js').Focus | null,
 *   horizon: 1 | 3 | 12 | 60 | string, look: typeof LOOKS[number], direction: typeof DIRECTIONS[number], timeBasis: 'civil' | 'mean-solar' | 'true-solar',
 *   dayBoundary: 'midnight' | 'zi-hour', yearBoundary: 'li-chun' | 'lunar-new-year', notes: Record<string, string> }} Journey */

/** @returns {Journey} */
export const newJourney = () => ({ v: 1, birth: null, animal: null, focus: null, horizon: 3, look: 'chinese', direction: 'none', timeBasis: 'mean-solar', dayBoundary: 'midnight', yearBoundary: 'li-chun', notes: {} });

export const MOST_WORDS = 2000;
const isDay = (/** @type {unknown} */ value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
/** @template T @param {readonly T[]} list @param {unknown} value @param {T} usual @returns {T} */
const among = (list, value, usual) => list.includes(/** @type {T} */ (value)) ? /** @type {T} */ (value) : usual;

/** Read a journey that was kept or exported. What is not part of one is dropped; a broken one is null. @param {unknown} value @returns {Journey | null} */
export function safeJourney(value) {
  if (!value || typeof value !== 'object') return null;
  const one = /** @type {Record<string, any>} */ (value), fresh = newJourney(), from = one.birth;
  if (one.v !== 1) return null;
  /** @type {Journey['birth']} */
  let birth = null;
  if (from && typeof from === 'object' && isDay(from.date)) {
    birth = { date: from.date, timeAccuracy: among(/** @type {const} */ (['exact', 'approximate', 'unknown']), from.timeAccuracy, 'unknown') };
    if (typeof from.localTime === 'string' && /^\d{2}:\d{2}$/.test(from.localTime)) birth.localTime = from.localTime;
    if (typeof from.timezone === 'string' && from.timezone.length < 60) birth.timezone = from.timezone;
    if (typeof from.longitude === 'number' && Math.abs(from.longitude) <= 180) birth.longitude = from.longitude;
  }
  const notes = Object.fromEntries(Object.entries(one.notes && typeof one.notes === 'object' ? one.notes : {}).filter(([id, text]) => /^month-\d{4}-\d{2}$/.test(id) && typeof text === 'string' && text).map(([id, text]) => [id, /** @type {string} */ (text).slice(0, MOST_WORDS)]));
  return {
    v: 1, birth, animal: Number.isInteger(one.animal) && one.animal >= 0 && one.animal < 12 ? one.animal : null,
    focus: typeof one.focus === 'string' && Object.hasOwn(FOCUSES, one.focus) ? /** @type {Journey['focus']} */ (one.focus) : null,
    horizon: isDay(one.horizon) ? one.horizon : among(HORIZONS, one.horizon, 3), look: among(LOOKS, one.look, fresh.look), direction: among(DIRECTIONS, one.direction, fresh.direction),
    timeBasis: among(/** @type {const} */ (['civil', 'mean-solar', 'true-solar']), one.timeBasis, fresh.timeBasis), dayBoundary: among(/** @type {const} */ (['midnight', 'zi-hour']), one.dayBoundary, fresh.dayBoundary),
    yearBoundary: among(/** @type {const} */ (['li-chun', 'lunar-new-year']), one.yearBoundary, fresh.yearBoundary), notes,
  };
}

// ---------- the lock ----------
export const SHORTEST = 8;
const ROUNDS = 600_000;
const text = (/** @type {Uint8Array} */ bytes) => btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
const bytes = (/** @type {string} */ value) => Uint8Array.from(atob(value), (one) => one.charCodeAt(0));

/** @param {string} password @param {Uint8Array<ArrayBuffer>} salt */
async function keyFrom(password, salt) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
/** Lock anything that JSON can write down. The passport's file (passport-move.js) uses the same lock.
 * @param {unknown} what @param {string} password @returns {Promise<string>} */
export async function sealAny(what, password) {
  if (password.length < SHORTEST) throw new RangeError('The password is too short.');
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const locked = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(password, salt), new TextEncoder().encode(JSON.stringify(what)));
  return JSON.stringify({ v: 1, salt: text(salt), iv: text(iv), sealed: text(new Uint8Array(locked)) });
}
/** @param {Journey} journey @param {string} password @returns {Promise<string>} */
export const seal = (journey, password) => sealAny(journey, password);
/** @param {string} sealed @param {string} password @returns {Promise<unknown>} null for a wrong password or a broken box */
export async function unsealAny(sealed, password) {
  try {
    const box = JSON.parse(sealed);
    const open = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(box.iv) }, await keyFrom(password, bytes(box.salt)), bytes(box.sealed));
    return JSON.parse(new TextDecoder().decode(open));
  } catch { return null; }
}
/** @param {string} sealed @param {string} password @returns {Promise<Journey | null>} */
export const unseal = async (sealed, password) => safeJourney(await unsealAny(sealed, password));
