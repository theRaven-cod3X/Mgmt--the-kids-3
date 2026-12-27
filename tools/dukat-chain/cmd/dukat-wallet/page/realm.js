// The page of the big world. dukat-wallet, next to the node, moves the enemies and writes the trip's log. The chain plays the
// log again before it makes an NFT. This page draws, and says what the player wants to do.
import { $, arrows, ask, begin, block, el, fromBase64, landed, NAMED, nice, number, page, press, replace, sends, tell, typing, WAYS, whyNot } from './keplr.js';
import { BEASTS } from './art.js';
import { FINE, ground, grows, measure, PATCH, portrait, sharp } from './fine.js';
import { afterTrip, answers, chapter, feeling, GODS, SIDES, firstMeeting, movesOf, newTalk, pick, question, reply, speak, WISHES } from './patron.js';
import { dress, FOES, KIN } from './names.js';
import { Country, headed, onScreen } from './country.js';
import { company } from './company.js';
import { daylight } from './city-view.js';
import { look as looks } from './looks.js';
import { past, seaAt, town } from './towns.js';
import { send as sendCart } from './haul.js';
import { deeds, finish, keepDeeds, keepTalk, keepVase, light, remember, riddles, solve, talk, tasksDone } from './sky-book.js';
import { chart, FIELD, forget, known, recall, SEED, uncover, uncovered, written } from './world.js';
import { beside, bridging, covers, middleOf, present, standing, stoneOf } from './bridge.js';
import { WILD } from './wild.js';
import { finding, hiding, named } from './unseen.js';
import { dayNumber, hindAt, hourNumber, isDone, nothingYet, openTasks, riddleOf, VERSES } from './today.js';

const SIDE = 16384, LAND = 256, LANDS = SIDE / LAND;
const ZOOMS = [16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192, 16384, 32768, 65536]; // squares across the shorter side of the map, and beyond the edges of this part
const EDGES = [[0, -1, 'northern'], [1, 0, 'eastern'], [0, 1, 'southern'], [-1, 0, 'western']]; // as in voyages, from 1
const SLANT = 64; // up to here the world is seen at a slant, in the look of the city. Beyond it is a map from above
const FARTHEST = 256; // beyond this one looks at a map, and the trip waits
const TICK = 150; // milliseconds
const ACT = { stay: 0, strike: 9, gather: 10, camp: 11, befriend: 12, home: 13, conquer: 14 };
const LEVELS = ['Škriatkovia live here', 'Polkans live here and call each other', 'Turoňs live here, and they are quick', 'Lichos live here, and they are strong'];
const GROUND = [[24, 52, 98], [45, 104, 158], [232, 213, 158], [124, 172, 88], [58, 116, 66], [92, 122, 92], [139, 131, 119], [240, 243, 245]];
const CYAN = '#19C6D8';

let seen = null; // the last answer to "realm"
let planet = Number(new URLSearchParams(location.hash.slice(1)).get('planet')) || 0;
let sea = []; // all planets, and all parts of them
let endless = false; // whether planets go on past their edges
let trip = null; // the trip under way, or one that waits to be handed in
let view = { x: SIDE / 2, y: SIDE / 2, zoom: 16384 };
let later = 0; // the tide the map shows ahead of time, or 0
let paused = false;
let given = null; // what an open form gives away

let guest = ''; // without a wallet: an address nobody has a key for, until this tab closes
const walker = () => page.me?.address || guest;

const count = (n) => Number(n).toLocaleString('en');
const plural = (n, one, more) => count(n) + ' ' + (n === 1 ? one : more);
const GOODS = ['wood', 'ore', 'fish', 'grain'];
const goods = (g) => GOODS.filter((k) => Number(g[k])).map((k) => count(g[k]) + ' ' + k).join(', ') || 'nothing';
const foe = (e) => (e.kind === 1 ? KIN[e.level] : e.kind === 3 ? 'hoplite' : e.kind === 4 ? BEASTS[e.beast] : 'harpy');
const whole = () => 'planet=' + planet;
const wide = () => view.zoom <= FARTHEST;
const slant = () => view.zoom <= SLANT;
const walking = () => trip && !trip.over;
const landName = (n) => 'Land ' + (n % LANDS) + ' · ' + Math.floor(n / LANDS);
const tide = () => later || (walking() ? trip.tide : seen?.tide || 0);

// ---------- pieces of the map ----------

const pieces = new Map(); // by sea, distance and place
const homes = new Map(); // who lives on a land, by sea and number
let asking = 0;

function keep(map, key, most, load) {
  const have = map.get(key);
  if (have) { map.delete(key); map.set(key, have); return have.value; } // the last used stay
  if (asking >= 6) { again(); return null; }
  const entry = { value: null };
  map.set(key, entry);
  if (map.size > most) map.delete(map.keys().next().value);
  asking++;
  load().then((value) => { entry.value = value; }, () => { map.delete(key); }).finally(() => { asking--; again(); if (walking()) status(); });
  return null;
}

function picture({ tiles, heights }) {
  const c = el('canvas', { width: LAND, height: LAND }), ctx = c.getContext('2d'), dots = ctx.createImageData(LAND, LAND);
  for (let i = 0; i < tiles.length; i++) {
    const tile = tiles[i];
    const back = i % LAND && i >= LAND ? heights[i - LAND - 1] : heights[i]; // light falls from the upper left
    const light = tile < 2 ? 0.78 + heights[i] / 420 : 0.96 + Math.max(-0.2, Math.min(0.2, (heights[i] - back) * 0.03));
    for (let k = 0; k < 3; k++) dots.data[i * 4 + k] = GROUND[tile][k] * light;
    dots.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(dots, 0, 0);
  return c;
}
const piece = (x, y, step) => keep(pieces, [planet, seen.nature, tide(), step, x, y].join(), 160, async () => {
  const got = await ask('realm/map?' + whole() + '&x=' + x + '&y=' + y + '&step=' + step + '&tide=' + tide());
  const tiles = fromBase64(got.tiles);
  const heights = fromBase64(got.heights);
  return { picture: picture({ tiles, heights }), tiles, heights };
});
/** Finely drawn ground, a patch of 16 by 16 squares at a time, `wooded` with its trees on it, for the view from farther off. A frame draws new ones for a few milliseconds only. */
const patches = new Map();
function patch(x, y, wooded, until) {
  const key = [planet, tide(), x, y, wooded].join(), have = patches.get(key);
  if (have) { patches.delete(key); patches.set(key, have); return have; }
  if (performance.now() > until) { again(); return null; }
  const all = [];
  for (const v of [y - 2, y + PATCH + 1]) for (const u of [x - 2, x + PATCH + 1]) { // the lands it touches
    const a = Math.max(0, Math.min(SIDE - 1, u)), b = Math.max(0, Math.min(SIDE - 1, v)), p = piece(Math.floor(a / LAND) * LAND, Math.floor(b / LAND) * LAND, 1);
    if (!p) return null;
    all.push([Math.floor(a / LAND), Math.floor(b / LAND), p]);
  }
  const look = (u, v) => {
    const a = Math.max(0, Math.min(SIDE - 1, u)), b = Math.max(0, Math.min(SIDE - 1, v)), m = Math.floor(a / LAND), n = Math.floor(b / LAND);
    const [, , p] = all.find(([i, j]) => i === m && j === n), i = b % LAND * LAND + a % LAND;
    return [p.tiles[i], p.heights[i]];
  };
  const c = el('canvas', { width: PATCH * FINE, height: PATCH * FINE });
  const p = c.getContext('2d');
  p.putImageData(new ImageData(ground(x, y, PATCH, look), PATCH * FINE), 0, 0);
  if (wooded) for (let v = y; v < y + PATCH + 2; v++) for (let u = x - 1; u <= x + PATCH; u++) {
    const one = grows(look(u, v)[0], u, v), s = one && measure(one, u, v) * FINE;
    if (one) p.drawImage(sharp(one, s * 2), (u - x + 0.5) * FINE - s / 2, (v - y + 1) * FINE - s, s, s);
  }
  patches.set(key, c);
  if (patches.size > 700) patches.delete(patches.keys().next().value);
  return c;
}
const home = (n) => keep(homes, planet + ',' + seen.nature + ',' + tide() + ',' + n, 80, () => ask('realm/land?' + whole() + '&number=' + n + '&tide=' + tide()));

// ---------- drawing ----------

const map = $('map'), pen = map.getContext('2d', { alpha: false });
const still = matchMedia('(prefers-reduced-motion: reduce)');
let from = null; // where the player was a tick ago, to walk smoothly
let drawing = false;
function again() { if (!drawing) { drawing = true; requestAnimationFrame(draw); } }
new ResizeObserver(again).observe(map);

// ---------- the world at a slant ----------

// ---------- fog of war ----------

const charts = new Map([[SEED, { known, uncover, uncovered, written, recall, forget }]]); // what the player has seen, by the seed of the planet. The first one is the map of the city, too
const SIGHT = 3; // how many fields around the player the fog lifts: about 200 squares each way
let fogged = null; // the fog over the map from above, one point for each field
/** The chart of the planet that is on the screen. */
function atlas() {
  const { seed } = seen; if (!charts.has(seed)) charts.set(seed, chart(seed));
  const c = charts.get(seed); if (!c.key) { c.key = seed === SEED ? 'dukat-atlas' : `dukat-atlas-${planet}`; try { c.recall(localStorage.getItem(c.key) || ''); } catch { /* then fog lies there */ } }
  return c;
}
/** Lifts the fog around the player, the gates and everything that is theirs. */
function clearing() {
  if (!seen) return; const c = atlas(), before = c.uncovered(), at = (x, y, r) => c.uncover(Math.floor(x / FIELD), Math.floor(y / FIELD), r);
  for (const g of seen.gates) at(g.x, g.y, 4); for (const l of seen.lands) if (l.mine) at(l.number % LANDS * LAND + LAND / 2, Math.floor(l.number / LANDS) * LAND + LAND / 2, 3.5);
  for (const b of seen.bridges || []) { const m = middleOf(b.span); at(m.x, m.y, 4); } // everybody is told where they are
  const down = settled(); if (down) at(down.x, down.y, SIGHT);
  if (trip) { at(trip.x, trip.y, SIGHT); for (const camp of trip.camps || []) at(camp.x, camp.y, 2); }
  if (c.uncovered() !== before) try { c.recall(localStorage.getItem(c.key) || ''); localStorage.setItem(c.key, c.written()); } catch { /* until the page is closed */ }
}
function fog() {
  const c = atlas(), n = SIDE / FIELD, key = c.key + c.uncovered(); if (fogged?.key === key) return fogged;
  const picture = el('canvas', { width: n, height: n }), p = picture.getContext('2d'), dots = p.createImageData(n, n);
  for (let i = 0; i < n * n; i++) dots.data.set([110, 131, 152, c.known(i % n, Math.floor(i / n)) ? 0 : 255], i * 4);
  p.putImageData(dots, 0, 0); return (fogged = { key, picture });
}
const country = new Country(map);
/** The bridge over a square of water, or nothing. */
const deck = (x, y) => standing(seen, walking() ? trip : null).find((b) => covers(b.span, x, y))?.span;
const towns = new Map(); // by planet, sea and temple
let close = []; // the towns near the view
function townsNear(x, y) {
  return seen.gates.flatMap((g, n) => {
    if (Math.max(Math.abs(g.x - x), Math.abs(g.y - y)) > 110) return [];
    const key = [planet, tide(), n].join(); let t = towns.get(key);
    if (!t) { t = town(g, n, seaAt(tide()), (a, b) => { if (Math.min(a, b) < 0 || Math.max(a, b) >= SIDE) return [0, 0]; const p = piece(Math.floor(a / LAND) * LAND, Math.floor(b / LAND) * LAND, 1), i = b % LAND * LAND + a % LAND; return p && [p.tiles[i], p.heights[i]]; }); if (t) towns.set(key, t); }
    return t ? [t] : [];
  });
}
/** How wide one square is on the screen, in points: a home is three of them. */
const stepNow = () => { const s = Math.min(map.clientWidth, map.clientHeight), [part, least, most] = { 16: [9, 38, 84], 32: [15, 26, 56], 64: [28, 13, 28] }[view.zoom]; return Math.max(least, Math.min(most, s / part)); };
/** Everybody who moves goes smoothly from the square of the last tick to the one of this tick. */
const slides = (a, part) => ({ ...a, x: (a.wasX ?? a.x) + (a.x - (a.wasX ?? a.x)) * part + 0.5, y: (a.wasY ?? a.y) + (a.y - (a.wasY ?? a.y)) * part + 0.5 });
function follow(was, now) {
  for (const e of now.enemies) {
    const o = was.enemies.find((b) => b.kind === e.kind && b.level === e.level && Math.max(Math.abs(b.x - e.x), Math.abs(b.y - e.y)) <= 1); if (!o) continue;
    if (o.x !== e.x || o.y !== e.y) { e.wasX = o.x; e.wasY = o.y; e.way = [e.x - o.x, e.y - o.y]; } else e.way = e.awake ? [now.x - e.x, now.y - e.y] : o.way;
  }
}
let painted = 0, steppedAt = 0, faces = [0, 1];
function scene(now) {
  const calm = still.matches, seconds = Math.min(0.1, (now - painted) / 1000);
  if (!calm && !from && now - painted < 30 && !country.unfinished) { again(); return; } // nobody walks, so half the pictures are enough
  painted = now;
  const part = calm ? 1 : Math.min(1, (now - steppedAt) / TICK); if (from && part >= 1) from = null;
  const on = walking(), me = on && { x: from ? from.x + (trip.x - from.x) * part : trip.x, y: from ? from.y + (trip.y - from.y) * part : trip.y };
  if (on) { view.x = me.x + 0.5; view.y = me.y + 0.5; }
  close = townsNear(view.x, view.y);
  const s = { at: [view.x, view.y], step: stepNow(), time: now / 1000, motion: !calm, seconds, first: country.base === null, light: daylight(dayNumber() * 1440 + 720), echoes: [], full: [], red: [] };
  Object.assign(s, crowd.draw(me, faces, seconds, now / 1000, !calm, Boolean(from)));
  const x0 = Math.floor(view.x / LAND), y0 = Math.floor(view.y / LAND), glow = [], animals = [], foes = [], borders = [];
  const gone = (a) => a.taken || trip?.finds.some((f) => f.x === a.x && f.y === a.y), all = view.zoom === 64 ? 1 : 0;
  for (let y = Math.max(0, Math.floor((view.y - 40) / LAND)); y <= Math.min(LANDS - 1, Math.floor((view.y + 40) / LAND)); y++) for (let x = Math.max(0, Math.floor((view.x - 40) / LAND)); x <= Math.min(LANDS - 1, Math.floor((view.x + 40) / LAND)); x++) {
    const n = y * LANDS + x, who = home(n), own = seen.lands.find((l) => l.number === n);
    if (own || (x === x0 && y === y0)) borders.push({ x: x * LAND, y: y * LAND, colour: own ? (own.held ? '#FF5A5A' : own.mine ? '#FFC857' : '#FFFFFF') : '#FFFFFF88', wide: own ? 3 : 1.5 });
    for (const h of who?.habitats || []) {
      const a = { x: x * LAND + h.x, y: y * LAND + h.y, taken: h.taken }; if (Math.max(Math.abs(a.x - view.x), Math.abs(a.y - view.y)) > 60) continue;
      for (const [cx, cy] of h.cells) { glow.push({ x: x * LAND + cx, y: y * LAND + cy, taken: h.taken }); s.full.push([x * LAND + cx, y * LAND + cy]); }
      if (h.kind === 0 && !gone(a)) animals.push({ ...a, art: seen.species[h.species].art, way: [0, 1] });
      else if (h.kind && !on) foes.push({ ...a, x: a.x + 0.5, y: a.y + 0.5, art: foe({ ...h, level: who.level }), way: [0, 1] });
    }
  }
  if (hind) animals.push({ ...hind, art: 'hind', way: [1, 0] });
  const nearby = (a) => Math.max(Math.abs(a.x - view.x), Math.abs(a.y - view.y)) < 70 + all * 40;
  const camps = [...seen.lands.filter(nearby).map((l) => ({ x: l.x, y: l.y, asleep: l.asleep, mine: l.mine, buildings: l.asleep ? [] : l.buildings, around: AROUND, some: l.number % 12 })), ...(trip?.camps || []).filter(nearby).map((c) => ({ x: c.x, y: c.y, mine: true, some: 3 }))];
  for (const c of camps) for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) s.full.push([c.x + x, c.y + y]);
  s.models = beside(seen, on ? trip : null, nearby, (x, y) => country.world && country.look(x, y)?.[0] === 8);
  for (const r of [...(s.rafts || []), ...(beached && on ? [beached] : [])]) s.models.push({ name: 'raft', make: WILD.raft, x: r.x, y: r.y, deep: 27 });
  for (const b of standing(seen, on ? trip : null)) { const { x, y } = stoneOf(b.span); for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) s.full.push([x + u, y + v]); }
  const lairs = later ? [] : seen.lairs.filter((l) => !l.asleep && nearby(l)); for (const l of lairs) for (let y = -6; y <= 3; y++) for (let x = -3; x <= 3; x++) s.full.push([l.x + x, l.y + y]);
  if (on) for (const e of trip.enemies) {
    foes.push({ ...slides(e, part), art: foe(e), big: e.kind === 4 });
    if (e.raised) for (let y = -e.reach; y <= e.reach; y++) for (let x = -e.reach; x <= e.reach; x++) s.red.push([e.x + x, e.y + y]); // where its blow falls
  } else for (const [i, l] of seen.lairs.entries()) if (lairs.includes(l)) foes.push({ x: l.x + 0.5, y: l.y + 1.5, art: BEASTS[i], big: true, hearts: 0, way: [0, 1] });
  if (on) haunt((_, x, y) => s.echoes.push({ x, y, look: Object.fromEntries(Object.keys(looks).map((k) => [k, 0])) }));
  if (on && struck > now) s.struck = trip.friend === 7 ? 2 : 1;
  if (on && !trip.raid) s.aim = aimed();
  const chartNow = atlas(); country.show({ key: [planet, tide(), close.map((t) => t.n), standing(seen, on ? trip : null).map((b) => b.age)].join(), deck, side: SIDE, land: LAND, piece: (x, y) => piece(x, y, 1), tide: tide(), towns: close, fog: (x, y) => (chartNow.known(Math.floor(x / FIELD), Math.floor(y / FIELD)) ? 2 : 0) }, Object.assign(s, { glow, animals, foes, borders, camps, lairs }));
  if (!calm || country.unfinished || (on && struck > now)) again();
}

