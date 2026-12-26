// Draws the city at a slant, from any of four sides. Everything is made of small cubes, one on each fine square: the models
// are in slavic.js and slavic-works.js, and here they get their place, their light and their weather.
import { FINE, GATES, KINDS, LAND, SIZE, angry, doing, fed, ground, landIn, supply, what, wide } from './city-rules.js';
import { Blocks, luck } from './blocks.js';
import * as S from './slavic.js';
import * as W from './slavic-works.js';
import * as C from './slavic-crafts.js';
import { UNITS } from './journey.js';
import { WANTED } from './council.js';
import { giftOf } from './fair.js';
import { daylight } from './city-view.js';
import { mayor } from './mayor.js';
import { mark } from './mosaic.js';
import { keepsake } from './visit.js';
import { litter, poseOf, stray } from './strays.js';
import { ZODIAC, ring as statues } from './zodiac.js';

export const shade = (c, k) => { const n = parseInt(c.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(k < 1 ? v * k : v + (255 - v) * (k - 1)))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
export const blend = (a, b, k) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;
export const ZOOMS = [28, 54, 96, 156, 260]; // how wide three plots are, which is a home, in points
export const TILTS = [0.36, 0.5, 0.7]; // how flat a square looks: from low, slanted, from high
export const TOP = { sea: '#2F7DB5', beach: '#EAD9A0', grass: '#7FB04F', soil: '#A98A50', slope: '#A3BC5A', forest: '#5F9A4B', rock: '#A59C8B', iron: '#6E6A72', road: '#D2B482', flood: '#5AA6CF' };
/** Places where something grows or lies by itself, until somebody builds there. */
const wild = (kinds, much, salt) => LAND.flatMap((l, i) => (kinds.includes(l.ground) && luck(i % SIZE, Math.floor(i / SIZE), salt) < much ? [[i % SIZE, Math.floor(i / SIZE)]] : []));
const grown = new Map(); // by land
function scenery() {
  if (!grown.has(LAND)) grown.set(LAND, { BOULDERS: wild(['rock'], 0.06, 13), LONELY: wild(['grass', 'slope'], 0.014, 14), WOOD: wild(['forest'], 0.36, 12) });
  return grown.get(LAND);
}
const charts = new Map();
/** A land as a small picture, one point for each plot. */
function chart(land) {
  if (!charts.has(land)) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = SIZE; charts.set(land, canvas);
    const c = canvas.getContext('2d'); land.forEach((l, i) => { c.fillStyle = MAP[l.ground]; c.fillRect(i % SIZE, Math.floor(i / SIZE), 1, 1); });
  }
  return charts.get(land);
}
/** A land on a canvas, north up, with the buildings of a city. */
export function landscape(canvas, land, items = []) {
  const p = canvas.getContext('2d'), n = canvas.width, k = n / (SIZE * Math.SQRT2);
  p.reset(); p.translate(n / 2, 0); p.rotate(Math.PI / 4); p.scale(k, k); p.drawImage(chart(land), 0, 0);
  for (const i of items) { p.fillStyle = MAP[i.kind] || MAP.other; p.fillRect(i.x, i.y, wide(i.kind), wide(i.kind)); }
  return p;
}
export const MAP = { ...TOP, home: '#D8683A', road: '#F0DFB6', market: '#FFF3DD', dike: '#2C62B4', wall: '#4A4038', spikes: '#7A4F2B', other: '#6A3F86' };
const BUNTING = ['#C8352F', '#FFF6E2', '#2C62B4', '#F0B63A', '#3F8F4B'];
const PIECE = 200; // pixels, for the land outside the window
const GRACE = 6; // milliseconds that models get at least, however long the rest of a picture takes
const PLACES = [[5.4, 5.3], [0.7, 5.3], [2.6, 5.4], [5.4, 0.7], [4, 5.4], [0.6, 3.6], [5.5, 3.9], [3, 0.6]]; // where thanks stand on the market square
const GUESTS = [[5.5, 2.3], [5.4, 3.3], [3.3, 4.2], [4.6, 3.2]]; // where decorations from market days stand
const BUDGET = 16; // milliseconds in which new models may be drawn before the picture goes out without the rest
/** Each home keeps its own look: the colours, the roof and what grows beside it. */
export const variant = (city, i) => Math.floor(luck(i.x, i.y, city.folk?.seed ?? 3) * 12);

// ---------- which model stands for what ----------

const JOIN = { wall: ['wall', 'tower'], spikes: ['spikes', 'wall', 'tower'], dike: ['dike', 'wall', 'tower'] };
const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const joinsOf = (city, i) => SIDES.reduce((n, [a, b], k) => n | (JOIN[i.kind].includes(what(city, i.x + a, i.y + b)?.kind) ? 1 << k : 0), 0);
/** If the road through a gate runs along x or y. */
const along = (city, i) => { const paved = (x, y) => what(city, x, y)?.kind === 'road'; let x = 0, y = 0; for (let k = 0; k < 3; k++) { x += paved(i.x - 1, i.y + k) + paved(i.x + 3, i.y + k); y += paved(i.x + k, i.y - 1) + paved(i.x + k, i.y + 3); } return x >= y ? 'x' : 'y'; };
const WORKS = { camp: 'timber', quarry: 'quarry', fishery: 'fishing', brewery: 'brewhouse', bloomery: 'ironworks', amber: 'amber', granary: 'granary', shrine: 'shrine', quay: 'landing', moot: 'moot', masks: 'masks' };
const CRAFTS = ['lodge', 'mill', 'bakehouse', 'smokehouse', 'sawmill', 'smithy', 'academy', 'sports', 'armoury', 'provisions', 'drill'];
/** The name of a model and how to make it. */
function model(city, i, stage) {
  const some = variant(city, i), kind = i.kind;
  if (kind === 'home') { const word = city.party || !i.id ? 'thrives' : doing(city, i).word; return [`home ${word} ${some}`, () => S.home(word, some)]; }
  if (kind === 'market') return [`market ${stage} ${mark(city.mosaic)}`, () => S.market(stage, city.mosaic?.tiles)];
  if (JOIN[kind]) { const j = joinsOf(city, i) || (i.id ? 0 : 5); return [`${kind} ${j}`, () => (kind === 'spikes' ? W : S)[kind](j)]; }
  if (GATES.includes(kind)) { const way = along(city, i); return [`${kind} ${way} ${!!i.shut}`, () => (kind === 'toll' ? W.toll(way) : S.tower(i.shut, way))]; }
  if (kind === 'farm' || kind === 'flax') { const ripe = i.id ? Math.min(3, Math.floor((i.pile || 0) / 6)) : 3; return [`${kind} ${ripe} ${some & 3}`, () => W.field(kind === 'farm' ? 'grain' : 'flax', ripe, some & 3)]; }
  if (CRAFTS.includes(kind)) return [`${kind} ${some & 3}`, () => C[kind](some & 3)];
  if (WORKS[kind]) return [`${kind} ${some & 3}`, () => W[WORKS[kind]](some & 3)];
  return [kind, () => S[kind]()];
}
/** While something is being built, four poles stand around as much of it as there is. */
function site(whole, part) {
  const m = whole.risen(part), { wide: w, deep: d } = m, high = Math.min(m.high, Math.max(8, Math.round(Math.max(...whole.tops()) * 0.8)));
  for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) if (!m.has(x, y, 0)) m.set(x, y, 0, S.CLAY);
  for (const [x, y] of [[0, 0], [w - 1, 0], [0, d - 1], [w - 1, d - 1]]) m.box(x, y, 0, 1, 1, high, '#8A5C34');
  if (w > 18) for (let x = 0; x < w; x++) m.set(x, d - 1, Math.round(high * 0.6), '#C99A62');
  return m;
}
const HATS = ['#3A2A1E', '#C8352F', '#C99E48', '#F1E7D2'], SKIRTS = ['#F1E7D2', '#5A4632', '#B4412F', '#DAD1BE'];
const CARGO = { grain: '#E9B23C', timber: '#B27A45', stone: '#B9B2A5', fish: '#8FB9CE', flax: '#7FA6DE', beer: '#8A5C34', iron: '#5D6068', amber: '#F0A63A', meat: '#B4483A', fruit: '#B43A5A', flour: '#FFF6E4', bread: '#D98E3F', cakes: '#E8B9A0', 'smoked food': '#9A5A34', boards: '#DEA96A', tools: '#AEB9C1', arms: '#C6352D', 'travel food': '#C99E48' };
/** Somebody on the way, looking at +x: an ox with its cart, or a person with a sack. */
export function walker(a) {
  if (a.unit) { // one of a company, with a helmet, a round shield and a spear, and riders on a horse
    const up = a.unit === 'riders', m = new Blocks(9, 5, 20), [x, y, z] = up ? [3, 1, 5] : [3, 1, 0], { coat } = UNITS[a.unit];
    if (up) m.add(W.horse(), 0, 0);
    m.add(S.person(coat, a.unit === 'scouts' ? '#5D7F3A' : '#AEB9C1', '#5A4632'), x, y, z); if (a.unit !== 'scouts') m.set(x + 1, y, z + 8, '#FFBF32');
    if (a.unit === 'scouts') { m.box(x - 1, y, z + 3, 1, 2, 4, '#8A5C34'); m.box(x + 1, y + 2, z, 1, 1, 9, '#6E4227'); }
    else { m.box(x + 1, y + 2, z + 1, 1, 1, 12, '#6E4227'); m.box(x + 1, y + 2, z + 13, 1, 1, 2, '#DDE5EA'); m.box(x + 3, y - (up ? 0 : 1), z + 2, 1, 3, 3, coat); m.set(x + 3, y + (up ? 1 : 0), z + 3, '#FFBF32'); }
    return m;
  }
  const load = CARGO[a.load];
  if (a.cart) { const m = new Blocks(21, 7, 12); m.add(S.cart(), 0, 0); if (load) m.box(1, 2, 3, 7, 3, 4, load); else m.box(1, 2, 3, 7, 3, 3, null); m.box(9, 3, 3, 4, 1, 1, '#7A4F2B'); m.add(S.ox(), 12, 1); return m; }
  const m = new Blocks(3, 3, 13); m.add(S.person(a.coat, HATS[a.n % 4], SKIRTS[(a.n >> 2) % 4]), 0, 0); if (load) m.box(0, 0, 8, 3, 2, 3, load); return m;
}

