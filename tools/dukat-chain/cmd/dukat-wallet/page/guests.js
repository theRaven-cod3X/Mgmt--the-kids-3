// The twelve animals of the zodiac as guests of a city. From a town on they come by themselves, one after another, as soon
// as the place that each of them likes is there. Nobody steers, catches, owns or buys them. Each tells one useful thing
// when it is pressed, and each year of the city belongs to one of them and brings a small gift, the same for everybody.
// There is no luck in it and no fortune telling. Who plays as one of them has its gift in every year, and a little more if it is the animal of the own birth year (soul.js). Where each lives and what it does is made up
// for this game; the order is the old one. Their models are in zodiac.js. Nothing here is on the chain.
import { CARGO, KINDS, banquet, feels, flows, ground, room, wants, what, wide } from './city-rules.js';
import { lane, suggestion } from './city-view.js';
import { closed } from './craft.js';
import { ORDERS, PLACES, outfit, ready, shutGoal } from './journey.js';
import { TROUBLES, foresee, note, polisOf, today } from './polis.js';
import { prank } from './mischief.js';

const YEAR = 28; // days: four seasons of seven
const EVERY = 2; // days between two new guests
const TOWN = 2; // the size from which on they come
const low = (s) => s[0].toLowerCase() + s.slice(1), plural = (n, one, many = `${one}s`) => (n === 1 ? `one ${one}` : `${n} ${many}`);
/** In the order of the race. `at` is the building beside which each likes to be, `place` says so in words, `gives` is what
 * its year brings, and `is` is its character. */
export const ANIMALS = {
  rat: { name: 'Rat', is: 'Quick, thrifty, a little proud', at: 'granary', place: 'beside a granary', gives: 'Stores hold a tenth more.' },
  ox: { name: 'Ox', is: 'Calm and patient', at: 'farm', place: 'at the edge of a field', gives: 'Fields give a tenth more.' },
  tiger: { name: 'Tiger', is: 'Brave, with one sore point', at: 'camp', place: 'in the forest beside a timber yard', gives: 'Wolves stay away.' },
  rabbit: { name: 'Rabbit', is: 'Light and clever', at: 'home', place: 'in the meadow beside the homes', gives: 'Workers on foot are a tenth faster.' },
  dragon: { name: 'Dragon', is: 'Grand and kind', at: 'well', place: 'in the clouds above a well', gives: 'There is no dry wind.' },
  snake: { name: 'Snake', is: 'Quiet and wise', at: 'wall', place: 'at a warm stone wall', gives: 'Tired companies rest half as long.' },
  horse: { name: 'Horse', is: 'Restless and friendly', at: 'road', place: 'beside a road', gives: 'Carts are a tenth faster.' },
  goat: { name: 'Goat', is: 'Gentle, good in company', at: 'quarry', place: 'on the rocks above a quarry', gives: 'A feast lasts a day longer.' },
  monkey: { name: 'Monkey', is: 'Cheeky and helpful', at: 'quay', place: 'at the landing place', gives: 'One more swap a day.' },
  rooster: { name: 'Rooster', is: 'Punctual and loud', at: 'academy', place: 'on the roof of the academy', gives: 'Builders are a tenth faster.' },
  dog: { name: 'Dog', is: 'Loyal, a little too serious', at: 'market', place: 'at the market square', gives: 'There is half as much mischief.' },
  pig: { name: 'Pig', is: 'Kind and never in a hurry', at: 'orchard', place: 'under the trees of an orchard', gives: 'A feast costs a fifth less.' },
};
export const RACE = Object.keys(ANIMALS);
/** The animal to which this year of the city belongs. The first is the year of the rat. */
export const yearOf = (city) => RACE[Math.floor((today(city) - 1) / YEAR) % RACE.length];
/** Days until the next year begins. */
export const daysLeft = (city) => YEAR - ((today(city) - 1) % YEAR);
let me = null; // { animal, yours }, or null. It belongs to the player and is in no city and no code (soul.js)
/** The animal as which somebody plays, and if it is the one of the own birth year. */
export const playAs = (animal, yours = false) => { me = RACE.includes(animal) ? { animal, yours: Boolean(yours) } : null; };
/** Who plays in a city. One on the chain knows only what the chain has recorded, from its last save on. */
export const spiritIn = (city) => (city.chain ? city.spirit : me);
/** If the gift of this animal counts now: in its year, and always for those who play as it. */
export const gift = (city, animal) => spiritIn(city)?.animal === animal || (city.best >= TOWN && yearOf(city) === animal);
/** Who has come so far, in the order in which they came. */
export const guestsOf = (city) => city.polis?.guests?.here || [];
export const everybody = (city) => guestsOf(city).length === RACE.length;
/** If what a saved city says about them can be used. */
export const welcome = (p) => p.guests === undefined || Boolean(p.guests && Number.isInteger(p.guests.next) && (!p.guests.say || (RACE.includes(p.guests.say.who) && ['comes', 'year'].includes(p.guests.say.what))) && Array.isArray(p.guests.here) && p.guests.here.every((a) => RACE.includes(a)) && new Set(p.guests.here).size === p.guests.here.length);

