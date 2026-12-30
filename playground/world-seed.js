// Worlds from a code. A short code stands for one world: its ground, its lanterns and the animal it begins with. The
// same code gives everybody the same world, on every device, and what a player draws makes the rest. So a world is half
// chance and half drawing: the code says where the sea is deep, and life turns the sea into land where it has been.
//
// Lanterns give a drawing something to aim at. They stand on the new ground of every board. Life has to reach them in the
// first generations of a round, and nobody may draw inside a dashed line around them. The rules of Life stay as they are:
// ground and lanterns only watch, they never change who lives or dies.
//
// Pure: no page, no storage, no requests. Copied as it is into playground/ (scripts/shared-world.mjs).
import { PIP_CELL } from './duel.js';
import { BEEP_CELL, LAST_STEP, STEPS, WEEK_ANIMALS, dice, field, stampRows, stepAt, weekOf } from './world-rules.js';

// ---------- the code ----------
const SIGNS = '23456789CDFGHJKMNPQRTVWX'; // nothing that looks alike, and no vowels, so that no code spells a word
const LONG = 6;
/** How many worlds there are. */
export const WORLDS = SIGNS.length ** LONG;
/** A number well shaken, so that neighbours look nothing alike. @param {number} v */
const shake = (v) => { let x = Math.imul(v ^ (v >>> 15), 0x2C1B3C6D); x = Math.imul(x ^ (x >>> 12), 0x297A2D39); return (x ^ (x >>> 15)) >>> 0; };
/** The last sign belongs to the six before it, so a slip of the finger is noticed: the weights share no factor with 24.
 * @param {readonly number[]} signs */
const checkOf = (signs) => signs.reduce((sum, v, i) => sum + v * [1, 5, 7, 11, 13, 17][i], 3) % SIGNS.length;
/** @param {number} world 0 to WORLDS - 1 @returns {string} such as `4K7-M2XP` */
export function codeOf(world) {
  const signs = Array.from({ length: LONG }, (_, i) => Math.floor(world / SIGNS.length ** (LONG - 1 - i)) % SIGNS.length), all = [...signs, checkOf(signs)].map((v) => SIGNS[v]).join('');
  return `${all.slice(0, 3)}-${all.slice(3)}`;
}
/** The world of a typed code; small letters, spaces and dashes do not matter. @param {string} text @returns {number | null} null when it is not a code */
export function worldOf(text) {
  const signs = [...text.toUpperCase().replace(/[\s\-–—_]/g, '')].map((c) => SIGNS.indexOf(c));
  if (signs.length !== LONG + 1 || signs.includes(-1) || checkOf(signs.slice(0, LONG)) !== signs[LONG]) return null;
  return signs.slice(0, LONG).reduce((sum, v) => sum * SIGNS.length + v, 0);
}
/** The world everybody gets in a week. It begins with that week's animal. @param {number} week */
export const worldOfWeek = (week) => (shake(week * 7919) % Math.floor(WORLDS / 12)) * 12 + (week - 1) % 12;
/** The week whose world this is, or 0. @param {number} world @param {number} now */
export function weekWith(world, now) { for (let week = weekOf(now); week > 0; week--) if (worldOfWeek(week) === world) return week; return 0; }
/** @param {number} world */
export const animalIn = (world) => WEEK_ANIMALS[world % 12];
/** What Pip and Beep follow in a world. @param {number} world */
export const rivalIn = (world) => shake(world + 1);

/** The squares that a start does not reach by itself while the lanterns wait. @param {Uint8Array} start @returns {number[]} */
function quiet(start) {
  const alone = field(start);
  alone.run(LAMPS[0].wait);
  const seen = alone.seen();
  return [...seen.keys()].filter((i) => !seen[i]);
}
/** The 8 by 8 start of a world: its animal, looking left or right. An animal whose life would fill the whole board by
 * itself misses a few squares, other ones in every world, so that something is left to draw. @param {number} world @returns {Uint8Array} */
export function startIn(world) {
  const cells = new Uint8Array(64), { rows } = animalIn(world), seen = shake(world + 77) & 1 ? rows.map((row) => [...row].reverse().join('')) : rows;
  stampRows(cells, 8, seen, (8 - rows[0].length) >> 1, (8 - rows.length) >> 1);
  const roll = dice(shake(world + 99)), alive = [...cells.keys()].filter((i) => cells[i]);
  for (let look = 0; look < 400; look++) {
    const start = cells.slice();
    for (let k = Math.ceil(look / 40); k > 0; k--) start[alive[Math.floor(roll() * alive.length)]] = 0;
    if (quiet(start).length >= LAMPS[0].many * 2) return start;
  }
  return cells;
}

