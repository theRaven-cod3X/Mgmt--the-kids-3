// The pick in the world of the day (docs/WORLD-OF-THE-DAY.md): which colour will have the most squares at midnight? One
// may choose until noon. The pick stays on this device and nobody else hears of it. The app plays by the same file
// (apps/dukat/src/lib/day.ts).

/** The colours by their numbers on the board. */
export const PICKS = [1, 2, 3];
const KEEP = 'dukat-day-pick';
const KEPT = 30; // days, so that the day before can still be looked at
const DAY = 86_400_000;

/**
 * A day as dukat-wallet gives it (../today.go). "alive" counts the red, green and blue squares.
 * @typedef {{ number: number, newest: number, generation: number, generations: number, alive: number[] }} Day
 * @typedef {Record<string, number>} Picks the colours picked, by the number of their day
 */

/** When picking ends. The chain's days run by UTC. @param {number} number */
export const noon = (number) => new Date(number * DAY + DAY / 2);
/** When the day is over. @param {number} number */
export const midnight = (number) => new Date((number + 1) * DAY);

/** Reads what was kept, and leaves out what somebody else wrote there. @param {string | null} text @returns {Picks} */
export function picksIn(text) {
  try {
    const all = Object.entries(JSON.parse(text ?? '{}') ?? {}).filter(([n, c]) => /^\d{1,7}$/.test(n) && PICKS.includes(c));
    return Object.fromEntries(all.sort(([a], [b]) => Number(a) - Number(b)).slice(-KEPT));
  } catch { return {}; }
}
/** @returns {Picks} */
export function picks() {
  try { return picksIn(localStorage.getItem(KEEP)); } catch { return {}; }
}
/** Keeps a pick, or changes it. False if this browser keeps nothing. @param {number} number @param {number} colour */
export function pick(number, colour) {
  try {
    localStorage.setItem(KEEP, JSON.stringify(picksIn(JSON.stringify({ ...picks(), [number]: colour }))));
    return true;
  } catch { return false; }
}

/** Whether one may still choose. The generation is the minute of the day, so this asks no clock of its own. @param {Day} day */
export const isOpen = (day) => day.number === day.newest && day.generation < day.generations / 2;
/** @param {Day} day */
export const isOver = (day) => day.number < day.newest || day.generation >= day.generations;
/** The colours with the most squares: one, or more that are level. None if nothing lives. @param {Day} day */
export function most(day) {
  const top = Math.max(...day.alive);
  return top ? PICKS.filter((c) => day.alive[c - 1] === top) : [];
}
/** "right" and "wrong" once the day is over. Before that "waits" with a pick, and "open" or "late" without one. @param {Day} day @param {number} colour 0 without a pick */
export function stands(day, colour) {
  if (isOver(day)) return !colour ? 'none' : most(day).includes(colour) ? 'right' : 'wrong';
  return colour ? 'waits' : isOpen(day) ? 'open' : 'late';
}
/** The newest day before this one with a pick, or 0. Its end is what somebody who picked comes back for. @param {Picks} all @param {number} before */
export const lastPicked = (all, before) => Math.max(0, ...Object.keys(all).map(Number).filter((n) => n < before));
