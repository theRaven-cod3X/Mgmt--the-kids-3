// The rules of a city, without any picture: what may stand where, what it costs, and what happens as time goes by.
// The Game of Life runs through the streets: a home with two or three homes around it thrives, alone it fades, crowded
// it grumbles. Sellers carry food along the roads, and homes grow or decay with what they bring. This is for trying out. Nothing here is on the chain, and all numbers are first proposals.

// One square of the big world is 9 by 9 fine squares here. Pictures are made of the fine ones. Building goes by plots of
// 3 by 3 of them, so a square of the world is 3 by 3 plots: a road is one plot wide and a home three.
export const FINE = 9; // fine squares along a square of the world
export const PLOTS = 3; // plots along a square of the world
export const SIZE = 96; // plots each way, which is 32 squares of the world and 288 fine ones
const STEP = 5; // minutes that are worked out at once

export const GOODS = ['grain', 'lumber', 'stone', 'bread', 'fish', 'planks', 'wool', 'cloth', 'clay', 'vases', 'grapes', 'wine', 'olives', 'oil', 'marble', 'copper', 'bronze', 'iron', 'tools', 'gold'];
export const STAGES = [{ name: 'Camp', from: 0, builders: 2 }, { name: 'Village', from: 30, builders: 3 }, { name: 'Town', from: 80, builders: 4 }, { name: 'City', from: 160, builders: 5 }];

/** What can be built. `on` names the grounds, `time` is in minutes, `stage` is when it opens, `hands` are the people it
 * needs, `gives` is what it wins in an hour with all of them. */