/** A small picture of somebody of a unit. */
export function soldier(canvas, unit) { const m = walker({ unit, n: 0 }), p = canvas.getContext('2d'), f = canvas.width / 104 * 11.5; m.draw(p, canvas.width / 2, canvas.height * 0.9 - m.wide * f * 0.25, f, 0.5, f * 0.62); }
/** Whether something at the first place stands behind the second, both given as [u, v, wide]. */
const behind = (a, b) => a.u1 <= b.u + 0.01 || a.v1 <= b.v + 0.01;

export class Picture {
  constructor(canvas) {
    this.canvas = canvas;
    this.pen = canvas.getContext('2d');
    this.floor = document.createElement('canvas'); // the land without buildings, kept while the view stays
    this.view = { x: 50, y: 46, turn: 0, zoom: 2, tilt: 1 };
    this.light = daylight(720);
    this.stage = 0;
    this.shapes = new Map(); // models by name and side
    this.prints = new Map(); // and as they look from here
    this.rest = []; // pieces of the land outside the window that still have to be drawn
    this.jobs = new Map(); // models that are being drawn
    this.unfinished = false; // some models still have to be drawn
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
    this.measure(ZOOMS[view.zoom] * this.dpr / 3, TILTS[view.tilt]);
    const [u, v] = this.spin(view.x, view.y);
    this.ox = this.canvas.width / 2 - (u - v) * this.step / 2;
    this.oy = this.canvas.height / 2 - (u + v) * this.step * this.q / 2 + this.lift * 2;
  }
  /** `step` is how wide a plot is, in points of the canvas, and `q` how flat it looks. */
  measure(step, q) {
    this.step = step; this.q = q;
    this.up = Math.sqrt(1 - q * q) / 0.866; // how tall things look from here
    this.cube = step / FINE * 0.44 * this.up;
    this.lift = this.cube * 9; // one step of the land
    this.s = step / 16;
  }
  at(u, v, z = 0) { return [this.ox + (u - v) * this.step / 2, this.oy + (u + v) * this.step * this.q / 2 - z]; }
  level(x, y) { return x < 0 || y < 0 || x >= SIZE || y >= SIZE ? 0 : LAND[y * SIZE + x].height; }
  /** Which of its sides somebody shows here who looks along `way`. */
  side(x, y, way) { const [u, v] = this.spin(x, y), [u2, v2] = this.spin(x + way[0], y + way[1]); return Math.abs(u2 - u) > Math.abs(v2 - v) ? (u2 > u ? 0 : 2) : v2 > v ? 1 : 3; }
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
    if (stroke === false) return; // small pieces on a ground of the same colour need no closed seams
    p.strokeStyle = stroke || fill; p.lineWidth = stroke ? width * this.dpr : 0.7; p.stroke();
  }
  flat(u, v, w, z, fill, stroke, width) { this.poly([this.at(u, v, z), this.at(u + w, v, z), this.at(u + w, v + w, z), this.at(u, v + w, z)], fill, stroke, width); }
  line(c, width, ...points) { const p = this.pen; p.strokeStyle = c; p.lineWidth = width * this.dpr; p.beginPath(); points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.stroke(); }
  blob(px, py, rx, ry, c) { const p = this.pen; p.fillStyle = c; p.beginPath(); p.ellipse(px, py, rx, ry, 0, 0, 7); p.fill(); }
  /** A bubble above a home whose people have something to say. */
  bubble(u, v, z) {
    const [x, y] = this.at(u, v, z), p = this.pen, r = Math.min(15 * this.dpr, Math.max(9 * this.dpr, 10 * this.s));
    p.beginPath(); p.moveTo(x - r * 0.5, y + r * 0.6); p.lineTo(x - r * 0.2, y + r * 1.6); p.lineTo(x + r * 0.4, y + r * 0.7); p.closePath(); p.fillStyle = '#24130A'; p.fill();
    this.blob(x, y, r * 1.35, r, '#24130A'); this.blob(x, y, r * 1.16, r * 0.8, '#FFFFFF');
    for (const k of [-0.55, 0, 0.55]) this.blob(x + k * r, y, r * 0.17, r * 0.17, '#24130A');
  }
  sign(u, v, z, text, back, ink) {
    const [x, y] = this.at(u, v, z), p = this.pen, r = Math.min(13 * this.dpr, Math.max(8 * this.dpr, 9 * this.s));
    this.blob(x, y, r, r, back); p.fillStyle = ink; p.font = `800 ${r * 1.45}px Nunito, sans-serif`; p.textAlign = 'center'; p.textBaseline = 'middle'; p.fillText(text, x, y + r * 0.08);
  }
  /** Draws a model with the furthest corner of its floor at a plot. It is drawn once for this zoom and kept. Without time
   * for that it is drawn as it looked before, or left out for a moment. */
  put(name, make, u, v, z, { turn = this.view.turn, must = false } = {}) {
    const snow = this.light.season.name === 'Winter', key = `${name} ${turn}${snow ? ' snow' : ''}`, look = `${this.step} ${this.q}`;
    let print = this.prints.get(key);
    if (print?.look !== look) {
      let job = this.jobs.get(key);
      const end = must ? Infinity : Math.max(this.until, this.grace ||= performance.now() + GRACE);
      if (job?.look !== look && performance.now() < end) {
        let shape = this.shapes.get(key);
        if (!shape) { shape = make().turned(turn); this.shapes.set(key, shape); if (this.shapes.size > 400) this.shapes.delete(this.shapes.keys().next().value); }
        const f = this.step / FINE, c = document.createElement('canvas'), tall = Math.max(...shape.tops()) * this.cube;
        c.width = Math.ceil((shape.wide + shape.deep) * f / 2) + 4; c.height = Math.ceil((shape.wide + shape.deep) * f * this.q / 2 + tall) + 4;
        const x = Math.round(shape.deep * f / 2) + 2, y = Math.ceil(tall) + 2;
        job = { look, print: { c, x, y, look, step: this.step, q: this.q }, rows: shape.paint(c.getContext('2d'), x, y, f, this.q, this.cube, snow) };
        this.jobs.set(key, job); if (this.jobs.size > 40) this.jobs.delete(this.jobs.keys().next().value);
      }
      let done = false;
      if (job?.look === look) while (!done && performance.now() < end) ({ done } = job.rows.next());
      if (!done) this.unfinished = true;
      else {
        const { c } = job.print;
        this.jobs.delete(key); this.prints.delete(key); print = job.print;
        this.prints.set(key, print);
        this.weight = (this.weight || 0) + c.width * c.height;
        while (this.weight > 48e6 && this.prints.size > 1) { const [old, p] = this.prints.entries().next().value; this.prints.delete(old); this.weight -= p.c.width * p.c.height; }
      }
    }
    if (!print) return false;
    const [x, y] = this.at(u, v, z), k = this.step / print.step, d = this.q / print.q;
    this.pen.drawImage(print.c, Math.round(x - print.x * k), Math.round(y - print.y * k * d), print.c.width * k, print.c.height * k * d);
    return true;
  }
  item(city, i, u, v, z, must) {
    const time = KINDS[i.kind]?.time, [name, make] = model(city, i, this.stage), steps = i.kind === 'temple' ? 9 : 5, part = i.left ? Math.floor((1 - i.left / time) * steps + 1e-6) / steps : 1;
    if (this.put(i.left ? `${name} site ${part}` : name, i.left ? () => site(make(), part) : make, u, v, z, { must })) return;
    const w = wide(i.kind); this.pen.globalAlpha = 0.5; this.flat(u, v, w, z + 1, '#C8A975'); this.pen.globalAlpha = 1;
  }
  // ---------- the whole picture ----------
  /** A plot of ground as a small picture of 9 by 9 fine squares. There are a few of each, so that the land does not repeat. */
  patch(kind, n) {
    const id = `${kind}${n}`;
    if (this.patches.has(id)) return this.patches.get(id);
    const c = document.createElement('canvas'), w = this.step, fine = w / FINE > 2.2 ? FINE : 3, k = 1 / fine, pen = this.pen, was = [this.ox, this.oy];
    c.width = Math.ceil(w) + 2; c.height = Math.ceil(w * this.q) + 3;
    this.pen = c.getContext('2d'); this.ox = c.width / 2; this.oy = 1;
    const base = this.terrain[kind], winter = this.light.season.name === 'Winter', green = ['grass', 'slope', 'forest'].includes(kind);
    const spread = { sea: 0.05, road: 0.12, rock: 0.16, iron: 0.2, forest: 0.16, beach: 0.07 }[kind] ?? 0.13;
    this.flat(0, 0, 1, 0, base, shade(base, 0.98), 1);
    if (w > 7) for (let b = 0; b < fine; b++) for (let a = 0; a < fine; a++) {
      const l = luck(a + n * 11, b + n * 7, kind.length), odd = luck(b + n * 5, a + n * 3, 40);
      let colour = shade(base, 1 - spread / 2 + l * spread);
      if (fine === FINE) {
        if (green && !winter && odd > 0.985 && n % 3 === 0) colour = ['#FFFFFF', '#F0B63A', '#C8352F', '#7FA6DE'][Math.floor(l * 4)]; // meadow flowers
        else if (green && odd < 0.05) colour = shade(base, winter ? 1.5 : 0.84);
        else if (kind === 'soil' && b % 3 === 0) colour = shade(base, 0.86 + l * 0.05);
        else if (kind === 'iron' && odd > 0.86) colour = '#A65B3A';
        else if (kind === 'beach' && odd > 0.985) colour = '#F0A63A';
        else if (kind === 'road' && odd > 0.96) colour = shade(base, 0.8);
      }
      this.poly([this.at(a * k, b * k), this.at((a + 1) * k, b * k), this.at((a + 1) * k, (b + 1) * k), this.at(a * k, (b + 1) * k)], colour, false);
    }
    this.pen = pen; [this.ox, this.oy] = was;
    const out = { c, x: c.width / 2, y: 1 };
    this.patches.set(id, out);
    return out;
  }
  /** The land with its roads. It is kept while neither the view nor the roads change. `water` says how far the sea comes in:
   * `{ far, most, now }`, where `now` is false as long as it is only expected. */
  ground(city, water) {
    const { canvas, view } = this, look = [view.zoom, view.tilt, this.dpr, this.light.season.name].join();
    let roads = 0; for (const i of city.items) if (i.kind === 'road' || i.over) roads = Math.imul(roads, 31) + (i.y * SIZE + i.x) * 2 + (i.left ? 1 : 0) | 0;
    const key = [look, canvas.width, canvas.height, view.turn, landIn(city), city.chain && `${city.chain.planet}-${city.chain.land}`, roads, water?.key].join(), same = this.key === key, edge = Math.round(Math.max(canvas.width, canvas.height) * 0.22);
    // It is a bit larger than the window, so that it can be moved along for a while before it is drawn anew.
    if (same && Math.abs(this.ox - this.from[0]) <= edge && Math.abs(this.oy - this.from[1]) <= edge) { this.uncover(); return; }
    const width = canvas.width + 2 * edge, height = canvas.height + 2 * edge;
    // Whoever walks through the city moves the window all the time. What is drawn already then only slides along by whole pixels.
    const dx = same ? Math.round(this.ox - this.from[0]) : 0, dy = same ? Math.round(this.oy - this.from[1]) : 0, slides = same && Math.abs(dx) <= 2 * edge && Math.abs(dy) <= 2 * edge;
    this.key = key; this.from = slides ? [this.from[0] + dx, this.from[1] + dy] : [this.ox, this.oy]; this.edge = edge;
    const from = this.from;
    if (this.look !== look) { this.look = look; this.terrain = { ...TOP, ...this.light.season }; for (const g of Object.keys(TOP)) this.terrain[`${g} wet`] = blend(this.terrain[g], '#2C62B4', 0.4); this.patches = new Map(); }
    if (this.floor.width !== width || this.floor.height !== height) { this.floor.width = width; this.floor.height = height; }
    const p = this.floor.getContext('2d'), k = 1 / FINE;
    const top = from[1] + edge, deep = p.createLinearGradient(0, top, 0, top + SIZE * this.step * this.q); // the open sea belongs to the land, so it slides along too
    deep.addColorStop(0, '#3C8DBF'); deep.addColorStop(1, '#1D5788');
    const paved = new Map(); for (const i of city.items) { if (i.kind === 'road') paved.set(i.y * SIZE + i.x, i.left ? 2 : 1); for (const [x, y, kind] of i.over || []) if (kind === 'road') paved.set(y * SIZE + x, 1); }
    const fine = this.step / FINE > 2.2;
    const plot = (u, v, cx, cy) => {
      const [bx, by] = this.back(u + 0.5, v + 0.5), x = Math.floor(bx), y = Math.floor(by), t = LAND[y * SIZE + x], z = t.height * this.lift, top = cy - z;
      const right = (u + 1 < SIZE ? this.seen(u + 1, v) : -1.5) * this.lift, left = (v + 1 < SIZE ? this.seen(u, v + 1) : -1.5) * this.lift;
      const soil = t.ground === 'sea' ? '#1F5B8C' : t.ground === 'beach' ? '#D3BD80' : t.height > 3 ? '#857C6E' : '#9A7148';
      // The face of a step, in columns and layers of fine squares.
      const face = (low, a, light, salt) => {
        const n = fine ? 9 : 3, rows = Math.max(1, Math.round((z - low) / this.lift * (fine ? 5 : 2)));
        this.poly([a(0, z), a(1, z), a(1, low), a(0, low)], shade(soil, light));
        if (this.step > 9) for (let c = 0; c < n; c++) for (let r = 0; r < rows; r++) { const l = luck(x * 9 + c, y * 9 + r, salt); if (l < 0.5) { const h = z - (z - low) * r / rows, h2 = z - (z - low) * (r + 1) / rows; this.poly([a(c / n, h), a((c + 1) / n, h), a((c + 1) / n, h2), a(c / n, h2)], shade(soil, light * (0.88 + l * 0.4)), false); } }
        if (t.height < 4 && t.height) this.line(shade(this.terrain[t.ground], light * 0.95), 1.6, a(0, z - this.dpr), a(1, z - this.dpr)); // the turf hangs over
      };
      if (right < z) face(right, (f, h) => this.at(u + 1, v + f, h), 0.72, 1);
      if (left < z) face(left, (f, h) => this.at(u + f, v + 1, h), 0.95, 2);
      const road = paved.get(y * SIZE + x), far = water?.far[y * SIZE + x], wet = far > 0 && far <= water.most, im = this.patch(wet && !water.now ? `${t.ground} wet` : t.ground, Math.floor(luck(x, y) * 24));
      p.drawImage(im.c, cx - im.x, top - im.y);
      const square = (a, b, c) => this.poly([[0, 0], [k, 0], [k, k], [0, k]].map(([g, h]) => this.at(...this.spin(x + a * k + g, y + b * k + h), z)), c, false);
      const strip = ([a, b], deepness, c) => { const q = [a > 0 ? 1 - deepness : 0, b > 0 ? 1 - deepness : 0], [e, f] = [a ? deepness : 1, b ? deepness : 1]; this.poly([[0, 0], [e, 0], [e, f], [0, f]].map(([g, h]) => this.at(...this.spin(x + q[0] + g, y + q[1] + h), z)), c); };
      if (road) {
        const r = this.patch('road', Math.floor(luck(x, y) * 24)); if (road === 2) p.globalAlpha = 0.5; p.drawImage(r.c, cx - r.x, top - r.y); p.globalAlpha = 1;
        if (fine) for (const [a, b] of SIDES) if (!paved.has((y + b) * SIZE + x + a)) for (let c = 0; c < 9; c++) if (luck(x * 9 + c, y * 9 + a, b + 7) < 0.5) square(a > 0 ? 8 : a < 0 ? 0 : c, b > 0 ? 8 : b < 0 ? 0 : c, shade(this.terrain[t.ground], 0.95)); // grass creeps in from the sides
      } else if (fine) for (const [a, b] of SIDES) { // where one ground meets another, fine squares of each reach into the other
        const o = ground(x + a, y + b); if (!o || o.ground === t.ground || o.height !== t.height || o.ground === 'sea' || t.ground === 'sea') continue;
        for (let c = 0; c < 9; c++) for (let d = 0; d < 3; d++) if (luck(x * 9 + c, y * 9 + a + d * 31, b + 7) < 0.55 - d * 0.18) square(a > 0 ? 8 - d : a < 0 ? d : c, b > 0 ? 8 - d : b < 0 ? d : c, shade(this.terrain[o.ground], 0.98));
      }
      if (t.ground === 'sea') for (const [a, b] of SIDES) { // foam along the shore, and lighter water before it
        if ((ground(x + a, y + b)?.ground ?? 'sea') === 'sea') continue;
        p.globalAlpha = 0.35; strip([a, b], 1, '#7CC6DE'); p.globalAlpha = 0.85; strip([a, b], 0.15 + luck(x, y, 3) * 0.2, '#EAF8FF'); p.globalAlpha = 1;
      }
      if (wet && !water.now) for (const [a, b] of SIDES) if (water.far[(y + b) * SIZE + x + a] > water.most) strip([a, b], 0.2, '#FFFFFF');
      if (wet && water.now) { const f = this.patch('flood', Math.floor(luck(x, y) * 24)); p.drawImage(f.c, cx - f.x, top - f.y - this.cube * 2); }
    };
    // From the back to the front, and only within the given part of the canvas.
    this.lay = ([a, b, w, h]) => {
      const pen = this.pen, was = [this.ox, this.oy];
      this.pen = p; this.ox = from[0] + edge; this.oy = from[1] + edge;
      p.save(); p.beginPath(); p.rect(a, b, w, h); p.clip(); p.fillStyle = deep; p.fillRect(a, b, w, h);
      for (let s = 0; s <= 2 * SIZE - 2; s++) for (let u = Math.max(0, s - SIZE + 1); u <= Math.min(s, SIZE - 1); u++) {
        const v = s - u, [cx, cy] = this.at(u, v);
        if (cx >= a - this.step && cx <= a + w + this.step && cy >= b - this.step - this.lift * 2 && cy <= b + h + this.lift * 16) plot(u, v, cx, cy);
      }
      p.restore(); this.pen = pen; [this.ox, this.oy] = was;
    };
    // What the window shows comes first. The strips around it follow piece by piece, when there is time or when they come into view.
    if (!slides) { this.lay([edge, edge, canvas.width, canvas.height]); this.rest = []; }
    const cut = (a, b, w, h) => { for (let y = 0; y < h; y += PIECE) for (let x = 0; x < w; x += PIECE) this.rest.push([a + x, b + y, Math.min(PIECE, w - x), Math.min(PIECE, h - y)]); };
    if (slides) {
      p.drawImage(this.floor, dx, dy);
      const kept = this.rest.map(([a, b, w, h]) => { const x = Math.max(0, a + dx), y = Math.max(0, b + dy); return [x, y, Math.min(width, a + dx + w) - x, Math.min(height, b + dy + h) - y]; }).filter(([, , w, h]) => w > 0 && h > 0);
      this.rest = [];
      if (dx) cut(dx > 0 ? 0 : width + dx, 0, Math.abs(dx), height);
      if (dy) cut(0, dy > 0 ? 0 : height + dy, width, Math.abs(dy));
      this.rest.push(...kept); this.uncover();
      return;
    }
    cut(0, 0, width, edge); cut(0, height - edge, width, edge); cut(0, edge, edge, canvas.height); cut(width - edge, edge, edge, canvas.height);
  }
  /** Draws the pieces of the land that have come into the window. After a jump there can be many. Then a few are drawn at a
   * time, and the others are plain grass for a moment. */
  uncover() {
    const { canvas } = this, x = this.edge - Math.round(this.ox - this.from[0]), y = this.edge - Math.round(this.oy - this.from[1]), end = performance.now() + BUDGET, p = this.floor.getContext('2d');
    let some = false;
    this.rest = this.rest.filter((r) => {
      if (!(r[0] < x + canvas.width && r[0] + r[2] > x && r[1] < y + canvas.height && r[1] + r[3] > y)) return true;
      if (!some || performance.now() < end) { some = true; this.lay(r); return false; }
      p.fillStyle = this.terrain.grass; p.fillRect(...r); this.unfinished = true;
      return true;
    });
  }
  /** Draws everything. `look` is { time in seconds, night, motion, ghost: the kind to be built, effects, calls, water, gifts, host, me, strays, met, mess }, where `mess` is { kind, x, y } of what the strays knocked over, `gifts` are what guests left, `host` is the mayor of a city that somebody visits, and `me` is the player's own figure, { x, y, way, look }, or nothing. `mark` is the square that is chosen: { x, y, w, good }. `walkers` are people on the roads. */
  draw(city, mark, walkers = [], look = {}) {
    this.light = daylight(city.minutes, look.night);
    this.stage = city.best; this.unfinished = false; this.until = performance.now() + BUDGET; this.grace = 0;
    this.set(); this.ground(city, look.water);
    const p = this.pen, things = [], season = this.light.season.name, time = look.motion ? look.time : 0;
    p.drawImage(this.floor, Math.round(this.ox - this.from[0]) - this.edge, Math.round(this.oy - this.from[1]) - this.edge);
    this.waves(look);
    const add = (u, v, w, f, d = w) => things.push({ u, v, u1: u + w, v1: v + d, f });
    /** Puts a small model with its middle at a place of the land. */
    const small = (name, make, x, y, z, deep = 1, long = deep, turn = this.view.turn) => { const [u, v] = this.spin(x, y), [a, b] = turn % 2 ? [deep, long] : [long, deep]; add(u - a / 18, v - b / 18, a / 9, () => this.put(name, make, u - a / 18, v - b / 18, z, { turn }), b / 9); };
    for (const i of city.items) {
      const w = wide(i.kind), [u, v] = this.corner(i.x, i.y, w), z = this.level(i.x, i.y) * this.lift;
      if (i.kind !== 'road') add(u, v, w, () => this.item(city, i, u, v, z));
      else if (city.party && !i.left) { // woven runners in the streets, and people who dance
        const n = (i.x + i.y) % 5;
        this.flat(u + 0.2, v + 0.2, 0.6, z, BUNTING[n]); this.flat(u + 0.36, v + 0.36, 0.28, z, '#FFF3D1');
        if (n === 2) small(`person ${n}`, () => walker({ coat: BUNTING[i.x % 5], n: i.y }), i.x + 0.5, i.y + 0.5, z + Math.abs(Math.sin(time * 6 + i.x)) * this.cube * 2, 3);
      }
      if (i.beast && !i.left && !i.rest) { // the animal that works here walks up and down in front
        const kind = KINDS[i.kind].beast, step = Math.sin(time * 0.7 + i.id) * 0.4, turn = ((Math.cos(time * 0.7 + i.id) < 0 ? 2 : 0) + this.view.turn) % 4;
        small(`beast ${kind}`, () => (kind === 'ox' ? S : W)[kind](), i.x + w - 1.1 + step, i.y + w - 0.35, z + (Math.abs(Math.sin(time * 4 + i.id)) > 0.9 ? this.cube : 0), 5, 9, turn);
      }
    }
    if (city.party) { const m = city.items.find((i) => i.kind === 'market'); small('maypole', S.maypole, m.x + 3.2, m.y + 2.9, this.level(m.x, m.y) * this.lift, 15); }
    const thanks = city.polis?.council?.won || []; // what the council thanked for, around the market square
    if (thanks.length) { const m = city.items.find((i) => i.kind === 'market'), z = this.level(m.x, m.y) * this.lift; thanks.slice(-PLACES.length).forEach((w, k) => { const { sign } = WANTED[w.id], [a, b] = PLACES[(k + Math.max(0, thanks.length - PLACES.length)) % PLACES.length]; small(`thanks ${sign} ${k % 4}`, () => C[sign](k % 4), m.x + a, m.y + b, z + this.cube, 9); }); }
    const held = city.polis?.fair?.held || 0; // what neighbours left on market days, the newest four
    if (held) { const m = city.items.find((i) => i.kind === 'market'), z = this.level(m.x, m.y) * this.lift; for (let n = Math.max(0, held - GUESTS.length); n < held; n++) { const gift = giftOf(n), hue = (n >> 2) % 4, [a, b] = GUESTS[n % GUESTS.length]; small(`market ${gift} ${hue}`, () => C[gift](hue), m.x + a, m.y + b, z + this.cube, 9); } }
    const { WOOD, LONELY, BOULDERS } = scenery();
    for (const places of [WOOD, LONELY, BOULDERS]) for (const [x, y] of places) {
      if (places !== WOOD && what(city, x, y)) continue;
      const z = this.level(x, y) * this.lift, [px, py] = this.at(...this.spin(x + 0.5, y + 0.5), z), far = this.step * 2;
      if (px < -far || px > this.canvas.width + far || py < -far || py > this.canvas.height + far * 2) continue;
      const n = luck(x, y, 1), kind = places === BOULDERS ? `boulder ${1 + Math.floor(n * 3)}` : places === LONELY ? (n < 0.4 ? 'bush' : n < 0.7 ? 'birch' : 'big') : n < 0.4 ? 'spruce' : n < 0.55 ? 'birch' : n < 0.8 ? 'round' : 'big';
      const size = places === BOULDERS || kind === 'bush' ? 9 : 14;
      small(`${kind} ${season}`, () => (places === BOULDERS ? S.boulder(Number(kind.slice(-1))) : kind === 'bush' ? S.bush(season) : S.wood(kind, season)), x + 0.3 + luck(x, y, 5) * 0.4, y + 0.3 + luck(x, y, 6) * 0.4, z, size);
    }
    for (const a of walkers) {
      const hop = look.motion ? Math.abs(Math.sin(time * 9 + a.x * 3)) * this.cube * 0.8 : 0;
      small(`walker ${a.cart ? 'cart' : a.unit || a.coat + a.n % 16} ${a.load || ''}`, () => walker(a), a.x, a.y, this.level(Math.floor(a.x), Math.floor(a.y)) * this.lift + (a.cart ? 0 : hop), a.cart ? 7 : a.unit ? 5 : 3, a.cart ? 21 : a.unit ? 9 : 3, this.side(a.x, a.y, a.way));
    }
    /** A ring on the ground around whoever the player looks for. */
    const ring = (a, z, wide = 1) => { const [x, y] = this.at(...this.spin(a.x, a.y), z + 2); p.beginPath(); p.ellipse(x, y, this.step * 0.55 * wide, this.step * 0.55 * wide * this.q, 0, 0, 7); p.fillStyle = '#FFD25C'; p.globalAlpha = 0.45; p.fill(); p.globalAlpha = 1; p.lineWidth = 2 * this.dpr; p.strokeStyle = '#24130A'; p.stroke(); };
    for (const a of look.strays || []) {
      const pose = poseOf(a, time), fish = a.fish && pose !== 'sleep'; if (a === look.met) ring(a, this.level(Math.floor(a.x), Math.floor(a.y)) * this.lift);
      small(`stray ${a.kind} ${a.coat} ${pose}${fish ? ' fish' : ''}${a.own ? ' own' : ''}`, () => stray(a.kind, a.coat, pose, fish, a.own), a.x, a.y, this.level(Math.floor(a.x), Math.floor(a.y)) * this.lift, 5, 12, this.side(a.x, a.y, a.way));
    }
    for (const g of look.guests || []) if (!g.over) {
      if (g.animal === look.met?.animal) ring(g, this.level(Math.floor(g.x), Math.floor(g.y)) * this.lift, 1.7);
      const { wide: a, deep: b } = this.like(`guest ${g.animal}`, ZODIAC[g.animal]);
      small(`guest ${g.animal}`, ZODIAC[g.animal], g.x, g.y, this.level(Math.floor(g.x), Math.floor(g.y)) * this.lift + (Math.sin(time * 1.3 + g.x) > 0.96 ? this.cube : 0), b, a, this.side(g.x, g.y, [1, 0]));
    }
    if (look.ring) small('twelve', statues, look.ring.x, look.ring.y, this.level(Math.floor(look.ring.x), Math.floor(look.ring.y)) * this.lift, 27);
    if (look.mess) small(`litter ${look.mess.kind}`, () => litter(look.mess.kind), look.mess.x, look.mess.y, this.level(Math.floor(look.mess.x), Math.floor(look.mess.y)) * this.lift, 14, 18);
    for (const g of look.gifts || []) small(`gift ${g.flower ?? 'line'}`, () => keepsake(g), g.x + 0.5, g.y + 0.5, this.level(g.x, g.y) * this.lift, g.flower === undefined ? 5 : 9);
    const { me, host } = look;
    if (host) small(`mayor ${Object.values(host.look)}`, () => mayor(host.look), host.x, host.y, this.level(Math.floor(host.x), Math.floor(host.y)) * this.lift, 7, 6, this.side(host.x, host.y, host.way));
    if (me) {
      const z = this.level(Math.floor(me.x), Math.floor(me.y)) * this.lift, hop = me.walks ? Math.abs(Math.sin((me.x + me.y) * 5)) * this.cube : 0;
      small(`mayor ${Object.values(me.look)} ${me.role || ''}`, () => mayor(me.look, me.role), me.x, me.y, z + hop, 7, 6, this.side(me.x, me.y, me.way));
      ring(me, z);
    }
    for (const [x, y] of look.lane || []) { const [u, v] = this.corner(x, y, 1), z = this.level(x, y) * this.lift + 2; add(u, v, 1, () => { p.globalAlpha = 0.75; this.flat(u, v, 1, z, '#79E8BE'); p.globalAlpha = 1; this.flat(u, v, 1, z, null, '#24130A', 2); }); }
    if (mark && look.reach) { // the ground that the building reaches
      const [x0, y0, x1, y1] = [mark.x - look.reach, mark.y - look.reach, mark.x + mark.w + look.reach - 1, mark.y + mark.w + look.reach - 1];
      for (let y = Math.max(0, y0); y <= Math.min(SIZE - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(SIZE - 1, x1); x++) {
        const [u, v] = this.corner(x, y), z = this.level(x, y) * this.lift + 1; this.flat(u, v, 1, z, '#FFD25C44');
        for (const [on, a, b, c, d] of [[y === y0, x, y, x + 1, y], [y === y1, x, y + 1, x + 1, y + 1], [x === x0, x, y, x, y + 1], [x === x1, x + 1, y, x + 1, y + 1]]) if (on) for (const [colour, wide] of [['#24130A', 5], ['#FFD25C', 2.5]]) { p.beginPath(); p.moveTo(...this.at(...this.spin(a, b), z)); p.lineTo(...this.at(...this.spin(c, d), z)); p.strokeStyle = colour; p.lineWidth = wide * this.dpr; p.lineCap = 'round'; p.stroke(); }
      }
    }
    if (mark) { const [u, v] = this.corner(mark.x, mark.y, mark.w), z = this.level(mark.x, mark.y) * this.lift + 2; p.globalAlpha = 0.4; this.flat(u, v, mark.w, z, mark.good === false ? '#FF7A6B' : mark.good ? '#79E8BE' : '#FFFFFF'); p.globalAlpha = 1; add(u, v, mark.w, () => { this.flat(u, v, mark.w, z, null, '#24130A', 5); if (look.ghost && look.ghost !== 'road' && mark.good) { p.globalAlpha = 0.72; this.item(city, { kind: look.ghost, x: mark.x, y: mark.y, left: 0 }, u, v, z, true); p.globalAlpha = 1; } }); }
    this.ship(look, add);
    this.inOrder(things);
    for (const g of look.guests || []) if (g.over) { // on a roof or in the clouds, so nothing stands before it
      const turn = this.side(g.x, g.y, [1, 0]), { wide: a, deep: b } = this.like(`guest ${g.animal}`, ZODIAC[g.animal]), [l, d] = turn % 2 ? [b, a] : [a, b], [u, v] = this.spin(g.x, g.y);
      this.put(`guest ${g.animal}`, ZODIAC[g.animal], u - l / 18, v - d / 18, this.level(Math.floor(g.x), Math.floor(g.y)) * this.lift + (g.over + (g.animal === 'dragon' ? Math.sin(time * 1.2) * 2 : 0)) * this.cube, { turn });
    }
    this.air(city, look);
    if (me) { // the figure shines through a house that stands before it, and an arrow above shows where it is
      const [u, v] = this.spin(me.x, me.y), side = this.side(me.x, me.y, me.way), [a, b] = side % 2 ? [7, 6] : [6, 7];
      p.globalAlpha = 0.45; this.put(`mayor ${Object.values(me.look)}`, () => mayor(me.look), u - a / 18, v - b / 18, this.level(Math.floor(me.x), Math.floor(me.y)) * this.lift, { turn: side }); p.globalAlpha = 1;
      const [x, y] = this.at(...this.spin(me.x, me.y), this.level(Math.floor(me.x), Math.floor(me.y)) * this.lift + this.cube * 25), r = Math.max(6 * this.dpr, 5 * this.s);
      p.lineJoin = 'round'; this.poly([[x - r, y - r * 1.3], [x + r, y - r * 1.3], [x, y]], '#FFD25C', '#24130A', 2);
    }
    if (mark) {
      const [u, v] = this.corner(mark.x, mark.y, mark.w), z = this.level(mark.x, mark.y) * this.lift + 2;
      this.flat(u, v, mark.w, z, null, mark.good === false ? '#FF9C9C' : '#FFFFFF', 2.5);
      if (mark.good === false) this.sign(u + mark.w / 2, v + mark.w / 2, z, '×', '#8A2437', '#FFFFFF');
    }
    for (const i of city.items) if (i.left && KINDS[i.kind].time > 20) this.progress(i);
    if (look.signs !== false) for (const i of city.items) {
      if (i.left || (i.kind !== 'home' && !i.hurt) || (i.kind === 'home' && !i.people)) continue;
      const word = city.party ? 'thrives' : i.kind === 'home' && doing(city, i).word;
      const say = i.hurt ? ['z', '#2C62B4'] : angry(i) ? ['!', '#B3262B'] : i.kind === 'home' && (!fed(city) || !supply(city, i)) ? ['', '#8A4A08'] : word === 'lone' ? ['–', '#4E5870'] : word === 'crowded' ? ['+', '#B3262B'] : null;
      if (!say) continue;
      const w = wide(i.kind), [u, v] = this.corner(i.x, i.y, w), z = this.level(i.x, i.y) * this.lift + this.cube * 30;
      this.sign(u + w / 2, v + w / 2, z, say[0], say[1], '#FFFFFF');
      if (!say[0]) { const [x, y] = this.at(u + w / 2, v + w / 2, z), r = Math.min(8 * this.dpr, Math.max(5 * this.dpr, 5.6 * this.s)); p.beginPath(); p.arc(x, y - r * 0.25, r, 0, Math.PI); p.closePath(); p.fillStyle = '#FFFFFF'; p.fill(); } // an empty bowl
    }
    for (const i of look.calls || []) { const w = wide(i.kind), [u, v] = this.corner(i.x, i.y, w); this.bubble(u + w / 2, v + w / 2, this.level(i.x, i.y) * this.lift + this.cube * 44); }
    for (const a of look.asks || []) { // where a family wants to live
      const [u, v] = this.corner(a.x, a.y, 3), z = this.level(a.x, a.y) * this.lift + 2;
      this.flat(u + 0.1, v + 0.1, 2.8, z, null, '#24130A', 5); this.flat(u + 0.1, v + 0.1, 2.8, z, null, '#FFD25C', 2.5); this.sign(u + 1.5, v + 1.5, z + this.cube * 6, '?', '#FFD25C', '#24130A');
    }
    if (look.motion) this.sparkle(look);
    while (this.rest.length && !this.unfinished && performance.now() < this.until) this.lay(this.rest.shift());
    if (this.rest.length) this.unfinished = true;
  }
  /** How far a building site has come. */
  progress(i) {
    const w = wide(i.kind), [u, v] = this.corner(i.x, i.y, w), [x, y] = this.at(u + w / 2, v + w / 2, this.level(i.x, i.y) * this.lift + this.cube * 26), long = Math.max(20 * this.dpr, this.step * w * 0.4), high = 5 * this.dpr, p = this.pen;
    p.fillStyle = '#24130A'; p.fillRect(x - long / 2 - 1, y - 1, long + 2, high + 2); p.fillStyle = '#79E8BE'; p.fillRect(x - long / 2, y, long * (1 - i.left / KINDS[i.kind].time), high);
  }
  /** How long and deep a model is. */
  like(name, make) { this.sizes ||= new Map(); let s = this.sizes.get(name); if (!s) { const m = make(); this.sizes.set(name, s = { wide: m.wide, deep: m.deep }); } return s; }
  /** Draws things from the back to the front. Things of different size need more than a look at how far back their middle is. */
  inOrder(things) {
    const { width, height } = this.canvas, seen = things.filter((t) => { const [x, y] = this.at((t.u + t.u1) / 2, (t.v + t.v1) / 2), far = this.step * 11; return x > -far && y > -far && x < width + far && y < height + far * 2; });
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
  /** A ship of travellers that passes the coast. */
  ship({ time = 0, motion }, add) {
    const y = motion ? (time * 1.05 + 60) % (SIZE + 72) - 36 : 60, sea = (y > -0.5 && y < SIZE + 0.5 ? 0 : -this.lift * 1.5) + (motion ? Math.sin(time * 1.6) : 0) * this.cube, turn = (this.view.turn + 1) % 4;
    const [u, v] = this.spin(91, y), [a, b] = turn % 2 ? [13 / 9, 40 / 9] : [40 / 9, 13 / 9];
    add(u - a / 2, v - b / 2, a, () => this.put('ship', S.ship, u - a / 2, v - b / 2, sea, { turn }), b);
  }
  /** Smoke, shadows of clouds, gulls, and the night with its lights. */
  air(city, { time = 0, motion, me }) {
    const p = this.pen, w = this.canvas.width, h = this.canvas.height, { dark, warmth, west, hour } = this.light, lit = [];
    for (const i of city.items) {
      if (i.left || i.kind === 'road' || i.rest || i.hurt || KINDS[i.kind]?.line) continue;
      const size = wide(i.kind), [u, v] = this.corner(i.x, i.y, size), z = this.level(i.x, i.y) * this.lift, cx = u + size / 2, cy = v + size / 2;
      const cooks = i.kind === 'home' && i.people && hour > 16 && hour < 21 && luck(i.x, i.y, 6) < 0.5, forge = i.kind === 'bloomery' || i.kind === 'smithy';
      if (motion && (cooks || forge || ['brewery', 'bakehouse', 'smokehouse'].includes(i.kind))) for (let k = 0; k < 3; k++) { const f = (time * 0.22 + k / 3 + luck(i.x, i.y)) % 1, [x, y] = this.at(cx, cy, z + this.cube * (26 + f * 26)); p.globalAlpha = (1 - f) * (forge ? 0.5 : 0.3); this.blob(x + f * 9 * this.s, y, (3 + f * 6) * this.s, (3 + f * 5) * this.s, forge ? '#5A5360' : '#F1ECE6'); }
      if (dark && ((i.kind === 'home' && i.people && ((hour < 23 && hour > 16) || luck(i.x, i.y, 8) < 0.48)) || ['market', 'tower', 'temple', 'shrine', 'bloomery', 'smithy', 'bakehouse', 'moot', 'masks', 'academy', 'sports', 'drill'].includes(i.kind))) lit.push([cx, cy + size * 0.2, z + 5 * this.cube, Math.min(6, size)]);
    }
    if (dark && me) { const [u, v] = this.spin(me.x, me.y), [u2, v2] = this.spin(me.x + me.way[0] * 0.35, me.y + me.way[1] * 0.35); lit.push([(u + u2) / 2, (v + v2) / 2, this.level(Math.floor(me.x), Math.floor(me.y)) * this.lift + 6 * this.cube, 7]); } // the lantern
    p.globalAlpha = 1;
    if (motion) {
      p.fillStyle = '#1B2A50';
      for (let k = 0; k < 3; k++) { const f = (time * 0.012 + k * 0.37) % 1.4 - 0.2, x = f * w, y = h * (0.2 + 0.3 * k) + f * h * 0.12, r = this.step * 3 * 2.2; p.globalAlpha = 0.07; p.beginPath(); for (const [a, b, q] of [[0, 0, 1], [0.9, 0.12, 0.8], [-0.8, 0.1, 0.7], [0.3, -0.25, 0.7]]) p.ellipse(x + a * r, y + b * r, r * q, r * q * this.q, 0, 0, 7); p.fill('nonzero'); }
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
      for (const [u, v, z, size] of lit) {
        const [x, y] = this.at(u, v, z), r = this.step * 1.1 + this.step * size * 0.2;
        p.drawImage(this.glow, x - r, y - r * 0.8, 2 * r, 1.6 * r);
        this.blob(x, y, 1.8 * this.s, 2.6 * this.s, '#FFF6AE');
      }
    }
    p.globalCompositeOperation = 'source-over'; p.globalAlpha = 1;
  }
  star(x, y, r, c) { const p = this.pen; p.fillStyle = c; p.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, q = k % 2 ? r * 0.36 : r; p.lineTo(x + Math.sin(a) * q, y - Math.cos(a) * q); } p.fill(); }
  /** Something just happened there: a building is ready, or something fell down. */
  sparkle({ time = 0, effects = [] }) {
    const p = this.pen;
    for (const e of effects) {
      const f = (time - e.at) / 1.8; if (f < 0 || f > 1) continue;
      const [x, y] = this.at(...this.spin(e.x, e.y), this.level(Math.floor(e.x), Math.floor(e.y)) * this.lift), s = Math.max(this.s, 0.7 * this.dpr);
      p.globalAlpha = Math.min(1, (1 - f) * 2);
      if (e.kind === 'fall') for (let k = 0; k < 7; k++) { const a = k * 0.9, r = f * 24 * s; this.blob(x + Math.cos(a) * r, y - 8 * s + Math.sin(a) * r * this.q, (7 - 4 * f) * s, (6 - 4 * f) * s, '#8D8478'); }
      else for (let k = 0; k < 9; k++) { const a = k * 0.7 + 0.3, r = (10 + f * 26) * s; this.star(x + Math.cos(a) * r, y - (14 + f * 30) * s + Math.sin(a) * r * 0.6, 5 * s * (1 - f * 0.5), k % 2 ? '#FFFFFF' : '#FFD25C'); }
    }
    p.globalAlpha = 1;
  }
  /** One building alone on a small canvas, for the menus. A border and a road show three plots of themselves. */
  portrait(kind, city = { party: 0, items: [], best: 0, minutes: 720 }, item = { kind, x: 3, y: 4, left: 0 }) {
    const { width, height } = this.canvas, row = KINDS[kind]?.line, stage = city.best;
    this.light = daylight(city.minutes); this.pen.clearRect(0, 0, width, height);
    let shape;
    if (row) { shape = new Blocks(27, 27, 24); for (let k = 0; k < 3; k++) if (kind === 'road') shape.box(k * 9, 9, 0, 9, 9, 1, S.CLAY); else shape.add((kind === 'spikes' ? W : S)[kind](5), k * 9, 9); if (kind === 'road') shape.add(walker({ cart: true, load: 'grain' }), 3, 10, 1); }
    else { const [, make] = model(city, item, stage); shape = make(); }
    const w = shape.wide / FINE, tall = Math.max(...shape.tops()), q = 0.5, room = 0.94;
    const step = Math.min(width * room / w, height * room / (w * q + tall / FINE * 0.44));
    this.measure(step, q);
    this.ox = width / 2; this.oy = (height + tall * this.cube - w * step * q) / 2;
    this.flat(0, 0, w, 0, '#7FB04F', '#5F8F45', 1);
    shape.draw(this.pen, this.ox, this.oy, step / FINE, q, this.cube, this.light.season.name === 'Winter');
  }
  /** The mini map: north is always up. */
  map(canvas, city, me) {
    const p = landscape(canvas, LAND, city.items);
    const lean = this.lift * 2, w = this.canvas.width, h = this.canvas.height;
    const corners = [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => { const a = (x - this.ox) / (this.step / 2), b = (y + lean - this.oy) / (this.step * this.q / 2); return this.back((a + b) / 2, (b - a) / 2); });
    p.beginPath(); p.rect(0, 0, SIZE, SIZE); p.clip();
    p.beginPath(); corners.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath();
    p.lineWidth = 5; p.strokeStyle = '#24130A'; p.stroke(); p.lineWidth = 2.4; p.strokeStyle = '#FFFFFF'; p.stroke();
    if (me) { p.beginPath(); p.arc(me.x, me.y, 3.4, 0, 7); p.fillStyle = '#FFD25C'; p.fill(); p.lineWidth = 1.6; p.strokeStyle = '#24130A'; p.stroke(); }
  }
  /** The place on the land under a point of the mini map. */
  spot(canvas, px, py) { const n = canvas.width, k = n / (SIZE * Math.SQRT2), a = (px - n / 2) / k, b = py / k; return [(a + b) / Math.SQRT2, (b - a) / Math.SQRT2]; }
}

