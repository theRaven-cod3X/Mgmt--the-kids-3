// Expeditions: the one thing a player can send out. A city trains units, packs travel food and gives one order. Once a
// company has left it follows its own program, and nobody can call it back or steer it. Nobody dies, no animal is killed,
// and what a goal holds is written there before anybody leaves. Nothing here is on the chain, and all numbers are first proposals.
import { GATES, GOODS, KINDS, SIZE, ground, joined, paved, people, room, what, wide } from './city-rules.js';
import { gift } from './guests.js';
import { SPARE_GRAIN } from './balance.js';
import { knows } from './craft.js';
import { today } from './polis.js';
import { unitsOut, wandering } from './world.js';

const DAY = 1440;
export const CREW = 5, FOOD = 3, PACK = 20; // people in a unit, travel food it eats in a day, pieces it carries home
/** `arms` and `time` are for the training. `way` helps to find the way, and `hold` to stand against wolves and raiders. */
export const UNITS = {
  scouts: { name: 'Scouts', one: 'scouts', about: 'They read clouds and tracks, and see trouble early.', arms: 2, time: DAY, way: 3, hold: 1, coat: '#378366' },
  guards: { name: 'Spear guards', one: 'spear guards', about: 'They stand close together. At home they keep raiders away from the stores.', arms: 4, time: 2 * DAY, way: 1, hold: 3, coat: '#C6352D' },
  riders: { name: 'Riders', one: 'riders', about: 'A company of riders alone needs half the time and half the food. They need a horse that has joined your city at a quarry or a sawmill.', arms: 5, time: 3 * DAY, way: 2, hold: 2, coat: '#286497' },
};
/** `days` is one way, `way` and `hold` are what a company needs to walk past every trouble. `holds` is all there is, the
 * most precious first. `asks` goes along as a gift, `side` is where they leave the picture. */
export const PLACES = {
  forest: { name: 'The far forest', about: 'Old oaks, wild game and berries as big as a thumb.', days: 1, way: 3, hold: 2, holds: { amber: 4, fruit: 20, meat: 30 }, side: 'west', face: 'lodge' },
  village: { name: 'A village in trouble', about: 'High water took their grain. They have flax and iron, and good beer.', days: 2, way: 3, hold: 4, asks: { grain: 40 }, holds: { iron: 12, beer: 20, flax: 30 }, side: 'south', face: 'home' },
  ruins: { name: 'The old walls', about: 'Somebody lived there long before us. Nobody knows their name.', days: 3, way: 5, hold: 6, step: 'maps', holds: { amber: 12, iron: 25, stone: 60 }, side: 'west', face: 'shrine' },
  pass: { name: 'The snowy pass', about: 'Behind it people work iron better than we do, and they like guests.', days: 4, way: 6, hold: 9, step: 'maps', asks: { beer: 40 }, holds: { amber: 20, tools: 20, iron: 40 }, side: 'north', face: 'quarry' },
};
/** The one order for the whole trip. */
export const ORDERS = {
  back: { name: 'Turn back early', about: 'At the first trouble on the way out they come home, with nothing lost. They save food and gifts, pick some fruit, and can soon try again.' },
  safe: { name: 'Play it safe', about: 'They wait a day until the trouble is gone. That takes more food.' },
  on: { name: 'Go on to the goal', about: 'They push through. If all goes well they bring a third more. If not, some are hurt and rest for two days, a third of the load is lost, and a unit may stay behind in a village and never serve again. Even a strong company has a small risk.' },
};
export const QUIET = 7, SPARE = 4; // days until a goal has something again, and days of spare food at most
const REST = 2 * DAY, BOLD = 1 / 3, STAYS = 40, LIKES = 5, PICKED = 10; // what boldness adds, and how often in a hundred a unit stays behind after a fight, or after a bold trip past one, and the fruit that a unit picks when it turns back early
const plural = (n, one, many = `${one}s`) => (n === 1 ? `one ${one}` : `${n} ${many}`);
const roll = (...of) => { let h = 0x811C9DC5; for (const c of of.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193); h ^= h >>> 15; h = Math.imul(h, 0x85EBCA77); return ((h ^ (h >>> 13)) >>> 0) % 100; };

