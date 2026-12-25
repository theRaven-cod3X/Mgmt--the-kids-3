// The rules of a city, without any picture: what may stand where, what it costs, and what happens as time goes by.
// The Game of Life runs through the streets: a home with two or three homes around it thrives, alone it fades, crowded
// it grumbles. Sellers carry food along the roads, and homes grow or decay with what they bring. This is for trying out. Nothing here is on the chain, and all numbers are first proposals.

export const SIZE = 24; // squares each way
const STEP = 5; // minutes that are worked out at once

export const GOODS = ['grain', 'lumber', 'stone', 'wine', 'oil', 'marble', 'copper', 'bronze', 'iron', 'gold'];
export const STAGES = [{ name: 'Camp', from: 0, builders: 2 }, { name: 'Village', from: 30, builders: 3 }, { name: 'Town', from: 80, builders: 4 }, { name: 'City', from: 160, builders: 5 }];

/** What can be built. `on` names the grounds, `time` is in minutes, `stage` is when it opens, `hands` are the people it
 * needs, `gives` is what it wins in an hour with all of them. */
export const KINDS = {
  home: { name: 'Home', about: 'Begins as a shack and grows. It wants two or three homes beside it, and a road at most two squares away.', cost: { lumber: 10, stone: 5 }, time: 35 },
  road: { name: 'Road', about: 'Joins work to the market, and sellers walk on it.', cost: { stone: 1 }, time: 5 },
  stall: { name: 'Food market', about: 'Sends out a seller, who walks 14 squares of road and fills the larders on the way. It needs a road to the great market.', cost: { lumber: 20, stone: 10 }, time: 60, hands: 2 },
  well: { name: 'Well', about: 'Water for homes up to four squares away. A lonely home next to it counts one neighbour more.', cost: { stone: 10 }, time: 30 },
  garden: { name: 'Garden', about: 'A home next to it counts one neighbour less, if it has too many.', cost: { lumber: 5 }, time: 20 },
  farm: { name: 'Farm', about: 'Grain. Dark, fertile soil gives twice as much as grass.', cost: { lumber: 15 }, time: 45, on: ['soil', 'grass'], hands: 4, gives: { grain: 4 } },
  camp: { name: 'Lumber camp', about: 'Lumber. It has to stand beside a forest.', cost: { lumber: 10 }, time: 45, hands: 3, gives: { lumber: 3 } },
  quarry: { name: 'Quarry', about: 'Stone, from bare rock.', cost: { lumber: 20 }, time: 60, on: ['rock'], hands: 4, gives: { stone: 2.5 } },
  granary: { name: 'Granary', about: 'Room for 300 more of every good.', cost: { lumber: 40, stone: 20 }, time: 120 },
  watch: { name: 'Watch house', about: 'Sends out a guard, who walks 14 squares of road and brings troublemakers home.', cost: { lumber: 20, stone: 20 }, time: 90, hands: 2 },
  shrine: { name: 'Shrine', about: 'Homes up to three squares away stay fairly content while they have food. Mansions want one nearby, or a theatre.', cost: { lumber: 20, stone: 30 }, time: 180 },
  vineyard: { name: 'Vineyard', about: 'Wine, on a sunny slope. Mansions and festivals need it.', cost: { lumber: 30 }, time: 120, on: ['slope'], hands: 4, gives: { wine: 1 }, stage: 1 },
  grove: { name: 'Olive grove', about: 'Olive oil. Villas need it. The trees like grass and slopes.', cost: { lumber: 30 }, time: 180, on: ['grass', 'slope'], hands: 3, gives: { oil: 0.8 }, stage: 1 },
  marble: { name: 'Marble quarry', about: 'Marble, from the white rock at the foot of the mountain.', cost: { lumber: 60 }, time: 240, on: ['marble'], hands: 6, gives: { marble: 0.8 }, stage: 1 },
  copper: { name: 'Copper mine', about: 'Copper, from the reddish rock. A forge makes bronze of it.', cost: { lumber: 60, stone: 20 }, time: 360, on: ['copper'], hands: 6, gives: { copper: 0.8 }, stage: 2 },
  forge: { name: 'Forge', about: 'Turns copper into bronze.', cost: { lumber: 40, stone: 60 }, time: 240, hands: 4, takes: { copper: 1 }, gives: { bronze: 1 }, stage: 2 },
  iron: { name: 'Iron mine', about: 'Iron, from the dark rock. All other work goes a tenth better while there is some.', cost: { lumber: 60, stone: 20 }, time: 360, on: ['iron'], hands: 6, gives: { iron: 0.8 }, stage: 2 },
  theatre: { name: 'Theatre', about: 'Homes up to six squares away stay content while they have food.', cost: { lumber: 80, marble: 40, oil: 30 }, time: 480, wide: 2, stage: 2 },
  gold: { name: 'Gold mine', about: 'Gold, from the few veins near the peak. It is a good, not a coin.', cost: { lumber: 90, stone: 60, iron: 10 }, time: 720, on: ['gold'], hands: 8, gives: { gold: 0.3 }, stage: 3 },
  temple: { name: 'Great temple', about: 'Two days of work, and the pride of the whole coast.', cost: { stone: 100, marble: 150, bronze: 40, gold: 60 }, time: 2880, wide: 3, stage: 3 },
};
/** What a home can become. `needs` is what it must have for that, besides what the steps before it need. */
export const HOMES = [
  { name: 'Shack', people: 3, needs: [] },
  { name: 'Cottage', people: 5, needs: ['grain'] },
  { name: 'House', people: 7, needs: ['water'] },
  { name: 'Villa', people: 9, needs: ['oil', 'calm'] },
  { name: 'Mansion', people: 12, needs: ['wine', 'beauty'] },
];
export const NEEDS = { grain: 'grain', water: 'a well up to four squares away', oil: 'olive oil', calm: 'content people', wine: 'wine', beauty: 'a shrine or a theatre nearby' };
export const TAXES = [{ name: 'None', rate: 0, mood: 1 }, { name: 'Fair', rate: 1, mood: 0 }, { name: 'Heavy', rate: 2, mood: -3 }]; // mood: what it does to it in an hour
const EATS = [['grain', 0.05, 0], ['oil', 0.01, 3], ['wine', 0.01, 4]]; // a person in an hour, from which step on
export const REACH = 14; // squares a seller or a guard walks before turning back
const PACE = 10; // minutes for a square
const LARDER = 3 * 24; // hours a full larder lasts
const ANGRY = 20; // below this somebody from the home makes trouble
const MARKET = { x: 11, y: 11, wide: 2 };
export const GROUNDS = { sea: 'Sea', beach: 'Beach', grass: 'Grass', soil: 'Fertile soil', slope: 'Sunny slope', forest: 'Forest', rock: 'Bare rock', marble: 'White rock with marble', copper: 'Reddish rock with copper', iron: 'Dark rock with iron', gold: 'Rock with a vein of gold' };

