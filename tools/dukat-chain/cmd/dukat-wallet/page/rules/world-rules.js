// The rules of the one shared world. Every age plays by them, on the game's site, in Pip's garden and in his workshop.
//
// It is a game of drawing and growing. A game has six rounds on one growing board, each twice as wide as the one before, and then goes on up to a planet (widerBoard).
// In every round the player and Pip play together against Beep. The player draws with a set number of squares, freely or
// with ready-made patterns, then Pip helps, and Beep draws with no more squares than the two of them. The world runs,
// stops once at half-time for one more pattern each, and runs to its end. Whoever has more living squares wins: the
// player and Pip, or Beep. Then the board grows, whoever won, and everything that lives moves on in the colour it has.
//
// The practice chain plays the same game in Go (tools/dukat-chain/mining/lantern.go). `RIVALS` and the goals below are
// from the time when the player chose an opponent; tests still measure Pip's and Beep's strength with them. A new world begins every Monday (UTC) with one of the twelve animals,
// worked out from the calendar, so nothing has to be fetched or sent. Pure: no page, no storage, no requests.
//
// Copied as it is into playground/ (scripts/shared-world.mjs).
import { step } from './life.js';
import { PIP_CELL } from './duel.js';
export const BEEP_CELL = 5; // after the players' three and Pip's (life.js, duel.js)
/** @typedef {{ key: string, name: string, gens: number, size: number, ink: number, goals: { pip: number, world: number } }} Step */
/** @type {readonly Step[]} `gens` is how long a round lasts, `ink` how many squares a player may draw in it, and `goals`
 * how many squares have to be alive at the end, with Pip's help and without. The goals come from many test games: a
 * player who puts down any patterns at all reaches them in half to three quarters of the rounds, good ones more often. */
export const STEPS = Object.freeze([
  { key: 'seed', name: 'Seed', size: 8, gens: 6, ink: 34, goals: { pip: 16, world: 16 } }, { key: 'patch', name: 'Patch', size: 16, gens: 12, ink: 36, goals: { pip: 60, world: 40 } },
  { key: 'meadow', name: 'Meadow', size: 32, gens: 24, ink: 48, goals: { pip: 150, world: 100 } }, { key: 'forest', name: 'Forest', size: 64, gens: 216, ink: 96, goals: { pip: 250, world: 220 } },
  { key: 'island', name: 'Island', size: 128, gens: 1944, ink: 192, goals: { pip: 490, world: 480 } }, { key: 'continent', name: 'Islands', size: 256, gens: 17496, ink: 384, goals: { pip: 1700, world: 1500 } },
]);
export const LAST_STEP = STEPS.length - 1;
/** The boards after the sixth, up to a planet's. Their ground has to be found first, on the practice chain by a computer
 * that searches. Then each has one round like those before, on 512 by 512 squares of the world. "side" is the whole board's
 * (tools/dukat-chain/mining/rounds.go). */
export const WIDE_STEPS = Object.freeze(['Continent', 'Continents', 'Pangea', 'Ocean', 'Half a planet', 'Planet'].map((name, i) => Object.freeze({ key: 'wide', name, size: 512, gens: 4096, ink: 768, side: 512 << i })));
/** The step of any board, from 0. @param {number} step */
export const stepAt = (step) => STEPS[step] ?? WIDE_STEPS[step - STEPS.length];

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
/** What Pip's and Beep's choices follow in this week's world, the same for everybody. @param {number} week */
export const rivalSeed = (week) => week * 7919;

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

/** How long new ground lives before a round on a wide board, as on the practice chain. */
export const SETTLES = 2000;
/** The squares of the next round when a world grows past 256: the corner where it ended lies top left, and around it is new
 * ground, three squares in eight alive. Pieces of 64 by 64 share it out: every other one is Beep's, and of the rest two in
 * three are the player's and one is Pip's (tools/dukat-chain/mining/colors.go). @param {Uint8Array} world the board of the last round @param {number} color the player's @param {number} seed @returns {Uint8Array} */