export const bandOf = (city) => city.band || [];
/** Everybody of the company who is at home, trained and rested. */
export const ready = (city) => bandOf(city).filter((u) => !u.rest);
/** How many units a city can have: one for every 25 people, and six at most. */
export const units = (city) => Math.min(6, Math.floor(people(city) / 25));
const all = (city) => bandOf(city).length + (city.trip?.units.length || 0) + unitsOut(city) + (city.drill ? 1 : 0);
/** People who can't work now, because they are on the way or have to rest. */
export const missing = (city) => CREW * ((city.trip?.units.length || 0) + bandOf(city).filter((u) => u.rest).length) + wandering(city);
const yard = (city) => city.items.find((i) => i.kind === 'drill' && !i.left);
export const horse = (city) => city.items.some((i) => i.beast && !i.left && KINDS[i.kind]?.beast === 'horse');

/** Why a unit can't be trained now, as a sentence, or null if it can. */
export function untrained(city, kind) {
  const u = Object.hasOwn(UNITS, kind) && UNITS[kind], place = yard(city);
  if (!u) return 'Nobody knows such a unit.';
  if (!place) return 'It takes a finished training yard.';
  if (!joined(city).has(place.id)) return 'The training yard needs a road to the market square.';
  if (city.drill) return city.drill.kind === kind ? 'They are training now.' : 'The yard trains one unit at a time.';
  if (all(city) >= units(city)) return units(city) >= 6 ? 'Six units are enough for one city.' : `One unit needs 25 people behind it. With ${25 * (all(city) + 1)} people you can train another one.`;
  if (kind === 'riders' && !horse(city)) return 'No horse has joined your city yet. One comes to a quarry or a sawmill that goes on for a while.';
  return city.goods.arms < u.arms ? `You need ${Math.ceil(u.arms - city.goods.arms)} more arms.` : null;
}
/** Begins to train a unit. Returns why not, or null. */
export function train(city, kind) {
  const no = untrained(city, kind); if (no) return no;
  city.goods.arms -= UNITS[kind].arms; city.drill = { kind, left: UNITS[kind].time };
  return null;
}
/** Lets the training go on for so many minutes. craft.js calls this while the yard has bread and smoked food. */
export function exercise(city, minutes, news) {
  const d = city.drill; d.left -= minutes; if (d.left > 0) return;
  (city.band ||= []).push({ kind: d.kind }); delete city.drill;
  news.push(`${UNITS[d.kind].name} are ready. They are at home and work like everybody else until you send them.`);
}

/** What a plan comes to, before anybody leaves. `plan` is { goal, units: { scouts: 1, … }, spare: days, order }. */
export function outfit(city, plan) {
  const g = PLACES[plan.goal], who = Object.keys(UNITS).flatMap((k) => Array(plan.units[k] || 0).fill(k)), sum = (what) => who.reduce((n, k) => n + UNITS[k][what], 0);
  const quick = who.length > 0 && who.every((k) => k === 'riders'), legs = 2 * g.days;
  return { who, quick, days: quick ? g.days : legs, food: Math.ceil(who.length * FOOD * (legs + plan.spare) / (quick ? 2 : 1)), way: sum('way'), hold: sum('hold'), carry: who.length * PACK };
}
/** Grain that nobody in the city needs, after the gift for a goal. */
export const spareGrain = (city, goal) => Math.max(0, Math.floor(city.goods.grain - (PLACES[goal]?.asks?.grain || 0) - room(city) * SPARE_GRAIN.above));
/** If the grain store is so full that a company should take some of it along. */
export const brimful = (city) => city.goods.grain >= room(city) * SPARE_GRAIN.full;
/** What feeds a company of this size: spare grain first, because it would only lie there, and travel food for the rest. `lacks` is what is still missing then. */
export function rations(city, goal, food) {
  const baked = Math.min(food, Math.floor(spareGrain(city, goal) / SPARE_GRAIN.each)), packed = Math.min(food - baked, Math.floor(city.goods['travel food']));
  return { packed, grain: baked * SPARE_GRAIN.each, lacks: food - packed - baked };
}
/** Why a goal is closed now, as a sentence, or null. */
export function shutGoal(city, goal) {
  const g = Object.hasOwn(PLACES, goal) && PLACES[goal]; if (!g) return 'Nobody knows this place.';
  if (g.step && !knows(city, g.step)) return 'Nobody finds the way without “Maps”. Your academy can learn it.';
  const left = city.went?.[goal] ? city.went[goal] + QUIET - today(city) : 0;
  return left > 0 ? `Your people were there not long ago. It has something again in ${plural(left, 'day')}.` : null;
}
/** Why a company can't leave with this plan, as a sentence, or null if it can. */
export function hold(city, plan) {
  if (city.trip) return 'Your company is on the way. One goes at a time.';
  const no = shutGoal(city, plan?.goal); if (no) return no;
  if (!Object.hasOwn(ORDERS, plan.order) || !Number.isInteger(plan.spare) || plan.spare < 0 || plan.spare > SPARE) return 'They need one clear order.';
  const { who, food } = outfit(city, plan), home = ready(city).map((u) => u.kind);
  if (!who.length) return home.length ? 'Choose who goes.' : 'No unit is ready. The training yard trains them.';
  for (const k of Object.keys(UNITS)) if ((plan.units[k] || 0) > home.filter((h) => h === k).length) return `So many ${UNITS[k].one} are not ready at home.`;
  const { lacks } = rations(city, plan.goal, food), short = [...(lacks > 0 ? [['travel food', lacks]] : []), ...Object.entries(PLACES[plan.goal].asks || {}).map(([g, n]) => [g, Math.ceil(n - city.goods[g])]).filter(([, n]) => n > 0)];
  return short.length ? `They need ${short.map(([g, n]) => `${n} more ${g}`).join(' and ')}.` : null;
}
/** Sends a company out. From now on it follows its own program. Returns why not, or null. */
export function depart(city, plan) {
  const no = hold(city, plan); if (no) return no;
  const { who, food, quick } = outfit(city, plan);
  const { packed, grain } = rations(city, plan.goal, food); city.goods['travel food'] -= packed; city.goods.grain -= grain; for (const [g, n] of Object.entries(PLACES[plan.goal].asks || {})) city.goods[g] -= n;
  for (const k of who) city.band.splice(city.band.findIndex((u) => u.kind === k && !u.rest), 1);
  city.trips = (city.trips || 0) + 1;
  city.trip = { goal: plan.goal, units: who, order: plan.order, food, packed, quick, at: 0, step: 0, back: false, there: false, clock: 0, hurt: 0, load: {}, story: [{ day: today(city), text: 'They left through the fields, and the children ran along until the last house.' }] };
  return null;
}