// ---------- the lanterns ----------
/** How many lanterns a board has, how near to them nobody may draw, and for how many generations a lantern waits. One can always
 * be reached: a glider needs four generations for a square, and starts just outside. */
export const LAMPS = Object.freeze([
  { many: 2, near: 0, wait: 6 }, { many: 2, near: 1, wait: 12 }, { many: 3, near: 2, wait: 24 },
  { many: 4, near: 4, wait: 64 }, { many: 6, near: 7, wait: 128 }, { many: 8, near: 12, wait: 256 },
]);
/** The same for a board, or for a round on a wide one, whose ground says how many it has room for. @param {number} step @param {number} [many] */
export const lampRule = (step, many = 10) => LAMPS[step] ?? { many, near: 8, wait: 512 };
/** How far from the edge a lantern stands at least. Its island then lies whole inside the deep ocean around the board. */
const SHELF = Object.freeze([0, 0, 0, 9, 17, 34]);
/** How far two squares lie apart on a board without edges. @param {number} a @param {number} b @param {number} n */
export const apartOn = (a, b, n) => { const x = Math.abs(a % n - b % n), y = Math.abs(Math.floor(a / n) - Math.floor(b / n)); return Math.max(Math.min(x, n - x), Math.min(y, n - y)); };
/** The squares with a lantern on a board. On the first board they stand where the start alone does not come, so that
 * something has to be drawn, and after it on the new ground, away from the old one.
 * @param {number} world @param {number} step @returns {number[]} */
export function lampsIn(world, step) {
  const n = STEPS[step].size, { many, near } = LAMPS[step], roll = dice(shake(world * 8 + step + 1)), free = step ? [] : quiet(startIn(world));
  /** @type {number[]} */
  const lamps = [];
  for (let room = n >> 1; lamps.length < many; room = Math.max(1, room - 1)) { // as far from one another as they can be
    for (let look = 0; look < 40 && lamps.length < many; look++) {
      const i = Math.floor(roll() * n * n), x = i % n, y = Math.floor(i / n), low = n / 4 - near - 1, high = n * 3 / 4 + near;
      if (step ? x >= low && x <= high && y >= low && y <= high || Math.min(x, y, n - 1 - x, n - 1 - y) < SHELF[step] : !free.includes(i)) continue;
      if (lamps.every((other) => apartOn(i, other, n) >= Math.max(room, 2 * near + 1))) lamps.push(i);
    }
  }
  return lamps;
}
/** Where the lanterns of a round on a wide board stand: near nothing that lives there, and far from one another. The practice chain
 * places them in the same way (tools/dukat-chain/mining/rounds.go). @param {Uint8Array} board @param {() => number} roll @returns {number[]} */
export function lampsAmong(board, roll) {
  const n = Math.sqrt(board.length), { many, near } = lampRule(LAMPS.length), least = 2 * near + 1, below = (/** @type {number} */ k) => Math.floor(roll() * k);
  const empty = (/** @type {number} */ i) => {
    for (let y = -near; y <= near; y++) for (let x = -near; x <= near; x++) if (board[((Math.floor(i / n) + y + n) % n) * n + (i % n + x + n) % n]) return false;
    return true;
  };
  /** @type {number[]} */
  const lamps = [];
  for (let room = n / 2; lamps.length < many && room >= least; room--) for (let looks = room === least ? 4000 : 40; looks > 0 && lamps.length < many; looks--) {
    const i = below(n * n);
    if (empty(i) && lamps.every((one) => apartOn(i, one, n) >= room)) lamps.push(i);
  }
  return lamps;
}
/** 1 for every square inside the dashed lines, where nobody may draw. @param {number} world @param {number} step @param {readonly number[]} [lamps] @returns {Uint8Array} */
export function closedIn(world, step, lamps = lampsIn(world, step)) {
  const n = stepAt(step).size, { near } = lampRule(step), closed = new Uint8Array(n * n);
  for (const i of lamps) for (let y = -near; y <= near; y++) for (let x = -near; x <= near; x++) closed[((Math.floor(i / n) + y + n) % n) * n + (i % n + x + n) % n] = 1;
  return closed;
}

