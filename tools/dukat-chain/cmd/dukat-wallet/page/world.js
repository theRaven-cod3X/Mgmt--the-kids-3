// The whole world as a map to play on: one field of it is 64 by 64 squares of the planet, so a planet has 256 by 256 fields.
// Fog lies on every field until somebody has seen it. The people of a city walk out, find places and build outposts, and
// every building pushes the border of the city's area. Towns out there have an area too, and the stronger side has the
// ground. Nobody fights over land, no player steers anybody on the way, and nothing here is on the chain or worth a coin.
import { look } from './rules/planet-map.js';
import { luck } from './blocks.js';
import { GOODS, landIn, landed, people, room, stands } from './city-rules.js';
import { CREW, FOOD, PACK, UNITS, bandOf, ready } from './journey.js';
import { today } from './polis.js';

export const N = 256, FIELD = 64, SEED = 'Pip'; // fields along a side, squares along a field, and the first planet of the practice chain
const DAY = 1440, SEA = 2; // tiles below this are water
const at = (x, y) => y * N + x, inside = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
const far = (x, y, a, b) => Math.hypot(x - a, y - b);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

let ground = null;
/** The ground of the planet in fields: tiles as in realm/land.go, and heights. Worked out once, in a fifth of a second. */
export function planet() {
  if (!ground) { const work = look(SEED, 0, 0, N, FIELD); let now = work.next(); while (!now.done) now = work.next(); ground = now.value; }
  return ground;
}
export const GROUND = ['Deep sea', 'Shallow sea', 'Beach', 'Grass', 'Forest', 'Swamp', 'Rock', 'Snow'];
export const dry = (x, y) => inside(x, y) && planet().tiles[at(x, y)] >= SEA;

// ---------- fog ----------

/** What somebody has seen of the planet that grows from a seed. */
export function chart(seed) {
  let seen = new Uint8Array(N * N / 8), counted = 0;
  const known = (x, y) => inside(x, y) && Boolean(seen[at(x, y) >> 3] & (1 << (at(x, y) & 7)));
  return {
    known,
    /** How many fields somebody has seen. */
    uncovered: () => counted,
    /** Lifts the fog around a field. Returns whether anything new came to light. */
    uncover(x, y, r) {
      let fresh = false;
      for (let v = Math.max(0, Math.ceil(y - r)); v <= Math.min(N - 1, y + r); v++) for (let u = Math.max(0, Math.ceil(x - r)); u <= Math.min(N - 1, x + r); u++) {
        if (far(u, v, x, y) > r + 0.3 || known(u, v)) continue;
        seen[at(u, v) >> 3] |= 1 << (at(u, v) & 7); counted++; fresh = true;
      }
      return fresh;
    },
    /** What has been seen, as text for the browser's store. */
    written() { let s = ''; for (const b of seen) s += String.fromCharCode(b); return JSON.stringify({ v: 1, seed, seen: btoa(s) }); },
    /** Takes such a text, together with what is known already. Without one, or with a broken one, nothing changes. */
    recall(text) {
      try {
        const o = JSON.parse(text); if (o?.v !== 1 || o.seed !== seed || typeof o.seen !== 'string') return false;
        const s = atob(o.seen); if (s.length !== seen.length) return false;
        seen = seen.map((b, i) => b | s.charCodeAt(i)); counted = 0; for (const b of seen) for (let k = b; k; k &= k - 1) counted++;
        return true;
      } catch { return false; }
    },
    forget() { seen = new Uint8Array(N * N / 8); counted = 0; },
  };
}
export const { known, uncovered, uncover, written, recall, forget } = chart(SEED); // the first planet, which the city and the walk in the world share

// ---------- where the cities lie ----------

