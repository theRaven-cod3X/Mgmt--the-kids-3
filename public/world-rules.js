// The rules of the one shared world. Every age plays by them, on the game's site, in Pip's garden and in his workshop.
//
// A new world begins every Monday (UTC) with one of the twelve animals. Everybody gets the same start, worked out from
// the calendar, so nothing has to be fetched or sent. A world has six steps, each twice as wide as the one before, and
// every step is one round: the player draws, Pip draws, the player says whether life survives, Pip takes the other side,
// and the world runs. Whoever was right wins the round. Then the board grows, whoever won.
//
// Something almost always lives on, so "will anything be left?" is no question. Life survives when enough of it is
// left: as many squares as in the middle one of five worlds that began almost like this one (measureBar). That makes
// both answers about equally likely, however much a player draws. Pure: no page, no storage, no requests.
//
// Copied as it is into playground/ (scripts/shared-world.mjs).
import { step } from './life.js';
import { PIP_CELL } from './duel.js';
/** @typedef {{ key: string, name: string, gens: number, size: number }} Step */
/** @type {readonly Step[]} the generations are the most a world can live in that step */
export const STEPS = Object.freeze([
  { key: 'seed', name: 'Seed', size: 8, gens: 6 }, { key: 'patch', name: 'Patch', size: 16, gens: 12 },
  { key: 'meadow', name: 'Meadow', size: 32, gens: 24 }, { key: 'island', name: 'Island', size: 64, gens: 216 },
  { key: 'continent', name: 'Continent', size: 128, gens: 1944 }, { key: 'planet', name: 'Planet', size: 256, gens: 17496 },
]);
export const MATCH_STEP = 2, LAST_STEP = STEPS.length - 1; // the Meadow's round is kept with an adult's games

// The twelve animals as in Pip's garden (playground/animals.js; a test compares them). '#' is a living square.
/** @type {readonly { name: string, rows: readonly string[] }[]} */
export const WEEK_ANIMALS = Object.freeze([
  { name: 'Rat', rows: ['.....##.', '....####', '#..####.', '.#####..', '..#..#..'] },
  { name: 'Ox', rows: ['#......#', '.#....#.', '.######.', '.#.##.#.', '.######.', '..#..#..', '..####..'] },
  { name: 'Tiger', rows: ['##....#.', '###....#', '########', '#.#.#.#.', '#######.', '.#...#..'] },
  { name: 'Rabbit', rows: ['.#..#.', '.#..#.', '.#..#.', '.####.', '#.##.#', '######', '.####.'] },
  { name: 'Dragon', rows: ['..#.#...', '..####..', '.##.####', '########', '.....###', '..#.#...', '.#.#.#..'] },
  { name: 'Snake', rows: ['.....###', '....#.##', '.##.#...', '#..#....', '#.......', '.#####..'] },
  { name: 'Horse', rows: ['.....##.', '....####', '....#..#', '#####...', '#####...', '.#..#...', '.#..#...'] },
  { name: 'Goat', rows: ['..##....', '.#..#...', '....###.', '....####', '#####.#.', '#####...', '.#..#...'] },
  { name: 'Monkey', rows: ['..####..', '##....##', '#.#..#.#', '##....##', '.#.##.#.', '..#..#..', '...##...'] },
  { name: 'Rooster', rows: ['....#.#.', '....###.', '#...#.##', '##.####.', '.#####..', '..###...', '..#.#...'] },
  { name: 'Dog', rows: ['#....##.', '#....###', '.#####..', '.#####..', '.#...#..', '.#...#..'] },
  { name: 'Pig', rows: ['#......#', '.######.', '#.####.#', '##....##', '##.##.##', '.##..##.', '..####..'] },
]);

const FIRST_MONDAY = Date.UTC(2026, 11, 14), WEEK = 7 * 24 * 3600 * 1000;
/** Which shared world the week of this moment has: 1 for the week of 14 December 2026. @param {number} now */
export const weekOf = (now) => Math.max(1, Math.floor((now - FIRST_MONDAY) / WEEK) + 1);
/** @param {number} week */
export const animalOf = (week) => WEEK_ANIMALS[(week - 1) % 12];
/** What Pip's choices follow in this week's match, the same for everybody. @param {number} week */
export const pipSeed = (week) => week * 7919;

/** Puts a drawing on a board with its top left corner at x, y. @param {Uint8Array} cells @param {number} size @param {readonly string[]} rows @param {number} x @param {number} y */
export function stampRows(cells, size, rows, x, y) {
  rows.forEach((row, dy) => [...row].forEach((c, dx) => { if (c === '#') cells[((y + dy) % size) * size + (x + dx) % size] = 1; }));
}
/** The 8 by 8 start that everybody gets in a week. @param {number} week @returns {Uint8Array} */
export function weekStart(week) {
  const cells = new Uint8Array(64), { rows } = animalOf(week);
  stampRows(cells, 8, rows, (8 - rows[0].length) >> 1, (8 - rows.length) >> 1);
  return cells;
}

