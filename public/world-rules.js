// The rules of the one shared world. Every age plays by them, on the game's site, in Pip's garden and in his workshop.
//
// A new world begins every Monday (UTC) with one of the twelve animals. Everybody gets the same start, worked out from
// the calendar, so nothing has to be fetched or sent. A world has six steps, each twice as wide as the one before. The
// first three are the drawings and the match against Pip (duel.js). From then on a grown world must still be changing
// after nine times as many generations as the world lived in the step before: 3 × 3, as on the practice chain
// (docs/LIFE-MINING.md there). The growing rules follow tools/dukat-chain/mining/life.go number for number, so a
// board that lasts here lasts there. Pure: no page, no storage, no requests.
//
// Copied as it is into playground/ (scripts/shared-world.mjs).
/** @typedef {{ key: string, name: string, gens: number, size: number }} Step */
/** @type {readonly Step[]} the generations are the most a world can live in that step */
export const STEPS = Object.freeze([
  { key: 'seed', name: 'Seed', size: 8, gens: 6 }, { key: 'patch', name: 'Patch', size: 16, gens: 12 },
  { key: 'meadow', name: 'Meadow', size: 32, gens: 24 }, { key: 'island', name: 'Island', size: 64, gens: 216 },
  { key: 'continent', name: 'Continent', size: 128, gens: 1944 }, { key: 'planet', name: 'Planet', size: 256, gens: 17496 },
]);
export const MATCH_STEP = 2, LAST_STEP = STEPS.length - 1;
export const LONGER = 9; // a grown world lives nine times longer: three times the generations, three times over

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

// ---------- growing: a number stands for two drawings ----------
/**
 * What a number is tried against. `board` is the old world as it ended, half as wide as `size`.
 * @typedef {{ chain: string, world: string, head: string, solver: string, size: number, target: number, board: Uint8Array }} Puzzle
 */
/** The puzzle of a week's world, the same for everybody whose world ended alike. @param {number} week @param {number} step @param {number} lived @param {Uint8Array} board @returns {Puzzle} */
export const weekPuzzle = (week, step, lived, board) => ({ chain: 'one-world', world: `world-${week}`, head: String(step), solver: 'pip', size: STEPS[step].size, target: LONGER * lived, board });