function draw(now) {
  drawing = false;
  if (!seen || document.hidden) return;
  const ratio = devicePixelRatio || 1;
  const w = Math.round(map.clientWidth * ratio), h = Math.round(map.clientHeight * ratio);
  if (map.width !== w || map.height !== h) { map.width = w; map.height = h; }
  if (slant()) { country.fit(); return scene(now); }
  pen.setTransform(1, 0, 0, 1, 0, 0);
  let me = trip && { x: trip.x, y: trip.y };
  if (me && from) {
    const part = Math.min(1, (now - from.at) / TICK);
    me = { x: from.x + (trip.x - from.x) * part, y: from.y + (trip.y - from.y) * part };
    if (part < 1) again(); else from = null;
  }
  if (walking() && wide()) { view.x = me.x + 0.5; view.y = me.y + 0.5; }
  const size = Math.min(w, h) / view.zoom; // of one square
  const across = w / size, high = h / size;
  const left = view.x - across / 2, top = view.y - high / 2;
  const X = (x) => Math.round((x - left) * size), Y = (y) => Math.round((y - top) * size);
  pen.fillStyle = 'rgb(' + GROUND[0].map((c) => c * 0.78) + ')';
  pen.fillRect(0, 0, w, h);
  pen.imageSmoothingEnabled = true;
  if (view.zoom > SIDE) around(X, Y, size);
  const step = Math.max(1, Math.min(view.zoom, SIDE) / (Math.min(w, h) > 700 ? 1024 : 512)), // four or sixteen pieces to a screen, so that a map is as sharp as the screen
    span = LAND * step;
  for (let y = Math.max(0, Math.floor(top / span) * span); y < Math.min(SIDE, top + high); y += span) {
    for (let x = Math.max(0, Math.floor(left / span) * span); x < Math.min(SIDE, left + across); x += span) {
      const p = piece(x, y, step);
      if (p) pen.drawImage(p.picture, X(x), Y(y), X(x + span) - X(x), Y(y + span) - Y(y));
    }
  }
  if (size >= 4) { // near enough for the fine squares
    const until = performance.now() + 10;
    for (let y = Math.max(0, Math.floor(top / PATCH) * PATCH); y < Math.min(SIDE, top + high); y += PATCH) for (let x = Math.max(0, Math.floor(left / PATCH) * PATCH); x < Math.min(SIDE, left + across); x += PATCH) {
      const c = patch(x, y, view.zoom > 64, until);
      if (c) pen.drawImage(c, X(x), Y(y), X(x + PATCH) - X(x), Y(y + PATCH) - Y(y));
    }
  }
  if (size >= 9 * ratio) { // the squares themselves
    pen.fillStyle = '#00000012';
    for (let x = Math.ceil(left); x < left + across; x++) pen.fillRect(X(x), 0, ratio, h);
    for (let y = Math.ceil(top); y < top + high; y++) pen.fillRect(0, Y(y), w, ratio);
  }
  if (view.zoom <= 64) grow(left, top, across, high, X, Y, size);
  pen.imageSmoothingEnabled = view.zoom > 1024; pen.drawImage(fog().picture, X(0), Y(0), X(SIDE) - X(0), Y(SIDE) - Y(0)); pen.imageSmoothingEnabled = true;
  const box = (n, colour, thick) => {
    pen.strokeStyle = colour;
    pen.lineWidth = thick * ratio;
    const x = n % LANDS * LAND, y = Math.floor(n / LANDS) * LAND;
    pen.strokeRect(X(x), Y(y), LAND * size, LAND * size);
  };
  const stamp = (name, x, y, least, wide = 1.8) => { // a picture on a square, or bigger when the square is small
    const s = Math.max(size * wide, least * ratio);
    pen.drawImage(sharp(name, s), X(x + 0.5) - s / 2, Y(y + 0.5) - s / 2 - Math.max(0, s > least * ratio ? (s - size) / 2 : 0), s, s); // from close by, the feet stand on the square
  };
  const near = [];
  if (view.zoom <= 512) {
    for (let y = Math.max(0, Math.floor(top / LAND)); y < Math.min(LANDS, (top + high) / LAND); y++) {
      for (let x = Math.max(0, Math.floor(left / LAND)); x < Math.min(LANDS, (left + across) / LAND); x++) {
        const n = y * LANDS + x, who = home(n);
        pen.setLineDash([6 * ratio, 6 * ratio]);
        box(n, '#FFFFFF55', 1);
        pen.setLineDash([]);
        for (const one of who?.habitats || []) {
          pen.fillStyle = one.taken ? CYAN + '55' : CYAN + 'CC';
          for (const [cx, cy] of one.cells) if (size > 9) { // a glowing stone in the grass
            const a = X(x * LAND + cx), b = Y(y * LAND + cy), gap = size * 0.07, r = size * 0.24;
            pen.beginPath(); pen.roundRect(a + gap, b + gap, size - 2 * gap, size - 2 * gap, r); pen.fill();
            if (!one.taken) { pen.strokeStyle = '#D8FBFF'; pen.lineWidth = size * 0.07; pen.beginPath(); pen.roundRect(a + gap * 2.6, b + gap * 2.6, size - 5.2 * gap, size - 5.2 * gap, r * 0.8); pen.stroke(); }
          } else pen.fillRect(X(x * LAND + cx), Y(y * LAND + cy), Math.max(ratio, X(x * LAND + cx + 1) - X(x * LAND + cx)), Math.max(ratio, Y(y * LAND + cy + 1) - Y(y * LAND + cy)));
          near.push({ ...one, level: who.level, x: x * LAND + one.x, y: y * LAND + one.y });
        }
      }
    }
  }
  for (const l of seen.lands) {
    pen.fillStyle = l.mine ? '#FFC85744' : '#FFFFFF33';
    const x = l.number % LANDS * LAND, y = Math.floor(l.number / LANDS) * LAND;
    if (view.zoom > 512) pen.fillRect(X(x), Y(y), LAND * size, LAND * size);
    box(l.number, l.held ? '#FF5A5A' : l.mine ? '#FFC857' : '#FFFFFF', l.mine || l.prize ? 3 : 2);
  }
  if (view.zoom > SIDE) return;
  for (const b of new Set([...standing(seen, walking() ? trip : null), ...(present(seen) ? [present(seen)] : [])])) { // a brown line, or a dashed one where it still belongs
    const { x, y, long, east } = b.span, wide = Math.max(3 * size, 6 * ratio), most = Math.max(long * size, 16 * ratio), at = middleOf(b.span), a = X(at.x + 0.5), c = Y(at.y + 0.5);
    pen.lineWidth = wide; pen.strokeStyle = deck(x, y) ? '#C08A52' : '#FFC857'; pen.setLineDash(deck(x, y) ? [] : [5 * ratio, 4 * ratio]);
    pen.beginPath(); pen.moveTo(a - (east ? most / 2 : 0), c - (east ? 0 : most / 2)); pen.lineTo(a + (east ? most / 2 : 0), c + (east ? 0 : most / 2)); pen.stroke(); pen.setLineDash([]);
  }
  for (const g of seen.gates) stamp('gate', g.x, g.y, 26, 2.4);
  for (const l of seen.lands) if (l.mine || view.zoom <= 2048) stamp(l.asleep ? 'asleep' : 'camp', l.x, l.y, 20);
  if (view.zoom <= 512) for (const l of seen.lands) if (l.mine) l.buildings.forEach((size, i) => { if (size) stamp(BUILT[i], l.x + AROUND[i][0], l.y + AROUND[i][1], 14); });
  if (view.zoom <= 256) {
    const gone = (a) => a.taken || trip?.finds.some((f) => f.x === a.x && f.y === a.y);
    for (const a of near) {
      if (a.kind === 0 && !gone(a)) stamp(seen.species[a.species].art, a.x, a.y, 18);
      else if (a.kind && !walking()) stamp(foe(a), a.x, a.y, 18);
    }
  }
  if (!later) for (const [i, l] of seen.lairs.entries()) if (!l.asleep) stamp(walking() ? 'lair' : BEASTS[i], l.x, l.y - (walking() ? 1 : 0), 20, 3.6);
  if (hind) stamp('hind', hind.x, hind.y, 22);
  if (!trip) return;
  if (walking() && wide()) haunt(stamp);
  for (const c of trip.camps) stamp('camp', c.x, c.y, 18);
  if (wide()) for (const e of [...trip.enemies].sort((a, b) => a.y - b.y)) {
    if (e.raised) { pen.fillStyle = '#FF404066'; pen.fillRect(X(e.x - e.reach), Y(e.y - e.reach), size * (2 * e.reach + 1), size * (2 * e.reach + 1)); } // where its blow falls
    stamp(foe(e), e.x, e.y, e.kind === 4 ? 30 : 18, e.kind === 4 ? 3.4 : 1.8);
    if (e.kind === 4) for (let i = 0; i < e.hearts; i++) { pen.fillStyle = '#FF8080'; pen.fillRect(X(e.x + 0.5) + (i - e.hearts / 2) * 5 * ratio, Y(e.y + 1) - Math.max(size * 3.4, 30 * ratio) - 3 * ratio, 4 * ratio, 4 * ratio); }
  }
  if (walking() && struck > now) { pen.fillStyle = '#FFFFFF77'; const r = trip.friend === 7 ? 2 : 1; pen.fillRect(X(trip.x - r), Y(trip.y - r), size * (2 * r + 1), size * (2 * r + 1)); again(); }
  const to = walking() && wide() && !trip.raid && aimed();
  if (to && Math.hypot(to.x - me.x, to.y - me.y) * size > Math.min(w, h) * 0.4) { // the compass: an arrow around the player
    const turn = Math.atan2(to.y - me.y, to.x - me.x), far = Math.min(w, h) * 0.36;
    pen.save();
    pen.translate(X(me.x + 0.5) + Math.cos(turn) * far, Y(me.y + 0.5) + Math.sin(turn) * far);
    pen.rotate(turn);
    pen.beginPath();
    pen.moveTo(13 * ratio, 0); pen.lineTo(-9 * ratio, -10 * ratio); pen.lineTo(-4 * ratio, 0); pen.lineTo(-9 * ratio, 10 * ratio); pen.closePath();
    pen.fillStyle = '#FFC857'; pen.strokeStyle = '#24130A'; pen.lineWidth = 3 * ratio;
    pen.stroke(); pen.fill();
    pen.restore();
  }
  if (walking()) stamp('player', me.x, me.y, view.zoom > FARTHEST ? 30 : 24);
}
/** The parts of the planet around this one: those that ships have found, and open sea where nobody has been. */
const parts = () => { const here = sea.find((p) => p.id === planet); return here ? sea.filter((p) => p.of === here.of).map((p) => ({ ...p, x: p.east - here.east, y: p.south - here.south })) : []; };
const unseen = (all) => all.flatMap((p) => EDGES.map(([x, y]) => ({ x: p.x + x, y: p.y + y }))).filter((a, i, list) => !all.some((p) => p.x === a.x && p.y === a.y) && list.findIndex((b) => a.x === b.x && a.y === b.y) === i);
function around(X, Y, size) {
  const all = parts(), box = (p) => [X(p.x * SIDE), Y(p.y * SIDE), SIDE * size, SIDE * size], shown = ([x, y, s]) => x < map.width && y < map.height && x + s > 0 && y + s > 0;
  for (const p of all) if (p.id !== planet && shown(box(p))) pen.drawImage(globe(p), ...box(p));
  if (!endless) return;
  pen.save();
  pen.textAlign = 'center'; pen.textBaseline = 'middle';
  pen.font = '700 ' + SIDE * size * 0.24 + 'px sans-serif';
  for (const p of unseen(all)) {
    const [x, y, s] = box(p);
    if (!shown([x, y, s])) continue;
    pen.fillStyle = '#081B2E'; pen.fillRect(x, y, s, s);
    pen.fillStyle = '#9FC3E8'; pen.fillText('?', x + s / 2, y + s / 2);
  }
  pen.restore();
}
/** What was touched beyond the edges of this part. */
function beyond(x, y) {
  const all = parts(), at = (p) => p.x === x && p.y === y, known = all.find(at);
  if (known) return known.id === planet ? undefined : visit(known.id);
  const edge = EDGES.findIndex(([ex, ey]) => ex === x && ey === y);
  if (endless && unseen(all).some(at)) say('Nobody has been there yet.' + (edge >= 0 ? ' Sail past the ' + EDGES[edge][2] + ' edge, and you find what lies there.' : ''));
}
/** Echoes: trips that others handed in, walking again beside this one. They set out with the player's first step, so nobody misses them. */
let echoes = [];
let setOut = null; // the tick of that step, or null while the player stands at the start
let outset = [0, 0];
async function listen(start, afresh) {
  const mine = tripKey();
  echoes = [];
  setOut = afresh ? null : 0; // somebody who comes back is on the way already
  outset = [trip.x, trip.y];
  try {
    const got = await ask('realm/echoes?start=' + start + '&planet=' + planet + (walker() ? '&address=' + walker() : ''));
    if (mine !== tripKey() || !walking()) return;
    echoes = got.echoes;
    if (echoes.length && afresh) say(echoes.length === 1 ? 'An echo of an earlier trip sets out near here.' : `${echoes.length} echoes of earlier trips set out near here.`);
    again();
  } catch { /* the walk goes on without them */ }
}
function haunt(stamp) {
  if (setOut === null && (trip.x !== outset[0] || trip.y !== outset[1])) setOut = trip.tick;
  const time = setOut === null ? 0 : trip.tick - setOut;
  pen.globalAlpha = 0.45;
  for (const e of echoes) {
    if (time >= e.ticks) continue; // it went home
    let i = e.at || 0;
    while (i + 1 < e.path.length && e.path[i + 1][0] <= time) i++;
    e.at = i;
    stamp('player', e.path[i][1], e.path[i][2], 14);
  }
  pen.globalAlpha = 1;
}
/** What grows and lies on the ground, seen from close by. It is only to look at. */
function grow(left, top, across, high, X, Y, size) {
  for (let y = Math.max(0, Math.floor(top) - 1); y < Math.min(SIDE, top + high + 2); y++) for (let x = Math.max(0, Math.floor(left) - 1); x < Math.min(SIDE, left + across + 1); x++) {
    const p = piece(Math.floor(x / LAND) * LAND, Math.floor(y / LAND) * LAND, 1), one = p && grows(p.tiles[y % LAND * LAND + x % LAND], x, y);
    if (!one) continue;
    const s = measure(one, x, y) * size;
    pen.drawImage(sharp(one, s), X(x + 0.5) - s / 2, Y(y + 1) - s);
  }
}
let beached = null; // where the raft of this trip was left
let struck = 0; // until when a strike is shown

