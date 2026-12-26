// The rules of a city, without any picture: what may stand where, what it costs, and what happens as time goes by.
// The Game of Life runs through the streets: a home with two or three homes around it thrives, alone it stays small, and
// crowded it grumbles. Homes take what they need from the store, by road. Borders, law, weekly troubles and what the
// people ask for are in polis.js, goods made in steps and the academy in craft.js. This is for trying out. Nothing here is on the chain, and all numbers are first proposals.
import { gift, spiritIn } from './guests.js';
import { ENOUGH, FEAST, FOLK, GIVES, IDLE, LANDS as YIELDS, MAKES, OWN, REPAIRS, STAGES, TEMPLE, WEAR } from './balance.js';
import { asked, councilOf } from './council.js';
import { TOOLED, closed, heardOf, open, recipe, schooled, serve, spare, uses } from './craft.js';
import { march, missing, packed } from './journey.js';
import { carts, prank } from './mischief.js';
import { lasting } from './deeds.js';
import { tiled } from './mosaic.js';
import { hour, lawOf, sound, today } from './polis.js';
import { mapped, roam } from './world.js';

// One plot is one square of the big world, and 9 by 9 fine squares here. Pictures are made of the fine ones, so a home of
// 3 by 3 plots has 729 of them.
export const FINE = 9; // fine squares along a plot
export const SIZE = 96; // plots each way
const STEP = 5; // minutes that are worked out at once

export const GOODS = ['grain', 'timber', 'stone', 'fish', 'flax', 'beer', 'iron', 'amber', 'meat', 'fruit', 'flour', 'bread', 'cakes', 'smoked food', 'boards', 'tools', 'arms', 'travel food'];
const FIRST = 8; // so many of them were there from the beginning, and every saved city names them
export { STAGES };

/** What can be built. `on` names the grounds, `time` is in minutes, `stage` is when it opens, `hands` are the people it
 * needs, `gives` is what it wins in an hour with all of them, `beast` is the animal that may come to help, `step` is what the
 * academy has to learn first, `uses` is what it needs in a day, and `line` says that it is drawn plot by plot, like a road. */
