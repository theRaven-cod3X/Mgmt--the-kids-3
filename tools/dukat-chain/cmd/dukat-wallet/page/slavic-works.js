// The works of Slovácko. Leave the last nine by five squares for the animal.
import { Blocks, mixed, luck } from './blocks.js';
import { FINE, GRASS, CLAY } from './slavic.js';

export const WOOD = mixed('#865331', '#945E36', '#80502C'), PINE = mixed('#CD9558', '#DEA96A', '#C48B4E');
export const BARK = '#5B3625', DARK = '#321F1B', WHITE = '#FFF3D6', GOLD = '#FFBF32', RED = '#C6352D', BLUE = '#286497';
export const LIME = mixed('#FFFAEE', '#F6EEDA', '#F8F3E4'), STONE = mixed('#AAA292', '#CCC2AC', '#B4AEA2', '#BFB6A6');
export const STRAW = mixed('#E4BB61', '#D6A94E', '#BF9140', '#DDAE59'), TILE = mixed('#806E60', '#736151', '#64574D', '#907863');
export const SEA = mixed('#519EA7', '#61ADB1', '#5CA6AF', '#68ACB6'), REED = mixed('#71923A', '#9BAE41', '#608239');
export const IRON = '#41414B', ROPE = '#E5C287', PAINT = [RED, BLUE, '#378366', '#A33437'];
const log = (x, y, z) => z % 3 ? WOOD(x >> 2, y >> 2, z >> 2) : BARK;

export function yard(c, high = 36, plots = 4) {
  const n = FINE * plots, m = new Blocks(n, n, high);
  m.box(0, 0, 0, n, n, 1, c);
  return m;
}

// A brace, branch or rope. Each step shares a face with the last.
export function beam(m, x, y, z, a, b, h, c, size = 1) {
  const n = Math.max(Math.abs(a - x), Math.abs(b - y), Math.abs(h - z), 1);
  let u = x, v = y, w = z;
  for (let k = 0; k <= n; k++) {
    const i = x + Math.round((a - x) * k / n), j = y + Math.round((b - y) * k / n);
    if (u !== i) m.box(i, v, w, size, size, size, c);
    if (v !== j) m.box(i, j, w, size, size, size, c);
    u = i; v = j; w = z + Math.round((h - z) * k / n);
    m.box(u, v, w, size, size, size, c);
  }
}

// The boards on the gable run upright. A pair of carved birds sit on the ridge.
export function roof(m, x, y, z, w, d, s) {
  const half = d >> 1, mid = y + half, rise = s & 2 ? 1.5 : 1, c = s & 1 ? TILE : STRAW;
  const top = z + Math.floor((half + 2) * rise), trim = PAINT[s];
  for (let k = 0; k <= half + 2; k++) {
    const h = z + Math.floor(k * rise), r = half + 2 - k;
    for (const v of [mid - r, mid + r]) {
      m.box(x - 2, v, h - 2, w + 4, 1, 3, c);
      for (const u of [x - 2, x + w + 1]) m.box(u, v, h - 2, 1, 1, 2, k % 3 ? BARK : trim);
    }
    for (const u of [x, x + w - 1]) for (let j = 1 - r; j < r; j++) {
      if (Math.abs(j) <= half) m.box(u, mid + j, h - 1, 1, 1, 2, j % 3 ? PINE : WOOD);
    }
  }
  m.box(x - 2, mid, top, w + 4, 1, 1, BARK);
  for (const u of [x - 2, x + w + 1]) {
    for (const dir of [-1, 1]) {
      beam(m, u, mid, top, u, mid + 3 * dir, top + 3, BARK);
      m.set(u, mid + dir * 4, top + 3, GOLD);
    }
    m.set(u + (u < x ? 2 : -2), mid, top - 4, GOLD);
  }
  return top;
}

export function posts(m, x, y, w, d, h) {
  for (const u of [x, x + w - 2]) for (const v of [y, y + d - 2]) {
    m.box(u, v, 1, 2, 2, h, WOOD);
    m.box(u, v, h - 2, 2, 2, 1, PINE);
    beam(m, u, v, h - 4, u + (u === x ? 4 : -4), v, h, BARK);
  }
  for (const v of [y, y + d - 2]) m.box(x - 1, v, h, w + 2, 2, 1, BARK);
}

export function barrel(m, x, y, z = 1) {
  for (let k = 0; k < 7; k++) m.disc(x, y, z + k, k && k < 6 ? 3 : 2, k === 1 || k === 5 ? IRON : k === 6 ? PINE : WOOD);
  m.set(x + 1, y, z + 6, BARK);
}

export function trunk(m, x, y, z, n) {
  for (let j = -1; j <= 1; j++) {
    const a = Math.abs(j);
    m.box(x, y + j, z + a, n, 1, 3 - 2 * a, j ? WOOD : BARK);
    for (const u of [x, x + n - 1]) m.box(u, y + j, z + a, 1, 1, 3 - 2 * a, PINE);
  }
  m.set(x + n - 1, y, z + 1, BARK);
}

export function timber(some = 0) {
  const s = some & 3, m = yard(CLAY), w = s & 1 ? 21 : 25;
  posts(m, 3, 5, w, 13, 18);
  roof(m, 3, 5, 19, w, 13, s);
  m.box(5, 8, 1, w - 4, 7, 3, log);
  m.box(6, 9, 1, w - 6, 5, 3, null);
  m.box(6, 9, 0, w - 6, 5, 1, DARK);
  for (const x of [7, w - 2]) m.box(x, 7, 4, 2, 9, 1, PINE);
  trunk(m, 4, 11, 5, w - 1);
  m.box(13, 10, 2, 1, 3, 12, '#ABB6BD');
  for (let k = 3; k < 14; k += 2) m.set(13, 13, k, '#CDD5D9');
  m.box(13, 8, 14, 1, 7, 1, BARK);
  for (let k = 0; k < 3 + (s & 1); k++) for (let j = k; j < 5; j++) trunk(m, 2, 21 + j * 3 - Math.floor(k * 1.5), 1 + k * 2, 13 + (j + k) % 3);
  for (let k = 0; k < 4 + s; k++) {
    for (const y of [8, 17]) m.box(28, y, k * 2 + 1, 7, 1, 1, BARK);
    m.box(28, 4, k * 2 + 2, 7, 18, 1, (x, y) => x === 31 ? WOOD(x, y, k) : PINE(x, y, k));
  }
  for (let i = 0; i < 36; i++) m.set(17 + (luck(i, s) * 9 | 0), 22 + (luck(s, i) * 12 | 0), 1, STRAW);
  for (const x of [6, 12]) m.box(x, 19, 1, 1, 1, 6 + (s & 1) * 2, BARK);
  if (s & 1) {
    for (const x of [28, 33]) m.box(x, 24, 1, 2, 2, 15, BARK);
    m.box(27, 24, 15, 9, 2, 1, WOOD);
    for (let x = 28; x < 35; x += 2) m.box(x, 25, 10, 1, 1, 5, '#96A6AF');
  }
  m.disc(22, 27, 1, 3, BARK); m.disc(22, 27, 2, 3, PINE);
  beam(m, 22, 27, 3, 25, 27, 10, BARK); m.box(20, 27, 3, 3, 1, 2, IRON);
  return m;
}

