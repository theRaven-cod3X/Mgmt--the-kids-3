// Conway's Game of Life on a wrapping board, plus the rules of our game:
// two drawings (8 x 8 and 16 x 16) are placed side by side on a 32 x 32 board and run to their end.
//
// Worlds can grow: a player may continue someone else's world. Each time, the board doubles in width,
// the drawings double, and so does the number of generations the world may run (level 1: 64 x 64 and 48).
//
// Cells carry a team colour: 0 is empty, 1 red, 2 green, 3 blue. Colour never changes who lives or dies,
// so a game's outcome is the same as in black and white. A surviving cell keeps its colour; a new cell takes
// the colour most of its three parents have, or, when all three differ, the colour of the first parent
// reading from the top left.
/** @typedef {ArrayLike<number>} Cells a board or a drawing, one number per cell, row by row */
/**
 * A world that runs one generation at a time (tick) or to its end (finish).
 * @typedef {object} World
 * @property {Uint8Array} board the board now
 * @property {number} size
 * @property {number} cap
 * @property {Uint16Array} counts how many generations each cell was alive
 * @property {number} gen
 * @property {boolean} done
 * @property {boolean | null} alive does life continue? null until done
 * @property {number} startPopulation
 * @property {number} population
 * @property {'empty' | 'still' | 'loop' | 'restless' | null} ending
 * @property {number} peak the most cells alive at once (traits.js measures worlds with it)
 * @property {number} peakAt the generation when that happened
 * @property {number} period for a world that came back to an earlier shape: how many generations that took
 * @property {Map<string, number>} seen
 * @property {() => World} tick
 * @property {() => World} finish
 */
/**
 * A drawing running on its own small board.
 * @typedef {object} Preview
 * @property {Uint8Array} board
 * @property {number} gen
 * @property {boolean} done
 * @property {boolean | null} alive
 * @property {number} population
 * @property {Set<string>} seen
 * @property {() => Preview} tick
 */
export const N = 32;
// The two drawings and the combined board use the same rule. A board twice
// as wide gets twice the generations, starting with six on the 8 × 8 drawing.
/** @param {number} side */
export const generationLimit = side => 6 * (side / 8);
export const CAP = generationLimit(N);
export const MAX_LEVEL = 2; // in Alpha a world can grow to 128 x 128
export const TEAMS = ['red', 'green', 'blue'];
/** @param {string | null | undefined} team @returns {1 | 2 | 3} */
export const colorOf = (team) => (team === 'red' ? 1 : team === 'green' ? 2 : 3); // games from before teams were blue
/** @param {number} [level] @returns {{ board: number, small: number, big: number, cap: number, hints: [number, number] }} */
export const sizes = (level = 0) => {
  const board = N << level, small = board / 4, big = board / 2;
  return { board, small, big, cap: generationLimit(board), hints: [generationLimit(small), generationLimit(big)] };
};

// Only for records that already exist. Older boards ran for up to 33, 66 or
// 132 generations. An earlier extinction or repeat is identical under either
// rule. Never let a stored count set an arbitrary amount of replay work.
/** @param {number} level @param {number} [generations] */
export function replayCap(level, generations = 0) {
  const current = sizes(level).cap, previous = 33 << level;
  return Number.isInteger(generations) && generations > current && generations <= previous ? previous : current;
}

/** @param {Cells} g @param {number} [n] @returns {Uint8Array} */
export function step(g, n = N) {
  const out = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) {
    const up = ((y + n - 1) % n) * n, row = y * n, down = ((y + 1) % n) * n;
    for (let x = 0; x < n; x++) {
      const left = (x + n - 1) % n, right = (x + 1) % n;
      const c = (g[up + left] ? 1 : 0) + (g[up + x] ? 1 : 0) + (g[up + right] ? 1 : 0)
        + (g[row + left] ? 1 : 0) + (g[row + right] ? 1 : 0)
        + (g[down + left] ? 1 : 0) + (g[down + x] ? 1 : 0) + (g[down + right] ? 1 : 0);
      const here = g[row + x];
      if (here) { if (c === 2 || c === 3) out[row + x] = here; }
      else if (c === 3) {
        // A birth: the parents' colours, in reading order from the top left.
        /** @type {number[]} */
        const p = [];
        for (const i of [up + left, up + x, up + right, row + left, row + right, down + left, down + x, down + right]) if (g[i]) p.push(g[i]);
        out[row + x] = p[0] === p[1] || p[0] === p[2] ? p[0] : p[1] === p[2] ? p[1] : p[0];
      }
    }
  }
  return out;
}

/** @param {Cells} g @returns {number} */
export function population(g) {
  let p = 0;
  for (let i = 0; i < g.length; i++) if (g[i]) p++;
  return p;
}

// small: 64 cells (8 x 8), big: 256 cells (16 x 16). They sit next to each other so they interact.
/** @param {Cells} small @param {Cells} big @param {number} [color] @returns {Uint8Array} */
export function place(small, big, color = 1) {
  const g = new Uint8Array(N * N);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) g[(y + 12) * N + x + 3] = small[y * 8 + x] ? color : 0;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) g[(y + 8) * N + x + 13] = big[y * 16 + x] ? color : 0;
  return g;
}

// A continued world (level 1 and up). The earlier world, as it ended, fills the top-left quarter; the new big drawing
// fills the bottom-right quarter; the new small drawing sits in the middle of the top-right quarter. The bottom-left
// quarter starts empty, room for life to grow into. Everything wraps, so all of it can meet.
/**
 * @param {Cells} parentEnd
 * @param {Cells} small
 * @param {Cells} big
 * @param {number} level
 * @param {number} color
 * @returns {Uint8Array}
 */