const wave = (n, k) => Math.sin(n * 1.7 + k) * 0.6 + Math.sin(n * 0.6 + k * 2) * 0.7;
const VEINS = { marble: [[8, 1], [9, 1], [1, 9]], copper: [[1, 6], [2, 5]], iron: [[5, 2], [6, 1]], gold: [[1, 1], [2, 0]] };
/** The valley: mountains in the north, slopes below them, a forest in the west, the sea in the east. */
export const LAND = Array.from({ length: SIZE * SIZE }, (_, i) => {
  const x = i % SIZE, y = Math.floor(i / SIZE), far = x + y + wave(x - y, 1);
  const shore = 20.4 + wave(y, 3) * 0.8;
  if (x > shore) return { ground: 'sea', height: 0 };
  if (x > shore - 1.2 && far > 12) return { ground: 'beach', height: 1 };
  const height = far < 11 ? 4 + Math.floor((11 - far) * 0.75) : far < 18 ? 3 : 2;
  let ground = far < 11 ? 'rock' : far < 17 && x > y - 4 ? 'slope' : x + wave(y, 5) < 6 && y > 9 ? 'forest' : x > 8 && x < 18 && y > 15 && y < 22 ? 'soil' : 'grass';
  for (const [name, places] of Object.entries(VEINS)) if (places.some(([a, b]) => a === x && b === y)) ground = name;
  return { ground, height };
});
const inside = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE;
export const ground = (x, y) => (inside(x, y) ? LAND[y * SIZE + x] : null);

