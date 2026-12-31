// Pip's growing world: the garden's game, played in steps. Each step the child (and friends, on the same device)
// plants seeds and wakes the world for a few generations; then the world grows. The board doubles in width, the
// world as it ended sits in the middle, and the mosaic of everywhere life has been grows with it. It is the same idea
// as the adults' "Continue this world" (public/life.js), sized for small hands.
// Pure: no page, no storage, no network. garden-saves.js keeps a world on the device when the child asks.

/**
 * Begin with six generations on an 8 by 8 board. Both the width and the generation limit double at each step.
 * @type {readonly Readonly<{ generations: number, size: number }>[]}
 */
export const STAGES = Object.freeze(Array.from({ length: 5 }, (_, stage) =>
  Object.freeze({ generations: 6 * 2 ** stage, size: 8 * 2 ** stage })));
export const LAST = STAGES.length - 1;
/** How many friends can play on one device, each with an animal and a colour. */
export const MAX_PLAYERS = 4;

/**
 * @typedef {object} World
 * @property {number} stage which step (0 to LAST)
 * @property {number} size the board's width, STAGES[stage].size
 * @property {Uint8Array} cells 0 empty, 1 to MAX_PLAYERS: alive, in the colour of the friend whose seeds made it
 * @property {Uint16Array} counts how many generations each cell was alive, over the whole world's life
 * @property {number} lived generations run so far, all steps together
 * @property {number} gen generations run in this step
 * @property {boolean} done this step is over: the world can grow (or, at the last step, is finished)
 * @property {string[]} players the friends playing, by their animal (an animal key, never a name)
 * @property {string[]} stickers the animals that grew in this world
 */

/** @param {string[]} [players] @returns {World} */
export function newWorld(players = []) {
  const { size } = STAGES[0];
  return { stage: 0, size, cells: new Uint8Array(size * size), counts: new Uint16Array(size * size), lived: 0, gen: 0, done: false, players: players.slice(0, MAX_PLAYERS), stickers: [] };
}

/** A world as a small picture for Pip's cabin: 16 by 16 cells, alive or not, as 64 hex digits. A small world is drawn
 * larger; in a big one a cell stands for a few squares and is on where most of the life is. An empty world has none.
 * @param {{ size: number, cells: ArrayLike<number> }} world @returns {string} */
export function worldPicture({ size, cells }) {
  const many = new Array(256).fill(0), wide = size / 16;
  for (let i = 0; i < 256; i++) {
    const x = i % 16 * wide, y = Math.floor(i / 16) * wide;
    for (let b = Math.floor(y); b < y + wide; b++) for (let a = Math.floor(x); a < x + wide; a++) if (cells[b * size + a]) many[i]++;
  }
  const seen = many.filter(Boolean), least = seen.reduce((sum, n) => sum + n, 0) / (seen.length || 1);
  const on = many.map((n) => n > 0 && n >= least);
  if (!seen.length) return '';
  return Array.from({ length: 64 }, (_, i) => [8, 4, 2, 1].reduce((sum, bit, j) => sum + (on[i * 4 + j] ? bit : 0), 0).toString(16)).join('');
}

/** @param {ArrayLike<number>} cells @returns {number} */
export function population(cells) {
  let p = 0;
  for (let i = 0; i < cells.length; i++) if (cells[i]) p++;
  return p;
}

/**
 * One generation on a board that wraps at its edges, with colours: the rules of public/life.js. A cell that stays
 * keeps its colour; a new cell takes the colour most of its three parents have, or, when all three differ, the first
 * parent's reading from the top left.
 * @param {ArrayLike<number>} g @param {number} n @returns {Uint8Array}
 */
export function step(g, n) {
  const out = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) {
    const up = ((y + n - 1) % n) * n, row = y * n, down = ((y + 1) % n) * n;
    for (let x = 0; x < n; x++) {
      const left = (x + n - 1) % n, right = (x + 1) % n;
      const near = [up + left, up + x, up + right, row + left, row + right, down + left, down + x, down + right];
      let c = 0;
      for (const i of near) if (g[i]) c++;
      const here = g[row + x];
      if (here) { if (c === 2 || c === 3) out[row + x] = here; }
      else if (c === 3) {
        /** @type {number[]} */
        const p = [];
        for (const i of near) if (g[i]) p.push(g[i]);
        out[row + x] = p[0] === p[1] || p[0] === p[2] ? p[0] : p[1] === p[2] ? p[1] : p[0];
      }
    }
  }
  return out;
}