export function placeContinued(parentEnd, small, big, level, color) {
  const { board: n, small: s, big: b } = sizes(level), half = n / 2;
  const g = new Uint8Array(n * n);
  for (let y = 0; y < half; y++) for (let x = 0; x < half; x++) g[y * n + x] = parentEnd[y * half + x];
  for (let y = 0; y < b; y++) for (let x = 0; x < b; x++) if (big[y * b + x]) g[(half + y) * n + half + x] = color;
  const sx = half + (half - s) / 2, sy = (half - s) / 2;
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) if (small[y * s + x]) g[(sy + y) * n + sx + x] = color;
  return g;
}

// What a board is, for spotting a repeat: the exact cells on the classic 32 x 32 board (as games have always
// been decided), and a 64-bit fingerprint of the living cells on bigger boards, where whole copies would cost too much.
/** @param {Cells} board @param {boolean} exact @returns {string} */
function shapeKey(board, exact) {
  if (exact) { let key = ''; for (let i = 0; i < board.length; i++) key += board[i] ? 1 : 0; return key; }
  let a = 0x811c9dc5, b = 0x01000193, alive = 0;
  for (let i = 0; i < board.length; i++) {
    if (!board[i]) continue;
    alive++;
    a = Math.imul(a ^ (i & 0xffff), 16777619) >>> 0; a = Math.imul(a ^ (i >>> 16), 16777619) >>> 0;
    b = Math.imul(b ^ ((i * 2654435761) >>> 0), 2246822519) >>> 0;
  }
  return `${alive}:${a.toString(36)}:${b.toString(36)}`;
}

// A run that can be advanced one generation at a time (for the animation) or all at once.
/** @param {Uint8Array} board @param {number} [size] @param {number} [cap] @returns {World} */
export function createWorld(board, size = N, cap = generationLimit(size)) {
  const run = /** @type {World} */ ({ // tick and finish are added just below
    board, size, cap,
    counts: new Uint16Array(size * size), // how many generations each cell was alive
    gen: 0,
    done: false,
    alive: null, // does life continue?
    startPopulation: population(board), population: 0, ending: null,
    peak: population(board), peakAt: 0, period: 0, // measured on the way, they change nothing about the run
    seen: new Map(),
  });
  run.tick = () => {
    if (run.done) return run;
    const key = shapeKey(run.board, size === N);
    const pop = population(run.board);
    if (pop > run.peak) { run.peak = pop; run.peakAt = run.gen; }
    if (pop === 0 || run.seen.has(key) || run.gen >= cap) {
      run.done = true;
      run.alive = pop > 0;
      run.population = pop;
      const period = run.seen.has(key) ? run.gen - /** @type {number} */ (run.seen.get(key)) : 0;
      run.period = period;
      // 'empty': nothing left. 'still': frozen. 'loop': repeating. 'restless': still changing at the cap.
      run.ending = pop === 0 ? 'empty' : period === 1 ? 'still' : period > 1 ? 'loop' : 'restless';
      return run;
    }
    run.seen.set(key, run.gen);
    for (let i = 0; i < run.counts.length; i++) if (run.board[i]) run.counts[i]++;
    run.board = step(run.board, size);
    run.gen++;
    return run;
  };
  run.finish = () => {
    while (!run.done) run.tick();
    return run;
  };
  return run;
}
/** @type {(small: Cells, big: Cells, color?: number) => World} */
export const createRun = (small, big, color = 1) => createWorld(place(small, big, color), N, CAP);

// The mosaic: one digit per cell, 0 (never alive) to 4 (alive at the end).
/** @param {World} run @returns {string} */
export function mosaic(run) {
  const g = Math.max(1, run.gen);
  let out = '';
  for (let i = 0; i < run.counts.length; i++) {
    const f = run.counts[i] / g;
    out += run.board[i] ? 4 : run.counts[i] === 0 ? 0 : f < 0.04 ? 1 : f < 0.2 ? 2 : 3;
  }
  return out;
}
// The board as it ended, one digit per cell (its colour, or 0): where a continued world starts.
/** @param {World} run @returns {string} */
export const endState = (run) => Array.from(run.board, (v) => v).join('');
/** @param {string} text @returns {Uint8Array} */
export const fromDigits = (text) => Uint8Array.from(text, Number);

// A big mosaic shrunk to 32 x 32 for the gallery: each square of cells shows the liveliest cell in it.
/** @param {string} levels @param {number} size @param {number} [to] @returns {string} */
export function shrinkLevels(levels, size, to = N) {
  if (size <= to) return levels;
  const k = size / to;
  let out = '';
  for (let y = 0; y < to; y++) for (let x = 0; x < to; x++) {
    let best = 0;
    for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) best = Math.max(best, +levels[(y * k + dy) * size + x * k + dx]);
    out += best;
  }
  return out;
}

/** @returns {string} */
export function newGameId() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return 'L-' + Array.from(bytes, (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
}

// A drawing run on its own small wrapping board: the hint shown between the rounds.
/** @param {Cells} cells @param {number} size @param {number} [cap] @returns {Preview} */
export function createPreview(cells, size, cap = generationLimit(size)) {
  // tick is added just below
  const preview = /** @type {Preview} */ ({ board: Uint8Array.from(cells), gen: 0, done: false, alive: null, population: population(cells), seen: new Set() });
  preview.tick = () => {
    if (preview.done) return preview;
    const key = shapeKey(preview.board, false);
    if (preview.population === 0 || preview.seen.has(key) || preview.gen >= cap) {
      preview.done = true;
      preview.alive = preview.population > 0;
      return preview;
    }
    preview.seen.add(key);
    preview.board = step(preview.board, size);
    preview.population = population(preview.board);
    preview.gen++;
    return preview;
  };
  return preview;
}