export const KINDS = {
  home: { name: 'Home', wide: 3, about: 'It changes with its neighbours. Two or three homes that touch it make it a painted house. It wants a road at most three plots away.', cost: { timber: 15, stone: 8 }, time: 45 },
  road: { name: 'Road', wide: 1, line: true, about: 'Joins homes and works to the market square. An ox cart on a road carries twice as much and goes three times as fast as a worker across the grass.', cost: { stone: 0.25 }, time: 5 },
  well: { name: 'Well', wide: 2, about: 'Water for homes and fields up to twelve plots away. A lonely home that touches it counts one neighbour more.', cost: { stone: 10 }, time: 30 },
  orchard: { name: 'Orchard', wide: 2, about: 'Plums, apples and bees. Two more people like to live in a thriving home that touches it. After “Grafting” it gives fruit for cakes.', cost: { timber: 5 }, time: 20, hands: 1, gives: { fruit: GIVES.orchard } },
  farm: { name: 'Field', wide: 5, about: 'Millet and barley. Dark, fertile soil gives twice as much as grass.', cost: { timber: 15 }, time: 45, on: ['soil', 'grass'], hands: 7, gives: { grain: GIVES.farm }, beast: 'ox' },
  flax: { name: 'Flax field', wide: 5, about: 'Blue flax, for linen and lamp oil. Homes like both.', cost: { timber: 20 }, time: 60, on: ['soil', 'grass', 'slope'], hands: 6, gives: { flax: GIVES.flax }, beast: 'hare' },
  camp: { name: 'Timber yard', wide: 4, about: 'Timber. It has to stand beside a forest.', cost: { timber: 10 }, time: 45, hands: 6, gives: { timber: GIVES.camp }, beast: 'horse' },
  quarry: { name: 'Quarry', wide: 4, about: 'Stone, from bare rock in the hills.', cost: { timber: 20 }, time: 60, on: ['rock', 'iron'], hands: 8, gives: { stone: GIVES.quarry }, beast: 'goat' },
  fishery: { name: 'Fishing house', wide: 4, about: 'Fish from the bay. It stands on the beach.', cost: { timber: 20 }, time: 60, on: ['beach'], hands: 6, gives: { fish: GIVES.fishery }, beast: 'otter' },
  brewery: { name: 'Brewhouse', wide: 4, about: 'Three grain and some hops make two beer. Homes and feasts want it.', cost: { timber: 30, stone: 15 }, time: 120, hands: 5, takes: MAKES.brewery[0], gives: MAKES.brewery[1], stage: 1, beast: 'goat' },
  bloomery: { name: 'Iron works', wide: 4, about: 'Iron from the dark rock at the foot of the mountain. A smithy makes tools from it, and the great temple needs it too.', cost: { timber: 60, stone: 30 }, time: 300, on: ['iron'], hands: 10, gives: { iron: GIVES.bloomery }, stage: 1, beast: 'horse' },
  amber: { name: 'Amber beach', wide: 4, about: 'Amber, the gold of the sea. It is slow to find. After high water the beach is full of it.', cost: { timber: 30, stone: 10 }, time: 240, on: ['beach'], hands: 8, gives: { amber: GIVES.amber }, stage: 1, beast: 'raven' },
  lodge: { name: 'Hunting lodge', wide: 4, about: 'Meat from wild game, never from a friend of the city. It has to stand beside a forest.', cost: { timber: 25 }, time: 90, hands: 5, gives: { meat: GIVES.lodge }, stage: 1, beast: 'raven' },
  mill: { name: 'Mill', wide: 4, about: 'Four grain make three flour. It leaves the last 30 grain to the homes.', cost: { timber: 30, stone: 25 }, time: 150, hands: 3, takes: MAKES.mill[0], gives: MAKES.mill[1], stage: 1, step: 'wheel', beast: 'owl' },
  bakehouse: { name: 'Bakehouse', wide: 4, about: 'Three flour and a little timber make three bread. One bread feeds as much as one and a half grain. After “Grafting” it can bake cakes from flour and fruit instead.', cost: { timber: 25, stone: 25 }, time: 150, hands: 4, takes: MAKES.bakehouse[0], gives: MAKES.bakehouse[1], stage: 1, step: 'oven', beast: 'hare' },
  smokehouse: { name: 'Smokehouse', wide: 4, about: 'Meat or fish and a little timber make smoked food, for the sports hall and for great feasts.', cost: { timber: 25, stone: 10 }, time: 120, hands: 3, takes: MAKES.smokehouse[0], gives: MAKES.smokehouse[1], stage: 1, beast: 'otter' },
  sawmill: { name: 'Sawmill', wide: 4, about: 'Three timber make four boards. It leaves the last 100 timber to the builders.', cost: { timber: 30, stone: 10 }, time: 150, hands: 4, takes: MAKES.sawmill[0], gives: MAKES.sawmill[1], stage: 1, step: 'saw', beast: 'horse' },
  smithy: { name: 'Smithy', wide: 4, about: 'Axes, picks and sickles from iron and boards. While there are tools in store, timber yards, quarries, iron works and fields go a quarter faster and wear them.', cost: { timber: 30, stone: 30, boards: 10 }, time: 240, hands: 4, takes: MAKES.smithy[0], gives: MAKES.smithy[1], stage: 1, step: 'smith', beast: 'goat' },
  academy: { name: 'Academy', wide: 6, about: 'Here the city learns something new, one step at a time. While they learn, they eat 10 bread a day, or 15 grain if there is no bread. It needs a road to the market square.', cost: { timber: 40, stone: 30 }, time: 300, hands: 3, uses: { bread: 10 }, stage: 1 },
  sports: { name: 'Sports hall', wide: 7, about: 'Wrestling and races to watch. With 12 bread and 6 smoked food a day, homes up to 18 plots away are more content, and builders work a tenth faster. It needs a road to the market square.', cost: { timber: 80, boards: 40, stone: 40 }, time: 600, hands: 4, uses: { bread: 12, 'smoked food': 6 }, stage: 1, step: 'games' },
  granary: { name: 'Granary', wide: 4, about: 'Room for 300 more of every good. Workers bring their goods here if it is closer than the market square.', cost: { timber: 40, stone: 20 }, time: 120, beast: 'owl' },
  armoury: { name: 'Armoury', wide: 4, about: 'Spears and shields from iron and boards, for the units of an expedition.', cost: { boards: 30, stone: 20 }, time: 240, hands: 3, takes: MAKES.armoury[0], gives: MAKES.armoury[1], stage: 1, step: 'watch', beast: 'raven' },
  provisions: { name: 'Provisions house', wide: 4, about: 'One bread and one smoked food make two travel food. It leaves the last 20 bread to the others.', cost: { boards: 25, stone: 15 }, time: 180, hands: 3, takes: MAKES.provisions[0], gives: MAKES.provisions[1], stage: 1, step: 'watch', beast: 'hare' },
  drill: { name: 'Training yard', wide: 6, about: 'Here people from your city become scouts, spear guards or riders. While they train, they eat 10 bread and 5 smoked food a day. It needs a road to the market square.', cost: { boards: 50, stone: 30 }, time: 360, hands: 2, uses: { bread: 10, 'smoked food': 5 }, stage: 1, step: 'watch' },
  shrine: { name: 'Shrine', wide: 4, about: 'A carved post under old trees. Homes up to nine plots away are more content.', cost: { timber: 20, stone: 30 }, time: 180 },
  quay: { name: 'Landing place', wide: 4, about: 'Travellers land here and swap goods for goods, three times a day at most. It stands on the beach and needs a road to the market square.', cost: { timber: 60, stone: 40 }, time: 240, on: ['beach'], hands: 4, stage: 1 },
  moot: { name: 'Moot under the linden', wide: 6, about: 'Here free people talk things over. A quarrel ends sooner, and every home is a little more content.', cost: { timber: 40, stone: 60 }, time: 360, stage: 1 },
  masks: { name: 'Ring of masks', wide: 7, about: 'Music, bears and goats of straw. Homes up to 18 plots away are more content.', cost: { timber: 100, stone: 40, flax: 40 }, time: 480, stage: 2 },
  temple: { name: 'Great temple', wide: 10, about: 'The pride of the whole coast, built in three parts. With its blessing the fields give a quarter more.', cost: TEMPLE[0].cost, time: 2880, stage: 3 },
  dike: { name: 'Dike', wide: 1, line: true, about: 'Earth and stone against high water. It holds if it closes the way from the beach, plot beside plot.', cost: { stone: 0.5, timber: 0.25 }, time: 10 },
  spikes: { name: 'Spikes', wide: 1, line: true, about: 'Sharp stakes. They keep wolves out, but not people. They need a little timber every day.', cost: { timber: 0.5 }, time: 5 },
  wall: { name: 'Stone wall', wide: 1, line: true, about: 'Stone in front and timber on top. Nobody gets past it. It needs a little stone every day.', cost: { stone: 1, timber: 0.5 }, time: 15, stage: 1 },
  toll: { name: 'Toll place', wide: 3, about: 'Stands across a road. Travellers leave something here, if there is no free way around it.', cost: { timber: 25, stone: 10 }, time: 60, stage: 1 },
  tower: { name: 'Gate tower', wide: 3, about: 'Stands across a road. Its gate closes the way, for enemies and guests alike.', cost: { timber: 40, stone: 60 }, time: 180, stage: 1 },
};
export const GATES = ['toll', 'tower'];
const UNDER = ['road', 'wall', 'spikes', 'dike']; // a gate can be set into these
/** How many people a home holds, by what its neighbours make of it. `mood` is where the mood goes, before anything else counts. */
export const HOMES = { lone: { name: 'Hut under turf', people: 3, mood: 40 }, thrives: { name: 'Painted house', people: 8, mood: 52 }, crowded: { name: 'Crowded house', people: 5, mood: 34 } };
/** What a person uses in an hour. Without grain people go. The others make them content. */
export const EATS = { grain: 0.07, fish: 0.022, beer: 0.018, flax: 0.012 };
const LOAF = 1.5; // so much grain one bread stands for
const CRUST = 30; // homes leave so much bread to the academy and the sports hall, as long as there is grain
const PACE = 10; // minutes for three plots
export const CART = 12, SACK = 6; // what a cart and a worker on foot can carry
const ANGRY = 20; // below this the people of a home stop working
const HELPS = 3 * 1440; // minutes of work until an animal comes to help
const MARKET = { x: 44, y: 44, wide: 6 };
const NEAR = { well: 12, shrine: 9, masks: 18, sports: 18, road: 3, foot: 12 }; // plots between, at most
export const GROUNDS = { sea: 'Sea', beach: 'Beach', grass: 'Grass', soil: 'Fertile soil', slope: 'Sunny slope', forest: 'Forest', rock: 'Bare rock', iron: 'Dark rock with iron' };

const wave = (n, k) => Math.sin(n * 1.7 + k) * 0.6 + Math.sin(n * 0.6 + k * 2) * 0.7;
const steep = (far) => (far < 11 ? 4 + 2 * Math.floor((11 - far) / 3) : far < 18 ? 3 : 2);
/** The four lands on which the player can found a city, one on each. All have mountains in the north, a forest in the west and
 * the sea in the east, and room for a camp around the market square. `hill` moves the mountains, `shore` and `beach` the coast,
 * `south` lets the sea in from below, `wood` widens the forest, `soil` is the fertile ground, and `iron` lies in blocks of 4 by 4 plots. */
