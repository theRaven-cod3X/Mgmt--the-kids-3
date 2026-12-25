// The towns of the wide world. One stands around each temple, in the look of the city: homes, a market, a linden and a gate
// that leads to the player's own city. The chain knows the temple and nothing else here. So a town gives nothing, and only
// this page keeps the player's figure from walking through its houses. Where the sea has come, there is no house. No drawing here.
import { luck } from './blocks.js';

/** How high the sea stands in heights of the ground, as in realm/land.go. */
const SEAS = [74, 102, 122, 142, 164, 186], TIDES = 14;
export function seaAt(tide) { const t = Math.max(0, Math.min(tide, TIDES * 5)), age = Math.floor(t / TIDES); return age === 5 ? SEAS[5] : SEAS[age] + Math.floor((SEAS[age + 1] - SEAS[age]) * (t % TIDES) / TIDES); }
/** The ground in steps as one sees it: 0 is water, 1 the beach, and then one more for every four heights. */
export const stepOf = (tile, height, sea) => (tile < 2 ? 0 : tile === 2 ? 1 : Math.max(1, 2 + Math.floor((height - sea - 7) / 4)));

const REACH = { left: -17, right: 19, top: -18, low: 14 }; // squares around the temple's gate that a town levels
const beyond = (x, y) => Math.max(REACH.left - x, x - REACH.right, REACH.top - y, y - REACH.low, 0);
/** The ground of a place near a town. Inside it is flat, and around it the land rises or falls by one step a square. */
export function levelled(towns, x, y, step) {
  if (!step) return 0;
  for (const t of towns) { const far = beyond(x - t.x, y - t.y); if (far < 24) return Math.max(1, Math.min(t.step + far, Math.max(t.step - far, step))); }
  return step;
}

// Where things may stand, from the square on which a trip begins: [kind, x, y, how wide].
const HOMES = [[5, 2], [-8, 2], [9, 2], [-12, 2], [2, 10], [-4, 10], [12, -4], [-15, -4], [13, 2], [-16, 2], [5, 6], [-8, 6], [9, 6], [-12, 6]];
const ARMS = [[1, 0, 15], [-1, 0, 15], [0, 1, 13], [0, -1, 7]];
/** One town. `look(x, y)` gives [tile, height] of a square, or null while that is not known yet, and then there is no town either. */
export function town(gate, n, sea, look) {
  const at = look(gate.x, gate.y); if (!at) return null;
  let unknown = false;
  const dry = (x, y) => { const g = look(gate.x + x, gate.y + y); if (!g) unknown = true; return Boolean(g) && g[0] > 1; };
  const whole = (x, y, w) => { for (let b = 0; b < w; b++) for (let a = 0; a < w; a++) if (!dry(x + a, y + b)) return false; return true; };
  const items = [], put = (kind, x, y, wide, some = 0) => { const ok = whole(x, y, wide); if (ok) items.push({ kind, x: gate.x + x, y: gate.y + y, wide, some }); return ok; };
  if (!put('temple', -5, -17, 10)) put('shrine', -2, -7, 4, n & 3);
  put('market', 5, -7, 6); put('well', -5, 2, 2);
  put(n % 2 ? 'moot' : 'masks', n % 2 ? -11 : -12, n % 2 ? -8 : -9, n % 2 ? 6 : 7, n & 3);
  put('gate', 16, -1, 3);
  const many = 6 + Math.floor(luck(gate.x, gate.y, 61) * 9); let homes = 0; // from a hamlet to a small town
  for (const [i, [x, y]] of HOMES.entries()) if (homes < many && put('home', x, y, 3, Math.floor(luck(gate.x + i, gate.y, 62) * 12))) homes++;
  if (many > 8) put(['brewhouse', 'granary', 'mill', 'bakehouse', 'smithy'][Math.floor(luck(gate.x, gate.y, 63) * 5)], 5, 10, 4, n & 3);
  if (many > 7) put('field', -10, 10, 5, n % 6);
  const paved = new Set(), arms = ARMS.map(([a, b, most]) => { let k = 0; while (k < most && dry(a * (k + 1), b * (k + 1))) paved.add(`${gate.x + a * ++k},${gate.y + b * k}`); return { a, b, long: k }; });
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (dry(x, y)) paved.add(`${gate.x + x},${gate.y + y}`);
  return unknown ? null : { x: gate.x, y: gate.y, n, step: stepOf(...at, sea) || 1, items, paved, arms: arms.filter((a) => a.long > 2), homes, pairs: Math.max(1, Math.min(4, Math.floor(homes / 3))) };
}
export const inTown = (t, x, y) => beyond(x - t.x, y - t.y) === 0;
export const townAt = (towns, x, y) => towns.find((t) => inTown(t, x, y)) || null;
/** What stands on a square of a town, or nothing. */
export const houseAt = (towns, x, y) => townAt(towns, x, y)?.items.find((i) => x >= i.x && y >= i.y && x < i.x + i.wide && y < i.y + i.wide) || null;
/** Whether a house stands in the way of one step. Whoever is inside one already, because a town has grown there, can walk out. */
export function blocked(towns, x, y, dx, dy) {
  const to = houseAt(towns, x + dx, y + dy);
  return Boolean(to) && to !== houseAt(towns, x, y);
}
/** One step in a town. It slides along a wall, or it is no step at all: [0, 0]. */
export function past(towns, x, y, [dx, dy]) {
  if (!blocked(towns, x, y, dx, dy)) return [dx, dy];
  if (dx && dy) { if (!blocked(towns, x, y, dx, 0)) return [dx, 0]; if (!blocked(towns, x, y, 0, dy)) return [0, dy]; }
  return [0, 0];
}

