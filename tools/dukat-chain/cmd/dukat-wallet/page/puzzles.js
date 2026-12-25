// Puzzles that players make for each other. A board of 12 by 12 squares lives by the Game of Life until it stands still.
// The maker takes one to three squares away, and a friend puts them back. This file holds the rules, the codes and what
// this browser keeps. The chain knows nothing of it.
import { plain } from './plain.js';
import { shapeName } from './sky-book.js';

export const SIDE = 12;
const PLACES = SIDE * SIDE, FULL = 2 ** SIDE - 1;
export const LIMITS = { missing: 3, steps: 60, title: 40, kept: 40, text: 4000 };

// ---------- the life of a board ----------
// A board is twelve rows of twelve bits. A place is a number from 0 to 143, row by row.

const rowsOf = (places) => { const rows = new Array(SIDE).fill(0); for (const i of places) rows[Math.floor(i / SIDE)] |= 1 << i % SIDE; return rows; };
const placesOf = (rows) => rows.flatMap((row, y) => Array.from({ length: SIDE }, (_, x) => (row >> x & 1 ? y * SIDE + x : -1)).filter((i) => i >= 0));
function step(rows) {
  return rows.map((row, y) => {
    const up = rows[y - 1] || 0, down = rows[y + 1] || 0;
    let ones = 0, twos = 0, fours = 0; // the number of neighbours of all twelve squares at once
    for (const near of [up << 1, up, up >> 1, row << 1, row >> 1, down << 1, down, down >> 1]) {
      const carry = ones & near;
      ones ^= near; fours |= twos & carry; twos ^= carry;
    }
    return twos & ~fours & (ones | row) & FULL;
  });
}
const same = (a, b) => a.every((row, y) => row === b[y]);
/** One step of the Game of Life. Outside the board nothing lives. */
export const next = (places) => placesOf(step(rowsOf(places)));

const shapeOf = (places) => shapeName(places.map((i) => [i % SIDE, Math.floor(i / SIDE)]));
function rest(rows) {
  for (let steps = 0; steps <= LIMITS.steps; steps++) {
    const after = step(rows);
    if (same(after, rows)) return { steps, rows };
    rows = after;
  }
  return null;
}
/** How a board ends: `{ steps, places, shape }` where it stands still, `{ dead }` where nothing is left, `{ restless }` where it goes on. */
export function ending(places) {
  const end = rest(rowsOf(places));
  if (!end) return { restless: true };
  const left = placesOf(end.rows);
  return left.length ? { steps: end.steps, places: left, shape: shapeOf(left) } : { dead: true, steps: end.steps };
}

// ---------- a puzzle ----------

/** Makes a puzzle of a whole board and the places taken out of it: `{ puzzle }`, or `{ why }`, a sentence that says what is wrong. */
export function make(whole, out, title = '') {
  const gone = [...new Set(out)].sort((a, b) => a - b), given = [...new Set(whole)].filter((i) => !gone.includes(i)).sort((a, b) => a - b);
  if (!whole.length) return { why: 'The board is empty. Draw a few squares first.' };
  const end = ending(whole);
  if (end.dead) return { why: 'Nothing is left at the end. Draw something that lasts.' };
  if (end.restless) return { why: 'It never stands still. Change a square or two.' };
  if (!gone.length) return { why: 'Now take one, two or three squares away.' };
  if (gone.length > LIMITS.missing || gone.some((i) => !whole.includes(i))) return { why: 'Take one, two or three living squares away.' };
  if (ending(given).shape === end.shape) return { why: 'It ends the same without them, so there is nothing to solve. Take others away.' };
  return { puzzle: { given, out: gone, title: plain(title, LIMITS.title), shape: end.shape, end: end.places, steps: end.steps } };
}
/** Does the board end in the right shape with these squares? The shape may lie elsewhere or be turned, as with the animals of the big world. */
export function solves(puzzle, added) {
  return added.length <= puzzle.out.length && added.every((i) => !puzzle.given.includes(i)) && ending([...puzzle.given, ...added]).shape === puzzle.shape;
}
/** In how many ways one or two missing squares can be put back. Three would take too long to try, so then it is null. */
export function ways(puzzle) {
  const n = puzzle.out.length, base = rowsOf(puzzle.given), free = Array.from({ length: PLACES }, (_, i) => i).filter((i) => !puzzle.given.includes(i)), known = new Map();
  if (n > 2) return null;
  const right = (added) => { // many boards end alike, so each end is named once
    const rows = [...base];
    for (const i of added) rows[Math.floor(i / SIDE)] |= 1 << i % SIDE;
    const end = rest(rows);
    if (!end) return false;
    const key = String(end.rows);
    if (!known.has(key)) { const left = placesOf(end.rows); known.set(key, left.length > 0 && shapeOf(left) === puzzle.shape); }
    return known.get(key);
  };
  if (n === 1) return free.filter((i) => right([i])).length;
  let all = 0;
  free.forEach((a, k) => { for (const b of free.slice(k + 1)) if (right([a, b])) all++; });
  return all;
}

// ---------- codes ----------
// 18 bytes for the squares, one for how many are missing, one for each of them, and the name.