export const LANDS = [
  { name: 'Lipina', about: 'A little of everything: forest, fields, mountains and a beach.', k: 0, hill: 0, shore: 20.4, beach: 1.8, south: 99, wood: 5.5, soil: [8.5, 17.5, 15.5, 21.5], iron: [[5, 2], [6, 1], [1, 6], [2, 5], [8, 1], [9, 1]] },
  { name: 'Jantarina', about: 'Wide beaches with room for boats and amber. Low ground, so high water comes far. Hardly any iron.', k: 2, hill: -1.5, shore: 19.4, beach: 3.4, south: 99, wood: 4.5, soil: [7.5, 14.5, 15.5, 22.5], iron: [[3, 3]] },
  { name: 'Medvedia', about: 'Mountains full of iron and a deep forest. Only a small field of good soil.', k: 4, hill: 1.8, shore: 21, beach: 1.6, south: 99, wood: 8, soil: [10, 15.5, 17, 20.5], iron: [[5, 2], [6, 1], [1, 6], [2, 5], [8, 1], [9, 1], [3, 4], [4, 5], [7, 3], [10, 2], [2, 8]] },
  { name: 'Sokolina', about: 'A headland with the sea on two sides. Good soil close to the camp, and a long coast to look after.', k: 6, hill: 0.5, shore: 20.2, beach: 1.8, south: 20.6, wood: 5, soil: [6.5, 14, 14.5, 18.4], iron: [[5, 2], [6, 1], [9, 1]] },
];
function rise({ k, hill, shore: east, beach, south, wood, soil: [left, right, top, low], iron }) {
  const slant = (x, y) => x + y + wave(x - y, 1 + k) - hill;
  return Array.from({ length: SIZE * SIZE }, (_, i) => {
    const a = i % SIZE, b = Math.floor(i / SIZE), x = (a + 0.5) / 4 - 0.5, y = (b + 0.5) / 4 - 0.5, far = slant(x, y);
    for (const [u, v] of iron) if (a >> 2 === u && b >> 2 === v) return { ground: 'iron', height: steep(slant(u, v)) };
    const shore = Math.min(east + wave(y, 3 + k) * 0.8 - x, south + wave(x, 2 + k) * 0.6 - y); // how far the sea is away
    if (shore < 0) return { ground: 'sea', height: 0 };
    if (shore < beach && far > 12) return { ground: 'beach', height: 1 };
    const ground = far < 11 ? 'rock' : far < 17 && x > y - 4 ? 'slope' : x + wave(y, 5 + k) < wood && y > 8.5 ? 'forest' : x > left && x < right && y > top && y < low ? 'soil' : 'grass';
    return { ground, height: steep(far) };
  });
}
const lands = [];
/** One of the lands, plot by plot. */
export const landOf = (n) => (lands[n] ||= rise(LANDS[n]));
/** The land of the city that is played or visited now. All rules look at this one. */
export let LAND = landOf(0);
export const landIn = (city) => city.land || 0;
/** The ground of a land on the chain, as the chain works it out: a letter for each plot, and its height. */
export const landFrom = (letters, heights) => Array.from(letters, (c, i) => ({ ground: GROUND_OF[c], height: parseInt(heights[i], 36) }));
const GROUND_OF = { w: 'sea', b: 'beach', g: 'grass', s: 'soil', l: 'slope', f: 'forest', r: 'rock', i: 'iron' };
let own = null; // the ground of the land on the chain that is played now
export function settleOn(land) { own = land; }
export function tread(city) { LAND = city.chain ? own : landOf(landIn(city)); return city; }
const inside = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE;
export const ground = (x, y) => (inside(x, y) ? LAND[y * SIZE + x] : null);

/** How many plots of low ground the sea has to cross to get to each plot, or 99. High water comes this way, unless something holds it. */
export function tide(city) {
  const far = new Uint8Array(SIZE * SIZE).fill(99), todo = [];
  LAND.forEach((l, i) => { if (l.ground === 'sea') { far[i] = 0; todo.push(i); } });
  for (let k = 0; k < todo.length; k++) {
    const at = todo[k], x = at % SIZE, y = Math.floor(at / SIZE);
    if (far[at] >= 40) continue;
    for (const [a, b] of [[x + 1, y], [x, y + 1], [x - 1, y], [x, y - 1]]) {
      const n = b * SIZE + a; if (!inside(a, b) || far[n] < 99 || LAND[n].height > 2) continue;
      const i = city && what(city, a, b); if (i && !i.left && (i.kind === 'dike' || i.kind === 'wall' || (i.kind === 'tower' && i.shut))) continue;
      far[n] = far[at] + 1; todo.push(n);
    }
  }
  return far;
}
const settlers = () => ({ mood: 55, people: 0 });
/** A new camp: a market square, three homes and what the boat brought. */
export function fresh(land = 0) {
  const city = { v: 6, ...(land ? { land } : {}), minutes: 480, best: 0, party: 0, next: 1, walkers: [], done: [], swaps: { day: 1, gone: [] }, goods: Object.fromEntries(GOODS.map((g) => [g, 0])), items: [] };
  Object.assign(city.goods, SHIP);
  city.items.push({ id: city.next++, kind: 'market', x: MARKET.x, y: MARKET.y, left: 0 });
  for (const [x, y] of [[51, 41], [54, 41], [51, 44]]) city.items.push({ id: city.next++, kind: 'home', x, y, left: 0, ...settlers(), people: 4 });
  for (let x = 50, y = 41; y < 55; y++) city.items.push({ id: city.next++, kind: 'road', x, y, left: 0 });
  return city;
}
export const wide = (kind) => (kind === 'market' ? MARKET.wide : KINDS[kind].wide);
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
/** How far a building reaches, in plots, and how many homes it reaches from a place. Nothing for buildings that only work where they stand. */
export function reachOf(city, kind, x, y) {
  const far = { well: NEAR.well, shrine: NEAR.shrine, masks: NEAR.masks, sports: NEAR.sports, market: NEAR.foot, granary: NEAR.foot, road: NEAR.road }[kind]; if (!far) return null;
  return { far, homes: city.items.filter((i) => i.kind === 'home' && close({ kind, x, y }, i, far)).length };
}
export const close = (a, home, far) => near(a, home.x, home.y, far, wide('home'));
const about = (city, home, kind) => city.items.filter((i) => i.kind === kind && !i.left && i !== home && close(i, home, 0)).length;

/** How a home is doing: how many homes touch it, what a well makes of that, and the word for it. */
export function doing(city, home) {
  const homes = about(city, home, 'home'), count = homes < 2 ? Math.min(2, homes + about(city, home, 'well')) : homes;
  return { homes, count, word: count < 2 ? 'lone' : count > 3 ? 'crowded' : 'thrives' };
}
/** How many people a home holds now. */
export const holds = (city, home) => { const { word } = doing(city, home); return HOMES[word].people + (word === 'thrives' && about(city, home, 'orchard') ? 2 : 0); };
export const people = (city) => city.items.reduce((n, i) => n + (i.people || 0), 0);
/** Who is angry does not work, and who is on the way can't. The last few people work in any mood, or nobody would sow again. */
const hands = (city) => { const few = people(city) <= FOLK.stay; return Math.max(0, city.items.reduce((n, i) => n + (i.people && (few || i.mood >= ANGRY) ? i.people : 0), 0) - missing(city)); };
export const needed = (city) => city.items.reduce((n, i) => n + (i.left || i.rest || (i.kind === 'orchard' && !recipe(city, i)) ? 0 : KINDS[i.kind]?.hands || 0), 0);
export const room = (city) => Math.round((300 + 300 * city.items.filter((i) => i.kind === 'granary' && !i.left).length) * lawOf(city).room * (gift(city, 'rat') ? 1.1 : 1));
export const angry = (home) => !home.left && home.people > 0 && home.mood < ANGRY;
export const stands = (city, kind) => city.items.some((i) => i.kind === kind && !i.left);

