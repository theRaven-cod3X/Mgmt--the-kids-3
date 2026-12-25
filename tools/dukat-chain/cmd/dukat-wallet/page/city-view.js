// Display choices only. No extra fields in the saved city and no use of the simulation's random stream.
import { GOALS, KINDS, SIZE, STAGES, angry, doing, fed, fit, ground, hinder, network, people, supply, wide } from './city-rules.js';
import { STEPS, closed, hindered, knows } from './craft.js';
import { TROUBLES } from './polis.js';

const seasons = [
  { name: 'Spring', rise: 6, grass: '#8CC05E', slope: '#A8BE68', forest: '#639551', leaves: ['#558B58', '#7CAD63', '#A1CA70'] },
  { name: 'Summer', rise: 5, grass: '#7FB04F', slope: '#A9BB59', forest: '#618646', leaves: ['#3E7448', '#60904F', '#8DAE55'] },
  { name: 'Autumn', rise: 6.5, grass: '#B5A458', slope: '#CB944F', forest: '#926E42', leaves: ['#A2482B', '#D46B2D', '#F6AE41'] },
  { name: 'Winter', rise: 8, grass: '#D5E4E6', slope: '#A9C3CE', forest: '#809E9B', leaves: ['#607F84', '#93B3BD', '#FFFFFF'] },
];
const smooth = (x) => { const f = Math.max(0, Math.min(1, x)); return f * f * (3 - 2 * f); };

export function daylight(minutes, enabled = true) {
  const day = Math.floor(minutes / 1440), season = seasons[Math.floor(day / 7) % seasons.length] || seasons[0];
  const hour = enabled ? minutes / 60 % 24 : 12;
  const sun = Math.min(hour, 24 - hour) - season.rise;
  const dark = 1 - smooth((sun + 1.5) / 3);
  const warmth = smooth((sun + 1.5) / 1.8) * (1 - smooth((sun - 0.3) / 3));
  return { day: day + 1, season, hour, dark, warmth, west: hour > 12 };
}

/** What the streets show now, in a few words. */
export function streets(city) {
  const homes = city.items.filter(angry).length, resting = city.items.filter((i) => i.hurt).length, trouble = city.polis?.trouble;
  return [city.party && 'Feast', trouble && `${TROUBLES[trouble.kind].name} tomorrow at dawn`, city.polis?.flood > city.minutes && 'High water', homes && `${homes} angry ${homes === 1 ? 'home' : 'homes'}`,
    resting && `${resting} ${resting === 1 ? 'work rests' : 'works rest'}`].filter(Boolean).join(' · ');
}