let homes = null;
/** The field of each of the four lands (LANDS in city-rules.js): on one continent, each on ground that fits its name. */
export function seats() {
  if (homes) return homes;
  const { tiles } = planet(), island = new Int32Array(N * N).fill(-1), sizes = [];
  for (let i = 0; i < tiles.length; i++) if (tiles[i] >= SEA && island[i] < 0) {
    const todo = [i], n = sizes.length; island[i] = n; let size = 0;
    while (todo.length) { const k = todo.pop(), x = k % N, y = k / N | 0; size++; for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) if (dry(x + a, y + b) && island[at(x + a, y + b)] < 0) { island[at(x + a, y + b)] = n; todo.push(at(x + a, y + b)); } }
    sizes.push(size);
  }
  const main = sizes.indexOf(Math.max(...sizes)), taken = [];
  const likes = [{ 1: 1, 2: 2, 3: 1.2, 4: 1.2, 6: 1.5 }, { 1: 1.6, 2: 5, 3: 0.6 }, { 1: 0.4, 4: 1.2, 6: 6, 7: 2 }, { 1: 3, 2: 2, 3: 1.6 }];
  for (const like of likes) {
    let best = null, most = -Infinity;
    for (let y = 6; y < N - 6; y += 1) for (let x = 6; x < N - 6; x += 1) {
      if (island[at(x, y)] !== main || tiles[at(x, y)] !== 3) continue;
      const count = [0, 0, 0, 0, 0, 0, 0, 0]; for (let v = -4; v <= 4; v += 2) for (let u = -4; u <= 4; u += 2) count[tiles[at(x + u, y + v)]]++;
      if (!count[1] && !count[2]) continue; // every land has a coast
      const near = Math.min(99, ...taken.map(([a, b]) => far(x, y, a, b))); if (near < 26) continue;
      const score = Object.entries(like).reduce((n, [t, w]) => n + Math.min(count[t], 9) ** 0.7 * w, 0) - (taken.length ? near / 26 : 0);
      if (score > most) { most = score; best = [x, y]; }
    }
    taken.push(best);
  }
  return (homes = taken);
}
export const seat = (city) => seats()[landIn(city)];

// ---------- places to find ----------

const BLOCK = 7; // at most one place in so many fields each way
const NAMES = ['Lipník', 'Borová', 'Javorina', 'Kamenec', 'Brestov', 'Vrbové', 'Jelenec', 'Riečka', 'Dubina', 'Hrabník', 'Slatina', 'Ostrovec', 'Medzihory', 'Jasenie', 'Trnovec', 'Zlatník'];
/** `gift` is what a company brings home from there, `again` after how many days there is something again, `hold` what it takes. */
export const SITES = {
  town: { name: 'A town', about: 'People who live by their own program. They like guests with grain. Whoever has visited them no longer pushes against your border so hard, and they show their own map.', asks: { grain: 20 }, gift: { beer: 15, flax: 15 }, again: 10, shows: 9, task: 'Visit the town' },
  ruins: { name: 'Old walls', about: 'What the flood has left of the empire. Stone, iron and some amber lie there, once.', gift: { amber: 5, iron: 10, stone: 25 }, task: 'Look through the old walls' },
  den: { name: 'A camp of raiders', about: 'Your area is weaker around it. A company that stands close together makes them move on.', gift: { iron: 15, amber: 4 }, hold: 4, task: 'Send the raiders away' },
  herd: { name: 'Wild game', about: 'Boar and deer. After a hunt they need two weeks of peace.', gift: { meat: 30 }, again: 14, task: 'Go hunting' },
  stones: { name: 'A high stone', about: 'From up there one sees for days.', shows: 16, gift: {}, task: 'Climb the high stone' },
};
const placed = new Map();
/** The place in a block of fields, or null: { kind, x, y, n, name }. It never changes and is the same for everybody. */
function placeIn(a, b) {
  const n = b * 64 + a; if (placed.has(n)) return placed.get(n);
  let found = null; const roll = luck(a, b, 71), kind = roll < 0.24 ? 'town' : roll < 0.46 ? 'ruins' : roll < 0.6 ? 'den' : roll < 0.78 ? 'herd' : roll < 0.9 ? 'stones' : null;
  for (let k = 0; kind && k < 8 && !found; k++) {
    const x = a * BLOCK + 1 + Math.floor(luck(a, b, 72 + k) * (BLOCK - 2)), y = b * BLOCK + 1 + Math.floor(luck(a, b, 82 + k) * (BLOCK - 2)), t = inside(x, y) ? planet().tiles[at(x, y)] : 0;
    if (t < SEA || (kind === 'town' && t !== 3 && t !== 2) || (kind === 'herd' && t !== 4 && t !== 3) || (kind === 'stones' && t < 3)) continue;
    if (seats().some(([u, v]) => far(x, y, u, v) < (kind === 'town' ? 10 : kind === 'den' ? 9 : 3))) continue;
    found = { kind, x, y, n, name: kind === 'town' ? NAMES[Math.floor(luck(a, b, 92) * NAMES.length)] : SITES[kind].name };
  }
  placed.set(n, found); return found;
}
export const placeAt = (x, y) => { const p = inside(x, y) ? placeIn(Math.floor(x / BLOCK), Math.floor(y / BLOCK)) : null; return p && p.x === x && p.y === y ? p : null; };
/** All places within `r` fields. */
export function placesNear(x, y, r) {
  const out = []; for (let b = Math.max(0, Math.floor((y - r) / BLOCK)); b <= Math.min(36, Math.floor((y + r) / BLOCK)); b++) for (let a = Math.max(0, Math.floor((x - r) / BLOCK)); a <= Math.min(36, Math.floor((x + r) / BLOCK)); a++) { const p = placeIn(a, b); if (p && far(p.x, p.y, x, y) <= r) out.push(p); }
  return out;
}

