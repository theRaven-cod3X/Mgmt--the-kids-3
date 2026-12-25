// Models made of small cubes. A cube stands on one fine square, so a home of 27 by 27 fine squares really has that many.
// A model can be drawn from any of four sides, and it throws its own shadow. No rules here, only shapes and light.

export const luck = (x, y, s = 0) => { let h = Math.imul(x + 101, 0x9E3779B1) ^ Math.imul(y + 77, 0x85EBCA77) ^ Math.imul(s + 5, 0xC2B2AE3D); h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
const parts = (c) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
/** Mixes a list of colours, so a wall or a meadow is never quite even. */
export const mixed = (...colours) => (x, y, z) => colours[Math.floor(luck(x * 7 + z * 3, y * 5 - z, 17) * colours.length)];

export class Blocks {
  constructor(wide, deep, high) {
    this.wide = wide; this.deep = deep; this.high = high;
    this.cubes = new Uint8Array(wide * deep * high); // the number of a colour and one, or 0 for air
    this.palette = []; this.known = new Map();
  }
  colour(c) { let n = this.known.get(c); if (!n) { this.palette.push(parts(c)); n = this.palette.length; if (n > 255) throw new Error('too many colours in one model'); this.known.set(c, n); } return n; }
  has(x, y, z) { return z >= 0 && x >= 0 && y >= 0 && x < this.wide && y < this.deep && z < this.high && this.cubes[(z * this.deep + y) * this.wide + x] > 0; }
  /** Sets one cube. A colour can be a function of the place, and null takes the cube away. */
  set(x, y, z, c) {
    if (x < 0 || y < 0 || z < 0 || x >= this.wide || y >= this.deep || z >= this.high) return;
    if (typeof c === 'function') c = c(x, y, z);
    this.cubes[(z * this.deep + y) * this.wide + x] = c ? this.colour(c) : 0;
  }
  box(x, y, z, w, d, h, c) { for (let k = 0; k < h; k++) for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, z + k, c); }
  ball(x, y, z, r, c, flat = 1) { for (let k = -r; k <= r; k++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j + (k / flat) ** 2 <= r * r + r * 0.6) this.set(Math.round(x + i), Math.round(y + j), Math.round(z + k), c); }
  disc(x, y, z, r, c) { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + r * 0.6) this.set(x + i, y + j, z, c); }
  /** Puts another model into this one. */
  add(m, x, y, z = 0) {
    for (let k = 0; k < m.high; k++) for (let j = 0; j < m.deep; j++) for (let i = 0; i < m.wide; i++) {
      const c = m.cubes[(k * m.deep + j) * m.wide + i];
      if (c) { const [r, g, b] = m.palette[c - 1]; this.set(x + i, y + j, z + k, `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`); }
    }
  }
  /** The same model after a quarter turn or more. */
  turned(turn) {
    turn = ((turn % 4) + 4) % 4;
    if (!turn) return this;
    const odd = turn % 2, m = new Blocks(odd ? this.deep : this.wide, odd ? this.wide : this.deep, this.high);
    m.palette = this.palette; m.known = this.known;
    for (let z = 0; z < this.high; z++) for (let y = 0; y < this.deep; y++) for (let x = 0; x < this.wide; x++) {
      const [u, v] = turn === 1 ? [this.deep - 1 - y, x] : turn === 2 ? [this.wide - 1 - x, this.deep - 1 - y] : [y, this.wide - 1 - x];
      m.cubes[(z * m.deep + v) * m.wide + u] = this.cubes[(z * this.deep + y) * this.wide + x];
    }
    return m;
  }
  /** The lower part of the model, as far as it is built: from 0 for nothing to 1 for all of it. */
  risen(part) {
    const m = new Blocks(this.wide, this.deep, this.high), most = Math.max(...this.tops()), n = this.wide * this.deep * Math.round(most * part);
    m.palette = [...this.palette]; m.known = new Map(this.known); m.cubes.set(this.cubes.subarray(0, n));
    return m;
  }
  /** How high each column is. */
  tops() {
    const t = new Uint8Array(this.wide * this.deep);
    for (let i = 0; i < t.length; i++) for (let z = this.high - 1; z >= 0; z--) if (this.cubes[z * t.length + i]) { t[i] = z + 1; break; }
    return t;
  }
  /** Draws the model with the furthest corner of its floor at (ox, oy). `f` is how wide a fine square is, `q` how flat it
   * looks, and `up` how tall a cube is, in the points of the canvas. `snow` lies on everything that is open to the sky. */
  draw(pen, ox, oy, f, q, up, snow = false) { for (const _ of this.paint(pen, ox, oy, f, q, up, snow)); }
  /** The same, but it rests after each row, so that a big model can be drawn over a few pictures. */
  *paint(pen, ox, oy, f, q, up, snow = false) {
    const { wide: W, deep: D, high: H, cubes, palette } = this, floor = W * D, tops = this.tops(), a = f / 2, b = f * q / 2;
    const dark = (x, y, z) => { for (let k = 1; k < 70; k++) { const u = x - k, v = y + (k >> 1); if (u < 0 || v >= D) return false; if (tops[v * W + u] > z + k * 0.85) return true; } return false; }; // the sun stands on the left
    const WHITE = [236, 243, 248], inks = new Map();
    const ink = (c, k) => { const key = c * 2048 + Math.round(k * 1000); let s = inks.get(key); if (!s) { const [r, g, e] = c < 0 ? WHITE : palette[c - 1], n = (v) => Math.min(255, v * k) | 0; inks.set(key, s = `rgb(${n(r)},${n(g)},${n(e)})`); } return s; };
    const face = (c, k, p) => { pen.fillStyle = pen.strokeStyle = ink(c, k); pen.beginPath(); pen.moveTo(p[0], p[1]); pen.lineTo(p[2], p[3]); pen.lineTo(p[4], p[5]); pen.lineTo(p[6], p[7]); pen.closePath(); pen.fill(); pen.stroke(); };
    pen.lineWidth = 0.6;
    for (let s = 0; s < W + D - 1; s++, yield) for (let x = Math.max(0, s - D + 1); x <= Math.min(s, W - 1); x++) {
      const y = s - x, i = y * W + x, sx = ox + (x - y) * a, sy = oy + (x + y) * b;
      for (let z = 0; z < tops[i]; z++) {
        const c = cubes[z * floor + i];
        if (!c) continue;
        const top = z + 1 >= H || !cubes[(z + 1) * floor + i], left = y + 1 >= D || !cubes[z * floor + i + W], right = x + 1 >= W || !cubes[z * floor + i + 1];
        if (!top && !left && !right) continue;
        const lo = sy - z * up, hi = lo - up;
        if (left) { const near = y + 1 < D ? tops[i + W] : 0; face(c, (z === near ? 0.8 : 0.93) * (y + 1 < D && dark(x, y + 1, z) ? 0.8 : 1), [sx - a, hi + b, sx, hi + 2 * b, sx, lo + 2 * b, sx - a, lo + b]); }
        if (right) { const near = x + 1 < W ? tops[i + 1] : 0; face(c, z === near ? 0.56 : 0.66, [sx, hi + 2 * b, sx + a, hi + b, sx + a, lo + b, sx, lo + 2 * b]); }
        if (top) {
          let k = dark(x, y, z + 1) ? 0.72 : 1.08;
          for (const n of [i - 1, i + 1, i - W, i + W]) if (tops[n] > z + 1) k -= 0.035;
          face(snow && z + 1 === tops[i] ? -1 : c, k, [sx, hi, sx + a, hi + b, sx, hi + 2 * b, sx - a, hi + b]);
        }
      }
    }
  }
}