/** Every morning: a guest may come, and a year may begin. */
export function arrive(city, news) {
  if (city.best < TOWN) return;
  const p = polisOf(city), g = (p.guests ||= { here: [], next: today(city) });
  if (today(city) > 1 && (today(city) - 1) % YEAR === 0) { const a = ANIMALS[yearOf(city)]; g.say = { who: yearOf(city), what: 'year' }; news.push(note(city, `The year of the ${low(a.name)} begins. ${a.gives}`)); }
  if (today(city) < g.next) return;
  const who = RACE.find((a) => !g.here.includes(a) && spot(city, a)); if (!who) return;
  g.here.push(who); g.next = today(city) + EVERY; g.say = { who, what: 'comes' };
  news.push(note(city, `A guest has come: the ${low(ANIMALS[who].name)}. You find it ${ANIMALS[who].place}.${everybody(city) ? ' Now all twelve animals of the zodiac are here.' : ''}`));
}

const open = (city, x, y) => { const g = ground(x, y); return Boolean(g) && g.ground !== 'sea' && !what(city, x, y); };
const OVER = { dragon: 46, rooster: 40 }; // cubes above the ground: the clouds and the roof
const spots = new WeakMap();
/** Where an animal is: { x, y }, the middle of a free place as close as can be to the building that it likes, or null. `over` says how
 * high it is, where it is not on the ground. */
export function spot(city, animal) {
  const key = [city.items.length, city.next, city.items.reduce((n, i) => n + (i.left ? 1 : 0), 0)].join(); let kept = spots.get(city.items);
  if (kept?.key !== key) spots.set(city.items, kept = { key }); if (!(animal in kept)) kept[animal] = look(city, animal); return kept[animal];
}
/** Where the ring of twelve wooden figures stands once everybody is here: beside the moot. */
export const ringOf = (city) => (everybody(city) ? spot(city, 'ring') : null);
function look(city, animal) {
  const at = ANIMALS[animal]?.at || 'moot', homes = city.items.filter((i) => i.kind === at && !i.left);
  for (const clear of [true, false]) for (const i of homes.slice(0, 40)) { // first a place that no house in front hides
    const w = wide(at); if (OVER[animal]) return { x: i.x + w / 2, y: i.y + w / 2, over: OVER[animal] };
    for (let r = 1; r <= 4; r++) for (let v = w + r; v >= -r - 2; v--) for (let u = w + r; u >= -r - 2; u--) { // in front first, so that no house hides it
      if (Math.max(-u - 2, -v - 2, u - w, v - w) !== r - 1) continue;
      const x = i.x + u, y = i.y + v, h = ground(x + 1, y + 1)?.height; let ok = !(animal === 'tiger' && ground(x + 1, y + 1)?.ground !== 'forest' && r < 4);
      for (let b = 0; ok && b < 3; b++) for (let a = 0; ok && a < 3; a++) ok = open(city, x + a, y + b) && ground(x + a, y + b).height === h;
      for (let k = 1; ok && clear && k < 5; k++) for (const [a, b] of [[k, k], [k + 1, k - 1], [k - 1, k + 1]]) { const f = what(city, x + 1 + a, y + 1 + b); if (f && !KINDS[f.kind]?.line) ok = false; }
      if (ok) return { x: x + 1.5, y: y + 1.5 };
    }
  }
  return null;
}

/** The useful thing that an animal says: { text, item, kind, at, path, dialog, link }. `item` and `at` are places to show, `kind` a
 * building to begin there, `path` a road, and `dialog` or `link` open something. `others` are the player's other cities, as { name, goods, room }. */