// ---------- outposts and areas ----------

/** What a city has out there: `posts`, `away` for the companies on the way, `been` for places and the day of the visit, `last` for the newest story. */
export const outside = (city) => (city.world ||= { posts: [], away: [], been: {} });
/** An outpost has a hut from the start. `power` pushes the border, `sight` lifts the fog further away. */
export const POST = { cost: { timber: 40, stone: 20 }, power: 4, sight: 5 };
export const ADDS = {
  tower: { name: 'Watchtower', about: 'Sees four fields further, and pushes the border by one.', cost: { timber: 30, stone: 30 }, power: 1, sight: 4 },
  works: { name: 'Yard', about: 'Twice as many goods from the fields around it, and the border moves by one.', cost: { boards: 20, stone: 20 }, power: 1 },
  shrine: { name: 'Shrine', about: 'People like to live near it. It pushes the border by two.', cost: { stone: 40, flax: 10 }, power: 2 },
};
const BUILDS = DAY; // minutes until something new stands
/** How many outposts a city can look after: one as a camp, and two more with each size. */
export const mostPosts = (city) => 1 + 2 * city.best;
/** What pushes the border around the city itself: [what, how much]. */
export function pushes(city) {
  const out = [['the city', 5 + 1.5 * city.best]], towers = city.items.filter((i) => ['tower', 'toll'].includes(i.kind) && !i.left).length;
  if (towers) out.push([plural(towers, 'tower'), Math.min(2, towers / 2)]);
  for (const [kind, name, n] of [['moot', 'the moot', 0.5], ['shrine', 'the shrine', 0.5], ['academy', 'the academy', 0.5], ['temple', 'the great temple', 2]]) if (stands(city, kind)) out.push([name, n]);
  return out;
}
export const powerOf = (city) => pushes(city).reduce((n, [, k]) => n + k, 0);
export const postPower = (p) => (p.left ? 0 : POST.power + Object.entries(p.has).reduce((n, [k, left]) => n + (left ? 0 : ADDS[k].power), 0));
export const postSight = (p) => (p.left ? 3 : POST.sight + (p.has.tower === 0 ? ADDS.tower.sight : 0));
const TOWN = 5, FRIEND = 2, DEN = 5, FEAR = 2; // how hard a town pushes, how much less after a visit, how far raiders are felt and how much
export const townPower = (city, p) => TOWN + Math.floor(luck(p.x, p.y, 93) * 3) - (p.n in outside(city).been ? FRIEND : 0);
const areas = new WeakMap();
/** Whose ground each field is: 0 nobody's, 1 the city's, and from 2 on a town's. `sources` are who pushes there. */
export function area(city) {
  const w = outside(city), [hx, hy] = seat(city), key = JSON.stringify([landIn(city), powerOf(city), w.posts.map((p) => [p.x, p.y, postPower(p)]), Object.keys(w.been)]), old = areas.get(w); if (old?.key === key) return old;
  const mine = [{ x: hx, y: hy, power: powerOf(city) }, ...w.posts.map((p) => ({ x: p.x, y: p.y, power: postPower(p), post: p }))], towns = new Map(), dens = new Map();
  for (const m of mine) for (const p of placesNear(m.x, m.y, 24)) (p.kind === 'town' ? towns : p.kind === 'den' && !(p.n in w.been) ? dens : new Map()).set(p.n, p);
  const owner = new Uint16Array(N * N), best = new Float32Array(N * N), list = [...towns.values()];
  const push = (s, who) => { for (let y = Math.ceil(s.y - s.power); y <= s.y + s.power; y++) for (let x = Math.ceil(s.x - s.power); x <= s.x + s.power; x++) {
    if (!inside(x, y)) continue; let n = s.power - far(x, y, s.x, s.y); if (n <= 0) continue;
    if (who === 1) for (const d of dens.values()) if (far(x, y, d.x, d.y) <= DEN) n -= FEAR;
    if (n > best[at(x, y)]) { best[at(x, y)] = n; owner[at(x, y)] = who; }
  } };
  list.forEach((t, k) => push({ ...t, power: townPower(city, t) }, k + 2)); for (const m of mine) push(m, 1);
  const now = { key, owner, best, towns: list, dens: [...dens.values()], size: owner.reduce((n, o) => n + (o === 1 ? 1 : 0), 0) };
  areas.set(w, now); return now;
}
export const ownerAt = (city, x, y) => (inside(x, y) ? area(city).owner[at(x, y)] : 0);
/** What a field of the area gives in a day, by its ground. */
export const YIELD = [{}, { fish: 0.12 }, { fish: 0.2 }, { flax: 0.12 }, { timber: 0.25 }, { flax: 0.2 }, { stone: 0.25, iron: 0.06 }, { iron: 0.12 }];
/** What all outposts send home in a day. The city's own ground is what the city itself works on, so only outposts count. */
export function brings(city) {
  const { owner } = area(city), w = outside(city), sum = {}, [hx, hy] = seat(city), taken = new Set();
  for (const p of w.posts.filter((o) => !o.left)) { const r = postPower(p); for (let y = Math.ceil(p.y - r); y <= p.y + r; y++) for (let x = Math.ceil(p.x - r); x <= p.x + r; x++) {
    if (!inside(x, y) || owner[at(x, y)] !== 1 || taken.has(at(x, y)) || far(x, y, p.x, p.y) > r || far(x, y, hx, hy) <= 4) continue; taken.add(at(x, y));
    for (const [g, n] of Object.entries(YIELD[planet().tiles[at(x, y)]])) sum[g] = (sum[g] || 0) + n * (p.has.works === 0 ? 2 : 1);
  } }
  return Object.fromEntries(Object.entries(sum).map(([g, n]) => [g, Math.round(n)]).filter(([, n]) => n));
}
/** Why no outpost can stand on a field, as a sentence, or null. */
export function noPost(city, x, y) {
  const w = outside(city);
  if (!inside(x, y)) return 'The world ends there.';
  if (!known(x, y)) return 'Fog lies there. Let somebody have a look first.';
  if (!dry(x, y)) return 'An outpost needs dry ground.';
  if (placeAt(x, y)) return 'Something else is there already.';
  if (ownerAt(city, x, y) > 1) return 'A town is stronger there. Push its border back first, or visit it.';
  if ([seat(city), ...w.posts.map((p) => [p.x, p.y]), ...w.away.filter((m) => m.task === 'post').map((m) => m.to)].some(([a, b]) => far(x, y, a, b) < 4)) return 'That is too close to another one. Leave four fields between them.';
  if (w.posts.length + w.away.filter((m) => m.task === 'post' && !m.back).length >= mostPosts(city)) return `Your city can look after ${plural(mostPosts(city), 'outpost')} now. ${city.best < 3 ? 'With its next size there are two more.' : 'That is the most.'}`;
  return null;
}
const lack = (city, cost) => Object.entries(cost).filter(([g, n]) => city.goods[g] < n).map(([g, n]) => `${Math.ceil(n - city.goods[g])} more ${g}`);
/** Why something can't be added to an outpost, or null. */
export function noAdd(city, p, kind) {
  if (!Object.hasOwn(ADDS, kind)) return 'Nobody knows how to build that.';
  if (p.left) return 'The outpost itself has to be finished first.';
  if (kind in p.has) return p.has[kind] ? 'They are building it.' : 'It stands already.';
  if (Object.values(p.has).some((n) => n)) return 'They build one thing at a time.';
  const short = lack(city, ADDS[kind].cost); return short.length ? `You need ${short.join(' and ')}.` : null;
}
export function add(city, p, kind) {
  const no = noAdd(city, p, kind); if (no) return no;
  for (const [g, n] of Object.entries(ADDS[kind].cost)) city.goods[g] -= n; p.has[kind] = BUILDS; return null;
}