export function widerBoard(world, color, seed) {
  const was = Math.sqrt(world.length), quarter = 256, n = quarter * 2, from = was - quarter, g = new Uint8Array(n * n), roll = dice(seed);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (x < quarter && y < quarter) { g[y * n + x] = world[(from + y) * was + from + x]; continue; }
    const piece = ((x >> 6) + 3 * (y >> 6)) % 6;
    if (roll() < 3 / 8) g[y * n + x] = piece % 2 ? BEEP_CELL : piece ? color : PIP_CELL;
  }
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
/** Whose the squares are, one generation on. As in life.js a living square keeps its colour, and a newborn one takes
 * the colour most of its three parents have, or that of the first when all three differ. The first of two sides is
 * marked in `sides[0]`, the second in `sides[1]`, and the third is everyone else.
 * @param {Uint32Array[]} sides @param {Uint32Array} was who was alive @param {Uint32Array} now who is alive @param {Uint32Array[]} out @param {number} n @param {boolean} three are all three on the board? */
function colourStep(sides, was, now, out, n, three) {
  const w = n / 32, near = new Uint32Array(8);
  for (let y = 0; y < n; y++) {
    const up = ((y + n - 1) % n) * w, here = y * w, down = ((y + 1) % n) * w;
    for (let x = 0; x < w; x++) {
      const i = here + x;
      if (!now[i]) { out[0][i] = out[1][i] = 0; continue; }
      const l = x ? x - 1 : w - 1, r = x === w - 1 ? 0 : x + 1, born = now[i] & ~was[i];
      /** All eight neighbours, in reading order. @param {Uint32Array} a */
      const around = (a) => {
        const u = a[up + x], m = a[i], d = a[down + x];
        near[0] = u << 1 | a[up + l] >>> 31; near[1] = u; near[2] = u >>> 1 | a[up + r] << 31; near[3] = m << 1 | a[here + l] >>> 31;
        near[4] = m >>> 1 | a[here + r] << 31; near[5] = d << 1 | a[down + l] >>> 31; near[6] = d; near[7] = d >>> 1 | a[down + r] << 31;
      };
      let any = 0; // squares where some side has two of the parents
      let one0 = 0, one1 = 0;
      for (let k = 0; k < 2; k++) {
        const a = sides[k];
        if (!born) { out[k][i] = now[i] & a[i]; continue; }
        around(a);
        let one = 0, two = 0;
        for (let q = 0; q < 8; q++) { two |= one & near[q]; one |= near[q]; }
        out[k][i] = (now[i] & was[i] & a[i]) | (born & two);
        any |= two; if (k) one1 = one; else one0 = one;
      }
      let left = three ? born & one0 & one1 & ~any : 0; // one parent each of the first two sides: the third side has the last one
      if (!left) continue;
      around(was); const all = near.slice();
      around(sides[0]); const first = near.slice();
      around(sides[1]);
      for (let q = 0; q < 8 && left; q++) { out[0][i] |= left & first[q]; out[1][i] |= left & near[q]; left &= ~all[q]; }
    }
  }
}

/**
 * A world that runs from a board with the player's colour, Pip's and Beep's. It runs exactly like life.js, and a large one much
 * faster.
 * @typedef {object} Field
 * @property {number} gen
 * @property {(generations: number) => void} run
 * @property {() => Uint8Array} board the squares now
 * @property {() => number} count how many are alive now
 * @property {() => Uint8Array} seen 1 for every square that was alive in any generation so far
 * @property {{ gen: number, cell: number }[]} met for each watched square, when life first came to it and whose it was; cell 0 while nobody did
 */