const BUILT = ['farm', 'workshop', 'wall', 'watchtower', 'shrine']; // pictures, in the chain's order
const AROUND = [[-4, 0], [4, 0], [0, 4], [3, -4], [-3, -4]]; // where they stand around the camp

// ---------- walking ----------

const keys = new Set(); // the directions held down
let push = null; // a direction from the pointer or the pad
let gathering = false;
let next = null; // an act that waits for the next tick
const TELLS = { ashore: 'You step ashore. The raft stays on the beach.', friend: 'The animal comes with you.', beaten: 'Beaten.', unguarded: 'No guard is left on this land.', slain: 'The monster is beaten. The labour counts once you are home.', wood: 'One more piece of wood.', stone: 'One more stone.', hurt: 'You were hit.', heart: 'A heart came back.', free: 'Your camp stands.', conquered: 'The camp is conquered. It counts once you are home.', fell: '', late: '' };

const DIRS = Object.fromEntries(Object.entries(WAYS).map(([to, n]) => [n, to.split(',').map(Number)]));
/** Where a direction on the screen leads. At a slant north lies to the upper right, and the view can be turned. */
const heads = ([x, y]) => (slant() ? headed(x, y, country.view.turn) : [x, y]);
let last = 0, onward = false, stuck = 0; // the last way walked, whether it goes on by itself, and for how long it has led nowhere
function way() {
  const at = [0, 0];
  for (const k of keys) { at[0] += NAMED[k][0]; at[1] += NAMED[k][1]; }
  const [x, y] = keys.size ? heads(at.map(Math.sign)) : push || [0, 0];
  const now = WAYS[x + ',' + y] || 0;
  if (now) last = now;
  return now || (onward ? last : 0);
}
/** Walks on without a held key, until it is pressed again, somebody comes, or the way is blocked. */
const middle = el('button', { type: 'button', textContent: '∞', title: 'Keep walking', ariaLabel: 'Keep walking', onclick: () => goOn(!onward) });
function goOn(yes, words = yes ? 'You keep walking. Press again to stop.' : 'You stop.') {
  if (yes && !last) { say('Walk a step first. Then you can keep walking that way.'); return; }
  if (yes || onward) say(words);
  onward = yes; stuck = 0;
  middle.setAttribute('aria-pressed', String(yes));
}
function watch(was, now) {
  if (!onward) return;
  stuck = now.x === was.x && now.y === was.y ? stuck + 1 : 0;
  if (now.over) goOn(false, '');
  else if (now.said?.includes('hurt') || now.enemies.some((e) => e.awake && Math.max(Math.abs(e.x - now.x), Math.abs(e.y - now.y)) <= 14)) goOn(false, 'You stop, because somebody has noticed you.');
  else if (stuck >= 4) goOn(false, 'You stop, because the way is blocked.');
}

let busy = false;
const idle = () => paused || !wide() || later || document.hidden || aside || page.busy || Boolean(document.querySelector('dialog[open]'));
const tick = async () => {
  if (!walking() || idle() || busy) return;
  let act = next ?? (gathering ? ACT.gather : way());
  if (DIRS[act]) act = steer(act);
  next = null;
  await play(act);
};
/** Nobody walks through the houses of a town. The chain would allow it, but this page does not. */
function steer(act) {
  const to = past(close, trip.x, trip.y, DIRS[act]);
  if (!to[0] && !to[1]) say('A house stands in the way.');
  faces = DIRS[act];
  return WAYS[to] || 0;
}
setInterval(tick, TICK);

async function play(act, added) {
  busy = true;
  try {
    const was = trip;
    const now = await ask('realm/do', { address: walker(), act, times: 1, added });
    if (was !== trip) return null;
    if (!still.matches && (now.x !== was.x || now.y !== was.y)) from = { x: was.x, y: was.y, at: performance.now() };
    steppedAt = performance.now();
    follow(was, now);
    if (was.afloat && !now.afloat) beached = { x: was.x + 0.5, y: was.y + 0.5 };
    trip = now; clearing();
    if (now.said?.includes('strike')) struck = performance.now() + 120;
    const words = (now.said || []).map((s) => TELLS[s]).filter(Boolean);
    if (now.why) { say(now.why[0].toUpperCase() + now.why.slice(1) + '.'); if (act === ACT.gather) gathering = false; } else if (words.length) say([...new Set(words)].join(' '));
    noted(was, now);
    watch(was, now);
    glance();
    status();
    crowd.step();
    again();
    if (now.said?.includes('beaten')) { // whoever stood near and is gone
      const far = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
      const gone = was.enemies.find((e) => far(e, now) <= 3 && !now.enemies.some((n) => n.kind === e.kind && far(n, e) <= 1));
      if (gone) did.foes.push(foe(gone));
    }
    if (now.over) ended();
    return now;
  } catch (e) {
    say(whyNot(e) + (e.away && page.me ? ' Your trip is kept. Then press “Go on”.' : ''));
    paused = true;
    status();
    return null;
  } finally { busy = false; }
}

let aside = false; // while a trip waits and the player looks at the rest of the page
const why0 = () => (paused ? 'Paused' : !wide() ? 'The trip waits while you look at the map' : later ? 'This is a later age. The trip waits' : '');

// ---------- what to do next, for the first trips ----------

const TIPS = 'dukat-world-tips';
const tips = () => localStorage.getItem(TIPS) !== 'off' && Number(seen.trips) < 3;
$('goal-off').onclick = () => { localStorage.setItem(TIPS, 'off'); status(); map.focus({ preventScroll: true }); };
const ARROWS = ['right', 'down and right', 'down', 'down and left', 'left', 'up and left', 'up', 'up and right'];
/** The nearest of some places: how to get there in words. */
function nearest(places) {
  const far = (p) => Math.max(Math.abs(p.x - trip.x), Math.abs(p.y - trip.y));
  const one = places.sort((a, b) => far(a) - far(b))[0];
  if (!one) return '';
  const [right, down] = slant() ? onScreen(one.x - trip.x, one.y - trip.y, country.view.turn) : [one.x - trip.x, one.y - trip.y];
  const turn = Math.round(Math.atan2(down, right) / (Math.PI / 4));
  return plural(far(one), 'square', 'squares') + ' ' + ARROWS[(turn + 8) % 8];
}
/** Whether the player stands on the land that this trip attacks. */
const attacking = () => trip.raid && !trip.conquered && trip.land === trip.raid.land;
/** The way of an attack. It is always shown, because nobody finds a rival's camp by chance. */
function march() {
  if (trip.conquered) return trip.safe ? 'The harvest is yours once you press “Go home”.' : 'Go home. The nearest safe place is ' + nearest(safe()) + '.';
  const camp = nearest([{ ...trip.raid }]);
  if (!attacking()) return 'Walk to the rival’s camp on ' + landName(trip.raid.land) + ', ' + camp + '.';
  if (!trip.guards) return trip.seize ? 'No defender is left. The camp is ' + camp + '.' : 'Press “Conquer”.';
  const men = trip.enemies.filter((e) => e.kind === 3);
  return men.length ? 'Beat the sworn guards. The nearest is ' + nearest(men) + '.' : 'Its camp is ' + camp + '.';
}
const fight = () => seen.beasts[lurking().beast].does + '. Stay out of the red field, and strike while it rests.';
function goal() {
  if (trip.afloat) { const where = nearest(shores()); return where ? 'Steer the raft to land. The nearest shore is ' + where + '.' : 'Steer the raft until you see land.'; }
  if (trip.near && !trip.taken) return seen.species[trip.near.species].name + ' is beside you. Press “Meet the animal”.';
  const x = Math.floor(trip.x / LAND), y = Math.floor(trip.y / LAND);
  if (!trip.finds.length && !trip.camps.length) {
    const free = [];
    for (let ly = Math.max(0, y - 1); ly <= Math.min(LANDS - 1, y + 1); ly++) for (let lx = Math.max(0, x - 1); lx <= Math.min(LANDS - 1, x + 1); lx++) {
      for (const h of home(ly * LANDS + lx)?.habitats || []) if (h.kind === 0 && !h.taken) free.push({ x: lx * LAND + h.x, y: ly * LAND + h.y });
    }
    const where = nearest(free);
    return where ? 'Find an animal. The nearest is ' + where + '.' : 'Walk on until you see a cyan shape that stands still.';
  }
  if (trip.camps.length) {
    const where = nearest(safe());
    return trip.safe ? 'All of this is yours once you press “Go home”.' : 'Go home. The nearest safe place is ' + where + '.';
  }
  const guards = trip.enemies.filter((e) => e.kind === 1 && Math.floor(e.x / LAND) === x && Math.floor(e.y / LAND) === y);
  if (trip.guards) return 'Beat the guards of this land' + (guards.length ? '. The nearest is ' + nearest(guards) : '') + '. Or go home with your animal.';
  if (!trip.camp) return 'This land is free. Press “Build a camp”.';
  return trip.camp[0].toUpperCase() + trip.camp.slice(1) + '.' + (trip.camp.startsWith('a camp takes') ? ' You have ' + trip.wood + ' and ' + trip.stone + '. Hold “Gather” in a forest, on rock or on sand.' : ' Try a land beside it, or go home.');
}

/** Dry squares around the raft, the first one in each of 16 directions, as far as the ground there is known already. */
function shores() {
  const found = [];
  for (let i = 0; i < 16; i++) for (let far = 4; far <= 400; far += 4) {
    const x = Math.round(trip.x + Math.cos(i * Math.PI / 8) * far), y = Math.round(trip.y + Math.sin(i * Math.PI / 8) * far);
    if (Math.min(x, y) < 0 || Math.max(x, y) >= SIDE) break;
    const p = pieces.get([planet, seen.nature, tide(), 1, Math.floor(x / LAND) * LAND, Math.floor(y / LAND) * LAND].join())?.value;
    if (p && p.tiles[y % LAND * LAND + x % LAND] > 1) { found.push({ x, y }); break; }
  }
  return found;
}

// ---------- the compass ----------

