// The way home from the world to the city: wood and stone that are left after a finished trip go into the city store. They
// are practice goods like all others there, and nothing about them is on the chain. The page of the world leaves a cart in
// the browser's memory, and the city unloads it, once in a city day.
import { HAUL } from './balance.js';
import { room } from './city-rules.js';
import { note, polisOf, today } from './polis.js';

const CART = 'dukat-city-cart';
const whole = (n) => Number.isInteger(n) && n >= 0 && n <= 1000;
/** What so many pieces of wood and stone become: { timber, stone }, or null for nothing. */
export function load(wood, stone) {
  if (!whole(wood) || !whole(stone)) return null;
  const timber = Math.min(wood * HAUL.each, HAUL.most), rest = Math.min(stone * HAUL.each, HAUL.most - timber);
  return timber + rest ? { timber, stone: rest } : null;
}
const cart = () => { try { const c = JSON.parse(localStorage.getItem(CART)); return c && typeof c.trip === 'string' ? c : null; } catch { return null; } };
/** Sends the rest of a trip to the city. The same trip counts once, and a fuller cart that still waits stays. Returns the goods, or null. */
export function send(trip, wood, stone) {
  const goods = load(wood, stone), old = cart(); if (!goods) return null;
  const waits = old && !old.done && load(old.wood, old.stone), sum = (g) => (g ? g.timber + g.stone : 0);
  if (old?.trip === trip) return goods;
  if (sum(waits) < sum(goods)) try { localStorage.setItem(CART, JSON.stringify({ trip, wood, stone })); } catch { return null; }
  return goods;
}
/** Unloads a cart into a city, if none came today. Returns what the city book says about it, or null. */
export function take(city, goods) {
  const p = polisOf(city); if (!goods || p.hauled === today(city)) return null;
  const got = {}; for (const [g, n] of Object.entries(goods)) { const before = city.goods[g]; city.goods[g] = Math.max(before, Math.min(room(city), before + n)); got[g] = Math.floor(city.goods[g] - before); }
  p.hauled = today(city);
  const words = Object.entries(got).filter(([, n]) => n).map(([g, n]) => `${n} ${g}`).join(' and ');
  return note(city, words ? `A cart from your walk in the world brings ${words}.` : 'A cart came from your walk in the world, but the store is full.');
}
/** Unloads the cart that waits. Returns what the city book says about it, or null. */
export function unload(city) {
  const c = cart(); if (!c || c.done) return null;
  const got = take(city, load(c.wood, c.stone)); if (!got) return null;
  try { localStorage.setItem(CART, JSON.stringify({ ...c, done: true })); } catch { /* it comes again tomorrow */ }
  return got;
}