export function quarry(some = 0) {
  const s = some & 3, m = yard(STONE, 42);
  // A corner of the hill remains. The stone is split along the bedding.
  for (let x = 0; x < 34; x++) for (let y = 0; y < 31; y++) {
    const edge = Math.min(32 - x, 29 - y, 34 + s * 2 - x - y + (x % 6));
    const steps = Math.max(0, Math.min(4, Math.floor(edge / (6 + (s & 1)))));
    for (let k = 0; k < steps; k++) {
      m.box(x, y, k * 5 + 1, 1, 1, 4, STONE);
      m.set(x, y, k * 5 + 5, steps === 4 && k === 3 ? GRASS : '#938B81');
    }
  }
  const x = 13 - s, y = 21 + s, h = 29 + s * 2;
  for (const a of [-1, 1]) beam(m, x + a * 5, y, 1, x, y, 12, WOOD, 2);
  m.box(x, y, 1, 3, 3, h + 4, WOOD);
  m.box(x - 8, y, h, 26, 2, 2, BARK);
  beam(m, x + 2, y, h - 11, x + 14, y, h, PINE, 2);
  beam(m, x + 1, y + 1, h + 4, x + 16, y + 1, h + 2, ROPE);
  m.box(x + 15, y - 1, h - 1, 3, 4, 3, WOOD);
  m.box(x, y, h + 4, 3, 3, 2, RED);
  for (let k = -3; k <= 3; k++) for (let i = -3; i <= 3; i++) {
    const r = k * k + i * i;
    if (r <= 13) m.set(x + i, y + 3, 12 + k, r > 6 ? BARK : PINE);
  }
  m.box(x - 8, y - 1, h - 5, 5, 4, 5, STONE);
  m.box(x + 16, y, 13 + s, 1, 1, h - 13 - s, ROPE);
  m.box(x + 13, y - 2, 9 + s, 7, 5, 4, '#DBD4BF');
  for (const a of [14, 18]) {
    beam(m, x + a, y, 13 + s, x + 16, y, 16 + s, ROPE);
    m.box(x + a, y - 2, 9 + s, 1, 5, 5, ROPE);
  }
  m.box(x + 2, y + 4, 12, 1, 3, 1, IRON);
  if (s & 1) { // the stay on the uphill side
    beam(m, x + 1, y, h - 1, x + 1, 3, 11, BARK, 2);
    m.box(x, 2, 1, 4, 4, 14, WOOD);
  }
  if (s & 2) {
    for (const u of [x, x + 3]) m.box(u, y + 3, 1, 1, 1, h + 1, BARK);
    for (let k = 3; k < h + 2; k += 3) m.box(x, y + 3, k, 4, 1, 1, PINE);
    for (let i = 0; i < 8; i++) m.box(x - 2, y + 4 + i, 1, 9, 1, 1, PINE);
  }
  for (let k = 0; k < s + 2; k++) m.box(31, 4 + k * 3, 1, 3, 2, 2 + k, STONE);
  for (let i = 0; i < 3; i++) {
    const u = 1 + i * 8;
    if (s & 2 && i === 1) continue;
    for (const v of [30, 34]) m.box(u, v, 1, 8, 1, 1, BARK);
    m.box(u, 30, 2, 7, 5, 4 + (i === s ? 4 : 0), STONE);
  }
  return m;
}

function rushes(m, x, y, s) {
  for (let i = 0; i < 8; i++) {
    const u = x + i % 4, v = y + (i >> 2), h = 2 + (luck(u, v, s) * 5 | 0);
    m.box(u, v, 1, 1, 1, h, REED);
    if (h > 4) m.box(u, v, h + 1, 1, 1, 2, '#995630');
  }
}

function shore(s) {
  const m = yard(SEA, 42);
  for (let x = 0; x < 36; x++) for (let y = 0; y < 36; y++) {
    if (x + y * 0.6 < 12 + s || (x >= 26 && y >= 30)) m.set(x, y, 0, CLAY);
    else if (luck(x, y, s) < 0.04 && x < 35) m.box(x, y, 0, 2, 1, 1, '#ABE0D7');
  }
  rushes(m, 1, 19, s); rushes(m, 32, 3, s);
  return m;
}

export function hut(m, x, y, z, w, d, s) {
  const f = y + d - 1, ink = PAINT[s];
  m.box(x, y, z, w, d, 10, s === 3 ? log : LIME);
  m.box(x, y, z, w, d, 2, ink);
  for (const v of [y, f]) {
    for (let i = 0; i < w; i++) m.set(x + i, v, z + 8, [ink, GOLD, ink, RED][i % 4]);
    m.box(x + 3, v, z, 5, 1, 8, BARK); m.box(x + 4, v, z, 3, 1, 7, WOOD);
    m.set(x + 6, v, z + 3, GOLD);
    m.box(x + w - 7, v, z + 3, 5, 1, 5, ink);
    m.box(x + w - 6, v, z + 4, 3, 1, 3, '#26364D'); m.box(x + w - 5, v, z + 4, 1, 1, 3, WHITE);
  }
  for (const u of [x, x + w - 1]) for (const v of [y + 2, f - 4]) {
    m.box(u, v, z + 3, 1, 3, 5, ink); m.box(u, v + 1, z + 4, 1, 1, 3, DARK);
  }
  return roof(m, x, y, z + 10, w, d, s);
}

