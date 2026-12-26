// The buildings of the city, cube by cube. The front of a building looks at y = deep, its gable at x = wide.
import { ACROSS, STONES } from './mosaic.js';
import { Blocks, luck, mixed } from './blocks.js';

export const FINE = 9; // fine squares along a plot
const LIME = mixed('#FBF6EA', '#F6EFDF', '#FFFBF2', '#F3EBD9'), STRAW = mixed('#D9B25C', '#C99E48', '#E3C06C', '#BD9140', '#D3A852');
const LOG = (x, y, z) => (z % 3 === 2 ? '#6B4526' : ['#94643A', '#A06E41', '#8A5C34'][Math.floor(luck(x >> 3, z, y) * 3)]);
const SHINGLE = mixed('#7B6A58', '#6C5C4C', '#877562', '#75614E'), ROCK = mixed('#B9B0A0', '#A79D8C', '#C7BFB0', '#9C9281', '#AFA594');
const WOOD = mixed('#8A5C34', '#7A4F2B', '#96683E'), PALE = mixed('#C99A62', '#BE8E55', '#D3A56E');
export const GRASS = mixed('#7FB04F', '#86B856', '#78A849', '#8DBE5C', '#82B352', '#73A346'), CLAY = mixed('#D2B482', '#C8A975', '#DABD8C', '#CDAE7B');
const LEAF = mixed('#5E9A41', '#4F8A38', '#6CA94A', '#7AB755'), BLUE = '#2C62B4', DEEP = '#1F4A8E', RED = '#C8352F', GOLD = '#F0B63A', GREEN = '#3F8F4B';