const settlers = () => ({ mood: 60, people: 0, level: 0, up: 0, down: 0, larder: { grain: 8, oil: 0, wine: 0 } });
/** A new camp: a market, three homes and what the ship brought. */
export function fresh() {
  const city = { v: 2, minutes: 480, best: 0, party: 0, next: 1, tax: 1, paid: 0, turn: 0, walkers: [], done: [], goods: Object.fromEntries(GOODS.map((g) => [g, 0])), items: [] };
  Object.assign(city.goods, { grain: 120, lumber: 160, stone: 90 });
  city.items.push({ id: city.next++, kind: 'market', x: MARKET.x, y: MARKET.y, left: 0 });
  for (const [x, y] of [[14, 10], [15, 10], [14, 11]]) city.items.push({ id: city.next++, kind: 'home', x, y, left: 0, ...settlers(), level: 1, people: 4 });
  for (const [x, y] of [[13, 10], [13, 11], [13, 12], [13, 13]]) city.items.push({ id: city.next++, kind: 'road', x, y, left: 0 });
  return city;
}
export const wide = (kind) => (kind === 'market' ? MARKET.wide : KINDS[kind].wide || 1);
/** What stands on a square, or undefined. */
export const what = (city, x, y) => city.items.find((i) => x >= i.x && y >= i.y && x < i.x + wide(i.kind) && y < i.y + wide(i.kind));
const near = (a, x, y, far = 1) => x >= a.x - far && y >= a.y - far && x < a.x + wide(a.kind) + far && y < a.y + wide(a.kind) + far;
const about = (city, home, kind) => city.items.filter((i) => i.kind === kind && !i.left && i !== home && near(i, home.x, home.y)).length;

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
  if (need === 'water') return city.items.some((i) => i.kind === 'well' && !i.left && near(i, home.x, home.y, 4));
  if (need === 'beauty') return city.items.some((i) => !i.left && ((i.kind === 'shrine' && near(i, home.x, home.y, 3)) || (i.kind === 'theatre' && near(i, home.x, home.y, 6))));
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
/** The gold that the homes give in a day, as things are now. Content people in fine homes give most. */
export const tax = (city) => city.items.reduce((n, h) => n + (h.kind === 'home' && h.mood >= 35 ? h.people * h.level * h.mood * 0.0002 : 0), 0) * TAXES[city.tax].rate;