export function fishing(some = 0) {
  const s = some & 3, m = shore(s), z = 6 + s;
  posts(m, 4, 4, 20, 16, z);
  m.box(2, 3, z, 24, 19, 1, PINE);
  const h = hut(m, 4, 5, z + 1, 18, 11, s);
  if (s & 1) {
    m.box(8, 8, z + 10, 3, 3, h - z - 5, STONE);
    m.box(8, 8, h + 5, 3, 3, 1, DARK); m.set(9, 9, h + 5, BARK);
  }
  if (s & 2) barrel(m, 5, 18, z + 1);
  // The fish hang up under the eaves.
  for (const x of [13, 24]) m.box(x, 19, z, 1, 1, 9, BARK);
  m.box(12, 19, z + 9, 14, 1, 1, WOOD);
  for (let x = 14; x < 24; x += 2) {
    m.box(x, 19, z + 4, 1, 1, 5, '#CB7140'); m.set(x, 19, z + 5, GOLD); m.set(x, 20, z + 6, '#E8863A'); m.set(x, 19, z + 4, DARK);
  }
  for (const y of [8, 25]) m.box(31, y, 1, 1, 1, 19, WOOD);
  let last = 0;
  for (let i = 0; i < 18; i++) {
    const top = 14 + (s & 1) * 4 - Math.floor(Math.sin(i * Math.PI / 17) * (2 + s));
    for (let k = 0; k < 9; k++) if (i % 4 === 0 || k % 4 === 0) {
      m.set(31, i + 8, top - k, k ? '#B78857' : WHITE);
      if (k % 4 === 0 && i) beam(m, 31, i + 7, last - k, 31, i + 8, top - k, k ? ROPE : WHITE);
    }
    if (!(i % 4)) m.set(31, i + 8, top + 1, RED);
    last = top;
  }
  for (let i = 0; i < 22; i++) {
    const a = Math.max(0, 3 - Math.min(i, 21 - i));
    m.box(i + 2, 26 + a, 1, 1, 7 - 2 * a, 1, BARK);
    for (const y of [26 + a, 32 - a]) m.box(i + 2, y, 2, 1, 1, 2 + a, WOOD);
  }
  for (const x of [8, 17]) m.box(x, 27, 3, 1, 5, 1, PINE);
  beam(m, 10, 24, 1, 15, 33, 5, PINE);
  m.box(14, 33, 5, 3, 2, 1, PINE);
  for (let k = 0; k < z; k++) m.box(6, 22 + Math.floor(k / 2), z - k, 4, 1, 1, WOOD);
  for (let k = 0; k < z; k++) m.box(5, 22 + Math.floor(k / 2), z - k, 1, 1, 2, BARK);
  return m;
}

export function sack(m, x, y, z) {
  for (let k = 0; k < 5; k++) m.disc(x, y, z + k, k < 4 ? 2 : 1, k === 4 ? BARK : ROPE);
  m.disc(x, y, z + 5, 1, WHITE);
}

export function brewhouse(some = 0) {
  const s = some & 3, m = yard(GRASS, 42);
  m.box(6, 11, 0, 29, 19, 1, CLAY);
  const h = hut(m, 11, 4, 1, 21, 13, s);
  if (s & 1) { // a vent over the malt loft
    m.box(14, 8, 11, 7, 6, h - 7, log);
    for (const x of [15, 17, 19]) m.box(x, 13, h, 1, 1, 3, DARK);
    for (let k = 0; k < 5; k++) m.box(12 + k, 6 + k, h + 4 + k, 11 - 2 * k, 10 - 2 * k, 1, TILE);
  }
  m.box(25, 8, 11, 4, 4, h - 5, STONE);
  m.box(24, 7, h + 5, 6, 6, 1, LIME); m.box(26, 9, h + 5, 2, 2, 1, DARK);
  for (let j = 0; j < 3 + (s & 1); j++) {
    const y = 4 + j * 7, high = 26 + (s & 2) * 3 - j * 2;
    m.box(4, y, 1, 1, 1, high, BARK);
    for (let z = 2; z < high; z += 2) {
      const x = 4 + Math.round(1.5 * Math.sin(z));
      m.ball(x, y, z, 2, REED, 0.8);
      m.box(x + 1, y + 1, z - 1, 1, 1, 2, '#CBD648');
    }
  }
  for (const [x, y] of [[6, 31], [13, 26], [18, 32]]) barrel(m, x, y);
  if (s & 2) barrel(m, 13, 26, 8);
  sack(m, 10, 20, 1); sack(m, 16, 20, 1);
  // A great copper kettle full of wort.
  const copper = mixed('#C86336', '#D17742', '#BC5A2A');
  for (let z = 1; z <= 12; z++) m.disc(27, 24, z, [0, 6, 6, 5, 4, 5, 6, 6, 6, 6, 5, 5, 6][z], z < 4 ? STONE : z === 12 ? '#F0944D' : copper);
  for (const x of [20, 34]) {
    m.box(x, 23, 9, 1, 3, 1, BARK); m.box(x, 23, 10, 1, 1, 2, BARK); m.box(x, 25, 10, 1, 1, 2, BARK);
  }
  m.box(25, 30, 1, 5, 1, 3, DARK); m.box(26, 30, 1, 3, 1, 2, '#FF8427');
  m.disc(27, 24, 12, 4, mixed('#EA9B37', '#FFD886', '#C37824'));
  beam(m, 27, 24, 12, 32, 24, 21, BARK);
  return m;
}

function furnace(m, x, y, h, r) {
  const clay = mixed('#AD5635', '#B86039', '#CC7044', '#B05232');
  for (let z = 1; z <= h; z++) {
    const a = r - Math.floor(Math.max(0, z - 7) * (r - 2) / (h - 7));
    m.disc(x, y, z, z === h ? 3 : a, z < 3 ? STONE : z === h ? DARK : z === 7 || z === h - 5 ? '#79372C' : clay);
  }
  m.disc(x, y, h, 2, '#E04A15'); m.box(x - 1, y - 1, h, 2, 3, 1, '#FFAF29'); m.set(x + 1, y + 1, h, '#FFAF29'); // embers, never a cross in a ring
  for (const dir of [-1, 1]) {
    const v = y + dir * r;
    m.box(x - 3, v, 1, 7, 1, 5, BARK); m.box(x - 2, v, 1, 5, 1, 6, DARK);
    m.box(x - 1, v, 1, 3, 1, 4, '#FF6818'); m.box(x, v, 1, 1, 1, 3, '#FFDE5E');
  }
}