// ---------- on the way ----------

/** Neighbours from the city who go without any training. They look around and build, but they can't stand against raiders. */
export const WALKERS = { name: 'Volunteers', way: 1, hold: 0, from: 10 };
const HOURS = [1, 0.7, 1, 1, 1.6, 2.4, 3, 3.6]; // hours for a field of each ground
export const MOST = 2; // companies on the way at one time
const BOAT = { timber: 20 };
/** Hours for a field, or 0 if there is no way. Whoever has not seen a field thinks it is dry. */
const cost = (x, y, boat) => { if (!inside(x, y)) return 0; const t = planet().tiles[at(x, y)]; return !known(x, y) ? 1.6 : t < SEA && !boat ? 0 : HOURS[t]; };
/** The quickest way between two fields as [x, y] steps, or null. It knows only what the player knows. */
export function route(from, to, boat) {
  const [fx, fy] = from, [tx, ty] = to, goal = at(tx, ty), cheap = 0.7, best = new Float32Array(N * N).fill(Infinity), back = new Int32Array(N * N).fill(-1), heap = [];
  const up = (item) => { let i = heap.push(item) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= item[0]) break; heap[i] = heap[p]; i = p; } heap[i] = item; };
  const down = () => { const top = heap[0], last = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= last[0]) break; heap[i] = heap[c]; i = c; } heap[i] = last; } return top; };
  if (!cost(tx, ty, boat)) return null;
  best[at(fx, fy)] = 0; up([0, at(fx, fy)]);
  while (heap.length) {
    const [, i] = down(); if (i === goal) break; const x = i % N, y = i / N | 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      if (!a && !b) continue; const c = cost(x + a, y + b, boat); if (!c) continue;
      if (a && b && !cost(x + a, y, boat) && !cost(x, y + b, boat)) continue; // nobody squeezes between two lakes
      const n = best[i] + c * (a && b ? 1.4 : 1), k = at(x + a, y + b); if (n >= best[k]) continue;
      best[k] = n; back[k] = i; up([n + far(x + a, y + b, tx, ty) * cheap, k]);
    }
  }
  if (best[goal] === Infinity) return null;
  const path = []; for (let i = goal; i !== at(fx, fy); i = back[i]) path.unshift([i % N, i / N | 0]);
  return path;
}
const quick = (m) => m.units.length > 0 && m.units.every((k) => k === 'riders'), size = (m) => Math.max(1, m.units.length);
const pace = (city, m, [x, y], [a, b]) => HOURS[planet().tiles[at(x, y)]] * (x !== a && y !== b ? 1.4 : 1) * (ownerAt(city, x, y) === 1 ? 0.5 : 1) * (quick(m) ? 0.5 : 1);
const sum = (m, what) => (m.units.length ? m.units.reduce((n, k) => n + UNITS[k][what], 0) : WALKERS[what]);
export const TASKS = { look: 'Look around', post: 'Build an outpost', site: 'Go there' };
/** People who are out there and can't work. */
export const wandering = (city) => (city.world?.away || []).reduce((n, m) => n + CREW * size(m), 0);
export const unitsOut = (city) => (city.world?.away || []).reduce((n, m) => n + m.units.length, 0);