// ---------- who walks there ----------

const SLOT = 14, GOES = 10; // seconds: a new walk begins after so many, and it lasts so long
/** A place in the streets of a town, picked by a number. */
function corner(t, k, slot) {
  if (!t.arms.length) return [0, 0];
  const arm = t.arms[Math.floor(luck(k * 7 + t.n, slot, 63) * t.arms.length)], far = 1 + Math.floor(luck(k, slot * 5 + t.n, 64) * (arm.long - 1));
  return [arm.a * far, arm.b * far];
}
/** Where somebody is at a time in seconds: a walk through the streets from one place to another, then a rest. `late` lets one run behind another. */
export function stroll(t, k, time, late = 0) {
  const now = time + k * 3.7, slot = Math.floor(now / SLOT), [ax, ay] = corner(t, k, slot), [bx, by] = corner(t, k, slot + 1);
  const straight = (ax && bx && !ay && !by) || (ay && by && !ax && !bx), legs = straight ? [[ax, ay], [bx, by]] : [[ax, ay], [0, 0], [bx, by]];
  const long = legs.slice(1).map(([x, y], i) => Math.abs(x - legs[i][0]) + Math.abs(y - legs[i][1])), all = long.reduce((n, l) => n + l, 0);
  const part = (now - slot * SLOT) / GOES, moves = part < 1 && all > 0; let left = Math.max(0, Math.min(1, part) * all - late), way = [0, 1];
  for (let i = 0; i < long.length; i++) {
    if (!long[i]) continue;
    const [x, y] = legs[i], dx = Math.sign(legs[i + 1][0] - x), dy = Math.sign(legs[i + 1][1] - y); way = [dx, dy];
    if (left <= long[i]) return { x: t.x + x + dx * left + 0.5, y: t.y + y + dy * left + 0.5, way, moves, slot };
    left -= long[i];
  }
  return { x: t.x + bx + 0.5, y: t.y + by + 0.5, way, moves: false, slot };
}
/** The people in the streets now: `{ x, y, way, moves, coat, n }`. */
export const people = (t, time) => Array.from({ length: Math.min(8, Math.ceil(t.homes / 2)) }, (_, k) => ({ ...stroll(t, k + 40, time), n: k + t.n, coat: ['#C8352F', '#2C62B4', '#3F8F4B', '#E9B23C', '#7A5AA0', '#2F8F83'][(k + t.n) % 6] }));
/** The strays of a town: pairs of a dog and a cat, more in a larger town. In every third walk the dog runs after the cat. */
export function pets(t, time) {
  return Array.from({ length: t.pairs }, (_, k) => {
    const cat = stroll(t, k, time), hunt = cat.slot % 3 === k % 3, dog = hunt ? stroll(t, k, time, 1.6) : stroll(t, k + 20, time);
    const doing = (a, sleeps) => (a.moves ? 'walk' : sleeps ? 'sleep' : 'sit'), side = ([a, b], s) => [b * s, a * s], c = side(cat.way, 0.28), d = side(dog.way, -0.28);
    return [{ kind: 'dog', coat: (k + t.n) % 4, ...dog, x: dog.x + (hunt ? c[0] : d[0]), y: dog.y + (hunt ? c[1] : d[1]), runs: hunt && dog.moves, doing: doing(dog, dog.slot % 4 === 1) },
      { kind: 'cat', coat: (k + t.n + (t.n >> 2)) % 4, ...cat, x: cat.x + c[0], y: cat.y + c[1], runs: hunt && cat.moves, doing: doing(cat, cat.slot % 4 === 2) }];
  }).flat();
}