const CRAFTS = [['mill', 'Build a mill. Flour is the way to bread.'], ['bakehouse', 'Build a bakehouse and bake bread.'], ['sawmill', 'Build a sawmill for boards.'], ['smithy', 'Build a smithy for tools.'], ['lodge', 'Build a hunting lodge beside the forest.'], ['smokehouse', 'Build a smokehouse. The sports hall needs its food.'], ['sports', 'Build a sports hall.']];
// The first suggestions lead to a preview. An inspection never buys or removes anything.
export function nextStep(city) {
  const has = (kind) => city.items.some((i) => i.kind === kind), homes = city.items.filter((i) => i.kind === 'home'), done = homes.filter((h) => !h.left), p = city.polis;
  const work = (kind, text) => {
    const short = Object.entries(KINDS[kind].cost).find(([g, n]) => city.goods[g] < n);
    if (short) return { text: `${KINDS[kind].name} needs ${Math.ceil(short[1] - city.goods[short[0]])} more ${short[0]}.`, dialog: 'store-box' };
    if (['academy', 'sports'].includes(kind) && !suggestion(city, kind)) return { text: `No road can reach a place for ${kind === 'academy' ? 'an academy' : 'a sports hall'}. Take down something beside the road.` };
    return { kind, text };
  };
  if (!has('farm')) return work('farm', 'Grow grain on fertile soil.');
  if (p?.trouble) return { text: `${TROUBLES[p.trouble.kind].name} tomorrow. Two people have advice.`, dialog: 'hall-box' };
  const far = done.find((h) => !supply(city, h));
  if (far) return { item: far, text: 'No road leads to this home.' };
  if (city.goods.grain < 1 && city.goods.bread < 1 && done.length) return { text: 'The grain is gone. Look at your fields and roads.', dialog: 'store-box' };
  const unhappy = done.find(angry);
  if (unhappy) return { item: unhappy, text: 'See why this home is angry.' };
  if (!has('camp')) return work('camp', 'Cut timber beside the forest.');
  if (!has('quarry')) return work('quarry', 'Quarry stone on bare rock.');
  if (p?.asks.length) return { text: p.asks.length > 1 ? 'Two families ask you for something.' : 'A family asks you for something.', dialog: 'hall-box' };
  const cut = city.items.find((i) => !i.left && KINDS[i.kind]?.uses && !network(city).met.has(i.id));
  if (cut) return { text: `Build a road from the ${KINDS[cut.kind].name.toLowerCase()} to the market square.` };
  if (has('academy')) { // a crowded home can wait, and some mayors like it that way
    if (Object.keys(STEPS).some((s) => !hindered(city, s))) return { text: 'Your academy can learn something new.', dialog: 'study-box' };
    for (const [kind, text] of CRAFTS) if (!has(kind) && !closed(city, kind) && (!['lodge', 'smokehouse'].includes(kind) || knows(city, 'games'))) return work(kind, text);
    const baker = city.items.find((i) => i.kind === 'bakehouse' && !i.left), cakes = STEPS.games.cost.cakes;
    if (baker && knows(city, 'graft') && !knows(city, 'games') && !city.study && !baker.bakes && city.goods.cakes < cakes) return { text: `Tap the bakehouse and bake ${cakes} cakes. The academy wants them for “Games”.` };
    if (baker?.bakes && (city.goods.cakes >= cakes || knows(city, 'games')) && city.goods.bread < 12 && city.goods.cakes >= 60) return { text: 'Cakes enough. Tap the bakehouse and bake bread again.' };
  }
  const crowded = !city.party && done.find((i) => doing(city, i).word === 'crowded');
  if (crowded) return { item: crowded, text: 'Too many homes touch this one.' };
  if (!city.best && homes.length < 6) return work('home', 'Give each home two or three neighbours.');
  if (!has('well')) return work('well', 'Dig a well near the homes.');
  if (!city.best) return { text: `A village needs ${STAGES[1].from} people. You have ${people(city)}.`, dialog: 'hall-box' };
  if (!has('orchard')) return work('orchard', 'Plant an orchard between painted houses.');
  if (!p?.law) return { text: 'Your people wait for a law.', dialog: 'hall-box' };
  if (!has('academy')) return work('academy', 'Build an academy. It learns new crafts.');
  const goal = GOALS.find((g) => !city.done.includes(g.id));
  return goal ? { text: goal.text, dialog: 'goal-box' } : { text: 'Meet your citizens.', dialog: 'folk-box' };
}