/** Can the world be woken now? @param {World} w */
export const canRun = (w) => !w.done && population(w.cells) > 0;

/**
 * One generation of this step. When the step has run all its generations, or the world froze, the step is done.
 * When everything died, the step starts over (gen 0), so the child can plant again: an empty world never grows.
 * @param {World} w @returns {'running' | 'done' | 'empty'}
 */
export function tick(w) {
  if (w.done) return 'done';
  const next = step(w.cells, w.size);
  let same = true;
  for (let i = 0; i < next.length; i++) {
    if (w.cells[i]) w.counts[i]++;
    if (next[i] !== w.cells[i]) same = false;
  }
  w.cells = next; w.gen++; w.lived++;
  if (!population(next)) { w.gen = 0; return 'empty'; }
  if (same || w.gen >= STAGES[w.stage].generations) { w.done = true; return 'done'; }
  return 'running';
}

/**
 * The next step: the board doubles in width and the world as it ended, with its mosaic, sits in the middle.
 * @param {World} w @returns {World | null} null when the step is not over yet, or this was the last step
 */
export function grow(w) {
  if (!w.done || w.stage >= LAST) return null;
  const n = w.size, stage = w.stage + 1, size = STAGES[stage].size, off = (size - n) / 2;
  const cells = new Uint8Array(size * size), counts = new Uint16Array(size * size);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    cells[(y + off) * size + x + off] = w.cells[y * n + x];
    counts[(y + off) * size + x + off] = w.counts[y * n + x];
  }
  return { ...w, stage, size, cells, counts, gen: 0, done: false };
}

/**
 * The mosaic: one digit per cell, 0 (life never came here) to 4 (alive now), as in the adults' game.
 * @param {World} w @returns {number[]}
 */
export function mosaic(w) {
  const g = Math.max(1, w.lived);
  return Array.from(w.counts, (count, i) => {
    if (w.cells[i]) return 4;
    if (!count) return 0;
    const f = count / g;
    return f < 0.04 ? 1 : f < 0.2 ? 2 : 3;
  });
}

/**
 * Plants a drawing ([x, y] cells) in the friend's colour. With `at`, centred on that square; without, in the first
 * free spot (no living cell under it or right beside it), looking from a place that moves with each planting so
 * the seeds spread out. Wraps at the edges.
 * @param {World} w @param {[number, number][]} shape @param {number} colour @param {number} [at] a square's index
 * @returns {boolean} whether anything was planted (not when this step is over)
 */
export function plant(w, shape, colour, at) {
  if (w.done || !shape.length) return false;
  const n = w.size, wide = Math.max(...shape.map(([x]) => x)) + 1, tall = Math.max(...shape.map(([, y]) => y)) + 1;
  const put = (/** @type {number} */ ox, /** @type {number} */ oy) => { for (const [x, y] of shape) w.cells[((oy + y + n) % n) * n + ((ox + x + n) % n)] = colour; };
  if (at !== undefined) { put((at % n) - Math.floor(wide / 2), Math.floor(at / n) - Math.floor(tall / 2)); return true; }
  const free = (/** @type {number} */ ox, /** @type {number} */ oy) => {
    for (let y = -1; y <= tall; y++) for (let x = -1; x <= wide; x++) if (w.cells[((oy + y + n) % n) * n + ((ox + x + n) % n)]) return false;
    return true;
  };
  if (population(w.cells) === 0) { put(Math.floor((n - wide) / 2), Math.floor((n - tall) / 2)); return true; }
  const start = (population(w.cells) * 7919) % (n * n);
  for (let k = 0; k < n * n; k++) {
    const i = (start + k) % (n * n);
    if (free(i % n, Math.floor(i / n))) { put(i % n, Math.floor(i / n)); return true; }
  }
  put(Math.floor((n - wide) / 2), Math.floor((n - tall) / 2)); // no room: on top of the others, in the middle
  return true;
}