const STORM = ['A storm came over the hills', 'Fog lay on the land', 'The path was gone after the rain'];
const FOES = { wolves: 'Wolves followed them', raiders: 'Raiders stood on the way' };
/** One day of a trip, or half a day for riders. The company decides by its order, and the same trip always goes the same way. */
function stage(city, news) {
  const t = city.trip, g = PLACES[t.goal], tell = (text) => t.story.push({ day: today(city), text }), sum = (what) => t.units.reduce((n, k) => n + UNITS[k][what], 0);
  const luck = roll(city.polis?.seed ?? 1, 'trip', city.trips, t.step++), pick = (list, salt) => { const fresh = list.filter((l) => !t.story.some((s) => s.text.startsWith(l))), from = fresh.length ? fresh : list; return from[roll(luck, salt) % from.length]; };
  const eats = t.units.length * FOOD / (t.quick ? 2 : 1), hungry = t.food < eats; t.food = Math.max(0, t.food - eats);
  if (hungry && !t.back) { t.back = true; tell('The bags were empty before they were there. They turned back.'); }
  else if (hungry && !t.tired) { t.tired = true; tell('The food is gone. They walk slowly and talk about dumplings.'); }
  const turn = () => { t.back = true; };
  if (luck < 24 && !t.lately) {
    const text = pick(STORM, 'storm');
    if (sum('way') >= g.way) tell(`${text}, but they had seen it coming and lost no time.`);
    else if (t.order === 'back' && !t.back) { tell(`${text}. They turned back, as you had told them.`); turn(); t.lately = true; if (t.at) return; }
    else { tell(`${text}. They waited, and it cost them a day.`); t.lately = true; t.slow = true; return; }
  } else if (luck < 48 && !t.lately) {
    const text = FOES[pick(['wolves', 'raiders'], 'foe')];
    if (sum('hold') >= g.hold) {
      const stays = t.order === 'on' && t.units.length > (t.gone || 0) + 1 && roll(luck, city.trips, t.step, 'likes') < LIKES; if (stays) t.gone = (t.gone || 0) + 1;
      tell(`${text}. They stood close together and sang, and the way was free again.${stays ? ` ${UNITS[t.units.at(-t.gone)].name} liked the next village so much that they stayed there.` : ''}`);
    }
    else if (t.order === 'back' && !t.back) { tell(`${text}. They turned back, as you had told them.`); turn(); t.lately = true; if (t.at) return; }
    else if (t.order !== 'on') { tell(`${text}. They made a fire and waited until morning.`); t.lately = true; return; }
    else {
      const lost = []; for (const [k, n] of Object.entries(t.load)) { const gone = Math.floor(n / 3); if (gone) { t.load[k] -= gone; lost.push(`${gone} ${k}`); } }
      if (t.hurt < t.units.length) t.hurt++;
      const stays = (t.gone || 0) < t.units.length && roll(luck, city.trips, t.step, 'stays') < STAYS; if (stays) t.gone = (t.gone || 0) + 1;
      tell(`${text}. They pushed through. Some twisted a foot or lost a boot${lost.length ? `, and ${lost.join(' and ')} were lost` : ''}.${stays ? ` ${UNITS[t.units.at(-t.gone)].name} had enough of adventures. They were made welcome in a village and stay there.` : ''}`);
    }
  } else if (luck > 84) tell(pick(['They slept under the stars and counted them wrong.', 'An old woman gave them soup and asked for a song.', 'They saw a stag with a star between its horns. Three of them saw it, at least.', 'The youngest one carried everybody’s spoons.'], 'quiet'));
  t.lately = false;
  if (!t.back) {
    if (++t.at < g.days) return;
    t.back = t.there = true; let space = t.units.length * PACK;
    for (const [k, n] of Object.entries(g.holds)) { const take = Math.min(space, n); if (take) t.load[k] = take; space -= take; }
    (city.went ||= {})[t.goal] = today(city);
    tell(`${g.name}! ${g.asks ? 'They gave their gift and got more hugs than they could count. ' : ''}They packed ${Object.entries(t.load).map(([k, n]) => `${n} ${k}`).join(', ')}.`);
    return;
  }
  if (--t.at > 0) return;
  if (t.there && t.order === 'on' && !t.hurt && !t.slow && !t.tired) { for (const k of Object.keys(t.load)) t.load[k] = Math.round(t.load[k] * (1 + BOLD)); tell('Boldness paid. They were early everywhere and bring a third more.'); }
  const most = room(city), rest = { ...t.load, 'travel food': Math.floor(Math.min(t.food, t.packed ?? t.food)), grain: Math.floor(Math.max(0, t.food - (t.packed ?? t.food))) * SPARE_GRAIN.each };
  if (!t.there) for (const [k, n] of Object.entries(g.asks || {})) rest[k] = (rest[k] || 0) + n;
  if (!t.there && t.order === 'back') { t.load = { fruit: PICKED * t.units.length }; rest.fruit = t.load.fruit; tell(`On the way home they picked ${t.load.fruit} fruit, and the food they saved is good for the next trip.`); } // what they did not eat or give away comes home too
  for (const [k, n] of Object.entries(rest)) city.goods[k] = Math.max(city.goods[k], Math.min(most, city.goods[k] + n));
  const rested = gift(city, 'snake') ? 2 : 1;
  t.units.slice(0, t.units.length - (t.gone || 0)).forEach((kind, k) => (city.band ||= []).push({ kind, ...(k < t.hurt ? { rest: REST / rested } : t.tired ? { rest: DAY / rested } : {}) }));
  tell('They are home again. The whole street came out to see them.');
  city.tale = { goal: t.goal, there: t.there, load: t.load, story: t.story.slice(-20), units: t.units.slice(0, t.units.length - (t.gone || 0)), hurt: t.hurt, ...(t.gone ? { gone: t.gone } : {}), since: city.minutes };
  delete city.trip;
  news.push(`Your company is home from ${g.name[0].toLowerCase() + g.name.slice(1)}${t.there ? '' : ', but it did not get there'}. Read what happened under “Expeditions”.`);
}
/** Lets the company go on for so many minutes, and the hurt ones rest. */
export function march(city, minutes, news) {
  for (const u of bandOf(city)) if (u.rest) { u.rest -= minutes; if (u.rest <= 0) delete u.rest; }
  const t = city.trip; if (!t) return;
  t.clock += minutes; const long = t.quick ? DAY / 2 : DAY;
  if (t.clock >= long) { t.clock -= long; stage(city, news); }
}