let aim = ''; // where it points: "lair" and a number, "hind", "camp" and a land, "home", or nothing
function aims() {
  return [['', 'Nowhere'], ...(hind ? [['hind', 'The deer with golden antlers']] : []), ...seen.lairs.flatMap((l, i) => (l.asleep ? [] : [['lair' + i, seen.beasts[i].name]])),
    ...(present(seen) ? [['bridge', 'The bridge of this age']] : []), ...seen.lands.filter((l) => l.mine && !l.asleep).map((l) => ['camp' + l.number, 'My camp on ' + landName(l.number)]), ['home', 'The nearest safe place']];
}
const safe = () => [...seen.gates, ...trip.camps, ...(trip.sealed && settled() && !settled().raft ? [settled()] : []), ...seen.lands.filter((l) => l.mine && l.number === did.from)];
/** The place the compass points to now, and its name. Once the player was there, it points home. */
function aimed() {
  if (aim.startsWith('lair') && trip.slain.includes(Number(aim.slice(4))) || aim === 'hind' && did.hind) aim = 'home';
  if (aim === 'home') return { words: 'Home', ...closest(safe()) };
  if (aim === 'hind' && hind) return { words: 'The deer with golden antlers', ...hind };
  if (aim === 'bridge' && present(seen)) return { words: 'The bridge', ...ashore() };
  if (aim.startsWith('lair')) return { words: seen.beasts[aim.slice(4)].name, ...seen.lairs[aim.slice(4)] };
  const camp = seen.lands.find((l) => 'camp' + l.number === aim);
  return camp ? { words: 'Your camp', x: camp.x, y: camp.y } : null;
}
/** The end of this age's bridge that is nearer to somebody who walks, or its first one. */
function ashore(at = trip) {
  const { x, y, long, east } = present(seen).span, other = east ? { x: x + long - 1, y } : { x, y: y + long - 1 }, far = (p) => Math.max(Math.abs(p.x - at.x), Math.abs(p.y - at.y));
  return at && far(other) < far({ x, y }) ? other : { x, y };
}
const closest = (places) => places.toSorted((a, b) => Math.max(Math.abs(a.x - trip.x), Math.abs(a.y - trip.y)) - Math.max(Math.abs(b.x - trip.x), Math.abs(b.y - trip.y)))[0];
/** Before a trip: chooses the start that is nearest to the compass's goal, and says how far it is. */
const TOO_FAR = 2600; // squares. A trip has 6,000 ticks for both ways
function plan(choose) {
  const to = $('aim').value, at = to === 'hind' ? hind : to === 'bridge' && present(seen) ? ashore(seen.gates[0]) : to.startsWith('lair') ? seen.lairs[to.slice(4)] : to.startsWith('camp') ? seen.lands.find((l) => 'camp' + l.number === to) : null;
  $('aim-words').hidden = !at;
  if (!at) return;
  const far = (s) => Math.max(Math.abs(s.x - at.x), Math.abs(s.y - at.y)), all = spots();
  const best = all.toSorted((a, b) => far(a) - far(b))[0];
  if (choose) { $('start').value = best.land; targets(); }
  const from = all.find((s) => s.land === Number($('start').value)) || best, n = far(from);
  $('aim-words').textContent = 'It is ' + plural(n, 'square', 'squares') + ' from there, if nothing is in the way' + (n > TOO_FAR ? '. That is too far for one trip.' + (best.land !== from.land ? ' ' + best.words + ' is nearer.' : '') : ', about ' + plural(Math.max(1, Math.round(n * TICK / 60000)), 'minute', 'minutes') + ' on foot.');
}
function pointTo(what) { $('aim').value = what; plan(true); }

function compass() {
  const to = aimed();
  return !to ? '' : Math.max(Math.abs(to.x - trip.x), Math.abs(to.y - trip.y)) < 3 ? to.words + ' is right here.' + (aim === 'home' ? ' Press “Go home”.' : '') : to.words + ' is ' + nearest([to]) + '.';
}

let told = 0;
/** Over the full picture a line goes away by itself, for the eye only. */
const say = (words) => { const n = $('news'); n.textContent = words; n.classList.remove('past'); clearTimeout(told); told = setTimeout(() => n.classList.add('past'), 6000); };

/** The monster close by and its hearts, in words. */
const lurking = () => trip.enemies.find((one) => one.kind === 4 && Math.max(Math.abs(one.x - trip.x), Math.abs(one.y - trip.y)) <= 40);
function lurks() {
  const e = lurking();
  return e ? seen.beasts[e.beast].name + ' · ' + plural(e.hearts, 'heart', 'hearts') + ' of ' + seen.beasts[e.beast].hearts : '';
}
function status() {
  const on = walking();
  $('hud').hidden = $('play').hidden = !on;
  $('sea').hidden = Boolean(on);
  $('sea').querySelector('.ahead').hidden = seen.age === seen.ages.length - 1;
  const next = !on || !wide() || later ? '' : trip.raid ? march() : lurking() ? fight() : compass() || (tips() ? goal() : '');
  $('goal-off').hidden = !on || Boolean(trip.raid || aim || lurking());
  $('goal').hidden = !next;
  if ($('goal-words').textContent !== next) $('goal-words').textContent = next;
  $('stage').classList.toggle('afoot', Boolean(on) && !aside);
  document.body.classList.toggle('walks', Boolean(on) && !aside);
  $('back-in').hidden = !on || !aside;
  $('set-out').hidden = Boolean(on) || !seen.reached;
  for (const id of ['north', 'left-turn', 'right-turn']) $(id).disabled = !slant();
  map.classList.toggle('walks', Boolean(on && wide()));
  const why = on ? why0() : '';
  $('paused').hidden = !why;
  $('paused').textContent = why;
  if (on) {
    const most = trip.most;
    $('hearts').textContent = '♥'.repeat(trip.hearts) + '♡'.repeat(Math.max(0, most - trip.hearts));
    $('hearts').setAttribute('aria-label', plural(trip.hearts, 'heart', 'hearts'));
    $('bag').textContent = 'Wood ' + trip.wood + ' · Stone ' + trip.stone + ' · Animals ' + trip.finds.length;
    const s = Math.ceil((trip.maxTicks - trip.tick) * TICK / 1000);
    $('left').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    $('under').textContent = landName(trip.land) + ' · ' + (lurks() || trip.raid?.land === trip.land ? lurks() || 'A rival’s camp · ' + (trip.guards ? plural(trip.guards, ...FOES.hoplite) + ' left' : 'No defenders') : LEVELS[trip.level] + ' · ' + (trip.guards ? plural(trip.guards, 'guard', 'guards') + ' left' : 'No guards')) + (trip.near ? ' · ' + seen.species[trip.near.species].name + ' beside you' + (trip.taken ? ', but it has an owner' : '') : '');
    ready('friend', trip.near && !trip.taken);
    $('camp-words').textContent = attacking() ? 'Conquer' : 'Build a camp';
    ready('camp', attacking() ? !trip.seize : !trip.camp);
    ready('home', trip.safe);
    $('pause').firstChild.textContent = paused ? 'Go on' : 'Pause';
  } else $('under').textContent = view.zoom > SIDE ? (parts()[0]?.joined ? 'You know ' + plural(parts().length, 'planet', 'planets') + ' on this map. A ship that sails past an edge comes to the next one.' : 'This planet has ' + plural(parts().length, 'part', 'parts') + ' so far.' + (endless ? ' A ship that sails past an edge finds the next one.' : ''))
    : view.zoom === SIDE ? (endless && !parts()[0]?.joined ? 'This part of the planet has ' : 'This is the whole planet: ') + count(SIDE) + ' × ' + count(SIDE) + ' squares.' + (!endless ? '' : parts()[0]?.joined ? ' Past every edge lies the next planet.' : ' It goes on past every edge.') : 'You see ' + count(view.zoom) + ' of ' + count(SIDE) + ' squares from side to side.';
  $('closer').disabled = view.zoom === ZOOMS[0];
  $('further').disabled = view.zoom === ZOOMS.at(-1);
}
const ready = (id, yes) => $(id).classList.toggle('ready', Boolean(yes));

function zoom(by, x = 0, y = 0) { // x and y, from the middle, stay where they are
  const to = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.indexOf(view.zoom) + by))];
  view.x = Math.max(0, Math.min(SIDE, view.x + x * (view.zoom - to)));
  view.y = Math.max(0, Math.min(SIDE, view.y + y * (view.zoom - to)));
  view.zoom = to;
  status();
  again();
}
$('closer').onclick = () => zoom(-1);
$('further').onclick = () => zoom(1);
let rolled = 0;
map.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (performance.now() - rolled < 180) return;
  rolled = performance.now();
  const short = Math.min(map.clientWidth, map.clientHeight);
  zoom(Math.sign(e.deltaY), (e.offsetX - map.clientWidth / 2) / short, (e.offsetY - map.clientHeight / 2) / short);
}, { passive: false });

const does = {
  strike: () => { next = ACT.strike; },
  friend: () => { if (trip.near) meet(); else say('No animal is close enough.'); },
  camp: () => { next = attacking() ? ACT.conquer : ACT.camp; },
  home: () => { next = ACT.home; },
  onward: () => goOn(!onward),
  near: () => crowd.near()?.does(),
  left: () => turn(-1), right: () => turn(1), north: () => turn(-country.view.turn),
  pause: () => { paused = !paused; if (!paused) say(''); status(); },
};
function turn(by) {
  if (!slant()) return;
  country.view.turn = (country.view.turn + by + 4) % 4;
  $('needle').dataset.turn = country.view.turn;
  if (by && walking()) say(country.view.turn ? 'North is ' + ARROWS[(Math.round(Math.atan2(...onScreen(0, -1, country.view.turn).reverse()) / (Math.PI / 4)) + 8) % 8] + ' now.' : 'North is at the upper right again.');
  status(); again();
}
$('north').onclick = () => turn(-country.view.turn); $('left-turn').onclick = () => turn(-1); $('right-turn').onclick = () => turn(1);
for (const [id, act] of Object.entries(does)) if ($(id)) $(id).onclick = () => { if (walking() && !document.querySelector('dialog[open]')) act(); };
$('gather').addEventListener('pointerdown', (e) => { gathering = true; $('gather').setPointerCapture(e.pointerId); });
for (const end of ['pointerup', 'pointercancel']) $('gather').addEventListener(end, () => { gathering = false; });
$('gather').addEventListener('click', (e) => { if (e.detail === 0) gathering = !gathering; }); // from the keyboard it goes on until pressed again

arrows($('stage').querySelector('.pad'), (to) => { push = to; }, (act) => { next = last = WAYS[heads(DIRS[act])]; }, middle);

addEventListener('keydown', (e) => {
  if (typing(e) || aside) return; // beside a walk that waits, the keys belong to the page
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === '+' || k === '=') return zoom(-1);
  if (k === '-') return zoom(1);
  if (NAMED[k]) {
    if (!walking() && document.activeElement !== map && k.startsWith('Arrow')) return; // the page scrolls
    e.preventDefault();
    if (walking() && wide()) keys.add(k);
    else { const [x, y] = heads(NAMED[k]); view.x += x * view.zoom / 12; view.y += y * view.zoom / 12; hold(); }
    return;
  }
  if (!walking() || e.repeat || document.querySelector('dialog[open]')) return;
  if ((k === ' ' || k === 'Enter') && e.target.tagName === 'BUTTON') return; // it presses that button
  if (k === 'g') gathering = true;
  const act = { Enter: 'near', q: 'left', x: 'right', n: 'north', ' ': 'strike', e: 'friend', c: 'camp', h: 'home', p: 'pause', r: 'onward' }[k];
  if (act) { e.preventDefault(); does[act](); }
});
addEventListener('keyup', (e) => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; keys.delete(k); if (k === 'g') gathering = false; });
addEventListener('blur', () => { keys.clear(); push = null; gathering = false; });

function hold() { view.x = Math.max(0, Math.min(SIDE, view.x)); view.y = Math.max(0, Math.min(SIDE, view.y)); again(); }
let drag = null;
const toward = (e) => {
  const dx = e.offsetX - map.clientWidth / 2, dy = e.offsetY - map.clientHeight / 2;
  if (slant()) { push = Math.hypot(dx, dy) < 12 ? null : headed(dx, dy * 2, country.view.turn); return; }
  const turn = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4;
  push = Math.hypot(dx, dy) < 12 ? null : [Math.round(Math.cos(turn)), Math.round(Math.sin(turn))];
};
map.addEventListener('pointerdown', (e) => {
  map.setPointerCapture(e.pointerId);
  drag = { x: e.offsetX, y: e.offsetY, vx: view.x, vy: view.y, moved: false, walks: walking() && wide() };
  if (drag.walks) toward(e);
});
map.addEventListener('pointermove', (e) => {
  if (!drag) return;
  if (drag.walks) return toward(e);
  const scale = view.zoom / Math.min(map.clientWidth, map.clientHeight);
  drag.moved ||= Math.hypot(e.offsetX - drag.x, e.offsetY - drag.y) > 6;
  if (slant()) {
    const k = devicePixelRatio > 2 ? 2 : devicePixelRatio, [ax, ay] = country.spot(drag.x * k, drag.y * k), [bx, by] = country.spot(e.offsetX * k, e.offsetY * k);
    if (drag.moved) { view.x += ax - bx; view.y += ay - by; drag.x = e.offsetX; drag.y = e.offsetY; hold(); }
    return;
  }
  view.x = drag.vx - (e.offsetX - drag.x) * scale;
  view.y = drag.vy - (e.offsetY - drag.y) * scale;
  hold();
});
map.addEventListener('pointerup', (e) => {
  if (drag && !drag.walks && !drag.moved && !walking()) { // a temple or an own camp close to the finger
    const scale = view.zoom / Math.min(map.clientWidth, map.clientHeight);
    const k = Math.min(2, devicePixelRatio), [x, y] = slant() ? country.spot(e.offsetX * k, e.offsetY * k) : [view.x + (e.offsetX - map.clientWidth / 2) * scale, view.y + (e.offsetY - map.clientHeight / 2) * scale];
    const spot = spots().map((s) => ({ ...s, far: Math.hypot(s.x - x, s.y - y) / scale })).sort((a, b) => a.far - b.far)[0];
    if (spot?.far < 26) { $('start').value = spot.land; targets(); plan(); say(spot.words + ' is where you begin.'); } else if (Math.min(x, y) >= 0 && Math.max(x, y) < SIDE) about(Math.floor(y / LAND) * LANDS + Math.floor(x / LAND)); else beyond(Math.floor(x / SIDE), Math.floor(y / SIDE));
  }
  drag = null; push = null;
});
map.addEventListener('pointercancel', () => { drag = null; push = null; });

