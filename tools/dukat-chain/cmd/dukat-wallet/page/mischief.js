// The mischief that stray dogs and cats make in a city. The larger the city, the more of them live there and the more
// often something falls over. It costs a little for some hours and is gone by itself. The player can send the own dog,
// which ends it at once and keeps the city quiet for a day, or let them play, and then a cat leaves something behind.
// The rules use whole numbers and no chance from outside, so the same city always tells the same story.
import { gift } from './guests.js';
import { deed } from './roles.js';
import { STAGES, people, room, stands } from './city-rules.js';

const HOUR = 60, DAY = 1440, FROM = 8, TO = 20; // they are up to something between these hours
const hash = (...of) => { let h = 0x811C9DC5; for (const c of of.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193); h ^= h >>> 15; h = Math.imul(h, 0x85EBCA77); return (h ^ (h >>> 13)) >>> 0; };
export const MOST = 6; // pairs of a dog and a cat, in the largest city
/** How many dogs live here, and as many cats: always one of each, and one more of each for every 45 people. */
export const pairs = (city) => Math.min(MOST, 1 + Math.floor(people(city) / 45));

/** What can happen. `hours` is how long it lasts, and `on` is what the people of the homes say about it. */
export const PRANKS = {
  stall: { name: 'A stall lies on its side', hours: 5, tell: 'The cats ran under the market stall, the dogs ran through it. Now it lies on its side, and homes are a little less content.', on: ['a stall on its side', -3], end: 'Somebody has put the market stall up again.' },
  fish: { name: 'The fish is gone', hours: 3, tell: 'A cat took three fish from the store. All cats say that it was another cat. Send your dog, or walk after her yourself: she runs away twice.', end: 'Nobody has seen the three fish again.' },
  street: { name: 'Wild games in the street', hours: 4, tell: 'Dogs and cats chase each other between the wheels. Ox carts wait, so works with a cart do a tenth less.', end: 'The street is free again. The dogs are asleep.' },
};
export const prank = (city) => PRANKS[city.polis?.mess?.kind] || null;
/** How much is done by works that send a cart. */
export const carts = (city) => (city.polis?.mess?.kind === 'street' ? 0.9 : 1);
/** If what a saved city says about it can be used. An older one says nothing. */
export const fair = (p) => (p.mess === undefined || p.mess === null || (Object.hasOwn(PRANKS, p.mess.kind) && [p.mess.until, p.mess.fish].every(Number.isInteger) && typeof p.mess.seen === 'boolean')) && (p.calm === undefined || Number.isInteger(p.calm));

/** What keeps order here, in words. Each makes mischief a third rarer. */
export const order = (city) => [
  city.items.filter((i) => i.kind === 'well' && !i.left).length * 60 >= people(city) && stands(city, 'well') && 'enough wells',
  stands(city, 'moot') && 'the moot under the linden',
].filter(Boolean);
/** How many of a thousand hours of the day bring mischief. A camp is too small for it. */
export const chance = (city) => (city.best < 1 || (city.polis?.calm || 0) > city.minutes ? 0 : Math.floor(pairs(city) * 20 * (3 - order(city).length) / 3 / (gift(city, 'dog') ? 2 : 1)));

/** Called once an hour of the city. */
export function play(city, p, news) {
  if (p.mess) {
    if (city.minutes < p.mess.until) return;
    const { kind } = p.mess, gift = ['fish', 'flax', 'amber'][hash(p.seed, 'gift', city.minutes) % 3], n = gift === 'amber' ? 1 : 4; p.mess = null; deed(city, 'played');
    city.goods[gift] = Math.max(city.goods[gift], Math.min(room(city), city.goods[gift] + n));
    news.push(`${PRANKS[kind].end} At the door of the store a cat has left ${n} ${gift}. Do not ask where it is from.`);
    return;
  }
  // Without fish and carts only the stall is left, even twice in a row.
  const hour = Math.floor(city.minutes % DAY / HOUR), can = Object.keys(PRANKS).filter((k) => k !== p.prank && (k !== 'fish' || city.goods.fish >= 3) && (k !== 'street' || city.items.some((i) => i.cart)));
  if (hour < FROM || hour >= TO || hash(p.seed, 'prank', city.minutes) % 1000 >= chance(city)) return;
  const kind = can[hash(p.seed, 'which', city.minutes) % can.length] || 'stall', fish = kind === 'fish' ? 3 : 0;
  city.goods.fish -= fish;
  p.mess = { kind, until: city.minutes + PRANKS[kind].hours * HOUR, fish, seen: false }; p.prank = kind;
  news.push(PRANKS[kind].tell);
}
/** Sends the player's own dog. Returns what it did, or null if there is nothing to do. */
export function fetch(city) {
  const p = city.polis; if (!p?.mess) return null;
  const { kind, fish } = p.mess, back = Math.min(2, fish);
  city.goods.fish = Math.max(city.goods.fish, Math.min(room(city), city.goods.fish + back));
  p.mess = null; p.calm = city.minutes + DAY;
  return { stall: 'Your dog barks once. The stall stands again.', fish: 'Your dog comes back with two fish. It says nothing about the third.', street: 'Your dog sits down in the middle of the street. Everybody goes home.' }[kind] + ' The city is quiet for a day.';
}
/** The player has walked after the cat with the fish, and she lets go of it. All of it comes back. */
export function caught(city) {
  const p = city.polis; if (p?.mess?.kind !== 'fish') return null;
  city.goods.fish = Math.max(city.goods.fish, Math.min(room(city), city.goods.fish + p.mess.fish));
  p.mess = null; p.calm = city.minutes + DAY; deed(city, 'caught');
  return 'She lets go of all three fish and looks as if that had been her idea. The city is quiet for a day.';
}
/** How things are, for the box about dogs and cats. */
export function peace(city) {
  const n = pairs(city), has = order(city), word = `${n === 1 ? 'One stray dog and one stray cat live' : `${n} stray dogs and ${n} stray cats live`} in your ${STAGES[city.best].name.toLowerCase()}.`;
  const next = n < MOST ? ` With ${n * 45} people there will be more.` : '';
  if (city.best < 1) return `${word}${next} A camp has nothing that they could knock over yet.`;
  if ((city.polis?.calm || 0) > city.minutes) return `${word}${next} Your dog has had a word with them, so the city is quiet for now.`;
  return `${word}${next} ${has.length ? `Order is kept by ${has.join(' and ')}.` : 'A well for every 60 people, or a moot, makes their mischief rarer.'}`;
}
