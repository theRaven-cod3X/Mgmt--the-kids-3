// World facts: what a finished world did, measured from its run. They are facts about the world, never about the
// person who drew it: how long it lived, how it ended, how crowded it got, how much of the board it touched, which
// known patterns were left at the end, and a few badges for the remarkable ones. Anyone can replay a world and
// measure them again, so they need no jury. Which of them an NFT carries is for the Assembly to decide (Charter,
// Part VIII); until then they are shown after a game and sent back by the server with a shared one.
import { step } from './life.js';

/** @typedef {import('./life.js').World} World */
/** @typedef {'empty-sky' | 'still-life' | 'heartbeat' | 'still-going' | 'methuselah' | 'glider' | 'boom' | 'wide' | 'mirror' | 'zoo'} Badge */
/**
 * @typedef {object} Facts
 * @property {number} generations
 * @property {'empty' | 'still' | 'loop' | 'restless'} ending
 * @property {number} period how many generations a loop takes to come back (1 for a still life, 0 otherwise)
 * @property {number} startCells
 * @property {number} endCells
 * @property {number} peakCells the most cells alive at once
 * @property {number} peakAt the generation when that happened
 * @property {number} territory how many squares of the board were ever alive
 * @property {number} territoryShare the same, in whole percent of the board
 * @property {Record<string, number>} patterns known patterns left at the end, and 'other' for the rest
 * @property {'mirror' | 'turn' | null} symmetry of the start: a mirror image of itself, the same turned half way round, or neither
 * @property {Badge[]} badges
 */

// What the badges are called, in English; the game translates them.
/** @type {Readonly<Record<Badge, string>>} */
export const BADGES = Object.freeze({
  'empty-sky': 'Empty sky', 'still-life': 'Still life', heartbeat: 'Heartbeat', 'still-going': 'Still going', methuselah: 'Methuselah',
  glider: 'Glider on the loose', boom: 'Boom', wide: 'Wide world', mirror: 'Mirror start', zoo: 'Zoo',
});

// Known small patterns, each in one phase; the others are found by running them. The names are the usual ones.
/** @type {Readonly<Record<string, readonly string[]>>} */
const KNOWN = Object.freeze({
  block: ['##', '##'], beehive: ['.##.', '#..#', '.##.'], loaf: ['.##.', '#..#', '.#.#', '..#.'], boat: ['##.', '#.#', '.#.'],
  tub: ['.#.', '#.#', '.#.'], ship: ['##.', '#.#', '.##'], pond: ['.##.', '#..#', '#..#', '.##.'],
  blinker: ['###'], toad: ['.###', '###.'], beacon: ['##..', '##..', '..##', '..##'], glider: ['.#.', '..#', '###'],
});

/** A shape's name for its cells, the same however it is turned or mirrored. @param {[number, number][]} cells */
export function shapeKey(cells) {
  let best = '';
  for (let k = 0; k < 8; k++) {
    const moved = cells.map(([x, y]) => {
      const [a, b] = k & 4 ? [y, x] : [x, y];
      return /** @type {[number, number]} */ ([k & 1 ? -a : a, k & 2 ? -b : b]);
    });
    const minX = Math.min(...moved.map((c) => c[0])), minY = Math.min(...moved.map((c) => c[1]));
    const key = moved.map(([x, y]) => [x - minX, y - minY]).sort((p, q) => p[1] - q[1] || p[0] - q[0]).map(([x, y]) => `${x},${y}`).join(';');
    if (!best || key < best) best = key;
  }
  return best;
}
/** @param {readonly string[]} rows @returns {[number, number][]} */
const cellsOf = (rows) => rows.flatMap((row, y) => [...row].flatMap((c, x) => (c === '#' ? [/** @type {[number, number]} */ ([x, y])] : [])));

// Every phase of every known pattern, run on a small board of its own until it comes back.
/** @type {Map<string, string>} */
const PHASES = new Map();
for (const [name, rows] of Object.entries(KNOWN)) {
  const n = 12;
  /** @type {Uint8Array} */
  let board = new Uint8Array(n * n);
  for (const [x, y] of cellsOf(rows)) board[(y + 4) * n + x + 4] = 1;
  for (let i = 0; i < 4; i++) {
    const cells = /** @type {[number, number][]} */ ([]);
    board.forEach((v, j) => { if (v) cells.push([j % n, Math.floor(j / n)]); });
    PHASES.set(shapeKey(cells), name);
    board = step(board, n);
  }
}

/**
 * The groups of touching living cells (eight neighbours, across the wrapping edges), each as cells relative to its first.
 * @param {ArrayLike<number>} board @param {number} size
 */