// ---------- the stars ----------
export const STARS = 3; // of a round
/** How many squares may be used for the star of a saving hand. @param {number} step */
export const thriftOf = (step) => (step ? Math.floor(stepAt(step).ink * 2 / 3) : STEPS[0].ink - 6);
/** The three stars of a round: won, every lantern lit, squares saved. @param {number} step @param {boolean} won @param {number} lit @param {number} used @param {number} [many] how many lanterns there were @returns {[boolean, boolean, boolean]} */
export const starsOf = (step, won, lit, used, many = lampRule(step).many) => [won, lit === many, won && used <= thriftOf(step)];

// ---------- the game, written down ----------
/** Squares as the practice chain reads them: two bytes each, or three on a board wider than 256, in rising order, as base64. The
 * chain plays the whole game again from these (tools/dukat-chain/mining/lantern.go), and a test compares it with this one.
 * @param {readonly number[]} squares @param {number} [step] */
export const squaresAsText = (squares, step = 0) => btoa([...squares].sort((a, b) => a - b).map((i) => (step > LAST_STEP ? String.fromCharCode(i >> 16) : '') + String.fromCharCode((i >> 8) & 255, i & 255)).join(''));
/** The squares again. @param {string | null | undefined} text @param {number} [step] @returns {number[]} */
export const squaresFrom = (text, step = 0) => {
  const bytes = atob(text || ''), each = step > LAST_STEP ? 3 : 2;
  return Array.from({ length: bytes.length / each }, (_, i) => [...bytes.slice(each * i, each * i + each)].reduce((sum, c) => sum << 8 | c.charCodeAt(0), 0));
};
/** A finished game of six boards, or null while it is not finished. A world that went on past them keeps only its later
 * rounds, so it is written down before. @param {{ world: number, past: readonly { drawn: number[], added: number[] }[], wide?: object | null }} state */
export const gameAsText = ({ world, past, wide }) => (wide || past.length < STEPS.length ? null : { number: world, drawings: past.map(({ drawn, added }) => ({ drawn: squaresAsText(drawn), added: squaresAsText(added) })) });

// ---------- the ground ----------
// It is as wide as the last board, and every smaller board lies in its middle. Life leaves a mark for each half of a
// round in which it touched a square. The marks raise the ground, and the sea there becomes land.
export const GROUND = STEPS[STEPS.length - 1].size;
export const [DEEP, SEA, SAND, GRASS, WOOD, ROCK, SNOW] = [0, 1, 2, 3, 4, 5, 6];
const SHORE = 200, DRY = 0.2; // a fifth of every world is dry before anybody draws
/** How much hills of each size count. Only sums, products and divisions make the ground: every browser works those out
 * alike, to the last digit, which is not sure for powers and roots. @type {Record<number, number>} */
const WEIGHTS = { 2: 1.75, 4: 3, 8: 5.25, 16: 9.25, 32: 16, 64: 28 };
/** Hills of several sizes, one on the other. @param {number} world @param {readonly number[]} sizes @returns {Float64Array} */
function hills(world, sizes) {
  const out = new Float64Array(GROUND * GROUND), ease = (/** @type {number} */ t) => t * t * (3 - 2 * t);
  for (const size of sizes) {
    const roll = dice(shake(world * 64 + size)), wide = GROUND / size + 1, at = Float64Array.from({ length: wide * wide }, roll), weight = WEIGHTS[size];
    for (let i = 0; i < out.length; i++) {
      const x = (i % GROUND) / size, y = Math.floor(i / GROUND) / size, cx = Math.floor(x), cy = Math.floor(y), tx = ease(x - cx), ty = ease(y - cy), k = cy * wide + cx;
      out[i] += weight * ((at[k] * (1 - tx) + at[k + 1] * tx) * (1 - ty) + (at[k + wide] * (1 - tx) + at[k + wide + 1] * tx) * ty);
    }
  }
  return out;
}
/** How high the ground of a world lies before anybody draws, 0 to 255, and where woods like to grow. Heights are handed
 * out by rank, so that no code gives a world of nothing but sea or nothing but land.
 * @param {number} world @returns {{ high: Uint8Array, woods: Uint8Array }} */