const beside = (a) => { const w = wide(a.kind), out = []; for (let k = 0; k < w; k++) out.push([a.x + k, a.y - 1], [a.x + k, a.y + w], [a.x - 1, a.y + k], [a.x + w, a.y + k]); return out; };
/** The works that a road joins to the market. A road leads on to the four squares beside it. */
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
/** What every work wins in an hour as things are now. */
export function flows(city) {
  const met = joined(city), hands = people(city), wanted = needed(city), share = wanted ? Math.min(1, hands / wanted) : 1;
  const out = Object.fromEntries(GOODS.map((g) => [g, 0]));
  for (const i of city.items) {
    const k = KINDS[i.kind];
    if (!k?.gives || i.left || i.hurt) continue;
    let much = share * (met.has(i.id) ? 1 : 0.5) * (i.kind === 'farm' && ground(i.x, i.y).ground !== 'soil' ? 0.5 : 1);
    if (i.kind !== 'iron' && city.goods.iron > 0) much *= 1.1;
    if (k.takes) { for (const [g, n] of Object.entries(k.takes)) if (city.goods[g] < n * STEP / 60) much = 0; for (const [g, n] of Object.entries(k.takes)) out[g] -= n * much; }
    for (const [g, n] of Object.entries(k.gives)) out[g] += n * much;
  }
  return out;
}
/** Why something can't be built here, as a sentence, or null if it can. */
export function hinder(city, kind, x, y) {
  const k = KINDS[kind], w = wide(kind);
  if ((k.stage || 0) > city.best) return `${k.name} opens when your camp has grown into a ${STAGES[k.stage].name.toLowerCase()}, with ${STAGES[k.stage].from} people.`;
  for (let v = 0; v < w; v++) for (let u = 0; u < w; u++) {
    const g = ground(x + u, y + v);
    if (!g) return w > 1 ? `${k.name} needs ${w} by ${w} squares.` : 'That is outside your land.';
    if (g.ground === 'sea') return 'That is the sea.';
    if (what(city, x + u, y + v)) return 'Something stands here already.';
    if (g.ground === 'forest') return 'The forest stands here. Build beside it.';
    if (k.on && !k.on.includes(g.ground)) return `${k.name} needs ${k.on.map((o) => GROUNDS[o].toLowerCase()).join(' or ')}.`;
    if (g.height !== ground(x, y).height) return `${k.name} needs level ground.`;
  }
  if (kind === 'camp' && ![-1, 0, 1].some((v) => [-1, 0, 1].some((u) => ground(x + u, y + v)?.ground === 'forest'))) return 'A lumber camp has to stand beside a forest.';
  const short = Object.entries(k.cost).filter(([g, n]) => city.goods[g] < n);
  if (short.length) return `You need ${short.map(([g, n]) => `${Math.ceil(n - city.goods[g])} more ${g}`).join(' and ')}.`;
  return null;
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
/** Everybody on the roads goes one square on. */
function walk(city, news) {
  const met = joined(city);
  for (const w of [...city.walkers]) {
    const [x, y] = w.trail.at(-1), base = city.items.find((i) => i.id === w.from);
    const gone = () => { city.walkers = city.walkers.filter((o) => o !== w); };
    if (!base || !roadAt(city, x, y)) { gone(); continue; }
    if (w.kind === 'seller') for (const h of city.items) {
      if (h.kind !== 'home' || h.left || !near(h, x, y, 2)) continue;
      for (const [g, n, from] of EATS) {
        if (h.level < from - 1) continue;
        const much = Math.min(city.goods[g], Math.max(0, Math.max(3, h.people) * n * LARDER - h.larder[g]));
        h.larder[g] += much; city.goods[g] -= much;
      }
    }
    if (w.kind === 'guard') for (const t of city.walkers.filter((o) => o.kind === 'trouble')) {
      const [a, b] = t.trail.at(-1);
      if (Math.max(Math.abs(a - x), Math.abs(b - y)) > 2) continue;
      city.walkers = city.walkers.filter((o) => o !== t);
      const h = city.items.find((i) => i.id === t.from); if (h) h.mood = Math.max(h.mood, 35);
      news.push('A guard has calmed a troublemaker and brought them home.');
    }
    if (w.kind === 'trouble') {
      for (const h of city.items) if (h.kind === 'home' && h.id !== w.from && near(h, x, y)) h.mood = Math.max(0, h.mood - 2);
      const work = !w.done && w.trail.length > 3 && city.items.find((i) => KINDS[i.kind]?.gives && !i.left && !i.hurt && near(i, x, y));
      if (work) { w.done = true; work.hurt = 720; news.push(`${KINDS[work.kind].name} damaged by a troublemaker. It stands still for half a day.`); }
    }
    if (w.back) { w.trail.pop(); if (!w.trail.length) gone(); continue; }
    const ways = [[x + 1, y], [x, y + 1], [x - 1, y], [x, y - 1]].filter(([a, b]) => roadAt(city, a, b) && !w.trail.some(([c, d]) => c === a && d === b));
    if (w.trail.length < REACH && ways.length) { w.trail.push(choose(city, ways)); continue; }
    if (w.kind === 'trouble') { gone(); continue; }
    w.back = true; base.route = [...w.trail]; w.trail.pop(); if (!w.trail.length) gone();
  }
  const out = (from) => city.walkers.some((w) => w.from === from.id);
  const send = (kind, from, starts) => { const ways = starts.filter(([a, b]) => roadAt(city, a, b)); if (ways.length) city.walkers.push({ kind, from: from.id, trail: [choose(city, ways)] }); return ways.length > 0; };
  if (city.minutes % 60) return;
  for (const i of city.items) {
    if (i.left || out(i)) continue;
    if (i.kind === 'market' || (i.kind === 'stall' && met.has(i.id))) send('seller', i, beside(i));
    if (i.kind === 'watch') send('guard', i, beside(i));
    if (i.kind === 'home' && angry(i) && city.minutes % 360 === 0 && city.walkers.filter((w) => w.kind === 'trouble').length < 3) {
      const close = []; for (let v = -2; v < 3; v++) for (let u = -2; u < 3; u++) close.push([i.x + u, i.y + v]);
      if (send('trouble', i, close)) news.push('Somebody from an unhappy home is out in the streets and spreads anger.');
    }
  }
}
/** Lets time go by. Returns what happened, as sentences. */
export function pass(city, minutes) {
  const news = [];
  for (let gone = 0; gone < minutes; gone += STEP) {
    city.minutes += STEP;
    let builders = STAGES[city.best].builders;
    for (const i of city.items) {
      if (!i.left || !builders) continue;
      builders--;
      i.left = Math.max(0, i.left - STEP);
      if (!i.left && i.kind !== 'road') news.push(i.kind === 'temple' ? 'The great temple is finished. They will tell of your city for a long time.' : `${KINDS[i.kind].name} finished.`);
    }
    const flow = flows(city), most = room(city);
    for (const g of GOODS) if (flow[g]) city.goods[g] = Math.max(0, flow[g] > 0 ? Math.max(city.goods[g], Math.min(most, city.goods[g] + flow[g] * STEP / 60)) : city.goods[g] + flow[g] * STEP / 60);
    for (const i of city.items) if (i.hurt) i.hurt = Math.max(0, i.hurt - STEP);
    if (city.minutes % PACE === 0) walk(city, news);
    const calm = city.items.filter((i) => !i.left && (i.kind === 'shrine' || i.kind === 'theatre'));
    for (const i of city.items) {
      if (i.kind !== 'home' || i.left) continue;
      const word = city.party ? 'thrives' : doing(city, i).word;
      const floor = Math.max(word === 'fades' ? 20 : 10, ...calm.filter((c) => near(c, i.x, i.y, c.kind === 'shrine' ? 3 : 6)).map((c) => (c.kind === 'shrine' ? 50 : 70)));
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
  { id: 'house', name: 'No longer a hut', text: 'Let a home grow into a house.', need: 1, far: (c) => homes(c, (h) => h.level > 1), gift: { lumber: 25 } },
  { id: 'stall', name: 'Fresh bread!', text: 'Open a food market.', need: 1, far: (c) => count(c, 'stall'), gift: { grain: 30 } },
  { id: 'village', name: 'Thirty names', text: 'Give 30 people a home.', need: 30, far: people, gift: { lumber: 30, stone: 20 } },
  { id: 'full', name: 'Full larders', text: 'Have 8 homes with food for two days or more.', need: 8, far: (c) => homes(c, (h) => h.people && h.larder.grain >= h.people * 2.4), gift: { grain: 60 } },
  { id: 'glad', name: 'Songs in the streets', text: 'Have 10 homes that are 80 content or more.', need: 10, far: (c) => homes(c, (h) => h.people && h.mood >= 80), gift: { wine: 20 } },
  { id: 'villa', name: 'A view of the sea', text: 'Let a home grow into a villa.', need: 1, far: (c) => homes(c, (h) => h.level > 2), gift: { oil: 20 } },
  { id: 'gold', name: 'A full chest', text: 'Have 50 gold in store.', need: 50, far: (c) => Math.floor(c.goods.gold), gift: { marble: 20 } },
  { id: 'mansion', name: 'Columns at the door', text: 'Let a home grow into a mansion.', need: 1, far: (c) => homes(c, (h) => h.level > 3), gift: { marble: 40 } },
  { id: 'theatre', name: 'The first play', text: 'Finish a theatre.', need: 1, far: (c) => count(c, 'theatre'), gift: { wine: 40 } },
  { id: 'city', name: 'A name on every map', text: 'Give 160 people a home.', need: 160, far: people, gift: { bronze: 20 } },
  { id: 'quarter', name: 'The fine quarter', text: 'Have 8 mansions at once.', need: 8, far: (c) => homes(c, (h) => h.level > 3), gift: { gold: 20 } },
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
  if (city.items.some((i) => KINDS[i.kind]?.gives && !i.left && !joined(city).has(i.id))) return 'Some work has no road to the market, so only half of it arrives.';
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
    if (c.v === 1) { // from before there were sellers and taxes
      Object.assign(c, { v: 2, tax: 1, paid: 0, turn: 0, walkers: [], done: [] });
      c.items = c.items.map((i) => (i.kind === 'home' ? { ...settlers(), ...i, level: i.people ? 1 : 0, larder: { grain: 20, oil: 0, wine: 0 } } : i));
    }
    c.done ??= [];
    const fine = c.v === 2 && Array.isArray(c.done) && Number.isInteger(c.best) && c.best >= 0 && c.best < 4 && [c.minutes, c.party, c.paid, c.turn, c.next].every(number) && TAXES[c.tax] && GOODS.every((g) => number(c.goods[g]))
      && c.items.filter((i) => i.kind === 'market').length === 1
      && c.items.every((i) => (i.kind === 'market' || Object.hasOwn(KINDS, i.kind)) && inside(i.x, i.y) && number(i.left) && (i.kind !== 'home' || ([i.mood, i.people, i.up, i.down].every(number) && HOMES[i.level] && EATS.every(([g]) => number(i.larder[g])))))
      && c.walkers.every((w) => ['seller', 'guard', 'trouble'].includes(w.kind) && w.trail.length && w.trail.every(([x, y]) => inside(x, y)));
    return fine ? c : fresh();
  } catch { return fresh(); }
}