export function ironworks(some = 0) {
  const s = some & 3, m = yard(mixed('#B79774', '#AE8965', '#C5A885'));
  furnace(m, 10, 10, 24 + s * 3, 8); furnace(m, 26, 9, 21 - s * 2, 6);
  if (s & 1) furnace(m, 8, 25, 15, 5);
  for (let i = 0; i < 38; i++) {
    const ore = i % 2, x = (ore ? 29 : s & 1 ? 17 : 9) + (luck(i, s) * 7 | 0) - 3;
    const y = (ore ? 23 : 26) + (luck(s, i) * 7 | 0) - 3;
    m.ball(x, y, 2, 2, ore ? mixed('#7C3521', '#974527', '#B36133') : mixed('#2D2A30', '#494140', '#363033'));
  }
  if (s & 2) {
    for (const y of [19, 28]) {
      m.box(25, y, 1, 10, 1, 6, log);
      for (const x of [25, 34]) m.box(x, y, 1, 1, 1, 9, BARK);
    }
    m.box(34, 20, 1, 1, 8, 5, log);
  }
  m.disc(21, 30, 1, 3, BARK); m.disc(21, 30, 2, 3, PINE);
  m.box(18, 28, 3, 7, 5, 1, IRON); m.box(20, 29, 4, 3, 3, 3, IRON);
  m.box(17, 28, 7, 8, 5, 2, IRON); m.box(15, 29, 8, 3, 3, 1, '#868890');
  m.box(13, 30, 8, 2, 1, 1, IRON); m.box(17, 28, 9, 8, 5, 1, '#747985');
  m.box(18, 30, 10, 3, 2, 2, '#30303A'); m.box(21, 30, 10, 5, 1, 1, PINE);
  return m;
}

export function table(m, x, y, w, d, z) {
  for (const u of [x, x + w - 1]) for (const v of [y, y + d - 1]) m.box(u, v, 1, 1, 1, z, BARK);
  m.box(x, y, z, w, d, 1, PINE);
}

export function amber(some = 0) {
  const s = some & 3, sand = mixed('#F1CA83', '#F6D598', '#EAC486'), m = yard(sand, 27);
  for (let x = 0; x < 36; x++) for (let y = 0; y < 36; y++) {
    const r = Math.min(Math.hypot(x - 30 + s, y - 10) - 8, Math.hypot(x - 9, y - 27 + s) - 6, 34 - x - y / 5);
    if (r < 0) m.set(x, y, 0, r > -1 ? '#CEF5DA' : SEA);
    else if (r < 2 && luck(x, y, s) < 0.24 && y < 31) m.set(x, y, 1, STONE);
  }
  rushes(m, 16, 4, s); rushes(m, 2, 28, s);
  // A sloping sieve, pegged to two forked poles.
  for (const x of [3, 13]) m.box(x, 6, 1, 1, 1, 14 + s, WOOD);
  for (let k = 0; k < 12; k++) {
    const z = 12 + s - k;
    for (let i = 0; i <= 10; i++) if (i % 2 === 0 || k % 3 === 0 || k === 11) {
      m.box(3 + i, 6 + k, z, 1, 1, 2, !i || i === 10 || !k || k === 11 ? BARK : ROPE);
    }
  }
  if (s & 1) { // a small straw shade over the workers
    for (const u of [3, 13]) for (const v of [2, 7]) m.box(u, v, 1, 1, 1, 17, WOOD);
    roof(m, 3, 2, 18, 11, 5, 0);
  }
  if (s & 2) {
    for (let k = 0; k < 2; k++) {
      const u = 5 + k * 7;
      for (let i = 1; i < 6; i++) m.disc(u, 29, i, i < 3 ? 2 : 3, i % 2 ? WOOD : PINE);
      m.disc(u, 29, 5, 2, DARK); m.set(u + 1, 29, 5, GOLD);
    }
  }
  // Lift a second screen out of the shallows.
  const a = 24 + s;
  for (const u of [a, a + 8]) {
    m.box(u, 5, 1, 1, 1, 10, WOOD); m.box(u, 13, 1, 1, 1, 7, WOOD);
  }
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
    if (!(i % 2) || !(j % 2)) m.set(a + i, j + 5, 6, i % 8 && j % 8 ? ROPE : BARK);
  }
  const x = 17 + s, y = 21 - s;
  table(m, x, y, 13, 8, 6);
  m.box(x, y, 7, 13, 8, 1, BARK); m.box(x + 1, y + 1, 7, 11, 6, 1, '#53544B');
  for (let i = 0; i < 18; i++) {
    const u = x + 1 + (luck(s, i) * 10 | 0), v = y + 1 + (luck(i, s) * 5 | 0);
    m.box(u, v, 8, 2, 2, 1 + i % 2, i % 3 ? '#FF940E' : GOLD); m.set(u, v, 9 + i % 2, '#FFE686');
  }
  return m;
}