export function tree(m, x, y, z, tall = 9, r = 5, leaf = LEAF, fruit) {
  m.box(x, y, z, 2, 2, tall, '#6B4A2C');
  for (const [a, b, c, d] of [[0, 0, 0, 0], [-r + 2, 1, -2, 1], [r - 2, -1, -1, 1], [1, r - 2, -2, 1], [0, -r + 2, 1, 1]]) m.ball(x + a, y + b, z + tall + r - 1 + c, r - d, leaf);
  if (fruit) for (let k = 0; k < 26; k++) { const a = luck(k, 1, x) * 6.28, h = Math.floor(luck(k, 2, y) * r * 1.6) - r / 2 | 0; const u = Math.round(x + Math.cos(a) * r), v = Math.round(y + Math.sin(a) * r); if (m.has(u, v, z + tall + r + h - 1)) m.set(u, v, z + tall + r + h - 1, fruit); }
}
function fence(m, x, y, long, along = 'x', gap = -9) {
  for (let k = 0; k < long; k++) { if (k >= gap && k < gap + 5) continue; const [u, v] = along === 'x' ? [x + k, y] : [x, y + k]; m.set(u, v, 2, PALE); if (k % 2 === 0) m.box(u, v, 0, 1, 1, 4 + (k % 4 === 0), PALE); }
}
/** A steep roof with its ridge along x. */
function roof(m, x, y, z, w, d, c, { over = 1, steep = 1, gable = LOG, ridge = '#A97E38', horns = true } = {}) {
  const half = Math.ceil(d / 2 + over);
  for (let k = 0; k < half; k++) for (let h = 0; h < steep; h++) {
    const at = z + k * steep + h, a = y - over + k, b = y + d - 1 + over - k;
    if (a > b) break;
    for (let u = x - over; u < x + w + over; u++) { m.set(u, a, at, c); m.set(u, b, at, c); if (steep === 1 && a < b) { m.set(u, a, at - 1, c); m.set(u, b, at - 1, c); } }
    for (let v = a + 1; v < b; v++) if (v >= y && v < y + d) { m.set(x, v, at, gable); m.set(x + w - 1, v, at, gable); }
  }
  const top = z + (half - 1) * steep + steep;
  const mid = y + Math.floor(d / 2);
  for (let u = x - over; u < x + w + over; u++) { m.set(u, mid, top - 1, ridge); if (d % 2 === 0) m.set(u, mid - 1, top - 1, ridge); if (u % 3 === 0) { m.set(u, mid + 1, top - 1, ridge); m.set(u, mid - 1 - (d % 2 === 0), top - 1, ridge); } }
  if (horns) for (const u of [x - over, x + w - 1 + over]) for (const [e, h] of [[-1, 0], [1, 0], [-2, 1], [2, 1], [-2, 2], [2, 2]]) m.set(u, mid + e, top + h, '#7A4F2B');
  return top;
}
function window_(m, x, y, z, ink) { // two panes, a painted frame and flowers under it
  m.box(x - 1, y, z - 1, 5, 1, 6, ink); m.box(x, y, z, 3, 1, 4, '#26364D'); m.box(x + 1, y, z, 1, 1, 4, '#F7EBD2'); m.box(x, y, z + 2, 3, 1, 1, '#F7EBD2');
  m.set(x + 1, y, z + 5, RED); m.set(x, y, z + 5, GREEN); m.set(x + 2, y, z + 5, GREEN);
  m.box(x, y + 1, z - 1, 3, 1, 1, '#8A5C34'); for (let k = 0; k < 3; k++) m.set(x + k, y + 1, z, [RED, GREEN, GOLD][k]);
}
/** A home, 3 by 3 plots. `state` follows the neighbours: lone, thrives or crowded. `some` makes each one its own. */
export function home(state = 'thrives', some = 0) {
  const m = new Blocks(27, 27, 46), ink = [BLUE, '#B4412F', BLUE, '#3B7F57'][some % 4], base = [BLUE, '#B4412F', DEEP, '#3B7F57'][some % 4];
  if (state === 'lone') { // a sunken hut with a roof of turf
    roof(m, 5, 7, 1, 16, 13, GRASS, { ridge: '#8A5C34', gable: LOG });
    m.box(20, 11, 0, 2, 5, 6, '#4A2F1B'); m.box(21, 12, 0, 1, 3, 5, '#24160E'); for (let k = 0; k < 9; k++) m.set(5 + luck(k, some) * 15 | 0, 19, 2, [RED, GOLD, '#FFFFFF'][k % 3]);
    m.box(4, 22, 0, 6, 3, 3, PALE); return m;
  }
  const log = some % 4 === 3, w = 19, d = 12, x = 3, y = 6, h = 11;
  m.box(x, y, 0, w, d, h, log ? LOG : LIME); m.box(x, y, 0, w, d, 2, log ? ROCK : base); if (!log) for (let u = 0; u < w; u += 2) { m.set(x + u, y + d - 1, 2, base); if (u < d) m.set(x + w - 1, y + u, 2, base); }
  if (!log) for (let u = 1; u < w; u += 3) { m.set(x + u, y + d - 1, h - 1, ink); m.set(x + u + 1, y + d - 1, h - 1, [RED, GOLD, GREEN][(u + some) % 3]); }
  const f = y + d, door = x + 7;
  window_(m, x + 2, f - 1, 4, ink); window_(m, x + 14, f - 1, 4, ink);
  // the painted porch
  m.box(door - 1, f, 0, 7, 3, 10, log ? PALE : LIME); m.box(door - 1, f, 0, 7, 3, 1, base);
  for (const [a, b] of [[0, 8], [1, 9]]) m.box(door + a, f + 2, 0, 5 - 2 * a, 1, b, null);
  m.box(door, f, 0, 5, 2, 8, null); m.box(door + 1, f - 1, 0, 3, 1, 7, '#6B3F22'); m.set(door + 3, f - 1, 3, GOLD);
  for (let k = 1; k < 9; k++) { m.set(door - 1, f + 2, k, k % 2 ? ink : [RED, GOLD, GREEN][k % 3]); m.set(door + 5, f + 2, k, k % 2 ? ink : [RED, GOLD, GREEN][k % 3]); }
  for (let k = -1; k < 6; k++) m.set(door + k, f + 2, 9, [ink, RED, GREEN, GOLD, GREEN, RED, ink][k + 1]);
  for (const v of [y + 3, y + 8]) { m.box(x + w - 1, v - 1, 4, 1, 4, 5, ink); m.box(x + w - 1, v, 4, 1, 2, 4, '#26364D'); }
  const top = roof(m, x, y, h, w, d, some % 3 === 2 ? SHINGLE : STRAW, { over: 2, gable: (u, v, z) => (v % 3 === 0 ? '#7A4F2B' : PALE(u, v >> 1, 0)), ridge: some % 3 === 2 ? '#4E4236' : '#A97E38' });
  roof(m, door - 1, f - 3, 9, 7, 0, STRAW, { over: 0, horns: false });
  for (let k = 0; k < 4; k++) m.box(door - 1 + k, f - 4, 10 + k, 7 - 2 * k, 7, 1, some % 3 === 2 ? SHINGLE : STRAW); // the porch has its own small roof
  m.set(x + w - 1, y + 5, top - 5, GOLD); m.set(x + w - 1, y + 6, top - 5, GOLD); // a small sun on the gable
  m.box(x + 4, y + 2, top - 7, 3, 3, 9, ROCK);
  fence(m, 0, 26, 27, 'x', 10); fence(m, 26, 0, 27, 'y');
  if (state === 'crowded') { m.box(1, 19, 0, 7, 6, 8, LOG); roof(m, 1, 19, 8, 7, 6, STRAW, { over: 1, horns: false }); return m; }
  const what = some % 4;
  if (what % 2 === 0) tree(m, 22, 22, 0, 7, 3, LEAF, what ? '#7C4FA0' : RED); else for (let k = 0; k < 3; k++) { m.box(18 + k * 3, 22, 0, 2, 2, 3, ['#E9C46A', '#D98E4A', '#8FB9D8'][k]); m.box(18 + k * 3, 22, 3, 2, 2, 1, '#8A5C34'); } // plums, apples or hives
  for (let k = 0; k < 16; k++) m.set(1 + luck(k, 4, some) * 9 | 0, 21 + luck(k, 5, some) * 4 | 0, 0, [RED, GOLD, '#FFFFFF', '#E37FB0', GREEN][k % 5]);
  m.box(1, 7, 0, 2, 7, 5, (u, v, z) => ((v + z) % 2 ? '#D9B080' : '#9A6A3C')); // firewood
  return m;
}
/** A well with a sweep, 2 by 2 plots. */
export function well() {
  const m = new Blocks(18, 18, 26);
  for (let k = 0; k < 40; k++) m.set(luck(k, 1) * 18 | 0, luck(k, 2) * 18 | 0, 0, ROCK);
  for (let z = 0; z < 5; z++) m.disc(6, 11, z, 4, z < 4 ? ROCK : '#C9C0B0'); m.disc(6, 11, 4, 2, '#3F86B5');
  m.box(13, 4, 0, 2, 2, 17, WOOD); for (let k = -5; k < 12; k++) m.box(13 - Math.round(k * 0.6), 4 + Math.round(k * 0.6), 16 + Math.round(k * 0.6), 1, 1, 1, '#7A4F2B');
  m.box(15, 1, 11, 3, 3, 3, ROCK); for (let z = 8; z < 22; z++) m.set(7, 11, z, '#4A3322'); m.box(6, 10, 5, 3, 3, 3, PALE);
  return m;
}
export function orchard() { const m = new Blocks(18, 18, 26); m.box(0, 0, 0, 18, 18, 1, GRASS); tree(m, 5, 5, 0, 7, 3, LEAF, RED); tree(m, 12, 12, 0, 6, 3, LEAF, '#7C4FA0'); for (let k = 0; k < 3; k++) { m.box(1 + k * 3, 14, 0, 2, 2, 3, ['#E9C46A', '#D98E4A', '#8FB9D8'][k]); m.box(1 + k * 3, 14, 3, 2, 2, 1, '#8A5C34'); } return m; }