/** @param {Uint8Array} start @param {number} [color] the player's colour; 0 when nobody asks whose squares they are @param {readonly number[]} [watch] squares to keep an eye on @param {boolean} [every] follow every colour apart, square by square: slower, for two friends on a board of up to 64 @returns {Field} */
export function field(start, color = 0, watch = [], every = false) {
  const n = Math.sqrt(start.length), met = watch.map((i) => ({ gen: 0, cell: start[i] }));
  if (n < 32 || every) {
    let now = start;
    const been = start.map((v) => (v ? 1 : 0));
    const f = { gen: 0, met, run: (/** @type {number} */ k) => { for (; k > 0; k--) {
      now = step(now, n); f.gen++;
      for (let i = 0; i < now.length; i++) if (now[i]) been[i] = 1;
      watch.forEach((i, k) => { if (!met[k].cell && now[i]) met[k] = { gen: f.gen, cell: now[i] }; });
    } }, board: () => now, count: () => now.reduce((sum, v) => sum + (v ? 1 : 0), 0), seen: () => been.slice() };
    return f;
  }
  const cycle = 12 * n; // everything that only blinks or glides round is back where it was after this many generations
  let stir = new Uint8Array(start.length / 32 + n).fill(1), still = new Uint8Array(stir.length);
  let now = pack(start, (v) => v > 0), next = new Uint32Array(now.length), sides = [pack(start, (v) => v > 0 && v < PIP_CELL), pack(start, (v) => v === BEEP_CELL)], other = sides.map((a) => new Uint32Array(a.length));
  const three = start.includes(BEEP_CELL) && start.includes(PIP_CELL);
  // What is left out below repeats generations that were here already, so nothing is missed.
  const been = now.slice(), bit = (/** @type {Uint32Array} */ a, /** @type {number} */ i) => (a[i >> 5] >>> (i & 31)) & 1;
  const whose = (/** @type {number} */ i) => (bit(sides[0], i) ? color || 1 : bit(sides[1], i) ? BEEP_CELL : PIP_CELL);
  /** @type {Uint32Array[] | null} */
  let before = null;
  let round = false; // the world has come back to itself
  const same = (/** @type {Uint32Array} */ a, /** @type {Uint32Array} */ b) => a.every((v, i) => v === b[i]);
  /** @type {Field} */
  const f = {
    gen: 0, met,
    run(k) {
      const to = f.gen + k;
      while (f.gen < to) {
        if (round && to - f.gen >= cycle) { f.gen += Math.floor((to - f.gen) / cycle) * cycle; continue; }
        const stirred = bitStep(now, next, n, stir, still);
        [stir, still] = [still, stir];
        if (!f.gen) stir.fill(1); // there is nothing two generations before the first one
        if (color) { colourStep(sides, now, next, other, n, three); [sides, other] = [other, sides]; }
        [now, next] = [next, now];
        f.gen++;
        if (stirred) for (let i = 0; i < been.length; i++) been[i] |= now[i];
        for (let k = 0; k < watch.length; k++) if (!met[k].cell && bit(now, watch[k])) met[k] = { gen: f.gen, cell: whose(watch[k]) };
        // Nothing but two generations that take turns: without colours to follow, the rest can be left out.
        if (!stirred && !color && f.gen > 2) f.gen += Math.floor((to - f.gen) / 2) * 2;
        if (!round && f.gen % cycle === 0) {
          round = !!before && same(now, before[0]) && (!color || (same(sides[0], before[1]) && same(sides[1], before[2])));
          before = [now, ...sides].map((a) => a.slice());
        }
      }
    },
    board: () => Uint8Array.from({ length: n * n }, (_, i) => (bit(now, i) ? whose(i) : 0)),
    seen: () => Uint8Array.from({ length: n * n }, (_, i) => bit(been, i)),
    count() {
      let sum = 0;
      for (let v of now) { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); sum += Math.imul((v + (v >>> 4)) & 0x0F0F0F0F, 0x01010101) >>> 24; }
      return sum;
    },
  };
  return f;
}

// ---------- the patterns ----------
/** @typedef {{ name: string, n?: number, rows: readonly string[] }} Unit a ready-made pattern, or the player's own with its number */