export function groups(board, size) {
  const seen = new Uint8Array(size * size), out = /** @type {[number, number][][]} */ ([]);
  for (let i = 0; i < size * size; i++) {
    if (!board[i] || seen[i]) continue;
    const group = /** @type {[number, number][]} */ ([]), queue = [[i, 0, 0]];
    seen[i] = 1;
    while (queue.length) {
      const [j, x, y] = /** @type {number[]} */ (queue.pop());
      group.push([x, y]);
      const cx = j % size, cy = Math.floor(j / size);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const k = ((cy + dy + size) % size) * size + ((cx + dx + size) % size);
        if (board[k] && !seen[k]) { seen[k] = 1; queue.push([k, x + dx, y + dy]); }
      }
    }
    out.push(group);
  }
  return out;
}

/**
 * Is the start a mirror image of itself, or the same turned half way round?
 * @param {ArrayLike<number>} board @param {number} size @returns {'mirror' | 'turn' | null}
 */
export function symmetryOf(board, size) {
  const cells = /** @type {[number, number][]} */ ([]);
  for (let i = 0; i < size * size; i++) if (board[i]) cells.push([i % size, Math.floor(i / size)]);
  if (cells.length < 2) return null;
  const minX = Math.min(...cells.map((c) => c[0])), maxX = Math.max(...cells.map((c) => c[0]));
  const minY = Math.min(...cells.map((c) => c[1])), maxY = Math.max(...cells.map((c) => c[1]));
  const has = new Set(cells.map(([x, y]) => `${x},${y}`));
  const all = (/** @type {(c: [number, number]) => string} */ f) => cells.every((c) => has.has(f(c)));
  if (all(([x, y]) => `${minX + maxX - x},${y}`) || all(([x, y]) => `${x},${minY + maxY - y}`)) return 'mirror';
  // across a diagonal, when the shape fits a square
  if (maxX - minX === maxY - minY && (all(([x, y]) => `${minX + y - minY},${minY + x - minX}`) || all(([x, y]) => `${minX + maxY - y},${minY + maxX - x}`))) return 'mirror';
  if (all(([x, y]) => `${minX + maxX - x},${minY + maxY - y}`)) return 'turn';
  return null;
}

/**
 * Measure a finished world. `start` is the board it started from.
 * @param {World} run @param {ArrayLike<number>} start @returns {Facts}
 */
export function worldFacts(run, start) {
  if (!run.done || !run.ending) throw new Error('A world is measured when it has finished.');
  const size = run.size, all = size * size;
  let territory = 0;
  for (let i = 0; i < all; i++) if (run.counts[i] || run.board[i]) territory++;
  /** @type {Record<string, number>} */
  const patterns = {};
  for (const group of groups(run.board, size)) {
    const name = group.length <= 12 ? PHASES.get(shapeKey(group)) || 'other' : 'other';
    patterns[name] = (patterns[name] || 0) + 1;
  }
  const symmetry = symmetryOf(start, size);
  const startCells = run.startPopulation, peakCells = Math.max(run.peak ?? startCells, startCells);
  /** @type {Facts} */
  const facts = {
    generations: run.gen, ending: run.ending, period: run.period ?? 0, startCells, endCells: run.population, peakCells, peakAt: run.peak ? run.peakAt ?? 0 : 0,
    territory, territoryShare: Math.round((territory / all) * 100), patterns, symmetry, badges: /** @type {Badge[]} */ ([]),
  };
  const b = facts.badges;
  b.push(run.ending === 'empty' ? 'empty-sky' : run.ending === 'still' ? 'still-life' : run.ending === 'loop' ? 'heartbeat' : 'still-going');
  if (startCells > 0 && startCells <= 20 && run.ending === 'restless') b.push('methuselah'); // so little, still changing when the count ends
  if (patterns.glider) b.push('glider');
  if (peakCells >= startCells * 2 && peakCells - startCells >= 20) b.push('boom');
  if (facts.territoryShare >= 25) b.push('wide');
  if (symmetry) b.push('mirror');
  if (Object.keys(patterns).filter((k) => k !== 'other').length >= 3) b.push('zoo');
  return facts;
}

/** Facts as a server sends them back: checked by the browser like any other answer. @param {unknown} f */
export function isFacts(f) {
  if (!f || typeof f !== 'object' || Array.isArray(f)) return false;
  const o = /** @type {Record<string, unknown>} */ (f);
  const whole = (/** @type {unknown} */ v) => Number.isInteger(v) && /** @type {number} */ (v) >= 0;
  return ['generations', 'period', 'startCells', 'endCells', 'peakCells', 'peakAt', 'territory', 'territoryShare'].every((k) => whole(o[k]))
    && ['empty', 'still', 'loop', 'restless'].includes(/** @type {string} */ (o.ending))
    && (o.symmetry === null || o.symmetry === 'mirror' || o.symmetry === 'turn')
    && !!o.patterns && typeof o.patterns === 'object' && Object.entries(/** @type {object} */ (o.patterns)).length <= 20
    && Object.entries(/** @type {Record<string, unknown>} */ (o.patterns)).every(([k, v]) => (k === 'other' || Object.hasOwn(KNOWN, k)) && whole(v))
    && Array.isArray(o.badges) && o.badges.length <= 10 && o.badges.every((x) => Object.hasOwn(BADGES, x));
}