let did = nothingYet(); // what this trip has done, for its egg and for Pip's tasks
const tripKey = () => [seen.chainId, planet, walker(), trip.number].join();
const gateOn = (n) => seen.gates.findIndex((g) => Math.floor(g.y / LAND) * LANDS + Math.floor(g.x / LAND) === n);
function noted(was, now) {
  const words = now.said || [], before = JSON.stringify(did);
  for (const k of ['wood', 'stone']) did[k] += words.filter((s) => s === k).length;
  did.hurt += words.filter((s) => s === 'hurt').length;
  Object.assign(did, { beaten: now.beaten, animals: now.finds.length, camps: now.camps.length });
  did.from ??= was.land;
  did.far = Math.max(did.far, Math.abs(now.land % LANDS - did.from % LANDS), Math.abs(Math.floor(now.land / LANDS) - Math.floor(did.from / LANDS)));
  if (now.land !== did.from && gateOn(now.land) >= 0 && !did.temples.includes(now.land)) did.temples.push(now.land);
  if (JSON.stringify(did) !== before) keepDeeds(tripKey(), did);
}
/** A shape of the Game of Life that the player comes close to lights its star. */
function glance() {
  if (!walking()) return;
  const close = (at, far) => Math.max(Math.abs(at.x - trip.x), Math.abs(at.y - trip.y)) <= far;
  if (hind && !did.hind && close(hind, 3)) {
    did.hind = true;
    keepDeeds(tripKey(), did);
    remember('hind,' + dayNumber() + ',' + planet, seen.name, 'You stood beside the deer with golden antlers near the temple of ' + seen.temples[hind.gate] + '. He looked at you and did not run.');
    say('The deer with golden antlers looks at you and does not run. This is a line in your story now.');
  }
  const lx = Math.floor(trip.x / LAND), ly = Math.floor(trip.y / LAND);
  for (const h of home(ly * LANDS + lx)?.habitats || []) {
    if (Math.max(Math.abs(lx * LAND + h.x - trip.x), Math.abs(ly * LAND + h.y - trip.y)) > 6) continue;
    if (riddle1 && trip.land === riddle1.land && h.kind === 0 && h.species === riddle1.species) solved();
    const star = light(h.cells, seen.name);
    if (star) { did.stars++; keepDeeds(tripKey(), did); }
    if (star) say(star.name ? 'A new star in your sky: ' + star.name + '.' : 'A shape without a name. A new star joins the river of milk in your sky.');
  }
}

// ---------- today: Pip's tasks, the deer with golden antlers, Svetovit ----------

let hind = null, riddle1 = null; // riddle1 is Svetovit's. "riddle" is an animal's
const place = (n) => ask('realm/land?' + whole() + '&number=' + n + '&tide=' + seen.tide);
const mineHere = () => [seen.chainId, planet, page.me.address].join();
let asked = '';
/** Looks up the hind and the riddle, when the hour, the planet or the player has changed. */
async function today() {
  $('today').hidden = Boolean(walking());
  tasks();
  const now = [hourNumber(), planet, seen.tide, page.me?.address, page.me && riddles(mineHere())].join();
  if (asked === now || walking()) return; // a trip keeps the hour in which it began
  asked = now;
  hind = riddle1 = null;
  $('hind').hidden = $('oracle').hidden = true;
  try {
    const h = await hindAt(seen, place);
    if (asked !== now) return;
    hind = h;
    $('hind').hidden = !h;
    if (h) $('hind-words').textContent = 'He grazes near the temple of ' + seen.temples[h.gate] + ' now, on ' + landName(h.land) + '. Within the next hour he moves on. Everybody sees him in the same place.';
    again();
    const r = page.me && await riddleOf(seen, page.me.address, riddles(mineHere()), place);
    if (asked !== now) return;
    riddle1 = r;
    $('oracle').hidden = !r;
    if (r) $('riddle-words').textContent = r.words;
  } catch { if (asked === now) asked = ''; } // the next look at the chain tries again
}
function tasks() {
  const done = tasksDone();
  replace($('tasks'), openTasks().map((t) => el('li', { className: done.includes(t.day) ? 'done' : '' }, el('b', { textContent: t.words }),
    el('span', { textContent: done.includes(t.day) ? 'Done' : t.left === 7 ? 'New today' : t.left === 1 ? 'Last day' : 'Open for ' + t.left + ' days' }))));
}
const small = (words) => words[0].toLowerCase() + words.slice(1);
function solved() {
  const n = riddle1.number;
  riddle1 = null;
  did.riddle = true;
  keepDeeds(tripKey(), did);
  solve(mineHere());
  const verse = VERSES[n - 1];
  remember('riddle,' + seen.chainId + ',' + planet + ',' + n, seen.name, 'You solved riddle ' + n + ' of Svetovit.' + (verse ? ' “' + verse + '”' : ''));
  tell('You found it', verse ? 'Svetovit tells verse ' + n + ' of the old story: “' + verse + '”' : 'The old story is told, and Svetovit smiles. There is always another riddle.');
}
$('hind-show').onclick = () => { pointTo('hind'); goTo(hind, 512); };

// ---------- the patron and the twelve labours ----------

/** The great monster of a land, or nothing. */
const beastOn = (n) => { const i = seen.lairs.findIndex((l) => l.land === n && !l.asleep); return i < 0 ? null : seen.beasts[i]; };
/** Which labours are new since "had", in words. */
const titled = (had) => { const all = seen.labours.filter((l, i) => seen.did[i] && !had[i]); return all.length ? ' Labour done: ' + all.map((l) => l.name + '. You are now called “' + l.title + '”.').join(' ') : ''; };
function gods() {
  const god = seen.patrons[seen.patron - 1];
  $('patron').hidden = !god;
  if (god) hears();
  $('choose').hidden = !seen.swears;
  $('choose-words').textContent = god ? 'A new age has begun. ' + god.god + ' stays with you, unless you choose another god for this age.' : 'Choose one god. The gift is small, and the choice holds until the next age of this planet.';
  $('gods-shut').hidden = Boolean(god) || Number(seen.trips) > 0;
  if (!$('gods').children.length) $('gods').append(...SIDES.map(([side, about, all]) => { // three groups, so that nobody has to compare eight at once
    const group = el('div', { role: 'group', ariaLabel: side }, el('h3', { textContent: side }), el('p', { className: 'quiet small', textContent: about }));
    group.append(...all.filter((i) => seen.patrons[i]).map((i) => el('label', {}, el('input', { type: 'radio', name: 'god', value: i + 1, required: true }), el('span', {}, el('b', { textContent: seen.patrons[i].god }), el('small', { textContent: seen.patrons[i].gift }))))); return group;
  }));
  const done = seen.did.filter(Boolean).length;
  $('labours-count').textContent = done === seen.labours.length ? 'All twelve are done. Even Lomidrevo needed three brothers and a good deal of milk.' : done + ' of ' + seen.labours.length + ' done on this planet.';
  replace2($('labours'), JSON.stringify([planet, seen.did, seen.lairs]), () => seen.labours.map((l, i) => {
    const lair = l.beast && seen.lairs[l.beast - 1];
    return el('li', { className: seen.did[i] ? 'done' : '' }, el('div', {}, el('b', { textContent: l.name }), el('p', { className: 'quiet', textContent: seen.did[i] ? 'Done. Your title: ' + l.title + '.' : l.deed + '.' + (l.beast && !lair ? ' It has no lair on this planet.' : lair?.asleep ? ' The sea has taken its lair.' : '') })),
      lair && !lair.asleep ? Object.assign(button('Show its lair', () => { pointTo('lair' + (l.beast - 1)); goTo(lair, 512); }), { ariaLabel: 'Show the lair: ' + seen.beasts[l.beast - 1].name }) : null);
  }));
}
sends($('choose'), (f) => { const god = seen.patrons[f.god - 1]; return [{ do: 'patron', planet, god: Number(f.god) }, (result, fee) => { keepTalk(mineHere(), newTalk()); tell(god.god + ' watches over you', god.gift + ', on every trip on this planet. ' + landed(result, fee)); }]; });
/** The god of this planet, as patron.js knows them. The chain keeps only which one it is. */
const patronHere = () => GODS[seen.patron - 1];
const seedHere = () => seen.seed + ',' + mineHere();
/** Where a god may point to: a lair whose labour is not done, or the hind. */
const secrets = () => [...seen.lairs.flatMap((l, i) => (l.asleep || seen.did[seen.labours.findIndex((one) => one.beast === i + 1)] ? [] : [{ id: 'lair' + i, words: 'the lair of the ' + seen.beasts[i].name }])),
  ...(hind ? [{ id: 'hind', words: 'where the deer with golden antlers grazes now' }] : [])];
let thinks = ''; // whose words are being looked for
/** Shows what the god says, and lets them speak if something has happened. */
function hears() {
  const god = patronHere(), key = mineHere(), s = firstMeeting(talk(key) || newTalk()), n = s.now;
  replace2($('god-face'), god.name, () => [portrait(god.art, '#7CAC58')]);
  $('god-name').textContent = god.name + ' is ' + feeling(s.trust);
  $('god-gift').textContent = 'Your patron on this planet. ' + seen.patrons[seen.patron - 1].gift + '.';
  $('god-said').textContent = n ? n.words : god.name + ' looks up …';
  $('god-end').hidden = !n?.end;
  $('god-end').textContent = n?.end ? 'You: “' + n.say + '.” ' + god.name + ': “' + n.end + '”' : '';
  const wish = n?.wish && !n.said ? n.wish : s.wish?.id;
  $('god-wish').hidden = !wish;
  if (wish) $('god-wish').replaceChildren(el('b', { textContent: n?.wish && !n.said ? 'The favour: ' : 'Your promise: ' }), WISHES[wish][0] + '. There is no hurry.');
  $('god-whose').hidden = !n?.own;
  $('god-whose').textContent = 'These words come from the language model on this computer. They can be wrong. What counts is written by the game.';
  const can = answers(s);
  $('god-acts').hidden = !can.length;
  replace2($('god-acts'), JSON.stringify([key, s.met, can]), () => can.map((a) => button(a.say, () => {
    const now = reply(talk(key), a.id, god);
    keepTalk(key, now);
    if (now.now.said === 'show') { pointTo(now.now.aim); const to = now.now.aim === 'hind' ? hind : seen.lairs[now.now.aim.slice(4)]; if (to) return void (gods(), steps(), goTo(to, 512)); }
    gods();
    steps();
    $('god-name').tabIndex = -1;
    $('god-name').focus({ preventScroll: true });
  })));
  if (s.waits && !walking() && thinks !== key) speaks(s, god, key);
}
/** The model picks a move and finds the words. If it can't, the fixed rule does. Either way the choice is kept. */
async function speaks(s, god, key) {
  thinks = key;
  const moves = movesOf(s, god, secrets(), seedHere());
  let said = {};
  try { said = await ask('realm/scene', question(s, god, moves)); } catch { /* the fixed rule picks */ }
  const now = firstMeeting(talk(key) || newTalk());
  thinks = '';
  if (now.waits?.id === s.waits.id) { // no other trip has ended in the meantime
    const line = chapter(s, god), next = speak(now, moves.find((m) => m.id === said.move) || pick(s, moves, seedHere()), said.words);
    keepTalk(key, next);
    if (line) remember(['god', seen.chainId, planet, s.waits.id, 'kept'].join(), seen.name, line);
    if (next.now.tale) remember(['god', seen.chainId, planet, s.waits.id].join(), seen.name, chapter(next, god));
  }
  if (page.me && mineHere() === key) { gods(); steps(); }
}
/** Moves the map to a place. */
function goTo(at, zoom) { view = { x: at.x, y: at.y, zoom }; status(); again(); map.focus({ preventScroll: true }); $('stage').scrollIntoView({ block: 'start', behavior: 'instant' }); }

const SKIES = { clear: 'a clear sky', sun: 'sun', cloud: 'clouds', mist: 'mist', rain: 'rain', storm: 'a storm', snow: 'snow', frost: 'frost' };
/** The weather over a land of the first planet. It changes nothing in the game, so without it the page says nothing. */
async function skyOver(n) {
  if (planet !== 0 || walking()) return '';
  try {
    const w = await ask('realm/weather?number=' + n);
    return w.days ? ' In ' + w.season + ' here: ' + SKIES[w.days[0]] + ' today, ' + SKIES[w.days[1]] + ' tomorrow.' : '';
  } catch { return ''; }
}
/** Tells about a land that was touched on the map. */
async function about(n) {
  try {
    const [l, sky] = await Promise.all([ask('realm/land?' + whole() + '&number=' + n + '&tide=' + tide()), skyOver(n)]);
    const guards = l.habitats.filter((h) => h.kind === 1).length, animals = l.habitats.filter((h) => h.kind === 0 && !h.taken).length;
    const has = seen.lands.find((o) => o.number === n), gate = seen.gates.findIndex((g) => Math.floor(g.y / LAND) * LANDS + Math.floor(g.x / LAND) === n);
    say(landName(n) + '. ' + (gate >= 0 ? 'The temple of ' + seen.temples[gate] + ' stands here, so it belongs to everyone.' : beastOn(n) ? 'Here is the lair: ' + beastOn(n).name + '. ' + beastOn(n).does + '. ' + beastOn(n).myth + '. Nobody can own this land.' : has ? (n === seen.first ? 'It grew in the Game of Life and is the first land of this planet. ' : '') + (has.mine ? 'It is yours.' : 'It has an owner.') + ' ' + defence(has) + truce(has) : l.ownable ? 'Nobody owns it. ' + plural(guards, ...FOES[KIN[l.level]]) + ' on guard. Each day it would give ' + goods(l.daily) + '.' : 'It is mostly water, so nobody can own it.')
      + (animals ? ' ' + plural(animals, 'animal lives', 'animals live') + ' here.' : '') + bridge.about(n) + sky);
  } catch (e) { say(whyNot(e)); }
}

// ---------- an animal and its missing squares ----------