export const KINDS = {
  home: { name: 'Home', wide: 3, about: 'Begins as a shack and grows. It wants two or three homes beside it, and a road at most three plots away.', cost: { lumber: 10, stone: 5 }, time: 35 },
  road: { name: 'Road', wide: 1, about: 'Carts and sellers need it. A cart on a road carries twice as much and goes three times as fast as a worker across the grass.', cost: { stone: 0.25 }, time: 5 },
  stall: { name: 'Food market', wide: 3, about: 'Sends out a seller, who walks 42 plots of road and fills the larders on the way. It needs a road to the great market.', cost: { lumber: 20, stone: 10 }, time: 60, hands: 2 },
  well: { name: 'Well', wide: 2, about: 'Water for homes up to twelve plots away. A lonely home next to it counts one neighbour more.', cost: { stone: 10 }, time: 30 },
  garden: { name: 'Garden', wide: 2, about: 'A home next to it counts one neighbour less, if it has too many.', cost: { lumber: 5 }, time: 20 },
  farm: { name: 'Farm', wide: 5, about: 'Grain. Dark, fertile soil gives twice as much as grass.', cost: { lumber: 15 }, time: 45, on: ['soil', 'grass'], hands: 4, gives: { grain: 4 } },
  camp: { name: 'Lumber camp', wide: 4, about: 'Lumber. It has to stand beside a forest.', cost: { lumber: 10 }, time: 45, hands: 3, gives: { lumber: 4 } },
  quarry: { name: 'Quarry', wide: 4, about: 'Stone, from bare rock.', cost: { lumber: 20 }, time: 60, on: ['rock'], hands: 4, gives: { stone: 2.5 } },
  granary: { name: 'Granary', wide: 4, about: 'Room for 300 more of every good. Workers bring their goods here if it is closer than the market.', cost: { lumber: 40, stone: 20 }, time: 120 },
  watch: { name: 'Watch house', wide: 3, about: 'Sends out a guard, who walks 42 plots of road and brings troublemakers home.', cost: { lumber: 20, stone: 20 }, time: 90, hands: 2 },
  quay: { name: 'Quay', wide: 4, about: 'Merchants land here and swap goods for goods, three times a day at most. It stands on the beach and needs a road to the market.', cost: { lumber: 40, stone: 40, planks: 10 }, time: 240, on: ['beach'], hands: 2, stage: 1 },
  shrine: { name: 'Shrine', wide: 4, about: 'Homes up to nine plots away stay fairly content while they have food. Villas want one nearby.', cost: { lumber: 20, stone: 30 }, time: 180 },
  bakery: { name: 'Bakery', wide: 4, about: 'Bakes bread from grain. Houses need it.', cost: { lumber: 25, stone: 15 }, time: 90, hands: 3, takes: { grain: 3 }, gives: { bread: 4 }, stage: 1 },
  fishery: { name: 'Fishery', wide: 4, about: 'Fish from the bay. It stands on the beach. Town houses need it.', cost: { lumber: 20 }, time: 60, on: ['beach'], hands: 3, gives: { fish: 3 } },
  pasture: { name: 'Pasture', wide: 5, about: 'Sheep, and wool from them. A weavery makes cloth of it.', cost: { lumber: 20 }, time: 60, on: ['grass', 'slope'], hands: 2, gives: { wool: 2 }, stage: 1 },
  weavery: { name: 'Weavery', wide: 4, about: 'Weaves cloth from wool. Town houses need it.', cost: { lumber: 20, planks: 10, stone: 10 }, time: 120, hands: 2, takes: { wool: 3 }, gives: { cloth: 2 }, stage: 1 },
  claypit: { name: 'Clay pit', wide: 4, about: 'Clay, from fertile soil or the beach. A pottery makes vases of it.', cost: { lumber: 15 }, time: 60, on: ['soil', 'beach'], hands: 2, gives: { clay: 1.5 }, stage: 1 },
  pottery: { name: 'Pottery', wide: 4, about: 'Makes painted vases from clay. Mansions need them.', cost: { lumber: 30, planks: 10, stone: 20 }, time: 150, hands: 3, takes: { clay: 2 }, gives: { vases: 1 }, stage: 2 },
  sawmill: { name: 'Sawmill', wide: 4, about: 'Cuts lumber into planks, for fine buildings and tools.', cost: { lumber: 30, stone: 10 }, time: 90, hands: 3, takes: { lumber: 2 }, gives: { planks: 2 }, stage: 1 },
  vineyard: { name: 'Vineyard', wide: 5, about: 'Grapes, on a sunny slope. A winepress makes wine of them.', cost: { lumber: 30 }, time: 120, on: ['slope'], hands: 4, gives: { grapes: 2 }, stage: 1 },
  winepress: { name: 'Winepress', wide: 4, about: 'Two grapes make one wine. Mansions and festivals need it.', cost: { lumber: 20, planks: 10, stone: 10 }, time: 120, hands: 2, takes: { grapes: 4 }, gives: { wine: 2 }, stage: 1 },
  grove: { name: 'Olive grove', wide: 5, about: 'Olives, on grass or a slope. An oil press makes oil of them.', cost: { lumber: 30 }, time: 180, on: ['grass', 'slope'], hands: 3, gives: { olives: 2 }, stage: 1 },
  oilpress: { name: 'Oil press', wide: 4, about: 'Two olives make one oil. Villas need it.', cost: { lumber: 20, planks: 10, stone: 20 }, time: 120, hands: 2, takes: { olives: 4 }, gives: { oil: 2 }, stage: 1 },
  marble: { name: 'Marble quarry', wide: 4, about: 'Marble, from the white rock at the foot of the mountain.', cost: { lumber: 30, planks: 20 }, time: 240, on: ['marble'], hands: 6, gives: { marble: 0.8 }, stage: 1 },
  copper: { name: 'Copper mine', wide: 4, about: 'Copper, from the reddish rock. A forge makes bronze of it.', cost: { lumber: 60, stone: 20 }, time: 360, on: ['copper'], hands: 6, gives: { copper: 0.8 }, stage: 2 },
  forge: { name: 'Forge', wide: 4, about: 'Turns copper into bronze.', cost: { lumber: 40, stone: 60 }, time: 240, hands: 4, takes: { copper: 1 }, gives: { bronze: 1 }, stage: 2 },
  iron: { name: 'Iron mine', wide: 4, about: 'Iron, from the dark rock. A smithy makes tools of it.', cost: { lumber: 60, stone: 20 }, time: 360, on: ['iron'], hands: 6, gives: { iron: 0.8 }, stage: 2 },
  smithy: { name: 'Smithy', wide: 4, about: 'Makes tools from iron and planks. While there are tools, all work goes a quarter faster.', cost: { lumber: 30, stone: 40, planks: 20 }, time: 240, hands: 3, takes: { iron: 0.5, planks: 0.5 }, gives: { tools: 1 }, stage: 2 },
  theatre: { name: 'Theatre', wide: 7, about: 'Homes up to 18 plots away stay content while they have food. Its players walk 42 plots of road and play at the doors. Mansions want to see them.', cost: { lumber: 40, planks: 40, marble: 40, oil: 30 }, time: 480, stage: 2 },
  gold: { name: 'Gold mine', wide: 4, about: 'Gold, from the few veins near the peak. It is a good, not a coin.', cost: { planks: 50, stone: 60, tools: 10 }, time: 720, on: ['gold'], hands: 8, gives: { gold: 0.3 }, stage: 3 },
  temple: { name: 'Great temple', wide: 10, about: 'Two days of work, and the pride of the whole coast. With its blessing everything that grows gives a quarter more.', cost: { planks: 80, marble: 150, bronze: 40, gold: 60 }, time: 2880, stage: 3 },
};
/** What a home can become. `needs` is what it must have for that, besides what the steps before it need. */
export const HOMES = [
  { name: 'Shack', people: 3, needs: [] },
  { name: 'Cottage', people: 5, needs: ['grain'] },
  { name: 'House', people: 7, needs: ['bread', 'water'] },
  { name: 'Town house', people: 8, needs: ['fish', 'cloth'] },
  { name: 'Villa', people: 10, needs: ['oil', 'calm', 'beauty'] },
  { name: 'Mansion', people: 12, needs: ['wine', 'vases', 'play'] },
];
export const NEEDS = { grain: 'grain', bread: 'bread', water: 'a well up to twelve plots away', fish: 'fish', cloth: 'cloth', oil: 'olive oil', calm: 'content people', wine: 'wine', vases: 'painted vases', beauty: 'a shrine nearby', play: 'players from a theatre at the door' };
export const TAXES = [{ name: 'None', rate: 0, mood: 1 }, { name: 'Fair', rate: 1, mood: 0 }, { name: 'Heavy', rate: 2, mood: -3 }]; // mood: what it does to it in an hour
const EATS = [['grain', 0.04, 0], ['bread', 0.03, 2], ['fish', 0.02, 3], ['cloth', 0.01, 3], ['oil', 0.01, 4], ['wine', 0.01, 5], ['vases', 0.005, 5]]; // a person in an hour, from which step on
export const REACH = 42; // plots a seller or a guard walks before turning back
const PACE = 10; // minutes for a square of the world, three plots
const LARDER = 3 * 24; // hours a full larder lasts
export const CART = 12, SACK = 6; // what a cart and a worker on foot can carry
const WEAR = 0.02; // tools that a work uses up in an hour
const ANGRY = 20; // below this somebody from the home makes trouble
const MARKET = { x: 44, y: 44, wide: 6 };
const NEAR = { well: 12, shrine: 9, theatre: 18, seller: 3 }; // plots between, at most
export const GROUNDS = { sea: 'Sea', beach: 'Beach', grass: 'Grass', soil: 'Fertile soil', slope: 'Sunny slope', forest: 'Forest', rock: 'Bare rock', marble: 'White rock with marble', copper: 'Reddish rock with copper', iron: 'Dark rock with iron', gold: 'Rock with a vein of gold' };