// ---------- the board grows ----------
/** The next board, twice as wide, with the old world in its middle. @param {Uint8Array} world @returns {Uint8Array} */
export function grownBoard(world) {
  const half = Math.sqrt(world.length), n = half * 2, g = new Uint8Array(n * n);
  for (let y = 0; y < half; y++) g.set(world.subarray(y * half, (y + 1) * half), (y + half / 2) * n + half / 2);
  return g;
}

// ---------- running a world, 32 squares at a time ----------
/** One bit for every square that `is` picks. @param {Uint8Array} g @param {(v: number) => boolean} is */
function pack(g, is) {
  const out = new Uint32Array(g.length / 32);
  for (let i = 0; i < g.length; i++) if (is(g[i])) out[i >> 5] |= 1 << (i & 31);
  return out;
}
/** One generation of who is alive. `out` still holds the generation before this one. Where nothing around a word differs
 * from two generations ago, the next generation is that older one, so the word is left as it is: most of a large world
 * only blinks or lies still. @param {Uint32Array} a @param {Uint32Array} out @param {number} n
 * @param {Uint8Array} stir which words differed, and after them which rows @param {Uint8Array} next the same for now
 * @returns {boolean} whether anything differs */
function bitStep(a, out, n, stir, next) {
  const w = n / 32, rows = n * w;
  let any = 0;
  for (let y = 0; y < n; y++) {
    const above = (y + n - 1) % n, below = (y + 1) % n, up = above * w, here = y * w, down = below * w;
    if (!(stir[rows + above] | stir[rows + y] | stir[rows + below])) {
      if (next[rows + y]) next.fill(0, here, here + w);
      next[rows + y] = 0;
      continue;
    }
    let row = 0;
    for (let x = 0; x < w; x++) {
      const l = x ? x - 1 : w - 1, r = x === w - 1 ? 0 : x + 1;
      if (!(stir[up + l] | stir[up + x] | stir[up + r] | stir[here + l] | stir[here + x] | stir[here + r] | stir[down + l] | stir[down + x] | stir[down + r])) { next[here + x] = 0; continue; }
      const u = a[up + x], m = a[here + x], d = a[down + x];
      const ul = u << 1 | a[up + l] >>> 31, ur = u >>> 1 | a[up + r] << 31, ml = m << 1 | a[here + l] >>> 31, mr = m >>> 1 | a[here + r] << 31;
      const dl = d << 1 | a[down + l] >>> 31, dr = d >>> 1 | a[down + r] << 31;
      const s1 = ul ^ u ^ ur, c1 = ul & u | ur & (ul ^ u), s2 = dl ^ d ^ dr, c2 = dl & d | dr & (dl ^ d), s3 = ml ^ mr, c3 = ml & mr;
      const carry = s1 & s2 | s3 & (s1 ^ s2);
      const v = ((c1 ^ c2 ^ c3 ^ carry) & ~(c1 & c2 | c3 & carry) & ((s1 ^ s2 ^ s3) | m)) >>> 0;
      const differs = v === out[here + x] ? 0 : 1;
      next[here + x] = differs; row |= differs;
      out[here + x] = v;
    }
    next[rows + y] = row; any |= row;
  }
  return any > 0;
}
/** Which newborn squares are the player's: those with two or three of the player's among their three parents, as in
 * life.js. A living square keeps its colour. @param {Uint32Array} mine @param {Uint32Array} was who was alive @param {Uint32Array} now who is alive @param {Uint32Array} out @param {number} n */
function colourStep(mine, was, now, out, n) {
  const w = n / 32;
  for (let y = 0; y < n; y++) {
    const up = ((y + n - 1) % n) * w, here = y * w, down = ((y + 1) % n) * w;
    for (let x = 0; x < w; x++) {
      const i = here + x;
      if (!now[i]) { out[i] = 0; continue; }
      const l = x ? x - 1 : w - 1, r = x === w - 1 ? 0 : x + 1, u = mine[up + x], m = mine[i], d = mine[down + x];
      const ul = u << 1 | mine[up + l] >>> 31, ur = u >>> 1 | mine[up + r] << 31, ml = m << 1 | mine[here + l] >>> 31, mr = m >>> 1 | mine[here + r] << 31;
      const dl = d << 1 | mine[down + l] >>> 31, dr = d >>> 1 | mine[down + r] << 31;
      const s1 = ul ^ u ^ ur, s2 = dl ^ d ^ dr, s3 = ml ^ mr;
      const two = (ul & u | ur & (ul ^ u)) ^ (dl & d | dr & (dl ^ d)) ^ (ml & mr) ^ (s1 & s2 | s3 & (s1 ^ s2)); // of at most three
      out[i] = now[i] & (was[i] & m | ~was[i] & two);
    }
  }
}

