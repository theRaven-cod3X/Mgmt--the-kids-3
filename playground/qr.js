// A QR code maker with no dependencies: text in, a square of dark and light modules out.
// It follows the public standard (ISO/IEC 18004): byte mode (any text, as UTF-8), versions 1 to 40, the four
// levels of error correction, and the mask with the lowest penalty. Nothing is sent anywhere: it is arithmetic.
// "QR Code" is a registered trademark of DENSO WAVE INCORPORATED.
//
//   qrCode('hello')            → { size, version, level, mask, dark(x, y) }
//   qrSvg('hello', { … })      → an <svg> string, crisp at any size
//
// A code can lose part of itself and still be read. `level` says how much: 'L' about 7%, 'M' 15% (the default),
// 'Q' 25%, 'H' 30%. More protection means more modules for the same text.

/** @typedef {'L' | 'M' | 'Q' | 'H'} Level */
/**
 * A finished code: `dark(x, y)` says whether a module is dark (outside the square it is light).
 * @typedef {{ size: number, version: number, level: Level, mask: number, cells: Uint8Array, dark: (x: number, y: number) => boolean }} QrCode
 */
/** @type {Record<Level, { row: number, bits: number }>} */
const LEVELS = { L: { row: 0, bits: 1 }, M: { row: 1, bits: 0 }, Q: { row: 2, bits: 3 }, H: { row: 3, bits: 2 } };
// From the standard, by version (index 0 is unused): error-correction codewords in each block, and how many blocks.
const ECC_PER_BLOCK = [
  [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  [0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [0, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
];
const BLOCKS = [
  [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  [0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  [0, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
];

// ---------- arithmetic in the field of 256 elements (x^8 + x^4 + x^3 + x^2 + 1) ----------
/** @param {number} x @param {number} y @returns {number} */
const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z; };
// The polynomial a block is divided by, and the remainder of that division: the block's error-correction codewords.
/** @param {number} degree @returns {number[]} */
function divisor(degree) {
  const d = new Array(degree).fill(0); d[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) { d[j] = mul(d[j], root); if (j + 1 < degree) d[j] ^= d[j + 1]; }
    root = mul(root, 2);
  }
  return d;
}
/** @param {Iterable<number>} data @param {number} degree @returns {number[]} */
export function errorCorrection(data, degree) {
  const d = divisor(degree), rest = new Array(degree).fill(0);
  for (const byte of data) { const factor = byte ^ /** @type {number} */ (rest.shift()); rest.push(0); for (let i = 0; i < degree; i++) rest[i] ^= mul(d[i], factor); }
  return rest;
}

// ---------- how much fits ----------
/** @param {number} version */
const sizeOf = (version) => 17 + 4 * version;
// Modules left for data and error correction once the fixed patterns are drawn.
/** @param {number} version @returns {number} */
function rawModules(version) {
  let n = (16 * version + 128) * version + 64;
  if (version >= 2) { const a = Math.floor(version / 7) + 2; n -= (25 * a - 10) * a - 55; if (version >= 7) n -= 36; }
  return n;
}
/** @param {number} version @param {Level} level @returns {number} */
const dataCodewords = (version, level) => Math.floor(rawModules(version) / 8) - ECC_PER_BLOCK[LEVELS[level].row][version] * BLOCKS[LEVELS[level].row][version];
// The most bytes of text a code of this version and level can carry.
/** @type {(version: number, level?: Level) => number} */
export const capacity = (version, level = 'M') => dataCodewords(version, level) - (version < 10 ? 2 : 3);
// Where the small alignment squares sit, along one side.
/** @param {number} version @returns {number[]} */
function alignmentPlaces(version) {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2, size = sizeOf(version);
  const step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
  const places = [6];
  for (let at = size - 7; places.length < count; at -= step) places.splice(1, 0, at);
  return places;
}

// ---------- text to codewords ----------
/** @param {number[]} bytes @param {number} version @param {Level} level @returns {number[]} */
function codewordsFor(bytes, version, level) {
  const room = dataCodewords(version, level), bits = /** @type {number[]} */ ([]);
  /** @param {number} value @param {number} length */
  const push = (value, length) => { for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
  push(4, 4); // byte mode
  push(bytes.length, version < 10 ? 8 : 16);
  for (const b of bytes) push(b, 8);
  push(0, Math.min(4, room * 8 - bits.length)); // the end mark, as much of it as fits
  while (bits.length % 8) bits.push(0);
  /** @type {number[]} */
  const out = [];
  for (let i = 0; i < bits.length; i += 8) out.push(bits.slice(i, i + 8).reduce((v, b) => (v << 1) | b, 0));
  for (let pad = 0xEC; out.length < room; pad ^= 0xEC ^ 0x11) out.push(pad); // the standard's two filler bytes, in turn
  return out;
}
// Split the data into blocks, give every block its error correction, and deal the blocks out like cards.
/** @param {number[]} data @param {number} version @param {Level} level @returns {number[]} */
function interleave(data, version, level) {
  const row = LEVELS[level].row, blocks = BLOCKS[row][version], ecc = ECC_PER_BLOCK[row][version];
  const total = Math.floor(rawModules(version) / 8), short = blocks - (total % blocks), shortLength = Math.floor(total / blocks) - ecc;
  /** @type {{ data: number[], ecc: number[] }[]} */
  const parts = [];
  for (let i = 0, at = 0; i < blocks; i++) {
    const length = shortLength + (i < short ? 0 : 1), block = data.slice(at, at + length);
    at += length;
    parts.push({ data: block, ecc: errorCorrection(block, ecc) });
  }
  /** @type {number[]} */
  const out = [];
  for (let i = 0; i <= shortLength; i++) for (const p of parts) if (i < p.data.length) out.push(p.data[i]);
  for (let i = 0; i < ecc; i++) for (const p of parts) out.push(p.ecc[i]);
  return out;
}

// ---------- the square ----------
// The eight masks of the standard: which modules are flipped, by column x and row y.
/** @type {((x: number, y: number) => boolean)[]} */
const MASKS = [
  (x, y) => (x + y) % 2 === 0, (_x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];
// The 15 bits that say which level and mask a code uses, and the 18 bits that name a big code's version.
/** @param {Level} level @param {number} mask @returns {number} */
export function formatBits(level, mask) {
  const data = (LEVELS[level].bits << 3) | mask;
  let rest = data;
  for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
  return ((data << 10) | rest) ^ 0x5412;
}
/** @param {number} version @returns {number} */
export function versionBits(version) {
  let rest = version;
  for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >>> 11) * 0x1F25);
  return (version << 12) | rest;
}
/** @param {number[]} codewords @param {number} version @param {Level} level @param {number} mask */
function build(codewords, version, level, mask) {
  const size = sizeOf(version), cells = new Uint8Array(size * size), fixed = new Uint8Array(size * size);
  /** @param {number} x @param {number} y @param {boolean} dark */
  const set = (x, y, dark) => { cells[y * size + x] = dark ? 1 : 0; fixed[y * size + x] = 1; };
  // the two timing lines
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  // three finder squares, each with its light border
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy, far = Math.max(Math.abs(dx), Math.abs(dy));
      if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, far !== 2 && far !== 4);
    }
  }
  // the small alignment squares, wherever a finder is not already
  const places = alignmentPlaces(version), last = places.length - 1;
  places.forEach((cy, i) => places.forEach((cx, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  // level and mask, written twice
  const format = formatBits(level, mask), bit = (/** @type {number} */ value, /** @type {number} */ i) => ((value >>> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) set(8, i, bit(format, i));
  set(8, 7, bit(format, 6)); set(8, 8, bit(format, 7)); set(7, 8, bit(format, 8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(format, i));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(format, i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(format, i));
  set(8, size - 8, true); // one module that is always dark
  // the version, written twice, on codes big enough to need it
  if (version >= 7) {
    const v = versionBits(version);
    for (let i = 0; i < 18; i++) { const a = size - 11 + (i % 3), b = Math.floor(i / 3); set(a, b, bit(v, i)); set(b, a, bit(v, i)); }
  }
  // the codewords, snaking up and down in pairs of columns from the bottom right corner
  let n = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - step : step;
        if (fixed[y * size + x]) continue;
        const dark = n < codewords.length * 8 && ((codewords[n >>> 3] >>> (7 - (n & 7))) & 1) === 1;
        n++;
        cells[y * size + x] = (dark ? 1 : 0) ^ (MASKS[mask](x, y) ? 1 : 0);
      }
    }
  }
  return { size, cells };
}
// How hard a finished square is to read: the lower, the better (the four rules of the standard).
/** @param {{ size: number, cells: Uint8Array }} square @returns {number} */
function penalty({ size, cells }) {
  let points = 0, dark = 0;
  /** @param {number} x @param {number} y */
  const at = (x, y) => cells[y * size + x];
  for (let k = 0; k < 2; k++) { // rows, then columns
    for (let a = 0; a < size; a++) {
      let run = 1, line = 0;
      for (let b = 0; b < size; b++) {
        const now = k ? at(a, b) : at(b, a);
        if (b > 0) { if (now === (k ? at(a, b - 1) : at(b - 1, a))) { run++; if (run === 5) points += 3; else if (run > 5) points++; } else run = 1; }
        line = ((line << 1) | now) & 0x7FF;
        if (b >= 10 && (line === 0x5D0 || line === 0x05D)) points += 40; // a pattern that looks like a finder
      }
    }
  }
  for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) { const c = at(x, y); if (c === at(x + 1, y) && c === at(x, y + 1) && c === at(x + 1, y + 1)) points += 3; }
  for (const c of cells) dark += c;
  points += Math.max(0, Math.ceil(Math.abs(dark * 20 - size * size * 10) / (size * size)) - 1) * 10;
  return points;
}

// ---------- the two things to call ----------
/** @param {string | Iterable<number>} text @returns {number[]} */
const bytesOf = (text) => (typeof text === 'string' ? [...new TextEncoder().encode(text)] : [...text]);
// The smallest code that holds `text` at `level`. Throws when the text is too long for any code.
/**
 * @param {string | Iterable<number>} text
 * @param {{ level?: Level, minVersion?: number, mask?: number | null }} [options]
 * @returns {QrCode}
 */
export function qrCode(text, { level = 'M', minVersion = 1, mask = null } = {}) {
  if (!LEVELS[level]) throw new Error('level must be L, M, Q or H');
  const bytes = bytesOf(text);
  let version = Math.max(1, Math.min(40, minVersion));
  while (version <= 40 && capacity(version, level) < bytes.length) version++;
  if (version > 40) throw new Error('too long for a QR code');
  const words = interleave(codewordsFor(bytes, version, level), version, level);
  /** @type {{ size: number, cells: Uint8Array, mask: number, points: number } | null} */
  let best = null;
  for (let m = 0; m < 8; m++) {
    if (mask !== null && m !== mask) continue;
    const square = build(words, version, level, m), points = penalty(square);
    if (!best || points < best.points) best = { ...square, mask: m, points };
  }
  const found = /** @type {NonNullable<typeof best>} */ (best); // one of the eight masks always wins
  const { size, cells } = found;
  return { size, version, level, mask: found.mask, cells, dark: (x, y) => x >= 0 && y >= 0 && x < size && y < size && cells[y * size + x] === 1 };
}
// The code as a picture. `quiet` is the light border every reader needs (4 modules by the standard).
/**
 * @param {string | Iterable<number>} text
 * @param {{ level?: Level, quiet?: number, dark?: string, light?: string, label?: string }} [options]
 * @returns {string}
 */
export function qrSvg(text, { level = 'M', quiet = 4, dark = '#000', light = '#fff', label = '' } = {}) {
  const code = qrCode(text, { level }), side = code.size + quiet * 2;
  let path = '';
  for (let y = 0; y < code.size; y++) {
    for (let x = 0; x < code.size; x++) {
      if (!code.dark(x, y)) continue;
      let run = 1; while (code.dark(x + run, y)) run++;
      path += `M${x + quiet} ${y + quiet}h${run}v1h-${run}z`;
      x += run - 1;
    }
  }
  const name = label ? ` role="img" aria-label="${String(label).replace(/[&<>"]/g, (c) => /** @type {Record<string, string>} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])}"` : ' aria-hidden="true"';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}" shape-rendering="crispEdges"${name}><rect width="${side}" height="${side}" fill="${light}"/><path d="${path}" fill="${dark}"/></svg>`;
}