const wave = (n, k) => Math.sin(n * 1.7 + k) * 0.6 + Math.sin(n * 0.6 + k * 2) * 0.7;
const VEINS = { marble: [[8, 1], [9, 1], [1, 9]], copper: [[1, 6], [2, 5]], iron: [[5, 2], [6, 1]], gold: [[1, 1], [2, 0]] }; // blocks of 4 by 4 plots
const slant = (x, y) => x + y + wave(x - y, 1);
const steep = (far) => (far < 11 ? 4 + 2 * Math.floor((11 - far) / 3) : far < 18 ? 3 : 2);
/** The valley, plot by plot: mountains in the north, slopes below them, a forest in the west, the sea in the east. */
export const LAND = Array.from({ length: SIZE * SIZE }, (_, i) => {
  const a = i % SIZE, b = Math.floor(i / SIZE), x = (a + 0.5) / 4 - 0.5, y = (b + 0.5) / 4 - 0.5, far = slant(x, y);
  for (const [ground, places] of Object.entries(VEINS)) for (const [u, v] of places) if (a >> 2 === u && b >> 2 === v) return { ground, height: steep(slant(u, v)) };
  const shore = 20.4 + wave(y, 3) * 0.8;
  if (x > shore) return { ground: 'sea', height: 0 };
  if (x > shore - 1.8 && far > 12) return { ground: 'beach', height: 1 };
  const ground = far < 11 ? 'rock' : far < 17 && x > y - 4 ? 'slope' : x + wave(y, 5) < 5.5 && y > 8.5 ? 'forest' : x > 8.5 && x < 17.5 && y > 15.5 && y < 21.5 ? 'soil' : 'grass';
  return { ground, height: steep(far) };
});
const inside = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE;
export const ground = (x, y) => (inside(x, y) ? LAND[y * SIZE + x] : null);

const settlers = () => ({ mood: 60, people: 0, level: 0, up: 0, down: 0, larder: { ...Object.fromEntries(EATS.map(([g]) => [g, 0])), grain: 8 } });
/** A new camp: a market, three homes and what the ship brought. */
export function fresh() {
  const city = { v: 5, minutes: 480, best: 0, party: 0, next: 1, tax: 1, paid: 0, turn: 0, walkers: [], done: [], swaps: { day: 1, gone: [] }, goods: Object.fromEntries(GOODS.map((g) => [g, 0])), items: [] };
  Object.assign(city.goods, { grain: 120, lumber: 160, stone: 90 });
  city.items.push({ id: city.next++, kind: 'market', x: MARKET.x, y: MARKET.y, left: 0 });
  for (const [x, y] of [[51, 41], [54, 41], [51, 44]]) city.items.push({ id: city.next++, kind: 'home', x, y, left: 0, ...settlers(), level: 1, people: 4 });
  for (let x = 50, y = 41; y < 55; y++) city.items.push({ id: city.next++, kind: 'road', x, y, left: 0 });
  return city;
}
export const wide = (kind) => (kind === 'market' ? MARKET.wide : KINDS[kind].wide || 1);
const plans = new WeakMap();
/** Which item stands on which plot. It is worked out anew when something was built or taken away. */
function plan(city) {
  let p = plans.get(city.items);
  if (p?.length !== city.items.length) {
    p = { length: city.items.length, on: new Array(SIZE * SIZE) };
    for (const i of city.items) { const w = wide(i.kind); for (let v = 0; v < w; v++) for (let u = 0; u < w; u++) if (inside(i.x + u, i.y + v)) p.on[(i.y + v) * SIZE + i.x + u] ??= i; }
    plans.set(city.items, p);
  }
  return p.on;
}
/** What stands on a plot, or undefined. */
export const what = (city, x, y) => (inside(x, y) ? plan(city)[y * SIZE + x] : undefined);
/** If at most so many plots lie between an item and a block of `w` by `w` plots. */
const near = (a, x, y, far = 0, w = 1) => { const n = wide(a.kind); return x + w >= a.x - far && y + w >= a.y - far && x <= a.x + n + far && y <= a.y + n + far; };
export const close = (a, home, far) => near(a, home.x, home.y, far, wide('home'));
const about = (city, home, kind) => city.items.filter((i) => i.kind === kind && !i.left && i !== home && close(i, home, 0)).length;

/** How a home is doing: how many neighbours it has, what wells and gardens make of that, and the word for it. */
export function doing(city, home) {
  const homes = about(city, home, 'home');
  let count = homes;
  if (count < 2) count = Math.min(2, count + about(city, home, 'well'));
  if (count > 3) count = Math.max(3, count - about(city, home, 'garden'));
  return { homes, count, word: count < 2 ? 'fades' : count > 3 ? 'crowded' : 'thrives' };
}
export const people = (city) => city.items.reduce((n, i) => n + (i.people || 0), 0);
export const needed = (city) => city.items.reduce((n, i) => n + (i.left ? 0 : KINDS[i.kind]?.hands || 0), 0);
export const room = (city) => 300 + 300 * city.items.filter((i) => i.kind === 'granary' && !i.left).length;

const has = (city, home, need) => {
  if (need === 'calm') return home.mood >= 50;
  if (need === 'water') return city.items.some((i) => i.kind === 'well' && !i.left && close(i, home, NEAR.well));
  if (need === 'beauty') return city.items.some((i) => i.kind === 'shrine' && !i.left && close(i, home, NEAR.shrine));
  if (need === 'play') return (home.play || 0) > city.minutes;
  return home.larder[need] > 0;
};
/** What a home lacks to be of this step. */
export const lacks = (city, home, level) => HOMES.slice(0, level + 1).flatMap((h) => h.needs).filter((n) => !has(city, home, n));
export const ruined = (home) => !home.left && !home.people && !home.level && home.mood < 10;
export const angry = (home) => !home.left && home.people > 0 && home.mood < ANGRY;
/** What all homes use up in an hour. */
export function wants(city) {
  const out = Object.fromEntries(GOODS.map((g) => [g, 0]));
  for (const h of city.items) if (h.kind === 'home') for (const [g, n, from] of EATS) if (h.level >= from) out[g] += h.people * n;
  return out;
}
/** What a work has ready for a carrier, and what it still has to work with. */
export const pile = (i) => i.pile || 0;
export const stock = (i, g) => i.stock?.[g] || 0;
/** The gold that the homes give in a day, as things are now. Content people in fine homes give most. */
export const tax = (city) => city.items.reduce((n, h) => n + (h.kind === 'home' && h.mood >= 35 ? h.people * h.level * h.mood * 0.00017 : 0), 0) * TAXES[city.tax].rate;