const SIZE = 12;
const board = Array.from({ length: SIZE * SIZE }, (_, i) => {
  const b = el('button', { type: 'button', tabIndex: i ? -1 : 0, onclick: () => put(i) });
  b.addEventListener('keydown', (e) => {
    const to = NAMED[e.key];
    if (!to) return;
    e.preventDefault();
    const x = i % SIZE + to[0], y = Math.floor(i / SIZE) + to[1];
    if (Math.min(x, y) < 0 || Math.max(x, y) >= SIZE) return;
    b.tabIndex = -1;
    board[y * SIZE + x].tabIndex = 0;
    board[y * SIZE + x].focus();
  });
  return b;
});
$('puzzle-board').append(...board);
let riddle = null; // { cells, missing, added }

function show12(cells, marks) {
  board.forEach((b, i) => {
    b.className = marks ? (riddle.cells.has(i) ? 'given' : riddle.added.has(i) ? 'added' : '') : cells.has(i) ? 'lives' : '';
    b.setAttribute('aria-label', 'Row ' + (Math.floor(i / SIZE) + 1) + ', column ' + (i % SIZE + 1) + (cells.has(i) ? ', alive' : ''));
    b.setAttribute('aria-pressed', String(cells.has(i)));
  });
}
function put(i) {
  if (!riddle || riddle.runs || riddle.cells.has(i)) return;
  if (!riddle.added.delete(i)) {
    if (riddle.added.size >= riddle.missing) riddle.added.delete(riddle.added.values().next().value); // the oldest moves
    riddle.added.add(i);
  }
  show12(new Set([...riddle.cells, ...riddle.added]), true);
  $('puzzle-news').textContent = plural(riddle.missing - riddle.added.size, 'square', 'squares') + ' left to put back.';
}
async function meet() {
  try {
    const p = await ask('realm/puzzle?address=' + walker());
    const s = seen.species[p.species];
    pose(p, 'Help the ' + s.name.toLowerCase(), 'Its home lost ' + plural(p.missing, 'square', 'squares') + '. Put ' + (p.missing === 1 ? 'it' : 'them') + ' back, and the Game of Life has to settle into its shape. You can try as often as you like.');
  } catch (e) { say(whyNot(e)); }
}
/** Shows a shape with missing squares. `give` hands the answer in, if it is not an animal's. */
function pose(p, title, words, give = (added) => play(ACT.befriend, added)) {
  riddle = { cells: new Set(p.cells.map(([x, y]) => y * SIZE + x)), missing: p.missing, added: new Set(), steps: p.steps, runs: false, give };
  $('puzzle-title').textContent = title;
  $('puzzle-words').textContent = words;
  $('puzzle-news').textContent = plural(p.missing, 'square', 'squares') + ' left to put back.';
  const rows = p.target.split('/'), n = Math.max(rows.length, ...rows.map((r) => r.length)) + 2, ctx = $('target').getContext('2d');
  ctx.clearRect(0, 0, 96, 96);
  ctx.fillStyle = CYAN;
  rows.forEach((row, y) => [...row].forEach((c, x) => { if (c === 'o') ctx.fillRect((x + 1) * 96 / n + 1, (y + 1) * 96 / n + 1, 96 / n - 2, 96 / n - 2); }));
  show12(riddle.cells, true);
  $('puzzle').showModal();
}
function live(cells) {
  const near = new Map();
  for (const i of cells) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = i % SIZE + dx, y = Math.floor(i / SIZE) + dy;
    if ((dx || dy) && x >= 0 && y >= 0 && x < SIZE && y < SIZE) near.set(y * SIZE + x, (near.get(y * SIZE + x) || 0) + 1);
  }
  return new Set([...near].filter(([i, n]) => n === 3 || (n === 2 && cells.has(i))).map(([i]) => i));
}
$('puzzle-try').onclick = async () => {
  if (riddle.runs) return;
  const mine = riddle;
  mine.runs = true;
  $('puzzle-try').disabled = true;
  $('puzzle-news').textContent = 'Life goes on …';
  let cells = new Set([...mine.cells, ...mine.added]);
  for (let t = 0; t < mine.steps && $('puzzle').open; t++) {
    show12(cells);
    await new Promise((r) => setTimeout(r, still.matches ? 0 : 130));
    cells = live(cells);
  }
  show12(cells);
  while (busy) await new Promise((r) => setTimeout(r, 20));
  const now = $('puzzle').open ? await mine.give([...mine.added].map((i) => [i % SIZE, Math.floor(i / SIZE)])) : null;
  $('puzzle-try').disabled = false;
  mine.runs = false;
  if (now && !now.why) { $('puzzle').close(); map.focus(); return; }
  if (!$('puzzle').open) return;
  $('puzzle-news').textContent = now?.why ? now.why[0].toUpperCase() + now.why.slice(1) + '. Try other squares.' : $('news').textContent;
  setTimeout(() => { if (riddle === mine && !mine.runs) show12(new Set([...mine.cells, ...mine.added]), true); }, 900);
};

// ---------- the end of a trip ----------

/** An amount in DUKT, in groše too: one is a hundredth. */
const inGros = (dukt) => { const n = Math.round(parseFloat(number(dukt)) * 100); return `${plural(n, 'groš', 'groše')} (${nice(dukt)}\u00a0DUKT)`; };
/** What handing in a trip costs: its animals, and its new camps at the next prices. */
function bill(t) {
  const camps = t.camps.filter((c) => !c.own).length, prices = [...t.finds.map(() => seen.mintFee), ...(seen.campFees || []).slice(0, camps)];
  return String(Math.round(prices.reduce((n, p) => n + parseFloat(number(p)), 0) * 1e6) / 1e6);
}
const worth = () => trip && trip.over && (trip.finds.length || trip.camps.length || trip.conquered || trip.slain.length || trip.friend >= 0 && !trip.fell);

function ended() {
  say('');
  const t = trip;
  const done = t.fell ? [] : openTasks().filter((one) => !tasksDone().includes(one.day) && isDone(one, did));
  for (const one of done) { finish(one.day); remember('task,' + one.day, seen.name, 'You did a task for Pip: ' + small(one.words) + '.'); }
  $('end-tasks').hidden = !done.length;
  $('end-tasks').textContent = 'Pip is glad. Done: ' + new Intl.ListFormat('en-GB').format(done.map((one) => small(one.words))) + '.';
  did.foes.sort((a, b) => BEASTS.includes(b) - BEASTS.includes(a)); // the monster comes first on the egg
  if (t.beaten || t.finds.length || t.camps.length || did.hind) keepVase(tripKey(), { planet: seen.name, home: !t.fell, beaten: t.beaten, hind: did.hind, foes: did.foes.slice(0, 2), animals: t.finds.map((f) => seen.species[f.species].art), camps: t.camps.length, won: Boolean(t.conquered) });
  if (page.me && seen.patron) keepTalk(mineHere(), afterTrip(firstMeeting(talk(mineHere()) || newTalk()), { fell: t.fell, did, conquered: Boolean(t.conquered), beasts: t.slain.map((i) => seen.beasts[i].name), animals: t.finds.map((f) => seen.species[f.species].name) }));
  $('end-title').textContent = !t.fell ? 'You are home' : t.hearts > 0 ? 'Your time is over' : 'You fell';
  $('end-words').textContent = (t.fell ? (t.finds.length > 1 ? 'Two animals found the way home, and the rest of this trip is lost. ' : t.finds.length ? 'One animal found the way home, and the rest of this trip is lost. ' : 'What this trip found is lost. ') + 'All that you had before is safe. ' : '') + (t.beaten ? 'You beat ' + plural(t.beaten, 'enemy', 'enemies') + '.' : t.fell ? '' : 'It was a quiet walk.');
  $('end-finds').replaceChildren(...t.finds.map((f) => el('li', {}, portrait(seen.species[f.species].art, CYAN), el('span', { textContent: seen.species[f.species].name + ' from ' + landName(f.land) }))),
    ...t.camps.map((c) => el('li', {}, portrait('camp', '#7CAC58'), el('span', { textContent: landName(c.land) + (c.own ? ': its camp is built again' : '') }))),
    ...t.slain.map((i) => el('li', {}, portrait(BEASTS[i], '#7CAC58'), el('span', { textContent: seen.beasts[i].name + ', beaten in its lair' }))),
    ...(t.conquered ? [el('li', {}, portrait('hoplite', '#7CAC58'), el('span', { textContent: 'The harvest of ' + landName(t.raid.land) + ' for a week' }))] : []));
  const cart = t.fell ? null : sendCart(tripKey(), t.wood, t.stone);
  $('end-cart').hidden = !cart;
  $('end-cart').textContent = cart ? 'What is left of your wood and stone goes to your city: ' + [cart.timber && cart.timber + ' timber', cart.stone && cart.stone + ' stone'].filter(Boolean).join(' and ') + ' to practise with. One cart is unloaded there each city day.' : '';
  const pays = page.me && worth();
  $('end-cost').textContent = !page.me ? 'This was a walk to try it out. With a wallet you hand in what you bring home, and it is yours.' : !pays ? 'There is nothing to hand in, so it costs nothing.'
    : t.new ? 'The chain plays your trip again and makes ' + plural(t.new, 'NFT', 'NFTs') + ' for ' + inGros(bill(t)) + '. Half is burned, and half goes to Pip’s purse. The network’s fee comes on top. If somebody was quicker, you get and pay for what is left.'
      : t.conquered ? 'The chain plays your attack again. It counts if it comes in before your hour is over. It costs the network’s fee.'
      : t.slain.length ? 'The chain plays your fight again and writes the labour down. It costs the network’s fee.'
      : 'Handing it in writes the trip into the story of what you own. It costs the network’s fee.';
  $('end-acts').classList.toggle('one', !pays);
  $('end-acts').querySelector('.go').hidden = !pays;
  $('end-acts').querySelector('.cancel').textContent = pays ? 'Later' : 'Done';
  $('end').querySelector('.wrong').hidden = true;
  crowd.home(t.fell);
  $('end').showModal();
  $('end-title').focus();
  show();
}
sends($('end').querySelector('form'), () => { const t = trip, had = seen.did; return [{ do: 'trip' }, (result, fee) => {
  if (result.conquered) return tell('Conquered: ' + landName(t.raid.land), 'Its harvest is yours for a week, and your stake is back.' + titled(had) + ' ' + landed(result, fee));
  const got = [result.lands && plural(result.lands, 'land', 'lands'), result.animals && plural(result.animals, 'animal', 'animals')].filter(Boolean).join(' and ');
  tell(got ? 'Yours now: ' + got : 'It is written down', (result.moved ? 'Your camp stands again. ' : '') + (result.late ? 'Somebody was quicker with ' + plural(result.late, 'thing', 'things') + '. ' : '') + (t.conquered ? 'The attack does not count, because the hour was over or the sea has taken the camp. ' : '') + (titled(had) + ' ').trimStart() + landed(result, fee));
}]; });

$('begin').onsubmit = async (e) => {
  e.preventDefault();
  const wrong = $('begin').querySelector('.wrong');
  wrong.hidden = true;
  try {
    trip = await ask('realm/begin', { guest: !page.me, planet, address: walker(), start: Math.max(0, Number($('start').value)), sealed: Number($('start').value) === SEALED, friend: Number($('along').value), attack: $('attacks').hidden ? 0 : Number($('attack').value) });
    later = 0; $('when').value = '0'; beached = null;
    did = nothingYet();
    keepDeeds(tripKey(), did);
    paused = false; from = null; aside = false; faces = [0, 1]; crowd.reset();
    aim = $('aim').value; last = 0; onward = false; middle.setAttribute('aria-pressed', 'false');
    view = { x: trip.x, y: trip.y, zoom: 32 };
    listen(trip.start, true);
    say(trip.afloat ? 'You drift on a raft. Steer it to land.' : trip.sealed ? 'Here you are. Nobody else knows where.' : seen.gates.some((g) => Math.floor(g.y / LAND) * LANDS + Math.floor(g.x / LAND) === Number($('start').value)) ? 'You leave the temple.' : 'You leave your camp.');
    show();
    map.focus({ preventScroll: true });
    crowd.begins();
  } catch (error) { wrong.textContent = whyNot(error); wrong.hidden = false; }
};

// ---------- the page ----------

let looked = false; // the page opens on the first town, not on a map
const LEFT = 'dukat-world-left';
/** Whether the player comes straight back from the own city. Then the walk goes on at once. */
function returns() { try { const was = sessionStorage.getItem(LEFT); sessionStorage.removeItem(LEFT); return was === tripKey(); } catch { return false; } }
const bridge = bridging({ seen: () => seen, trip: () => trip, planet: () => planet, walker, member: () => page.me, goods, landName, days: (s) => days(s), say: (words) => say(words), pose, show: (at) => { pointTo('bridge'); goTo(at, 256); } });
const crowd = company({
  near: () => bridge.near(),
  seen: () => seen, trip: () => trip, planet: () => planet, towns: () => close, say, changed: () => { crowd.step(); again(); }, focus: () => map.focus({ preventScroll: true }),
  leave: () => { try { sessionStorage.setItem(LEFT, tripKey()); } catch { /* then the trip waits */ } location.href = 'city.html#walk'; },
  facts: () => { const mine = seen?.lands.filter((l) => l.mine) || []; return { lands: mine.length, built: mine.reduce((n, l) => n + l.buildings.filter(Boolean).length, 0), won: seen?.animals.length || 0, riddles: page.me && seen ? riddles(mineHere()) : 0, sailed: seen?.did?.[9] ? 1 : 0 }; },
});
/** Leaves the walk for the rest of the page, and goes back into it. */
$('to-page').onclick = () => { $('menu-box').close(); if (walking()) { aside = paused = true; crowd.hush(); status(); if ($('jumps').hidden) scrollTo(0, 0); else $('jumps').scrollIntoView(); } again(); };
$('back-in').onclick = () => { aside = paused = false; status(); again(); map.focus({ preventScroll: true }); };
$('menu').onclick = () => { $('to-page').textContent = walking() && !aside ? 'Lands, animals and labours' : 'Back to the world'; $('menu-box').showModal(); };
// After a box is closed the keys walk again, instead of opening it once more.
for (const box of document.querySelectorAll('dialog')) box.addEventListener('close', () => { if (walking() && !aside && !document.querySelector('dialog[open]')) map.focus({ preventScroll: true }); });
let setting = false; // two quick presses are one
const setsOut = $('set-out').onclick = async () => {
  if (setting) return;
  setting = true;
  if ((walker() || await goes()) && !walking() && !$('begin').hidden) $('begin').requestSubmit();
  setTimeout(() => { setting = false; }, 1200);
};
/** The place where chance has set this wallet down, once it is drawn and as long as no trip from there was handed in. */
const settled = () => seen?.setOut?.place;
const SEALED = -1; // stands for that place in the list of starts
const spots = () => [...(settled() && seen.setOut.unseen?.walks !== 0 ? [{ x: settled().x, y: settled().y, land: SEALED, words: settled().raft ? 'Where chance set you down: on a raft' : 'Where chance set you down' }] : []), ...seen.gates.map((g, i) => ({ x: g.x, y: g.y, land: Math.floor(g.y / LAND) * LANDS + Math.floor(g.x / LAND), words: 'Temple of ' + seen.temples[i] })),
  ...seen.lands.filter((l) => l.mine && !l.wet).map((l) => ({ x: l.x, y: l.y, land: l.number, words: 'My camp on ' + landName(l.number) }))];