// ---------- on the picture and on the map ----------

const SIDES = { west: (x) => x === 0, south: (x, y) => y === SIZE - 1, north: (x, y) => y === 0 };
const ways = new WeakMap();
/** The plots from the training yard to the edge of the land. Buildings, water and closed gates are in the way. */
export function trail(city, goal) {
  const from = yard(city) || city.items.find((i) => i.kind === 'market'), key = `${goal} ${from.id} ${city.items.length} ${city.items.reduce((n, i) => n + (GATES.includes(i.kind) && i.shut ? i.id : 0), 0)}`, old = ways.get(city.items);
  if (old?.key === key) return old.path;
  const back = new Int32Array(SIZE * SIZE).fill(-2), rows = [[]], w = wide(from.kind), cost = new Uint16Array(SIZE * SIZE).fill(65535); let end = -1;
  const step = (x, y, by, c) => {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE || ground(x, y).ground === 'sea') return;
    const i = what(city, x, y); if (i && !paved(i)) return;
    const at = y * SIZE + x, now = c + (i ? 1 : 2); if (now >= cost[at]) return;
    cost[at] = now; back[at] = by; (rows[now] ||= []).push(at);
  };
  for (let k = 0; k < w; k++) for (const [x, y] of [[from.x + k, from.y + w], [from.x + w, from.y + k], [from.x + k, from.y - 1], [from.x - 1, from.y + k]]) step(x, y, -1, 0);
  for (let c = 1; c < rows.length && end < 0; c++) for (const at of rows[c] || []) {
    if (cost[at] !== c) continue;
    const x = at % SIZE, y = Math.floor(at / SIZE); if (SIDES[PLACES[goal].side](x, y)) { end = at; break; }
    for (const [a, b] of [[x + 1, y], [x, y + 1], [x - 1, y], [x, y - 1]]) step(a, b, at, c);
  }
  const path = []; for (let at = end; at >= 0; at = back[at]) path.unshift([at % SIZE, Math.floor(at / SIZE)]);
  ways.set(city.items, { key, path }); return path;
}
const WALK = 5; // minutes for a plot
/** The people of a company that can be seen now, on their way out or back in: [{ kind, n, x, y }]. */
export function marching(city) {
  const t = city.trip, h = city.tale, out = Boolean(t && !t.back && !t.at && t.step < 1), since = out ? t.clock : h ? city.minutes - h.since : -1;
  if (since < 0 || (!out && t)) return [];
  const path = trail(city, (out ? t : h).goal), who = (out ? t : h).units, list = [];
  who.forEach((kind, u) => { const many = kind === 'riders' ? 2 : 3; for (let k = 0; k < many; k++) { const far = since / WALK - (u * 3 + k) * 1.5, at = Math.floor(far); if (at < 0 || at >= path.length) continue; const [x, y] = path[out ? at : path.length - 1 - at]; list.push({ kind, n: u * 3 + k, x, y }); } });
  return list;
}
/** How far the company is: 0 at home, 1 at the goal. */
export function along(city) {
  const t = city.trip; if (!t) return 0;
  const g = PLACES[t.goal], part = t.clock / (t.quick ? DAY / 2 : DAY);
  return Math.max(0, Math.min(1, (t.at + (t.back ? -part : part)) / g.days));
}

