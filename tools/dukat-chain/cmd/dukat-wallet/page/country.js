// Draws the wide world at a slant, in the look of the city and from any of four sides: land in steps, trees and houses made
// of small cubes. Places are squares of the planet. The chain decides what is there, and this file only shows it.
import { Picture, TOP, blend, shade, walker } from './city-draw.js';
import { FINE } from './city-rules.js';
import { Blocks, luck } from './blocks.js';
import * as S from './slavic.js';
import * as W from './slavic-works.js';
import * as C from './slavic-crafts.js';
import { WILD } from './wild.js';
import { mayor } from './mayor.js';
import { stray } from './strays.js';
import { ZODIAC } from './zodiac.js';
import { houseAt, inTown, levelled, people, seaAt, stepOf } from './towns.js';

const CHUNK = 8; // squares along the side of a piece of ground that is drawn once and kept
const KINDS = ['deep', 'sea', 'beach', 'grass', 'forest', 'swamp', 'rock', 'snow', 'deck'];
const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const FOG = 3; // the step on which fog lies, whatever is under it
const MOST = 26e6; // points of ground that are kept
const HOUSES = { temple: S.temple, market: () => S.market(2), well: S.well, moot: W.moot, masks: W.masks, shrine: W.shrine, home: (some) => S.home('thrives', some), brewhouse: W.brewhouse, granary: W.granary, mill: C.mill, bakehouse: C.bakehouse, smithy: C.smithy, field: (some) => W.field(some % 2 ? 'flax' : 'grain', 3, some & 3), gate: () => S.tower(false, 'x') };
/** What a camp can be given, in the chain's order, each in a model. */
const BUILT = [() => W.field('grain', 3, 1), () => W.ironworks(0), () => { const m = new Blocks(27, 9, 24); for (const k of [0, 1, 2]) m.add(S.wall(5), k * 9, 0); return m; }, () => S.tower(false, 'y'), () => W.shrine(1)];

export class Country extends Picture {
  constructor(canvas) {
    super(canvas);
    this.chunks = new Map(); this.kept = 0;
    this.view = { x: 0, y: 0, turn: 0, zoom: 0, tilt: 1 };
    this.base = null; // the step of the land on which the eye rests
  }
  // The world has no last square to count from, so a turned view counts backwards.
  spin(x, y, turn = this.view.turn) { return turn === 0 ? [x, y] : turn === 1 ? [-y, x] : turn === 2 ? [-x, -y] : [y, -x]; }
  /** What a square shows: [tile, height], or null while it is not known. */
  look(x, y) {
    const { side, land, piece } = this.world;
    if (x < 0 || y < 0 || x >= side || y >= side) return [0, 0];
    const a = Math.floor(x / land), b = Math.floor(y / land), key = b * 4096 + a;
    let p = this.near.get(key); if (p === undefined) { p = piece(a * land, b * land); this.near.set(key, p); }
    if (!p) return null;
    const i = y % land * land + x % land; return [p.tiles[i] < 2 && this.world.deck?.(x, y) ? 8 : p.tiles[i], p.heights[i]];
  }
  /** 0 where nobody has been, 1 where somebody has, 2 where somebody looks now. A world without fog has 2 everywhere. */
  mist(x, y) { return this.world.fog ? this.world.fog(x, y) : 2; }
  step1(x, y) { if (!this.mist(x, y)) return FOG; const g = this.look(x, y); return g ? levelled(this.world.towns, x, y, stepOf(g[0], g[1], this.sea)) : null; }
  /** How far above the eye's own ground a square lies. Everything is drawn from there. */
  level(x, y) { return ((this.step1(x, y) ?? Math.round(this.base)) * this.lift - this.low) / this.lift; }
  z(x, y) { return this.level(Math.floor(x), Math.floor(y)) * this.lift; }
  /** The place under a point of the canvas, on the eye's own ground. */
  spot(px, py) { const a = (px - this.ox) / (this.step / 2), b = (py - this.oy) / (this.step * this.q / 2); return this.back((a + b) / 2, (b - a) / 2); }
  /** Which of the eight ways a direction on the screen is: [x, y] of the world, each -1, 0 or 1. */
  heads(dx, dy) { return headed(dx, dy, this.view.turn); }