// Prefer the market road and the missing corner of the starting block. Always go through
// the same snap and placement checks as a press on the map, including in an older city.
const sites = {
  farm: [[50, 66]], camp: [[28, 41]], lodge: [[28, 41]], quarry: [[31, 14]],
  home: [[55, 48], [58, 48], [58, 45]], // with the first three a ring, and room for an orchard inside
  well: [[52, 49]], orchard: [[55, 45]],
  ...Object.fromEntries(['academy', ...CRAFTS.map(([k]) => k)].filter((k) => k !== 'lodge').map((k) => [k, [[47, 53]]])), // beside a road, as close to the market square as there is room
};
/** Where a road to the market square is, or could still be built. */
function reach(city) {
  const seen = new Uint8Array(SIZE * SIZE), { roads } = network(city), todo = []; roads.forEach((r, k) => { if (r) { seen[k] = 1; todo.push(k); } });
  while (todo.length) { const k = todo.pop(), x = k % SIZE, y = Math.floor(k / SIZE); for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (a >= 0 && b >= 0 && a < SIZE && b < SIZE && !seen[b * SIZE + a] && !hinder(city, 'road', a, b)) { seen[b * SIZE + a] = 1; todo.push(b * SIZE + a); } }
  return seen;
}
/** The five plots after each end of a road. Pip keeps them free, so that a road can always go on. */
function onward(city) {
  const { roads } = network(city), on = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE && (roads[y * SIZE + x] || city.items.some((i) => i.kind === 'market' && x >= i.x && y >= i.y && x < i.x + wide('market') && y < i.y + wide('market'))), out = [];
  roads.forEach((r, k) => { if (!r) return; const x = k % SIZE, y = Math.floor(k / SIZE), from = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => on(x + a, y + b)); if (from.length === 1) for (let n = 1; n < 6; n++) out.push([x - from[0][0] * n, y - from[0][1] * n]); });
  return out;
}
/** If a building there would touch one of these roads. */
function roadside(roads, kind, x, y) { const w = wide(kind); for (let k = 0; k < w; k++) for (const [a, b] of [[x + k, y - 1], [x + k, y + w], [x - 1, y + k], [x + w, y + k]]) if (a >= 0 && b >= 0 && a < SIZE && b < SIZE && roads[b * SIZE + a]) return true; return false; }
/** A good place for a home: `least` to three others touch it, it can be reached, and nobody there gets too many neighbours. */
function neighbourly(city, x, y, least) {
  const homes = city.items.filter((i) => i.kind === 'home'), touch = (h, u, v) => Math.abs(h.x - u) <= 3 && Math.abs(h.y - v) <= 3, near = homes.filter((h) => touch(h, x, y));
  return near.length >= least && near.length < 4 && supply(city, { x, y }) && near.every((h) => homes.filter((o) => touch(o, h.x, h.y)).length < 4); // it touches itself
}
export function suggestion(city, kind) {
  const anchors = sites[kind], crafts = kind === 'academy' || kind !== 'lodge' && CRAFTS.some(([k]) => k === kind), half = Math.floor(wide(kind) / 2);
  if (!anchors) return null;
  const roads = crafts && network(city).roads, ends = kind === 'road' ? [] : onward(city), w = wide(kind);
  const test = (x, y, least = 1, by = roads) => {
    if (kind === 'farm' && ground(x, y)?.ground !== 'soil') return null;
    if (hinder(city, kind, x - half, y - half)) return null;
    const [a, b] = fit(city, kind, x, y);
    if (kind === 'farm' && ground(a + half, b + half).ground !== 'soil') return null;
    if (kind === 'home' && !neighbourly(city, a, b, least)) return null;
    if (ends.some(([u, v]) => u >= a && v >= b && u < a + w && v < b + w)) return null;
    if (crafts && !roadside(by, kind, a, b)) return null;
    return { x, y };
  };
  for (const [x, y] of anchors) {
    const spot = test(x, y);
    if (spot) return spot;
  }
  const [[cx, cy]] = anchors;
  for (const [least, by] of kind === 'home' ? [[2], [1]] : crafts ? [[1, () => roads], [1, () => reach(city)]] : [[1]]) for (let r = 1, near = by?.(); r < SIZE; r++) for (let k = -r; k <= r; k++) {
    for (const [x, y] of [[cx + k, cy - r], [cx + k, cy + r], [cx - r, cy + k], [cx + r, cy + k]]) {
      const spot = test(x, y, least, near);
      if (spot) return spot;
    }
  }
  return null;
}

// Skip even the main canvas blit when time passes but nothing visible has changed.
export function stillFrame(city, night) {
  const { season, dark, warmth, west, hour } = daylight(city.minutes, night);
  const light = [season.name, dark, warmth, warmth && west, dark && hour > 16 && hour < 23];
  const items = city.items.map((i) => [i.id, i.left, !!i.people, angry(i), !!i.hurt, !!i.rest, !!i.beast, !!i.shut].join());
  const walkers = city.walkers.map((w) => [w.kind, w.from, w.trail.at(-1), w.cart, w.load && Object.keys(w.load)[0]].join());
  return [light, city.best, !fed(city), city.polis?.flood > city.minutes, city.polis?.trouble?.kind, city.polis?.asks.length, city.folk?.seed, !!city.party, items, walkers].join('|');
}