export function groundIn(world) {
  const rough = hills(world, [64, 32, 16, 8, 4, 2]), high = new Uint8Array(rough.length), half = GROUND / 2;
  for (let i = 0; i < rough.length; i++) { // sea at the edges
    const out = Math.max(Math.abs(i % GROUND + 0.5 - half), Math.abs(Math.floor(i / GROUND) + 0.5 - half)) / half, cube = out * out * out;
    rough[i] -= 34 * cube * cube;
  }
  // The first boards lie in the middle. It begins as shallow sea with a little coast, so that the first life already makes land.
  let middling = 0;
  for (let i = 0; i < 576; i++) middling += rough[onGround(i, 24)] / 576;
  const shallow = [...rough].sort((a, b) => a - b)[Math.floor(rough.length * 0.68)];
  for (let i = 0; i < rough.length; i++) { const x = i % GROUND + 0.5 - half, y = Math.floor(i / GROUND) + 0.5 - half, near = 1 + (x * x + y * y) / 2000; rough[i] += (shallow - middling) / (near * near); }
  const order = Uint32Array.from(rough, (_, i) => i).sort((a, b) => rough[a] - rough[b] || a - b), sea = Math.floor(order.length * (1 - DRY));
  order.forEach((i, rank) => { high[i] = rank < sea ? Math.floor(rank / sea * SHORE) : SHORE + Math.floor((rank - sea) / (order.length - sea) * (256 - SHORE)); });
  const wet = hills(world + 1, [32, 16, 8, 4]), middle = [...wet].sort((a, b) => a - b)[wet.length >> 1];
  return { high, woods: Uint8Array.from(wet, (v) => (v > middle ? 1 : 0)) };
}
/** Where a square of a board lies on the ground. On 512 by 512 squares, each square of the ground is four of them. @param {number} i @param {number} n the board's width */
export const onGround = (i, n) => {
  const x = i % n, y = Math.floor(i / n), each = n / GROUND, off = (GROUND - n) / 2;
  return each > 1 ? Math.floor(y / each) * GROUND + Math.floor(x / each) : (y + off) * GROUND + x + off;
};
/** Life was on these squares for half a round. @param {Uint8Array} marks changed in place @param {Uint8Array} seen 1 for each square of a board where it was */
export function leaveMarks(marks, seen) {
  const n = Math.sqrt(seen.length);
  for (let i = 0; i < seen.length; i++) if (seen[i]) { const k = onGround(i, n); marks[k] = Math.min(255, marks[k] + 1); }
}
/** A lantern that is lit lifts an island around itself. @param {Uint8Array} marks changed in place @param {number} lamp its square @param {number} step */
export function liftIsland(marks, lamp, step) {
  const { size: n } = stepAt(step), wide = Math.ceil((lampRule(step).near + 1) / Math.max(1, n / GROUND)), k = onGround(lamp, n), x0 = k % GROUND, y0 = Math.floor(k / GROUND);
  for (let y = Math.max(0, y0 - wide); y <= Math.min(GROUND - 1, y0 + wide); y++) for (let x = Math.max(0, x0 - wide); x <= Math.min(GROUND - 1, x0 + wide); x++) {
    if ((x - x0) * (x - x0) + (y - y0) * (y - y0) <= wide * (wide + 1)) marks[y * GROUND + x] = Math.min(255, marks[y * GROUND + x] + 12);
  }
}
/** How high the ground may lie so near to the edge of a board. Deep ocean lies all around it, so no land is cut off, and
 * only a ship comes to the next world. The ground's own hills bend the coast. @param {Uint8Array} high @param {number} k @param {number} n the board's width */
function shelfAt(high, k, n) {
  const off = (GROUND - n) / 2, x = k % GROUND - off, y = Math.floor(k / GROUND) - off;
  return Math.max(0, Math.floor(Math.min(x, y, n - 1 - x, n - 1 - y) * GROUND / n) * 10 + (high[k] >> 2) - 20);
}
/** How high a square of the ground lies with the marks on it. Those around count too, so that a path of life has a coast.
 * @param {Uint8Array} high @param {Uint8Array} marks @param {number} k @param {number} n the width of the board that is seen. Those under 64 are too small for an ocean */