  // ---------- ground ----------
  /** One piece of ground with the faces of its steps, and what grows there. */
  chunk(cu, cv) {
    let veil = ''; if (this.world.fog) for (let b = -1, run = 1; b <= CHUNK; b++) for (let a = -1; a <= CHUNK; a++) { const [bx, by] = this.back(cu * CHUNK + a + 0.5, cv * CHUNK + b + 0.5); run = run * 3 + this.mist(Math.floor(bx), Math.floor(by)); if (run > 59048 || (a === CHUNK && b === CHUNK)) { veil += run.toString(36) + '.'; run = 1; } }
    const key = `${this.look1} ${cu} ${cv} ${veil}`, have = this.chunks.get(key);
    if (have) { this.chunks.delete(key); this.chunks.set(key, have); return have; }
    if (performance.now() > this.until) { this.unfinished = true; return null; }
    const n = CHUNK, u0 = cu * n, v0 = cv * n, level = new Int16Array((n + 1) * (n + 1)), kinds = [], places = []; let top = 0, low = 999;
    for (let b = 0; b <= n; b++) for (let a = 0; a <= n; a++) {
      const [bx, by] = this.back(u0 + a + 0.5, v0 + b + 0.5), x = Math.floor(bx), y = Math.floor(by), g = this.look(x, y); if (!g) return null;
      const dark = !this.mist(x, y), l = dark ? FOG : levelled(this.world.towns, x, y, stepOf(g[0], g[1], this.sea)), i = b * (n + 1) + a;
      level[i] = l; top = Math.max(top, l); low = Math.min(low, l); kinds[i] = dark ? 'fog' : KINDS[g[0]]; places[i] = [x, y];
    }
    const c = document.createElement('canvas'), half = this.step / 2, rise = this.lift; // the lowest point hangs from the front corner of the lowest step
    c.width = n * this.step + 4; c.height = Math.ceil(n * this.step * this.q + (top - low) * rise) + 6;
    const p = c.getContext('2d'), was = [this.pen, this.ox, this.oy], ox = n * half + 2, oy = 2 + top * rise, fine = this.step / FINE > 2.2, grows = [], waves = [];
    this.pen = p; this.ox = ox; this.oy = oy;
    const paved = (x, y) => this.world.towns.some((t) => t.paved.has(`${x},${y}`));
    for (let s = 0; s <= 2 * n - 2; s++) for (let u = Math.max(0, s - n + 1); u <= Math.min(s, n - 1); u++) {
      const v = s - u, i = v * (n + 1) + u, l = level[i], z = l * rise, kind = kinds[i], [x, y] = places[i], right = level[i + 1] * rise, left = level[i + n + 1] * rise;
      const soil = kind === 'fog' ? '#5B6F86' : kind === 'beach' ? '#D3BD80' : kind === 'deck' ? '#865331' : kind === 'rock' || kind === 'snow' ? '#857C6E' : '#9A7148';
      const face = (down, a, light, salt) => {
        const w = fine ? 9 : 3, rows = Math.max(1, Math.round((z - down) / rise * (fine ? 4 : 2)));
        this.poly([a(0, z), a(1, z), a(1, down), a(0, down)], shade(soil, light));
        if (this.step > 14) for (let e = 0; e < w; e++) for (let r = 0; r < rows; r++) { const o = luck(x * 9 + e, y * 9 + r, salt); if (o < 0.4) { const h = z - (z - down) * r / rows, h2 = z - (z - down) * (r + 1) / rows; this.poly([a(e / w, h), a((e + 1) / w, h), a((e + 1) / w, h2), a(e / w, h2)], shade(soil, light * (0.88 + o * 0.5)), false); } }
        if (kind !== 'rock') this.line(shade(this.terrain[kind], light * 0.95), 1.4, a(0, z - this.dpr * 0.7), a(1, z - this.dpr * 0.7));
      };
      if (right < z) face(right, (f, h) => this.at(u + 1, v + f, h), 0.72, 1);
      if (left < z) face(left, (f, h) => this.at(u + f, v + 1, h), 0.95, 2);
      const road = paved(x, y), im = this.patch(road ? 'road' : kind, Math.floor(luck(x, y) * 24)), [cx, cy] = this.at(u, v, z);
      p.drawImage(im.c, cx - im.x, cy - im.y);
      if (kind === 'fog') continue;
      if (this.mist(x, y) === 1) { p.globalAlpha = 0.34; this.poly([this.at(u, v, z), this.at(u + 1, v, z), this.at(u + 1, v + 1, z), this.at(u, v + 1, z)], '#1B2A45', false); p.globalAlpha = 1; }
      const k = 1 / FINE, square = (a, b, col) => this.poly([[0, 0], [k, 0], [k, k], [0, k]].map(([g, h]) => { const [r, t] = this.spin(x + a * k + g, y + b * k + h); return this.at(r - u0, t - v0, z); }), col, false);
      const strip = ([a, b], deep, col) => { const q = [a > 0 ? 1 - deep : 0, b > 0 ? 1 - deep : 0], [e, f] = [a ? deep : 1, b ? deep : 1]; this.poly([[0, 0], [e, 0], [e, f], [0, f]].map(([g, h]) => { const [r, t] = this.spin(x + q[0] + g, y + q[1] + h); return this.at(r - u0, t - v0, z); }), col); };
      if (kind === 'deck' && fine) for (let e = 0; e < 9; e++) for (const d of [2, 5, 8]) this.world.deck(x, y).east ? square(d, e, '#7A4B2C') : square(e, d, '#7A4B2C'); // the gaps between its boards
      if (l === 0) { // foam along the shore, and lighter water before it
        for (const [a, b] of SIDES) { const o = this.mist(x + a, y + b) && this.step1(x + a, y + b); if (!o) continue; p.globalAlpha = 0.35; strip([a, b], 1, '#7CC6DE'); p.globalAlpha = 0.85; strip([a, b], 0.15 + luck(x, y, 3) * 0.2, '#EAF8FF'); p.globalAlpha = 1; }
        if (luck(x, y, 9) < 0.09) waves.push([x, y]);
        continue;
      }
      if (fine && kind !== 'deck') for (const [a, b] of SIDES) { // where one ground meets another, fine squares of each reach into the other
        const o = this.look(x + a, y + b), other = o && (paved(x + a, y + b) ? 'road' : KINDS[o[0]]); if (!o || !this.mist(x + a, y + b) || o[0] < 2 || o[0] === 8 || other === (road ? 'road' : kind) || (road && other !== 'road' ? false : other === 'road')) continue;
        for (let e = 0; e < 9; e++) for (let d = 0; d < 2; d++) if (luck(x * 9 + e, y * 9 + a + d * 31, b + 7) < 0.5 - d * 0.22) square(a > 0 ? 8 - d : a < 0 ? d : e, b > 0 ? 8 - d : b < 0 ? d : e, shade(this.terrain[other], 0.98));
      }
      const town = this.world.towns.find((t) => inTown(t, x, y));
      if (road || (town && (houseAt([town], x, y) || luck(x, y, 13) > 0.16))) continue; // gardens in a town, no forest
      const roll = luck(x, y, 12), kindOf = luck(x, y, 1);
      if (kind === 'forest' && roll < 0.34) grows.push([x, y, kindOf < 0.4 ? 'spruce' : kindOf < 0.55 ? 'birch' : kindOf < 0.8 ? 'round' : 'big', 14]);
      else if (kind === 'snow' && roll < 0.05) grows.push([x, y, 'spruce', 14]);
      else if ((kind === 'rock' && roll < 0.08) || (kind === 'snow' && roll > 0.97)) grows.push([x, y, `boulder ${1 + Math.floor(kindOf * 3)}`, 9]);
      else if (kind === 'swamp' && roll < 0.22) grows.push([x, y, 'reed', 9]);
      else if (kind === 'grass' && roll < 0.022) grows.push([x, y, kindOf < 0.45 ? 'bush' : kindOf < 0.72 ? 'birch' : 'big', kindOf < 0.45 ? 9 : 14]);
      else if ((kind === 'grass' || kind === 'beach') && roll > 0.9988) grows.push([x, y, 'ruin', 18]); // what the flood has left of the empire
    }
    [this.pen, this.ox, this.oy] = was;
    const out = { c, ox, oy, grows, waves, low, top };
    this.chunks.set(key, out); this.kept += c.width * c.height;
    while (this.kept > MOST && this.chunks.size > 1) { const [old, o] = this.chunks.entries().next().value; this.chunks.delete(old); this.kept -= o.c.width * o.c.height; }
    return out;
  }