const beside = (a) => { const w = wide(a.kind), out = []; for (let k = 0; k < w; k++) out.push([a.x + k, a.y - 1], [a.x + k, a.y + w], [a.x - 1, a.y + k], [a.x + w, a.y + k]); return out; };
/** The works that a road joins to the market. A road leads on to the four plots beside it. */
export function joined(city) {
  const roads = new Map(city.items.filter((i) => i.kind === 'road' && !i.left).map((i) => [i.y * SIZE + i.x, i]));
  const market = city.items.find((i) => i.kind === 'market');
  const seen = new Set(), todo = [market], met = new Set();
  while (todo.length) for (const [x, y] of beside(todo.pop())) {
    if (!inside(x, y)) continue;
    const at = y * SIZE + x, road = roads.get(at);
    if (road && !seen.has(at)) { seen.add(at); todo.push(road); }
    if (!road) { const item = what(city, x, y); if (item) met.add(item.id); }
  }
  return met;
}
const GROWS = ['farm', 'vineyard', 'grove', 'pasture'];
const making = (city) => { const wanted = needed(city), share = wanted ? Math.min(1, people(city) / wanted) : 1; const blessed = city.items.some((i) => i.kind === 'temple' && !i.left); return (i) => (i.left || i.hurt || i.rest ? 0 : share * (blessed && GROWS.includes(i.kind) ? 1.25 : 1) * (i.kind === 'farm' && ground(i.x + 2, i.y + 2).ground !== 'soil' ? 0.5 : 1) * (city.goods.tools > 0 && i.kind !== 'smithy' ? 1.25 : 1)); };
/** What every work brings to the store in an hour, and takes from it, as things are now. A slow way there makes it less. */
export function flows(city) {
  const speed = making(city), out = Object.fromEntries(GOODS.map((g) => [g, 0]));
  let works = 0;
  for (const i of city.items) {
    const k = KINDS[i.kind];
    if (!k?.gives) continue;
    let much = speed(i); if (much) works++;
    const [, most] = Object.entries(k.gives)[0];
    if (i.leg) much = Math.min(much, (i.cart ? CART : SACK) / Math.max(0.5, i.leg / 30) / most);
    if (k.takes && Object.keys(k.takes).some((g) => city.goods[g] < 0.5 && stock(i, g) < 0.5)) much = 0;
    for (const [g, n] of Object.entries(k.takes || {})) out[g] -= n * much;
    for (const [g, n] of Object.entries(k.gives)) out[g] += n * much;
  }
  if (city.goods.tools > 0) out.tools -= works * WEAR;
  return out;
}
/** Minutes that a worker on foot needs for a square of the world, which are thirds of a minute for a plot, and for each step
 * up or down. A cart needs 5 on a road. */
const CARTS = 5, FOOT = { road: 10, grass: 15, soil: 15, beach: 20, slope: 20, forest: 30, rock: 30, house: 40, climb: 15 };
const foot = (city, taken, x, y) => (taken[y * SIZE + x] === 2 ? FOOT.road : taken[y * SIZE + x] ? FOOT.house : FOOT[ground(x, y).ground] ?? FOOT.rock);
/** The quickest way from a work to the market or a granary: by cart if there is a road all the way, else on foot across the land. */
export function way(city, from) {
  const on = plan(city), taken = Uint8Array.from({ length: SIZE * SIZE }, (_, at) => (!on[at] ? 0 : on[at].kind === 'road' && !on[at].left ? 2 : 1)), goal = new Uint8Array(SIZE * SIZE);
  for (const i of city.items) if (i !== from && !i.left && (i.kind === 'market' || i.kind === 'granary')) for (const [x, y] of beside(i)) if (inside(x, y)) goal[y * SIZE + x] = 1;
  const search = (cart) => {
    const cost = new Float64Array(SIZE * SIZE).fill(Infinity), back = new Int16Array(SIZE * SIZE).fill(-1), rows = [];
    const add = (at, c, by) => { if (c < cost[at]) { cost[at] = c; back[at] = by; (rows[c / 5] ||= []).push(at); } };
    const fee = (x, y) => (!inside(x, y) || ground(x, y).ground === 'sea' ? Infinity : cart ? (taken[y * SIZE + x] === 2 ? CARTS : Infinity) : foot(city, taken, x, y));
    for (const [x, y] of beside(from)) { const c = fee(x, y); if (c < Infinity) add(y * SIZE + x, c, -1); }
    for (let c = 0; c < rows.length; c++) for (const at of rows[c] || []) {
      if (cost[at] !== c * 5) continue;
      if (goal[at]) { const path = []; for (let a = at; a >= 0; a = back[a]) path.unshift([a % SIZE, Math.floor(a / SIZE)]); return { path, minutes: Math.ceil(cost[at] / 3), cart }; }
      const x = at % SIZE, y = Math.floor(at / SIZE);
      for (const [a, b] of [[x + 1, y], [x, y + 1], [x - 1, y], [x, y - 1]]) { const f = fee(a, b); if (f < Infinity) add(b * SIZE + a, cost[at] + f + (cart ? 0 : FOOT.climb * Math.abs(ground(a, b).height - LAND[at].height)), at); }
    }
    return null;
  };
  return search(true) || search(false);
}
/** Why something can't be built here, as a sentence, or null if it can. */
export function hinder(city, kind, x, y) {
  const k = KINDS[kind], w = wide(kind);
  if ((k.stage || 0) > city.best) return `${k.name} opens when your camp has grown into a ${STAGES[k.stage].name.toLowerCase()}, with ${STAGES[k.stage].from} people.`;
  let right = 0;
  for (let v = 0; v < w; v++) for (let u = 0; u < w; u++) {
    const g = ground(x + u, y + v);
    if (!g) return 'That is outside your land.';
    if (g.ground === 'sea') return 'That is the sea.';
    if (what(city, x + u, y + v)) return 'Something stands here already.';
    if (g.ground === 'forest') return 'The forest stands here. Build beside it.';
    if (g.height !== ground(x, y).height) return `${k.name} needs level ground, ${w} by ${w} plots.`;
    if (!k.on || k.on.includes(g.ground)) right++;
  }
  if (right < w * w / 2) return `${k.name} needs ${k.on.map((o) => GROUNDS[o].toLowerCase()).join(' or ')}.`;
  if (kind === 'camp') { let trees = 0; for (let v = -2; v < w + 2; v++) for (let u = -2; u < w + 2; u++) if (ground(x + u, y + v)?.ground === 'forest') trees++; if (!trees) return 'A lumber camp has to stand beside a forest.'; }
  const short = Object.entries(k.cost).filter(([g, n]) => city.goods[g] < n);
  if (short.length) return `You need ${short.map(([g, n]) => `${Math.ceil(n - city.goods[g])} more ${g}`).join(' and ')}.`;
  return null;
}
/** The place for a building around the plot that somebody means: up to three plots off if it fits there, and best close beside what
 * stands there already. */
