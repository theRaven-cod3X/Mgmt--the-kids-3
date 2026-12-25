// Draws the city at a slant, from any of four sides. All pictures are drawn here, square by square.
import { KINDS, LAND, PLOTS, SIZE, angry, doing, ground, ruined } from './city-rules.js';
import { daylight, footprint } from './city-view.js';

const shade = (c, k) => { const n = parseInt(c.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(k < 1 ? v * k : v + (255 - v) * (k - 1)))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
const luck = (x, y, s = 0) => { let h = Math.imul(x + 101, 0x9E3779B1) ^ Math.imul(y + 77, 0x85EBCA77) ^ Math.imul(s + 5, 0xC2B2AE3D); h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 13; return (h >>> 0) / 4294967296; };

export const ZOOMS = [20, 32, 50, 78, 126]; // how wide a square of the world is, in points
export const TILTS = [0.36, 0.5, 0.7]; // how flat a square looks: from low, slanted, from high
const TOP = { sea: '#2F7DB5', beach: '#EAD9A0', grass: '#86B558', soil: '#A98A50', slope: '#A3BC5A', forest: '#5F9A4B', rock: '#A59C8B', marble: '#EDE9E0', copper: '#B98463', iron: '#7E7A80', gold: '#C9B04A' };
/** Places where something grows or lies by itself, until somebody builds there. */
const wild = (kinds, much, salt) => LAND.flatMap((l, i) => (kinds.includes(l.ground) && luck(i % SIZE, Math.floor(i / SIZE), salt) < much ? [[i % SIZE, Math.floor(i / SIZE)]] : []));
const BOULDERS = wild(['rock'], 0.05, 13), LONELY = wild(['grass', 'slope'], 0.014, 14);
const WOOD = wild(['forest'], 0.24, 12);
export const MAP = { ...TOP, home: '#D8683A', road: '#F0DFB6', market: '#FFF3DD', other: '#6A3F86' };
const ART = { home: 1, stall: 1, market: 2, theatre: 2, temple: 3 }; // how many squares wide a model is drawn, before it takes its size on the land
const FIELDS = ['road', 'farm', 'vineyard', 'grove', 'pasture', 'garden', 'claypit']; // these grow in number with their size, not in height
const PLASTER = ['#F7D8AA', '#FFEFCF', '#F6E6D8', '#F4C8AB'];
const CLAY = ['#C85D38', '#AB482C', '#DD8141', '#A84539'];
const PAINT = ['#247F82', '#953C4B', '#336D92', '#50834D'];
const BUNTING = ['#F25C45', '#FFF1CD', '#2CA59B', '#FFCA47', '#99486F'];
export const variant = (city, i) => Math.floor(luck(i.x, i.y, city.folk?.seed ?? 3) * PLASTER.length);

const gate = kind => kind === 'toll' || kind === 'tower';
const pavedPlot = kind => kind === 'road' || gate(kind);
const border = kind => kind === 'wall' || kind === 'spikes' || gate(kind);
const sides = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const limestone = { Spring: '#E1D2B7', Summer: '#EBCFA1', Autumn: '#D9B592', Winter: '#C4CAD1' };
const snow = '#F5FBFF';

// Index the picture independently of the rules' registered kinds. Keep the
// item identity so adjacent small plots give separate joins on a long edge.
function layout(city) {
  const on = new Map();
  for (const i of city.items) {
    const w = footprint(i);
    for (let y = i.y; y < i.y + w; y++) for (let x = i.x; x < i.x + w; x++) on.set(y * SIZE + x, i);
  }
  return on;
}

// Edges follow +u, +v, -u, -v. Both pieces aim for the midpoint of each
// shared interval, even when a short piece is flush with one corner.
function joins(i, on, turn) {
  const w = footprint(i), edges = [[], [], [], []];
  let road = 0, wall = 0;
  for (const [j, [dx, dy]] of sides.entries()) {
    const edge = edges[(j + turn) % 4];
    const reverse = ((dx ? 1 : 0) + turn) % 4 >= 2;
    let previous, start;
    for (let t = 0; t <= w; t++) {
      const x = i.x + (dx ? dx > 0 ? w : -1 : t);
      const y = i.y + (dy ? dy > 0 ? w : -1 : t);
      const next = t < w && ground(x, y) ? on.get(y * SIZE + x) : undefined;
      if (previous === next) continue;
      if (previous) {
        const kind = previous.kind, length = (t - start) * (dx ? 1 : -1);
        if (pavedPlot(kind)) road += length;
        if (kind === 'wall') wall += length;
        const joinsWall = kind === 'wall' || (i.kind === 'wall' && gate(kind));
        if (i.kind === 'spikes' ? kind === 'spikes' : joinsWall) {
          const mid = (start + t) / 2;
          edge.push(reverse ? w - mid : mid);
        }
      }
      previous = next;
      start = t;
    }
    if (reverse) edge.reverse();
  }
  // Prefer roads, then walls perpendicular to the road, then a fixed world axis.
  const across = gate(i.kind) && (((road || -wall) > 0) !== !!(turn % 2));
  return { edges, across };
}

// Each run has a start and a positive length along one axis. Merge the common
// spine of offset branches so the same stones or stakes are never drawn twice.
function runs(w, edges) {
  const c = w / 2, out = [];
  for (const axis of [0, 1]) {
    const along = (a, b, d) => out.push(axis ? [b, a, 0, d] : [a, b, d, 0]);
    const offsets = edges[1 - axis].concat(edges[3 - axis]);
    let low = Math.min(c, ...offsets), high = Math.max(c, ...offsets);
    for (const j of [axis, axis + 2]) for (const offset of edges[j]) {
      if (offset !== c) along(j < 2 ? c : 0, offset, c);
      else if (j < 2) high = w;
      else low = 0;
    }
    if (high > low) along(low, c, high - low);
  }
  if (!out.length) out.push([0.1, c, w - 0.2, 0]);
  return out;
}

function gatePlan(w, across) {
  const span = 1 + (w - 1) * 0.28, start = (w - span) / 2;
  const point = (a, b) => across ? [b, a] : [a, b];
  const lamp = kind => kind === 'tower'
    ? [...point(start + span - 0.13, w / 2 + 0.19), 35]
    : [...point(start + 0.08, w / 2 + 0.2), 18];
  return { start, span, point, lamp };
}

/** Whether something at the first place stands behind the second, both given as [u, v, wide]. */
const behind = (a, b) => a.u1 <= b.u + 0.01 || a.v1 <= b.v + 0.01;

export class Picture {
  constructor(canvas) {
    this.canvas = canvas;
    this.pen = canvas.getContext('2d');
    this.floor = document.createElement('canvas'); // the land without buildings, kept while the view stays
    this.sub = null; // where a model stands and how much it is enlarged
    this.view = { x: 50, y: 46, turn: 0, zoom: 3, tilt: 1 };
    this.light = daylight(720);
    this.stage = 0;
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
  /** The corner of a block of plots that lies furthest back in this view. */
  corner(x, y, w = 1) { const a = this.spin(x, y), b = this.spin(x + w, y + w); return [Math.min(a[0], b[0]), Math.min(a[1], b[1])]; }
  set() {
    const { view } = this;
    this.sub = null;
    this.tw = ZOOMS[view.zoom] * this.dpr; // a square of the world, or of the model that is being drawn
    this.step = this.tw / PLOTS; // a plot
    this.q = TILTS[view.tilt];
    this.up = Math.sqrt(1 - this.q * this.q) / 0.866; // how tall things look from here
    this.lift = this.tw * 0.17 * this.up;
    this.s = this.tw / 48;
    this.near = ZOOMS[view.zoom] > 40; // close enough for tiles and stones
    const [u, v] = this.spin(view.x, view.y);
    this.ox = this.canvas.width / 2 - (u - v) * this.step / 2;
    this.oy = this.canvas.height / 2 - (u + v) * this.step * this.q / 2 + this.lift * 2;
  }
  at(u, v, z = 0) {
    if (this.sub) { const [a, b, k] = this.sub; u = a + u * k; v = b + v * k; }
    return [this.ox + (u - v) * this.step / 2, this.oy + (u + v) * this.step * this.q / 2 - z];
  }
  /** Draws a model at a plot, with its own square `k` plots wide. */
  model(u, v, k, draw) {
    const was = [this.sub, this.tw, this.s];
    this.sub = [u, v, k]; this.tw = this.step * k; this.s = this.tw / 48;
    draw();
    [this.sub, this.tw, this.s] = was;
  }
  level(x, y) { return x < 0 || y < 0 || x >= SIZE || y >= SIZE ? 0 : LAND[y * SIZE + x].height; }
  /** The level of a plot given as the view sees it. */
  seen(u, v) { const [x, y] = this.back(u + 0.5, v + 0.5); return this.level(Math.floor(x), Math.floor(y)); }
  /** The plot under a point of the canvas, the one in front if several are. */
  pick(px, py) {
    for (let s = 2 * SIZE - 2; s >= 0; s--) for (let u = Math.max(0, s - SIZE + 1); u <= Math.min(s, SIZE - 1); u++) {
      const v = s - u, [cx, cy] = this.at(u + 0.5, v + 0.5, this.seen(u, v) * this.lift);
      if (Math.abs(px - cx) / (this.step / 2) + Math.abs(py - cy) / (this.step * this.q / 2) <= 1 + 1e-6) { const [x, y] = this.back(u + 0.5, v + 0.5); return [Math.floor(x), Math.floor(y)]; }
    }
    return null;
  }
  /** Where the middle of the canvas goes when it is dragged by so many points. */
  drag(dx, dy) {
    const a = dx / (this.step / 2), b = dy / (this.step * this.q / 2), [u, v] = this.spin(this.view.x, this.view.y);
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
  box(u, v, w, d, z, h, c, top, courses = true) {
    const a = this.at.bind(this); h *= this.s * this.up;
    this.poly([a(u, v + d, z), a(u + w, v + d, z), a(u + w, v + d, z + h), a(u, v + d, z + h)], shade(c, 0.97));
    this.poly([a(u + w, v, z), a(u + w, v + d, z), a(u + w, v + d, z + h), a(u + w, v, z + h)], shade(c, 0.76));
    this.poly([a(u, v, z + h), a(u + w, v, z + h), a(u + w, v + d, z + h), a(u, v + d, z + h)], top || shade(c, 1.15));
    if (courses && h * 2 > this.tw * 0.3 && w > 0.4 && this.near) { // courses of stone, and a darker foot
      for (let k = 1, n = Math.min(12, Math.round(h / (5 * this.dpr))); k < n; k++) {
        const y = z + h * k / n;
        this.line(shade(c, 0.89), 0.8, a(u, v + d, y), a(u + w, v + d, y)); this.line(shade(c, 0.69), 0.8, a(u + w, v, y), a(u + w, v + d, y));
        for (let m = 1; m < 6; m++) if (luck(k, m, n) < 0.5) { const f = (m + (k % 2) / 2) / 6.5; this.line(shade(c, 0.89), 0.8, a(u + w * f, v + d, y), a(u + w * f, v + d, y - h / n)); this.line(shade(c, 0.69), 0.8, a(u + w, v + d * f, y), a(u + w, v + d * f, y - h / n)); }
      }
      const foot = Math.min(h, 2.5 * this.s * this.up);
      this.poly([a(u, v + d, z), a(u + w, v + d, z), a(u + w, v + d, z + foot), a(u, v + d, z + foot)], shade(c, 0.8)); this.poly([a(u + w, v, z), a(u + w, v + d, z), a(u + w, v + d, z + foot), a(u + w, v, z + foot)], shade(c, 0.62));
    }
    return z + h;
  }
  roof(u, v, w, d, z, h, c, front) {
    const a = this.at.bind(this), o = 0.06; h *= this.s * this.up;
    const snow = this.light.season.name === 'Winter';
    const l = a(u - o, v + d / 2, z + h), r = a(u + w + o, v + d / 2, z + h);
    this.poly([a(u - o, v - o, z), a(u + w + o, v - o, z), r, l], shade(c, 0.7));
    this.poly([a(u + w, v, z), a(u + w, v + d, z), a(u + w, v + d / 2, z + h)], shade(front, 0.8));
    const e = a(u - o, v + d + o, z), f = a(u + w + o, v + d + o, z), mix = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
    this.poly([e, f, r, l], c);
    if (snow) this.poly([l, r, mix(f, r, 0.26), mix(e, l, 0.26)], '#ECF5FA');
    if (!this.near) return;
    const rows = Math.max(3, Math.round(d * 7)), tiles = Math.round(w * 14); // rows of tiles, each with its own shade
    for (let y = 0; y < (snow ? 1 : rows); y++) {
      const p = mix(e, l, y / rows), q = mix(f, r, y / rows), p2 = mix(e, l, (y + 1) / rows), q2 = mix(f, r, (y + 1) / rows);
      for (let x = 0; x < tiles; x++) if (luck(x, y, tiles) < 0.34) this.poly([mix(p, q, x / tiles), mix(p, q, (x + 1) / tiles), mix(p2, q2, (x + 1) / tiles), mix(p2, q2, x / tiles)], shade(c, luck(y, x, 9) < 0.5 ? 0.9 : 1.12));
      this.line(shade(c, 0.74), 0.9, p, q);
    }
    for (let x = 1; x < tiles; x++) this.line(shade(c, 0.86), 0.6, mix(e, f, x / tiles), mix(mix(e, f, x / tiles), mix(l, r, x / tiles), snow ? 0.26 : 1));
    this.line(snow ? '#FFFFFF' : shade(c, 1.25), 2, l, r);
    this.line(shade(front, 0.62), 1.4, a(u + w, v, z), a(u + w, v + d / 2, z + h), a(u + w, v + d, z));
  }
  line(c, width, ...points) { const p = this.pen; p.strokeStyle = c; p.lineWidth = width * this.dpr; p.beginPath(); points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.stroke(); }
  hole(u, v, w, z, h, c) {
    h *= this.s * this.up;
    const wall = (a, b, y, high, colour) => this.poly([this.at(u + w * a, v, z + h * y), this.at(u + w * b, v, z + h * y), this.at(u + w * b, v, z + h * (y + high)), this.at(u + w * a, v, z + h * (y + high))], colour);
    const framed = this.near && w < 0.25;
    if (framed) wall(-0.16, 1.16, 0, 1.12, '#FFFAF0');
    wall(0, 1, 0, 1, c);
    if (!framed) return;
    if (h > w * this.tw * 0.9) { for (const x of [0.33, 0.66]) wall(x - 0.03, x + 0.03, 0, 1, shade(c, 0.7)); wall(0.74, 0.88, 0.42, 0.1, '#FFD98A'); } // a door of planks
    else { wall(0.44, 0.56, 0, 1, '#E8D9BE'); wall(0, 1, 0.46, 0.1, '#E8D9BE'); wall(-0.24, 1.24, -0.16, 0.16, '#D9C4A0'); } // a window with a cross and a sill
  }
  shadow(u, v, w, z) { this.pen.globalAlpha = 0.22; this.poly([this.at(u + 0.1, v + w - 0.1, z), this.at(u + w + 0.3, v + w, z), this.at(u + w + 0.3, v + 0.35, z), this.at(u + w - 0.1, v + 0.1, z)], '#24130A'); this.pen.globalAlpha = 1; }
  blob(px, py, rx, ry, c) { const p = this.pen; p.fillStyle = c; p.beginPath(); p.ellipse(px, py, rx, ry, 0, 0, 7); p.fill(); }
  tree(u, v, z, tall, big = 1) {
    const [x, y] = this.at(u, v, z), s = this.s * big, k = this.up;
    this.pen.globalAlpha = 0.22; this.blob(x + 5 * s, y + 2 * s, 11 * s, 11 * s * this.q, '#24130A'); this.pen.globalAlpha = 1;
    this.pen.fillStyle = '#6E4A2C'; this.pen.fillRect(x - 1.5 * s, y - 8 * s * k, 3 * s, 9 * s * k);
    if (tall) { this.blob(x, y - 22 * s * k, 7 * s, 18 * s * k, '#2F6B45'); this.blob(x - 2 * s, y - 22 * s * k, 4 * s, 16 * s * k, '#3F8656'); }
    else {
      const { leaves, name } = this.light.season;
      for (const [a, b, r, n] of [[4, 13, 9, 0], [-4, 15, 9, 1], [0, 20, 8, 2]]) {
        this.blob(x + a * s, y - b * s * k, r * s, r * s, leaves[n]);
        this.blob(x + (a - 4) * s, y - (b + 3) * s * k, 4 * s, 3 * s, shade(leaves[n], 1.19));
        if (name === 'Spring') for (const d of [-3, 1, 4]) this.blob(x + (a + d) * s, y - (b + d - 1) * s * k, 1.2 * s, 1.3 * s, '#FFD7D2');
      }
    }
    if (tall && this.light.season.name === 'Winter') this.blob(x, y - 34 * s * k, 5 * s, 7 * s * k, '#F5FBFF');
  }
  bush(u, v, z) { const [x, y] = this.at(u, v, z), s = this.s; this.pen.globalAlpha = 0.2; this.blob(x + 3 * s, y, 8 * s, 3.5 * s, '#24130A'); this.pen.globalAlpha = 1; for (const [a, b, r, c] of [[3, 4, 5, '#4F8A3E'], [-3, 4, 5, '#5D9845'], [0, 7, 4.6, '#7DB65A']]) this.blob(x + a * s, y - b * s, r * s, r * 0.85 * s, c); }
  boulder(u, v, z, big) {
    const [x, y] = this.at(u, v, z), s = this.s * big, k = this.up, p = (a, b) => [x + a * s, y - b * s * k];
    this.pen.globalAlpha = 0.22; this.blob(x + 4 * s, y + s, 12 * s, 5 * s, '#24130A'); this.pen.globalAlpha = 1;
    this.poly([p(-9, 0), p(-7, 9), p(-1, 16), p(5, 11), p(9, 3), p(4, -3), p(-4, -3)], '#8D8476');
    this.poly([p(-9, 0), p(-7, 9), p(-1, 16), p(-1, 5), p(-4, -3)], '#C4BCAC');
    this.poly([p(-1, 16), p(5, 11), p(3, 4), p(-1, 5)], '#A79E8E');
  }
  /** A donkey with its cart. */
  cart(u, v, z, load, [dx, dy]) {
    const s = this.s, [x, y] = this.at(u, v, z), [a, b] = this.at(u + dx * 1.26, v + dy * 1.26, z), p = this.pen;
    p.globalAlpha = 0.25; this.blob((x + a) / 2, (y + b) / 2 + s, 15 * s, 5 * s, '#24130A'); p.globalAlpha = 1;
    const donkey = () => { p.strokeStyle = '#6E655E'; p.lineWidth = 1.8 * s; p.beginPath(); for (const q of [-4, -2, 3, 5]) { p.moveTo(a + q * s, b - 6 * s); p.lineTo(a + q * s, b); } p.stroke(); this.blob(a, b - 8 * s, 7 * s, 4 * s, '#8F867E'); const h = Math.sign(a - x) || 1; this.blob(a + h * 7 * s, b - 13 * s, 3.4 * s, 2.6 * s, '#8F867E'); this.blob(a + h * 5 * s, b - 17 * s, 1.2 * s, 3 * s, '#6E655E'); };
    const wagon = () => { this.box(u - 0.5, v - 0.5, 1, 1, z + 5 * s, 6, '#A8713F'); if (load) for (const [e, f] of [[-3, 0], [3, 0], [0, -4]]) this.blob(x + e * s, y - 13 * s + f * s, 4 * s, 3.4 * s, load); for (const e of [-6, 6]) { this.blob(x + e * s, y - 3 * s, 4 * s, 4 * s, '#4D3320'); this.blob(x + e * s, y - 3 * s, 2.3 * s, 2.3 * s, '#C98F55'); } };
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
    if (kind === 'trouble' || kind === 'protest' || kind === 'dance') {
      const reach = kind === 'dance' ? 8 : 5;
      for (const side of [-1, 1]) {
        this.line(c, 2.6 * s / this.dpr, [x, y - 8 * s], [x + side * reach * s, y - 11 * s], [x + side * reach * s, y - 15 * s]);
        this.blob(x + side * reach * s, y - 16 * s, 1.6 * s, 1.7 * s, '#FFCCA2');
      }
      if (kind !== 'dance') {
        this.line('#40192B', 1.6 * s / this.dpr, [x - 4 * s, y - 22 * s], [x, y - 18 * s], [x + 4 * s, y - 22 * s]);
      }
    }
  }
  /** A bubble above a home whose people have something to say. */
  bubble(u, v, z) {
    const [x, y] = this.at(u, v, z), p = this.pen, r = Math.max(9 * this.dpr, 10 * this.s);
    p.beginPath(); p.moveTo(x - r * 0.5, y + r * 0.6); p.lineTo(x - r * 0.2, y + r * 1.6); p.lineTo(x + r * 0.4, y + r * 0.7); p.closePath(); p.fillStyle = '#24130A'; p.fill();
    this.blob(x, y, r * 1.35, r, '#24130A'); this.blob(x, y, r * 1.16, r * 0.8, '#FFFFFF');
    for (const k of [-0.55, 0, 0.55]) this.blob(x + k * r, y, r * 0.17, r * 0.17, '#24130A');
  }
  sign(u, v, z, text, back, ink) {
    const [x, y] = this.at(u, v, z), p = this.pen, r = Math.max(8 * this.dpr, 9 * this.s);
    this.blob(x, y, r, r, back); p.fillStyle = ink; p.font = `800 ${r * 1.45}px Nunito, sans-serif`; p.textAlign = 'center'; p.textBaseline = 'middle'; p.fillText(text, x, y + r * 0.08);
  }
  // ---------- buildings ----------
  // A line of pennants hung between poles, with a dip in the middle.
  garland(u, v, z, width) {
    const s = this.s * this.up;
    for (const a of [0, width]) this.box(u + a, v, 0.04, 0.04, z, 32, '#73482C');
    const rope = (t, drop = 0) => this.at(u + width * t, v, z + s * (32 - 5 * Math.sin(Math.PI * t) - drop));
    this.line('#56352B', 1.2, ...Array.from({ length: 11 }, (_, i) => rope(i / 10)));
    for (let k = 0; k < 10; k++) this.poly([rope(k / 10), rope((k + 0.9) / 10), rope((k + 0.45) / 10, 7)], BUNTING[k % 5]);
  }
  // Shoulders, bent arms and the tool held in front, all sized to the yard.
  worker(u, v, z, kind, n) {
    const [x, y] = this.at(u, v, z), s = this.s * 0.79, coat = PAINT[n];
    const pt = (a, b) => [x + a * s, y - b * s];
    const stroke = (c, w, ...path) => this.line(c, w * s / this.dpr, ...path);
    this.blob(x, y, 6 * s, 2 * s, '#48302C55');
    stroke('#573729', 1.8, pt(-3, 0), pt(0, 6), pt(2, 0));
    this.poly([pt(-4, 3), pt(-2, 11), pt(2, 11), pt(3, 3)], coat);
    stroke('#FFDE84', 1, pt(-3, 5), pt(3, 5));
    this.blob(...pt(1, 13), 3 * s, 3.2 * s, '#E8AC7B');
    this.blob(...pt(0, 15), 3.5 * s, 2 * s, '#523325');
    stroke('#E8AC7B', 2, pt(-1, 10), pt(2, 7), pt(5, 9));
    if (['iron', 'gold', 'copper', 'quarry', 'marble', 'smithy', 'forge', 'builder', 'camp'].includes(kind)) {
      stroke('#4D3024', 1.7, pt(4, 6), pt(8, 17));
      stroke('#39404A', 3.5, pt(5, 18), pt(11, 16));
      stroke('#CED5DF', 1, pt(5, 19), pt(11, 17));
    } else if (['farm', 'grove', 'vineyard', 'pasture'].includes(kind)) {
      this.blob(...pt(1, 16), 6 * s, 1.5 * s, '#FFCF62');
      stroke('#674324', 1.5, pt(3, 13), pt(8, 1));
      stroke('#F4E3BE', 2, pt(6, 1), pt(11, 3));
    } else {
      this.blob(...pt(6, 10), 4.5 * s, 2.8 * s, '#AA6236');
      this.blob(...pt(6, 12), 4.5 * s, 1.6 * s, kind === 'fishery' ? '#BEDDE2' : '#FFC857');
    }
  }
  // Rails and stakes are spaced in plots, independent of the footprint.
  stakes(z, paths, building, some) {
    const s = this.s, up = s * this.up * (building ? 0.5 : 1);
    const season = this.light.season.name, winter = season === 'Winter';
    const bark = { Spring: '#884D2B', Summer: '#A46332', Autumn: '#743B24', Winter: '#764731' }[season];
    const posts = [];
    for (const [a, b, dx, dy] of paths) {
      for (const h of this.near ? [5, 12] : [9]) {
        const path = [this.at(a, b, z + h * up), this.at(a + dx, b + dy, z + h * up)];
        this.line('#452C24', 3.6 * s / this.dpr, ...path);
        if (this.near) this.line(winter ? snow : '#BE8651', 1.6 * s / this.dpr, ...path);
      }
      const n = Math.round((dx + dy) * (this.near ? 4 : 2));
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n, lean = (j % 2 ? 0.31 : 0.26) * (building ? 0.5 : 1);
        posts.push([a + dx * t, b + dy * t, dy ? lean : 0, dx ? lean : 0]);
      }
    }
    posts.sort(([a, b], [c, d]) => a + b - c - d);
    for (const [j, [a, b, dx, dy]] of posts.entries()) {
      const h = 22 + (j + some) % 4, r = (this.near ? 2.4 : 4) * s;
      const [x, y] = this.at(a, b, z), [u, v] = this.at(a + dx * 0.66, b + dy * 0.66, z + (h - 7) * up);
      const tip = this.at(a + dx, b + dy, z + h * up);
      this.poly([[x - r, y], [u - r, v], tip, [u + r, v], [x + r, y]], bark, '#492C22', s / this.dpr);
      this.poly([[u - r, v], tip, [u + r, v], [u, v + 2 * up]], winter ? snow : '#FFD18D');
      if (!this.near) continue;
      this.poly([[x, y], [u, v], [u + r, v], [x + r, y]], '#542F22');
      this.poly([[u, v + 2 * up], tip, [u + r, v]], winter ? '#B7CDD6' : '#C1834C');
      this.line('#DBA66D', 1.5 * s / this.dpr, [u - r, v + 4 * up], [u + r, v + 3 * up]);
      if (j % 5 === 1) this.blob(x, y, 4 * s, 2 * s, this.light.season.leaves[1]);
    }
  }
  // Split runs at half-plot intervals for depth sorting through corners and
  // crossings. Only the ends inside the footprint need a projecting end stone.
  masonry(z, paths, building, some, size) {
    const up = this.s * this.up, season = this.light.season.name;
    const stone = limestone[season], cap = season === 'Winter' ? snow : '#FFF0D0';
    const blocks = [];
    for (const [a, b, dx, dy] of paths) {
      const length = dx + dy, from = dx ? a : b;
      const count = this.near ? Math.ceil(length * 2) : 1;
      for (let j = 0; j < count; j++) {
        const start = from + length * j / count - (j === 0 && from >= 0.5 ? 0.16 : 0);
        const end = from + length * (j + 1) / count + (j === count - 1 && from + length <= size - 0.5 ? 0.16 : 0);
        blocks.push(dx ? [start, b - 0.16, end - start, 0.32, j] : [a - 0.16, start, 0.32, end - start, j]);
      }
    }
    blocks.sort(([a, b], [c, d]) => a + b - c - d);
    for (const [a, b, w, d, j] of blocks) {
      const foot = this.near ? this.box(a, b, w, d, z, 4, '#958575') : z;
      const high = (building ? 9 : 18) + (this.near ? 0 : 4);
      const top = this.box(a, b, w, d, foot, high, stone, cap, false);
      if (!this.near) continue;
      const joint = (...path) => this.line('#99826B', this.s * 0.85 / this.dpr, ...path);
      for (let h = 6; h < high; h += 6) {
        const y = foot + h * up, seam = h === 6 ? 0.32 : 0.78;
        joint(this.at(a, b + d, y), this.at(a + w, b + d, y), this.at(a + w, b, y));
        for (const [x, v] of [[a + w * seam, b + d], [a + w, b + d * seam]]) joint(this.at(x, v, y), this.at(x, v, y - 6 * up));
      }
      const x = a + w / 2, y = b + d / 2;
      if (building) {
        if (!(j % 2)) this.box(x - 0.11, y - 0.14, 0.22, 0.28, top, 3, stone, cap);
        continue;
      }
      const ledge = this.box(a - 0.02, b - 0.02, w + 0.04, d + 0.04, top, 3, '#F1DEC1', cap);
      if (j % 2) continue;
      this.box(x - 0.14, y - 0.14, 0.28, 0.28, ledge, 5, stone, cap);
      // A three-cell blinker cut into the dressed face.
      for (const t of [-0.105, 0, 0.105]) {
        const at = (p, h) => this.at(w > d ? x + t + p : a + w, w > d ? b + d : y + t + p, top - h * up);
        this.poly([at(-0.034, 2), at(0.034, 2), at(0.034, 5), at(-0.034, 5)], PAINT[some]);
      }
    }
  }
  // a runs across the road, b along it. Keep the mechanism on the visible face.
  gatehouse(i, z, { edges, across }, some, w) {
    const s = this.s, up = s * this.up, unit = s / this.dpr, building = !!i.left;
    const season = this.light.season.name, stone = limestone[season], cap = season === 'Winter' ? snow : '#FFF0D0';
    const { start, span, point, lamp } = gatePlan(w, across);
    const c = w / 2, shut = i.shut === true;
    const at = (a, b, h) => this.at(...point(start + a, c + b), z + h * up);
    const box = (a, b, width, depth, h, tall, colour, top) =>
      this.box(...point(start + a, c + b), ...point(width, depth), z + h * up, tall, colour, top);
    // Short returns pick up off-centre walls while leaving the passage clear.
    const wings = [];
    for (const [j, offsets] of edges.entries()) {
      const alongV = j % 2, far = j < 2;
      if (!!alongV === across) {
        if (start) wings.push([...point(far ? w - start : 0, c), ...point(start, 0)]);
        if (w > 1 && offsets.length) {
          const low = Math.min(c, ...offsets), high = Math.max(c, ...offsets);
          const edge = far ? w - 0.16 : 0.16;
          if (high > low) wings.push([...point(edge, low), ...point(0, high - low)]);
        }
      } else for (const a of offsets) {
        const side = a < c ? Math.min(a, start + 0.1) : Math.max(a, w - start - 0.1);
        wings.push([...point(side, far ? c : 0), ...point(0, c)]);
        if (side !== a) wings.push([...point(Math.min(side, a), far ? w - 0.16 : 0.16), ...point(Math.abs(a - side), 0)]);
      }
    }
    this.masonry(z, wings, building, some, w);
    // A row of paired boundary stones marks each approach to the paved court.
    if (this.near) for (let b = 0.86; b < c; b += 0.9) {
      for (const side of [-b, b]) for (const a of [0, span - 0.14]) {
        box(a, side - 0.07, 0.14, 0.14, 0, building ? 3 : 7, stone, cap);
      }
    }
    if (i.kind === 'toll') {
      const high = building ? 13 : 26, hall = 0.27 + (span - 1) * 0.28;
      box(0, -0.2, hall, 0.4, 0, high, PLASTER[some], cap);
      box(0, -0.22, hall + 0.02, 0.44, 0, 4, stone, cap);
      box(span - 0.12, -0.08, 0.12, 0.2, 0, high * 0.46, '#70442D', cap);
      box(0, -0.21, hall + 0.01, 0.43, high * 0.4, 2, PAINT[some], cap);
      const bays = Math.ceil(hall / 0.28);
      for (let j = 0; j < bays; j++) {
        const a = j * hall / bays;
        if (building) box(a + 0.03, -0.18, 0.04, 0.36, high, 3, '#885634', cap);
        else box(a + 0.04, 0.2, hall / bays - 0.08, 0.01, 13, 9, '#513736');
      }
      if (!building) this.roof(...point(start, c - 0.23), ...point(hall + 0.04, 0.46), z + high * up, 7, CLAY[some], '#FFE3A0');
      const reach = span - hall - 0.04;
      const beam = t => at(hall - 0.01 + (shut ? reach : 0.24) * t, 0.19,
        (13 + (shut ? 0 : (32 + 22 * (reach - 0.69)) * t)) * (building ? 0.5 : 1));
      const thick = Math.max(3, 8.6 * unit);
      this.line('#331B24', thick, beam(0), beam(1));
      const bands = this.near ? 2 * Math.round(reach * 3) + 1 : 3;
      for (let j = 0; j < bands; j++) this.line(j % 2 ? '#FFF8DD' : '#D83921', thick * 0.66, beam(j / bands), beam((j + 1) / bands));
      this.blob(...beam(0), 4.5 * s, 4.5 * s, '#533325');
      this.blob(...beam(0), 2.4 * s, 2.4 * s, '#FFC857');
    } else {
      const high = building ? 31 : 43;
      for (const a of [0, span - 0.17]) {
        box(a, -0.16, 0.17, 0.32, 0, high, stone, cap);
        if (this.near) for (let h = 0; h < high - 4; h += 9) box(a, -0.17, 0.17, 0.34, h, 2, '#A48B73', cap);
        box(a - 0.025, -0.19, 0.22, 0.38, high - 4, 4, '#EBD5AD', cap);
      }
      if (building) box(0, -0.07, span, 0.14, high, 3, '#8D542E', cap);
      else {
        box(-0.04, -0.23, span + 0.08, 0.46, high, 14, stone);
        box(-0.06, -0.25, span + 0.12, 0.5, high + 1, 12, '#275C76');
        for (let a = 0.06; a < span / 2 - 0.2; a += 0.34) {
          for (const x of [a, span - a - 0.12]) box(x, 0.25, 0.12, 0.01, high + 3, 8, '#172F40');
        }
        if (this.near) for (const [x, y] of [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]]) {
          const a = span / 2 - 0.16 + 0.11 * x, h = high + 9 - 3.4 * y;
          this.poly([at(a, 0.26, h), at(a + 0.08, 0.26, h), at(a + 0.08, 0.26, h + 2.5), at(a, 0.26, h + 2.5)], '#FFE29D');
        }
        box(-0.07, -0.26, span + 0.14, 0.52, high + 14, 3, '#FFF0D0');
        this.roof(...point(start - 0.06, c - 0.25), ...point(span + 0.12, 0.5), z + (high + 17) * up, 9, CLAY[some], '#FFE3A0');
      }
      const links = this.near ? (shut ? 2 * Math.round((span - 0.2) * 4) : 6) : 4;
      const chain = Array.from({ length: links + 1 }, (_, j) => {
        const t = j / links;
        return shut ? at(0.08 + t * (span - 0.16), 0.21, 21 - 5 * Math.sin(Math.PI * t)) : at(0.12, 0.21, 30 - 27 * t);
      });
      const thick = Math.max(2.8, 7.4 * unit), link = thick * this.dpr;
      this.line('#20182A', thick, ...chain);
      for (const [j, p] of chain.entries()) this.blob(...p, link * (j % 2 ? 0.14 : 0.31), link * 0.27, j % 2 ? '#B18A50' : '#FFE2A1');
      if (shut) {
        const [x, y] = chain[links / 2], r = link * 0.84;
        this.poly([[x, y - r], [x + r, y], [x, y + r], [x - r, y]], '#FFCA47', '#362232', thick * 0.22);
        this.blob(x, y, r * 0.37, r * 0.37, '#573425');
      }
    }
    if (!building) {
      const [a, b, h] = lamp(i.kind);
      this.box(a - 0.045, b - 0.045, 0.09, 0.09, z + (h - 3) * up, 6, '#B87932', '#603525');
    }
  }
  item(city, i, u, v, z, on) {
    const plots = footprint(i), art = border(i.kind) ? plots : FIELDS.includes(i.kind) ? plots / PLOTS : ART[i.kind] || 1;
    const state = border(i.kind) ? joins(i, on ?? layout(city), this.view.turn)
      : i.kind === 'home' ? [i.level, ruined(i), city.party || !city.items.length ? 'thrives' : doing(city, i).word].join() : '';
    if ((i.left && !border(i.kind)) || !this.models || !this.look || !this.lift) { this.model(u, v, plots / art, () => this.build(city, i, 0, 0, z, art, state)); return; }
    // A finished model is drawn once and kept, because every roof has its tiles.
    const id = [i.kind, plots, !!i.left, border(i.kind) ? JSON.stringify(state) : state, i.shut === true, i.post, variant(city, i), !!i.rest, !!i.hurt, angry(i), !!city.party].join();
    const high = (i.kind === 'toll' ? 98 : 75) * plots / PLOTS / Math.max(1, art) * this.s + 20 * this.dpr;
    this.cached(id, u, v, z, plots * this.step, high, () => {
      this.model(0, 0, plots / art, () => this.build(city, i, 0, 0, 0, art, state));
    });
  }
  cached(id, u, v, z, width, high, draw) {
    let m = this.models.get(id);
    if (!m) {
      const c = document.createElement('canvas'), pen = this.pen, was = [this.ox, this.oy, this.sub];
      c.width = Math.ceil(width * 1.5 + 8); c.height = Math.ceil(width * this.q + high + width * 0.2);
      this.pen = c.getContext('2d'); this.ox = c.width / 2; this.oy = Math.ceil(high); this.sub = null;
      draw();
      m = { c, x: this.ox, y: this.oy }; this.pen = pen; [this.ox, this.oy, this.sub] = was;
      if (this.models.size >= 128) this.models.delete(this.models.keys().next().value);
      this.models.set(id, m);
    }
    const [x, y] = this.at(u, v, z);
    this.pen.drawImage(m.c, Math.round(x - m.x), Math.round(y - m.y));
  }
  wild(kind, u, v, z, size) {
    this.cached(kind + size, u, v, z, this.tw * size, this.tw * size, () => {
      if (kind === 'boulder') this.boulder(0, 0, 0, size);
      else if (kind === 'bush') this.bush(0, 0, 0);
      else this.tree(0, 0, 0, kind === 'cypress', size);
    });
  }
  build(city, i, u, v, z, w, state) {
    const k = KINDS[i.kind], some = variant(city, i), wall = PLASTER[some];
    if (border(i.kind)) {
      if (gate(i.kind)) this.gatehouse(i, z, state, some, w);
      else if (i.kind === 'spikes') this.stakes(z, runs(w, state.edges), !!i.left, some);
      else this.masonry(z, runs(w, state.edges), !!i.left, some, w);
      return;
    }
    if (i.left && i.kind !== 'road') {
      this.flat(u + 0.08, v + 0.08, w - 0.16, z + 1, '#C9A36A');
      for (const [a, b] of [[0.12, 0.12], [w - 0.18, 0.12], [0.12, w - 0.18], [w - 0.18, w - 0.18]]) this.box(u + a, v + b, 0.06, 0.06, z, 16, '#7A5230');
      const done = 1 - i.left / k.time;
      if (done) this.box(u + 0.2, v + 0.2, w - 0.4, w - 0.4, z, 14 * done, '#E9D9B8');
      this.worker(u + 0.5 * w, v + 0.95 * w, z, 'builder', some);
      const [x, y] = this.at(u + w / 2, v + w / 2, z + 26 * this.s), long = Math.max(20 * this.dpr, 26 * this.s) * (w > 1 ? 1.5 : 1), high = 5 * this.dpr;
      this.pen.fillStyle = '#24130A'; this.pen.fillRect(x - long / 2 - 1, y - 1, long + 2, high + 2); this.pen.fillStyle = '#79E8BE'; this.pen.fillRect(x - long / 2, y, long * done, high);
      return;
    }
    const up = this.s * this.up;
    const hut = (a, b, c, d, h, roof, r = 9) => {
      const high = h + (some % 2) * 3 + this.stage;
      const top = this.box(u + a, v + b, c, d, z, high, wall);
      const front = v + b + d;
      this.hole(u + a + c * 0.38, front, c * 0.24, z, h * 0.62, '#6B4A31');
      for (const t of [0.08, 0.76]) this.hole(u + a + c * t, front, c * 0.14, z + 6 * up, 4, '#463946');
      if (this.stage) {
        this.line(PAINT[some], 2 * this.s / this.dpr, this.at(u + a, front, top - 2 * up), this.at(u + a + c, front, top - 2 * up));
        if (this.stage >= 2) for (const t of [0.05, 0.9]) this.box(u + a + c * t, front, 0.05, 0.05, z, high, '#FFF3D6');
      }
      this.roof(u + a, v + b, c, d, top, r + some, roof, wall);
      return top;
    };
    if (k?.gives && !FIELDS.includes(i.kind)) this.flat(u + 0.02, v + 0.02, 0.96, z, ['#C49760', '#D6B279', '#DECAA3', '#EBD9B6'][this.stage]);
    const pile = (a, b, c) => { const [x, y] = this.at(u + a, v + b, z), s = this.s; for (const [e, f, r] of [[-5, 0, 4], [4, 1, 4.5], [0, -4, 5]]) { this.blob(x + e * s, y + f * s - 2 * s, r * s, r * s, shade(c, 0.72)); this.blob(x + e * s - s, y + f * s - 3 * s, r * 0.7 * s, r * 0.7 * s, c); } };
    const mine = (c) => { this.shadow(u, v, 1, z); this.box(u + 0.1, v + 0.1, 0.8, 0.55, z, 22, '#6D6358'); this.hole(u + 0.3, v + 0.65, 0.4, z, 16, '#1B1118'); for (const a of [0.26, 0.66]) this.hole(u + a, v + 0.66, 0.07, z, 17, '#A87A4C'); pile(0.72, 0.88, c); };
    switch (i.kind) {
      case 'road': this.flat(u, v, w, z + 0.5, '#E3CC9A'); if (i.post) { this.box(u + 0.24, v + 0.04, 0.06, 0.06, z, 24, '#6B4326'); this.box(u + 0.08, v + 0.05, 0.36, 0.05, z + 16 * this.s * this.up, 7, '#F4E3C0'); } break;
      case 'home': this.home(i, u, v, z, wall, state.split(',')[2], some); break;
      case 'stall': { this.shadow(u, v, 1, z); this.flat(u + 0.04, v + 0.04, 0.92, z + 0.5, '#E2CFA8'); const lift = z + 15 * this.s * this.up; for (const [a, b] of [[0.12, 0.16], [0.84, 0.16], [0.12, 0.62], [0.84, 0.62]]) this.box(u + a, v + b, 0.05, 0.05, z, 15, '#7A5230'); this.box(u + 0.14, v + 0.5, 0.74, 0.2, z, 7, '#A87A4C'); for (const [a, c] of [[0.25, '#E9B23C'], [0.5, '#7FA544'], [0.75, '#8F3C6C']]) { const [x, y] = this.at(u + a, v + 0.6, z + 9 * this.s * this.up); this.blob(x, y, 4 * this.s, 3 * this.s, c); } for (let k = 0; k < 4; k++) this.poly([this.at(u + 0.06 + k * 0.22, v + 0.1, lift + 5 * this.s), this.at(u + 0.28 + k * 0.22, v + 0.1, lift + 5 * this.s), this.at(u + 0.28 + k * 0.22, v + 0.78, lift), this.at(u + 0.06 + k * 0.22, v + 0.78, lift)], k % 2 ? '#FFF2D8' : PAINT[some]); break; }
      case 'watch': { this.shadow(u, v, 1, z); const top = this.box(u + 0.2, v + 0.2, 0.6, 0.6, z, 34, '#D9CDB8'); this.hole(u + 0.4, v + 0.8, 0.2, z, 11, '#6B4A31'); this.hole(u + 0.42, v + 0.8, 0.16, z + 20 * this.s * this.up, 7, '#3A2C3F'); this.box(u + 0.12, v + 0.12, 0.76, 0.76, top, 4, '#EFE6D4'); for (const [a, b] of [[0.12, 0.12], [0.7, 0.12], [0.12, 0.7], [0.7, 0.7]]) this.box(u + a, v + b, 0.18, 0.18, top + 4 * this.s * this.up, 6, '#D9CDB8'); break; }
      case 'well': { this.flat(u + 0.1, v + 0.1, 0.8, z + 0.5, '#DCCBA2'); const [x, y] = this.at(u + 0.5, v + 0.5, z), s = this.s; this.blob(x, y, 15 * s, 15 * s * this.q, '#B9AB93'); this.blob(x, y - 6 * s * this.up, 15 * s, 15 * s * this.q, '#F4EAD6'); this.blob(x, y - 6 * s * this.up, 11 * s, 11 * s * this.q, '#58B6D8'); break; }
      case 'garden': this.flat(u + 0.03, v + 0.03, w - 0.06, z + 0.5, '#6FAE54'); this.tree(u + w * 0.3, v + w * 0.35, z, true, 0.5); this.tree(u + w * 0.68, v + w * 0.62, z, false, 0.5); for (let k = 0; k < 9; k++) { const [x, y] = this.at(u + 0.08 + luck(k, 3) * (w - 0.16), v + 0.08 + luck(k, 4) * (w - 0.16), z); this.blob(x, y - 2 * this.s, 1.8 * this.s, 1.8 * this.s, ['#E85C8A', '#FFC857', '#F4EAD6'][k % 3]); } break;
      case 'farm': {
        this.flat(u + 0.03, v + 0.03, w - 0.06, z + 0.5, '#B98A45'); const p = this.pen, s = this.s, crop = { Spring: '#A8D163', Winter: '#F6F4DC', Autumn: '#F0B148' }[this.light.season.name] || '#F6D06A';
        for (let b = 0.12; b < w - 0.05; b += 0.17) { this.line('#A07438', 1, this.at(u + 0.06, v + b + 0.07, z), this.at(u + w - 0.06, v + b + 0.07, z)); for (let a = 0.1; a < w - 0.05; a += 0.11) { const [x, y] = this.at(u + a, v + b, z), high = (4 + luck(a * 99, b * 99, some) * 4 + this.stage) * s * this.up; p.fillStyle = luck(b * 99, a * 99) < 0.5 ? '#E0AC3A' : '#C99530'; p.fillRect(x - 0.9 * s, y - high, 1.8 * s, high); p.fillStyle = crop; p.fillRect(x - 1.5 * s, y - high - 2 * s, 3 * s, 3.4 * s); } }
        const [x, y] = this.at(u + w * 0.62, v + w * 0.4, z); p.fillStyle = '#7A5230'; p.fillRect(x - s, y - 24 * s, 2 * s, 24 * s); p.fillRect(x - 8 * s, y - 18 * s, 16 * s, 1.8 * s); this.blob(x, y - 26 * s, 3.4 * s, 3.4 * s, '#E9D5A6'); this.blob(x, y - 28.5 * s, 6 * s, 1.8 * s, '#A87A4C'); break; // a scarecrow
      }
      case 'bakery': { this.shadow(u, v, 1, z); hut(0.06, 0.1, 0.6, 0.72, 15, '#C2703D'); const [x, y] = this.at(u + 0.76, v + 0.62, z), s = this.s; this.blob(x, y - 5 * s, 9 * s, 8 * s, '#D9BE9A'); this.blob(x + s, y - 3 * s, 3.4 * s, 3.6 * s, '#2A1610'); this.blob(x + s, y - 2 * s, 2 * s, 1.8 * s, '#FF9A3D'); for (const [a, b] of [[0.2, 0.93], [0.36, 0.95]]) { const [e, f] = this.at(u + a, v + b, z); this.blob(e, f - 3 * s, 4 * s, 2.6 * s, '#DB9A4B'); } break; }
      case 'sawmill': this.shadow(u, v, 1, z); hut(0.06, 0.06, 0.56, 0.56, 14, '#8A6A3F'); for (let k = 0; k < 4; k++) this.box(u + 0.68, v + 0.12 + (k % 2) * 0.05, 0.24, 0.62, z + k * 3 * this.s * this.up, 3, k % 2 ? '#D3A06A' : '#E8BE86'); this.box(u + 0.1, v + 0.76, 0.6, 0.12, z, 6, '#B27A45', '#E8BE86'); break;
      case 'winepress': case 'oilpress': { const wine = i.kind === 'winepress', juice = wine ? '#7A2F5B' : '#8C9B3A', s = this.s; this.shadow(u, v, 1, z); hut(0.06, 0.06, 0.62, 0.5, 14, wine ? '#8F3C6C' : '#7D8F35'); const [x, y] = this.at(u + 0.62, v + 0.72, z); this.blob(x, y, 12 * s, 12 * s * this.q, '#7A5230'); this.blob(x, y - 6 * s * this.up, 12 * s, 12 * s * this.q, '#A8713F'); this.blob(x, y - 6 * s * this.up, 9.5 * s, 9.5 * s * this.q, juice); this.pen.fillStyle = '#5B4028'; this.pen.fillRect(x - s, y - 24 * s * this.up, 2 * s, 19 * s * this.up); for (const a of [0.12, 0.28]) { const [e, f] = this.at(u + a, v + 0.86, z); this.blob(e, f - 4 * s, 3.4 * s, 5 * s, '#B5643A'); this.blob(e, f - 9 * s, 1.8 * s, 1.4 * s, juice); } break; }
      case 'smithy': { this.shadow(u, v, 1, z); const top = hut(0.06, 0.08, 0.8, 0.6, 15, '#4E5566'); this.box(u + 0.1, v + 0.14, 0.18, 0.18, top, 14, '#8D6A55'); this.box(u + 0.56, v + 0.78, 0.24, 0.12, z, 6, '#5B616E', '#AEB6C4'); const [x, y] = this.at(u + 0.3, v + 0.86, z); this.blob(x, y - 3 * this.s, 5 * this.s, 4 * this.s, '#3A2C2A'); this.blob(x, y - 4 * this.s, 3 * this.s, 2.2 * this.s, '#FF9A3D'); break; }
      case 'fishery': { this.shadow(u, v, 1, z); hut(0.06, 0.1, 0.56, 0.56, 13, '#4F8FA8'); for (const a of [0.7, 0.92]) this.box(u + a, v + 0.2, 0.05, 0.05, z, 16, '#7A5230'); this.box(u + 0.7, v + 0.2, 0.26, 0.04, z + 14 * this.s * this.up, 2, '#7A5230'); for (const a of [0.76, 0.86]) { const [x, y] = this.at(u + a, v + 0.22, z + 9 * this.s * this.up); this.blob(x, y, 1.8 * this.s, 4 * this.s, '#C9DCE6'); } this.poly([this.at(u + 0.2, v + 0.78, z + 1), this.at(u + 0.8, v + 0.78, z + 1), this.at(u + 0.95, v + 0.88, z + 6 * this.s), this.at(u + 0.8, v + 0.98, z + 1), this.at(u + 0.2, v + 0.98, z + 1)], '#93623B', '#5B3A20'); break; }
      case 'pasture': { this.flat(u + 0.03, v + 0.03, w - 0.06, z + 0.5, this.light.season.grass); for (let k = 0; k < 5; k++) { const [x, y] = this.at(u + 0.25 + luck(k, some, 1) * (w - 0.55), v + 0.2 + (k + 0.3) * (w - 0.5) / 5, z), s = this.s; this.pen.fillStyle = '#3A3330'; this.pen.fillRect(x - 3 * s, y - 3 * s, 1.4 * s, 4 * s); this.pen.fillRect(x + 2 * s, y - 3 * s, 1.4 * s, 4 * s); this.blob(x, y - 6 * s, 6 * s, 4.4 * s, '#EFE9DC'); this.blob(x - s, y - 7 * s, 4.6 * s, 3.2 * s, '#FFFDF6'); this.blob(x + 5.5 * s, y - 8 * s, 2.3 * s, 2 * s, '#3A3330'); } const n = Math.round(w * 4); for (let k = 0; k <= n; k++) { const f = 0.04 + k * (w - 0.1) / n; this.box(u + f, v + w - 0.07, 0.05, 0.05, z, 8, '#A8713F'); this.box(u + w - 0.07, v + f, 0.05, 0.05, z, 8, '#A8713F'); } for (const h of [3, 6]) this.line('#8A5A30', 1.4 * this.s / this.dpr, this.at(u + 0.05, v + w - 0.04, z + h * this.s * this.up), this.at(u + w - 0.04, v + w - 0.04, z + h * this.s * this.up), this.at(u + w - 0.04, v + 0.05, z + h * this.s * this.up)); break; }
      case 'weavery': { this.shadow(u, v, 1, z); hut(0.06, 0.06, 0.84, 0.56, 16, '#B25A7C'); for (const [a, c] of [[0.1, '#D8455A'], [0.38, '#3B7EA8'], [0.66, '#E9B23C']]) this.poly([this.at(u + a, v + 0.8, z + 13 * this.s * this.up), this.at(u + a + 0.22, v + 0.8, z + 13 * this.s * this.up), this.at(u + a + 0.22, v + 0.8, z + 2), this.at(u + a, v + 0.8, z + 2)], c); this.box(u + 0.06, v + 0.8, 0.86, 0.03, z + 13 * this.s * this.up, 1.5, '#7A5230'); break; }
      case 'claypit': this.flat(u + 0.05, v + 0.05, w - 0.1, z + 0.5, '#B5734A'); for (const [k, c] of [[0.16, '#9A5C3A'], [0.26, '#8A4F30'], [0.36, '#6E3C24']]) this.flat(u + w * k, v + w * k, w * (0.95 - 1.6 * k), z + 0.6, c); for (const [a, b] of [[0.8, 0.82], [0.88, 0.5], [0.45, 0.9]]) pile(w * a, w * b, '#C98058'); this.box(u + 0.08, v + w - 0.3, 0.3, 0.18, z, 4, '#A8713F', '#C98058'); this.box(u + w * 0.5, v + w * 0.42, 0.08, 0.5, z, 1.5, '#A8713F'); break;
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
      case 'vineyard': { this.flat(u + 0.03, v + 0.03, w - 0.06, z + 0.5, '#93A651'); const s = this.s; for (let b = 0.2; b < w - 0.05; b += 0.28) { this.line('#6E5A44', 1.2 * s / this.dpr, this.at(u + 0.08, v + b, z + 9 * s), this.at(u + w - 0.08, v + b, z + 9 * s)); for (let a = 0.12; a < w - 0.05; a += 0.19) { const [x, y] = this.at(u + a, v + b, z), g = luck(a * 99, b * 99); this.pen.fillStyle = '#5B4028'; this.pen.fillRect(x - s * 0.8, y - 8 * s, 1.6 * s, 9 * s); this.blob(x, y - 9 * s, 4.6 * s, 4 * s, g < 0.5 ? '#4F8A3E' : '#5D9845'); this.blob(x - s, y - 10.5 * s, 2.8 * s, 2.2 * s, '#7DB65A'); for (const [e, f] of [[1.6, 6.5], [2.6, 5], [0.8, 4.8]]) this.blob(x + e * s, y - f * s, 1.2 * s, 1.2 * s, '#7A3B86'); } } break; }
      case 'grove': this.flat(u + 0.03, v + 0.03, w - 0.06, z + 0.5, '#B7B878'); for (let b = 0.25; b < w; b += 0.52) for (let a = 0.25; a < w; a += 0.52) { const [x, y] = this.at(u + a + luck(a * 9, b * 9) * 0.1, v + b, z), s = this.s; this.pen.globalAlpha = 0.2; this.blob(x + 4 * s, y + s, 8 * s, 4 * s, '#24130A'); this.pen.globalAlpha = 1; this.pen.fillStyle = '#6E5A44'; this.pen.fillRect(x - 1.4 * s, y - 6 * s, 2.8 * s, 7 * s); this.blob(x, y - 11 * s, 8 * s, 7 * s, '#7E936A'); this.blob(x - 2 * s, y - 13 * s, 5.6 * s, 5 * s, '#94A87D'); this.blob(x - 3 * s, y - 15 * s, 3 * s, 2.4 * s, '#B4C49E'); for (const [e, f] of [[3, 9], [-3, 9], [1, 13]]) this.blob(x + e * s, y - f * s, 0.8 * s, s, '#66753F'); } break;
      case 'shrine': this.shadow(u, v, 1, z); this.columns(u + 0.06, v + 0.12, 0.88, 0.76, z, 18, '#7A5AA0'); break;
      case 'theatre': {
        this.flat(u + 0.04, v + 0.04, 1.92, z, '#E2CFA8');
        const [x, y] = this.at(u + 1, v + 1, z);
        for (let r = 5; r > 0; r--) {
          const high = r * 3 * up, radius = r * 8 * this.s;
          this.blob(x, y - high + 3 * up, radius, radius * this.q, '#B89A7C');
          this.blob(x, y - high, radius, radius * this.q, '#F6E8D0');
          if (r > 2) for (let j = 0; j < r * 3; j++) {
            const angle = Math.PI * (1 + j / (r * 3));
            const a = x + Math.cos(angle) * radius * 0.92, b = y - high + Math.sin(angle) * radius * this.q * 0.92;
            this.blob(a, b - 2 * this.s, 2.4 * this.s, 3 * this.s, PAINT[(j + some + r) % 4]);
            this.blob(a, b - 5 * this.s, 1.7 * this.s, 1.7 * this.s, '#BE8155');
          }
        }
        this.blob(x, y, 12 * this.s, 12 * this.s * this.q, '#D9A95C');
        this.person(u + 1, v + 1, z, '#AE3F38', false, 'player');
        this.box(u + 0.7, v + 1.62, 0.7, 0.24, z, 14, '#F0E6D0');
        break;
      }
      case 'temple': this.shadow(u, v, 3, z); this.columns(u + 0.12, v + 0.3, 2.76, 2.4, z, 36, '#3B7EA8'); break;
      case 'market': {
        this.flat(u, v, 2, z, '#E9D8B4');
        for (const d of [0.12, 0.23]) this.flat(u + d, v + d, 2 - 2 * d, z, null, '#B87953', 1);
        const [x, y] = this.at(u + 1, v + 1, z), s = this.s;
        for (const [h, r, c] of [[0, 20, '#AC8463'], [4, 20, '#FFF3DB'], [4, 17, '#3290AE'], [5, 14, '#81D6DF']]) this.blob(x, y - h * up, r * s, r * s * this.q, c);
        const high = 15 + this.stage * 4;
        this.box(u + 0.93, v + 0.93, 0.14, 0.14, z, high, '#FFFAF0');
        this.blob(x, y - high * up, 7 * s, 3 * s, '#D7A857');
        for (const side of [-1, 1]) {
          const p = this.pen;
          p.beginPath(); p.moveTo(x, y - high * up);
          p.quadraticCurveTo(x + side * 11 * s, y - (high + 9) * up, x + side * 12 * s, y - 5 * up);
          p.strokeStyle = '#E4FBFF'; p.lineWidth = 1.4 * s; p.stroke();
        }
        let n = 0;
        for (const [a, b] of [[0.08, 0.08], [1.32, 0.08], [0.08, 1.32], [1.32, 1.32]]) {
          const c = BUNTING[(n++ + some) % 5];
          this.box(u + a + 0.06, v + b + 0.06, 0.48, 0.42, z, 7, '#A87A4C');
          for (const post of [0.04, 0.52]) this.box(u + a + post, v + b + 0.46, 0.04, 0.04, z, 14, '#71402A');
          this.roof(u + a, v + b, 0.6, 0.55, z + 14 * up, 6 + this.stage, c, '#FFF2D8');
          for (let j = 0; j < 3; j++) this.blob(...this.at(u + a + 0.16 + j * 0.14, v + b + 0.54, z + 8 * up), 2 * s, 2 * s, ['#984444', '#709343', '#FFC857'][j]);
        }
        this.worker(u + 0.72, v + 1.68, z, 'market', some);
        this.worker(u + 1.78, v + 0.78, z, 'market', (some + 1) % 4);
        if (city.party) {
          this.garland(u + 0.1, v + 0.06, z, 1.8);
          this.garland(u + 0.1, v + 1.87, z, 1.8);
          for (const [a, b, c] of [[0.82, 1.94, 0], [1.11, 1.85, 2], [1.95, 1.1, 4]]) this.person(u + a, v + b, z, BUNTING[c], false, 'dance');
        }
        break;
      }
    }
    if (i.hurt) {
      // Split timbers across the entrance remain visible with roof signs off.
      for (const h of [1, -1]) this.line('#4D2B26', 4 * this.s / this.dpr,
        this.at(u + w * 0.22, v + w * 0.94, z + (9 + h * 7) * up),
        this.at(u + w * 0.83, v + w * 0.94, z + (9 - h * 7) * up));
    } else if (!i.rest && (k?.gives || ['granary', 'stall', 'quay'].includes(i.kind))) {
      this.worker(u + w * (0.62 + some * 0.08), v + w * 0.94, z, i.kind, some);
      if (this.stage >= 2 && w > 1) this.worker(u + w * 0.22, v + w * 0.85, z, i.kind, (some + 1) % 4);
    }
    if (city.party && i.kind === 'home' && !ruined(i)) {
      const top = [20, 25, 36, 44, 43, 53][i.level] * up;
      const x = u + 0.35, y = v + 0.36;
      this.line('#664229', 1.5, this.at(x, y, z + top - 8 * up), this.at(x, y, z + top + 16 * up));
      this.poly([this.at(x, y, z + top + 16 * up), this.at(x + 0.38, y, z + top + 16 * up),
        this.at(x + 0.26, y, z + top + 12 * up), this.at(x + 0.38, y, z + top + 8 * up),
        this.at(x, y, z + top + 8 * up)], BUNTING[some], '#FFF1CD', 1);
    }
    if (angry(i)) this.person(u + 0.76, v + 0.99, z, '#8C2D3C', false, 'protest');
  }
  /** A home, from the shack to the mansion. */
  home(i, u, v, z, wall, word, some) {
    const up = this.s * this.up, grey = word === 'fades';
    const roof = grey ? '#7887A0' : word === 'crowded' ? '#B3262B' : CLAY[some], white = grey ? '#D9D3CC' : wall;
    const trim = PAINT[some], pitch = 7 + some * 2;
    if (!ruined(i)) {
      this.flat(u + 0.02, v + 0.02, 0.96, z, ['#BE995F', '#CEA76C', '#DDC390', '#F3DEAE'][this.stage]);
      if (this.stage >= 2) this.flat(u + 0.06, v + 0.06, 0.88, z, null, '#AF7656', 1);
    }
    const window = (a, h, w = 0.12) => this.hole(u + a, v + 0.9, w, z + h * up, 6, '#4D3A2C');
    this.shadow(u, v, 1, z);
    if (ruined(i)) {
      this.flat(u + 0.1, v + 0.1, 0.8, z + 1, '#9B8A70');
      this.box(u + 0.14, v + 0.14, 0.62, 0.1, z, 9, '#8A755C'); this.box(u + 0.14, v + 0.24, 0.1, 0.4, z, 5, '#8A755C');
      for (const [a, b, c, e] of [[0.35, 0.4, 0.4, 0.08], [0.3, 0.62, 0.5, 0.07], [0.62, 0.3, 0.08, 0.5]]) this.box(u + a, v + b, c, e, z, 2, '#6B4A31');
    } else if (!i.level) {
      const top = this.box(u + 0.2, v + 0.22, 0.6, 0.56, z, 9, '#A98B66');
      this.hole(u + 0.42, v + 0.78, 0.17, z, 7, '#3E2A20');
      this.roof(u + 0.2, v + 0.22, 0.6, 0.56, top, pitch, word === 'thrives' ? '#C9A24F' : roof, '#A98B66');
      this.box(u + 0.1, v + 0.76, 0.13, 0.13, z, 6, '#7A5230');
    } else if (i.level < 3) {
      const tall = (i.level === 1 ? 13 : 23) + this.stage, left = some % 2 ? 0.06 : 0.19;
      const top = this.box(u + left, v + 0.08, 0.72, 0.69, z, tall, white);
      this.hole(u + left + 0.25, v + 0.77, 0.18, z, 9, trim);
      for (const a of [0.06, 0.52]) this.hole(u + left + a, v + 0.77, 0.11, z + (i.level > 1 ? 13 : 5) * up, 5, '#4D3A2C');
      if (some === 1 || some === 3) {
        // Flat roof with a low parapet and a shaded terrace.
        this.box(u + left, v + 0.08, 0.72, 0.69, top, 2, roof, '#F9E4BC');
        for (const b of [0.08, 0.72]) this.box(u + left, v + b, 0.72, 0.05, top + 2 * up, 3, white);
        this.box(u + left + 0.67, v + 0.08, 0.05, 0.69, top + 2 * up, 3, white);
        this.tree(u + left + 0.49, v + 0.32, top + 2 * up, true, 0.32);
      } else this.roof(u + left, v + 0.08, 0.72, 0.69, top, pitch, roof, white);
      if (this.stage) {
        this.box(u + left + 0.17, v + 0.77, 0.36, 0.19, z, 2, '#E5CDA2');
        this.box(u + left + 0.14, v + 0.76, 0.42, 0.22, z + 10 * up, 2, trim);
      }
      const a = some % 2 ? 0.91 : 0.1;
      this.tree(u + a, v + 0.83, z, some > 1, 0.43);
      this.box(u + a, v + 0.87, 0.09, 0.1, z, 4, '#AB542E');
    } else if (i.level === 3) {
      const top = this.box(u + 0.06, v + 0.06, 0.88, 0.84, z, 32, white);
      this.hole(u + 0.42, v + 0.9, 0.2, z, 10, '#2F8F83');
      for (const [a, h] of [[0.12, 8], [0.72, 8], [0.12, 21], [0.42, 21], [0.72, 21]]) window(a, h);
      this.poly([this.at(u + 0.34, v + 0.9, z + 15 * up), this.at(u + 0.7, v + 0.9, z + 15 * up), this.at(u + 0.72, v + 1.04, z + 10 * up), this.at(u + 0.32, v + 1.04, z + 10 * up)], '#E9B23C');
      this.roof(u + 0.06, v + 0.06, 0.88, 0.84, top, pitch, roof, white);
    } else if (i.level === 4) {
      const back = this.box(u + 0.06, v + 0.06, 0.88, 0.5, z, 30, white);
      this.roof(u + 0.06, v + 0.06, 0.88, 0.5, back, pitch, roof, white);
      const top = this.box(u + 0.06, v + 0.56, 0.88, 0.36, z, 15, white, '#E9C9A0');
      this.hole(u + 0.4, v + 0.92, 0.2, z, 10, '#8F3C4C');
      for (const a of [0.14, 0.74]) this.hole(u + a, v + 0.92, 0.12, z + 6 * up, 6, '#4D3A2C');
      for (const a of [0.16, 0.44, 0.72]) this.hole(u + a, v + 0.56, 0.12, z + 19 * up, 7, '#4D3A2C');
      for (const [a, c] of [[0.2, '#5D9A4A'], [0.8, '#E85C8A']]) { const [x, y] = this.at(u + a, v + 0.76, top); this.blob(x, y - 2 * this.s, 4 * this.s, 3.4 * this.s, c); }
    } else {
      const back = this.box(u + 0.03, v + 0.03, 0.94, 0.5, z, 38, white);
      this.box(u + 0.03, v + 0.03, 0.94, 0.5, back, 2, '#E3B341');
      this.roof(u + 0.03, v + 0.03, 0.94, 0.5, back + 2 * up, pitch, roof, '#FFC857');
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
  /** A plot of ground as a small picture of 3 by 3 fine squares. There are a few of each, so that the land does not repeat. */
  patch(kind, n) {
    const id = `${kind}${n}`;
    if (this.patches.has(id)) return this.patches.get(id);
    const c = document.createElement('canvas'), w = this.step, h = w * this.q, high = Math.ceil(9 * this.s);
    c.width = Math.ceil(w) + 2; c.height = Math.ceil(h) + high + 2;
    const pen = this.pen, was = [this.ox, this.oy, this.sub];
    this.pen = c.getContext('2d'); this.ox = c.width / 2; this.oy = high + 1; this.sub = null;
    const base = kind === 'road' ? ['#DCC492', '#E4CC9F', '#E7D7BD', '#F3E2C6'][this.stage] : this.terrain[kind], p = this.pen, s = this.s, k = 1 / 3;
    this.flat(0, 0, 1, 0, base, shade(base, 0.97), 1);
    const spread = { sea: 0.03, road: 0.13, rock: 0.11, marble: 0.08, forest: 0.12 }[kind] ?? 0.07;
    if (w > 7) for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) { const l = luck(a + n * 5, b + n * 7, kind.length); this.poly([this.at(a * k, b * k), this.at((a + 1) * k, b * k), this.at((a + 1) * k, (b + 1) * k), this.at(a * k, (b + 1) * k)], shade(base, 1 - spread / 2 + l * spread)); }
    const some = (m, chance, f) => { for (let j = 0; j < m; j++) if (luck(n * 13 + j, kind.length * 3, 30) < chance) { const [x, y] = this.at(0.2 + luck(n, j, 31) * 0.6, 0.2 + luck(j, n, 32) * 0.6); f(x, y, j); } };
    if (s > 0.5) {
      if (kind === 'grass' || kind === 'slope' || kind === 'forest') {
        const winter = this.light.season.name === 'Winter';
        if (!winter) some(1, 0.18, (x, y) => {
          p.strokeStyle = shade(base, 0.83); p.lineWidth = 0.85 * s; p.beginPath();
          for (const a of [-2, 0, 2]) { p.moveTo(x, y); p.lineTo(x + a * s, y - (a ? 2 : 3.5) * s); }
          p.stroke();
        });
        if (winter) some(1, 0.25, (x, y) => this.blob(x, y, 3 * s, 1.4 * s, '#F6FCFF'));
        else if (n === 5) some(3, 1, (x, y) => { this.blob(x, y - s, 1.7 * s, 1.5 * s, '#FFFFFF'); this.blob(x, y - s, 0.6 * s, 0.6 * s, '#FFC857'); });
        if (n === 9 && this.light.season.name === 'Spring') some(3, 1, (x, y) => this.blob(x, y - s, 1.6 * s, 1.5 * s, '#F0829F'));
        if (kind === 'forest' && n % 3 === 0) some(2, 1, (x, y) => { this.blob(x, y - 2 * s, 4 * s, 3 * s, '#4B8A41'); this.blob(x - s, y - 3 * s, 2.4 * s, 1.8 * s, '#6CA859'); });
      }
      if (kind === 'beach') some(3, 0.4, (x, y, j) => this.blob(x, y, 1.3 * s, s, j ? '#CDB678' : '#FFF8E4'));
      if (kind === 'soil') for (const b of [0.17, 0.5, 0.83]) this.line('#947540', 1.1 * s / this.dpr, this.at(0, b), this.at(1, b));
      if (kind === 'rock') some(2, 0.45, (x, y) => { p.fillStyle = '#8D8476'; p.beginPath(); p.moveTo(x - 4 * s, y); p.lineTo(x - s, y - 4 * s); p.lineTo(x + 4 * s, y); p.fill(); p.fillStyle = '#BDB5A5'; p.beginPath(); p.moveTo(x - 4 * s, y); p.lineTo(x - s, y - 4 * s); p.lineTo(x, y); p.fill(); });
      const vein = { marble: ['#FFFFFF', '#CFC9BD'], copper: ['#E08A4E', '#8F5B40'], iron: ['#4E4B58', '#A3A0AC'], gold: ['#FFE066', '#A88D2E'] }[kind];
      if (vein) some(3, 0.7, (x, y) => { this.blob(x, y, 3.4 * s, 2.6 * s, vein[1]); this.blob(x - 0.6 * s, y - 0.8 * s, 2.5 * s, 1.8 * s, vein[0]); });
      if (kind === 'road' && this.stage >= 2) {
        for (const a of [0.33, 0.67]) this.line('#BEAC94', 0.8, this.at(0, a), this.at(1, a));
        this.line('#BEAC94', 0.8, this.at(0.5, 0), this.at(0.5, 1));
      } else if (kind === 'road') some(3, 0.6, (x, y, j) => this.blob(x, y, 1.6 * s, 1.1 * s, j ? '#C9AC74' : '#F3E3BC'));
    }
    this.pen = pen; [this.ox, this.oy, this.sub] = was;
    const out = { c, x: c.width / 2, y: high + 1 };
    this.patches.set(id, out);
    return out;
  }
  /** The land with its roads. It is kept while neither the view nor the roads change. */
  ground(city) {
    const { canvas, view } = this, look = [view.zoom, view.tilt, this.dpr, this.light.season.name, this.stage].join();
    const roads = [];
    for (const i of city.items) if (pavedPlot(i.kind)) {
      const w = footprint(i);
      for (let y = i.y; y < i.y + w; y++) for (let x = i.x; x < i.x + w; x++) roads.push((y * SIZE + x) * 2 + (i.left ? 1 : 0));
    }
    const key = [look, canvas.width, canvas.height, view.x, view.y, view.turn, roads].join();
    if (this.key === key) return;
    this.key = key;
    if (this.look !== look) { this.look = look; this.terrain = { ...TOP, ...this.light.season }; this.patches = new Map(); this.models = new Map(); }
    if (this.floor.width !== canvas.width || this.floor.height !== canvas.height) { this.floor.width = canvas.width; this.floor.height = canvas.height; }
    const pen = this.pen, p = this.pen = this.floor.getContext('2d'), k = 1 / 3;
    const deep = p.createLinearGradient(0, 0, 0, canvas.height); deep.addColorStop(0, '#3C8DBF'); deep.addColorStop(1, '#1D5788'); p.fillStyle = deep; p.fillRect(0, 0, canvas.width, canvas.height);
    const paved = new Map();
    for (const road of roads) paved.set(road >> 1, (road & 1) + 1);
    const fine = this.step > 7 * this.dpr;
    for (let s = 0; s <= 2 * SIZE - 2; s++) for (let u = Math.max(0, s - SIZE + 1); u <= Math.min(s, SIZE - 1); u++) {
      const v = s - u, [bx, by] = this.back(u + 0.5, v + 0.5), x = Math.floor(bx), y = Math.floor(by), t = LAND[y * SIZE + x], z = t.height * this.lift;
      const [cx, cy] = this.at(u, v, z);
      if (cx < -this.step || cx > canvas.width + this.step || cy < -this.step || cy > canvas.height + this.lift * 6) continue;
      const right = (u + 1 < SIZE ? this.seen(u + 1, v) : -1.5) * this.lift, left = (v + 1 < SIZE ? this.seen(u, v + 1) : -1.5) * this.lift;
      const soil = t.ground === 'sea' ? '#1F5B8C' : t.ground === 'beach' ? '#D3BD80' : t.height > 3 ? '#857C6E' : '#9A7148';
      // The face of a step, in three columns of layers.
      const face = (low, a, b, light) => {
        this.poly([a(0, z), a(1, z), a(1, low), a(0, low)], shade(soil, light));
        if (!fine || t.ground === 'sea') return;
        const layers = Math.max(1, Math.round((z - low) / this.lift * 2));
        for (let r = 0; r < layers; r++) for (let c = 0; c < 3; c++) { const l = luck(x * 3 + c, y * 3 + r, b); if (l < 0.5) this.poly([a(c * k, z - (z - low) * r / layers), a((c + 1) * k, z - (z - low) * r / layers), a((c + 1) * k, z - (z - low) * (r + 1) / layers), a(c * k, z - (z - low) * (r + 1) / layers)], shade(soil, light * (0.9 + l * 0.42))); }
        if (t.height < 4) this.line(shade(this.terrain[t.ground], light * 0.95), 1.6, a(0, z - this.dpr), a(1, z - this.dpr)); // the turf hangs over
      };
      if (right < z) face(right, (f, h) => this.at(u + 1, v + f, h), 1, 0.72);
      if (left < z) face(left, (f, h) => this.at(u + f, v + 1, h), 2, 0.95);
      const road = paved.get(y * SIZE + x), im = this.patch(road ? 'road' : t.ground, Math.floor(luck(x, y) * 36));
      p.drawImage(im.c, cx - im.x, cy - im.y);
      if (road === 2) { p.globalAlpha = 0.5; this.flat(u, v, 1, z, '#8A6A3F'); p.globalAlpha = 1; }
      const strip = ([a, b], deepness, c) => { const q = [a > 0 ? 1 - deepness : 0, b > 0 ? 1 - deepness : 0], [e, f] = [a ? deepness : 1, b ? deepness : 1]; this.poly([[0, 0], [e, 0], [e, f], [0, f]].map(([g, h]) => this.at(...this.spin(x + q[0] + g, y + q[1] + h), z)), c); };
      if (road) { if (fine) for (const d of sides) if (!ground(x + d[0], y + d[1]) || !paved.has((y + d[1]) * SIZE + x + d[0])) strip(d, 0.14, '#BFA268'); continue; }
      // Where one ground meets another, single fine squares of each reach into the other.
      if (fine) for (const [a, b] of sides) {
        const o = ground(x + a, y + b); if (!o || o.ground === t.ground || o.height !== t.height || ['marble', 'copper', 'iron', 'gold'].includes(o.ground)) continue;
        for (let c = 0; c < 3; c++) if (luck(x * 3 + c, y * 3 + a, b + 7) < 0.45) { const e = a > 0 ? 2 : a < 0 ? 0 : c, f = b > 0 ? 2 : b < 0 ? 0 : c; this.poly([[0, 0], [k, 0], [k, k], [0, k]].map(([g, h]) => this.at(...this.spin(x + e * k + g, y + f * k + h), z)), this.terrain[o.ground]); }
      }
      if (t.ground === 'sea') for (const [a, b] of sides) { // foam along the shore, and lighter water before it
        if ((ground(x + a, y + b)?.ground ?? 'sea') === 'sea') continue;
        p.globalAlpha = 0.35; strip([a, b], 1, '#7CC6DE'); p.globalAlpha = 0.85; strip([a, b], 0.2 + luck(x, y, 3) * 0.25, '#EAF8FF'); p.globalAlpha = 1;
      }
    }
    this.pen = pen;
  }
  /** Draws everything. `look` is { time in seconds, night, motion, ghost: the kind to be built, effects }. `route` are squares that somebody walked. `mark` is the square that is chosen: { x, y, w, good }. `walkers` are people on the roads. */
  draw(city, mark, walkers = [], route, look = {}) {
    this.light = daylight(city.minutes, look.night);
    this.stage = city.best;
    this.set(); this.ground(city);
    const p = this.pen, things = [], on = layout(city);
    p.drawImage(this.floor, 0, 0);
    this.waves(look);
    const add = (u, v, w, f, d = w) => things.push({ u, v, u1: u + w, v1: v + d, f });
    for (const i of city.items) {
      const w = footprint(i), [u, v] = this.corner(i.x, i.y, w), z = this.level(i.x, i.y) * this.lift;
      // Sort a gate by its front face so traffic at its centre passes under the lintel.
      if (i.kind !== 'road' || i.post) {
        const inset = gate(i.kind) ? 0.18 : 0;
        add(u + inset, v + inset, w - inset, () => this.item(city, i, u, v, z, on));
      } else if (city.party && !i.left) {
        // Woven runners and dancers follow the actual streets.
        const n = (i.x + i.y) % 5;
        this.flat(u + 0.1, v + 0.1, 0.8, z, BUNTING[n]);
        this.flat(u + 0.31, v + 0.31, 0.38, z, '#FFF3D1');
        if (n === 2 || n === 3) add(u, v, 1, () => this.person(u + 0.5, v + 0.5, z, BUNTING[n], false, 'dance'));
      }
    }
    for (const [x, y] of route || []) { const [u, v] = this.corner(x, y); this.flat(u + 0.15, v + 0.15, 0.7, this.level(x, y) * this.lift + 1, '#2F8F83'); }
    for (const places of [WOOD, LONELY, BOULDERS]) for (const [x, y] of places) {
      const occupant = on.get(y * SIZE + x);
      if (occupant && (places !== WOOD || border(occupant.kind))) continue;
      const [u, v] = this.corner(x, y), z = this.level(x, y) * this.lift;
      const [px, py] = this.at(u + 0.5, v + 0.5, z);
      if (px < -this.tw || px > this.canvas.width + this.tw || py < -this.tw || py > this.canvas.height + this.tw * 2) continue;
      const n = luck(x, y, 1), big = Math.floor(luck(x, y, 2) * 4);
      const kind = places === BOULDERS ? 'boulder' : places === LONELY && n < 0.4 ? 'bush' : (places === WOOD ? n < 0.4 : n > 0.7) ? 'cypress' : 'tree';
      const size = kind === 'boulder' ? 0.7 + big * 0.4 : kind === 'bush' ? 1 : (places === WOOD ? 1 : 0.8) + big * 0.12;
      add(u, v, 1, () => this.wild(kind, u + 0.5, v + 0.5, z, size));
    }
    for (const a of walkers) { const [u, v] = this.spin(a.x, a.y); add(u - 0.45, v - 0.45, 0.9, () => a.cart ? this.cart(u, v, this.level(Math.floor(a.x), Math.floor(a.y)) * this.lift, a.load, this.spin(a.x + a.way[0], a.y + a.way[1]).map((n, k) => n - [u, v][k])) : this.person(u, v, this.level(Math.floor(a.x), Math.floor(a.y)) * this.lift, a.coat, a.load, a.kind)); }
    if (mark) {
      const [u, v] = this.corner(mark.x, mark.y, mark.w), z = this.level(mark.x, mark.y) * this.lift + 2;
      p.globalAlpha = 0.4;
      this.flat(u, v, mark.w, z, mark.good === false ? '#FF7A6B' : mark.good ? '#79E8BE' : '#FFFFFF');
      p.globalAlpha = 1;
      add(u, v, mark.w, () => {
        this.flat(u, v, mark.w, z, null, '#24130A', 5);
        if (look.ghost && mark.good) {
          p.globalAlpha = 0.72;
          if (gate(look.ghost)) this.flat(u, v, mark.w, z, MAP.road);
          this.item(city, { kind: look.ghost, wide: mark.w, x: mark.x, y: mark.y, left: 0, level: 0, mood: 60, people: 1 }, u, v, z, on);
          p.globalAlpha = 1;
        }
      });
    }
    for (const a of walkers) if (a.kind === 'trouble') {
      // Only a walker sent out by the simulation can leave a trail in the street.
      for (const [x, y] of a.trail.slice(-5, -1)) {
        const [u, v] = this.corner(x, y), z = this.level(x, y) * this.lift;
        for (const k of [0.25, 0.64]) this.flat(u + k, v + 0.6 - k / 2, 0.23, z, '#592834');
      }
    }
    this.ship(look, add);
    this.inOrder(things);
    this.air(city, look, on);
    if (mark) {
      const [u, v] = this.corner(mark.x, mark.y, mark.w), z = this.level(mark.x, mark.y) * this.lift + 2;
      this.flat(u, v, mark.w, z, null, mark.good === false ? '#FF9C9C' : '#FFFFFF', 2.5);
      if (mark.good === false) this.sign(u + mark.w / 2, v + mark.w / 2, z, '×', '#8A2437', '#FFFFFF');
    }
    for (const a of walkers) if (a.kind === 'trouble') {
      this.sign(...this.spin(a.x, a.y), this.level(Math.floor(a.x), Math.floor(a.y)) * this.lift + 34 * this.s, '!', '#7F1933', '#FFFFFF');
    }
    if (look.signs !== false) for (const i of city.items) {
      if (i.left || (i.kind !== 'home' && !i.hurt) || (i.kind === 'home' && ruined(i))) continue;
      const word = city.party ? 'thrives' : i.kind === 'home' && doing(city, i).word, high = i.kind === 'home' ? [27, 36, 46, 52, 52, 60][i.level] : 40;
      const look = i.hurt ? ['×', '#6B4A31'] : angry(i) ? ['!', '#B3262B'] : i.larder.grain <= 0 ? ['', '#8A4A08'] : word === 'fades' ? ['–', '#4E5870'] : word === 'crowded' ? ['+', '#B3262B'] : null;
      if (!look) continue;
      const size = footprint(i), [u, v] = this.corner(i.x, i.y, size), z = this.level(i.x, i.y) * this.lift + high * this.s * this.up;
      this.sign(u + size / 2, v + size / 2, z, look[0], look[1], '#FFFFFF');
      if (!look[0]) { const [x, y] = this.at(u + size / 2, v + size / 2, z), r = Math.max(5 * this.dpr, 5.6 * this.s); p.beginPath(); p.arc(x, y - r * 0.25, r, 0, Math.PI); p.closePath(); p.fillStyle = '#FFFFFF'; p.fill(); } // an empty bowl
    }
    for (const i of look.calls || []) { const w = footprint(i), [u, v] = this.corner(i.x, i.y, w); this.bubble(u + w / 2, v + w / 2, this.level(i.x, i.y) * this.lift + ([27, 36, 46, 52, 52, 60][i.level] + 24) * this.s * this.up); }
    if (look.motion) this.sparkle(look);
  }
  /** Draws things from the back to the front. Things of different size need more than a look at how far back their middle is. */
  inOrder(things) {
    const { width, height } = this.canvas, seen = things.filter((t) => { const [x, y] = this.at((t.u + t.u1) / 2, (t.v + t.v1) / 2), far = this.tw * 4; return x > -far && y > -far && x < width + far && y < height + far * 2; });
    seen.sort((a, b) => a.u + a.u1 + a.v + a.v1 - b.u - b.u1 - b.v - b.v1);
    const done = new Set(), big = seen.filter((t) => t.u1 - t.u > 1.5);
    const visit = (t) => {
      if (done.has(t)) return;
      done.add(t);
      for (const o of t.u1 - t.u > 1.5 ? seen : big) if (!done.has(o) && o.u - o.v1 < t.u1 - t.v && t.u - t.v1 < o.u1 - o.v && behind(o, t) && !behind(t, o)) visit(o);
      t.f();
    };
    for (const t of seen) visit(t);
  }
  // ---------- sea, sky and small moments ----------
  waves({ time = 0, motion }) {
    const p = this.pen, t = motion ? time : 0;
    p.strokeStyle = '#D6F0FF'; p.lineWidth = Math.max(1, 1.3 * this.s); p.lineCap = 'round';
    for (let v = -42; v < SIZE + 42; v += 6) for (let u = -42; u < SIZE + 42; u += 6) {
      const a = u + luck(u, v) * 6, b = v + luck(v, u) * 6, land = a > -0.6 && b > -0.6 && a < SIZE + 0.6 && b < SIZE + 0.6;
      if (land) { const [x, y] = this.back(a, b), g = LAND[Math.floor(y) * SIZE + Math.floor(x)]; if (g?.ground !== 'sea') continue; }
      const glow = Math.sin(t * 0.9 + luck(u, v, 4) * 6.3); if (glow < 0) continue;
      const [x, y] = this.at(a + t * 0.06 % 3, b, land ? 0 : -this.lift * 1.5), w = 7 * this.s;
      if (x < -20 || y < -20 || x > this.canvas.width + 20 || y > this.canvas.height + 20) continue;
      p.globalAlpha = glow * 0.34; p.beginPath(); p.moveTo(x - w, y); p.quadraticCurveTo(x - w / 2, y - 3 * this.s, x, y); p.quadraticCurveTo(x + w / 2, y - 3 * this.s, x + w, y); p.stroke();
    }
    p.globalAlpha = 1;
  }
  /** A merchant ship that passes the coast. */
  ship({ time = 0, motion }, add) {
    const y = motion ? (time * 1.05 + 60) % (SIZE + 72) - 36 : 60, x = 91, sea = y > -0.5 && y < SIZE + 0.5 ? 0 : -this.lift * 1.5;
    const at = (a, b, h) => this.at(...this.spin(x + a * PLOTS, y + b * PLOTS), sea + (h + Math.sin(time * 1.6) * (motion ? 1 : 0)) * this.s), [u, v] = this.spin(x, y);
    add(u - 1, v - 1, 2, () => {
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
  air(city, { time = 0, motion, portrait }, on) {
    const p = this.pen, w = this.canvas.width, h = this.canvas.height;
    const { dark, warmth, west, hour } = this.light;
    const lit = [];
    for (const i of city.items) {
      if (i.left || i.kind === 'road' || i.rest || i.hurt) continue;
      const size = footprint(i), [u, v] = portrait ? [0, 0] : this.corner(i.x, i.y, size), z = this.level(i.x, i.y) * this.lift;
      const cx = u + size / 2, cy = v + size / 2, tall = size / PLOTS / (ART[i.kind] || 1);
      const cooks = i.kind === 'home' && i.level > 0 && i.people && hour > 16 && hour < 21 && luck(i.x, i.y, 6) < 0.5;
      if (motion && (cooks || (['forge', 'smithy', 'bakery', 'pottery'].includes(i.kind) && !i.hurt && !i.rest))) for (let k = 0; k < 3; k++) { const f = (time * 0.22 + k / 3 + luck(i.x, i.y)) % 1, [x, y] = this.at(cx + 0.6, cy - 0.3, z + (34 * tall + f * 34) * this.s * this.up); p.globalAlpha = (1 - f) * (i.kind === 'forge' ? 0.5 : 0.3); this.blob(x + f * 9 * this.s, y, (3 + f * 6) * this.s, (3 + f * 5) * this.s, i.kind === 'forge' ? '#5A5360' : '#F1ECE6'); }
      if (dark && gate(i.kind)) {
        const [a, b, h] = gatePlan(size, joins(i, on, this.view.turn).across).lamp(i.kind);
        lit.push([u + a, v + b, z + h * this.s * this.up / PLOTS, size, 0.56]);
      } else if (dark && ((i.kind === 'home' && i.people && (hour < 23 && hour > 16 || luck(i.x, i.y, 8) < 0.48)) || ['market', 'watch', 'temple', 'shrine', 'stall', 'forge', 'smithy', 'bakery'].includes(i.kind))) {
        lit.push([cx, cy + size * 0.31, z + 6 * this.s * this.up, size]);
      }
    }
    p.globalAlpha = 1;
    if (motion) {
      p.fillStyle = '#1B2A50';
      for (let k = 0; k < 3; k++) { const f = (time * 0.012 + k * 0.37) % 1.4 - 0.2, x = f * w, y = h * (0.2 + 0.3 * k) + f * h * 0.12, r = this.tw * 2.2; p.globalAlpha = 0.07; p.beginPath(); for (const [a, b, q] of [[0, 0, 1], [0.9, 0.12, 0.8], [-0.8, 0.1, 0.7], [0.3, -0.25, 0.7]]) p.ellipse(x + a * r, y + b * r, r * q, r * q * this.q, 0, 0, 7); p.fill('nonzero'); }
      p.globalAlpha = 0.85; p.strokeStyle = '#FFFFFF'; p.lineWidth = Math.max(1.2, 1.5 * this.s);
      for (let k = 0; k < 4; k++) { const f = (time * 0.03 + k * 0.031 + (k > 2 ? 0.4 : 0)) % 1.3 - 0.15, x = w * (1 - f), y = h * (0.24 + k * 0.035) - Math.sin(f * 5) * h * 0.09, flap = Math.sin(time * 7 + k * 2) * 3 * this.s, r = 6 * this.s; p.beginPath(); p.moveTo(x - r, y - flap); p.quadraticCurveTo(x - r / 2, y - r * 0.4, x, y); p.quadraticCurveTo(x + r / 2, y - r * 0.4, x + r, y - flap); p.stroke(); }
      p.globalAlpha = 1;
    }
    if (!dark && !warmth) return;
    // Keep detail in shaded walls. The warm edge crosses the valley from east to west.
    const tint = p.createLinearGradient(west ? 0 : w, 0, west ? w : 0, h);
    for (const edge of [0, 1]) {
      const sun = warmth * (1 - 0.65 * edge) * (1 - dark) * (this.light.season.name === 'Winter' ? 0.36 : 1);
      tint.addColorStop(edge, `rgb(${Math.round(255 - 124 * dark)},${Math.round(255 - 104 * dark - 44 * sun)},${Math.round(255 - 44 * dark - 94 * sun)})`);
    }
    p.globalCompositeOperation = 'multiply'; p.fillStyle = tint; p.fillRect(0, 0, w, h);
    p.globalCompositeOperation = 'source-over';
    p.globalAlpha = warmth * 0.09; p.fillStyle = west ? '#FF9554' : '#FFE388'; p.fillRect(0, 0, w, h);
    if (dark > 0.15) {
      p.globalCompositeOperation = 'lighter'; p.globalAlpha = dark * 0.5;
      if (!this.glow) { this.glow = document.createElement('canvas'); this.glow.width = this.glow.height = 64; const g = this.glow.getContext('2d'), c = g.createRadialGradient(32, 32, 0, 32, 32, 32); c.addColorStop(0, '#FFC46A'); c.addColorStop(0.35, '#9C5E20'); c.addColorStop(1, '#00000000'); g.fillStyle = c; g.fillRect(0, 0, 64, 64); }
      for (const [u, v, z, size, scale = 1] of lit) {
        const [x, y] = this.at(u, v, z), r = this.tw * (0.38 + size * 0.07) * scale;
        p.drawImage(this.glow, x - r, y - r * 0.8, 2 * r, 1.6 * r);
        this.blob(x, y, 1.8 * this.s * scale, 2.6 * this.s * scale, '#FFF6AE');
      }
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
      if (e.kind === 'gold') {
        const h = y - (30 + f * 34) * s;
        this.poly([[x - 7 * s, h], [x - 4 * s, h - 5 * s], [x + 5 * s, h - 5 * s], [x + 7 * s, h], [x + 4 * s, h + 3 * s], [x - 4 * s, h + 3 * s]], '#FFC543', '#805321');
        this.line('#FFF2A5', 2, [x - 4 * s, h - 3 * s], [x + 4 * s, h - 3 * s]);
      } else if (e.kind === 'fall') for (let k = 0; k < 7; k++) { const a = k * 0.9, r = f * 24 * s; this.blob(x + Math.cos(a) * r, y - 8 * s + Math.sin(a) * r * this.q, (7 - 4 * f) * s, (6 - 4 * f) * s, '#8D8478'); }
      else for (let k = 0; k < 9; k++) { const a = k * 0.7 + 0.3, r = (10 + f * 26) * s; this.star(x + Math.cos(a) * r, y - (14 + f * 30) * s + Math.sin(a) * r * 0.6, (e.kind === 'grow' ? 6 : 4) * s * (1 - f * 0.5), k % 2 ? '#FFFFFF' : '#FFD25C'); }
    }
    p.globalAlpha = 1;
  }
  /** One building alone on a small canvas, for the menus. */
  portrait(kind, level = 2, city = { party: 0, items: [], best: 0, minutes: 720 }, item = null) {
    this.stage = city.best;
    this.light = daylight(city.minutes);
    const w = footprint(item || { kind }), { width, height } = this.canvas;
    const tall = kind === 'watch' || (kind === 'home' && ((item?.level ?? level) > 2 || city.party));
    const margin = border(kind) ? 1.12 + (kind === 'tower' ? 1.02 : 0.32) / w : tall ? (city.party ? 1.96 : 1.58) : w > 5 ? 1.16 : 1.4;
    this.dpr = 1; this.step = width / (w * margin); this.tw = this.step * PLOTS;
    this.q = 0.5; this.up = 1; this.s = this.tw / 48; this.near = width > 100;
    this.lift = 0; this.ox = width / 2; this.oy = height * 0.93 - w * this.step * 0.5; this.view.turn = 0;
    this.pen.clearRect(0, 0, width, height);
    const base = gate(kind) ? MAP.road : border(kind) ? this.light.season.grass : kind === 'road' ? '#8DBB5C' : '#9CC76A';
    this.flat(0, 0, w, 0, base, '#5F8F45', 1);
    const i = item || { kind, x: 3, y: 4, left: 0, level, mood: 90, people: 5 };
    const on = border(kind) ? layout(city) : null;
    this.item(city, i, 0, 0, 0, on);
    if (on) this.air({ items: [i] }, { portrait: true }, on);
  }
  /** The mini map: north is always up. */
  map(canvas, city) {
    const p = canvas.getContext('2d'), n = canvas.width, k = n / (SIZE * Math.SQRT2);
    p.reset();
    p.translate(n / 2, 0); p.rotate(Math.PI / 4); p.scale(k, k);
    if (!this.chart) {
      this.chart = document.createElement('canvas'); this.chart.width = this.chart.height = SIZE;
      const c = this.chart.getContext('2d'); LAND.forEach((l, i) => { c.fillStyle = MAP[l.ground]; c.fillRect(i % SIZE, Math.floor(i / SIZE), 1, 1); });
    }
    p.drawImage(this.chart, 0, 0);
    for (const i of city.items) { p.fillStyle = ['home', 'market', 'road'].includes(i.kind) ? MAP[i.kind] : MAP.other; p.fillRect(i.x, i.y, footprint(i), footprint(i)); }
    const lean = this.lift * 2, w = this.canvas.width, h = this.canvas.height;
    const corners = [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => { const a = (x - this.ox) / (this.step / 2), b = (y + lean - this.oy) / (this.step * this.q / 2); return this.back((a + b) / 2, (b - a) / 2); });
    p.beginPath(); p.rect(0, 0, SIZE, SIZE); p.clip();
    p.beginPath(); corners.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath();
    p.lineWidth = 5; p.strokeStyle = '#24130A'; p.stroke(); p.lineWidth = 2.4; p.strokeStyle = '#FFFFFF'; p.stroke();
  }
  /** The place on the land under a point of the mini map. */
  spot(canvas, px, py) { const n = canvas.width, k = n / (SIZE * Math.SQRT2), a = (px - n / 2) / k, b = py / k; return [(a + b) / Math.SQRT2, (b - a) / Math.SQRT2]; }
}

/** The face of a citizen: `[hair, clothes, skin, what the hair is like]`. */
export function person(canvas, [hair, coat, skin, how]) {
  const p = canvas.getContext('2d'), k = canvas.width / 48, has = (word) => how.includes(word);
  p.reset(); p.scale(k, k); p.lineWidth = 1.8; p.strokeStyle = '#24130A'; p.lineJoin = p.lineCap = 'round';
  const round = (c, x, y, a, b = a, line = true) => { p.beginPath(); p.ellipse(x, y, a, b, 0, 0, 7); p.fillStyle = c; p.fill(); if (line) p.stroke(); };
  p.fillStyle = '#F3DFBE'; p.fillRect(0, 0, 48, 48);
  if (has('long')) { p.beginPath(); p.roundRect(11, 9, 26, 31, 12); p.fillStyle = hair; p.fill(); p.stroke(); }
  if (has('bun')) round(hair, 24, 7, 6, 5);
  p.beginPath(); p.moveTo(6, 50); p.quadraticCurveTo(8, 36, 24, 36); p.quadraticCurveTo(40, 36, 42, 50); p.closePath(); p.fillStyle = coat; p.fill(); p.stroke();
  p.beginPath(); p.moveTo(17, 36.5); p.lineTo(31, 50); p.stroke();
  p.fillStyle = skin; p.fillRect(20, 31, 8, 7);
  round(skin, 24, 22, 10.5, 12);
  if (has('beard')) { p.beginPath(); p.moveTo(13.6, 22); p.quadraticCurveTo(14, 38, 24, 38.5); p.quadraticCurveTo(34, 38, 34.4, 22); p.quadraticCurveTo(31, 28, 24, 26.5); p.quadraticCurveTo(17, 28, 13.6, 22); p.closePath(); p.fillStyle = hair; p.fill(); p.stroke(); }
  p.beginPath(); p.moveTo(13, 21); p.quadraticCurveTo(12, 8, 24, 8); p.quadraticCurveTo(36, 8, 35, 21); p.quadraticCurveTo(32, 14.5, 24, 15); p.quadraticCurveTo(16, 14.5, 13, 21); p.closePath(); p.fillStyle = hair; p.fill(); p.stroke();
  if (has('curls')) for (const [x, y] of [[13, 17], [16, 11], [24, 8.5], [32, 11], [35, 17]]) round(hair, x, y, 4);
  for (const x of [20, 28]) round('#24130A', x, 21.5, 1.4, 1.8, false);
  p.beginPath(); p.moveTo(24, 22); p.lineTo(23, 25.5); p.lineTo(25, 25.5); p.moveTo(20.5, 29.5); p.quadraticCurveTo(24, 32, 27.5, 29.5); p.stroke();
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