/** If what a saved city says about its company can be used. */
export function packed(c) {
  const number = Number.isFinite, whole = (n) => Number.isInteger(n) && n >= 0, kind = (k) => typeof k === 'string' && Object.hasOwn(UNITS, k), goods = (l) => Boolean(l) && Object.entries(l).every(([g, n]) => GOODS.includes(g) && whole(n) && n < 1000);
  const goal = (g) => typeof g === 'string' && Object.hasOwn(PLACES, g), story = (s) => Array.isArray(s) && s.length < 200 && s.every((l) => number(l?.day) && typeof l.text === 'string'), list = (l) => Array.isArray(l) && l.length <= 6 && l.every(kind);
  const t = c.trip, d = c.drill, h = c.tale;
  return (c.band === undefined || (Array.isArray(c.band) && c.band.length <= 6 && c.band.every((u) => kind(u?.kind) && (u.rest === undefined || (number(u.rest) && u.rest > 0)))))
    && (d === undefined || Boolean(d && kind(d.kind) && number(d.left) && d.left > 0 && d.left <= UNITS[d.kind].time)) && (c.trips === undefined || whole(c.trips))
    && (c.went === undefined || Boolean(c.went && typeof c.went === 'object' && Object.entries(c.went).every(([g, n]) => goal(g) && number(n))))
    && (t === undefined || Boolean(t && goal(t.goal) && list(t.units) && t.units.length && Object.hasOwn(ORDERS, t.order) && [t.food, t.clock].every((n) => number(n) && n >= 0) && [t.at, t.step, t.hurt, t.gone ?? 0, t.packed ?? 0].every(whole) && (t.gone ?? 0) <= t.units.length && [undefined, true].includes(t.slow) && t.at <= PLACES[t.goal].days && [t.back, t.there, t.quick].every((b) => typeof b === 'boolean') && goods(t.load) && story(t.story)))
    && (h === undefined || Boolean(h && goal(h.goal) && list(h.units) && goods(h.load) && story(h.story) && whole(h.hurt) && whole(h.gone ?? 0) && number(h.since) && typeof h.there === 'boolean'))
    && (c.band?.length || 0) + (t?.units.length || 0) + (d ? 1 : 0) <= 6;
}