function options(select, all) {
  const was = select.value, key = JSON.stringify(all);
  if (select.dataset.key === key) return;
  select.dataset.key = key;
  select.replaceChildren(...all.map(([value, words]) => el('option', { value, textContent: words })));
  if (all.some(([v]) => String(v) === was)) select.value = was;
}

function give(what, intent) {
  given = intent;
  const form = $('give').querySelector('form');
  form.reset();
  form.querySelector('.wrong').hidden = true;
  $('give-title').textContent = 'Give ' + what + ' away';
  $('give').showModal();
}
sends($('give').querySelector('form'), (f) => [{ ...given, to: f.to }, 'Given']);

function nft(picture, back, title, lines, ...acts) {
  return el('li', { className: 'block nft' }, portrait(picture, back), el('div', {}, el('h3', { textContent: title }), ...lines.map((words) => el('p', { className: 'quiet', textContent: words }))), el('div', { className: 'acts' }, ...acts));
}
/** Who defends a camp, in words. */
function defence(l) {
  if (l.asleep) return 'Its camp sleeps under water.';
  const from = [seen.watch + ' of the watch', l.hoplites && l.hoplites + ' drilled', l.helpers && plural(l.helpers, 'from a neighbour', 'from neighbours')].filter(Boolean);
  return plural(l.defenders, 'sworn guard defends', 'sworn guards defend') + ' it' + (from.length > 1 ? ' (' + from.join(', ') + ')' : '') + '. Formation: ' + seen.formations[l.formation].name.toLowerCase() + '.'
    + (l.settles ? (l.mine ? '' : ' The owner has sealed another formation and can open it for ' + days(l.settles) + '. After that this one counts.') : l.sealed ? (l.mine ? (l.orders ? ' Sealed, for you alone: ' + seen.formations[l.orders - 1].name.toLowerCase() + '.' : ' Another one is sealed, on another computer.') : ' The owner has sealed another one and can open it after a challenge.') : '');
}
const truce = (l) => (l.held ? (l.prize ? ' You hold' : ' A rival holds') + ' its harvest for ' + days(l.held) + '.' : '') + flag(l);
/** Whether anybody can be challenged there, in words. */
const flag = (l) => (l.rival ? ' A rival has challenged you.' + (l.opens ? ' You can open your sealed formation, ' + seen.formations[l.opens - 1].name.toLowerCase() + ', for ' + days(l.settles) + '.' : '') + ' Until the attack comes or ' + days(l.rival) + ' are over, the defence stays as it was then.' : l.peace ? ' There is peace on it for ' + days(l.peace) + '.' : l.banner ? ' The red banner flies for ' + days(l.banner) + '.' : ' No banner flies, so nobody can attack it.');
/** A rival's land whose harvest the player holds. */
const prize = (l) => nft('hoplite', '#7CAC58', landName(l.number), ['A rival’s land. Its harvest is yours for ' + days(l.held) + '.', 'Each day: ' + goods(l.daily), 'Waiting: ' + goods(l.waiting)], showing(l));
const showing = (l) => button('Show it', () => goTo(l, 64));

let drills = null; // the land whose defence the open form changes
function drill(l) {
  drills = l;
  $('drill').querySelector('.wrong').hidden = true;
  $('drill-title').textContent = 'Defend ' + landName(l.number);
  $('drill-now').textContent = defence(l);
  options($('drill-more'), Array.from({ length: seen.mostHoplites - l.hoplites + 1 }, (_, i) => [i, i ? count(i) : 'None']));
  options($('drill-how'), seen.formations.map((f, i) => [i, f.name]));
  options($('drill-seal'), [[0, 'None'], ...seen.formations.map((f, i) => [i + 1, f.name])]);
  $('drill-seal').value = l.orders || 0;
  $('drill-more').value = 0;
  $('drill-how').value = l.formation;
  drilled();
  $('drill').showModal();
}
function drilled() {
  const n = Number($('drill-more').value), cost = Object.fromEntries(GOODS.map((k) => [k, n * Number(seen.hopliteCost[k] || 0)]));
  const enough = GOODS.every((k) => Number(seen.goods[k] || 0) >= cost[k]);
  $('drill-words').textContent = seen.formations[$('drill-how').value].does + '. ' + (n ? 'It takes ' + goods(cost) + '. ' : 'Another formation costs no goods. ') + 'In your store: ' + goods(seen.goods) + '.' + (enough ? '' : ' That is not enough.');
  $('drill').querySelector('.go').disabled = !enough || (!n && Number($('drill-how').value) === drills.formation && Number($('drill-seal').value) === (drills.orders || 0) && !(drills.sealed && !drills.orders));
}
$('drill-more').onchange = $('drill-how').onchange = $('drill-seal').onchange = drilled;
sends($('drill').querySelector('form'), (f) => [{ do: 'drill', planet, land: drills.number, hoplites: Number(f.hoplites), formation: Number(f.formation), orders: Number(f.orders) }, 'The defence stands']);

const FAR = 6; // lands away, about as far as a trip can go and come back
/** The camp that the next trip can attack: the one whose owner this player has challenged. */
function targets() {
  const from = Number($('start').value), far = (n) => Math.max(Math.abs(n % LANDS - from % LANDS), Math.abs(Math.floor(n / LANDS) - Math.floor(from / LANDS)));
  const all = seen.lands.filter((l) => l.dare && !l.asleep);
  options($('attack'), [[0, 'To explore'], ...all.map((l) => [l.number + 1, 'To attack ' + landName(l.number) + ': ' + plural(l.defenders, ...FOES.hoplite) + ', ' + days(l.dare) + ' left'])]);
  if (all.length && $('attacks').hidden) $('attack').value = all[0].number + 1; // the hour runs
  $('attacks').hidden = !all.length;
  const l = all.find((one) => one.number + 1 === Number($('attack').value));
  $('attack-words').hidden = !l && !seen.holds;
  $('attack-words').textContent = l ? defence(l) + ' It is ' + plural(far(l.number), 'land', 'lands') + ' away from there. If you win and hand the trip in within ' + days(l.dare) + ', your stake comes back and its harvest is yours for a week. The land stays with its owner.'
    : all.length ? 'Your challenge is open for ' + days(all[0].dare) + '. After that your stake belongs to the owner.' : seen.holds ? 'You hold a rival’s harvest for ' + days(seen.holds) + '. After that you can challenge again.' : '';
}
$('attack').onchange = targets;
$('start').onchange = () => { targets(); plan(); };
$('aim').onchange = () => plan(true);

/** The rivals who fly a red banner close to an own one, the nearest first, each with the own land the challenge comes from. */
function rivals() {
  const bases = seen.lands.filter((l) => l.mine && l.open);
  if (seen.holds || !bases.length) return [];
  const far = (a, b) => Math.max(Math.abs(a.number % LANDS - b.number % LANDS), Math.abs(Math.floor(a.number / LANDS) - Math.floor(b.number / LANDS)));
  return seen.lands.filter((l) => !l.mine && l.open).map((l) => { const base = bases.toSorted((a, b) => far(a, l) - far(b, l))[0]; return { l, base, far: far(base, l) }; })
    .filter((r) => r.far <= FAR).sort((a, b) => a.far - b.far).slice(0, 5);
}
const total = () => GOODS.reduce((n, k) => n + Number(seen.goods[k] || 0), 0);
const rival = ({ l, base, far }) => nft('hoplite', '#C8553D', landName(l.number) + ', a rival', ['The red banner flies here, ' + plural(far, 'land', 'lands') + ' from yours. ' + defence(l),
  'A challenge sets ' + count(l.stake) + ' of your goods aside, as many as this land gives in a week. You have an hour to win there and hand the trip in. If you do, the stake comes back and the harvest is yours for a week. If not, the stake is the owner’s.' + (total() < l.stake ? ' Your store has only ' + count(total()) + '.' : '')],
showing(l), Object.assign(button('Challenge the owner', press({ do: 'challenge', planet, land: l.number, base: base.number }, (result, fee) => tell('The challenge stands', (l.sealed ? 'First the owner has ten minutes to open a sealed formation. After that you have an hour. Then set out' : 'You have an hour. Set out') + ' to attack ' + landName(l.number) + ' in the form for the next trip. ' + landed(result, fee)))), { disabled: total() < l.stake }));

/** One of the player's lands, as the map room shows it. */
function room(l) {
  const had = seen.did;
  const lines = l.asleep ? ['Its camp sleeps under water and gives nothing. Build a new one higher up.']
    : ['Each day: ' + goods(l.daily), l.held ? 'A rival holds its harvest for ' + days(l.held) + '. Until then you cannot build here.' : 'Waiting: ' + goods(l.waiting) + (l.full ? '. No more comes in until you collect it.' : ''),
      l.sleeps ? 'The sea reaches its camp in about ' + days(l.sleeps) + '.' : 'The sea never reaches its camp.',
      defence(l) + flag(l)];
  const box = nft(l.asleep ? 'asleep' : 'camp', l.asleep ? '#2D689E' : '#7CAC58', landName(l.number) + (l.number === seen.first ? ', the first land' : ''), lines,
    showing(l),
    ...(l.opens ? [button('Open my sealed formation', press({ do: 'show_orders', planet, land: l.number }, 'Your guards stand as you sealed it'))] : []),
    ...(l.asleep ? [] : [button('Defend it', () => drill(l)), ...(l.peace ? [] : [button(l.banner ? 'Raise the banner anew' : 'Raise the red banner', () => { hoists = l; $('banner-title').textContent = 'The red banner over ' + landName(l.number); $('banner').querySelector('.wrong').hidden = true; $('banner').showModal(); })])]),
    ...(l.asleep ? [] : [el('a', { className: 'button', href: `city.html#land=${planet}-${l.number}`, textContent: 'Go to its city' })]),
    button('Give it away', () => give(landName(l.number), { do: 'give_land', planet, land: l.number })));
  if (!l.asleep) box.append(el('ul', { className: 'built' }, ...seen.buildings.map((b, i) => {
    const able = (cost) => cost && !l.held && GOODS.every((k) => Number(seen.goods[k] || 0) + Number(l.waiting[k] || 0) >= Number(cost[k] || 0));
    const swap = !able(l.costs[i]) && Boolean(able(l.swaps[i])), cost = swap ? l.swaps[i] : l.costs[i], enough = able(cost);
    const go = cost && el('button', { type: 'button', disabled: !enough, onclick: press({ do: 'build', planet, land: l.number, building: i, swap }, (result, fee) => tell(b.name + ', size ' + result.size, landed(result, fee) + titled(had))) },
      el('b', { textContent: l.buildings[i] ? 'Make it bigger' : 'Build it' }), el('small', { textContent: goods(cost) }));
    go?.setAttribute('aria-label', (l.buildings[i] ? 'Make the ' + b.name.toLowerCase() + ' bigger for ' : 'Build a ' + b.name.toLowerCase() + ' for ') + goods(cost));
    return el('li', {}, portrait(BUILT[i], l.buildings[i] ? '#7CAC58' : '#94693A55'), el('div', {}, el('h4', { textContent: b.name + (l.buildings[i] ? ', size ' + l.buildings[i] + ' of 3' : '') }), el('p', { className: 'quiet', textContent: b.does + (l.buildings[i] ? '' : ', for each size') + '.' })), go || el('span', { className: 'quiet', textContent: 'As big as it gets' }));
  })));
  return box;
}
/** What Beep says about today, by the event's number (realm/event.go). The app has the same lines in every language. */
const BEEPS = ['I am thinking. Nothing happens today. Don’t get used to it.', 'My guards played cards all night. Today they notice you late.', 'I gave my guards coffee. Today they notice you early.', 'A storm threw down my best trees. Take two pieces of wood along.'];
let hoists = null; // the land over which the open form raises the banner
sends($('banner').querySelector('form'), () => [{ do: 'banner', planet, land: hoists.number }, 'The red banner flies']);
const button = (words, onclick) => el('button', { type: 'button', textContent: words, onclick });
const nothing = (words) => [el('li', { className: 'block quiet', textContent: words })];
const days = (s) => (s > 172800 ? plural(Math.round(s / 86400), 'day', 'days') : s > 7200 ? plural(Math.round(s / 3600), 'hour', 'hours') : plural(Math.max(1, Math.round(s / 60)), 'minute', 'minutes'));