/** Everybody has these from the first round. @type {readonly Unit[]} */
export const PIECES = Object.freeze([
  { name: 'Block', rows: ['##', '##'] }, { name: 'Blinker', rows: ['###'] },
  { name: 'Glider', rows: ['.#.', '..#', '###'] }, { name: 'Toad', rows: ['.###', '###.'] },
  { name: 'Beacon', rows: ['##..', '##..', '..##', '..##'] },
]);
/** Each round won brings the next of these, for the rest of the game. @type {readonly (readonly Unit[])[]} */
export const PRIZES = Object.freeze([
  [{ name: 'R-pentomino', rows: ['.##', '##.', '.#.'] }],
  [{ name: 'Spaceship', rows: ['.#..#', '#....', '#...#', '####.'] }, { name: 'Big spaceship', rows: ['...##..', '.#....#', '#......', '#.....#', '######.'] }],
  [{ name: 'Acorn', rows: ['.#.....', '...#...', '##..###'] }],
  [{ name: 'Pulsar', rows: ['..###...###..', '.............', '#....#.#....#', '#....#.#....#', '#....#.#....#', '..###...###..', '.............',
    '..###...###..', '#....#.#....#', '#....#.#....#', '#....#.#....#', '.............', '..###...###..'] }],
  [{ name: 'Glider gun', rows: ['........................#...........', '......................#.#...........', '............##......##............##', '...........#...#....##............##',
    '##........#.....#...##..............', '##........#...#.##....#.#...........', '..........#.....#.......#...........', '...........#...#....................', '............##......................'] }],
]);
/** What a player with so many rounds won can draw with. @param {number} won @returns {Unit[]} */
export const patternsOf = (won) => [...PIECES, ...PRIZES.slice(0, won).flat()];
/** How many squares a pattern has. @param {readonly string[]} rows */
export const costOf = (rows) => rows.join('').split('#').length - 1;

export const OWN_UNITS = 6; // how many patterns of their own a player can keep
const OWN_WIDEST = 40;
/** The squares of a drawing as a piece, without the empty rows and columns around them. @param {ArrayLike<number>} cells @returns {string[] | null} null when it is empty or too large */
export function unitOf(cells) {
  const n = Math.sqrt(cells.length);
  let left = n, right = -1, top = n, bottom = -1;
  for (let i = 0; i < cells.length; i++) if (cells[i]) { const x = i % n, y = Math.floor(i / n); left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = y; }
  if (right < 0 || right - left >= OWN_WIDEST || bottom - top >= OWN_WIDEST) return null;
  return Array.from({ length: bottom - top + 1 }, (_, y) => Array.from({ length: right - left + 1 }, (__, x) => (cells[(top + y) * n + left + x] ? '#' : '.')).join(''));
}

// ---------- who a round is played with ----------
// Pip is the good one: he is happy when life goes on for ever, and draws to help it. Beep wants to win, and draws to
// crowd the player out. The world draws nothing: it only waits to see whether life lasts. Pip and Beep are simple on
// purpose. They try a few places for a few patterns, look some generations ahead and keep the best one. They have no
// memory and learn nothing about anyone.
/** @typedef {'pip' | 'world' | 'beep'} Rival */
/** @type {readonly Rival[]} in the order they take turns when the player does not choose */
export const RIVALS = Object.freeze(['pip', 'world', 'beep']);
/** @param {Rival} rival his squares on the board; 0 for the world, which has none */
export const cellOf = (rival) => (rival === 'pip' ? PIP_CELL : rival === 'beep' ? BEEP_CELL : 0);

/** What they draw with. Pip likes what lasts and what grows, Beep what travels. @type {Record<'pip' | 'beep', readonly (readonly string[])[]>} */
const HANDS = {
  pip: [['##', '##'], ['###'], ['.##', '##.', '.#.'], ['.#.', '..#', '###'], ['.##', '##.', '.#.']],
  beep: [['.#.', '..#', '###'], ['.#..#', '#....', '#...#', '####.'], ['.##', '##.', '.#.'], ['###']],
};
const LOOK = 24, SPOTS = 12; // how far ahead they look, or to the end of a shorter round, and how many places they compare at half-time
/** How many drawings Pip compares. */
const PIP_TRIES = 5;
/** Beep learns as the board grows: how many drawings he compares, how much of the player's number he uses, and how many
 * places he compares at half-time. Measured in test games, so that good patterns can beat him on every board. */
const BEEP = [{ tries: 2, share: 0.7, spots: 4 }, { tries: 1, share: 0.8, spots: 4 }, { tries: 1, share: 0.9, spots: 5 }, { tries: 2, share: 0.9, spots: 5 }, { tries: 4, share: 1, spots: 8 }, { tries: 8, share: 1, spots: 16 }];
/** @param {number} n */
const beepAt = (n) => BEEP[Math.max(0, Math.min(BEEP.length - 1, Math.log2(n) - 3))];