/** What a plan comes to: { way, hours, food, boat, why }. `plan` is { to: [x, y], task, units: ['scouts', …] }, without units volunteers go. */
export function planned(city, plan) {
  const from = seat(city), land = route(from, plan.to, false), boat = !land, way = land || (landed(city) ? route(from, plan.to, true) : null), m = { units: plan.units };
  const hours = way ? way.reduce((n, f, i) => n + (known(...f) ? pace(city, m, f, way[i - 1] || from) : 1.6 * (quick(m) ? 0.5 : 1)), 0) : 0;
  const food = Math.ceil((2 * hours / 24 * 1.3 + 0.5) * FOOD * size(m)), out = { way, hours, food, boat: Boolean(way) && boat };
  return { ...out, why: refuse(city, plan, out) };
}
/** Food for so many pieces: travel food first, then bread, then two grain for one. */
function bags(city, n) { const t = Math.min(n, Math.floor(city.goods['travel food'])), b = Math.min(n - t, Math.floor(city.goods.bread)), g = n - t - b; return { 'travel food': t, bread: b, grain: g * 2 }; }
function needs(city, plan, out) {
  const all = bags(city, out.food), more = (o) => { for (const [g, n] of Object.entries(o || {})) all[g] = (all[g] || 0) + n; };
  if (plan.task === 'post') more(POST.cost); if (out.boat) more(BOAT); if (plan.task === 'site') more(SITES[placeAt(...plan.to)?.kind]?.asks);
  return Object.fromEntries(Object.entries(all).filter(([, n]) => n));
}
export const luggage = (city, plan, out) => needs(city, plan, out);
function refuse(city, plan, out) {
  const w = outside(city), [x, y] = plan.to, p = placeAt(x, y);
  if (!inside(x, y)) return 'The world ends there.';
  if (w.away.length >= MOST) return 'Two companies are on the way. Wait until one is home.';
  if (!plan.units.length && people(city) < WALKERS.from) return `Volunteers go from ${WALKERS.from} people on.`;
  if (!plan.units.length && w.away.some((m) => !m.units.length)) return 'The volunteers are on the way already.';
  for (const k of new Set(plan.units)) if (plan.units.filter((u) => u === k).length > ready(city).filter((u) => u.kind === k).length) return `So many ${UNITS[k]?.one || 'people'} are not ready at home.`;
  if (x === seat(city)[0] && y === seat(city)[1]) return 'That is your own city.';
  if (!out.way) return known(x, y) && !dry(x, y) && !landed(city) ? 'That is the sea. A landing place in your city lets people go by boat.' : landed(city) ? 'Nobody knows a way there.' : 'There is water in between. A landing place in your city lets people go by boat.';
  if (plan.task === 'post') { const no = noPost(city, x, y); if (no) return no; }
  if (plan.task === 'site') { if (!p || !known(x, y)) return 'Nobody knows of anything there.'; const left = restsFor(city, p); if (left) return left === Infinity ? 'Your people were there. Nothing is left to do.' : `Your people were there not long ago. Come again in ${plural(left, 'day')}.`; }
  const short = lack(city, needs(city, plan, out)); return short.length ? `They need ${short.join(' and ')}.` : null;
}
/** Days until a place has something again: 0 now, Infinity never. */
export function restsFor(city, p) { const day = outside(city).been[p.n]; if (day === undefined) return 0; const { again } = SITES[p.kind]; return again ? Math.max(0, day + again - today(city)) : Infinity; }
/** Sends people out. From then on they decide by themselves. Returns why not, or null. */
export function send(city, plan) {
  const out = planned(city, plan); if (out.why) return out.why;
  const takes = needs(city, plan, out), packed = bags(city, out.food)['travel food']; for (const [g, n] of Object.entries(takes)) city.goods[g] -= n;
  for (const k of plan.units) city.band.splice(city.band.findIndex((u) => u.kind === k && !u.rest), 1);
  const w = outside(city); w.sent = (w.sent || 0) + 1;
  w.away.push({ n: w.sent, units: [...plan.units], to: [...plan.to], task: plan.task, at: [...seat(city)], food: out.food, packed, boat: out.boat, back: false, clock: 0, load: {}, story: [] });
  return null;
}
const ways = new WeakMap();
/** The next steps of a company. It is worked out anew when something on the way came to light. */
export function wayOf(city, m) {
  const goal = m.back ? seat(city) : m.to, old = ways.get(m);
  if (old && old.back === m.back && old.path.length && old.at[0] === m.at[0] && old.at[1] === m.at[1] && !old.path.some(([x, y]) => !cost(x, y, m.boat))) return old.path;
  const path = route(m.at, goal, m.boat) || []; ways.set(m, { back: m.back, at: [...m.at], path }); return path;
}
export const sightOf = (city, m) => 3 + (m.units.includes('scouts') ? 2 : 0) + (planet().tiles[at(...m.at)] >= 6 ? 1 : 0);
/** Lets time go by outside: companies walk, outposts grow, and in the morning goods come home. */
export function roam(city, minutes, news) {
  const w = city.world; if (!w || (!w.posts.length && !w.away.length)) return;
  for (const p of w.posts) {
    if (p.left) { p.left = Math.max(0, p.left - minutes); if (!p.left) { uncover(p.x, p.y, postSight(p)); news.push('An outpost is finished. Your area has grown.'); } }
    else for (const [k, left] of Object.entries(p.has)) if (left) { p.has[k] = Math.max(0, left - minutes); if (!p.has[k]) { uncover(p.x, p.y, postSight(p)); news.push(`${ADDS[k].name} finished at an outpost.`); } }
  }
  if (city.minutes % DAY === 0 && w.posts.length) for (const [g, n] of Object.entries(brings(city))) city.goods[g] = Math.max(city.goods[g], Math.min(room(city), city.goods[g] + n));
  for (const m of [...w.away]) {
    m.food = Math.max(0, m.food - FOOD * size(m) * minutes / DAY); m.clock += minutes;
    if (!m.food && !m.back) { m.back = true; m.story.push('The bags were empty, so they turned back.'); }
    for (let guard = 0; guard < 4; guard++) {
      const path = wayOf(city, m), next = path[0];
      if (!next) { if (!m.back) arrive(city, m, news, false); if (!wayOf(city, m).length) { home(city, m, news); break; } continue; }
      const long = 60 * pace(city, m, next, m.at) * (m.food ? 1 : 1.5); if (m.clock < long) break;
      m.clock -= long; if (!known(...next)) uncover(...next, 0);
      if (planet().tiles[at(...next)] < SEA && !m.boat) { ways.delete(m); if (!m.story.at(-1)?.startsWith('Water')) m.story.push('Water lay in the way. They looked for a way around it.'); continue; }
      m.at = next; path.shift(); ways.set(m, { back: m.back, at: [...next], path }); uncover(...next, sightOf(city, m));
      if (!m.back && next[0] === m.to[0] && next[1] === m.to[1]) arrive(city, m, news, true);
      else if (m.back && !path.length) { home(city, m, news); break; }
    }
  }
}
function arrive(city, m, news, there) {
  const w = outside(city), p = placeAt(...m.to), s = p && SITES[p.kind]; m.back = true; m.there = there;
  if (!there) { m.story.push('They found no way to the goal, and came home.'); if (m.task === 'post') m.load = { ...POST.cost }; return; }
  if (m.task === 'post') {
    const left = [...w.posts], no = !dry(...m.to) || left.some((o) => far(o.x, o.y, ...m.to) < 4) || ownerAt(city, ...m.to) > 1 || p;
    if (no) { m.load = { ...POST.cost }; m.story.push('No outpost could stand there any more. They bring the timber and stone home.'); return; }
    w.posts.push({ x: m.to[0], y: m.to[1], left: BUILDS, has: {} }); m.story.push('They set up the posts of a hut and left two people there.'); news.push('Your people have reached the place and build an outpost.'); return;
  }
  if (m.task !== 'site' || !p || restsFor(city, p)) { m.story.push('They looked around and drew a map.'); return; }
  if (s.hold && sum(m, 'hold') < s.hold) { m.story.push(`The raiders were too many. It takes a company with strength ${s.hold}. They went home, and nobody was hurt.`); return; }
  w.been[p.n] = today(city); let space = size(m) * PACK;
  for (const [g, n] of Object.entries(s.gift)) { const take = Math.min(space, n); if (take) m.load[g] = take; space -= take; }
  if (s.shows) uncover(p.x, p.y, s.shows);
  const got = Object.entries(m.load).map(([g, n]) => `${n} ${g}`).join(', ');
  m.story.push({ town: `${p.name} gave them a warm soup and showed them its map.`, ruins: 'They looked under every fallen stone.', den: 'They stood close together and sang. The raiders packed their tents and moved on.', herd: 'The hunt went well.', stones: 'They climbed up and saw the land for days around.' }[p.kind] + (got ? ` They bring ${got}.` : ''));
}
function home(city, m, news) {
  const w = outside(city), most = room(city); w.away.splice(w.away.indexOf(m), 1);
  const rest = { ...m.load, 'travel food': Math.floor(Math.min(m.food, m.packed)) }; rest.grain = (rest.grain || 0) + 2 * Math.floor(m.food - rest['travel food']); // what they did not eat
  for (const [g, n] of Object.entries(rest)) city.goods[g] = Math.max(city.goods[g], Math.min(most, city.goods[g] + n));
  for (const kind of m.units) (city.band ||= []).push({ kind });
  w.last = { to: m.to, story: m.story.slice(-6), day: today(city) }; news.push(`${m.units.length ? 'Your company' : 'The volunteers'} came home. ${m.story.at(-1) || ''}`.trim());
}