export function granary(some = 0) {
  const s = some & 3, m = yard(GRASS, 43), z = 6 + s, ink = PAINT[s];
  m.box(9, 19, 0, 16, 17, 1, CLAY);
  for (const x of [5, 15, 25]) for (const y of [5, 18]) {
    m.box(x, y, 1, 4, 4, z, STONE);
    m.box(x - 1, y - 1, z, 6, 6, 1, '#D7D1BF');
  }
  m.box(3, 3, z + 1, 28, 22, 1, PINE); m.box(5, 5, z + 2, 24, 17, 12, log);
  for (const x of [5, 27]) for (const y of [5, 20]) {
    for (let k = 0; k < 12; k += 3) m.box(x - 1, y - 1, z + 2 + k, 4, 4, 2, PINE);
  }
  for (const y of [4, 22]) for (const x of [10, 23]) {
    m.box(x, y, z + 7, 2, 1, 4, DARK); m.box(x - 1, y, z + 11, 4, 1, 1, ink);
  }
  m.box(13, 22, z + 2, 8, 1, 10, PINE); m.box(14, 22, z + 2, 6, 1, 9, BARK);
  for (let k = 0; k < 8; k++) {
    for (const x of [13, 20]) m.set(x, 22, z + 2 + k, k % 2 ? ink : GOLD);
    m.set(14 + k, 22, z + 11, k % 2 ? WHITE : ink);
  }
  for (let i = 0; i < 6; i++) {
    const k = Math.min(i, 5 - i);
    for (const a of [3, 7]) m.set(14 + i, 22, z + a + k, PINE);
  }
  m.set(18, 22, z + 6, GOLD);
  for (const x of [4, 29]) {
    for (const y of [10, 15]) m.box(x, y, z + 6, 1, 2, 5, DARK);
    for (let y = 7; y < 20; y++) m.set(x, y, z + 11, y % 3 ? ink : GOLD);
  }
  for (let k = 0; k <= z; k++) m.box(13, 25 + k, 1, 8, 1, z + 1 - k, k % 2 ? PINE : WOOD);
  roof(m, 5, 5, z + 14, 24, 17, s);
  if (s & 1) {
    for (const x of [12, 21]) m.box(x, 24, z + 2, 1, 1, 10, WOOD);
    for (let k = 0; k < 6; k++) m.box(11 + k, 21, z + 12 + k, 12 - 2 * k, 6, 1, TILE);
  }
  if (s & 2) {
    for (let y = 4; y <= 23; y += 3) m.box(30, y, z + 2, 1, 1, 4, WOOD);
    m.box(30, 4, z + 6, 1, 20, 1, PINE);
    for (const y of [10, 16, 22]) sack(m, 33, y, 1);
  }
  for (let i = 0; i < 22; i++) m.set(6 + i, 4, z + 10, i % 4 ? ink : GOLD);
  for (let i = 0; i < 3 + s; i++) sack(m, 3 + i % 2 * 5, 23 + Math.floor(i / 2) * 5, 1);
  return m;
}

export function flowers(m, x, y, s) {
  for (let i = 0; i < 10; i++) {
    const u = x + (luck(i, s, x) * 5 | 0), v = y + (luck(i, s, y) * 4 | 0);
    m.box(u, v, 1, 1, 1, 2, REED); m.set(u, v, 2, [RED, WHITE, GOLD, '#9968CD'][i % 4]);
  }
}

export function shrine(some = 0) {
  const s = some & 3, m = yard(GRASS, 44), h = 16 + s * 2;
  m.disc(17, 18, 0, 13, CLAY);
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8, x = 17 + Math.round(13 * Math.cos(a)), y = 18 + Math.round(13 * Math.sin(a));
    if (i !== 4) m.ball(x, y, 2, 2, STONE, (i + s) % 4 ? 0.7 : 1);
  }
  for (const [x, y] of [[5, 23], [23, 24], [10, 11], [22, 7], [10, 30]]) flowers(m, x, y, s);
  m.box(11, 12, 1, 13, 13, 2, STONE); m.box(12, 13, 3, 11, 11, 1, '#DDD0AE');
  m.box(15, 16, 4, 5, 5, h, WOOD);
  for (const z of [5, 9, h - 1]) m.box(14, 15, z, 7, 7, 2, PAINT[s]);
  m.box(13, 14, h, 9, 9, 9, PINE);
  for (let i = -4; i <= 4; i++) for (const dir of [-1, 1]) {
    const mark = (z, c) => {
      m.set(17 + i, 18 + dir * 4, h + z, c);
      m.set(17 + dir * 4, 18 + i, h + z, c);
    };
    mark(7, BARK);
    if (Math.abs(i) === 2) mark(5, DARK);
    if (Math.abs(i) < 2) mark(1, RED);
    if (i % 2 === 0) for (let k = -1; k >= -3 + Math.abs(i) / 2; k--) mark(k, PINE);
    if (!i) {
      m.box(17, 18 + dir * 5, h + 3, 1, 1, 4, WOOD);
      m.box(17 + dir * 5, 18, h + 3, 1, 1, 4, WOOD);
    }
  }
  roof(m, 13, 14, h + 9, 9, 9, s);
  if (s & 2) for (const u of [11, 23]) {
    m.box(u, 13, 3, 2, 2, 10, WOOD); m.box(u, 13, 13, 2, 2, 1, GOLD);
    m.box(u, 13, 10, 2, 2, 1, RED);
  }
  // Birch bark and strips of linen tied to the lower limbs.
  const x = s & 1 ? 29 : 6, y = s & 1 ? 7 : 21, top = 23 + s;
  m.box(x, y, 1, 2, 2, top, (u, v, z) => luck(u, v, z) < 0.15 ? DARK : WHITE);
  for (const dir of [-1, 1]) {
    const a = x + 3 * dir;
    beam(m, x, y, 12, a, y + 3, 18, WHITE);
    m.ball(a, y + 2, top - 2, 3, REED);
    for (let i = 0; i < 3; i++) beam(m, a, y + 3, 17 - i, a + dir, y + 10 - i, 13 - i * 2, [RED, BLUE, GOLD][i]);
  }
  for (let k = 0; k < 3; k++) m.ball(x, y, top + k * 3, 5 - k, REED);
  for (const dir of [-1, 1]) for (let k = 0; k < 4; k++) {
    m.box(x + 4 * dir, y + k, top - 7 + k, 1, 1, 6, REED);
  }
  return m;
}

export function bale(m, x, y, z, c) {
  m.box(x, y, z, 7, 5, 5, c);
  for (const i of [1, 5]) m.box(x + i, y, z, 1, 5, 5, BARK);
}