/** A small repeatable random source (mulberry32). @param {number} seed @returns {() => number} */
export function dice(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
/** The squares of a pattern, turned and somewhere on the board. @param {readonly string[]} rows @param {number} n @param {() => number} roll @param {number} [near] a square to stay close to @returns {number[]} */
function laid(rows, n, roll, near = -1) {
  const turn = Math.floor(roll() * 8), high = rows.length, wide = rows[0].length, reach = Math.max(4, n >> 3);
  const x0 = near < 0 ? Math.floor(roll() * n) : near % n + Math.floor(roll() * (2 * reach + 1)) - reach;
  const y0 = near < 0 ? Math.floor(roll() * n) : Math.floor(near / n) + Math.floor(roll() * (2 * reach + 1)) - reach;
  /** @type {number[]} */
  const spots = [];
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    if (c !== '#') return;
    let dx = turn & 1 ? wide - 1 - x : x, dy = turn & 2 ? high - 1 - y : y;
    if (turn & 4) [dx, dy] = [dy, dx];
    spots.push((((y0 + dy) % n + n) % n) * n + ((x0 + dx) % n + n) % n);
  }));
  return spots;
}
/** How good a board looks to him some generations on. @param {Uint8Array} board @param {'pip' | 'beep'} rival @param {number} color the player's @param {number} look @param {boolean} [both] does Beep play against Pip as well? */
function worth(board, rival, color, look, both = false) {
  const world = field(board, rival === 'beep' ? color : 0);
  world.run(look);
  if (rival === 'pip') return world.count();
  let lead = 0;
  for (const v of world.board()) { if (v === BEEP_CELL) lead++; else if (v === color || (both && v)) lead--; }
  return lead;
}

/**
 * How Beep plays. On the website he always chases the player and draws as many squares as the player and Pip together.
 * On a chain the plan comes from the validators, and "squares" from the player's games before (tools/dukat-chain/mining/beep.go).
 * @typedef {{ plan?: number, squares?: number }} BeepsWay plan: 0 near the player's squares, 1 near the lanterns, 2 anywhere, 3 near Pip's squares. squares: in eighths of the usual number
 */
/** The squares Beep stays near, on the board as he finds it. None means anywhere. @param {BeepsWay} way @param {Uint8Array} board @param {number} color the player's @param {readonly number[]} lamps @returns {readonly number[]} */
function aimOf({ plan = 0 }, board, color, lamps) {
  const cells = (/** @type {number} */ side) => [...board.keys()].filter((i) => board[i] === side), pips = plan === 3 ? cells(PIP_CELL) : [];
  return plan === 1 ? lamps : plan === 2 ? [] : pips.length ? pips : cells(color);
}

/**
 * His squares for a round: on free ground only, and never more than the player used.
 * @param {'pip' | 'beep'} rival @param {Uint8Array} board the world with the player's drawing on it @param {number} color the player's @param {number} used how many squares the player drew
 * @param {number} generations how long the round lasts @param {number} seed @param {Uint8Array} [closed] 1 where nobody may draw @param {number} [share] how much of the player's number he uses when all three play, instead of his own @param {BeepsWay} [way] @param {readonly number[]} [lamps] @returns {Generator<void, Uint8Array, void>} 1 for each of his squares. It works in small pieces, so that a page can draw in between: call next() until done.
 */