const beside = (a) => { const w = wide(a.kind), out = []; for (let k = 0; k < w; k++) out.push([a.x + k, a.y - 1], [a.x + k, a.y + w], [a.x - 1, a.y + k], [a.x + w, a.y + k]); return out; };
/** Whether people can walk or drive over what stands there: a road, or a gate that is open. */
export const paved = (i) => Boolean(i) && !i.left && (i.kind === 'road' || i.kind === 'toll' || (i.kind === 'tower' && !i.shut));
const joins = new WeakMap();
/** The roads that lead to the market square, as plots, and everything that touches them. Worked out anew when something changed. */
export function network(city) {
  const key = city.items.reduce((n, i) => (GATES.includes(i.kind) || i.kind === 'road' ? Math.imul(n, 31) + i.id * 4 + (i.left ? 1 : 0) + (i.shut ? 2 : 0) | 0 : n), city.items.length);
  const old = joins.get(city.items); if (old?.key === key) return old;
  const roads = new Uint8Array(SIZE * SIZE), met = new Set(), todo = beside(city.items.find((i) => i.kind === 'market'));
  while (todo.length) {
    const [x, y] = todo.pop(), i = what(city, x, y); if (!i) continue;
    if (!paved(i)) { met.add(i.id); continue; }
    if (roads[y * SIZE + x]) continue;
    roads[y * SIZE + x] = 1; todo.push([x + 1, y], [x, y + 1], [x - 1, y], [x, y - 1]);
  }
  const now = { key, roads, met }; joins.set(city.items, now); return now;
}
/** The works that a road joins to the market square. */
export const joined = (city) => network(city).met;
/** How a home gets its things: by 'road' it has everything, on 'foot' only grain, or null if everything is too far. */
export function supply(city, home) {
  const { roads } = network(city), far = NEAR.road;
  for (let v = -far - 1; v < 4 + far; v++) for (let u = -far - 1; u < 4 + far; u++) if (inside(home.x + u, home.y + v) && roads[(home.y + v) * SIZE + home.x + u]) return 'road';
  return city.items.some((i) => (i.kind === 'market' || i.kind === 'granary') && !i.left && close(i, home, NEAR.foot)) ? 'foot' : null;
}
/** For how many hours there is food for everybody. */
export const larder = (city) => { const n = people(city), food = city.goods.grain + city.goods.bread * LOAF; return n ? food / (n * EATS.grain * lawOf(city).eats) : food > 0 ? Infinity : 0; };
/** If there is enough to eat. A last sack is not enough for a whole city. */
export const fed = (city) => larder(city) > FOLK.hungry;
/** The part of the people who have nothing to do. Who is on the way or rests is not idle. */
export const idle = (city) => { const n = people(city); return n ? Math.max(0, n - missing(city) - needed(city)) / n : 0; };
/** How much idle hands weigh on a home. */
export const bored = (city) => (people(city) < IDLE.from ? 0 : Math.min(IDLE.most, Math.round(Math.max(0, idle(city) - IDLE.free) * 100 * IDLE.each)));
/** If the homes eat bread now, and not grain. */
const loaves = (city) => city.goods.bread > (city.goods.grain > 0 ? CRUST + (councilOf(city)?.pick?.id === 'bread' ? asked(city, 'bread').bread : 0) : 0); // and what the council wants to send
/** Everything that counts for the people of a home: `[what, how much]`. The mood goes to the sum, step by step. */
export function feels(city, home) {
  const by = supply(city, home), word = city.party ? 'thrives' : doing(city, home).word, out = [[{ lone: 'few neighbours', thrives: 'good neighbours', crowded: 'too many neighbours' }[word], HOMES[word].mood]];
  if (!by) out.push(['no way to the store', -45]); else if (!fed(city)) out.push(['nothing to eat', -45]);
  if (by === 'road' && loaves(city)) out.push(['fresh bread', 5]);
  for (const [g, much] of [['fish', 6], ['beer', 8], ['flax', 6]]) if (by === 'road' && city.goods[g] > 0) out.push([{ fish: 'fish', beer: 'beer', flax: 'linen' }[g], much]);
  for (const [kind, far, much] of [['well', NEAR.well, 6], ['shrine', NEAR.shrine, 6], ['masks', NEAR.masks, 6]]) if (city.items.some((i) => i.kind === kind && !i.left && close(i, home, far))) out.push([KINDS[kind].name.toLowerCase(), much]);
  if (bored(city)) out.push(['idle hands', -bored(city)]);
  if (city.polis?.proud > city.minutes) out.push(['a trouble well met', 10]);
  { const { felt } = lasting(city) || {}; if (felt) out.push([...felt]); }
  if (stands(city, 'moot')) out.push(['the moot', 4]);
  if (spiritIn(city)?.yours) out.push(['the animal of your own year', OWN]);
  if (city.items.some((i) => i.kind === 'sports' && i.open && close(i, home, NEAR.sports))) out.push(['the sports hall', 8]);
  if (prank(city)?.on) out.push(prank(city).on);
  if (home.sad) { // a bad day is felt, however much else is fine
    const over = Math.max(0, out.reduce((n, [, m]) => n + m, 0) - 100); if (over) out.push(['more is not possible', -over]);
    out.push([home.why || 'a bad day', -home.sad]);
  }
  return out;
}
export const aim = (city, home) => Math.max(0, Math.min(100, feels(city, home).reduce((n, [, m]) => n + m, 0)));
/** What all homes use up in an hour. */
export function wants(city) {
  const out = Object.fromEntries(GOODS.map((g) => [g, 0])), { eats } = lawOf(city);
  for (const h of city.items) if (h.kind === 'home' && h.people) { const by = supply(city, h); if (by) for (const [g, n] of Object.entries(EATS)) if (g === 'grain' && loaves(city)) out.bread += h.people * n * eats / LOAF; else if (g === 'grain' || by === 'road') out[g] += h.people * n * eats; }
  return out;
}
/** If a maker stops because there is enough of its good in store. */
export const plenty = (city, i) => { const k = recipe(city, i); return Boolean(k?.takes) && city.goods[Object.keys(k.gives)[0]] >= (ENOUGH[Object.keys(k.gives)[0]] ?? Infinity); };
/** What a work has ready for a carrier, and what it still has to work with. */
export const pile = (i) => i.pile || 0;
export const stock = (i, g) => i.stock?.[g] || 0;
const making = (city) => { const wanted = needed(city), share = (wanted ? Math.min(1, hands(city) / wanted) : 1) * lawOf(city).works * (lasting(city)?.works || 1), blessed = stands(city, 'temple'), fat = gift(city, 'ox'), drag = carts(city); return (i) => (i.left || i.hurt || i.rest || !recipe(city, i) || plenty(city, i) ? 0 : share * (blessed && ['farm', 'flax'].includes(i.kind) ? 1.25 : 1) * (fat && ['farm', 'flax'].includes(i.kind) ? 1.1 : 1) * (i.kind === 'farm' && ground(i.x + 2, i.y + 2).ground !== 'soil' ? 0.5 : 1) * (city.goods.tools > 0 && TOOLED.includes(i.kind) ? 1.25 : 1) * (i.beast ? 1.2 : 1) * (i.cart ? drag : 1) * lavish(city, i) * (city.polis?.shabby ? 1 - REPAIRS.worn : 1)); };
/** How much a work gives on this land, against elsewhere. */
export const lavish = (city, i) => { const k = KINDS[i.kind]; return k.takes ? 1 : YIELDS[LANDS[landIn(city)].name]?.[Object.keys(k.gives || {})[0]] ?? 1; };
/** What all repairs of a day cost. */
export function repairs(city) {
  const out = { timber: 0, stone: 0 }; if (!city.best) return out;
  for (const i of city.items) if (!i.left && !i.rest && i.kind !== 'market' && !KINDS[i.kind].line && !GATES.includes(i.kind) && !['well', 'orchard', 'shrine', 'temple'].includes(i.kind)) for (const [g, n] of Object.entries(i.kind === 'home' ? REPAIRS.home : REPAIRS.work)) out[g] += n;
  return out;
}
/** How fast somebody goes this year, with a cart or on foot. */
const brisk = (city, cart) => (gift(city, cart ? 'horse' : 'rabbit') ? 1.1 : 1);
/** What every work brings to the store in an hour, and takes from it, as things are now. A slow way there makes it less. */
export function flows(city) {
  const speed = making(city), out = Object.fromEntries(GOODS.map((g) => [g, 0]));
  let works = 0;
  for (const i of city.items) {
    for (const [g, n] of Object.entries(uses(city, i) || {})) if (i.open) out[g] -= n / 24;
    const k = recipe(city, i);
    if (!k) continue;
    let much = speed(i); if (much && TOOLED.includes(i.kind)) works++;
    const [, most] = Object.entries(k.gives)[0];
    if (i.leg) much = Math.min(much, (i.cart ? CART : SACK) * brisk(city, i.cart) / Math.max(0.5, i.leg / 30) / most);
    if (k.takes && Object.keys(k.takes).some((g) => spare(city, g, i.kind) < 0.5 && stock(i, g) < 0.5)) much = 0;
    for (const [g, n] of Object.entries(k.takes || {})) out[g] -= n * much;
    for (const [g, n] of Object.entries(k.gives)) out[g] += n * much;
  }
  if (city.goods.tools > 0) out.tools -= works * WEAR;
  return out;
}
/** How many tools a day the smithies make, and how many the works wear out: { made, worn }. `rest` is set while the store has enough and the smithies wait. */
export function toolsOf(city) {
  const speed = making(city), worn = city.items.filter((i) => TOOLED.includes(i.kind) && speed(i)).length * WEAR * 24;
  return { made: city.items.filter((i) => i.kind === 'smithy' && speed(i)).reduce((n, i) => n + speed(i) * MAKES.smithy[1].tools * 24, 0), worn, rest: city.goods.tools >= ENOUGH.tools };
}
/** Minutes that a worker on foot needs for a square of the world, which are thirds of a minute for a plot, and for each step
 * up or down. A cart needs 5 on a road. */
