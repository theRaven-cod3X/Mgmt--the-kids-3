// What a player draws with: the shapes, by kind, and the colours. No page and no storage, so a test can run it.
import { ANIMALS, KNOWN, SEEDS } from './shapes.js';

/** @typedef {{ name: string, rows: string[], own?: boolean }} Shape */
const ready = (/** @type {{ name: string, rows: string }[]} */ list) => list.map(({ name, rows }) => ({ name, rows: rows.split('/') }));
/** One square at a time, for drawing freely. @type {Shape} */
export const PEN = { name: 'One square', rows: ['#'] };
const seeds = new Set(SEEDS.map((s) => s.name));
/** The three kinds everybody has. Their own shapes are the fourth. */
export const KINDS = { zodiac: ready(ANIMALS), conway: ready(KNOWN.filter((s) => !seeds.has(s.name))), seeds: ready(SEEDS) };

/** How many squares a shape has. @param {readonly string[]} rows */
export const costs = (rows) => rows.join('').split('#').length - 1;

/** A new seed: a few squares by chance, close together. @returns {Shape} */
export function chanceSeed(roll = Math.random) {
  for (;;) {
    const wide = 3 + Math.floor(roll() * 3), high = 3 + Math.floor(roll() * 2);
    const rows = Array.from({ length: high }, () => Array.from({ length: wide }, () => (roll() < 0.45 ? '#' : '.')).join(''));
    if (costs(rows) >= 5 && costs(rows) <= 8) return { name: 'By chance', rows };
  }
}

/** Where a shape lies when its middle is pressed. At an edge it moves inwards. It gives null when the board is too small. @param {readonly string[]} rows @param {number} x @param {number} y @param {number} n */
export function inside(rows, x, y, n) {
  const wide = rows[0].length, high = rows.length;
  if (wide > n || high > n) return null;
  const left = Math.max(0, Math.min(n - wide, x - ((wide - 1) >> 1))), top = Math.max(0, Math.min(n - high, y - ((high - 1) >> 1)));
  return rows.flatMap((row, dy) => [...row].flatMap((c, dx) => (c === '#' ? [(top + dy) * n + left + dx] : [])));
}

/** The squares on a straight line between two, both ends included. @param {number} from @param {number} to @param {number} n */
export function line(from, to, n) {
  const x = from % n, y = Math.floor(from / n), dx = (to % n) - x, dy = Math.floor(to / n) - y, steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
  return Array.from({ length: steps + 1 }, (_, k) => (y + Math.round((dy * k) / steps)) * n + x + Math.round((dx * k) / steps));
}

/** The player's colours. The chain knows only 1 red, 2 green and 3 blue, so it gets the nearest of them, and this computer shows the real one. */
export const COLOURS = [
  { name: 'Blue', is: '#4F63F2' }, { name: 'Sky', is: '#1E8FD6' }, { name: 'Teal', is: '#16998C' }, { name: 'Green', is: '#3E9B5F' }, { name: 'Lime', is: '#739C1E' },
  { name: 'Red', is: '#E5484D' }, { name: 'Pink', is: '#DB4C97' }, { name: 'Brown', is: '#A2613A' },
];
/** The player's squares in the lantern game, until they choose another colour. */
export const MINT = '#7FE9D8';
const parts = (/** @type {string} */ hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const far = (/** @type {string} */ a, /** @type {string} */ b) => Math.hypot(...parts(a).map((v, i) => v - parts(b)[i]));
export const isColour = (/** @type {unknown} */ text) => typeof text === 'string' && /^#[0-9a-f]{6}$/i.test(text);
/** Which of the chain's three colours is nearest. @param {string} hex */
export function onChain(hex) {
  const ways = ['#E5484D', '#3E9B5F', '#4F63F2'].map((c) => far(hex, c));
  return ways.indexOf(Math.min(...ways)) + 1;
}
/** Why a colour cannot be the player's: it is somebody else's, or nobody could see it. @param {string} hex @returns {'' | 'pip' | 'beep' | 'pale'} */
export function taken(hex) {
  if (far(hex, '#F2A33A') < 80) return 'pip';
  if (Math.min(far(hex, '#8A35C4'), far(hex, '#D18CFF')) < 70) return 'beep';
  const [r, g, b] = parts(hex).map((v) => (v / 255) ** 2.2), light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return light > 0.42 || light < 0.045 ? 'pale' : '';
}