function show() {
  const me = page.me;
  block(seen.height);
  $('name').textContent = seen.name;
  document.title = seen.name + ' · Lanterntide';
  $('age').textContent = 'This is the age of the ' + seen.ages[seen.age].toLowerCase() + (seen.nextAge ? '. Perun has called the rivers, and the sea rises. The next age, the ' + seen.ages[seen.age + 1].toLowerCase() + ', begins in ' + days(seen.nextAge) + '.' : '. The sea stands at its highest.');
  $('closed').hidden = Boolean(me) || walking();
  $('beeps-day').hidden = seen.beep === undefined || walking();
  $('beeps-day').querySelector('span').textContent = BEEPS[seen.beep] ?? '';
  $('begin').hidden = !walker() || walking() || !seen.reached;
  $('try').hidden = Boolean(walker());
  $('closed').querySelector('p').hidden = Boolean(guest);
  $('over').hidden = !me || seen.reached;
  $('over-go').href = 'sail.html#to=' + planet;
  $('first').hidden = Number(seen.trips) > 0;
  $('own').hidden = !me;
  $('lands-each').textContent = seen.landsEach;
  $('ship-cost').textContent = goods(seen.shipCost);
  $('ages').textContent = seen.ages.join(', ').toLowerCase();
  options($('when'), [[0, 'Now'], ...seen.ages.map((a, i) => [i * 14, a]).slice(seen.age + 1)]);
  if (walker()) {
    options($('aim'), aims());
    const had = [...$('start').options].some((o) => Number(o.value) === SEALED);
    options($('start'), spots().map((s) => [s.land, s.words]));
    if (settled() && !had) $('start').value = SEALED; // it was drawn just now, so this is the way to go
    options($('along'), [[0, 'Nobody'], ...seen.animals.map((a) => [a.id + 1, seen.species[a.species].name + ': ' + seen.species[a.species].gift.toLowerCase()])]);
    $('cost').textContent = 'Walking is free. A new animal costs ' + inGros(seen.mintFee) + (seen.campFees?.length ? ', and your next camp ' + inGros(seen.campFees[0]) + (seen.campFees.length > 1 ? '. Each camp after it costs twice as much as the one before' : '') : '') + '. The network’s fee comes on top. You can still free ' + plural(seen.room, 'land', 'lands') + ' on this planet.';
    targets();
    plan();
  }
  chance();
  hiddenWay();
  finds();
  steps();
  if (me) {
    const waits = worth() && !document.querySelector('dialog[open]') ? [el('li', { className: 'block nft' }, el('div', {}, el('h3', { textContent: 'Your last trip waits' }), el('p', { className: 'quiet', textContent: 'Hand it in before you begin another one, or it is gone.' })), el('div', { className: 'acts' }, button('Look at it', ended)))] : [];
    const away = sea.find((p) => p.id === seen.away);
    if (away) waits.push(el('li', { className: 'block nft' }, el('div', {}, el('h3', { textContent: 'You have a trip on ' + away.name }), el('p', { className: 'quiet', textContent: 'If you begin another one here, it is gone.' })), el('div', { className: 'acts' }, button('Go there', () => visit(away.id)))));
    const mine = seen.lands.filter((l) => l.mine), prizes = seen.lands.filter((l) => l.prize);
    $('room').hidden = !Number(seen.trips) && !mine.length;
    $('room-shut').hidden = !$('room').hidden;
    $('store').textContent = 'In your store: ' + goods(seen.goods) + '.';
    const ripe = [...mine.filter((l) => !l.held), ...prizes].filter((l) => GOODS.some((k) => Number(l.waiting[k])));
    $('launch').hidden = !mine.length && !Number(seen.goods.wood);
    const able = GOODS.every((k) => Number(seen.goods[k] || 0) >= Number(seen.shipCost[k] || 0));
    $('launch').querySelector('.go').disabled = !able;
    $('launch-words').textContent = 'It carries you to other planets. It takes ' + goods(seen.shipCost) + ' from your store, and ' + nice(seen.mintFee) + ' DUKT, because each ship is an NFT.' + (able ? '' : ' Your store does not have that yet.');
    const had = seen.did;
    $('collect').hidden = !mine.length && !prizes.length;
    $('collect').disabled = !ripe.length;
    $('collect').onclick = press({ do: 'harvest', planet, lands: ripe.map((l) => l.number) }, (result, fee) => tell('Collected', goods(result.goods) + '.' + titled(had) + ' ' + landed(result, fee)));
    replace($('waits'), waits);
    replace2($('lands'), JSON.stringify([seen.goods, rivals().map((r) => [r.l.number, r.l.stake, r.l.defenders, r.l.sealed, r.base.number]), [...mine, ...prizes].map((l) => ({ ...l, ...Object.fromEntries(['sleeps', 'held', 'peace', 'banner', 'rival', 'settles'].map((k) => [k, l[k] && days(l[k])])) }))]), () => (mine.length || prizes.length ? [...mine.map(room), ...prizes.map(prize), ...rivals().map(rival)] : nothing('No land yet. Beat the guards of one and build a camp. Touch a land on the map to see what it would give.')));
    replace2($('animals'), 'animals' + JSON.stringify(seen.animals), () => (seen.animals.length ? seen.animals.map((a) => nft(seen.species[a.species].art, CYAN, seen.species[a.species].name + ' from ' + landName(a.land),
      [seen.species[a.species].gift, plural(a.trips, 'trip', 'trips') + ' together, ' + plural(a.beaten, 'enemy', 'enemies') + ' beaten, ' + plural(a.farthest, 'land', 'lands') + ' from the start at most'],
      button('Give it away', () => give('the ' + seen.species[a.species].name.toLowerCase(), { do: 'give_animal', planet, animal: a.id })))) : nothing('No animal yet. Each lives in a cyan shape that stands still.')));
  }
  if (me) gods();
  bridge.show();
  today();
  glance();
  if (!$('guide').children.length) {
    $('guide').append(...seen.species.map((s) => el('li', {}, portrait(s.art, CYAN), el('span', { textContent: s.name + '. ' + s.gift + '. ' + s.myth + '.' }))));
  }
  status();
  again();
}
/** A list is made anew only when what it shows has changed, so nobody loses a button under the finger. */
function replace2(list, key, make) {
  if (list.dataset.key === key) return;
  list.dataset.key = key;
  list.replaceChildren(...make());
}
sends($('launch'), (f) => [{ do: 'launch', planet, name: f.name }, (result, fee) => { $('launch').reset(); tell(f.name + ' is built', 'It waits in the harbour. ' + landed(result, fee)); }]);
$('when').onchange = () => { later = Number($('when').value); if (later) { view = { x: SIDE / 2, y: SIDE / 2, zoom: 16384 }; $('stage').scrollIntoView(); } show(); };

// ---------- the sea of worlds ----------

const globes = new Map(); // pictures of planets, by number and sea
function globe(p) {
  const key = p.id + ',' + p.nature + ',' + p.tide;
  if (!globes.has(key)) {
    const c = el('canvas', { width: LAND, height: LAND });
    c.setAttribute('aria-hidden', 'true');
    globes.set(key, c);
    ask('realm/map?planet=' + p.id + '&x=0&y=0&step=64&tide=' + p.tide)
      .then((got) => c.getContext('2d').drawImage(picture({ tiles: fromBase64(got.tiles), heights: fromBase64(got.heights) }), 0, 0), () => globes.delete(key)).finally(() => again());
  }
  return globes.get(key);
}
function islands() {
  $('planets').hidden = sea.length < 2;
  // The own ones first, then the newest.
  const all = sea.toSorted((a, b) => (b.id === 0) - (a.id === 0) || b.mine - a.mine || b.id - a.id);
  replace2($('globes'), JSON.stringify([planet, all]), () => all.map((p) => {
    const b = el('button', { type: 'button', onclick: () => visit(p.id) }, globe(p), el('b', { textContent: p.name }), p.mine ? el('small', { textContent: 'You opened it' }) : p.found ? el('small', { textContent: 'You found it' }) : null);
    b.setAttribute('aria-pressed', String(p.id === planet));
    return el('li', {}, b);
  }));
}
async function visit(id) {
  if (id === planet || walking() && !paused) return;
  planet = id;
  history.replaceState(null, '', id ? '#planet=' + id : location.pathname);
  trip = null; later = 0; $('when').value = '0';
  view = { x: SIDE / 2, y: SIDE / 2, zoom: SIDE };
  say('');
  await page.look();
  $('globes').querySelector('[aria-pressed=true]')?.focus();
}
addEventListener('hashchange', () => visit(Number(new URLSearchParams(location.hash.slice(1)).get('planet')) || 0));

async function look() {
  const who = walker(), here = planet;
  const mine = who ? '&address=' + who : '';
  let got;
  try { got = await ask('realm?' + whole() + mine); } catch (e) {
    if (!here || seen) throw e;
    planet = 0; // the address names a planet that is not on this chain
    return look();
  }
  const all = await ask('planets?' + mine);
  if (who !== walker() || here !== planet) return;
  sea = all.planets;
  endless = Boolean(all.endless);
  if (page.me && got.chainId !== page.me.chainId) { page.me = null; trip = null; return look(); } // another chain began: connect again
  if (seen && (seen.won !== got.won || seen.planet !== got.planet)) homes.clear();
  const first = !trip && got.trip;
  seen = dress(got);
  if (!got.trip) trip = null;
  else if (first) { trip = got.trip; did = deeds(tripKey()) || nothingYet(); if (walking()) { view = { x: trip.x, y: trip.y, zoom: 32 }; paused = !returns(); say(paused ? 'Your trip waited for you.' : 'You step out of Kocúrkovo.'); listen(trip.start); } }
  if (!looked && !later) { looked = true; if (!walking()) { const g = settled() || seen.gates[0]; if (g) view = { x: g.x, y: g.y, zoom: 32 }; } }
  clearing(); islands();
  show();
}

/** Where chance sets the player down: the wish for it, and what has come of it. */
function chance() {
  const at = seen.setOut, place = settled(), state = at?.state, waits = at?.again ? ' You can ask again in ' + days(at.again) + '.' : '';
  $('chance').hidden = !page.me || !at || !seen.reached || Boolean(walking());
  if ($('chance').hidden) return;
  $('chance-words').textContent = {
    none: 'Chance picks a place in this world, on foot or, more rarely, on a raft near a coast. Find land, build your camp and come home.',
    waits: 'The next block draws your place. That takes a few seconds.',
    ready: place && (at.unseen ? 'You stand on ' + landName(landOf(place)) + (at.unseen.told ? '. Besides you, only the computer of ' + named(at.unseen.told, at.unseen.helpers) + ' knows it.' : at.unseen.walks ? ', and nobody else knows it.' : '. Go on unseen once, and then you can begin a trip.') : place.raft ? 'You are on a raft near ' + landName(landOf(place)) + '. Steer it to land and build your camp.' : 'You stand on ' + landName(landOf(place)) + ', with your animals at your side.'),
    lost: 'The secret of your place lies on another computer, so only that one can begin there.' + waits,
    used: at.again ? 'You have been there and back.' + waits : 'Chance can set you down somewhere new.',
  }[state];
  $('chance-who').textContent = at.unseen ? 'The chain knows only that you walk over open ground. Everybody learns the end of your way when you hand in a trip from there, and never the way.' : state === 'ready' ? 'Only you and this computer know where. Everybody learns it when you hand in the trip.' : 'Your wallet signs a sealed secret, and the next block adds its own part. So nobody can pick the place, and nobody else sees it.';
  $('chance-ask').hidden = state === 'ready' || state === 'waits' || at.again > 0;
  $('chance-ask').textContent = 'Set me down for ' + inGros(at.fee);
  $('chance-go').hidden = state !== 'ready' || at.unseen?.walks === 0 || Boolean(at.unseen?.wish);
  $('chance-go').textContent = at.unseen ? 'Begin my trip here' : 'Begin there';
  $('hide').hidden = $('chance-ask').hidden || !at.mayHide;
  $('hide-ask').textContent = 'Set me down unseen for ' + inGros(at.fee);
  $('hide-ask').onclick = press({ do: 'set_out', planet, unseen: true }, (_, fee) => tell('Your wish is signed', 'The next block draws your place. The network’s fee was at most ' + fee + '.'));
  $('chance-ask').onclick = press({ do: 'set_out', planet }, (_, fee) => tell('Your wish is signed', 'The next block draws your place. The network’s fee was at most ' + fee + '.'));
  if (waited && state === 'ready') { view = { x: settled().x, y: settled().y, zoom: slant() ? view.zoom : 64 }; again(); }
  waited = state === 'waits';
}
const finds = finding({ seen: () => seen, planet: () => planet });
const hiddenWay = hiding({ seen: () => seen, planet: () => planet, piece, land: LAND, price: (n) => inGros(n) });
let waited = false; // whether the place was still to be drawn at the last look
const landOf = (p) => Math.floor(p.y / LAND) * LANDS + Math.floor(p.x / LAND);
$('chance-go').onclick = () => { if (settled()) $('start').value = SEALED; targets(); setsOut(); };

/** One step that is worth doing next, and quick ways to the parts of this long page. */
function steps() {
  const mine = seen.lands.filter((l) => l.mine), awake = mine.filter((l) => !l.asleep);
  const able = (cost, have) => cost && GOODS.every((k) => Number(have[k] || 0) >= Number(cost[k] || 0));
  const step = page.me && seen.reached && !mine.length && ['ready', 'none'].includes(seen.setOut?.state) ? (settled() ? (seen.setOut.unseen?.wish ? 'A validator’s computer proves your walk. Wait for it.' : seen.setOut.unseen ? 'Go on unseen, or begin your trip where you are.' : 'Chance has set you down. Begin your trip there.') : 'Let chance set you down somewhere that only you know.')
    : !page.me || !Number(seen.trips) ? ''
    : !seen.patron ? 'Choose a god as your patron.'
      : answers(talk(mineHere()) || newTalk()).length ? patronHere().name + ' has something to tell you. Touch “Patron”.'
      : !mine.length ? 'Free a land. Its harvest pays for everything you build.'
        : mine.length > awake.length ? 'One of your camps sleeps under water. Walk there and build a new one higher up.'
          : awake.some((l) => l.full && !l.held) ? 'Collect the harvest. No more comes in until you do.'
            : awake.some((l) => !l.held && l.costs.some((c) => able(c, seen.goods))) ? 'Your store has enough for a building.'
              : !seen.did.some((d, i) => d && seen.labours[i].beast) ? 'Hunt a great monster. Choose it as the compass’s goal.'
                : (endless || sea.length > 1) && !seen.did[9] && able(seen.shipCost, seen.goods) ? (endless ? 'Build a ship and sail past the edge of the map.' : 'Build a ship and sail to another planet.') : '';
  $('step').hidden = !step;
  $('step-words').textContent = step;
  $('jumps').hidden = !page.me || Boolean(walking());
}
for (const b of $('jumps').querySelectorAll('button')) b.onclick = () => {
  const to = [...document.querySelectorAll('#' + b.value + ', #' + b.value + ' h2')].find((n) => n.tagName === 'H2' && n.offsetParent);
  if (!to) return;
  to.tabIndex = -1;
  to.scrollIntoView({ block: 'start' });
  to.focus({ preventScroll: true });
};

const GUEST = 'dukat-world-guest';
try { guest = sessionStorage.getItem(GUEST) || ''; } catch { /* this browser keeps nothing */ }
/** Gets an address nobody has a key for, for a walk without a wallet. */
async function goes() {
  try {
    guest = (await ask('realm/guest')).address;
    try { sessionStorage.setItem(GUEST, guest); } catch { /* then until the page is loaded again */ }
    await page.look();
    return true;
  } catch (e) { say(whyNot(e)); return false; }
}
$('try').onclick = async () => {
  if (!(await goes())) return;
  $('begin').scrollIntoView({ block: 'start' });
  $('start').focus({ preventScroll: true });
};

await begin(look);