export function landing(some = 0) {
  const s = some & 3, m = shore(s), w = 10 + (s & 1) * 4, y = 18 - (s & 2) * 2;
  for (let j = 0; j < y; j++) m.box(5, j, 4, w, 1, 1, j % 4 ? PINE : WOOD);
  for (let i = 1; i < 35; i++) m.box(i, y, 4, 1, 12, 1, i % 4 ? PINE : WOOD);
  for (const x of [5, w + 4]) for (let j = 1; j < y; j += 6) m.box(x, j, 1, 2, 2, 7, WOOD);
  for (let x = 2; x < 35; x += 6) for (const j of [y, y + 10]) {
    m.box(x, j, 1, 2, 2, 8, BARK); m.box(x, j, 7, 2, 2, 1, ROPE);
  }
  for (let i = 0; i < (s & 1 ? 9 : 6); i++) {
    m.box(w + 5, i + 2, 4, 7, 1, 1, PINE);
    if (!i || i === 5) m.box(w + 10, i + 2, 1, 2, 1, 7, BARK);
  }
  bale(m, 5, y + 3, 5, STRAW); bale(m, 13, y + 4, 5, LIME);
  if (s & 2) bale(m, 8, y + 3, 10, PAINT[s]);
  barrel(m, 29, y + 5, 5);
  const x = Math.min(21, 16 + 2 * s), h = 32 + s * 2;
  m.box(x, y, 1, 2, 2, h, WOOD); m.box(x, y, h, 2, 2, 2, GOLD);
  for (const a of [8, 32]) beam(m, a, y, 8, x, y, 27, ROPE);
  for (let k = 0; k < 4; k++) m.box(1 + k, 0, 1, 1, 5, 1 + k, WOOD);
  if (s & 1) {
    for (let i = 0; i < 8; i++) m.box(x - i - 1, y, h - 9, 1, 1, 5 - Math.floor(i / 2), WHITE);
    barrel(m, 22, 6, 5);
  }
  for (let i = 0; i < 13; i++) {
    const z = h - 10 + Math.floor(i / 3), d = 9 - Math.floor(i * 0.6);
    m.box(x + 2 + i, y + Math.round(Math.sin(i / 3)), z, 1, 2, d, i < 2 ? WHITE : PAINT[s]);
  }
  return m;
}

// The seats follow an arc. Leave two ways in.
export function seats(m, x, y, r, s) {
  const n = s & 1 ? 12 : 10;
  for (let i = 0; i < n; i++) if (i !== 0 && i !== n / 2) {
    for (let k = -4; k <= 4; k++) {
      const a = (i + k / 10) * Math.PI * 2 / n;
      const u = x + Math.round(Math.sin(a) * r), v = y + Math.round(Math.cos(a) * r);
      if (Math.abs(k) === 3) m.box(u, v, 1, 2, 2, 3, BARK);
      m.box(u, v, 4, 2, 2, 1, k % 4 === 0 ? WOOD : PINE);
      if (s & 2) m.box(u, v, 5, 2, 2, 1, k % 3 ? PAINT[s] : GOLD);
    }
  }
}

export function moot(some = 0) {
  const s = some & 3, m = yard(GRASS, 45, 6);
  m.disc(26, 26, 0, 24, CLAY); m.disc(26, 26, 0, 15, GRASS);
  seats(m, 26, 26, 21, s);
  m.ball(26, 39, 2, 6, STONE, 0.35); m.disc(26, 39, 4, 5, '#DED1B7');
  for (const x of [5, 42]) for (const y of [6, 43]) flowers(m, x, y, s);
  const leaf = mixed('#58913C', '#5D9C3F', '#69AA46', '#75B64F'), y = 19 + s;
  m.box(23, y - 2, 1, 6, 6, 20, WOOD);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + s * 0.3, r = 9 + (i + s) % 4;
    const u = Math.round(r * Math.sin(a)), v = Math.round(r * Math.cos(a));
    const h = 24 + Math.floor(luck(i, s) * 7);
    beam(m, 25, y, 3 + i % 4, 25 + Math.round(u * 0.7), y + Math.round(v * 0.7), 1, WOOD, 2);
    beam(m, 25, y, 10, 25 + u, y + v, h, WOOD, 3);
    m.ball(26 + u, y + v, h, 7 + (i + s) % 2, leaf, 0.85);
    if (i % 2 === 0) m.ball(26 + u, y + v, h - 4, 5, mixed('#48863C', '#629D43', '#528F39'));
    if (i % 3 === 0) m.ball(26 + u, y + v, h + 5, 5, mixed('#89B947', '#78AD40', '#84B848'));
  }
  m.ball(26, y, 32, 10, leaf);
  if (s & 1) for (const x of [18, 33]) {
    m.box(x, 38, 1, 2, 2, 8, WOOD);
    m.box(x, 38, 8, 2, 2, 1, GOLD);
  }
  for (let k = 0; k < 3; k++) m.box(22 + k, 43 + k, 1, 9 - 2 * k, 1, 3 - k, STONE);
  for (const a of [-1, 1]) m.ball(26 + a * 7, y, 34 + a * (s - 2), 8, leaf);
  return m;
}

// Paint both sides of each mask, so a dancer sees it too.
function mask(m, x, y, z, kind, side) {
  const bull = kind === 0, ink = [DARK, RED, BLUE, '#397E64', '#AA4527'][kind];
  const put = (i, j, k, c) => m.set(x + (side ? j : i), y + (side ? i : j), z + k, c);
  m.box(x - 1, y - 1, 1, 3, 3, z + 4, WOOD);
  for (let k = 3; k < z; k += 5) m.box(x - 1, y - 1, k, 3, 3, 1, k % 2 ? GOLD : ink);
  for (let i = -5; i <= 5; i++) {
    const a = Math.abs(i);
    for (let j = -1; j <= 1; j++) for (let k = Math.max(0, a - 2); k < 13 - Math.max(0, a - 3); k++) {
      let c = k === 10 ? GOLD : ink;
      if (a >= 1 && a <= 3 && k >= 6 && k <= 8) c = a === 2 && k === 7 ? DARK : WHITE;
      if (a <= 2 && k === 2) c = RED;
      if (a === 4 && k === 5) c = GOLD;
      put(i, j, k, c);
    }
    for (const dir of [-1, 1]) {
      if (a <= 3 && bull) for (let k = 1; k < 5; k++) for (let j = 2; j < 6; j++) {
        put(i, j * dir, k, k === 3 && a === 2 && j === 5 ? DARK : k === 1 ? RED : PINE);
      }
      if (!bull && a < 2) {
        for (let k = 4; k <= 8; k++) put(i, 2 * dir, k, GOLD);
        if (kind === 2) for (let j = 3; j <= 6; j++) put(i, j * dir, 7, GOLD);
      }
    }
    if (kind === 1 && a >= 3) for (let k = 10; k <= 11 + a; k++) put(i, 0, k, RED);
    if (kind === 3 && a < 4) {
      for (let k = 0; k >= a - 5; k--) put(i, 1, k, WHITE);
      for (let k = 12; k < 16 - a; k++) put(i, 0, k, GOLD);
    }
    if ((kind === 2 || kind === 4) && !(i % 2)) {
      for (let k = 0; k < 6 + kind - a; k++) put(i, 0, 12 + k, k % 3 === 0 ? WHITE : ink);
    }
  }
  for (const dir of [-1, 1]) {
    if (bull) for (let k = 0; k < 9; k++) {
      const a = Math.min(9, 4 + k);
      for (let j = -1; j <= 1; j++) {
        put(dir * a, j, 9 + k, WHITE); put(dir * a, j, 10 + k, WHITE);
      }
    }
    for (let k = 0; k < 11; k++) put(dir * 5, 0, 4 - k, k % 4 ? RED : GOLD);
  }
}