/** One model of cubes alone on a small canvas, seen from one of its sides. */
export function figure(canvas, shape, turn = 1) {
  const p = canvas.getContext('2d'), m = shape.turned(turn), q = 0.5, tall = Math.max(...m.tops()), size = m.wide + m.deep, f = Math.min(canvas.width * 0.92 / (size / 2), canvas.height * 0.92 / (size * q / 2 + tall * 0.44)), up = f * 0.44;
  p.clearRect(0, 0, canvas.width, canvas.height);
  m.draw(p, (canvas.width - size * f / 2) / 2 + m.deep * f / 2, (canvas.height + tall * up - size * f * q / 2) / 2, f, q, up);
}
/** The face of a citizen, or of the player: `[hair, clothes, skin, what the hair and the hat are like]`. */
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
  if (!has('bald')) { p.beginPath(); p.moveTo(13, 21); p.quadraticCurveTo(12, 8, 24, 8); p.quadraticCurveTo(36, 8, 35, 21); p.quadraticCurveTo(32, 14.5, 24, 15); p.quadraticCurveTo(16, 14.5, 13, 21); p.closePath(); p.fillStyle = hair; p.fill(); p.stroke(); }
  if (has('curls')) for (const [x, y] of [[13, 17], [16, 11], [24, 8.5], [32, 11], [35, 17]]) round(hair, x, y, 4);
  for (const x of [20, 28]) round('#24130A', x, 21.5, 1.4, 1.8, false);
  p.beginPath(); p.moveTo(24, 22); p.lineTo(23, 25.5); p.lineTo(25, 25.5); p.moveTo(20.5, 29.5); p.quadraticCurveTo(24, 32, 27.5, 29.5); p.stroke();
  const shape = (c, draw) => { p.beginPath(); draw(); p.closePath(); p.fillStyle = c; p.fill(); p.stroke(); };
  if (has('hat')) {
    shape('#FFFFFF', () => { p.moveTo(33, 10); p.quadraticCurveTo(35, 1, 41, 1); p.quadraticCurveTo(41, 7, 35, 11); });
    shape('#2F2A28', () => { p.moveTo(15, 12); p.quadraticCurveTo(15, 3, 24, 3); p.quadraticCurveTo(33, 3, 33, 12); });
    shape('#C8352F', () => p.rect(15, 9, 18, 3.4)); round('#2F2A28', 24, 13.4, 15, 2.6);
  }
  if (has('wreath')) for (const [k, [x, y]] of [[12.6, 16], [15.5, 11.5], [19.6, 9], [24, 8], [28.4, 9], [32.5, 11.5], [35.4, 16]].entries()) { round(['#C8352F', '#FFFFFF', '#FFC857', '#7FA6DE'][k % 4], x, y, 3); round('#FFE9A8', x, y, 0.9, 0.9, false); }
  if (has('scarf')) {
    shape('#C8352F', () => { p.moveTo(11, 27); p.quadraticCurveTo(9, 5, 24, 5); p.quadraticCurveTo(39, 5, 37, 27); p.quadraticCurveTo(35, 34, 29, 36.5); p.quadraticCurveTo(35, 28, 34, 20); p.quadraticCurveTo(31, 12.5, 24, 12.5); p.quadraticCurveTo(17, 12.5, 14, 20); p.quadraticCurveTo(13, 28, 19, 36.5); p.quadraticCurveTo(13, 34, 11, 27); });
    for (const [x, y] of [[14, 13], [19, 8.8], [24, 8], [29, 8.8], [34, 13]]) round('#FFC857', x, y, 1.1, 1.1, false);
    round('#C8352F', 24, 37, 3, 2.2);
  }
  if (has('fur')) { shape(coat, () => { p.moveTo(14, 11); p.quadraticCurveTo(15, 2, 24, 2); p.quadraticCurveTo(33, 2, 34, 11); }); shape('#7A5B3A', () => p.roundRect(11, 9, 26, 6.6, 3.3)); }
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
    case 'timber': for (const [x, y] of [[8, 16], [16, 16], [12, 9]]) { round('#B27A45', x, y, 4.6); round('#EBC48F', x, y, 2.6); } break;
    case 'stone': shape('#A8A196', [3, 19], [5, 11], [11, 7], [15, 12], [16, 19]); shape('#CFC8BA', [11, 19], [13, 13], [18, 11], [21, 15], [21, 19]); break;
    case 'fish': round('#8FB9CE', 11, 12, 7, 4.2); shape('#8FB9CE', [17, 12], [22, 7.5], [22, 16.5]); round('#24130A', 7, 11, 0.6); break;
    case 'flax': for (const [x, y] of [[8, 8], [15, 6], [12, 12]]) { p.beginPath(); p.moveTo(x, y); p.lineTo(12, 22); p.stroke(); round('#5C8BE0', x, y, 3.6); round('#FFE9A8', x, y, 1); } break;
    case 'beer': shape('#B27A45', [5, 7], [16, 7], [16, 21], [5, 21]); shape('#F0B63A', [7, 11], [14, 11], [14, 18], [7, 18]); round('#FFF9EC', 8, 6, 3); round('#FFF9EC', 13, 5.5, 3.2); p.beginPath(); p.moveTo(16, 10); p.quadraticCurveTo(21, 10, 21, 14); p.quadraticCurveTo(21, 18, 16, 18); p.stroke(); break;
    case 'amber': shape('#F0A63A', [5, 13], [9, 5], [16, 4], [20, 11], [17, 19], [9, 20]); shape('#FFD98A', [9, 8], [14, 7], [12, 12]); break;
    case 'meat': round('#B4483A', 10, 10, 7, 6, 0.6); round('#E8A08C', 9, 9, 3.6, 3, 0.6); shape('#FFF3DD', [14, 14], [16, 12.5], [20, 17], [21, 20], [18, 20.5]); break;
    case 'fruit': round('#C8352F', 8, 14, 5.4); round('#7C4FA0', 16, 15, 5); p.beginPath(); p.moveTo(8, 9); p.quadraticCurveTo(10, 4, 14, 4); p.moveTo(16, 10); p.lineTo(14, 4); p.stroke(); round('#5D9C3F', 18, 5, 3.4, 1.8, -0.4); break;
    case 'flour': shape('#EAD9B8', [6, 8], [18, 8], [20, 21], [4, 21]); shape('#FFFFFF', [6, 8], [8, 3.5], [12, 5], [16, 3.5], [18, 8]); p.beginPath(); p.moveTo(9, 15); p.lineTo(15, 15); p.stroke(); break;
    case 'bread': round('#D98E3F', 12, 13, 9.6, 6.4); p.beginPath(); for (const x of [7.5, 12, 16.5]) { p.moveTo(x - 1.4, 9.5); p.lineTo(x + 1.4, 14.5); } p.stroke(); break;
    case 'cakes': shape('#E9B98F', [4, 12], [20, 12], [18.5, 20], [5.5, 20]); shape('#FFF6E4', [3, 12], [5, 7], [12, 5.5], [19, 7], [21, 12]); round('#C8352F', 12, 5, 2.4); break;
    case 'smoked food': p.beginPath(); p.moveTo(12, 1); p.lineTo(12, 6); p.stroke(); round('#9A5A34', 12, 13, 5.4, 7.6); p.beginPath(); p.moveTo(7.5, 10); p.lineTo(16, 16); p.moveTo(16.5, 10); p.lineTo(8, 16); p.stroke(); break;
    case 'boards': for (const y of [16, 11, 6]) shape(y === 11 ? '#C48B4E' : '#DEA96A', [2, y + 3], [6, y - 1], [22, y - 1], [18, y + 3]); break;
    case 'tools': shape('#8A5C34', [5, 20], [15, 7], [17, 8.5], [7, 21.5]); shape('#C3CCD2', [11, 5], [15, 2], [21, 8], [19, 13], [16, 9]); break;
    case 'arms': p.beginPath(); p.moveTo(19, 22); p.lineTo(19, 6); p.stroke(); shape('#C3CCD2', [16.8, 7], [19, 1.5], [21.2, 7]); round('#C8352F', 9.5, 13, 7.2); round('#FFD98A', 9.5, 13, 2.4); break;
    case 'travel food': shape('#C99E48', [5, 9], [12, 6], [19, 9], [21, 20], [3, 20]); shape('#C8352F', [9, 9], [6, 3], [12, 6], [18, 3], [15, 9]); round('#D98E3F', 12, 15, 4.4, 2.8); break;
    case 'iron': bar('#B9C0CC', '#808896'); break;
    default: round('#E9B48F', 12, 7, 4); shape('#3F8F86', [5, 21], [8, 12.5], [16, 12.5], [19, 21]); // people
  }
}