const CARTS = 5, FOOT = { road: 10, grass: 15, soil: 15, beach: 20, slope: 20, forest: 30, rock: 30, house: 40, climb: 15 };
const foot = (city, taken, x, y) => (taken[y * SIZE + x] === 2 ? FOOT.road : taken[y * SIZE + x] ? FOOT.house : FOOT[ground(x, y).ground] ?? FOOT.rock);
/** The quickest way from a work to the market square or a granary: by cart if there is a road all the way, else on foot across the land. */
export function way(city, from) {
  const on = plan(city), taken = Uint8Array.from({ length: SIZE * SIZE }, (_, at) => (!on[at] ? 0 : paved(on[at]) ? 2 : 1)), goal = new Uint8Array(SIZE * SIZE);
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
/** Why something can't be built here, as a sentence, or null if it can. `free` leaves out what it costs. */
export function hinder(city, kind, x, y, free) {
  const k = KINDS[kind], w = k.wide, gate = GATES.includes(kind);
  const shut = closed(city, kind); if (shut) return shut.why;
  let right = 0, road = 0;
  for (let v = 0; v < w; v++) for (let u = 0; u < w; u++) {
    const g = ground(x + u, y + v), i = what(city, x + u, y + v);
    if (!g) return 'That is outside your land.';
    if (g.ground === 'sea') return 'That is the sea.';
    if (gate && i && UNDER.includes(i.kind) && !i.left) { if (i.kind === 'road') road++; } else if (i) return 'Something stands here already.';
    if (g.ground === 'forest') return 'The forest stands here. Build beside it.';
    if (g.height !== ground(x, y).height) return `${k.name} needs level ground, ${w} by ${w} plots.`;
    if (!k.on || k.on.includes(g.ground)) right++;
  }
  if (right < w * w / 2) return `${k.name} needs ${k.on.map((o) => GROUNDS[o].toLowerCase()).join(' or ')}.`;
  if (gate && road < 3) return `${k.name} stands across a finished road.`;
  if (kind === 'camp' || kind === 'lodge') { let trees = 0; for (let v = -2; v < w + 2; v++) for (let u = -2; u < w + 2; u++) if (ground(x + u, y + v)?.ground === 'forest') trees++; if (!trees) return `A ${k.name.toLowerCase()} has to stand beside a forest.`; }
  const short = free ? [] : Object.entries(k.cost).filter(([g, n]) => city.goods[g] < n);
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
    const good = touch / w * 3 - 1.01 * (u * u + v * v); // at a draw the plot that was meant
    if (good > most) { most = good; best = [a + u, b + v]; }
  }
  return best || [a, b];
}
/** Builds something, or says why not. `free` is for those who bring what it takes. */
export function build(city, kind, x, y, free) {
  const no = hinder(city, kind, x, y, free), k = KINDS[kind];
  if (no) return no;
  if (!free) for (const [g, n] of Object.entries(k.cost)) city.goods[g] -= n;
  const made = { id: city.next++, kind, x, y, left: k.time, ...(kind === 'home' ? settlers() : {}), ...(kind === 'temple' ? { paid: 1 } : {}) };
  if (GATES.includes(kind)) { // it takes the place of the road and the wall under it, and gives them back later
    const under = city.items.filter((i) => UNDER.includes(i.kind) && i.x >= x && i.y >= y && i.x < x + k.wide && i.y < y + k.wide);
    made.over = under.map((i) => [i.x, i.y, i.kind]);
    if (kind === 'tower') made.shut = false;
    city.items = city.items.filter((i) => !under.includes(i));
  }
  city.items.push(made);
  return null;
}
/** Takes something away again. Half of what it cost comes back, all of it while nobody has begun. */
export function clear(city, item) {
  if (item.kind === 'market') return 'The market square is the heart of the city. It stays.';
  const back = item.left === KINDS[item.kind].time || (item.kind === 'home' && city.polis?.law === 'cynic') ? 1 : 0.5, most = room(city), paid = {};
  for (const { cost } of item.kind === 'temple' ? TEMPLE.slice(0, item.paid || TEMPLE.length) : [KINDS[item.kind]]) for (const [g, n] of Object.entries(cost)) paid[g] = (paid[g] || 0) + n;
  city.items = city.items.filter((i) => i !== item);
  for (const [x, y, kind] of item.over || []) city.items.push({ id: city.next++, kind, x, y, left: 0 });
  for (const [g, n] of Object.entries(paid)) city.goods[g] = Math.max(city.goods[g], Math.min(most, city.goods[g] + n * back));
  return null;
}
/** What a feast costs. A larger city needs more barrels. */
export function banquet(city, great = false) {
  const { people: each, beer, ...more } = FEAST, all = { beer: beer * Math.max(1, Math.ceil(people(city) / each)), ...(great ? more : {}) };
  return gift(city, 'pig') ? Object.fromEntries(Object.entries(all).map(([g, n]) => [g, Math.round(n * 0.8)])) : all;
}
/** Begins a feast for a day, or a great one for three. Returns why not, or null. */
export function feast(city, great = false) {
  if (city.party) return 'The feast is still going on.';
  const cost = banquet(city, great);
  if (Object.entries(cost).some(([g, n]) => city.goods[g] < n)) return `A ${great ? 'great ' : ''}feast needs ${Object.entries(cost).map(([g, n]) => `${n} ${g}`).join(', ')}.`;
  for (const [g, n] of Object.entries(cost)) city.goods[g] -= n;
  city.party = (great ? 3 * 1440 : 1440) + (gift(city, 'goat') ? 1440 : 0);
  return null;
}
/** The part of the great temple that is being built or waits for its goods, from 0 on, or null if there is none. */
export const portion = (i) => (i?.kind === 'temple' && i.left && i.paid ? i.paid - 1 : null);
const floor = (i) => (i.kind === 'temple' && i.paid ? KINDS.temple.time * (1 - i.paid / TEMPLE.length) : 0);
/** If a part of the temple is finished and the next one can begin. */
export const waits = (i) => i?.kind === 'temple' && i.left > 0 && i.left <= floor(i);
/** Pays for the next part of the temple. Returns why not, as a sentence, or null. */
export function goOn(city, i) {
  if (!waits(i)) return 'The builders are still at work.';
  const { cost } = TEMPLE[i.paid], short = lacks(city, cost); if (short) return `You need ${short}.`;
  for (const [g, n] of Object.entries(cost)) city.goods[g] -= n;
  i.paid++; return null;
}
/** Works make their goods, and their carriers bring them to the store and fetch what is needed. */
function toil(city, news) {
  const speed = making(city), most = room(city), out = new Set(city.walkers.map((w) => w.from));
  let works = 0, tame = city.items.some((i) => i.beast); // the first animal comes on the first day
  for (const i of city.items) {
    const { beast, name } = KINDS[i.kind] || {}, k = recipe(city, i); if (!k || i.left) continue;
    const [[good, n]] = Object.entries(k.gives), much = speed(i) * STEP / 60;
    if (much && pile(i) < 2 * CART && Object.entries(k.takes || {}).every(([g, m]) => stock(i, g) >= m * much)) {
      for (const [g, m] of Object.entries(k.takes || {})) i.stock[g] -= m * much;
      i.pile = pile(i) + n * much; if (TOOLED.includes(i.kind)) works++;
      if (!i.beast && beast) { i.used = (i.used || 0) + STEP; if (i.used >= (tame ? HELPS : 480)) { tame = true;  i.beast = true; news.push(`${/^[aeiou]/.test(beast) ? 'An' : 'A'} ${beast} has made friends with the people of the ${name.toLowerCase()} and helps them now.`); } }
    }
    if (out.has(i.id) || i.hurt) continue;
    const fetch = k.takes && !i.rest && Object.keys(k.takes).some((g) => stock(i, g) < 2 && spare(city, g, i.kind) >= 1);
    if ((pile(i) < 4 || city.goods[good] >= most) && !fetch) continue;
    const road = way(city, i); if (!road) continue;
    i.leg = road.minutes; i.cart = road.cart;
    const load = {}, take = city.goods[good] >= most ? 0 : Math.min(pile(i), road.cart ? CART : SACK);
    if (take) { load[good] = take; i.pile -= take; }
    city.walkers.push({ kind: 'carrier', from: i.id, trail: [road.path[0]], ahead: road.path.slice(1), wait: 15, cart: road.cart, load });
  }
  if (city.goods.tools > 0) city.goods.tools = Math.max(0, city.goods.tools - works * WEAR * STEP / 60);
  for (const w of [...city.walkers]) {
    w.wait -= 3 * STEP * brisk(city, w.cart); // in thirds of a minute
    const home = city.items.find((i) => i.id === w.from);
    if (!home) { city.walkers = city.walkers.filter((o) => o !== w); continue; }
    while (w.ahead.length && w.wait <= 0) {
      const [x, y] = w.ahead.shift(), [a, b] = w.trail.at(-1), item = what(city, x, y), on = paved(item);
      w.trail.push([x, y]); if (w.cart && !on) w.cart = false; // the road is gone, so the rest goes on foot
      w.wait += w.cart ? CARTS : (on ? FOOT.road : item ? FOOT.house : FOOT[ground(x, y).ground] ?? FOOT.rock) + FOOT.climb * Math.abs(ground(x, y).height - ground(a, b).height);
    }
    if (w.ahead.length || w.wait > 0) continue;
    if (!w.back) {
      for (const [g, n] of Object.entries(w.load)) city.goods[g] = Math.max(city.goods[g], Math.min(most, city.goods[g] + n));
      w.load = {}; w.back = true; w.ahead = w.trail.slice(0, -1).reverse(); w.trail = [w.trail.at(-1)]; w.wait = 30;
      let space = w.cart ? CART : SACK;
      const takes = Object.keys(recipe(city, home)?.takes || {});
      for (const g of takes) { const n = Math.min(space / takes.length, spare(city, g, home.kind), Math.max(0, CART - stock(home, g))); if (n > 0) { w.load[g] = n; city.goods[g] -= n; } }
    } else {
      home.stock ||= {}; for (const [g, n] of Object.entries(w.load)) home.stock[g] = stock(home, g) + n;
      city.walkers = city.walkers.filter((o) => o !== w);
    }
  }
}
/** What travellers think a good is worth, to swap goods for goods. Never for coins. */
export const WORTH = { grain: 1, timber: 1, stone: 1.2, fish: 1.2, flax: 2, beer: 2.2, iron: 4, amber: 8, meat: 1.8, fruit: 1.8, flour: 1.5, bread: 1.6, cakes: 3, 'smoked food': 2.2, boards: 1.2, tools: 7, arms: 9, 'travel food': 2.5 };
/** How often the travellers of a day swap. */
export const swapsOf = (city) => (gift(city, 'monkey') ? 4 : 3);
export const swapped = (city) => (city.swaps.day === today(city) ? city.swaps.gone : []);
// ---------- several cities ----------