export function masks(some = 0) {
  const s = some & 3, m = yard(GRASS, 45, 7);
  m.disc(31, 31, 0, 30, CLAY);
  for (let r = 20; r >= 18; r--) m.disc(31, 31, 1, r, r === 20 ? WOOD : r === 19 ? PAINT[s] : (x, y) => PINE(x >> 3, y, 1));
  seats(m, 31, 31, 24, s);
  mask(m, 31, 5, 22 + s, 0, false); // Turoň
  for (const [i, x, y] of [[0, 10, 12], [1, 52, 12], [2, 6, 36], [3, 56, 36]]) {
    mask(m, x, y, 11 + (i + s) % 4 * 2, 1 + (i + s) % 4, i > 1);
  }
  for (const x of [11, 51]) {
    if (s & 1) mask(m, x, 50, 8, 3, false);
    else flowers(m, x - 2, 48, s);
  }
  const x = 26 + s * 3;
  for (let z = 1; z < 11; z++) m.disc(x, 54, z, 6, z === 10 ? WHITE : z % 4 ? RED : BARK);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    m.box(x + Math.round(6 * Math.cos(a)), 54 + Math.round(6 * Math.sin(a)), 2, 1, 1, 7, ROPE);
  }
  for (const i of [-3, 3]) {
    beam(m, x + i, 57, 11, x + i - 2, 52, 11, WOOD);
    m.ball(x + i - 2, 52, 12, 1, PINE);
  }
  return m;
}

function sheaf(m, x, y, flax) {
  for (let k = 0; k < 10; k++) m.disc(x, y, k + 1, k < 3 || k > 6 ? 3 : 2, k === 4 ? RED : flax ? ROPE : STRAW);
  for (let i = 0; i < 10; i++) m.box(x + i % 4 - 2, y + (i >> 2) - 1, 11, 1, 1, 1 + i % 3, flax ? BLUE : GOLD);
}

export function field(good = 'grain', ripe = 2, some = 0) {
  const s = some & 3, m = yard(GRASS, 24, 5), flax = good === 'flax', path = 6 + s * 10;
  const bloom = mixed('#3270CF', '#649AF3', '#879FFF');
  m.box(2, 2, 0, 41, 41, 1, mixed('#815533', '#94623B', '#A57749'));
  for (let x = 3; x < 42; x += 3) {
    if (x + 1 >= path && x <= path + 3) continue;
    m.box(x, 3, 1, 2, 39, 1, WOOD);
    for (let y = 3; y < 42; y++) {
      if (!ripe) continue;
      const h = Math.floor(luck(x, y, s) * 3);
      if (ripe === 2 && luck(y, x, s) < 0.16) continue;
      if (ripe === 3) m.box(x, y, 2, 1, 1, h, STRAW);
      else if (ripe === 1) m.box(x, y, 2, 1, 1, h + 1, REED);
      else {
        const a = (flax ? 4 : 6) - (y % 11 < 3 ? 2 : 0);
        m.box(x, y, 2, 1, 1, a + h, flax ? REED : STRAW);
        m.box(x, y, 2 + a + h, 1, 1, flax ? 1 : 3, flax ? bloom : h === 2 ? '#FFE188' : GOLD);
      }
    }
  }
  m.box(path, 0, 0, 4, 45, 1, CLAY);
  if (ripe === 3) for (let y = 8; y <= 38; y += 14) for (let x = 7; x <= 38; x += 10) {
    if (Math.abs(x - path - 1) > 5) sheaf(m, x, y, flax);
  }
  const x = path + 1, y = 10 + s * 6;
  m.box(x, y, 1, 1, 1, 18, BARK);
  for (const a of [-1, 1]) beam(m, x, y, 14, x + a * 6, y, 11, BARK, 2);
  m.box(x - 2, y - 1, 9, 5, 3, 6, PAINT[s]); m.box(x - 1, y - 1, 15, 3, 3, 3, ROPE);
  for (const v of [y - 1, y + 1]) for (const u of [x - 1, x + 1]) m.set(u, v, 16, DARK);
  m.box(x - 2, y - 2, 14, 5, 1, 1, WHITE);
  beam(m, x + 1, y + 2, 14, x + 4, y + 2, 10, GOLD);
  m.box(x - 1, y + 2, 14, 3, 1, 1, GOLD);
  m.disc(x, y, 18, 4, STRAW); m.disc(x, y, 19, 2, WOOD); m.disc(x, y, 20, 2, STRAW);
  return m;
}

// Nothing reaches over the road, even at the eaves.
export function toll(along = 'x') {
  const m = yard(GRASS, 29, 3);
  m.box(0, 9, 0, 27, 9, 1, null);
  m.box(6, 2, 1, 15, 5, 11, LIME); m.box(6, 2, 1, 15, 5, 2, BLUE);
  for (const y of [2, 6]) {
    m.box(9, y, 5, 9, 1, 5, BLUE); m.box(10, y, 6, 7, 1, 3, DARK);
    m.box(13, y, 6, 1, 1, 3, ROPE);
  }
  m.box(8, 7, 4, 11, 2, 1, WOOD);
  for (const x of [7, 19]) m.box(x, 6, 1, 1, 1, 10, BARK);
  for (const x of [6, 20]) {
    m.box(x, 3, 4, 1, 3, 6, BLUE); m.box(x, 4, 5, 1, 1, 4, DARK);
  }
  for (const x of [9, 15, 17]) m.disc(x, 7, 5, 1, GOLD);
  roof(m, 6, 2, 12, 15, 5, 2);
  for (const x of [3, 22]) for (const y of [6, 18]) {
    m.box(x, y, 1, 2, 2, 15, (u, v, z) => z % 6 < 3 ? WHITE : RED);
    m.box(x, y, 16, 2, 2, 2, GOLD);
  }
  table(m, 9, 19, 9, 5, 5); bale(m, 10, 19, 6, STRAW);
  for (const x of [5, 21]) sack(m, x, 23, 1);
  return along === 'y' ? m.turned(1) : m;
}