// ---------- what somebody sees now ----------

/** Who sees how far at this moment: [x, y, fields]. Everything else that is known shows as it was. */
export function eyes(city) {
  const w = outside(city), [x, y] = seat(city);
  return [[x, y, Math.ceil(powerOf(city)) + 1], ...w.posts.map((p) => [p.x, p.y, postSight(p)]), ...w.away.map((m) => [...m.at, sightOf(city, m)])];
}
/** Lifts the fog around everything that a city has. Call it when a city is opened, and when it has grown. */
export function wake(city) { let fresh = false; for (const [x, y, r] of eyes(city)) fresh = uncover(x, y, r) || fresh; return fresh; }

/** If what a saved city says about the world outside can be used. */
export function mapped(c) {
  const w = c.world; if (w === undefined) return true;
  const whole = (n) => Number.isInteger(n) && n >= 0, number = (n) => Number.isFinite(n) && n >= 0, field = (f) => Array.isArray(f) && f.length === 2 && f.every((n) => whole(n) && n < N), goods = (o) => Boolean(o) && typeof o === 'object' && Object.entries(o).every(([g, n]) => GOODS.includes(g) && whole(n) && n < 1000);
  const story = (s) => Array.isArray(s) && s.length < 100 && s.every((t) => typeof t === 'string' && t.length < 400);
  return Boolean(w) && Array.isArray(w.posts) && w.posts.length <= 7 && w.posts.every((p) => field([p?.x, p?.y]) && number(p.left) && p.left <= BUILDS && p.has && Object.entries(p.has).every(([k, n]) => Object.hasOwn(ADDS, k) && number(n) && n <= BUILDS))
    && Array.isArray(w.away) && w.away.length <= MOST && w.away.every((m) => m && Array.isArray(m.units) && m.units.length <= 6 && m.units.every((k) => typeof k === 'string' && Object.hasOwn(UNITS, k)) && field(m.to) && field(m.at) && Object.hasOwn(TASKS, m.task) && number(m.food) && whole(m.packed) && number(m.clock) && typeof m.back === 'boolean' && typeof m.boat === 'boolean' && goods(m.load) && story(m.story) && whole(m.n))
    && Boolean(w.been) && typeof w.been === 'object' && Object.entries(w.been).every(([k, n]) => /^\d{1,4}$/.test(k) && whole(n)) && (w.sent === undefined || whole(w.sent))
    && (w.last === undefined || (field(w.last?.to) && story(w.last.story) && whole(w.last.day)))
    && bandOf(c).length + (c.trip?.units?.length || 0) + (c.drill ? 1 : 0) + w.away.reduce((n, m) => n + m.units.length, 0) <= 6;
}
