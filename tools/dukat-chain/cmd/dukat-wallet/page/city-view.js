// Display choices only. No extra fields in the saved city and no use of the simulation's random stream.
import { GOALS, KINDS, SIZE, STAGES, angry, doing, fit, ground, hinder, people, ruined, wide } from './city-rules.js';

const seasons = [
  { name: 'Spring', rise: 6, grass: '#8FBD66', slope: '#A8BE68', forest: '#639551', leaves: ['#558B58', '#7CAD63', '#A1CA70'] },
  { name: 'Summer', rise: 5, grass: '#B3BD63', slope: '#C9B55D', forest: '#618646', leaves: ['#3E7448', '#60904F', '#8DAE55'] },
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

export function streets(city) {
  const homes = city.items.filter(angry).length;
  const trouble = city.walkers.filter((w) => w.kind === 'trouble').length;
  const damage = city.items.filter((i) => i.hurt).length;
  return [city.party && 'Festival', homes && `${homes} angry ${homes === 1 ? 'home' : 'homes'}`,
    trouble && `${trouble} ${trouble === 1 ? 'troublemaker' : 'troublemakers'}`, damage && `${damage} damaged ${damage === 1 ? 'work' : 'works'}`].filter(Boolean).join(' · ');
}

// The first suggestions lead to a preview. An inspection never buys or removes anything.
export function nextStep(city) {
  const has = (kind) => city.items.some((i) => i.kind === kind);
  const homes = city.items.filter((i) => i.kind === 'home');
  const work = (kind, text) => {
    const short = Object.entries(KINDS[kind].cost).find(([g, n]) => city.goods[g] < n);
    if (short) return { text: `${KINDS[kind].name} needs ${Math.ceil(short[1] - city.goods[short[0]])} more ${short[0]}.`, dialog: 'store-box' };
    return { kind, text };
  };
  if (!has('farm')) return work('farm', 'Grow grain on fertile soil.');
  const hungry = homes.find((h) => !h.left && !h.larder.grain);
  if (hungry) return { item: hungry, text: city.goods.grain < 1 ? 'This home needs grain.' : 'Check the road to this hungry home.' };
  const unhappy = homes.find(angry);
  if (unhappy) return { item: unhappy, text: 'See why this home is angry.' };
  if (!has('camp')) return work('camp', 'Cut lumber beside the forest.');
  if (!has('quarry')) return work('quarry', 'Quarry stone on bare rock.');
  const crowded = !city.party && homes.find((i) => !i.left && doing(city, i).word === 'crowded');
  if (crowded) return { item: crowded, text: 'Try a garden beside this crowded home.' };
  if (!city.best && homes.length < 8) return work('home', 'Group four homes in a square.');
  if (!has('well')) return work('well', 'Dig a well near the homes.');
  if (!city.best) return { text: `A village needs ${STAGES[1].from} people. You have ${people(city)}.`, dialog: 'hall-box' };
  if (!has('bakery')) return work('bakery', 'Bake bread to help homes grow.');
  const goal = GOALS.find((g) => !city.done.includes(g.id));
  return goal ? { text: goal.text, dialog: 'goal-box' } : { text: 'Meet your citizens.', dialog: 'folk-box' };
}

// Prefer the market road and the missing corner of the starting block. Always go through
// the same snap and placement checks as a press on the map, including in an older city.
const sites = {
  farm: [[50, 66]], camp: [[28, 41]], quarry: [[31, 14]],
  home: [[55, 45], [52, 50], [55, 50], [52, 53], [55, 53]],
  well: [[52, 48]], bakery: [[48, 52]],
};
export function suggestion(city, kind) {
  const anchors = sites[kind], half = Math.floor(wide(kind) / 2);
  if (!anchors) return null;
  const test = (x, y) => {
    if (kind === 'farm' && ground(x, y)?.ground !== 'soil') return null;
    if (hinder(city, kind, x - half, y - half)) return null;
    const [a, b] = fit(city, kind, x, y);
    if (kind === 'farm' && ground(a + half, b + half).ground !== 'soil') return null;
    return { x, y };
  };
  for (const [x, y] of anchors) {
    const spot = test(x, y);
    if (spot) return spot;
  }
  const [[cx, cy]] = anchors;
  for (let r = 1; r < SIZE; r++) for (let k = -r; k <= r; k++) {
    for (const [x, y] of [[cx + k, cy - r], [cx + k, cy + r], [cx - r, cy + k], [cx + r, cy + k]]) {
      const spot = test(x, y);
      if (spot) return spot;
    }
  }
  return null;
}

// A per-item footprint lets the picture show several proposed sizes together.
export function footprint(i) {
  if (['spikes', 'wall', 'toll', 'tower'].includes(i.kind)) {
    const n = i.wide ?? i.w;
    if (Number.isInteger(n) && n > 0 && n <= SIZE) return n;
    if (!KINDS[i.kind]) return 1;
  }
  return wide(i.kind);
}

// Skip even the main canvas blit when time passes but nothing visible has changed.
export function stillFrame(city, night) {
  const { season, dark, warmth, west, hour } = daylight(city.minutes, night);
  const light = [season.name, dark, warmth, warmth && west, dark && hour > 16 && hour < 23];
  const items = city.items.map((i) => [i.id, i.kind, i.x, i.y, footprint(i), i.left, i.level, !!i.people, i.kind === 'home' && ruined(i), angry(i), !!i.hurt, !!i.rest, !!i.post, i.shut === true, i.larder?.grain <= 0].join());
  const walkers = city.walkers.map((w) => [w.kind, w.from, w.trail.at(-1), w.cart, w.load && Object.keys(w.load)[0]].join());
  return [light, city.best, city.folk?.seed, !!city.party, items, walkers].join('|');
}