  // ---------- the picture ----------
  /** Everything at once. `world` is { key, side, land, piece(x, y), tide, towns, deck(x, y) }, and `s` what is there now: { at: [x, y] in
   * squares, zoom, step in points, time, motion, light, seconds since the last picture, me, dog, foes, homes, camps, lairs, gates, strays, folk, marks, souls, echoes, hind, struck, aim, red, sleeps, quarrel }. */
  show(world, s) {
    this.world = world; this.near = new Map(); this.sea = seaAt(world.tide); this.light = s.light; this.stage = 2;
    const p = this.pen, { width, height } = this.canvas, time = s.motion ? s.time : 0, season = this.light.season.name;
    this.unfinished = false; this.until = performance.now() + (s.first ? 200 : 9); this.grace = 0;
    this.measure(Math.max(8, Math.round(s.step * this.dpr / 4) * 4), 0.5); this.lift = Math.max(2, Math.round(this.cube * 5));
    const look = [this.step, this.dpr, season].join();
    if (this.look0 !== look) { this.look0 = look; this.patches = new Map(); this.terrain = { ...TOP, ...this.light.season, deep: '#256B9F', fog: '#8499AE', deck: '#C08A52', snow: season === 'Winter' ? '#FFFFFF' : '#EEF3F6', swamp: blend(this.light.season.grass, '#5E6B3E', 0.55) }; }
    this.look1 = `${look} ${world.key} ${this.view.turn}`;
    const eye = this.step1(Math.floor(s.at[0]), Math.floor(s.at[1])); // the eye climbs with the player, a little later
    if (eye !== null) { if (this.base === null || Math.abs(eye - this.base) > 12 || !s.motion) this.base = eye; else { this.base += (eye - this.base) * Math.min(1, s.seconds * 5); if (Math.abs(eye - this.base) > 0.02) this.unfinished = true; else this.base = eye; } }
    this.base ??= 1; this.low = Math.round(this.base * this.lift);
    const [u0, v0] = this.spin(...s.at); this.view.x = s.at[0]; this.view.y = s.at[1];
    this.ox = Math.round(width / 2 - (u0 - v0) * this.step / 2); this.oy = Math.round(height * 0.52 - (u0 + v0) * this.step * this.q / 2);
    p.setTransform(1, 0, 0, 1, 0, 0); p.globalAlpha = 1; p.imageSmoothingEnabled = true;
    p.fillStyle = shade('#256B9F', 0.9); p.fillRect(0, 0, width, height);

    // The ground, from the back to the front. Land that is higher than the eye reaches into the window from below.
    const size = CHUNK * this.step / 2, flat = size * this.q, shown = [], a0 = Math.floor((0 - this.ox) / size) - 1, a1 = Math.ceil((width - this.ox) / size) + 1;
    const over = 14 * this.lift, b0 = Math.floor((-this.oy - over) / flat) - 1, b1 = Math.ceil((height - this.oy + over * 2) / flat) + 1;
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      if ((a + b) & 1) continue;
      const cu = (a + b) / 2, cv = (b - a) / 2, x = this.ox + a * size, y = this.oy + b * flat + this.low;
      if (y - 60 * this.lift > height || x + size < 0 || x - size > width) continue;
      const c = this.chunk(cu, cv);
      if (!c) { const q = [this.at(cu * CHUNK, cv * CHUNK), this.at((cu + 1) * CHUNK, cv * CHUNK), this.at((cu + 1) * CHUNK, (cv + 1) * CHUNK), this.at(cu * CHUNK, (cv + 1) * CHUNK)]; this.poly(q, this.terrain.grass); this.unfinished = true; continue; }
      const left = x - c.ox, up = y - c.oy; if (up > height || up + c.c.height < 0) continue;
      p.drawImage(c.c, left, up); shown.push(c);
    }
    if (s.motion) { // light on the water
      p.strokeStyle = '#D6F0FF'; p.lineWidth = Math.max(1, 1.3 * this.s); p.lineCap = 'round';
      for (const c of shown) for (const [x, y] of c.waves) {
        const shine = Math.sin(time * 0.9 + luck(x, y, 4) * 6.3); if (shine < 0) continue;
        const [a, b] = this.at(...this.spin(x + 0.5, y + 0.5), -this.low), w = 6 * this.s; p.globalAlpha = shine * 0.5; p.beginPath(); p.moveTo(a - w, b); p.quadraticCurveTo(a - w / 2, b - 3 * this.s, a, b); p.quadraticCurveTo(a + w / 2, b - 3 * this.s, a + w, b); p.stroke();
      }
      p.globalAlpha = 1;
    }
    const square = (x, y, colour, alpha, w = 1) => { const [u, v] = this.corner(x, y, w); p.globalAlpha = alpha; this.flat(u, v, w, this.z(x, y) + 1, colour, false); p.globalAlpha = 1; };
    for (const [x, y] of s.red || []) square(x, y, '#FF3B30', 0.5);
    if (s.struck) for (let y = -s.struck; y <= s.struck; y++) for (let x = -s.struck; x <= s.struck; x++) square(Math.floor(s.me.x) + x, Math.floor(s.me.y) + y, '#FFFFFF', 0.45);
    for (const l of s.borders || []) this.border(l, width, height);
    for (const [x, y, colour, alpha] of s.tint || []) { const [a, b] = this.at(...this.spin(x + 0.5, y + 0.5)); if (a > -this.step && b > -this.step && a < width + this.step && b < height + this.step * 4) square(x, y, colour, alpha); }
    for (const [x, y, k, colour] of s.edges || []) { // the border of an area, on the side `k` of a square
      const [a0, b0] = this.at(...this.spin(x + 0.5, y + 0.5)); if (a0 < -this.step || b0 < -this.step || a0 > width + this.step || b0 > height + this.step * 4) continue;
      const [[a, b], [c, d]] = [[[1, 0], [1, 1]], [[1, 1], [0, 1]], [[0, 1], [0, 0]], [[0, 0], [1, 0]]][k], z = this.z(x, y) + 2, ends = [this.at(...this.spin(x + a, y + b), z), this.at(...this.spin(x + c, y + d), z)];
      p.lineCap = 'round'; this.line('#24130A', Math.max(3, 5 * this.s / this.dpr), ...ends); this.line(colour, Math.max(1.6, 3 * this.s / this.dpr), ...ends);
    }

