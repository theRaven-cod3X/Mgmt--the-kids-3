// Draws the city at a slant, from any of four sides. All pictures are drawn here, square by square.
import { KINDS, LAND, SIZE, angry, doing, ground, ruined, wide } from './city-rules.js';

export const ZOOMS = [20, 32, 50, 78]; // how wide a square is, in points
export const TILTS = [0.36, 0.5, 0.7]; // how flat a square looks: from low, slanted, from high
const TOP = { sea: '#2F7DB5', beach: '#EAD9A0', grass: '#86B558', soil: '#A98A50', slope: '#A3BC5A', forest: '#5F9A4B', rock: '#A59C8B', marble: '#EDE9E0', copper: '#B98463', iron: '#7E7A80', gold: '#C9B04A' };
export const MAP = { ...TOP, home: '#D8683A', road: '#F0DFB6', market: '#FFF3DD', other: '#6A3F86' };
const ROOF = { thrives: '#E2762F', fades: '#8B95AA', crowded: '#B3262B' };

const shade = (c, k) => { const n = parseInt(c.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(k < 1 ? v * k : v + (255 - v) * (k - 1)))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
const luck = (x, y, s = 0) => { let h = Math.imul(x + 101, 0x9E3779B1) ^ Math.imul(y + 77, 0x85EBCA77) ^ Math.imul(s + 5, 0xC2B2AE3D); h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 13; return (h >>> 0) / 4294967296; };

export class Picture {
  constructor(canvas) {
    this.canvas = canvas;
    this.pen = canvas.getContext('2d');
    this.floor = document.createElement('canvas'); // the land without buildings, kept while the view stays
    this.view = { x: 13, y: 12, turn: 0, zoom: 2, tilt: 1 };
  }
  fit() {
    const r = this.canvas.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(r.width * d), h = Math.round(r.height * d);
    this.dpr = d;
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
  }
  // ---------- places ----------
  spin(x, y, turn = this.view.turn) { return turn === 0 ? [x, y] : turn === 1 ? [SIZE - y, x] : turn === 2 ? [SIZE - x, SIZE - y] : [y, SIZE - x]; }
  back(u, v) { return this.spin(u, v, (4 - this.view.turn) % 4); }
  /** The corner of a block of squares that lies furthest back in this view. */
  corner(x, y, w = 1) { const a = this.spin(x, y), b = this.spin(x + w, y + w); return [Math.min(a[0], b[0]), Math.min(a[1], b[1])]; }
  set() {
    const { view } = this;
    this.tw = ZOOMS[view.zoom] * this.dpr;
    this.q = TILTS[view.tilt];
    this.up = Math.sqrt(1 - this.q * this.q) / 0.866; // how tall things look from here
    this.lift = this.tw * 0.17 * this.up;
    this.s = this.tw / 48;
    const [u, v] = this.spin(view.x, view.y);
    this.ox = this.canvas.width / 2 - (u - v) * this.tw / 2;
    this.oy = this.canvas.height / 2 - (u + v) * this.tw * this.q / 2 + this.lift * 2;
  }
  at(u, v, z = 0) { return [this.ox + (u - v) * this.tw / 2, this.oy + (u + v) * this.tw * this.q / 2 - z]; }
  level(x, y) { return x < 0 || y < 0 || x >= SIZE || y >= SIZE ? 0 : LAND[y * SIZE + x].height; }
  /** The level of a square given as the view sees it. */
  seen(u, v) { const [x, y] = this.back(u + 0.5, v + 0.5); return this.level(Math.floor(x), Math.floor(y)); }
  /** The square under a point of the canvas, the one in front if several are. */
  pick(px, py) {
    for (let s = 2 * SIZE - 2; s >= 0; s--) for (let u = Math.max(0, s - SIZE + 1); u <= Math.min(s, SIZE - 1); u++) {
      const v = s - u, [cx, cy] = this.at(u + 0.5, v + 0.5, this.seen(u, v) * this.lift);
      if (Math.abs(px - cx) / (this.tw / 2) + Math.abs(py - cy) / (this.tw * this.q / 2) <= 1) { const [x, y] = this.back(u + 0.5, v + 0.5); return [Math.floor(x), Math.floor(y)]; }
    }
    return null;
  }
  /** Where the middle of the canvas goes when it is dragged by so many points. */
  drag(dx, dy) {
    const a = dx / (this.tw / 2), b = dy / (this.tw * this.q / 2), [u, v] = this.spin(this.view.x, this.view.y);
    const [x, y] = this.back(u - (a + b) / 2, v - (b - a) / 2);
    this.go(x, y);
  }
  go(x, y) { this.view.x = Math.max(0, Math.min(SIZE, x)); this.view.y = Math.max(0, Math.min(SIZE, y)); }
  // ---------- shapes ----------
  poly(points, fill, stroke, width = 1) {
    const p = this.pen;
    p.beginPath();
    points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
    p.closePath();
    if (fill) { p.fillStyle = fill; p.fill(); }
    p.strokeStyle = stroke || fill; p.lineWidth = stroke ? width * this.dpr : 0.7; p.stroke();
  }
  flat(u, v, w, z, fill, stroke, width) { this.poly([this.at(u, v, z), this.at(u + w, v, z), this.at(u + w, v + w, z), this.at(u, v + w, z)], fill, stroke, width); }
  box(u, v, w, d, z, h, c, top) {
    const a = this.at.bind(this); h *= this.s * this.up;
    this.poly([a(u, v + d, z), a(u + w, v + d, z), a(u + w, v + d, z + h), a(u, v + d, z + h)], shade(c, 0.97));
    this.poly([a(u + w, v, z), a(u + w, v + d, z), a(u + w, v + d, z + h), a(u + w, v, z + h)], shade(c, 0.76));
    this.poly([a(u, v, z + h), a(u + w, v, z + h), a(u + w, v + d, z + h), a(u, v + d, z + h)], top || shade(c, 1.15));
    return z + h;
  }
  roof(u, v, w, d, z, h, c, front) {
    const a = this.at.bind(this), o = 0.06; h *= this.s * this.up;
    const l = a(u - o, v + d / 2, z + h), r = a(u + w + o, v + d / 2, z + h);
    this.poly([a(u - o, v - o, z), a(u + w + o, v - o, z), r, l], shade(c, 0.7));
    this.poly([a(u + w, v, z), a(u + w, v + d, z), a(u + w, v + d / 2, z + h)], shade(front, 0.8));
    this.poly([a(u - o, v + d + o, z), a(u + w + o, v + d + o, z), r, l], c);
  }
  hole(u, v, w, z, h, c) { h *= this.s * this.up; this.poly([this.at(u, v, z), this.at(u + w, v, z), this.at(u + w, v, z + h), this.at(u, v, z + h)], c); }
  shadow(u, v, w, z) { this.pen.globalAlpha = 0.22; this.poly([this.at(u + 0.1, v + w - 0.1, z), this.at(u + w + 0.3, v + w, z), this.at(u + w + 0.3, v + 0.35, z), this.at(u + w - 0.1, v + 0.1, z)], '#24130A'); this.pen.globalAlpha = 1; }
  blob(px, py, rx, ry, c) { const p = this.pen; p.fillStyle = c; p.beginPath(); p.ellipse(px, py, rx, ry, 0, 0, 7); p.fill(); }
  tree(u, v, z, tall, big = 1) {
    const [x, y] = this.at(u, v, z), s = this.s * big, k = this.up;
    this.pen.globalAlpha = 0.22; this.blob(x + 5 * s, y + 2 * s, 11 * s, 11 * s * this.q, '#24130A'); this.pen.globalAlpha = 1;
    this.pen.fillStyle = '#6E4A2C'; this.pen.fillRect(x - 1.5 * s, y - 8 * s * k, 3 * s, 9 * s * k);
    if (tall) { this.blob(x, y - 22 * s * k, 7 * s, 18 * s * k, '#2F6B45'); this.blob(x - 2 * s, y - 22 * s * k, 4 * s, 16 * s * k, '#3F8656'); }
    else for (const [a, b, r, c] of [[4, 13, 9, '#5D8A4A'], [-4, 15, 9, '#74A35A'], [0, 20, 8, '#8DBB6D']]) this.blob(x + a * s, y - b * s * k, r * s, r * s, c);
  }
  /** A donkey with its cart. */
  cart(u, v, z, load, [dx, dy]) {
    const s = this.s, [x, y] = this.at(u, v, z), [a, b] = this.at(u + dx * 0.42, v + dy * 0.42, z), p = this.pen;
    p.globalAlpha = 0.25; this.blob((x + a) / 2, (y + b) / 2 + s, 15 * s, 5 * s, '#24130A'); p.globalAlpha = 1;
    const donkey = () => { p.strokeStyle = '#6E655E'; p.lineWidth = 1.8 * s; p.beginPath(); for (const q of [-4, -2, 3, 5]) { p.moveTo(a + q * s, b - 6 * s); p.lineTo(a + q * s, b); } p.stroke(); this.blob(a, b - 8 * s, 7 * s, 4 * s, '#8F867E'); const h = Math.sign(a - x) || 1; this.blob(a + h * 7 * s, b - 13 * s, 3.4 * s, 2.6 * s, '#8F867E'); this.blob(a + h * 5 * s, b - 17 * s, 1.2 * s, 3 * s, '#6E655E'); };
    const wagon = () => { this.box(u - 0.17, v - 0.17, 0.34, 0.34, z + 5 * s, 6, '#A8713F'); if (load) for (const [e, f] of [[-3, 0], [3, 0], [0, -4]]) this.blob(x + e * s, y - 13 * s + f * s, 4 * s, 3.4 * s, load); for (const e of [-6, 6]) { this.blob(x + e * s, y - 3 * s, 4 * s, 4 * s, '#4D3320'); this.blob(x + e * s, y - 3 * s, 2.3 * s, 2.3 * s, '#C98F55'); } };
    if (b < y) { donkey(); wagon(); } else { wagon(); donkey(); }
  }
  person(u, v, z, c, load, kind) {
    const [x, y] = this.at(u, v, z), s = this.s, p = this.pen;
    p.globalAlpha = 0.25; this.blob(x + 2 * s, y, 5 * s, 2.5 * s, '#24130A'); p.globalAlpha = 1;
    p.fillStyle = c; p.beginPath(); p.moveTo(x - 4 * s, y); p.lineTo(x + 4 * s, y); p.lineTo(x + 2.5 * s, y - 10 * s); p.lineTo(x - 2.5 * s, y - 10 * s); p.fill();
    this.blob(x, y - 12.5 * s, 3 * s, 3 * s, '#E9B48F');
    if (load) this.blob(x, y - 18 * s, 4.6 * s, 3.8 * s, load === true ? '#C98F55' : load);
    if (kind === 'seller') { this.blob(x, y - 18 * s, 7 * s, 3 * s, '#8A5A30'); for (const [a, g] of [[-3, '#E9B23C'], [1, '#7FA544'], [4, '#8F3C6C']]) this.blob(x + a * s, y - 20 * s, 2.6 * s, 2.4 * s, g); }
    if (kind === 'player') { this.blob(x - 3 * s, y - 17 * s, 3 * s, 3 * s, '#FFFAF0'); this.blob(x + 3 * s, y - 17 * s, 3 * s, 3 * s, '#FFC857'); }
    if (kind === 'guard') { p.fillStyle = '#6B4A31'; p.fillRect(x + 5 * s, y - 24 * s, 1.6 * s, 24 * s); this.blob(x + 5.8 * s, y - 25 * s, 1.8 * s, 3.4 * s, '#DDE3EA'); this.blob(x - 3 * s, y - 6 * s, 4.5 * s, 4.5 * s, '#D8923E'); this.blob(x, y - 15 * s, 3.4 * s, 2 * s, '#D8923E'); }
    if (kind === 'trouble') this.sign(u, v, z + 26 * s, '!', '#B3262B', '#FFFFFF');
  }
  sign(u, v, z, text, back, ink) {
    const [x, y] = this.at(u, v, z), p = this.pen, r = Math.max(8 * this.dpr, 9 * this.s);
    this.blob(x, y, r, r, back); p.fillStyle = ink; p.font = `800 ${r * 1.45}px Nunito, sans-serif`; p.textAlign = 'center'; p.textBaseline = 'middle'; p.fillText(text, x, y + r * 0.08);
  }
  // ---------- buildings ----------
  item(city, i, u, v, z) {
    const w = wide(i.kind), k = KINDS[i.kind];
    if (i.left && i.kind !== 'road') {
      this.flat(u + 0.08, v + 0.08, w - 0.16, z + 1, '#C9A36A');
      for (const [a, b] of [[0.12, 0.12], [w - 0.18, 0.12], [0.12, w - 0.18], [w - 0.18, w - 0.18]]) this.box(u + a, v + b, 0.06, 0.06, z, 16, '#7A5230');
      const done = 1 - i.left / k.time;
      if (done) this.box(u + 0.2, v + 0.2, w - 0.4, w - 0.4, z, 14 * done, '#E9D9B8');
      const [x, y] = this.at(u + w / 2, v + w / 2, z + 26 * this.s), long = Math.max(20 * this.dpr, 26 * this.s) * (w > 1 ? 1.5 : 1), high = 5 * this.dpr;
      this.pen.fillStyle = '#24130A'; this.pen.fillRect(x - long / 2 - 1, y - 1, long + 2, high + 2); this.pen.fillStyle = '#79E8BE'; this.pen.fillRect(x - long / 2, y, long * done, high);
      return;
    }
    const wall = luck(i.x, i.y, 3) < 0.5 ? '#FBF3E4' : '#F0DCC8';
    const hut = (a, b, c, d, h, roof, r = 9) => { const top = this.box(u + a, v + b, c, d, z, h, wall); this.hole(u + a + c * 0.38, v + b + d, c * 0.24, z, h * 0.62, '#6B4A31'); this.roof(u + a, v + b, c, d, top, r, roof, wall); return top; };
    const pile = (a, b, c) => { const [x, y] = this.at(u + a, v + b, z), s = this.s; for (const [e, f, r] of [[-5, 0, 4], [4, 1, 4.5], [0, -4, 5]]) { this.blob(x + e * s, y + f * s - 2 * s, r * s, r * s, shade(c, 0.72)); this.blob(x + e * s - s, y + f * s - 3 * s, r * 0.7 * s, r * 0.7 * s, c); } };
    const mine = (c) => { this.shadow(u, v, 1, z); this.box(u + 0.1, v + 0.1, 0.8, 0.55, z, 22, '#6D6358'); this.hole(u + 0.3, v + 0.65, 0.4, z, 16, '#1B1118'); for (const a of [0.26, 0.66]) this.hole(u + a, v + 0.66, 0.07, z, 17, '#A87A4C'); pile(0.72, 0.88, c); };
    switch (i.kind) {
      case 'road': this.flat(u, v, 1, z + 0.5, i.left ? '#B99C63' : '#DCC492'); if (!i.left) this.flat(u + 0.12, v + 0.12, 0.76, z + 0.5, '#E9D5A6'); if (i.post) { this.box(u + 0.78, v + 0.12, 0.07, 0.07, z, 22, '#6B4326'); this.box(u + 0.6, v + 0.12, 0.34, 0.05, z + 15 * this.s * this.up, 6, '#F4E3C0'); } break;
      case 'home': this.home(city, i, u, v, z, wall); break;
      case 'stall': { this.shadow(u, v, 1, z); this.flat(u + 0.04, v + 0.04, 0.92, z + 0.5, '#E2CFA8'); const lift = z + 15 * this.s * this.up; for (const [a, b] of [[0.12, 0.16], [0.84, 0.16], [0.12, 0.62], [0.84, 0.62]]) this.box(u + a, v + b, 0.05, 0.05, z, 15, '#7A5230'); this.box(u + 0.14, v + 0.5, 0.74, 0.2, z, 7, '#A87A4C'); for (const [a, c] of [[0.25, '#E9B23C'], [0.5, '#7FA544'], [0.75, '#8F3C6C']]) { const [x, y] = this.at(u + a, v + 0.6, z + 9 * this.s * this.up); this.blob(x, y, 4 * this.s, 3 * this.s, c); } for (let k = 0; k < 4; k++) this.poly([this.at(u + 0.06 + k * 0.22, v + 0.1, lift + 5 * this.s), this.at(u + 0.28 + k * 0.22, v + 0.1, lift + 5 * this.s), this.at(u + 0.28 + k * 0.22, v + 0.78, lift), this.at(u + 0.06 + k * 0.22, v + 0.78, lift)], k % 2 ? '#FFF2D8' : '#2F8F83'); break; }
      case 'watch': { this.shadow(u, v, 1, z); const top = this.box(u + 0.2, v + 0.2, 0.6, 0.6, z, 34, '#D9CDB8'); this.hole(u + 0.4, v + 0.8, 0.2, z, 11, '#6B4A31'); this.hole(u + 0.42, v + 0.8, 0.16, z + 20 * this.s * this.up, 7, '#3A2C3F'); this.box(u + 0.12, v + 0.12, 0.76, 0.76, top, 4, '#EFE6D4'); for (const [a, b] of [[0.12, 0.12], [0.7, 0.12], [0.12, 0.7], [0.7, 0.7]]) this.box(u + a, v + b, 0.18, 0.18, top + 4 * this.s * this.up, 6, '#D9CDB8'); break; }
      case 'well': { this.flat(u + 0.1, v + 0.1, 0.8, z + 0.5, '#DCCBA2'); const [x, y] = this.at(u + 0.5, v + 0.5, z), s = this.s; this.blob(x, y, 15 * s, 15 * s * this.q, '#B9AB93'); this.blob(x, y - 6 * s * this.up, 15 * s, 15 * s * this.q, '#F4EAD6'); this.blob(x, y - 6 * s * this.up, 11 * s, 11 * s * this.q, '#58B6D8'); break; }
      case 'garden': this.flat(u + 0.05, v + 0.05, 0.9, z + 0.5, '#6FAE54'); this.tree(u + 0.3, v + 0.35, z, true, 0.7); this.tree(u + 0.68, v + 0.62, z, false, 0.7); for (const [a, b, c] of [[0.25, 0.75, '#E85C8A'], [0.5, 0.85, '#FFC857'], [0.8, 0.25, '#F4EAD6']]) { const [x, y] = this.at(u + a, v + b, z); this.blob(x, y - 2 * this.s, 2.4 * this.s, 2.4 * this.s, c); } break;
      case 'farm': { this.flat(u + 0.03, v + 0.03, 0.94, z + 0.5, '#B98A45'); const p = this.pen; for (let b = 0; b < 5; b++) for (let a = 0; a < 6; a++) { const [x, y] = this.at(u + 0.1 + a * 0.16, v + 0.12 + b * 0.19, z); p.fillStyle = (a + b) % 2 ? '#F2C14E' : '#DCA732'; p.fillRect(x - 1.6 * this.s, y - 7 * this.s * this.up, 3.2 * this.s, 8 * this.s * this.up); } break; }
      case 'bakery': { this.shadow(u, v, 1, z); hut(0.06, 0.1, 0.6, 0.72, 15, '#C2703D'); const [x, y] = this.at(u + 0.76, v + 0.62, z), s = this.s; this.blob(x, y - 5 * s, 9 * s, 8 * s, '#D9BE9A'); this.blob(x + s, y - 3 * s, 3.4 * s, 3.6 * s, '#2A1610'); this.blob(x + s, y - 2 * s, 2 * s, 1.8 * s, '#FF9A3D'); for (const [a, b] of [[0.2, 0.93], [0.36, 0.95]]) { const [e, f] = this.at(u + a, v + b, z); this.blob(e, f - 3 * s, 4 * s, 2.6 * s, '#DB9A4B'); } break; }
      case 'sawmill': this.shadow(u, v, 1, z); hut(0.06, 0.06, 0.56, 0.56, 14, '#8A6A3F'); for (let k = 0; k < 4; k++) this.box(u + 0.68, v + 0.12 + (k % 2) * 0.05, 0.24, 0.62, z + k * 3 * this.s * this.up, 3, k % 2 ? '#D3A06A' : '#E8BE86'); this.box(u + 0.1, v + 0.76, 0.6, 0.12, z, 6, '#B27A45', '#E8BE86'); break;
      case 'winepress': case 'oilpress': { const wine = i.kind === 'winepress', juice = wine ? '#7A2F5B' : '#8C9B3A', s = this.s; this.shadow(u, v, 1, z); hut(0.06, 0.06, 0.62, 0.5, 14, wine ? '#8F3C6C' : '#7D8F35'); const [x, y] = this.at(u + 0.62, v + 0.72, z); this.blob(x, y, 12 * s, 12 * s * this.q, '#7A5230'); this.blob(x, y - 6 * s * this.up, 12 * s, 12 * s * this.q, '#A8713F'); this.blob(x, y - 6 * s * this.up, 9.5 * s, 9.5 * s * this.q, juice); this.pen.fillStyle = '#5B4028'; this.pen.fillRect(x - s, y - 24 * s * this.up, 2 * s, 19 * s * this.up); for (const a of [0.12, 0.28]) { const [e, f] = this.at(u + a, v + 0.86, z); this.blob(e, f - 4 * s, 3.4 * s, 5 * s, '#B5643A'); this.blob(e, f - 9 * s, 1.8 * s, 1.4 * s, juice); } break; }
      case 'smithy': { this.shadow(u, v, 1, z); const top = hut(0.06, 0.08, 0.8, 0.6, 15, '#4E5566'); this.box(u + 0.1, v + 0.14, 0.18, 0.18, top, 14, '#8D6A55'); this.box(u + 0.56, v + 0.78, 0.24, 0.12, z, 6, '#5B616E', '#AEB6C4'); const [x, y] = this.at(u + 0.3, v + 0.86, z); this.blob(x, y - 3 * this.s, 5 * this.s, 4 * this.s, '#3A2C2A'); this.blob(x, y - 4 * this.s, 3 * this.s, 2.2 * this.s, '#FF9A3D'); break; }
      case 'fishery': { this.shadow(u, v, 1, z); hut(0.06, 0.1, 0.56, 0.56, 13, '#4F8FA8'); for (const a of [0.7, 0.92]) this.box(u + a, v + 0.2, 0.05, 0.05, z, 16, '#7A5230'); this.box(u + 0.7, v + 0.2, 0.26, 0.04, z + 14 * this.s * this.up, 2, '#7A5230'); for (const a of [0.76, 0.86]) { const [x, y] = this.at(u + a, v + 0.22, z + 9 * this.s * this.up); this.blob(x, y, 1.8 * this.s, 4 * this.s, '#C9DCE6'); } this.poly([this.at(u + 0.2, v + 0.78, z + 1), this.at(u + 0.8, v + 0.78, z + 1), this.at(u + 0.95, v + 0.88, z + 6 * this.s), this.at(u + 0.8, v + 0.98, z + 1), this.at(u + 0.2, v + 0.98, z + 1)], '#93623B', '#5B3A20'); break; }
      case 'pasture': { this.flat(u + 0.03, v + 0.03, 0.94, z + 0.5, '#8FC463'); for (const [a, b] of [[0.3, 0.3], [0.68, 0.45], [0.4, 0.72]]) { const [x, y] = this.at(u + a, v + b, z), s = this.s; this.pen.fillStyle = '#3A3330'; this.pen.fillRect(x - 3 * s, y - 3 * s, 1.4 * s, 4 * s); this.pen.fillRect(x + 2 * s, y - 3 * s, 1.4 * s, 4 * s); this.blob(x, y - 6 * s, 6 * s, 4.4 * s, '#FFFDF6'); this.blob(x + 5.5 * s, y - 8 * s, 2.3 * s, 2 * s, '#3A3330'); } for (let k = 0; k < 5; k++) { this.box(u + 0.04 + k * 0.215, v + 0.93, 0.05, 0.05, z, 7, '#A8713F'); this.box(u + 0.93, v + 0.04 + k * 0.215, 0.05, 0.05, z, 7, '#A8713F'); } break; }
      case 'weavery': { this.shadow(u, v, 1, z); hut(0.06, 0.06, 0.84, 0.56, 16, '#B25A7C'); for (const [a, c] of [[0.1, '#D8455A'], [0.38, '#3B7EA8'], [0.66, '#E9B23C']]) this.poly([this.at(u + a, v + 0.8, z + 13 * this.s * this.up), this.at(u + a + 0.22, v + 0.8, z + 13 * this.s * this.up), this.at(u + a + 0.22, v + 0.8, z + 2), this.at(u + a, v + 0.8, z + 2)], c); this.box(u + 0.06, v + 0.8, 0.86, 0.03, z + 13 * this.s * this.up, 1.5, '#7A5230'); break; }
      case 'claypit': this.flat(u + 0.05, v + 0.05, 0.9, z + 0.5, '#B5734A'); this.flat(u + 0.2, v + 0.2, 0.55, z + 0.6, '#8A4F30'); this.flat(u + 0.3, v + 0.3, 0.38, z + 0.7, '#6E3C24'); pile(0.8, 0.82, '#C98058'); this.box(u + 0.08, v + 0.74, 0.3, 0.16, z, 4, '#A8713F', '#C98058'); break;
      case 'pottery': { this.shadow(u, v, 1, z); hut(0.06, 0.06, 0.6, 0.62, 15, '#B5643A'); const s = this.s, [x, y] = this.at(u + 0.8, v + 0.34, z); this.blob(x, y - 6 * s, 7 * s, 9 * s, '#C98058'); this.blob(x, y - 3 * s, 2.6 * s, 3 * s, '#FF9A3D'); for (const [a, c] of [[0.2, '#B5643A'], [0.44, '#2B1B18'], [0.68, '#D8923E']]) { const [e, f] = this.at(u + a, v + 0.86, z); this.blob(e, f - 4 * s, 3.6 * s, 4.6 * s, c); this.blob(e, f - 9 * s, 2 * s, 1.6 * s, c); this.pen.fillStyle = '#F2D7A6'; this.pen.fillRect(e - 3 * s, f - 5 * s, 6 * s, 1.2 * s); } break; }
      case 'quay': { this.box(u + 0.04, v + 0.04, 0.92, 0.92, z, 5, '#A8713F', '#C99A66'); z += 5 * this.s * this.up; for (const [a, b, c] of [[0.12, 0.14, '#B27A45'], [0.36, 0.1, '#D3A06A'], [0.16, 0.42, '#C58A5A']]) this.box(u + a, v + b, 0.22, 0.22, z, 9, c); this.box(u + 0.78, v + 0.1, 0.07, 0.07, z, 34, '#6B4326'); this.poly([this.at(u + 0.8, v + 0.14, z + 34 * this.s * this.up), this.at(u + 0.3, v + 0.5, z + 26 * this.s * this.up), this.at(u + 0.8, v + 0.14, z + 24 * this.s * this.up)], '#C8553D'); for (const [a, c] of [[0.6, '#B5643A'], [0.78, '#8F3C6C']]) { const [x, y] = this.at(u + a, v + 0.76, z); this.blob(x, y - 4 * this.s, 3.4 * this.s, 5 * this.s, c); } break; }
      case 'camp': this.shadow(u, v, 1, z); hut(0.08, 0.08, 0.6, 0.6, 13, '#6B8F3C'); for (let r = 0; r < 2; r++) for (let a = 0; a < 3 - r; a++) this.box(u + 0.72, v + 0.15 + a * 0.22 + r * 0.11, 0.24, 0.2, z + r * 5 * this.s * this.up, 5, '#B27A45', '#D3A06A'); break;
      case 'quarry': this.box(u + 0.1, v + 0.1, 0.5, 0.5, z, 14, '#B9B2A5'); this.box(u + 0.6, v + 0.15, 0.3, 0.45, z, 7, '#CFC8BA'); this.box(u + 0.2, v + 0.62, 0.35, 0.25, z, 6, '#C4BCAE'); break;
      case 'marble': this.box(u + 0.08, v + 0.06, 0.84, 0.3, z, 24, '#DAD4C8', '#FFFDF6'); this.box(u + 0.08, v + 0.36, 0.84, 0.28, z, 15, '#DAD4C8', '#F3EEE3'); this.box(u + 0.08, v + 0.64, 0.6, 0.28, z, 7, '#DAD4C8', '#FFFDF6'); break;
      case 'copper': mine('#D07A3E'); break;
      case 'iron': mine('#8F96A6'); break;
      case 'gold': mine('#FFD23F'); break;
      case 'granary': this.shadow(u, v, 1, z); hut(0.08, 0.14, 0.84, 0.72, 22, '#C58A2B', 12); break;
      case 'forge': { this.shadow(u, v, 1, z); const top = hut(0.08, 0.2, 0.84, 0.68, 15, '#6A5A66'); this.box(u + 0.62, v + 0.3, 0.16, 0.16, top, 13, '#8D6A55'); pile(0.25, 0.98, '#D8923E'); break; }
      case 'vineyard': this.flat(u + 0.03, v + 0.03, 0.94, z + 0.5, '#93A651'); for (let b = 0; b < 3; b++) for (let a = 0; a < 4; a++) { const [x, y] = this.at(u + 0.14 + a * 0.24, v + 0.2 + b * 0.3, z), s = this.s; this.pen.fillStyle = '#5B4028'; this.pen.fillRect(x - s * 0.8, y - 8 * s, 1.6 * s, 9 * s); this.blob(x, y - 9 * s, 5 * s, 4.5 * s, b % 2 ? '#4F8A3E' : '#6AA24C'); this.blob(x + 1.5 * s, y - 7 * s, 2 * s, 2 * s, '#7A3B86'); } break;
      case 'grove': this.flat(u + 0.03, v + 0.03, 0.94, z + 0.5, '#B7B878'); for (const [a, b] of [[0.28, 0.28], [0.74, 0.3], [0.3, 0.74], [0.76, 0.76]]) { const [x, y] = this.at(u + a, v + b, z), s = this.s; this.pen.fillStyle = '#6E5A44'; this.pen.fillRect(x - 1.4 * s, y - 6 * s, 2.8 * s, 7 * s); this.blob(x, y - 11 * s, 8 * s, 7 * s, '#8FA37A'); this.blob(x - 2 * s, y - 13 * s, 5 * s, 4.5 * s, '#A9BB92'); } break;
      case 'shrine': this.shadow(u, v, 1, z); this.columns(u + 0.06, v + 0.12, 0.88, 0.76, z, 18, '#7A5AA0'); break;
      case 'theatre': { this.flat(u + 0.04, v + 0.04, 1.92, z + 0.5, '#E2CFA8'); const [x, y] = this.at(u + 1, v + 1, z); const s = this.s * 2; for (let r = 4; r > 0; r--) { const h = r * 4 * this.s * this.up; this.blob(x, y - h + 2, r * 8 * s * 0.62, r * 8 * s * 0.62 * this.q, r % 2 ? '#CFC2A6' : '#F0E6D0'); } this.blob(x, y, 8 * s * 0.7, 8 * s * 0.7 * this.q, '#D9A95C'); this.box(u + 0.7, v + 1.62, 0.7, 0.24, z, 14, '#F0E6D0'); break; }
      case 'temple': this.shadow(u, v, 3, z); this.columns(u + 0.12, v + 0.3, 2.76, 2.4, z, 36, '#3B7EA8'); break;
      case 'market': { this.flat(u, v, 2, z + 0.5, '#E9D8B4'); const [x, y] = this.at(u + 1, v + 1, z), s = this.s; this.blob(x, y, 20 * s, 20 * s * this.q, '#CFC2A6'); this.blob(x, y - 5 * s * this.up, 17 * s, 17 * s * this.q, '#58B6D8'); this.pen.fillStyle = '#FFFAF0'; this.pen.fillRect(x - 2 * s, y - 18 * s * this.up, 4 * s, 14 * s * this.up); for (const [a, b, c] of [[0.08, 0.08, '#D8733A'], [1.32, 0.08, '#3F8F86'], [0.08, 1.32, '#FFC857'], [1.32, 1.32, '#8F3C4C']]) { this.box(u + a + 0.06, v + b + 0.06, 0.48, 0.42, z, 7, '#A87A4C'); this.roof(u + a, v + b, 0.6, 0.55, z + 14 * s * this.up, 6, c, '#FFF2D8'); } break; }
    }
  }
  /** A home, from the shack to the mansion. */
  home(city, i, u, v, z, wall) {
    const word = city.party ? 'thrives' : doing(city, i).word, up = this.s * this.up, grey = word === 'fades';
    const roof = ROOF[word], white = grey ? '#D9D3CC' : wall;
    const window = (a, h, w = 0.12) => this.hole(u + a, v + 0.9, w, z + h * up, 6, '#4D3A2C');
    this.shadow(u, v, 1, z);
    if (ruined(i)) {
      this.flat(u + 0.1, v + 0.1, 0.8, z + 1, '#9B8A70');
      this.box(u + 0.14, v + 0.14, 0.62, 0.1, z, 9, '#8A755C'); this.box(u + 0.14, v + 0.24, 0.1, 0.4, z, 5, '#8A755C');
      for (const [a, b, c, e] of [[0.35, 0.4, 0.4, 0.08], [0.3, 0.62, 0.5, 0.07], [0.62, 0.3, 0.08, 0.5]]) this.box(u + a, v + b, c, e, z, 2, '#6B4A31');
    } else if (!i.level) {
      const top = this.box(u + 0.2, v + 0.22, 0.6, 0.56, z, 9, '#A98B66');
      this.hole(u + 0.42, v + 0.78, 0.17, z, 7, '#3E2A20');
      this.roof(u + 0.2, v + 0.22, 0.6, 0.56, top, 9, word === 'thrives' ? '#C9A24F' : roof, '#A98B66');
      this.box(u + 0.1, v + 0.76, 0.13, 0.13, z, 6, '#7A5230');
    } else if (i.level < 3) {
      const tall = i.level === 1 ? 14 : 25, top = this.box(u + 0.1, v + 0.1, 0.8, 0.8, z, tall, white);
      this.hole(u + 0.42, v + 0.9, 0.18, z, 9, '#2F6F9B');
      if (i.level > 1) { window(0.18, 13); window(0.68, 13); }
      this.roof(u + 0.1, v + 0.1, 0.8, 0.8, top, 9, roof, white);
    } else if (i.level === 3) {
      const top = this.box(u + 0.06, v + 0.06, 0.88, 0.84, z, 32, white);
      this.hole(u + 0.42, v + 0.9, 0.2, z, 10, '#2F8F83');
      for (const [a, h] of [[0.12, 8], [0.72, 8], [0.12, 21], [0.42, 21], [0.72, 21]]) window(a, h);
      this.poly([this.at(u + 0.34, v + 0.9, z + 15 * up), this.at(u + 0.7, v + 0.9, z + 15 * up), this.at(u + 0.72, v + 1.04, z + 10 * up), this.at(u + 0.32, v + 1.04, z + 10 * up)], '#E9B23C');
      this.roof(u + 0.06, v + 0.06, 0.88, 0.84, top, 8, roof, white);
    } else if (i.level === 4) {
      const back = this.box(u + 0.06, v + 0.06, 0.88, 0.5, z, 30, white);
      this.roof(u + 0.06, v + 0.06, 0.88, 0.5, back, 8, roof, white);
      const top = this.box(u + 0.06, v + 0.56, 0.88, 0.36, z, 15, white, '#E9C9A0');
      this.hole(u + 0.4, v + 0.92, 0.2, z, 10, '#8F3C4C');
      for (const a of [0.14, 0.74]) this.hole(u + a, v + 0.92, 0.12, z + 6 * up, 6, '#4D3A2C');
      for (const a of [0.16, 0.44, 0.72]) this.hole(u + a, v + 0.56, 0.12, z + 19 * up, 7, '#4D3A2C');
      for (const [a, c] of [[0.2, '#5D9A4A'], [0.8, '#E85C8A']]) { const [x, y] = this.at(u + a, v + 0.76, top); this.blob(x, y - 2 * this.s, 4 * this.s, 3.4 * this.s, c); }
    } else {
      const back = this.box(u + 0.03, v + 0.03, 0.94, 0.5, z, 38, white);
      this.box(u + 0.03, v + 0.03, 0.94, 0.5, back, 2, '#E3B341');
      this.roof(u + 0.03, v + 0.03, 0.94, 0.5, back + 2 * up, 9, roof, '#FFC857');
      for (const a of [0.12, 0.43, 0.74]) { this.hole(u + a, v + 0.53, 0.14, z + 27 * up, 7, '#2F6F9B'); this.hole(u + a, v + 0.53, 0.14, z + 5 * up, 9, '#6B4A31'); }
      this.box(u + 0.03, v + 0.53, 0.94, 0.44, z, 2, '#F0E6D0');
      const p = this.pen, high = 16 * up;
      for (const a of [0.1, 0.36, 0.64, 0.9]) { const [x, y] = this.at(u + a, v + 0.9, z + 2 * up), w = this.tw * 0.035; p.fillStyle = '#C9BBA2'; p.fillRect(x - w, y - high, 2 * w, high); p.fillStyle = '#FFFAF0'; p.fillRect(x - w, y - high, w * 1.2, high); }
      this.box(u + 0.01, v + 0.53, 0.98, 0.46, z + 18 * up, 4, '#F6EDDC', grey ? '#D9D3CC' : '#F3D9A8');
      this.tree(u + 0.86, v + 0.7, z + 22 * up, true, 0.35); this.tree(u + 0.14, v + 0.7, z + 22 * up, false, 0.35);
    }
  }
  columns(u, v, w, d, z, h, roof) {
    z = this.box(u, v, w, d, z, 4, '#E6DBC6');
    this.box(u + w * 0.2, v + d * 0.2, w * 0.6, d * 0.6, z, h, '#E9C9A0');
    const tall = h * this.s * this.up, n = w > 2 ? 7 : 4, p = this.pen;
    const one = (a, b) => { const [x, y] = this.at(a, b, z), r = this.tw * (w > 2 ? 0.055 : 0.04); p.fillStyle = '#C9BBA2'; p.fillRect(x - r, y - tall, 2 * r, tall); p.fillStyle = '#FFFAF0'; p.fillRect(x - r, y - tall, r * 1.2, tall); };
    for (let k = 0; k < n; k++) one(u + w - w * 0.07, v + d * (0.07 + 0.86 * k / (n - 1)));
    for (let k = 0; k < n; k++) one(u + w * (0.07 + 0.86 * k / (n - 1)), v + d - d * 0.07);
    z = this.box(u, v, w, d, z + tall, 4, '#F6EDDC');
    this.roof(u, v, w, d, z, w > 2 ? 24 : 10, roof, '#FFC857');
  }
  // ---------- the whole picture ----------
  ground() {
    const { canvas, view } = this, key = [canvas.width, canvas.height, view.x, view.y, view.turn, view.zoom, view.tilt].join();
    if (this.key === key) return;
    this.key = key;
    this.floor.width = canvas.width; this.floor.height = canvas.height;
    const pen = this.pen;
    this.pen = this.floor.getContext('2d');
    const deep = this.pen.createLinearGradient(0, 0, 0, canvas.height); deep.addColorStop(0, '#3C8DBF'); deep.addColorStop(1, '#1D5788'); this.pen.fillStyle = deep; this.pen.fillRect(0, 0, canvas.width, canvas.height);
    for (let s = 0; s <= 2 * SIZE - 2; s++) for (let u = Math.max(0, s - SIZE + 1); u <= Math.min(s, SIZE - 1); u++) {
      const v = s - u, [bx, by] = this.back(u + 0.5, v + 0.5), x = Math.floor(bx), y = Math.floor(by), t = LAND[y * SIZE + x], z = t.height * this.lift;
      const [cx, cy] = this.at(u + 0.5, v + 0.5, z);
      if (cx < -this.tw || cx > canvas.width + this.tw || cy < -this.tw || cy > canvas.height + this.tw * 3) continue;
      const right = (u + 1 < SIZE ? this.seen(u + 1, v) : -1.5) * this.lift, left = (v + 1 < SIZE ? this.seen(u, v + 1) : -1.5) * this.lift;
      const soil = t.ground === 'sea' ? '#1F5B8C' : t.ground === 'beach' ? '#D3BD80' : t.height > 3 ? '#857C6E' : '#9A7148';
      if (right < z) this.poly([this.at(u + 1, v, z), this.at(u + 1, v + 1, z), this.at(u + 1, v + 1, right), this.at(u + 1, v, right)], shade(soil, 0.72));
      if (left < z) this.poly([this.at(u, v + 1, z), this.at(u + 1, v + 1, z), this.at(u + 1, v + 1, left), this.at(u, v + 1, left)], shade(soil, 0.95));
      this.flat(u, v, 1, z, shade(TOP[t.ground], 0.95 + luck(x, y) * 0.09));
      const dot = (k, c, a, b) => { const [px, py] = this.at(u + 0.1 + luck(x, y, k) * 0.8, v + 0.1 + luck(x, y, k + 20) * 0.8, z); this.blob(px, py, a * this.s, b * this.s, c); return [px, py]; };
      if (t.ground === 'grass' || t.ground === 'slope') {
        for (let k = 0; k < 4; k++) if (luck(x, y, k + 40) < 0.55) { const [px, py] = this.at(u + 0.1 + luck(x, y, k) * 0.8, v + 0.1 + luck(x, y, k + 20) * 0.8, z), q = this.s; this.pen.strokeStyle = t.ground === 'grass' ? '#5E9440' : '#839A3C'; this.pen.lineWidth = 1.3 * q; this.pen.beginPath(); for (const a of [-2.4, 0, 2.4]) { this.pen.moveTo(px, py); this.pen.lineTo(px + a * q, py - 5 * q); } this.pen.stroke(); }
        if (luck(x, y, 50) < 0.16) for (let k = 0; k < 3; k++) dot(k + 60, ['#FFFFFF', '#FFD65C', '#F0829F'][Math.floor(luck(x, y, 51) * 3)], 1.9, 1.7);
        if (luck(x, y, 52) < 0.06) { dot(70, '#8D867A', 5, 3.6); }
      }
      if (t.ground === 'soil') { this.pen.strokeStyle = '#94753F'; this.pen.lineWidth = 1.2 * this.s; for (let k = 1; k < 5; k++) { this.pen.beginPath(); this.pen.moveTo(...this.at(u + 0.06, v + k * 0.2, z)); this.pen.lineTo(...this.at(u + 0.94, v + k * 0.2, z)); this.pen.stroke(); } }
      if (t.ground === 'rock' && luck(x, y, 53) < 0.6) { this.pen.strokeStyle = '#857C6E'; this.pen.lineWidth = 1.4 * this.s; this.pen.beginPath(); this.pen.moveTo(...this.at(u + 0.2, v + luck(x, y, 54), z)); this.pen.lineTo(...this.at(u + 0.5, v + 0.5, z)); this.pen.lineTo(...this.at(u + luck(x, y, 55), v + 0.85, z)); this.pen.stroke(); }
      if (t.ground === 'beach') for (let k = 0; k < 3; k++) dot(k + 80, k ? '#D4BE84' : '#FFF8E4', 1.6, 1.2);
      if (t.ground === 'sea') for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { // foam along the shore
        if ((ground(x + a, y + b)?.ground ?? 'sea') === 'sea') continue;
        const ends = [[a > 0 ? 0.9 : a < 0 ? 0.1 : 0, b > 0 ? 0.9 : b < 0 ? 0.1 : 0], [a > 0 ? 0.9 : a < 0 ? 0.1 : 1, b > 0 ? 0.9 : b < 0 ? 0.1 : 1]].map(([c, d]) => this.at(...this.spin(x + c, y + d), z + 1));
        this.pen.globalAlpha = 0.75; this.pen.strokeStyle = '#EAF8FF'; this.pen.lineWidth = 4 * this.s; this.pen.lineCap = 'round'; this.pen.beginPath(); this.pen.moveTo(...ends[0]); this.pen.lineTo(...ends[1]); this.pen.stroke(); this.pen.globalAlpha = 1;
      }
      if (['marble', 'copper', 'iron', 'gold'].includes(t.ground)) for (let k = 0; k < 5; k++) { const [px, py] = this.at(u + 0.15 + luck(x, y, k) * 0.7, v + 0.15 + luck(x, y, k + 9) * 0.7, z); this.blob(px, py, 4 * this.s, 3 * this.s, { marble: '#FFFFFF', copper: '#E08A4E', iron: '#4E4B58', gold: '#FFE066' }[t.ground]); }
    }
    this.pen = pen;
  }
  /** Draws everything. `look` is { time in seconds, night, motion, ghost: the kind to be built, effects }. `route` are squares that somebody walked. `mark` is the square that is chosen: { x, y, w, good }. `walkers` are people on the roads. */
  draw(city, mark, walkers = [], route, look = {}) {
    this.set(); this.ground();
    const p = this.pen, things = [];
    p.drawImage(this.floor, 0, 0);
    this.waves(look);
    const add = (u, v, w, f) => things.push([u + v + w, f]);
    for (const i of city.items) {
      const w = wide(i.kind), [u, v] = this.corner(i.x, i.y, w), z = this.level(i.x, i.y) * this.lift;
      if (i.kind === 'road' && !i.post) this.item(city, i, u, v, z); else if (i.post) { this.item(city, { ...i, post: false }, u, v, z); add(u - 0.5, v - 0.5, w, () => this.item(city, i, u, v, z)); } else add(u, v, w, () => this.item(city, i, u, v, z));
    }
    for (const [x, y] of route || []) { const [u, v] = this.corner(x, y); this.flat(u + 0.2, v + 0.2, 0.6, this.level(x, y) * this.lift + 1, '#2F8F83'); }
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (LAND[y * SIZE + x].ground === 'forest') { const [u, v] = this.corner(x, y); add(u, v, 1, () => this.tree(u + 0.5, v + 0.5, this.level(x, y) * this.lift, luck(x, y, 1) < 0.4, 0.95 + luck(x, y, 2) * 0.3)); }
    for (const a of walkers) { const [u, v] = this.spin(a.x, a.y); add(u - 0.5, v - 0.5, 1.05, () => a.cart ? this.cart(u, v, this.level(Math.floor(a.x), Math.floor(a.y)) * this.lift, a.load, this.spin(a.x + a.way[0], a.y + a.way[1]).map((n, k) => n - [u, v][k])) : this.person(u, v, this.level(Math.floor(a.x), Math.floor(a.y)) * this.lift, a.coat, a.load, a.kind)); }
    if (mark) { const [u, v] = this.corner(mark.x, mark.y, mark.w), z = this.level(mark.x, mark.y) * this.lift + 2; p.globalAlpha = 0.4; this.flat(u, v, mark.w, z, mark.good === false ? '#FF7A6B' : mark.good ? '#79E8BE' : '#FFFFFF'); p.globalAlpha = 1; add(u, v, mark.w - 0.9, () => { this.flat(u, v, mark.w, z, null, '#24130A', 5); if (look.ghost && mark.good) { p.globalAlpha = 0.72; this.item({ party: 1, items: [] }, { kind: look.ghost, x: mark.x, y: mark.y, left: 0, level: 0, mood: 60, people: 1 }, u, v, z); p.globalAlpha = 1; } }); }
    this.ship(look, add);
    things.sort((a, b) => a[0] - b[0]);
    for (const [, f] of things) f();
    this.air(city, look);
    if (mark) { const [u, v] = this.corner(mark.x, mark.y, mark.w); this.flat(u, v, mark.w, this.level(mark.x, mark.y) * this.lift + 2, null, mark.good === false ? '#FF9C9C' : '#FFFFFF', 2.5); }
    if (look.signs !== false) for (const i of city.items) {
      if (i.left || (i.kind !== 'home' && !i.hurt) || (i.kind === 'home' && ruined(i))) continue;
      const word = city.party ? 'thrives' : i.kind === 'home' && doing(city, i).word, high = i.kind === 'home' ? [27, 36, 46, 52, 52, 60][i.level] : 40;
      const look = i.hurt ? ['×', '#6B4A31'] : angry(i) ? ['!', '#B3262B'] : i.larder.grain <= 0 ? ['', '#8A4A08'] : word === 'fades' ? ['–', '#4E5870'] : word === 'crowded' ? ['+', '#B3262B'] : null;
      if (!look) continue;
      const [u, v] = this.corner(i.x, i.y), z = this.level(i.x, i.y) * this.lift + high * this.s * this.up;
      this.sign(u + 0.5, v + 0.5, z, look[0], look[1], '#FFFFFF');
      if (!look[0]) { const [x, y] = this.at(u + 0.5, v + 0.5, z), r = Math.max(5 * this.dpr, 5.6 * this.s); p.beginPath(); p.arc(x, y - r * 0.25, r, 0, Math.PI); p.closePath(); p.fillStyle = '#FFFFFF'; p.fill(); } // an empty bowl
    }
    this.sparkle(look);
  }
  // ---------- sea, sky and small moments ----------
  waves({ time = 0, motion }) {
    const p = this.pen, t = motion ? time : 0;
    p.strokeStyle = '#D6F0FF'; p.lineWidth = Math.max(1, 1.3 * this.s); p.lineCap = 'round';
    for (let v = -14; v < SIZE + 14; v += 2) for (let u = -14; u < SIZE + 14; u += 2) {
      const a = u + luck(u, v) * 2, b = v + luck(v, u) * 2, land = a > -0.6 && b > -0.6 && a < SIZE + 0.6 && b < SIZE + 0.6;
      if (land) { const [x, y] = this.back(a, b), g = LAND[Math.floor(y) * SIZE + Math.floor(x)]; if (g?.ground !== 'sea') continue; }
      const glow = Math.sin(t * 0.9 + luck(u, v, 4) * 6.3); if (glow < 0) continue;
      const [x, y] = this.at(a + t * 0.02 % 1, b, land ? 0 : -this.lift * 1.5), w = 7 * this.s;
      if (x < -20 || y < -20 || x > this.canvas.width + 20 || y > this.canvas.height + 20) continue;
      p.globalAlpha = glow * 0.34; p.beginPath(); p.moveTo(x - w, y); p.quadraticCurveTo(x - w / 2, y - 3 * this.s, x, y); p.quadraticCurveTo(x + w / 2, y - 3 * this.s, x + w, y); p.stroke();
    }
    p.globalAlpha = 1;
  }
  /** A merchant ship that passes the coast. */
  ship({ time = 0, motion }, add) {
    const y = motion ? (time * 0.35 + 15) % (SIZE + 24) - 12 : 15, x = 22.7, sea = y > -0.5 && y < SIZE + 0.5 ? 0 : -this.lift * 1.5;
    const at = (a, b, h) => this.at(...this.spin(x + a, y + b), sea + (h + Math.sin(time * 1.6) * (motion ? 1 : 0)) * this.s), [u, v] = this.spin(x, y);
    add(u - 0.5, v - 0.5, 1, () => {
      const p = this.pen;
      p.globalAlpha = 0.25; this.poly([at(-0.35, -1, 0), at(0.35, -1, 0), at(0.35, 1.1, 0), at(-0.35, 1.1, 0)], '#0F3B5E'); p.globalAlpha = 1;
      this.poly([at(-0.3, -0.7, 0), at(0.3, -0.7, 0), at(0.3, 0.7, 0), at(0, 1.15, 5), at(-0.3, 0.7, 0)], '#6B4326');
      for (const side of [-0.3, 0.3]) this.poly([at(side, -0.7, 0), at(side, 0.7, 0), at(0, 1.15, 9), at(side, 0.7, 7), at(side, -0.7, 9)], side < 0 ? '#7E5230' : '#93623B');
      const [mx, my] = at(0, 0.1, 6), [, top] = at(0, 0.1, 44); p.fillStyle = '#4D3320'; p.fillRect(mx - this.s, top, 2 * this.s, my - top);
      this.poly([at(-0.62, 0.15, 40), at(0.62, 0.15, 40), at(0.5, 0.4, 14), at(-0.5, 0.4, 14)], '#FFF4DF');
      this.poly([at(-0.2, 0.17, 40), at(0.2, 0.17, 40), at(0.17, 0.41, 14), at(-0.17, 0.41, 14)], '#C8553D');
    });
  }
  /** Smoke, shadows of clouds, gulls, and the night with its lights. */
  air(city, { time = 0, motion, night }) {
    const p = this.pen, w = this.canvas.width, h = this.canvas.height, hour = city.minutes / 60 % 24;
    const lit = [];
    for (const i of city.items) {
      if (i.left) continue;
      const size = wide(i.kind), [u, v] = this.corner(i.x, i.y, size), z = this.level(i.x, i.y) * this.lift, cx = u + size / 2, cy = v + size / 2;
      const cooks = i.kind === 'home' && i.level > 0 && i.people && hour > 16 && hour < 21 && luck(i.x, i.y, 6) < 0.5;
      if (motion && (cooks || (['forge', 'smithy', 'bakery', 'pottery'].includes(i.kind) && !i.hurt && !i.rest))) for (let k = 0; k < 3; k++) { const f = (time * 0.22 + k / 3 + luck(i.x, i.y)) % 1, [x, y] = this.at(cx + 0.2, cy - 0.1, z + (34 + f * 34) * this.s * this.up); p.globalAlpha = (1 - f) * (i.kind === 'forge' ? 0.5 : 0.3); this.blob(x + f * 9 * this.s, y, (3 + f * 6) * this.s, (3 + f * 5) * this.s, i.kind === 'forge' ? '#5A5360' : '#F1ECE6'); }
      if ((i.kind === 'home' && i.people && (hour > 17 && hour < 23 ? true : luck(i.x, i.y, 8) < 0.3)) || ['market', 'watch', 'temple', 'shrine', 'stall', 'forge', 'smithy', 'bakery'].includes(i.kind)) lit.push([cx + 0.25, cy + 0.35, z + 9 * this.s * this.up, size]);
    }
    p.globalAlpha = 1;
    if (motion) {
      p.fillStyle = '#1B2A50';
      for (let k = 0; k < 3; k++) { const f = (time * 0.012 + k * 0.37) % 1.4 - 0.2, x = f * w, y = h * (0.2 + 0.3 * k) + f * h * 0.12, r = this.tw * 2.2; p.globalAlpha = 0.07; p.beginPath(); for (const [a, b, q] of [[0, 0, 1], [0.9, 0.12, 0.8], [-0.8, 0.1, 0.7], [0.3, -0.25, 0.7]]) p.ellipse(x + a * r, y + b * r, r * q, r * q * this.q, 0, 0, 7); p.fill('nonzero'); }
      p.globalAlpha = 0.85; p.strokeStyle = '#FFFFFF'; p.lineWidth = Math.max(1.2, 1.5 * this.s);
      for (let k = 0; k < 4; k++) { const f = (time * 0.03 + k * 0.031 + (k > 2 ? 0.4 : 0)) % 1.3 - 0.15, x = w * (1 - f), y = h * (0.24 + k * 0.035) - Math.sin(f * 5) * h * 0.09, flap = Math.sin(time * 7 + k * 2) * 3 * this.s, r = 6 * this.s; p.beginPath(); p.moveTo(x - r, y - flap); p.quadraticCurveTo(x - r / 2, y - r * 0.4, x, y); p.quadraticCurveTo(x + r / 2, y - r * 0.4, x + r, y - flap); p.stroke(); }
      p.globalAlpha = 1;
    }
    const smooth = (a, b, x) => { const f = Math.max(0, Math.min(1, (x - a) / (b - a))); return f * f * (3 - 2 * f); };
    const dark = night ? Math.max(smooth(19, 22, hour), 1 - smooth(4.5, 7, hour)) : 0, dusk = night ? smooth(17, 19.5, hour) * (1 - smooth(20.5, 22, hour)) + smooth(4.8, 6, hour) * (1 - smooth(6.5, 8.5, hour)) : 0;
    this.dark = dark;
    if (!dark && !dusk) return;
    const mix = (day, late, nightly) => Math.round((day * (1 - dusk) + late * dusk) * (1 - dark) + nightly * dark);
    p.globalCompositeOperation = 'multiply'; p.fillStyle = `rgb(${mix(255, 255, 104)},${mix(255, 206, 118)},${mix(255, 168, 188)})`; p.fillRect(0, 0, w, h);
    if (dark > 0.15) {
      p.globalCompositeOperation = 'lighter'; p.globalAlpha = dark * 0.5;
      if (!this.glow) { this.glow = document.createElement('canvas'); this.glow.width = this.glow.height = 64; const g = this.glow.getContext('2d'), c = g.createRadialGradient(32, 32, 0, 32, 32, 32); c.addColorStop(0, '#FFC46A'); c.addColorStop(0.35, '#9C5E20'); c.addColorStop(1, '#00000000'); g.fillStyle = c; g.fillRect(0, 0, 64, 64); }
      for (const [u, v, z, size] of lit) { const [x, y] = this.at(u, v, z), r = this.tw * (0.55 + size * 0.2); p.drawImage(this.glow, x - r, y - r * 0.8, 2 * r, 1.6 * r); }
    }
    p.globalCompositeOperation = 'source-over'; p.globalAlpha = 1;
  }
  star(x, y, r, c) { const p = this.pen; p.fillStyle = c; p.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, q = k % 2 ? r * 0.36 : r; p.lineTo(x + Math.sin(a) * q, y - Math.cos(a) * q); } p.fill(); }
  /** Something just happened there: a home grew or decayed, a building is ready, taxes came in. */
  sparkle({ time = 0, effects = [] }) {
    const p = this.pen;
    for (const e of effects) {
      const f = (time - e.at) / 1.8; if (f < 0 || f > 1) continue;
      const [u, v] = this.spin(e.x, e.y), [x, y] = this.at(u, v, this.level(Math.floor(e.x), Math.floor(e.y)) * this.lift), s = Math.max(this.s, 0.7 * this.dpr);
      p.globalAlpha = Math.min(1, (1 - f) * 2);
      if (e.kind === 'gold') { const h = y - (30 + f * 34) * s; this.blob(x, h, 6 * s, 6 * s, '#8A5A12'); this.blob(x, h - s, 5 * s, 5 * s, '#FFD23F'); this.blob(x - 1.5 * s, h - 2.5 * s, 1.6 * s, 1.6 * s, '#FFF6C9'); }
      else if (e.kind === 'fall') for (let k = 0; k < 7; k++) { const a = k * 0.9, r = f * 24 * s; this.blob(x + Math.cos(a) * r, y - 8 * s + Math.sin(a) * r * this.q, (7 - 4 * f) * s, (6 - 4 * f) * s, '#8D8478'); }
      else for (let k = 0; k < 9; k++) { const a = k * 0.7 + 0.3, r = (10 + f * 26) * s; this.star(x + Math.cos(a) * r, y - (14 + f * 30) * s + Math.sin(a) * r * 0.6, (e.kind === 'grow' ? 6 : 4) * s * (1 - f * 0.5), k % 2 ? '#FFFFFF' : '#FFD25C'); }
    }
    p.globalAlpha = 1;
  }
  /** One building alone on a small canvas, for the menus. */
  portrait(kind, level = 2) {
    const w = wide(kind), { width, height } = this.canvas;
    this.dpr = 1; this.tw = width / (w * (w > 1 ? 1.16 : 1.4)); this.q = 0.5; this.up = 1; this.s = this.tw / 48; this.lift = 0; this.ox = width / 2; this.oy = height - w * this.tw * 0.5 - height * 0.07; this.view.turn = 0;
    this.pen.clearRect(0, 0, width, height);
    this.flat(0, 0, w, 0, kind === 'road' ? '#8DBB5C' : '#9CC76A', '#5F8F45', 1);
    this.item({ party: 1, items: [] }, { kind, x: 3, y: 4, left: 0, level, mood: 90, people: 5 }, 0, 0, 0);
  }
  /** The mini map: north is always up. */
  map(canvas, city) {
    const p = canvas.getContext('2d'), n = canvas.width, k = n / (SIZE * Math.SQRT2);
    p.reset();
    p.translate(n / 2, 0); p.rotate(Math.PI / 4); p.scale(k, k);
    for (let i = 0; i < LAND.length; i++) { p.fillStyle = MAP[LAND[i].ground]; p.fillRect(i % SIZE, Math.floor(i / SIZE), 1.05, 1.05); }
    for (const i of city.items) { p.fillStyle = MAP[i.kind] && !LAND.some((l) => l.ground === i.kind) ? MAP[i.kind] : MAP.other; p.fillRect(i.x, i.y, wide(i.kind), wide(i.kind)); }
    const lean = this.lift * 2, w = this.canvas.width, h = this.canvas.height;
    const corners = [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => { const a = (x - this.ox) / (this.tw / 2), b = (y + lean - this.oy) / (this.tw * this.q / 2); return this.back((a + b) / 2, (b - a) / 2); });
    p.beginPath(); p.rect(0, 0, SIZE, SIZE); p.clip();
    p.beginPath(); corners.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath();
    p.lineWidth = 1.3; p.strokeStyle = '#24130A'; p.stroke(); p.lineWidth = 0.6; p.strokeStyle = '#FFFFFF'; p.stroke();
  }
  /** The place on the land under a point of the mini map. */
  spot(canvas, px, py) { const n = canvas.width, k = n / (SIZE * Math.SQRT2), a = (px - n / 2) / k, b = py / k; return [(a + b) / Math.SQRT2, (b - a) / Math.SQRT2]; }
}