export const HELP = {
  rat(city) {
    const rate = flows(city), use = wants(city), gone = Object.keys(city.goods).map((g) => [g, city.goods[g], (use[g] || 0) - (rate[g] || 0)]).filter(([, n, less]) => n >= 1 && less > 0.01).map(([g, n, less]) => [g, n / less]).sort((a, b) => a[1] - b[1])[0];
    if (!gone) return { text: 'Nothing in the store gets less now.', dialog: 'store-box' };
    return { text: `${gone[0][0].toUpperCase() + gone[0].slice(1)} runs out first, in ${gone[1] < 36 ? `about ${plural(Math.max(1, Math.round(gone[1])), 'hour')}` : `about ${plural(Math.round(gone[1] / 24), 'day')}`} if nothing changes.`, dialog: 'store-box' };
  },
  ox: (city) => { const at = suggestion(city, 'farm'); return at ? { text: 'I know where the best free soil for a field is.', kind: 'farm', at } : { text: 'All the good soil near your city is in use.' }; },
  tiger(city) {
    const troop = ready(city), units = {}; for (const u of troop) units[u.kind] = (units[u.kind] || 0) + 1;
    const all = Object.keys(PLACES).filter((g) => !shutGoal(city, g)); if (closed(city, 'drill')) return { text: 'There are places far out there. First your academy has to learn “The watch”.', dialog: 'study-box' };
    if (!all.length) return { text: 'Your people have just been everywhere they can go. Wait a few days.', dialog: 'trip-box' };
    if (!troop.length) return { text: `${PLACES[all[0]].name} is the easiest way. Train a unit for it.`, dialog: 'trip-box' };
    const safe = all.filter((g) => { const o = outfit(city, { goal: g, units, spare: 0, order: Object.keys(ORDERS)[0] }); return o.way >= PLACES[g].way && o.hold >= PLACES[g].hold; }).at(-1);
    return { text: safe ? `Together your units can pass every trouble on the way to ${low(PLACES[safe].name)}.` : `${PLACES[all[0]].name} is the easiest way, but trouble there is still stronger than your units.`, dialog: 'trip-box' };
  },
  rabbit(city) {
    const far = city.items.filter((i) => !i.left && KINDS[i.kind]?.gives && !i.cart && i.leg > 0).sort((a, b) => b.leg - a.leg).find((i) => lane(city, i)?.length);
    return far ? { text: `The ${low(KINDS[far.kind].name)} has the longest way on foot. A road would help it most.`, path: lane(city, far) } : { text: 'Every work has a cart and a road. There is no shorter way.' };
  },
  dragon(city) {
    const { trouble } = polisOf(city); if (trouble) return { text: `${TROUBLES[trouble.kind].name} comes tomorrow.`, dialog: 'hall-box' };
    const next = foresee(city); return next.days === 2 ? { text: `${TROUBLES[next.kind].name} comes in two days.`, dialog: 'hall-box' } : { text: `The next trouble comes in ${plural(next.days, 'day')}. Two days before I can see what it is.` };
  },
  snake(city) {
    const sad = city.items.filter((i) => i.kind === 'home' && !i.left && i.people).sort((a, b) => a.mood - b.mood)[0]; if (!sad) return { text: 'Nobody lives here yet.' };
    const why = feels(city, sad).filter(([, n]) => n < 0).sort((a, b) => a[1] - b[1])[0];
    return { text: why ? `I know which home is the least content. What weighs most there: ${why[0]}.` : 'Even the least content home has nothing to complain about.', item: sad };
  },
  horse(city, others = []) {
    if (!others.length) return { text: 'You have no other city yet. A ship from your landing place can found one.', dialog: 'city-box' };
    const all = others.flatMap((o) => Object.entries(o.goods).map(([g, n]) => [o.name, g, n / o.room, city.goods[g] / room(city)])).filter(([, , there, here]) => there > here && there > 0.3).sort((a, b) => (b[2] - b[3]) - (a[2] - a[3]))[0];
    return all ? { text: `${all[0]} has more ${all[1]} than you have here. A boat from there brings ${CARGO} a day.`, dialog: 'city-box' } : { text: 'Your other cities have no more of anything than you have here.', dialog: 'city-box' };
  },
  goat: (city) => { const at = suggestion(city, 'quarry'); return at ? { text: 'I know where the best free rock for a quarry is.', kind: 'quarry', at } : { text: 'There is no free rock left near your city.' }; },
  monkey: () => ({ text: 'A small puzzle from the Game of Life waits for you.', link: 'puzzles.html' }),
  rooster(city) {
    const all = city.items.filter((i) => i.left && !KINDS[i.kind]?.line), i = all[0];
    return i ? { text: `The builders finish this ${low(KINDS[i.kind].name)} next.${all.length > 1 ? ` ${all.length - 1} more ${all.length === 2 ? 'waits' : 'wait'}.` : ''}`, item: i } : { text: 'The builders have nothing to do. Give them something.' };
  },
  dog: (city) => { const now = prank(city); return now ? { text: `${now.name}. Send your own dog, or let them play.`, dialog: 'fuss-box' } : { text: 'All is quiet. Here you see where every stray is.', dialog: 'fuss-box' }; },
  pig(city) {
    if (city.party) return { text: 'The feast is on. Everybody is there.' };
    const short = (great) => Object.entries(banquet(city, great)).filter(([g, n]) => city.goods[g] < n).map(([g, n]) => `${Math.ceil(n - city.goods[g])} ${g}`), great = short(true), small = short(false);
    return { text: small.length ? `For a feast you still need ${small.join(' and ')}.` : great.length ? `There is enough beer for a feast. For a great one you still need ${great.join(' and ')}.` : 'Everything for a great feast is there.', dialog: 'hall-box' };
  },
};
export const helpOf = (city, animal, others) => HELP[animal](city, others);