export function fit(city, kind, x, y) {
  const w = wide(kind), a = x - Math.floor(w / 2), b = y - Math.floor(w / 2);
  if (w === 1) return [x, y];
  let best = null, most = -Infinity;
  for (let v = -3; v < 4; v++) for (let u = -3; u < 4; u++) {
    if (hinder(city, kind, a + u, b + v)) continue;
    let touch = 0; for (const [c, d] of beside({ kind, x: a + u, y: b + v })) if (what(city, c, d)) touch++;
    const good = touch / w * 3 - u * u - v * v;
    if (good > most) { most = good; best = [a + u, b + v]; }
  }
  return best || [a, b];
}
export function build(city, kind, x, y) {
  const no = hinder(city, kind, x, y);
  if (no) return no;
  for (const [g, n] of Object.entries(KINDS[kind].cost)) city.goods[g] -= n;
  city.items.push({ id: city.next++, kind, x, y, left: KINDS[kind].time, ...(kind === 'home' ? settlers() : {}) });
  return null;
}
/** Takes something away again. Half of what it cost comes back, all of it while nobody has begun. */
export function clear(city, item) {
  if (item.kind === 'market') return 'The market is the heart of the city. It stays.';
  const back = item.left === KINDS[item.kind].time ? 1 : 0.5, most = room(city);
  city.items = city.items.filter((i) => i !== item);
  for (const [g, n] of Object.entries(KINDS[item.kind].cost)) city.goods[g] = Math.max(city.goods[g], Math.min(most, city.goods[g] + n * back));
  return null;
}
export const FESTIVAL = 40; // wine
export function feast(city) {
  if (city.party) return 'The festival is still going on.';
  if (city.goods.wine < FESTIVAL) return `A festival needs ${FESTIVAL} wine.`;
  city.goods.wine -= FESTIVAL;
  city.party = 1440;
  return null;
}
const roadAt = (city, x, y) => { const i = what(city, x, y); return i?.kind === 'road' && !i.left; };
/** One of several ways, by a count that goes on, so that no street is forgotten and the same city always goes the same way. */
const choose = (city, ways) => { const n = Math.imul(city.turn++ + 1, 0x9E3779B1); return ways[((n ^ (n >>> 15)) >>> 0) % ways.length]; };
/** Everybody on the roads goes one plot on. */
function walk(city, news) {
  for (const w of city.walkers.filter((o) => o.kind !== 'carrier')) {
    const [x, y] = w.trail.at(-1), base = city.items.find((i) => i.id === w.from);
    const gone = () => { city.walkers = city.walkers.filter((o) => o !== w); };
    if (!base || !roadAt(city, x, y)) { gone(); continue; }
    if (w.kind === 'seller') for (const h of city.items) {
      if (h.kind !== 'home' || h.left || !near(h, x, y, NEAR.seller)) continue;
      for (const [g, n, from] of EATS) {
        if (h.level < from - 1) continue;
        const much = Math.min(city.goods[g], Math.max(0, Math.max(3, h.people) * n * LARDER - h.larder[g]));
        h.larder[g] += much; city.goods[g] -= much;
      }
    }
    if (w.kind === 'player') for (const h of city.items) if (h.kind === 'home' && !h.left && near(h, x, y, NEAR.seller)) h.play = city.minutes + 3 * 1440;
    if (w.kind === 'guard') for (const t of city.walkers.filter((o) => o.kind === 'trouble')) {
      const [a, b] = t.trail.at(-1);
      if (Math.max(Math.abs(a - x), Math.abs(b - y)) > 6) continue;
      city.walkers = city.walkers.filter((o) => o !== t);
      const h = city.items.find((i) => i.id === t.from); if (h) h.mood = Math.max(h.mood, 35);
      news.push('A guard has calmed a troublemaker and brought them home.');
    }
    if (w.kind === 'trouble') {
      for (const h of city.items) if (h.kind === 'home' && h.id !== w.from && near(h, x, y, 2)) h.mood = Math.max(0, h.mood - 0.7);
      const work = !w.done && w.trail.length > 9 && city.items.find((i) => KINDS[i.kind]?.gives && !i.left && !i.hurt && near(i, x, y, 2));
      if (work) { w.done = true; work.hurt = 720; news.push(`${KINDS[work.kind].name} damaged by a troublemaker. It stands still for half a day.`); }
    }
    if (w.back) { w.trail.pop(); if (!w.trail.length) gone(); continue; }
    const ways = [[x + 1, y], [x, y + 1], [x - 1, y], [x, y - 1]].filter(([a, b]) => roadAt(city, a, b) && (w.kind === 'trouble' || !what(city, a, b).post) && !w.trail.some(([c, d]) => c === a && d === b));
    if (w.trail.length < REACH && ways.length) { w.trail.push(choose(city, ways)); continue; }
    if (w.kind === 'trouble') { gone(); continue; }
    w.back = true; base.route = [...w.trail]; w.trail.pop(); if (!w.trail.length) gone();
  }
}
/** Once an hour those set out who are at home. */
function leave(city, news) {
  const met = joined(city);
  const out = (from) => city.walkers.some((w) => w.from === from.id && w.kind !== 'carrier');
  const send = (kind, from, starts) => { const ways = starts.filter(([a, b]) => roadAt(city, a, b)); if (ways.length) city.walkers.push({ kind, from: from.id, trail: [choose(city, ways)] }); return ways.length > 0; };
  for (const i of city.items) {
    if (i.left || out(i)) continue;
    if (i.kind === 'market' || (i.kind === 'stall' && met.has(i.id))) send('seller', i, beside(i));
    if (i.kind === 'watch') send('guard', i, beside(i));
    if (i.kind === 'theatre') send('player', i, beside(i));
    if (i.kind === 'home' && angry(i) && city.minutes % 360 === 0 && city.walkers.filter((w) => w.kind === 'trouble').length < 3) {
      const around = []; for (let v = -3; v < 6; v++) for (let u = -3; u < 6; u++) around.push([i.x + u, i.y + v]);
      if (send('trouble', i, around)) news.push('Somebody from an unhappy home is out in the streets and spreads anger.');
    }
  }
}
/** Works make their goods, and their carriers bring them to the store and fetch what is needed. */
function toil(city) {
  const speed = making(city), most = room(city), out = new Set(city.walkers.filter((w) => w.kind === 'carrier').map((w) => w.from));
  let tools = 0;
  for (const i of city.items) {
    const k = KINDS[i.kind]; if (!k?.gives || i.left) continue;
    const [[good, n]] = Object.entries(k.gives), much = speed(i) * STEP / 60;
    if (much && pile(i) < 2 * CART && Object.entries(k.takes || {}).every(([g, m]) => stock(i, g) >= m * much)) {
      for (const [g, m] of Object.entries(k.takes || {})) i.stock[g] -= m * much;
      i.pile = pile(i) + n * much; tools++;
    }
    if (out.has(i.id) || i.hurt) continue;
    const fetch = k.takes && !i.rest && Object.keys(k.takes).some((g) => stock(i, g) < 2 && city.goods[g] >= 1);
    if ((pile(i) < 4 || city.goods[good] >= most) && !fetch) continue;
    const road = way(city, i); if (!road) continue;
    i.leg = road.minutes; i.cart = road.cart;
    const load = {}, take = city.goods[good] >= most ? 0 : Math.min(pile(i), road.cart ? CART : SACK);
    if (take) { load[good] = take; i.pile -= take; }
    city.walkers.push({ kind: 'carrier', from: i.id, trail: [road.path[0]], ahead: road.path.slice(1), wait: 15, cart: road.cart, load });
  }
  if (city.goods.tools > 0) city.goods.tools = Math.max(0, city.goods.tools - tools * WEAR * STEP / 60);
  for (const w of city.walkers.filter((o) => o.kind === 'carrier')) {
    w.wait -= 3 * STEP; // in thirds of a minute
    const home = city.items.find((i) => i.id === w.from);
    if (!home) { city.walkers = city.walkers.filter((o) => o !== w); continue; }
    while (w.ahead.length && w.wait <= 0) {
      const [x, y] = w.ahead.shift(), [a, b] = w.trail.at(-1), item = what(city, x, y), on = item?.kind === 'road' && !item.left;
      w.trail.push([x, y]); if (w.cart && !on) w.cart = false; // the road is gone, so the rest goes on foot
      w.wait += w.cart ? CARTS : (on ? FOOT.road : item ? FOOT.house : FOOT[ground(x, y).ground] ?? FOOT.rock) + FOOT.climb * Math.abs(ground(x, y).height - ground(a, b).height);
    }
    if (w.ahead.length || w.wait > 0) continue;
    if (!w.back) {
      for (const [g, n] of Object.entries(w.load)) city.goods[g] = Math.max(city.goods[g], Math.min(most, city.goods[g] + n));
      w.load = {}; w.back = true; w.ahead = w.trail.slice(0, -1).reverse(); w.trail = [w.trail.at(-1)]; w.wait = 30;
      let space = w.cart ? CART : SACK;
      const takes = Object.keys(KINDS[home.kind].takes || {});
      for (const g of takes) { const n = Math.min(space / takes.length, city.goods[g], Math.max(0, CART - stock(home, g))); if (n > 0) { w.load[g] = n; city.goods[g] -= n; } }
    } else {
      home.stock ||= {}; for (const [g, n] of Object.entries(w.load)) home.stock[g] = stock(home, g) + n;
      city.walkers = city.walkers.filter((o) => o !== w);
    }
  }
}
/** What merchants think a good is worth, to swap goods for goods. Never for coins. */
const WORTH = { grain: 1, lumber: 1, stone: 1, bread: 1.5, fish: 1.2, planks: 1.5, wool: 1.2, cloth: 3, clay: 1, vases: 4, grapes: 1, wine: 3, olives: 1, oil: 3, marble: 3, copper: 2.5, bronze: 4, iron: 3, tools: 5, gold: 8 };
export const SWAPS = 3; // a day
const today = (city) => Math.floor(city.minutes / 1440) + 1;
export const swapped = (city) => (city.swaps.day === today(city) ? city.swaps.gone : []);
/** Six swaps that the merchants of the day like: `n` of `give` for `m` of `get`. A fifth stays with them. */
export function offers(city) {
  const roll = (k, n) => { let h = Math.imul(today(city) * 31 + k, 0x9E3779B1); h ^= h >>> 15; h = Math.imul(h, 0x85EBCA77); return ((h ^ (h >>> 13)) >>> 0) % n; };
  return Array.from({ length: 6 }, (_, k) => {
    const give = GOODS[roll(k, GOODS.length)], rest = GOODS.filter((g) => g !== give), get = rest[roll(k + 50, rest.length)], n = Math.max(5, Math.round(12 / WORTH[give]) * 5);
    return { give, n, get, m: Math.max(1, Math.floor(n * WORTH[give] * 0.8 / WORTH[get])) };
  });
}
/** Does one of the day's swaps. Returns why not, as a sentence, or null. */
export function swap(city, k) {
  const o = offers(city)[k], gone = swapped(city), met = joined(city);
  if (!o) return 'The merchants do not offer that.';
  if (!city.items.some((i) => i.kind === 'quay' && !i.left && met.has(i.id))) return 'Merchants need a quay with a road to the market.';
  if (gone.includes(k)) return 'You have made this swap today.';
  if (gone.length >= SWAPS) return `The merchants swap ${SWAPS} times a day. New ones come tomorrow.`;
  if (city.goods[o.give] < o.n) return `You need ${Math.ceil(o.n - city.goods[o.give])} more ${o.give}.`;
  if (city.goods[o.get] + o.m > room(city)) return `Your store has no room for ${o.m} ${o.get}.`;
  city.goods[o.give] -= o.n; city.goods[o.get] += o.m; city.swaps = { day: today(city), gone: [...gone, k] };
  return null;
}
/** Lets time go by. Returns what happened, as sentences. */
export function pass(city, minutes) {
  const news = [];
  for (let gone = 0; gone < minutes; gone += STEP) {
    city.minutes += STEP;
    let builders = STAGES[city.best].builders;
    for (const i of city.items) {
      if (!i.left || builders <= 0) continue;
      builders -= i.kind === 'road' ? 0.25 : 1; // four plots of road in the time of one house
      i.left = Math.max(0, i.left - STEP);
      if (!i.left && i.kind !== 'road') news.push(i.kind === 'temple' ? 'The great temple is finished. They will tell of your city for a long time.' : `${KINDS[i.kind].name} finished.`);
    }
    const most = room(city);
    toil(city);
    for (const i of city.items) if (i.hurt) i.hurt = Math.max(0, i.hurt - STEP);
    if (city.minutes % PACE === 0) { for (let k = 0; k < PLOTS; k++) walk(city, news); if (city.minutes % 60 === 0) leave(city, news); }
    const calm = city.items.filter((i) => !i.left && (i.kind === 'shrine' || i.kind === 'theatre'));
    for (const i of city.items) {
      if (i.kind !== 'home' || i.left) continue;
      const word = city.party ? 'thrives' : doing(city, i).word;
      const floor = Math.max(word === 'fades' ? 20 : 10, ...calm.filter((c) => close(c, i, NEAR[c.kind])).map((c) => (c.kind === 'shrine' ? 50 : 70)));
      const fed = i.larder.grain > 0;
      const move = ((word === 'thrives' ? 5 : word === 'fades' ? -3 : -4) + TAXES[city.tax].mood - (fed ? 0 : 8)) * STEP / 60;
      i.mood = move > 0 ? Math.min(100, i.mood + move) : Math.max(fed ? Math.min(i.mood, floor) : 0, i.mood + move);
      for (const [g, n, from] of EATS) if (i.level >= from) i.larder[g] = Math.max(0, i.larder[g] - i.people * n * STEP / 60);
      // Half a day with everything a finer home needs, and it grows. A whole day without something it needs, and it decays.
      i.up = i.level < HOMES.length - 1 && i.people && !lacks(city, i, i.level + 1).length ? i.up + STEP : 0;
      i.down = i.level && lacks(city, i, i.level).length ? i.down + STEP : 0;
      if (i.up >= 720) { i.level++; i.up = 0; news.push(`A home has grown into a ${HOMES[i.level].name.toLowerCase()}.`); }
      if (i.down >= 1440) { i.down = 0; news.push(`A ${HOMES[i.level].name.toLowerCase()} has decayed for want of ${NEEDS[lacks(city, i, i.level)[0]]}.`); i.level--; }
      if (city.minutes % 120) continue; // somebody moves in or out every two hours at most
      const wish = Math.round(HOMES[i.level].people * Math.min(1, i.mood / 60));
      if (i.people < wish && fed) i.people++;
      else if (i.people > wish) { i.people--; if (ruined(i)) news.push('A shack stands empty and falls to pieces. Food would bring people back.'); }
    }
    if (city.minutes % 1440 === 0) { city.paid = tax(city); city.goods.gold = Math.max(city.goods.gold, Math.min(most, city.goods.gold + city.paid)); }
    if (city.party) { city.party = Math.max(0, city.party - STEP); if (!city.party) news.push('The festival is over.'); }
    const now = STAGES.findLastIndex((s) => people(city) >= s.from);
    if (now > city.best) { city.best = now; news.push(`Your ${STAGES[now - 1].name.toLowerCase()} is now a ${STAGES[now].name.toLowerCase()}. New buildings are open.`); }
  }
  reach(city, news);
  return news;
}
const count = (city, kind) => city.items.filter((i) => i.kind === kind && !i.left).length;
const homes = (city, fine) => city.items.filter((i) => i.kind === 'home' && !i.left && fine(i)).length;
/** Goals, once each and in no hurry. `far` is how far a city is, `need` how far it has to be. The gift is in goods. */
export const GOALS = [
  { id: 'farm', name: 'First furrows', text: 'Finish a farm.', need: 1, far: (c) => count(c, 'farm'), gift: { lumber: 15 } },
  { id: 'work', name: 'Axe and chisel', text: 'Finish a lumber camp and a quarry.', need: 2, far: (c) => Math.min(1, count(c, 'camp')) + Math.min(1, count(c, 'quarry')), gift: { stone: 20 } },
  { id: 'cart', name: 'Creaking wheels', text: 'Have three works that send a cart on a road.', need: 3, far: (c) => c.items.filter((i) => i.cart).length, gift: { grain: 30 } },
  { id: 'house', name: 'No longer a hut', text: 'Let a home grow into a house.', need: 1, far: (c) => homes(c, (h) => h.level > 1), gift: { lumber: 25 } },
  { id: 'stall', name: 'Fresh bread!', text: 'Open a food market.', need: 1, far: (c) => count(c, 'stall'), gift: { grain: 30 } },
  { id: 'village', name: 'Thirty names', text: 'Give 30 people a home.', need: 30, far: people, gift: { lumber: 30, stone: 20 } },
  { id: 'full', name: 'Full larders', text: 'Have 8 homes with food for two days or more.', need: 8, far: (c) => homes(c, (h) => h.people && h.larder.grain >= h.people * 2.4), gift: { bread: 60 } },
  { id: 'glad', name: 'Songs in the streets', text: 'Have 10 homes that are 80 content or more.', need: 10, far: (c) => homes(c, (h) => h.people && h.mood >= 80), gift: { wine: 20 } },
  { id: 'villa', name: 'A view of the sea', text: 'Let a home grow into a villa.', need: 1, far: (c) => homes(c, (h) => h.level > 3), gift: { oil: 20 } },
  { id: 'cloth', name: 'New clothes', text: 'Let a home grow into a town house.', need: 1, far: (c) => homes(c, (h) => h.level > 2), gift: { planks: 30 } },
  { id: 'swap', name: 'A fair swap', text: 'Finish a quay and swap something with the merchants.', need: 1, far: (c) => Math.min(1, c.swaps.gone.length), gift: { cloth: 20 } },
  { id: 'press', name: 'From the tree to the jar', text: 'Have 30 oil in store.', need: 30, far: (c) => Math.floor(c.goods.oil), gift: { wine: 20 } },
  { id: 'gold', name: 'A full chest', text: 'Have 50 gold in store.', need: 50, far: (c) => Math.floor(c.goods.gold), gift: { marble: 20 } },
  { id: 'mansion', name: 'Columns at the door', text: 'Let a home grow into a mansion.', need: 1, far: (c) => homes(c, (h) => h.level > 4), gift: { marble: 40 } },
  { id: 'theatre', name: 'The first play', text: 'Finish a theatre.', need: 1, far: (c) => count(c, 'theatre'), gift: { wine: 40 } },
  { id: 'city', name: 'A name on every map', text: 'Give 160 people a home.', need: 160, far: people, gift: { bronze: 20 } },
  { id: 'quarter', name: 'The fine quarter', text: 'Have 8 mansions at once.', need: 8, far: (c) => homes(c, (h) => h.level > 4), gift: { gold: 20 } },
  { id: 'temple', name: 'Pride of the coast', text: 'Finish the great temple.', need: 1, far: (c) => count(c, 'temple'), gift: { wine: 80, oil: 80 } },
];
function reach(city, news) {
  for (const g of GOALS) {
    if (city.done.includes(g.id) || g.far(city) < g.need) continue;
    city.done.push(g.id);
    for (const [good, n] of Object.entries(g.gift)) city.goods[good] += n;
    news.push(`Goal reached: ${g.name}. You get ${Object.entries(g.gift).map(([good, n]) => `${n} ${good}`).join(' and ')}.`);
  }
}
/** The one thing that helps most now. */
export function advice(city) {
  const any = (kind) => city.items.some((i) => i.kind === kind), flow = flows(city), use = wants(city);
  const homes = city.items.filter((i) => i.kind === 'home' && !i.left), sum = (f) => homes.filter(f).length;
  const say = (n, text) => `${n === 1 ? 'One home is' : `${n} homes are`} ${text}`;
  if (!any('farm')) return 'Build a farm on the dark soil in the south.';
  if (!any('camp')) return 'Build a lumber camp beside the forest in the west.';
  if (!any('quarry')) return 'Build a quarry on the grey rock in the north.';
  if (flow.grain < use.grain && city.goods.grain < 60) return 'People eat more than your fields give. Build another farm.';
  const hungry = sum((h) => h.larder.grain <= 0);
  if (hungry) return `${say(hungry, 'without food.')} A seller has to pass, so build a road there or a food market closer by.`;
  if (sum(angry) && !any('watch')) return `${say(sum(angry), 'angry.')} A watch house brings troublemakers home. Better, find out what the people miss.`;
  const bad = (word) => sum((h) => doing(city, h).word === word);
  if (bad('crowded')) return `${say(bad('crowded'), 'crowded, with a red roof.')} A garden beside a crowded home helps, or one home less.`;
  if (bad('fades')) return `${say(bad('fades'), 'lonely, with a grey roof.')} A home or a well beside a lonely one helps.`;
  if (needed(city) > people(city) + 2) return 'There is more work than hands. Build homes, best in blocks of two by two.';
  const onFoot = city.items.find((i) => i.leg > 60 && !i.cart && !i.left && !i.rest);
  if (onFoot) return `${KINDS[onFoot.kind].name}: workers carry everything on foot. A road to the market lets a cart do it.`;
  for (const [raw, kind] of [['grapes', 'winepress'], ['olives', 'oilpress'], ['wool', 'weavery'], ['clay', 'pottery']]) if (city.goods[raw] > 5 && !any(kind) && (KINDS[kind].stage || 0) <= city.best) return `You have ${raw}. ${KINDS[kind].name} next: ${KINDS[kind].about.charAt(0).toLowerCase()}${KINDS[kind].about.slice(1)}`;
  const wish = {};
  for (const h of homes) if (h.level < HOMES.length - 1) for (const n of lacks(city, h, h.level + 1)) wish[n] = (wish[n] || 0) + 1;
  const [most, n] = Object.entries(wish).filter(([w]) => w !== 'calm' && w !== 'grain').sort((a, b) => b[1] - a[1])[0] || [];
  if (n > 1 && (city.best || most === 'water')) return `${n} homes could grow finer with ${NEEDS[most]}.`;
  if (city.best < 3) return `With ${STAGES[city.best + 1].from} people your ${STAGES[city.best].name.toLowerCase()} becomes a ${STAGES[city.best + 1].name.toLowerCase()}. Build homes in blocks of two by two.`;
  if (!any('temple')) return 'Your city can build the great temple. It needs marble, bronze and the gold of content homes.';
  return 'Your city thrives. Change what you like and see what the streets do.';
}
/** A saved city, or a new one if the save can't be read. */
export function restore(text) {
  try {
    const c = JSON.parse(text), number = Number.isFinite;
    if (c.v < 5) { // from before the land was drawn finer. The buildings fit no more, so goods and goals come along to a new camp.
      const next = fresh();
      for (const g of GOODS) if (number(c.goods[g])) next.goods[g] = Math.max(next.goods[g], Math.min(300, c.goods[g]));
      if (Array.isArray(c.done)) next.done = GOALS.map((g) => g.id).filter((id) => c.done.includes(id));
      return { ...next, moved: true };
    }
    for (const g of GOODS) c.goods[g] ??= 0;
    c.done ??= [];
    const fine = c.v === 5 && number(c.swaps?.day) && Array.isArray(c.swaps.gone) && Array.isArray(c.done) && Number.isInteger(c.best) && c.best >= 0 && c.best < 4 && [c.minutes, c.party, c.paid, c.turn, c.next].every(number) && TAXES[c.tax] && GOODS.every((g) => number(c.goods[g]))
      && c.items.filter((i) => i.kind === 'market').length === 1
      && c.items.every((i) => (i.kind === 'market' || Object.hasOwn(KINDS, i.kind)) && inside(i.x, i.y) && number(i.left) && number(i.pile ?? 0) && Object.values(i.stock ?? {}).every(number) && (i.kind !== 'home' || ([i.mood, i.people, i.up, i.down].every(number) && HOMES[i.level] && EATS.every(([g]) => number(i.larder[g])))))
      && c.walkers.every((w) => ['seller', 'guard', 'player', 'trouble', 'carrier'].includes(w.kind) && (w.kind !== 'carrier' || (Array.isArray(w.ahead) && w.ahead.every(([x, y]) => inside(x, y)) && w.load && number(w.wait))) && w.trail.length && w.trail.every(([x, y]) => inside(x, y)));
    return fine ? c : fresh();
  } catch { return fresh(); }
}