/** A good as a small picture. */
export function goodIcon(canvas, good) {
  const p = canvas.getContext('2d'), k = canvas.width / 24;
  p.reset(); p.scale(k, k); p.lineWidth = 1.3; p.strokeStyle = '#24130A'; p.lineJoin = 'round';
  const shape = (c, ...points) => { p.beginPath(); points.forEach(([x, y]) => p.lineTo(x, y)); p.closePath(); p.fillStyle = c; p.fill(); p.stroke(); };
  const round = (c, x, y, a, b = a, turn = 0) => { p.beginPath(); p.ellipse(x, y, a, b, turn, 0, 7); p.fillStyle = c; p.fill(); p.stroke(); };
  const bar = (c, d) => { shape(c, [3, 15], [7, 9], [18, 9], [21, 15]); shape(d, [3, 15], [21, 15], [21, 19], [3, 19]); };
  switch (good) {
    case 'grain': p.beginPath(); p.moveTo(12, 22); p.lineTo(12, 6); p.stroke(); for (const [y, s] of [[15, 1], [11, 1], [7, 1]]) { round('#F2C14E', 8.5, y, 2.1 * s, 3.6 * s, -0.6); round('#F2C14E', 15.5, y, 2.1 * s, 3.6 * s, 0.6); } round('#F2C14E', 12, 4.5, 2, 3.4); break;
    case 'lumber': for (const [x, y] of [[8, 16], [16, 16], [12, 9]]) { round('#B27A45', x, y, 4.6); round('#EBC48F', x, y, 2.6); } break;
    case 'stone': shape('#A8A196', [3, 19], [5, 11], [11, 7], [15, 12], [16, 19]); shape('#CFC8BA', [11, 19], [13, 13], [18, 11], [21, 15], [21, 19]); break;
    case 'bread': round('#D8923E', 12, 13, 9, 6); p.beginPath(); for (const x of [8, 12, 16]) { p.moveTo(x - 1, 9.5); p.lineTo(x + 1, 14); } p.stroke(); break;
    case 'fish': round('#8FB9CE', 11, 12, 7, 4.2); shape('#8FB9CE', [17, 12], [22, 7.5], [22, 16.5]); round('#24130A', 7, 11, 0.6); break;
    case 'wool': for (const [x, y] of [[8, 14], [12, 9], [16, 14], [12, 15]]) round('#FFFDF6', x, y, 4.6); break;
    case 'cloth': shape('#D8455A', [4, 6], [17, 6], [17, 18], [4, 18]); round('#F08A9A', 17, 12, 3, 6); break;
    case 'clay': shape('#B5734A', [3, 19], [6, 11], [12, 7], [19, 12], [21, 19]); break;
    case 'vases': shape('#D8733A', [9, 3], [15, 3], [14, 7], [19, 12], [15, 21], [9, 21], [5, 12], [10, 7]); p.beginPath(); p.moveTo(6, 12.5); p.lineTo(18, 12.5); p.moveTo(7, 15.5); p.lineTo(17, 15.5); p.stroke(); break;
    case 'planks': for (const y of [16, 12, 8]) shape(y === 12 ? '#D3A06A' : '#EBC48F', [3, y], [17, y - 3], [21, y], [7, y + 4]); break;
    case 'grapes': for (const [x, y] of [[8, 10], [12, 10], [16, 10], [10, 14], [14, 14], [12, 18]]) round('#8B4A9C', x, y, 2.7); p.beginPath(); p.moveTo(12, 8); p.lineTo(13, 3); p.stroke(); break;
    case 'olives': round('#7D8F35', 8.5, 14, 4, 5, 0.3); round('#97A84A', 15.5, 13, 4, 5, -0.3); p.beginPath(); p.moveTo(8, 9); p.quadraticCurveTo(12, 3, 16, 8); p.stroke(); break;
    case 'tools': shape('#8A5A30', [10.5, 9], [13.5, 9], [13.5, 22], [10.5, 22]); shape('#AEB6C4', [4, 4], [18, 4], [21, 7], [18, 10], [4, 10]); break;
    case 'wine': shape('#B5643A', [9, 3], [15, 3], [14.5, 7], [18, 11], [17, 17], [13.5, 22], [10.5, 22], [7, 17], [6, 11], [9.5, 7]); round('#7A2F5B', 12, 13, 3.2); break;
    case 'oil': shape('#E3E0A0', [10, 2], [14, 2], [14, 7], [17, 11], [17, 21], [7, 21], [7, 11], [10, 7]); round('#7D8F35', 12, 15.5, 2.6, 3.6, 0.5); break;
    case 'marble': shape('#FFFFFF', [3, 9], [12, 4], [21, 9], [12, 14]); shape('#D6D0C6', [3, 9], [12, 14], [12, 21], [3, 16]); shape('#EDE8DE', [21, 9], [12, 14], [12, 21], [21, 16]); break;
    case 'copper': shape('#D07A3E', [3, 18], [6, 9], [12, 5], [19, 9], [21, 18]); shape('#F0A66E', [6, 9], [12, 5], [13, 12]); break;
    case 'bronze': bar('#EDB25C', '#C58A2B'); break;
    case 'iron': bar('#B9C0CC', '#808896'); break;
    case 'gold': bar('#FFE680', '#F0BE2E'); break;
    default: round('#E9B48F', 12, 7, 4); shape('#3F8F86', [5, 21], [8, 12.5], [16, 12.5], [19, 21]); // people
  }
}