/**
 * Scatters seeds on the empty squares in a friend's colour.
 * @param {World} w @param {number} colour @param {number} share @param {() => number} [random]
 */
export function scatter(w, colour, share, random = Math.random) {
  if (w.done) return;
  for (let i = 0; i < w.cells.length; i++) if (!w.cells[i] && random() < share) w.cells[i] = colour;
}

// ---------- a world on paper: kept on the device (garden-saves.js) or in a world file for a friend's device ----------
// Only the game: the board, the mosaic, the step, the friends' animals and the stickers. Never a name, a date or a place.

/** Numbers as runs: "0*40.3.1.0*5" (base 36). @param {ArrayLike<number>} values @returns {string} */
export function runs(values) {
  /** @type {string[]} */
  const out = [];
  for (let i = 0; i < values.length;) {
    let k = 1;
    while (i + k < values.length && values[i + k] === values[i]) k++;
    out.push(k > 1 ? `${values[i].toString(36)}*${k.toString(36)}` : values[i].toString(36));
    i += k;
  }
  return out.join('.');
}
/** @param {string} text @param {number} length @param {number} max @returns {number[] | null} */
export function unruns(text, length, max) {
  if (typeof text !== 'string' || !/^[0-9a-z*.]*$/.test(text)) return null;
  /** @type {number[]} */
  const out = [];
  for (const token of text ? text.split('.') : []) {
    const m = /^([0-9a-z]{1,4})(?:\*([0-9a-z]{1,5}))?$/.exec(token);
    if (!m) return null;
    const v = parseInt(m[1], 36), k = m[2] ? parseInt(m[2], 36) : 1;
    if (v > max || k < 1 || out.length + k > length) return null;
    for (let j = 0; j < k; j++) out.push(v);
  }
  return out.length === length ? out : null;
}

/** @typedef {{ pipWorld: 1, stage: number, gen: number, done: boolean, lived: number, cells: string, counts: string, players: string[], stickers: string[] }} Paper */

/** @param {World} w @returns {Paper} */
export const toPaper = (w) => ({ pipWorld: 1, stage: w.stage, gen: w.gen, done: w.done, lived: w.lived, cells: runs(w.cells), counts: runs(w.counts), players: [...w.players], stickers: [...w.stickers] });

/**
 * A world back from paper, checked piece by piece: anything that is not exactly a world gives null.
 * @param {unknown} paper @param {readonly string[]} animals the animal keys a world may name
 * @returns {World | null}
 */
export function fromPaper(paper, animals) {
  if (!paper || typeof paper !== 'object') return null;
  const p = /** @type {Record<string, unknown>} */ (paper);
  const whole = (/** @type {unknown} */ v, /** @type {number} */ max) => Number.isInteger(v) && /** @type {number} */ (v) >= 0 && /** @type {number} */ (v) <= max;
  const total = STAGES.reduce((sum, s) => sum + s.generations, 0) * 4; // empty steps start over, so a world can live a little longer
  if (p.pipWorld !== 1 || !whole(p.stage, LAST) || !whole(p.lived, 9999) || typeof p.done !== 'boolean') return null;
  const stage = /** @type {number} */ (p.stage), { size, generations } = STAGES[stage];
  // Keep the saved finish flag. A shorter step completed under the old limits stays complete.
  if (!whole(p.gen, generations) || (p.gen === generations && !p.done)) return null;
  const keys = (/** @type {unknown} */ v, /** @type {number} */ max) => Array.isArray(v) && v.length <= max && v.every((k) => typeof k === 'string' && animals.includes(k)) && new Set(v).size === v.length;
  if (!keys(p.players, MAX_PLAYERS) || !keys(p.stickers, animals.length)) return null;
  const cells = unruns(/** @type {string} */ (p.cells), size * size, MAX_PLAYERS), counts = unruns(/** @type {string} */ (p.counts), size * size, Math.max(total, /** @type {number} */ (p.lived)));
  if (!cells || !counts) return null;
  return { stage, size, cells: Uint8Array.from(cells), counts: Uint16Array.from(counts), lived: /** @type {number} */ (p.lived), gen: /** @type {number} */ (p.gen), done: p.done, players: [.../** @type {string[]} */ (p.players)], stickers: [.../** @type {string[]} */ (p.stickers)] };
}