/** What a ship takes along to found a city: just what a new camp has in its store. */
export const SHIP = { grain: 120, timber: 160, stone: 90 };
export const CARGO = 40; // of one good, once a day from each city
const port = (city) => { const met = joined(city); return city.items.some((i) => i.kind === 'quay' && !i.left && met.has(i.id)); };
/** If travellers can land here. */
export const landed = port;
const lacks = (city, goods) => Object.entries(goods).filter(([g, n]) => city.goods[g] < n).map(([g, n]) => `${Math.ceil(n - city.goods[g])} more ${g}`).join(' and ');
/** Why no ship can leave to found a city, as a sentence, or null. */
export function moored(city) {
  if (!port(city)) return 'A ship leaves from a finished landing place with a road to the market square.';
  const short = lacks(city, SHIP); return short ? `The ship needs ${short}.` : null;
}
/** Sends a ship with settlers and founds a city on another land. Returns the new one, or null. */
export function found(city, land) {
  if (moored(city) || land === landIn(city) || !LANDS[land]) return null;
  for (const [g, n] of Object.entries(SHIP)) city.goods[g] -= n;
  return { ...fresh(land), ...(city.known ? { known: [...city.known] } : {}) }; // what one city has learned, its settlers know
}
/** Sends a boat with goods from one own city to another. The other one needs no landing place, because friends pull the boat up on the beach. Returns why not, or null. */
export function send(from, to, good) {
  if (!GOODS.includes(good)) return 'Nobody knows this good.';
  if (!port(from)) return 'A boat leaves from a finished landing place with a road to the market square.';
  if (from.boat === today(from)) return 'Today’s boat is at sea. The next one leaves tomorrow.';
  const short = lacks(from, { [good]: CARGO }); if (short) return `The boat needs ${short}.`;
  if (to.goods[good] + CARGO > room(to)) return `${LANDS[landIn(to)].name} has no room for ${CARGO} ${good}.`;
  from.goods[good] -= CARGO; to.goods[good] += CARGO; from.boat = today(from);
  return null;
}