    for (const [x, y, colour] of s.dots || []) { const [a, b] = this.at(...this.spin(x + 0.5, y + 0.5), this.z(x, y) + 2), r = Math.max(2.4 * this.dpr, this.step * 0.13); this.blob(a, b, r + this.dpr * 1.5, (r + this.dpr * 1.5) * this.q * 1.3, '#24130A'); this.blob(a, b, r, r * this.q * 1.3, colour); }
    if (s.chosen) { const [u, v] = this.corner(...s.chosen), z = this.z(...s.chosen) + 2; this.flat(u, v, 1, z, '#FFFFFF55', '#24130A', 4); this.flat(u, v, 1, z, '#FFFFFF22', '#FFFFFF', 2); }
    const things = [], add = (u, v, w, f, d = w) => things.push({ u, v, u1: u + w, v1: v + d, f });
    const sees = (x, y, far) => { const [a, b] = this.at(...this.spin(x, y)); return a > -far && b > -far && a < width + far && b < height + far * 2; };
    /** Puts a model with its middle on a place. `deep` and `long` are its size in fine squares. */
    const small = (name, make, x, y, z, deep = 1, long = deep, turn = this.view.turn, alpha = 1) => { const [u, v] = this.spin(x, y), [a, b] = turn % 2 ? [deep, long] : [long, deep]; add(u - a / 18, v - b / 18, a / 9, () => { p.globalAlpha = alpha; this.put(name, make, u - a / 18, v - b / 18, z, { turn }); p.globalAlpha = 1; }, b / 9); };
    const side = (a) => this.side(a.x, a.y, a.way || [0, 1]), hop = (a, k = 1) => (s.motion && a.moves ? Math.abs(Math.sin(time * 9 + a.x * 3)) * this.cube * k : 0);
    const mine = s.me && this.spin(s.me.x, s.me.y);
    /** Houses that stand before the player become clear as glass. */
    const hides = (u, v, w) => mine && mine[0] < u + w && mine[1] < v + w && mine[0] > u - 5 && mine[1] > v - 5 && Math.abs((mine[0] - mine[1]) - (u - v)) < w;
    for (const t of world.towns) {
      if (!sees(t.x, t.y, this.step * 22)) continue;
      for (const i of t.items) { const [u, v] = this.corner(i.x, i.y, i.wide), z = this.z(i.x, i.y); add(u, v, i.wide, () => { p.globalAlpha = hides(u, v, i.wide) ? 0.4 : 1; this.put(`house ${i.kind} ${i.some}`, () => HOUSES[i.kind](i.some), u, v, z); p.globalAlpha = 1; }); }
      for (const a of people(t, s.time)) small(`folk ${a.coat} ${a.n % 16}`, () => walker(a), a.x, a.y, this.z(a.x, a.y) + hop(a, 0.8), 3, 3, side(a));
    }
    for (const a of s.folk || []) small(`folk ${a.coat} ${a.n % 16}`, () => walker(a), a.x, a.y, this.z(a.x, a.y), 3, 3, side(a));
    // Trees that stand before the player, an enemy or an animal become clear, so that a deep forest hides nobody.
    const seen = [s.me, ...(s.foes || []), ...(s.animals || []).map((a) => ({ x: a.x + 0.5, y: a.y + 0.5 }))].filter((a) => a && sees(a.x, a.y, this.step * 2)).map((a) => this.spin(a.x, a.y));
    const veils = (x, y) => { const [u, v] = this.spin(x + 0.5, y + 0.5); return seen.some(([a, b]) => { const down = u + v - a - b; return down > -0.6 && down < 8 && Math.abs(u - v - a + b) < 2; }); };
    const taken = new Set((s.full || []).map(([x, y]) => `${x},${y}`));
    for (const c of shown) for (const [x, y, kind, wide] of c.grows) {
      if (taken.size && taken.has(`${x},${y}`)) continue; const dim = this.mist(x, y) === 1;
      const stone = kind.startsWith('boulder'), name = stone || kind === 'reed' || kind === 'ruin' ? kind : `${kind} ${season}`;
      small(name, () => (stone ? S.boulder(Number(kind.slice(-1))) : WILD[kind] ? WILD[kind]() : kind === 'bush' ? S.bush(season) : S.wood(kind, season)), x + 0.35 + luck(x, y, 5) * 0.3, y + 0.35 + luck(x, y, 6) * 0.3, this.z(x, y), wide, wide, this.view.turn, !stone && veils(x, y) ? 0.3 : dim ? 0.6 : 1);
    }
    for (const m of s.models || []) small(m.name, m.make, m.x, m.y, this.z(m.x, m.y) + (m.high || 0) * this.cube, m.deep, m.wide || m.deep, m.turn ?? this.view.turn, m.alpha ?? 1);
    for (const g of s.glow || []) small(g.taken ? 'dim' : 'glow', WILD[g.taken ? 'dim' : 'glow'], g.x + 0.5, g.y + 0.5, this.z(g.x, g.y) + (s.motion && !g.taken ? Math.round((Math.sin(time * 2 + g.x) + 1) * this.cube * 0.4) : 0), 9);
    for (const a of s.animals || []) { const m = WILD[a.art]; if (m) small(`wild ${a.art}`, m, a.x + 0.5, a.y + 0.5, this.z(a.x, a.y) + this.cube * 2 + (s.motion ? Math.max(0, Math.sin(time * 3 + a.x)) * this.cube : 0), 7, 10, side(a)); }
    for (const l of s.lairs || []) { small('lair', WILD.lair, l.x + 0.5, l.y - 2.5, this.z(l.x, l.y), 36); }
    for (const c of s.camps || []) {
      const z = this.z(c.x, c.y);
      if (c.asleep) small('asleep', WILD.asleep, c.x + 0.5, c.y + 0.5, z, 20, 24); else small(`home ${c.some}`, () => S.home('thrives', c.some), c.x + 0.5, c.y - 0.9, z, 27);
      small(c.mine ? 'flag' : 'banner', c.mine ? WILD.flag : WILD.banner, c.x + 2.4, c.y + 0.9, z, 3, 12);
      (c.buildings || []).forEach((size, i) => { if (size) { const [a, b] = c.around[i], one = BUILT[i](), name = `built ${i}`; small(name, () => one, c.x + a + 0.5, c.y + b + 0.5, this.z(c.x + a, c.y + b), one.deep, one.wide); } });
    }
    for (const a of s.strays || []) { const pose = a.moves ? (Math.floor(time * (a.runs ? 9 : 5)) % 2 ? 'step' : 'stand') : a.doing === 'sleep' ? 'sleep' : 'sit'; small(`stray ${a.kind} ${a.coat} ${pose}${a.fish ? ' fish' : ''}${a.own ? ' own' : ''}`, () => stray(a.kind, a.coat, pose, a.fish, a.own), a.x, a.y, this.z(a.x, a.y) + (a.high || 0) * this.cube, 5, 12, side(a)); }
    for (const a of s.souls || []) { // the spirit animal of the player, or the cat that goes in the rabbit's place
      const make = a.animal === 'cat' ? () => stray('cat', 2, 'stand', false, true) : ZODIAC[a.animal], { wide, deep } = this.like(`soul ${a.animal}`, make);
      small(`soul ${a.animal}`, make, a.x, a.y, this.z(a.x, a.y) + (a.high || 0) * this.cube + (a.moves && s.motion ? Math.abs(Math.sin((a.x + a.y) * 4)) * this.cube : 0), deep, wide, side(a));
    }
    for (const e of s.echoes || []) small('echo', () => mayor(e.look), e.x + 0.5, e.y + 0.5, this.z(e.x, e.y), 7, 6, this.view.turn, 0.4);
    const foes = (s.foes || []).map((e) => ({ ...e, z: this.z(e.x, e.y) + hop({ ...e, moves: e.awake }, 0.8) }));
    for (const e of foes) { const m = WILD[e.art]; if (m) small(`wild ${e.art}`, m, e.x, e.y, e.z, e.big ? 22 : 9, e.big ? 26 : 10, side(e)); }
    const { me } = s, ring = (a, z, c) => { const [x, y] = this.at(...this.spin(a.x, a.y), z + 2); p.beginPath(); p.ellipse(x, y, this.step * 0.55, this.step * 0.55 * this.q, 0, 0, 7); p.fillStyle = c; p.globalAlpha = 0.45; p.fill(); p.globalAlpha = 1; p.lineWidth = 2 * this.dpr; p.strokeStyle = '#24130A'; p.stroke(); };
    if (me) { const z = this.z(me.x, me.y) + (me.high || 0) * this.cube, jump = me.walks && s.motion ? Math.abs(Math.sin((me.x + me.y) * 5)) * this.cube : 0; ring(me, z, '#FFD25C'); small(`mayor ${Object.values(me.look)} ${me.role || ''}`, () => mayor(me.look, me.role), me.x, me.y, z + jump, 7, 6, side(me)); }
    this.inOrder(things);