const PREFIX = 'dukat-puzzle-1.';
/** The puzzle as a short text for a friend. */
export function codeOf({ given, out, title }) {
  const board = new Uint8Array(PLACES / 8);
  for (const i of given) board[i >> 3] |= 1 << (i & 7);
  const raw = String.fromCharCode(...board, out.length, ...out, ...new TextEncoder().encode(title));
  return `${PREFIX}${btoa(raw).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')}.`;
}
/** Finds a code in a text and opens it: `{ puzzle, code }` or `{ why }`. Only a puzzle that can be solved is opened. */
export function read(text) {
  if (typeof text !== 'string' || !text.trim()) return { why: 'Paste a code first.' };
  if (text.length > LIMITS.text) return { why: 'This is too long for a puzzle.' };
  const found = text.replace(/\s+/g, '').match(/dukat-(\w+)-(\d+)\.([\w-]+)\./);
  if (!found) return { why: 'No whole code is in it. It begins with “dukat-puzzle” and ends with a full stop.' };
  if (found[1] === 'city' || found[1] === 'gift') return { why: 'This is the code of a city. Open it in your city, under Visits.' };
  if (found[1] !== 'puzzle') return { why: 'This is not the code of a puzzle.' };
  if (found[2] !== '1') return { why: 'This code is from a newer game. Ask your friend for one after you have both updated.' };
  const broken = { why: 'This code is damaged. Ask your friend to copy it again.' };
  try {
    const bytes = Uint8Array.from(atob(found[3].replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)), n = bytes[18];
    if (!(n >= 1 && n <= LIMITS.missing) || bytes.length < 19 + n) return broken;
    const given = Array.from({ length: PLACES }, (_, i) => i).filter((i) => bytes[i >> 3] >> (i & 7) & 1), out = [...bytes.slice(19, 19 + n)];
    if (out.some((i) => i >= PLACES || given.includes(i))) return broken;
    const { puzzle } = make([...given, ...out], out, new TextDecoder('utf-8', { fatal: true }).decode(bytes.slice(19 + n)));
    const code = `${PREFIX}${found[3]}.`;
    return puzzle && codeOf(puzzle) === code ? { puzzle, code } : broken; // written in one way only
  } catch { return broken; }
}

// ---------- what this browser keeps ----------

export const KEEP = 'dukat-puzzles';
/** The player's list, oldest first: `{ code, puzzle, mine, solved }`. Whatever is not all right is left out. */
export function kept() {
  let all = null;
  try { all = JSON.parse(localStorage.getItem(KEEP)); } catch { /* an unreadable list is an empty one */ }
  const seen = new Set();
  return (Array.isArray(all) ? all : []).slice(0, LIMITS.kept + EXAMPLES.length).flatMap((one) => {
    const { puzzle, code } = read(one?.code);
    if (!puzzle || seen.has(code)) return [];
    seen.add(code);
    return [{ code, puzzle, mine: one.mine === true, solved: one.solved === true }];
  });
}
/** Changes the newest list, so that a second tab loses nothing. False means that the browser did not take it. */
function change(edit) {
  try { localStorage.setItem(KEEP, JSON.stringify(edit(kept()).map(({ code, mine, solved }) => ({ code, mine, solved })))); return true; } catch { return false; }
}
const example = (code) => EXAMPLES.includes(code);
export const full = () => kept().filter((one) => !example(one.code)).length >= LIMITS.kept;
export const has = (code) => example(code) || kept().some((one) => one.code === code);
export const add = (code, mine, solved = false) => change((all) => (all.some((one) => one.code === code) ? all : [...all, { code, mine, solved }]));
export const drop = (code) => change((all) => all.filter((one) => one.code !== code));
export const solved = (code) => change((all) => (all.some((one) => one.code === code) ? all.map((one) => (one.code === code ? { ...one, solved: true } : one)) : [...all, { code, mine: false, solved: true }]));
/** Everything there is to play: the game's own puzzles first, then the player's list, newest first. */
export function shelf() {
  const mine = kept(), own = EXAMPLES.map((code) => ({ ...read(code), mine: false, example: true, solved: mine.some((one) => one.code === code && one.solved) }));
  return [...own, ...mine.filter((one) => !example(one.code)).reverse()];
}

/** Six puzzles of the game itself, from easy to hard. */
export const EXAMPLES = [
  'dukat-puzzle-1.AAAAAAAAAAAeUAAAAAAAAAAAAU1UaGUgaGVkZ2Vob2figJlzIGhvbGU.', // The hedgehog’s hole
  'dukat-puzzle-1.AAAAAAAAAIAJ2IAAAAAAAAAAAU1BIGhpdmUgaW4gdGhlIGxpbmRlbg.', // A hive in the linden
  'dukat-puzzle-1.AAAAAAAAAAAMAAYkAAAAAAAAAU5UaGUgZnJvZ-KAmXMgcG9uZA.', // The frog’s pond
  'dukat-puzzle-1.AAAAAAAAAAAAAAADYAACAAAAAk1OV2hlcmUgdGhlIGhhcmUgc2xlZXBz.', // Where the hare sleeps
  'dukat-puzzle-1.AAAAAAAOgAEQEAAAAAAAAAAAAkJOVGhlIGdvYXQgZ29lcyBob21l.', // The goat goes home
  'dukat-puzzle-1.AAAAAAAA8AEAEAEBMAABAAAAA05PZ1RoZSBhbnRz4oCZIGxhc3Qgcm9hZA.', // The ants’ last road
];