function heightAt(high, marks, k, n) {
  const x = k % GROUND, y = Math.floor(k / GROUND);
  let all = 0;
  for (let v = Math.max(0, y - 1); v <= Math.min(GROUND - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(GROUND - 1, x + 1); u++) all += marks[v * GROUND + u];
  return n < 64 ? high[k] + all * 2 : Math.min(high[k] + all * 2, shelfAt(high, k, n));
}
/** The whole ground as heights of a planet map (planet-map.js), where the sea ends at 74. Every lantern of the last
 * board is dry ground there, also one that nobody lit. Those that the player's side lit are mountains already. The chain
 * works out the same (tools/dukat-chain/mining/shape.go), so everything is a whole number.
 * @param {{ high: Uint8Array }} ground @param {Uint8Array} marks @param {readonly number[]} lamps @returns {Uint8Array} */
export function planetHeights({ high }, marks, lamps) {
  const out = Uint8Array.from(high, (_, k) => {
    const h = heightAt(high, marks, k, GROUND);
    return Math.floor(h < 120 ? h / 3 : h < SHORE ? 40 + (h - 120) * 42 / 100 : h < 310 ? 78 + (h - SHORE) * 4 / 5 : Math.min(250, 166 + (h - 310) * 3 / 5));
  });
  for (const lamp of lamps) for (let k = 0; k < out.length; k++) {
    const x = k % GROUND - lamp % GROUND, y = Math.floor(k / GROUND) - Math.floor(lamp / GROUND), far = x * x + y * y;
    if (far < 14 * 14) out[k] = Math.max(out[k], 128 - Math.floor(Math.sqrt(16 * far)));
  }
  return out;
}
/** How many lands a planet has each way. Each comes from FINE by FINE squares of the ground. */
const LANDS = 64, FINE = GROUND / LANDS;
/** An empty count of whose life has been on each land: the player's, Pip's and Beep's. @returns {number[]} */
export const nobodysLand = () => Array(3 * LANDS * LANDS).fill(0);
const landOn = (/** @type {number} */ k) => Math.floor(k / GROUND / FINE) * LANDS + Math.floor((k % GROUND) / FINE);
const sideOf = (/** @type {number} */ cell) => (cell === PIP_CELL ? 1 : cell === BEEP_CELL ? 2 : 0);
/** Counts what lives on a board at the end of a half. @param {number[]} held changed in place @param {Uint8Array} board */
export function holdLand(held, board) {
  const n = Math.sqrt(board.length);
  for (let i = 0; i < board.length; i++) if (board[i]) held[sideOf(board[i]) * LANDS * LANDS + landOn(onGround(i, n))]++;
}
/** Counts the lanterns at the end of a round. @param {number[]} held changed in place @param {readonly number[]} lamps @param {readonly number[]} lit who lit each @param {number} n the board's width */
export function holdLamps(held, lamps, lit, n) {
  lamps.forEach((lamp, k) => { if (lit[k]) held[sideOf(lit[k]) * LANDS * LANDS + landOn(onGround(lamp, n))] += 12; });
}
/** Who holds each land: 0 nobody, 1 the player, 2 Pip and 3 Beep. It decides what grows there on the planet. Life nearby counts, and the nearest most.
 * The chain works out the same (tools/dukat-chain/mining/holders.go). @param {readonly number[]} held @returns {Uint8Array} */
export function holdersOf(held) {
  const out = new Uint8Array(LANDS * LANDS), reach = 8;
  for (let i = 0; i < out.length; i++) {
    const x = i % LANDS, y = Math.floor(i / LANDS), felt = [0, 0, 0];
    for (let v = Math.max(0, y - reach + 1); v <= Math.min(LANDS - 1, y + reach - 1); v++) for (let u = Math.max(0, x - reach + 1); u <= Math.min(LANDS - 1, x + reach - 1); u++) {
      const near = (reach - Math.max(Math.abs(x - u), Math.abs(y - v))) ** 3;
      for (let side = 0; side < 3; side++) felt[side] += held[(side * LANDS + v) * LANDS + u] * near;
    }
    const most = Math.max(...felt);
    if (most) out[i] = felt.indexOf(most) + 1;
  }
  return out;
}
/** What the ground is made of in the middle `n` squares. @param {{ high: Uint8Array, woods: Uint8Array }} ground @param {Uint8Array} marks @param {number} n @returns {Uint8Array} */
export function kindsOf({ high, woods }, marks, n) {
  const out = new Uint8Array(n * n);
  for (let i = 0; i < out.length; i++) {
    const k = onGround(i, n), h = heightAt(high, marks, k, Math.min(n, GROUND));
    out[i] = h < 120 ? DEEP : h < SHORE ? SEA : h < SHORE + 14 ? SAND : h < 310 ? (woods[k] ? WOOD : GRASS) : h < 370 ? ROCK : SNOW;
  }
  return out;
}
/** How much of it is dry, in percent. @param {Uint8Array} kinds */
export const landShare = (kinds) => Math.round(kinds.reduce((sum, v) => sum + (v >= SAND ? 1 : 0), 0) / kinds.length * 100);