export function spikes(joins = 0) {
  const m = new Blocks(9, 9, 16);
  function stake(x, y, h) {
    m.box(x - 1, y - 1, 0, 3, 3, h - 2, WOOD);
    m.box(x - 1, y - 1, h - 4, 3, 3, 1, ROPE);
    m.disc(x, y, h - 2, 1, PINE);
    for (const a of [-1, 1]) m.box(x + a, y, 0, 1, 1, h - 4, BARK); m.box(x, y, h - 1, 1, 1, 2, PINE);
  }
  stake(4, 4, 14);
  for (const [bit, a, b] of [[1, 3, 0], [2, 0, 3], [4, -3, 0], [8, 0, -3]]) {
    if (joins & bit) stake(4 + a, 4 + b, 10);
  }
  return m;
}

// The small helpers all look towards +x.
function legs(m, c, h) {
  for (const x of [1, 5]) for (const y of [1, 3]) {
    m.box(x, y, 0, 1, 1, h, c); m.set(x, y, 0, DARK);
  }
}

export function horse() {
  const m = new Blocks(9, 5, 12), c = '#A4522C';
  legs(m, c, 4); m.box(1, 1, 4, 5, 3, 3, c);
  m.box(5, 1, 5, 2, 3, 5, c); m.box(6, 1, 8, 3, 3, 2, c);
  m.box(8, 1, 7, 1, 3, 2, BARK); m.set(8, 2, 9, WHITE);
  m.box(1, 2, 6, 1, 1, 1, DARK); m.set(0, 2, 1, DARK);
  m.box(2, 1, 6, 2, 3, 1, '#723B25'); m.box(5, 2, 9, 1, 1, 2, DARK);
  m.box(4, 2, 6, 1, 1, 4, DARK); m.box(0, 2, 2, 1, 1, 5, DARK);
  for (const y of [1, 3]) { m.set(7, y, 9, DARK); m.set(6, y, 10, c); }
  return m;
}

export function otter() {
  const m = new Blocks(9, 5, 6);
  m.box(2, 1, 1, 5, 3, 2, '#774429'); m.box(1, 2, 1, 1, 1, 1, BARK); m.set(0, 1, 0, BARK); m.box(0, 2, 0, 3, 1, 1, BARK);
  m.box(6, 1, 1, 2, 3, 2, '#E2AE73'); m.box(6, 1, 3, 2, 3, 2, WOOD); m.box(8, 1, 2, 1, 3, 2, ROPE); m.set(8, 2, 3, DARK);
  for (const y of [1, 3]) {
    for (const x of [3, 6]) m.set(x, y, 0, DARK);
    m.set(7, y, 4, DARK); m.set(6, y, 5, BARK);
  }
  return m;
}

export function goat() {
  const m = new Blocks(9, 5, 11);
  legs(m, BARK, 3); m.box(1, 1, 3, 6, 3, 3, WHITE);
  m.box(6, 1, 5, 2, 3, 3, WHITE); m.box(8, 1, 5, 1, 3, 1, BARK);
  m.box(5, 1, 3, 1, 3, 3, RED); m.set(5, 2, 2, GOLD); m.set(0, 2, 6, WHITE);
  m.box(8, 2, 3, 1, 1, 2, ROPE); m.set(0, 2, 5, WHITE);
  for (const y of [1, 3]) { m.set(7, y, 6, DARK); beam(m, 6, y, 8, 4, y, 10, BARK); }
  return m;
}

export function raven() {
  const m = new Blocks(9, 5, 9), c = '#202139';
  for (const y of [1, 3]) m.box(4, y, 0, 1, 1, 3, IRON);
  m.ball(4, 2, 4, 2, c); for (const y of [0, 4]) m.box(2, y, 4, 3, 1, 1, '#414267'); m.box(0, 1, 3, 4, 3, 1, c);
  m.box(5, 1, 5, 2, 3, 3, c); m.box(7, 2, 6, 2, 1, 1, IRON); m.set(8, 2, 5, IRON);
  for (const y of [1, 3]) m.set(6, y, 6, GOLD);
  return m;
}

export function owl() {
  const m = new Blocks(7, 5, 10);
  for (const y of [1, 3]) m.box(2, y, 0, 3, 1, 1, GOLD);
  m.ball(3, 2, 3, 2, WOOD); m.box(4, 1, 2, 1, 3, 3, WHITE);
  for (const y of [0, 4]) m.box(2, y, 2, 2, 1, 3, BARK); m.box(1, 0, 5, 5, 5, 4, WOOD);
  m.box(5, 0, 5, 1, 5, 3, ROPE); m.set(6, 2, 5, GOLD);
  for (const y of [1, 3]) { m.box(5, y, 6, 1, 1, 2, GOLD); m.set(5, y, 6, DARK); m.set(4, y, 9, BARK); }
  return m;
}

export function bee() {
  const m = new Blocks(9, 5, 9);
  for (const [x, y, z] of [[2, 3, 3], [6, 1, 5]]) {
    m.box(x, y, 0, 1, 1, z, REED); m.disc(x, y, z, 1, x === 2 ? RED : '#A377ED');
    m.box(x - 1, y, z + 1, 3, 1, 1, GOLD); m.set(x, y, z + 1, DARK);
    m.box(x, y - 1, z + 2, 1, 3, 1, WHITE); m.set(x, y - 1, z + 3, WHITE); m.set(x, y + 1, z + 3, WHITE); m.set(x + 2, y, z + 1, DARK);
  }
  return m;
}

export function hare() {
  const m = new Blocks(8, 5, 11);
  m.ball(3, 2, 2, 2, PINE); m.set(0, 2, 2, WHITE); m.set(0, 2, 3, WHITE); m.box(5, 2, 1, 1, 1, 3, ROPE);
  m.box(5, 1, 3, 2, 3, 3, PINE); m.set(7, 2, 4, BARK);
  for (const y of [1, 3]) {
    m.box(2, y, 0, 5, 1, 1, ROPE); m.set(6, y, 5, DARK);
    m.box(5, y, 6, 1, 1, 3, BARK); m.box(4, y, 8, 1, 1, 3, BARK); m.set(5, y, 7, '#DF9477');
  }
  return m;
}