/**
 * A world that runs from a board with the player's colour and Pip's. It runs exactly like life.js, and a large one much
 * faster.
 * @typedef {object} Field
 * @property {number} gen
 * @property {(generations: number) => void} run
 * @property {() => Uint8Array} board the squares now
 * @property {() => number} count how many are alive now
 */
/** @param {Uint8Array} start @param {number} [color] the player's colour; 0 when nobody asks whose squares they are @returns {Field} */
export function field(start, color = 0) {
  const n = Math.sqrt(start.length);
  if (n < 32) {
    let now = start;
    const f = { gen: 0, run: (/** @type {number} */ k) => { for (; k > 0; k--) { now = step(now, n); f.gen++; } }, board: () => now, count: () => now.reduce((sum, v) => sum + (v ? 1 : 0), 0) };
    return f;
  }
  const cycle = 12 * n; // everything that only blinks or glides round is back where it was after this many generations
  let stir = new Uint8Array(start.length / 32 + n).fill(1), still = new Uint8Array(stir.length);
  let now = pack(start, (v) => v > 0), next = new Uint32Array(now.length), mine = pack(start, (v) => v > 0 && v !== PIP_CELL), other = new Uint32Array(now.length);
  /** @type {[Uint32Array, Uint32Array] | null} */
  let before = null;
  let round = false; // the world has come back to itself
  const same = (/** @type {Uint32Array} */ a, /** @type {Uint32Array} */ b) => a.every((v, i) => v === b[i]);
  /** @type {Field} */
  const f = {
    gen: 0,
    run(k) {
      const to = f.gen + k;
      while (f.gen < to) {
        if (round && to - f.gen >= cycle) { f.gen += Math.floor((to - f.gen) / cycle) * cycle; continue; }
        const stirred = bitStep(now, next, n, stir, still);
        [stir, still] = [still, stir];
        if (!f.gen) stir.fill(1); // there is nothing two generations before the first one
        if (color) { colourStep(mine, now, next, other, n); [mine, other] = [other, mine]; }
        [now, next] = [next, now];
        f.gen++;
        // Nothing but two generations that take turns: without colours to follow, the rest can be left out.
        if (!stirred && !color && f.gen > 2) f.gen += Math.floor((to - f.gen) / 2) * 2;
        if (!round && f.gen % cycle === 0) {
          round = !!before && same(now, before[0]) && (!color || same(mine, before[1]));
          before = [now.slice(), mine.slice()];
        }
      }
    },
    board: () => Uint8Array.from({ length: n * n }, (_, i) => ((now[i >> 5] >>> (i & 31)) & 1 ? ((mine[i >> 5] >>> (i & 31)) & 1 ? color || 1 : PIP_CELL) : 0)),
    count() {
      let sum = 0;
      for (let v of now) { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); sum += Math.imul((v + (v >>> 4)) & 0x0F0F0F0F, 0x01010101) >>> 24; }
      return sum;
    },
  };
  return f;
}

// ---------- does life survive? ----------
export const COUSINS = 5, FEWEST = 3; // the worlds that set the bar, and the lowest bar there is
/** A board that begins almost like this one: one living square in twenty has moved to a free place beside it. @param {Uint8Array} board @param {() => number} roll */
export function cousin(board, roll) {
  const n = Math.sqrt(board.length), c = board.slice(), alive = [...board.keys()].filter((i) => board[i]);
  for (let left = Math.min(alive.length, Math.max(1, Math.round(alive.length / 20))); left > 0; left--) {
    const i = alive.splice(Math.floor(roll() * alive.length), 1)[0];
    for (let look = 0; look < 9; look++) {
      const x = (i % n + Math.floor(roll() * 3) - 1 + n) % n, y = (Math.floor(i / n) + Math.floor(roll() * 3) - 1 + n) % n;
      if (!c[y * n + x]) { c[y * n + x] = c[i]; c[i] = 0; break; }
    }
  }
  return c;
}
/**
 * How many squares must be alive at the end for life to have survived. The same board always gets the same bar, and
 * nothing here runs the board itself. It works in small pieces, so that a page can draw in between: call next() until done.
 * @param {Uint8Array} board @param {number} generations @returns {Generator<void, number, void>}
 */
export function* measureBar(board, generations) {
  let seed = generations;
  for (let i = 0; i < board.length; i++) if (board[i]) seed = Math.imul(seed ^ (i + 1), 16777619);
  const roll = () => { // mulberry32
    seed = (seed + 0x6D2B79F5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  /** @type {number[]} */
  const ends = [];
  for (let k = 0; k < COUSINS; k++) {
    const world = field(cousin(board, roll));
    while (world.gen < generations) { world.run(Math.min(64, generations - world.gen)); yield; }
    ends.push(world.count());
  }
  return Math.max(FEWEST, ends.sort((a, b) => a - b)[COUSINS >> 1]);
}