    // What matters most shines through whatever stands before it.
    for (const e of foes) if (e.awake) { const m = WILD[e.art], t = side(e), [u, v] = this.spin(e.x, e.y), [a, b] = t % 2 ? (e.big ? [22, 26] : [9, 10]) : (e.big ? [26, 22] : [10, 9]); if (m) { p.globalAlpha = 0.4; this.put(`wild ${e.art}`, m, u - a / 18, v - b / 18, e.z, { turn: t }); p.globalAlpha = 1; } }
    for (const e of foes) for (let i = 0; e.big && i < e.hearts; i++) { const [x, y] = this.at(...this.spin(e.x, e.y), e.z + this.cube * 31), w = Math.max(5 * this.dpr, 4 * this.s); p.fillStyle = '#24130A'; p.fillRect(x + (i - e.hearts / 2) * w * 1.4 - 1, y - 1, w + 2, w + 2); p.fillStyle = '#FF6B6B'; p.fillRect(x + (i - e.hearts / 2) * w * 1.4, y, w, w); }
    for (const e of foes) if (e.raised) { const [u, v] = this.spin(e.x, e.y); this.sign(u, v, e.z + this.cube * (e.big ? 38 : 28), '!', '#B3262B', '#FFFFFF'); }
    for (const m of s.marks || []) { const [u, v] = this.spin(m.x, m.y); this.sign(u, v, this.z(m.x, m.y) + this.cube * (m.high || 26), m.text, m.back || '#FFD25C', m.ink || '#24130A'); }
    if (me) {
      const z = this.z(me.x, me.y) + (me.high || 0) * this.cube, t = side(me), [a, b] = t % 2 ? [7, 6] : [6, 7], [u, v] = mine; p.globalAlpha = 0.45; this.put(`mayor ${Object.values(me.look)} ${me.role || ''}`, () => mayor(me.look, me.role), u - a / 18, v - b / 18, z, { turn: t }); p.globalAlpha = 1;
      const [x, y] = this.at(u, v, z + this.cube * 25), r = Math.max(6 * this.dpr, 5 * this.s); p.lineJoin = 'round'; this.poly([[x - r, y - r * 1.3], [x + r, y - r * 1.3], [x, y]], '#FFD25C', '#24130A', 2);
      if (s.aim) { // an arrow around the player shows the way
        const [u2, v2] = this.spin(s.aim.x + 0.5, s.aim.y + 0.5), dx = (u2 - v2) - (u - v), dy = ((u2 + v2) - (u + v)) * this.q, long = Math.hypot(dx, dy);
        if (long * this.step / 2 > Math.min(width, height) * 0.38) {
          const turn = Math.atan2(dy, dx), far = Math.min(width, height) * 0.33, k = this.dpr; p.save(); p.translate(...((m) => [m[0] + Math.cos(turn) * far, m[1] + Math.sin(turn) * far])(this.at(u, v, z))); p.rotate(turn);
          p.beginPath(); p.moveTo(15 * k, 0); p.lineTo(-10 * k, -11 * k); p.lineTo(-5 * k, 0); p.lineTo(-10 * k, 11 * k); p.closePath(); p.fillStyle = '#FFC857'; p.strokeStyle = '#24130A'; p.lineWidth = 3 * k; p.stroke(); p.fill(); p.restore();
        }
      }
    }
    if (s.motion) { // shadows of clouds
      p.fillStyle = '#1B2A50';
      for (let k = 0; k < 3; k++) { const f = (time * 0.012 + k * 0.37) % 1.4 - 0.2, r = Math.min(width, height) * 0.2; p.globalAlpha = 0.06; p.beginPath(); for (const [a, b, q] of [[0, 0, 1], [0.9, 0.12, 0.8], [-0.8, 0.1, 0.7], [0.3, -0.25, 0.7]]) p.ellipse(f * width + a * r, height * (0.2 + 0.3 * k) + f * height * 0.12 + b * r, r * q, r * q * this.q, 0, 0, 7); p.fill('nonzero'); }
      p.globalAlpha = 1;
    }
    this.jobsLeft();
  }
  /** A model that nobody asks for any more must not keep the page drawing. */
  jobsLeft() { if (!this.unfinished) this.jobs.clear(); }
  /** The edge of a land: a line on the ground, as far as it can be seen. */
  border({ x, y, colour, wide }, width, height) {
    const n = this.world.land, p = this.pen; p.strokeStyle = colour; p.lineWidth = wide * this.dpr;
    for (const [ax, ay, dx, dy] of [[x, y, 1, 0], [x, y + n, 1, 0], [x, y, 0, 1], [x + n, y, 0, 1]]) for (let k = 0; k < n; k++) {
      const a = ax + dx * k, b = ay + dy * k, [px, py] = this.at(...this.spin(a, b)); if (px < -this.step || px > width + this.step || py < -height || py > height * 2) continue;
      const z = this.z(Math.min(a, x + n - 1), Math.min(b, y + n - 1)) + 2; p.beginPath(); p.moveTo(...this.at(...this.spin(a + dx * 0.15, b + dy * 0.15), z)); p.lineTo(...this.at(...this.spin(a + dx * 0.75, b + dy * 0.75), z)); p.stroke();
    }
  }
}

/** A direction on the screen as one of the eight ways of the world, for a view that has been turned so many times. */
export function headed(dx, dy, turn) {
  if (!dx && !dy) return [0, 0];
  const a = Math.round(Math.atan2(dx + dy, dy - dx) / (Math.PI / 4)) * Math.PI / 4, u = Math.round(Math.sin(a)), v = Math.round(Math.cos(a)); // the screen's axes lie across the squares
  const [x, y] = [[u, v], [v, -u], [-u, -v], [-v, u]][turn]; return [x + 0, y + 0];
}
/** The same the other way round: where a way of the world leads on the screen, as [right, down]. */
export function onScreen(x, y, turn) { const [u, v] = [[x, y], [-y, x], [-x, -y], [y, -x]][turn]; return [u - v, u + v]; }