const K = new Uint32Array(64), H0 = new Uint32Array(8);
{ // SHA-256's constants: the first 32 bits after the point of the roots of the first primes
  const point = (/** @type {number} */ x) => ((x - Math.floor(x)) * 4294967296) >>> 0;
  for (let n = 2, i = 0; i < 64; n++) {
    let prime = true;
    for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
    if (!prime) continue;
    if (i < 8) H0[i] = point(Math.sqrt(n));
    K[i++] = point(Math.cbrt(n));
  }
}
/** SHA-256 without waiting: the browser's own answers only later, and a bag of seeds needs hundreds. @param {Uint8Array} bytes @returns {Uint8Array} */
export function sha256(bytes) {
  const total = ((bytes.length + 72) >> 6) << 6, m = new Uint8Array(total), view = new DataView(m.buffer);
  m.set(bytes); m[bytes.length] = 128;
  view.setUint32(total - 4, bytes.length * 8);
  const h = Uint32Array.from(H0), w = new Uint32Array(64);
  const turn = (/** @type {number} */ x, /** @type {number} */ k) => (x >>> k) | (x << (32 - k));
  for (let o = 0; o < total; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2];
      w[i] = w[i - 16] + (turn(a, 7) ^ turn(a, 18) ^ (a >>> 3)) + w[i - 7] + (turn(b, 17) ^ turn(b, 19) ^ (b >>> 10));
    }
    let [a, b, c, d, e, f, g, q] = h;
    for (let i = 0; i < 64; i++) {
      const t = (q + (turn(e, 6) ^ turn(e, 11) ^ turn(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const u = ((turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      q = g; g = f; f = e; e = (d + t) | 0; d = c; c = b; b = a; a = (t + u) | 0;
    }
    [a, b, c, d, e, f, g, q].forEach((x, i) => { h[i] += x; });
  }
  const out = new Uint8Array(32), answer = new DataView(out.buffer);
  h.forEach((x, i) => answer.setUint32(i * 4, x));
  return out;
}

/** The two drawings a number stands for: small (a quarter as wide as the board) and big (half as wide). @param {Puzzle} p @param {number} number */
export function drawingsOf(p, number) {
  const seed = sha256(new TextEncoder().encode(`pip-mining/1\n${p.chain}\n${p.world}\n${p.head}\n${p.solver}\n${number}`));
  /** @param {string} name @param {number} size */
  const draw = (name, size) => {
    const cells = new Uint8Array(size * size), message = new Uint8Array(37), view = new DataView(message.buffer);
    message.set(seed); message[32] = name.charCodeAt(0);
    let chunk = seed;
    for (let i = 0; i < cells.length; i++) {
      if (i % 32 === 0) { view.setUint32(33, i / 32); chunk = sha256(message); }
      cells[i] = chunk[i % 32] < 96 ? 1 : 0; // three squares in eight are alive
    }
    return cells;
  };
  return { small: draw('s', p.size / 4), big: draw('b', p.size / 2) };
}

/** The old world in the top left quarter of the bigger board, before any seeds. @param {Puzzle} p @returns {Uint8Array} */
export function oldWorld({ size, board }) {
  const g = new Uint8Array(size * size), half = size / 2;
  for (let y = 0; y < half; y++) g.set(board.subarray(y * half, (y + 1) * half), y * size);
  return g;
}
/** The next board, laid out as in life.js: the small drawing top right, the big one bottom right. @param {Puzzle} p @param {number} number @param {number} [color] @returns {Uint8Array} */
export function grownBoard(p, number, color = 1) {
  const { small, big } = drawingsOf(p, number), n = p.size, half = n / 2, s = n / 4, g = oldWorld(p);
  for (let i = 0; i < half * half; i++) if (big[i]) g[(half + Math.floor(i / half)) * n + half + i % half] = color;
  for (let i = 0; i < s * s; i++) if (small[i]) g[(s / 2 + Math.floor(i / s)) * n + half + s / 2 + i % s] = color;
  return g;
}

/** 32 squares in one number. @param {Uint8Array} g */
function pack(g) {
  const out = new Uint32Array(g.length / 32);
  for (let i = 0; i < g.length; i++) if (g[i]) out[i >> 5] |= 1 << (i & 31);
  return out;
}
/** @param {Uint32Array} bits @param {number} color @returns {Uint8Array} */
const unpack = (bits, color) => Uint8Array.from({ length: bits.length * 32 }, (_, i) => ((bits[i >> 5] >>> (i & 31)) & 1 ? color : 0));
/** One generation, 32 squares at a time. @param {Uint32Array} a @param {Uint32Array} out @param {number} n */
function bitStep(a, out, n) {
  const w = n / 32;
  for (let y = 0; y < n; y++) {
    const up = ((y + n - 1) % n) * w, here = y * w, down = ((y + 1) % n) * w;
    for (let x = 0; x < w; x++) {
      const l = x ? x - 1 : w - 1, r = x === w - 1 ? 0 : x + 1, u = a[up + x], m = a[here + x], d = a[down + x];
      const ul = u << 1 | a[up + l] >>> 31, ur = u >>> 1 | a[up + r] << 31, ml = m << 1 | a[here + l] >>> 31, mr = m >>> 1 | a[here + r] << 31;
      const dl = d << 1 | a[down + l] >>> 31, dr = d >>> 1 | a[down + r] << 31;
      const s1 = ul ^ u ^ ur, c1 = ul & u | ur & (ul ^ u), s2 = dl ^ d ^ dr, c2 = dl & d | dr & (dl ^ d), s3 = ml ^ mr, c3 = ml & mr;
      const carry = s1 & s2 | s3 & (s1 ^ s2);
      out[here + x] = (c1 ^ c2 ^ c3 ^ carry) & ~(c1 & c2 | c3 & carry) & ((s1 ^ s2 ^ s3) | m);
    }
  }
}
/** Is a square left that follows no rhythm? What only repeats, stands still or glides round counts as settled. Overwrites both boards. @param {Uint32Array} now @param {Uint32Array} next @param {number} n */
function developing(now, next, n) {
  const words = now.length, compared = 2 * n, length = 12 * n, history = new Uint32Array(words * length);
  for (let t = 0; t < length; t++) {
    for (let i = 0; i < words; i++) history[i * length + t] = now[i];
    bitStep(now, next, n);
    [now, next] = [next, now];
  }
  const lags = [...Array.from({ length: 60 }, (_, k) => k + 1), ...Array.from({ length: 10 }, (_, k) => (k + 1) * n)];
  for (let i = 0; i < words; i++) {
    const o = i * length;
    let wild = -1;
    for (const lag of lags) {
      let same = wild;
      for (let t = 0; t < compared && same; t++) same &= ~(history[o + t] ^ history[o + t + lag]);
      wild &= ~same;
      if (!wild) break;
    }
    if (wild) return true;
  }
  return false;
}
/** One try: does this number keep the bigger board changing until the target? `end` is the board then. @param {Puzzle} p @param {number} number @returns {{ ok: boolean, end: Uint8Array }} */
export function tryNumber(p, number) {
  const n = p.size, start = pack(grownBoard(p, number)), before = new Uint32Array(start.length);
  let now = start, next = new Uint32Array(start.length);
  for (let t = 1; t <= p.target; t++) {
    bitStep(now, next, n);
    [now, next] = [next, now];
    if (t % (12 * n) === 0) { // a board that came back to itself will never change again
      if (now.every((v, i) => v === before[i])) return { ok: false, end: unpack(now, 1) };
      before.set(now);
    }
  }
  const end = unpack(now, 1);
  return { ok: developing(now, next, n), end };
}