export function* rivalDraws(rival, board, color, used, generations, seed, closed = new Uint8Array(board.length), share = 0, way = {}, lamps = []) {
  const n = Math.sqrt(board.length), free = board.reduce((sum, v, i) => sum + (v || closed[i] ? 0 : 1), 0), tries = rival === 'beep' ? beepAt(n).tries : PIP_TRIES;
  const budget = Math.min(share ? Math.round(used * share) : rival === 'beep' ? Math.round(used * beepAt(n).share) : used, Math.floor(free / 3));
  let mix = seed;
  const theirs = [...board.keys()].filter((i) => board[i] === color);
  for (const i of theirs) mix = Math.imul(mix ^ (i + 1), 16777619);
  const roll = dice(mix ^ n), hands = HANDS[rival], aim = rival === 'beep' ? aimOf(way, board, color, lamps) : [];
  let best = new Uint8Array(board.length), most = -Infinity;
  for (let attempt = 0; attempt < tries; attempt++) {
    const his = new Uint8Array(board.length), all = board.slice();
    let left = budget;
    for (let turn = budget * 2 + 8; left > 2 && turn; turn--) {
      const near = aim.length ? aim[Math.floor(roll() * aim.length)] : -1;
      const spots = laid(hands[Math.floor(roll() * hands.length)], n, roll, near);
      if (spots.length > left || new Set(spots).size < spots.length || spots.some((i) => all[i] || closed[i])) continue;
      for (const i of spots) { his[i] = 1; all[i] = cellOf(rival); }
      left -= spots.length;
    }
    const good = worth(all, rival, color, Math.min(LOOK, generations >> 1), share > 0);
    if (good > most) { best = his; most = good; }
    yield;
  }
  return best;
}
/**
 * His one pattern at half-time. @param {'pip' | 'beep'} rival @param {Uint8Array} board @param {number} color @param {number} generations how many are still to come @param {number} seed @param {Uint8Array} [closed] @param {boolean} [both] does Beep play against Pip as well? @param {BeepsWay} [way] @param {readonly number[]} [lamps] @returns {number[]} its squares
 */
export function rivalAdds(rival, board, color, generations, seed, closed = new Uint8Array(board.length), both = false, way = {}, lamps = []) {
  const n = Math.sqrt(board.length), roll = dice(seed ^ (n * 31)), hands = HANDS[rival], look = Math.min(LOOK, generations);
  const aim = rival === 'beep' ? aimOf(way, board, color, lamps) : [];
  /** @type {number[]} */
  let best = [];
  let most = -Infinity;
  const spotsNow = rival === 'beep' ? beepAt(n).spots : SPOTS;
  for (let k = 0; k < spotsNow; k++) {
    const near = aim.length ? aim[Math.floor(roll() * aim.length)] : -1, spots = laid(hands[Math.floor(roll() * hands.length)], n, roll, near);
    if (new Set(spots).size < spots.length || spots.some((i) => board[i] || closed[i])) continue;
    const all = board.slice();
    for (const i of spots) all[i] = cellOf(rival);
    const good = worth(all, rival, color, look, both);
    if (good > most) { best = spots; most = good; }
  }
  return best;
}

// ---------- all three on one board ----------
// The shared world on the page (shared-world.js): in every round the player and Pip draw together, against Beep. Whoever
// has more squares at the end wins, the two of them or Beep, and then the board grows.
/** How much of the player's number Pip uses, and Beep. Beep never uses more than the two together, except for a good player on the chain (BeepsWay). Measured
 * in test games: patterns laid without a plan win about half of the rounds. */
export const TOGETHER = Object.freeze({ pip: 0.5, beep: 1.5 });
/** Pip's drawing and then Beep's. @param {Uint8Array} board the world with the player's drawing on it @param {number} color @param {number} used how many squares the player drew
 * @param {number} generations @param {number} seed @param {Uint8Array} [closed] @param {BeepsWay} [way] @param {readonly number[]} [lamps] where the lanterns stand @returns {Generator<void, Uint8Array, void>} each one's cell for each of his squares; call next() until done */
export function* othersDraw(board, color, used, generations, seed, closed = new Uint8Array(board.length), way = {}, lamps = []) {
  const all = board.slice(), theirs = new Uint8Array(board.length);
  for (const who of /** @type {const} */ (['pip', 'beep'])) {
    const his = yield* rivalDraws(who, all, color, used, generations, seed, closed, who === 'pip' ? TOGETHER.pip : TOGETHER.beep * (way.squares || 8) / 8, way, lamps);
    his.forEach((v, i) => { if (v) all[i] = theirs[i] = cellOf(who); });
  }
  return theirs;
}
/** The squares of the player and Pip together, and Beep's. @param {Uint8Array} board @returns {[number, number]} */
export function sidesOf(board) {
  let two = 0, beep = 0;
  for (const v of board) if (v === BEEP_CELL) beep++; else if (v) two++;
  return [two, beep];
}