/** The great temple, 10 by 10 plots: an earthen terrace faced with stone, a ring of carved posts and a hall with three roofs. */
export function temple() {
  const m = new Blocks(90, 90, 96);
  for (let y = 2; y < 88; y++) for (let x = 2; x < 88; x++) if ((x > 7 || y > 7) && Math.min(x, 89 - x) + Math.min(y, 89 - y) > 12) m.box(x, y, 0, 1, 1, 5, ROCK);
  for (let y = 5; y < 85; y++) for (let x = 5; x < 85; x++) if (Math.min(x, 89 - x) + Math.min(y, 89 - y) > 17) m.set(x, y, 4, Math.abs(x - 44) < 5 && y > 60 ? CLAY : GRASS);
  for (let k = 0; k < 5; k++) { m.box(37, 85 + k, 0, 15, 1, 5 - k, ROCK); m.box(37, 85 + k, 5 - k, 15, 1, 5, null); }
  const post = (x, y, h) => { m.box(x, y, 5, 2, 2, h, WOOD); for (let z = 8; z < 4 + h; z += 3) m.box(x, y, z, 2, 2, 1, PALE); m.box(x, y, 4 + h, 2, 2, 1, GOLD); };
  for (let k = 0; k < 7; k++) { for (const e of [8, 80]) post(e, 16 + k * 9, 9); if (k !== 3) post(17 + k * 9, 80, 9); }
  // the hall
  const x = 21, y = 16, w = 48, d = 40;
  m.box(x - 2, y - 2, 5, w + 4, d + 4, 3, ROCK); m.box(x, y, 8, w, d, 17, LOG);
  for (let u = 0; u < w; u += 6) m.box(x + u, y + d, 8, 2, 1, 17, PALE); for (let v = 0; v < d; v += 6) m.box(x + w, y + v, 8, 1, 2, 17, PALE);
  for (let u = 0; u < w; u++) for (const [z, c] of [[21, RED], [22, u % 4 < 2 ? GOLD : BLUE], [23, RED]]) m.set(x + u, y + d, z, c); for (let v = 0; v < d; v++) for (const [z, c] of [[21, RED], [22, v % 4 < 2 ? GOLD : BLUE], [23, RED]]) m.set(x + w, y + v, z, c);
  for (let u = 3; u < w - 3; u += 6) if (Math.abs(u - 22) > 6) { m.box(x + u, y + d, 13, 2, 1, 5, '#24160E'); m.set(x + u, y + d, 18, GOLD); }
  m.box(x + 17, y + d, 8, 14, 5, 14, LOG); m.box(x + 19, y + d + 1, 8, 10, 4, 12, '#24160E'); m.box(x + 21, y + d + 2, 8, 6, 3, 9, '#5A3820'); m.box(x + 24, y + d + 4, 8, 1, 1, 9, '#24160E');
  for (let k = 0; k < 8; k++) m.box(x + 16 + k, y + d - 1, 22 + k, 16 - 2 * k, 7, 1, SHINGLE);
  const skirt = (a, b, c, e, z, steps) => { for (let k = 0; k < steps; k++) { for (let v = b - 3 + k; v < b + e + 3 - k; v++) for (let u = a - 3 + k; u < a + c + 3 - k; u++) if (v < b + k - 1 || v > b + e - k || u < a + k - 1 || u > a + c - k) { m.set(u, v, z + k, SHINGLE); } } };
  skirt(x, y, w, d, 25, 12); m.box(x + 9, y + 9, 25, w - 18, d - 18, 21, LOG);
  for (let u = 0; u < w - 18; u++) { m.set(x + 9 + u, y + d - 10, 43, u % 4 < 2 ? GOLD : RED); if (u % 6 > 3 && u > 2) m.box(x + 9 + u, y + d - 10, 38, 1, 1, 4, '#F7C95B'); } for (let v = 0; v < d - 18; v++) { m.set(x + w - 10, y + 9 + v, 43, v % 4 < 2 ? GOLD : RED); if (v % 6 > 3) m.box(x + w - 10, y + 9 + v, 38, 1, 1, 4, '#F7C95B'); }
  const top = roof(m, x + 9, y + 9, 46, w - 18, d - 18, SHINGLE, { over: 3, steep: 2, ridge: '#4E4236', gable: (u, v, z) => (v % 4 === 0 ? '#7A4F2B' : PALE(u, v >> 2, z >> 2)), horns: false });
  for (const u of [x + 6, x + w - 7]) for (const [e, h] of [[0, 0], [-1, 1], [1, 1], [-2, 2], [2, 2], [-3, 3], [3, 3], [-4, 4], [4, 4], [-4, 5], [4, 5], [-5, 5], [5, 5]]) m.box(u, y + 19 + e, top + h - 1, 1, 1, 2, GOLD);
  // the post of the god who sees to all four sides
  m.box(56, 66, 5, 11, 11, 2, ROCK); m.box(59, 69, 7, 5, 5, 19, PALE); m.box(58, 68, 21, 7, 7, 7, PALE); m.box(58, 68, 28, 7, 7, 2, '#7A4F2B'); m.box(60, 70, 30, 3, 3, 2, '#7A4F2B');
  for (const [u, v] of [[59, 74], [63, 74]]) m.set(u, v, 25, '#24160E'); for (const v of [69, 73]) m.set(64, v, 25, '#24160E'); m.box(60, 74, 22, 3, 1, 1, RED); m.box(64, 70, 22, 1, 3, 1, RED); m.box(59, 73, 13, 5, 1, 2, RED); m.box(63, 69, 13, 1, 5, 2, RED);
  // a fire bowl and two lindens
  m.disc(27, 71, 5, 4, ROCK); m.disc(27, 71, 6, 2, '#E8622C'); m.box(26, 70, 7, 2, 2, 3, GOLD);
  tree(m, 14, 68, 5, 10, 6); tree(m, 75, 22, 5, 10, 5);
  return m;
}
/** Goes from the middle of a plot to each side where the same thing goes on. `joins` has a bit for +x, +y, -x and -y. */
const arms = (joins, half, f) => { for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) { const a = Math.abs(x - 4) <= half, b = Math.abs(y - 4) <= half; if ((a && b) || (b && x > 4 && joins & 1) || (a && y > 4 && joins & 2) || (b && x < 4 && joins & 4) || (a && y < 4 && joins & 8)) f(x, y); } };
/** One plot of wall, stone in front and timber on top. */
export function wall(joins = 5) {
  const m = new Blocks(9, 9, 24);
  arms(joins, 3, (x, y) => m.box(x, y, 0, 1, 1, 14, ROCK)); arms(joins, 2, (x, y) => m.box(x, y, 14, 1, 1, 1, CLAY));
  arms(joins, 3, (x, y) => { const inner = (u, v) => { let in_ = false; arms(joins, 3, (p, q) => { if (p === u && q === v) in_ = true; }); return in_ || u < 0 || v < 0 || u > 8 || v > 8; }; if (!inner(x + 1, y) || !inner(x - 1, y) || !inner(x, y + 1) || !inner(x, y - 1)) m.box(x, y, 14, 1, 1, 5 + ((x + y) % 2) * 2, WOOD); });
  return m;
}
/** One plot of dike: earth with a foot of stone and grass on its back. */
export function dike(joins = 5) {
  const m = new Blocks(9, 9, 8);
  for (const [half, z, h, c] of [[4, 0, 2, ROCK], [3, 2, 2, CLAY], [2, 4, 2, GRASS]]) arms(joins, half, (x, y) => m.box(x, y, z, 1, 1, h, c));
  return m;
}
/** A gate tower, 3 by 3 plots. The road goes through along x or y, and `shut` lets the gate down. */
export function tower(shut = false, along = 'x') {
  const m = new Blocks(27, 27, 70);
  m.box(4, 3, 0, 19, 21, 22, ROCK); m.box(5, 5, 22, 17, 17, 14, LOG); m.box(3, 3, 36, 21, 21, 8, LOG); m.box(3, 3, 36, 21, 21, 1, PALE);
  for (let k = 5; k < 21; k += 5) { m.box(k, 23, 40, 3, 1, 3, '#24160E'); m.box(23, k, 40, 1, 3, 3, '#24160E'); m.box(k, 21, 27, 2, 1, 5, '#24160E'); m.box(21, k, 27, 1, 2, 5, '#24160E'); }
  for (let k = 0; k < 13; k++) for (let h = 0; h < 2; h++) m.box(1 + k, 1 + k, 44 + k * 1.5 + h | 0, 25 - 2 * k, 25 - 2 * k, 1, SHINGLE);
  for (let y = 8; y < 19; y++) m.box(4, y, 0, 19, 1, 15 - Math.max(0, Math.abs(y - 13) - 3), null);
  m.box(4, 9, 0, 19, 9, 1, CLAY); for (let y = 6; y < 21; y++) m.set(22, y, 17, y % 2 ? RED : GOLD);
  if (shut) for (const x of [6, 21]) for (let y = 8; y < 19; y++) for (let z = 1; z < 15 - Math.max(0, Math.abs(y - 13) - 3); z++) if (y % 2 === 0 || z % 4 === 1) m.set(x, y, z, z % 4 === 1 ? '#5D6068' : '#6B4326');
  if (shut) return along === 'x' ? m : m.turned(1);
  for (const y of [7, 19]) for (let z = 3; z < 15; z++) m.set(23, y, z, z % 2 ? '#5D6068' : '#8D919A'); // the chains
  return along === 'x' ? m : m.turned(1);
}
/** The market square, 6 by 6 plots: beaten earth, a linden with a bench, a carved post and three tables. `tiles` are the stones of a mosaic (mosaic.js). */
export function market(stage = 0, tiles = '') {
  const m = new Blocks(54, 54, 34), ground = stage > 1 ? mixed('#CFC4B0', '#C2B7A3', '#D8CEBC') : CLAY;
  for (let y = 1; y < 53; y++) for (let x = 1; x < 53; x++) if (Math.min(x, 53 - x) + Math.min(y, 53 - y) > 5) m.set(x, y, 0, tiles ? STONES[tiles[((y - 1) >> 1) * ACROSS + ((x - 1) >> 1)]] : stage > 1 && (x % 9 === 0 || y % 9 === 0) ? '#B3A790' : ground);
  m.disc(15, 15, 1, 6, ROCK); m.disc(15, 15, 2, 5, GRASS); tree(m, 14, 14, 3, 10, 6);
  const table = (x, y, cloth, goods) => { for (const [a, b] of [[0, 0], [11, 0], [0, 7], [11, 7]]) m.box(x + a, y + b, 1, 1, 1, 11, WOOD); m.box(x + 1, y + 2, 1, 10, 4, 4, PALE); for (let k = 0; k < 8; k++) m.box(x + 2 + (k % 4) * 2, y + 3 + (k >> 2), 5, 1, 1, 1 + (k % 2), goods[k % goods.length]); for (let v = -1; v < 9; v++) for (let u = -1; u < 13; u++) m.set(x + u, y + v, 12 + (v > 0 && v < 7 ? 1 : 0) + (v > 2 && v < 5 ? 1 : 0), (u + 1) % 4 < 2 ? cloth : '#FFF6E2'); };
  table(33, tiles ? 3 : 8, RED, [GOLD, '#D98E4A']); if (!tiles) table(33, 24, BLUE, [GREEN, RED]); if (stage && !tiles) table(9, 36, GREEN, ['#8FB9CE', '#C7D8E2']); // the middle stays free for a mosaic
  const [a, b] = tiles ? [5, 43] : [27, 38]; // the carved post
  m.box(a, b, 1, 5, 5, 2, ROCK); m.box(a + 1, b + 1, 3, 3, 3, 16, PALE); for (let z = 6; z < 18; z += 3) m.box(a + 1, b + 1, z, 3, 3, 1, RED); m.box(a, b, 19, 5, 5, 2, SHINGLE); m.box(a + 1, b + 1, 21, 3, 3, 1, GOLD);
  if (stage > 1) { m.disc(44, 45, 1, 5, ROCK); m.disc(44, 45, 2, 5, ROCK); m.disc(44, 45, 2, 3, '#3F86B5'); m.box(43, 44, 1, 2, 2, 8, PALE); }
  return m;
}
/** Leaves of a season, from dark to light. */
const LEAVES = { Spring: ['#6FA447', '#82B653', '#96C764', '#A6D275'], Summer: ['#4F8A38', '#5E9A41', '#6CA94A', '#7AB755'], Autumn: ['#B4552B', '#D0742F', '#E39A3B', '#C9862F'], Winter: ['#C9D8DC', '#B4C6CC', '#DDE8EB', '#A3B6BC'] };
/** A wild tree: a round one, a birch or a spruce, in the leaves of the season. */
export function wood(kind, season = 'Summer') {
  const m = new Blocks(14, 14, 32), leaf = mixed(...LEAVES[season]), c = 6;
  if (kind === 'spruce') { m.box(c, c, 0, 2, 2, 5, '#5B3D25'); const needle = season === 'Winter' ? mixed('#4F7D5E', '#DDE8EB', '#5B8868') : mixed('#2F6B45', '#3A7A4F', '#286040'); for (let z = 0; z < 24; z++) { const r = Math.max(0, 5.5 - z * 0.23 - (z % 5) * 0.35); for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) if ((x - 6.5) ** 2 + (y - 6.5) ** 2 <= r * r + 0.5) m.set(x, y, 4 + z, needle); } return m; }
  if (kind === 'birch') { for (let z = 0; z < 14; z++) m.box(c, c, z, 2, 2, 1, luck(z, 3) < 0.35 ? '#3A3A3A' : '#EFEBE2'); m.ball(6, 6, 16, 4, leaf, 1.4); m.ball(8, 7, 12, 3, leaf); m.ball(5, 8, 13, 3, leaf); return m; }
  tree(m, c, c, 0, kind === 'big' ? 10 : 7, kind === 'big' ? 5 : 4, kind === 'round' && season === 'Spring' ? (x, y, z) => (luck(x + z * 5, y, 9) < 0.3 ? '#FBE3EA' : leaf(x, y, z)) : leaf); return m; // the round ones blossom
}
export function boulder(big) { const m = new Blocks(9, 9, 9); m.ball(4, 4, 0, 2 + big, ROCK); if (big > 1) m.ball(2, 6, 0, 2, ROCK); return m; }
export function bush(season) { const m = new Blocks(9, 9, 8), leaf = mixed(...LEAVES[season]); m.ball(3, 4, 1, 2, leaf); m.ball(6, 5, 1, 2, leaf); m.ball(4, 3, 3, 2, leaf); return m; }
/** A river ship with one sail, for the travellers who pass by. */
export function ship() {
  const m = new Blocks(40, 13, 40);
  for (let x = 0; x < 40; x++) { const t = x < 9 ? 9 - x : x > 30 ? x - 30 : 0, a = Math.min(6, Math.floor(t * 0.7)), up = t > 4 ? t - 4 : 0; for (let y = a; y < 13 - a; y++) { m.box(x, y, up, 1, 1, 2, WOOD); if (y === a || y === 12 - a) m.box(x, y, up + 2, 1, 1, 3, y % 2 ? PALE : WOOD); } }
  for (let k = 0; k < 5; k++) m.box(11 + k * 4, 12, 3, 3, 1, 3, [RED, BLUE][k % 2]);
  m.box(20, 6, 2, 1, 1, 32, WOOD); for (let z = 13; z < 32; z++) for (let y = 0; y < 13; y++) m.set(21 + (z < 28 && z > 15 ? 1 : 0), y, z, (y + 1) % 4 < 2 ? '#FFF6E2' : RED);
  return m;
}
/** A pole with ribbons that stands on the market square during a feast. */
export function maypole() { const m = new Blocks(15, 15, 40); m.box(7, 7, 0, 1, 1, 34, PALE); m.ball(7, 7, 35, 2, mixed(GREEN, RED, GREEN, GOLD)); for (let a = 0; a < 8; a++) for (let k = 0; k < 14; k++) m.set(Math.round(7 + Math.cos(a * 0.785) * k * 0.5), Math.round(7 + Math.sin(a * 0.785) * k * 0.5), 32 - k * 2, [RED, BLUE, GOLD, '#FFFFFF'][a % 4]); return m; }
/** People of about two by one squares and seven cubes tall. */
export function person(coat = BLUE, hat = '#3A2A1E', skirt) {
  const m = new Blocks(3, 2, 9);
  m.box(0, 0, 0, 3, 2, 3, skirt || '#F1E7D2'); m.box(0, 0, 3, 3, 2, 2, coat); m.set(1, 1, 4, RED); m.box(0, 0, 5, 3, 2, 2, '#EDBB94'); m.box(0, 0, 7, 3, 2, 1, hat);
  return m;
}
export function ox() { const m = new Blocks(9, 4, 9), c = mixed('#B98B5C', '#A97B4E', '#C49A6C'); m.box(0, 0, 2, 7, 4, 4, c); for (const [x, y] of [[0, 0], [0, 3], [5, 0], [5, 3]]) m.box(x, y, 0, 1, 1, 2, '#7A5230'); m.box(7, 1, 4, 2, 2, 3, c); m.set(7, 0, 7, '#F4EAD6'); m.set(7, 3, 7, '#F4EAD6'); return m; }
export function cart() { const m = new Blocks(9, 7, 9); m.box(0, 1, 2, 9, 5, 1, WOOD); m.box(0, 1, 3, 9, 1, 2, PALE); m.box(0, 5, 3, 9, 1, 2, PALE); m.box(1, 2, 3, 7, 3, 3, STRAW); for (const y of [0, 6]) for (const x of [1, 6]) { m.box(x, y, 0, 2, 1, 4, '#5A3820'); } return m; }
export function boat() { const m = new Blocks(24, 7, 7); for (let x = 0; x < 24; x++) { const t = x < 4 ? 4 - x : x > 19 ? x - 19 : 0, a = Math.min(2, t); for (let y = a; y < 7 - a; y++) { m.set(x, y, 0, WOOD); if (y === a || y === 6 - a || t > 2) m.box(x, y, 1, 1, 1, 2 + (t > 2 ? 2 : 0), WOOD); } } m.box(10, 2, 1, 4, 3, 2, STRAW); return m; }