/** Six swaps that the travellers of the day like: `n` of `give` for `m` of `get`. A fifth stays with them. */
export function offers(city) {
  const roll = (k, n) => { let h = Math.imul(today(city) * 31 + k, 0x9E3779B1); h ^= h >>> 15; h = Math.imul(h, 0x85EBCA77); return ((h ^ (h >>> 13)) >>> 0) % n; };
  const goods = heardOf(city);
  return Array.from({ length: 6 }, (_, k) => {
    const give = goods[roll(k, goods.length)], rest = goods.filter((g) => g !== give), get = rest[roll(k + 50, rest.length)], n = Math.max(5, Math.round(12 / WORTH[give]) * 5);
    return { give, n, get, m: Math.max(1, Math.floor(n * WORTH[give] * 0.8 / WORTH[get])) };
  });
}
/** Does one of the day's swaps. Returns why not, as a sentence, or null. */
export function swap(city, k) {
  const o = offers(city)[k], gone = swapped(city);
  if (!o) return 'The travellers do not offer that.';
  if (!port(city)) return 'Travellers need a landing place with a road to the market square.';
  if (gone.includes(k)) return 'You have made this swap today.';
  if (gone.length >= swapsOf(city)) return `The travellers swap ${swapsOf(city)} times a day. New ones come tomorrow.`;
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
    let builders = STAGES[city.best].builders; const eager = (open(city, 'sports') ? 1.1 : 1) * (gift(city, 'rooster') ? 1.1 : 1);
    for (const i of city.items) {
      if (!i.left || builders <= 0 || waits(i)) continue;
      const { line, name } = KINDS[i.kind];
      builders -= line ? 0.25 : 1; // four plots of road in the time of one house
      i.left = Math.max(floor(i), i.left - STEP * lawOf(city).builds * eager);
      if (waits(i)) news.push(`${TEMPLE[i.paid - 1].name} of the great temple is finished. Next comes: ${TEMPLE[i.paid].name.toLowerCase()}.`);
      if (!i.left && !line) news.push(i.kind === 'temple' ? 'The great temple is finished. They will tell of your city for a long time.' : `${name} finished.`);
    }
    toil(city, news); serve(city, STEP, news); march(city, STEP, news); roam(city, STEP, news);
    const use = wants(city), { endure } = lawOf(city); let folk = people(city);
    for (const [g, n] of Object.entries(use)) city.goods[g] = Math.max(0, city.goods[g] - n * STEP / 60);
    for (const i of city.items) {
      if (i.hurt) i.hurt = Math.max(0, i.hurt - STEP);
      if (i.kind !== 'home' || i.left || city.minutes % 30) continue;
      if (i.sad) i.sad = Math.max(0, i.sad - 0.5); // a bad day is forgotten within a day
      const to = aim(city, i), up = to > i.mood;
      i.mood = up ? Math.min(to, i.mood + 2) : Math.max(to, i.mood - 1.5 * endure);
      if (city.minutes % 180) continue;
      const most = holds(city, i), full = fed(city) && supply(city, i);
      if (i.people > most || (i.people && folk > FOLK.stay && (!full || i.mood < FOLK.leave) && city.minutes % 720 === 0)) { i.people--; folk--; if (!i.people) news.push('A home stands empty. With grain and a road somebody will come back.'); }
    }
    if (city.minutes % (!city.best && people(city) < FOLK.first ? FOLK.soon : FOLK.every) === 0 && (larder(city) >= FOLK.larder || people(city) < FOLK.stay)) { // one newcomer for the whole city, or two with a landing place
      const free = city.items.filter((i) => i.kind === 'home' && !i.left && i.people < holds(city, i) && (i.mood >= 45 || !i.people || folk < FOLK.stay) && supply(city, i)).sort((a, b) => b.mood - a.mood || a.id - b.id);
      for (const i of free.slice(0, port(city) ? 2 : 1)) i.people++;
    }
    if (city.party) { city.party = Math.max(0, city.party - STEP); if (!city.party) news.push('The feast is over.'); }
    const now = STAGES.findLastIndex((s) => people(city) >= s.from && (city.known?.length || 0) >= s.crafts);
    if (now > city.best) { city.best = now; news.push(`Your ${STAGES[now - 1].name.toLowerCase()} is now a ${STAGES[now].name.toLowerCase()}. New buildings are open.`); }
    if (city.minutes % 60 === 0) { hour(city, news); reach(city, news); } // by the clock, so that it never matters in how many steps time goes by
  }
  return news;
}
const count = (city, kind) => city.items.filter((i) => i.kind === kind && !i.left).length;
const homes = (city, fine) => city.items.filter((i) => i.kind === 'home' && !i.left && i.people && fine(i)).length;
/** Goals, once each and in no hurry. `far` is how far a city is, `need` how far it has to be. The gift is in goods. */
export const GOALS = [
  { id: 'farm', name: 'First furrows', text: 'Finish a field.', need: 1, far: (c) => count(c, 'farm'), gift: { timber: 15 } },
  { id: 'work', name: 'Axe and hammer', text: 'Finish a timber yard and a quarry.', need: 2, far: (c) => Math.min(1, count(c, 'camp')) + Math.min(1, count(c, 'quarry')), gift: { stone: 20 } },
  { id: 'house', name: 'Blue foot, white wall', text: 'Have 4 painted houses. Each needs two or three neighbours.', need: 4, far: (c) => homes(c, (h) => doing(c, h).word === 'thrives'), gift: { timber: 25 } },
  { id: 'cart', name: 'Creaking wheels', text: 'Have three works that send an ox cart on a road.', need: 3, far: (c) => c.items.filter((i) => i.cart).length, gift: { grain: 30 } },
  { id: 'village', name: 'Thirty names', text: 'Give 30 people a home.', need: 30, far: people, gift: { timber: 30, stone: 20 } },
  { id: 'plum', name: 'Plums at the fence', text: 'Have 6 painted houses that touch an orchard.', need: 6, far: (c) => homes(c, (h) => holds(c, h) > HOMES.thrives.people), gift: { flax: 20 } },
  { id: 'brew', name: 'The first barrel', text: 'Have 30 beer in store.', need: 30, far: (c) => Math.floor(c.goods.beer), gift: { flax: 20 } },
  { id: 'beast', name: 'Four legs in the street', text: 'Have 3 animals that help at work.', need: 3, far: (c) => c.items.filter((i) => i.beast).length, gift: { fish: 30 } },
  { id: 'learn', name: 'Chalk on the sleeve', text: 'Let your academy learn 2 steps.', need: 2, far: (c) => c.known?.length || 0, gift: { grain: 40 } },
  { id: 'bread', name: 'The smell of bread', text: 'Have 25 bread in store.', need: 25, far: (c) => Math.floor(c.goods.bread), gift: { fish: 30 } },
  { id: 'law', name: 'A word that counts', text: 'Choose a law.', need: 1, far: (c) => (c.polis?.law ? 1 : 0), gift: { stone: 40 } },
  { id: 'dry', name: 'Dry feet', text: 'Keep high water away from every work and home.', need: 1, far: (c) => c.polis?.dry || 0, gift: { timber: 60 } },
  { id: 'swap', name: 'A fair swap', text: 'Finish a landing place and swap something with travellers.', need: 1, far: (c) => Math.min(1, c.swaps.gone.length), gift: { beer: 20 } },
  { id: 'glad', name: 'Songs in the streets', text: 'Have 10 homes that are 80 content or more.', need: 10, far: (c) => homes(c, (h) => h.mood >= 80), gift: { beer: 40 } },
  { id: 'toll', name: 'Bread and salt at the gate', text: 'Finish a toll place or a gate tower.', need: 1, far: (c) => Math.min(1, count(c, 'toll') + count(c, 'tower')), gift: { iron: 10 } },
  { id: 'tools', name: 'Sharp and well oiled', text: 'Have 10 tools in store.', need: 10, far: (c) => Math.floor(c.goods.tools), gift: { boards: 30 } },
  { id: 'sports', name: 'Best of three', text: 'Open a sports hall, with bread and smoked food for everybody.', need: 1, far: (c) => (open(c, 'sports') ? 1 : 0), gift: { cakes: 20 } },
  { id: 'unit', name: 'Five in a row', text: 'Train a first unit.', need: 1, far: (c) => Math.min(1, (c.band?.length || 0) + (c.trip ? 1 : 0)), gift: { 'smoked food': 20 } },
  { id: 'far', name: 'Mud from far away', text: 'Let a company reach a goal and come home.', need: 1, far: (c) => (c.tale?.there ? 1 : 0), gift: { beer: 40 } },
  { id: 'amber', name: 'Gold of the sea', text: 'Have 30 amber in store.', need: 30, far: (c) => Math.floor(c.goods.amber), gift: { iron: 20 } },
  { id: 'masks', name: 'The bear dances', text: 'Finish a ring of masks.', need: 1, far: (c) => count(c, 'masks'), gift: { beer: 40 } },
  { id: 'city', name: 'A name on every map', text: 'Give 180 people a home.', need: 180, far: people, gift: { iron: 30 } },
  { id: 'temple', name: 'Pride of the coast', text: 'Finish the great temple.', need: 1, far: (c) => count(c, 'temple'), gift: { beer: 80, amber: 20 } },
];
function reach(city, news) {
  for (const g of GOALS) {
    if (city.done.includes(g.id) || g.far(city) < g.need) continue;
    city.done.push(g.id);
    for (const [good, n] of Object.entries(g.gift)) city.goods[good] += n;
    news.push(`Goal reached: ${g.name}. You get ${Object.entries(g.gift).map(([good, n]) => `${n} ${good}`).join(' and ')}.`);
  }
}
const NEW = { lumber: 'timber', wine: 'beer', cloth: 'flax', gold: 'amber' }; // what goods of an older city are called now
/** A saved city, or null if it can't be read. Only what is checked here is used later. */
export function read(text) {
  try {
    const c = JSON.parse(text), number = Number.isFinite, place = ([x, y]) => Number.isInteger(x) && Number.isInteger(y) && inside(x, y);
    const fine = c.v === 6 && (c.land === undefined || (Number.isInteger(c.land) && c.land > 0 && c.land < LANDS.length)) && (c.boat === undefined || number(c.boat)) && number(c.swaps?.day) && Array.isArray(c.swaps.gone) && c.swaps.gone.every(number) && Array.isArray(c.done) && c.done.every((d) => typeof d === 'string') && Number.isInteger(c.best) && c.best >= 0 && c.best < 4 && [c.minutes, c.party, c.next].every(number)
      && GOODS.slice(0, FIRST).every((g) => Object.hasOwn(c.goods, g)) && Object.entries(c.goods).every(([g, n]) => GOODS.includes(g) && number(n) && n >= 0) && c.items.length <= SIZE * SIZE
      && c.items.filter((i) => i.kind === 'market').length === 1 && new Set(c.items.map((i) => i.id)).size === c.items.length
      && c.items.every((i) => (i.kind === 'market' || Object.hasOwn(KINDS, i.kind)) && place([i.x, i.y]) && [i.id, i.left].every(number) && (i.paid === undefined || (i.kind === 'temple' && [1, 2, 3].includes(i.paid))) && [i.pile ?? 0, i.hurt ?? 0, i.used ?? 0, i.leg ?? 0, i.sad ?? 0].every(number) && Object.values(i.stock ?? {}).every(number) && (i.over ?? []).every((o) => place(o) && UNDER.includes(o[2])) && ['string', 'undefined'].includes(typeof i.why) && (i.kind !== 'home' || [i.mood, i.people].every((n) => number(n) && n >= 0)))
      && c.walkers.every((w) => w.kind === 'carrier' && Array.isArray(w.ahead) && w.ahead.every(place) && w.trail.length && w.trail.every(place) && number(w.wait) && Object.entries(w.load).every(([g, n]) => GOODS.includes(g) && number(n))) && sound(c.polis) && (c.turn === undefined || [c.turn?.at, c.turn?.seed].every(number)) && tiled(c.mosaic) && schooled(c) && packed(c) && mapped(c);
    if (!fine) return null;
    for (const g of GOODS) c.goods[g] ??= 0; // a city from before a good was there
    return c;
  } catch { return null; }
}
/** The saved city of this browser. Goods of an older one come along to a new camp, and a broken one begins anew. */
export function restore(text) {
  const c = read(text); if (c) return c;
  const next = fresh();
  try {
    const old = JSON.parse(text); if (!(old.v < 6) || !old.goods) return next;
    for (const [g, n] of Object.entries(old.goods)) { const now = NEW[g] || g; if (GOODS.includes(now) && Number.isFinite(n)) next.goods[now] = Math.max(next.goods[now], Math.min(300, n)); }
    return { ...next, moved: true };
  } catch { return next; }
}
