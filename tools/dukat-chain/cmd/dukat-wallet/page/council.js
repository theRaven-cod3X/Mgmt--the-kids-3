// Wishes of the council. Once a city is a stronghold, its council names three works for the common good, and the player
// picks one of them or none. Nothing waits, nothing runs out and nothing is lost by staying away. A wish that comes true
// is thanked with something that everybody can see on the market square and with a line in the city book, never with
// coins and never by chance. Numbers of days are in balance.js. Nothing here is on the chain.
import { WISHES } from './balance.js';
import { knows } from './craft.js';
import { doing, idle, people, stands } from './city-rules.js';
import { today } from './polis.js';

const hash = (...of) => { let h = 0x811C9DC5; for (const c of of.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193); h ^= h >>> 15; h = Math.imul(h, 0x85EBCA77); return (h ^ (h >>> 13)) >>> 0; };
const homes = (city) => city.items.filter((i) => i.kind === 'home' && !i.left && i.people);
const count = (city, kind) => city.items.filter((i) => i.kind === kind && !i.left).length;
/** What stands on the market square for a wish that came true. */
export const SIGNS = { banner: 'a banner', post: 'a carved post', lantern: 'a lantern', wreath: 'a wreath of flowers' };
/** `gives` are goods that the player hands over with a button, for 180 people, and more for more. `days` is for how many days in
 * a row `holds` has to be true at noon. `far` counts something, from the day on which the wish was picked. `can` says if a
 * city is ready for it. `side` is the adviser who likes it best. */
export const WANTED = {
  bread: { side: 'stoic', name: 'Bread for the neighbours', text: 'Send bread to a village that high water hit.', gives: { bread: 60 }, can: (c) => knows(c, 'oven'), sign: 'banner' },
  bridge: { side: 'stoic', name: 'A bridge upriver', text: 'Send boards and stone for a bridge that everybody can use.', gives: { boards: 120, stone: 60 }, can: (c) => knows(c, 'saw'), sign: 'post' },
  tools: { side: 'stoic', name: 'A good start', text: 'Give tools to young people who begin a village of their own.', gives: { tools: 15 }, can: (c) => knows(c, 'smith'), sign: 'post' },
  winter: { side: 'stoic', name: 'Ready for the snow', text: 'Have 400 grain and 80 smoked food in store.', need: 100, far: (c) => Math.floor(Math.min(c.goods.grain / 400, c.goods['smoked food'] / 80) * 100), can: (c) => c.goods.grain < 400 || c.goods['smoked food'] < 80, sign: 'banner' },
  wells: { side: 'stoic', name: 'Water for everybody', text: 'Build two more wells.', need: 2, far: (c, base) => count(c, 'well') - base, base: (c) => count(c, 'well'), sign: 'wreath' },
  calm: { side: 'stoic', name: 'A week of good days', text: 'Keep every home above 50 content for 4 days in a row.', days: 4, holds: (c) => homes(c).every((h) => h.mood > 50), sign: 'wreath' },
  busy: { side: 'stoic', name: 'Something for every hand', text: 'Let no more than a tenth of the people be idle, for 3 days in a row.', days: 3, holds: (c) => idle(c) <= 0.1, sign: 'banner' },
  masks: { side: 'cynic', name: 'Guests for the ring of masks', text: 'Invite three villages to the ring of masks, with beer and smoked food.', gives: { beer: 80, 'smoked food': 20 }, can: (c) => stands(c, 'masks'), sign: 'lantern' },
  lights: { side: 'cynic', name: 'Lights for the shortest day', text: 'Give flax for wicks and amber for the glass.', gives: { flax: 60, amber: 10 }, sign: 'lantern' },
  cakes: { side: 'cynic', name: 'A day for the children', text: 'Bake cakes for every child in the city.', gives: { cakes: 40 }, can: (c) => knows(c, 'graft'), sign: 'wreath' },
  trees: { side: 'cynic', name: 'Shade for lazy afternoons', text: 'Plant three more orchards.', need: 3, far: (c, base) => count(c, 'orchard') - base, base: (c) => count(c, 'orchard'), sign: 'wreath' },
  feast: { side: 'cynic', name: 'A reason to dance', text: 'Hold a feast.', need: 1, far: (c, base) => (c.party > base ? 1 : 0), base: (c) => c.party, sign: 'lantern' },
  painted: { side: 'cynic', name: 'Colour on every wall', text: 'Have 24 painted houses.', need: 24, far: (c) => homes(c).filter((h) => doing(c, h).word === 'thrives').length, can: (c) => homes(c).filter((h) => doing(c, h).word === 'thrives').length < 24, sign: 'banner' },
  trip: { side: 'cynic', name: 'Stories from far away', text: 'Let a company reach a goal and come home.', need: 1, far: (c, base) => ((c.trips || 0) > base && c.tale?.there && !c.trip ? 1 : 0), base: (c) => c.trips || 0, can: (c) => knows(c, 'watch'), sign: 'post' },
};
const known = (id) => typeof id === 'string' && Object.hasOwn(WANTED, id);
/** If a city has a council that wishes something. */
export const meets = (city) => city.best >= 3;
export const councilOf = (city) => city.polis?.council || null;
/** What a wish asks for in this city now: the goods, for a larger city more. */
export const asked = (city, id) => Object.fromEntries(Object.entries(WANTED[id].gives || {}).map(([g, n]) => [g, Math.round(n * Math.max(1, people(city) / 180) / 5) * 5]));
/** How far the picked wish is: { far, need, unit }. */
export function progress(city) {
  const p = councilOf(city)?.pick; if (!p) return null; const w = WANTED[p.id];
  if (w.gives) { const goods = Object.entries(asked(city, p.id)); return { far: goods.filter(([g, n]) => city.goods[g] >= n).length, need: goods.length, ready: goods.every(([g, n]) => city.goods[g] >= n) }; }
  return w.days ? { far: p.run || 0, need: w.days } : { far: Math.max(0, Math.min(w.need, w.far(city, p.base || 0))), need: w.need };
}
/** Three wishes: one that the elder likes, one that the fool likes, and one more. The last two that came true wait a while. */
function name(city, c) {
  const late = c.won.slice(-2).map((w) => w.id), can = Object.keys(WANTED).filter((id) => !late.includes(id) && (WANTED[id].can?.(city) ?? true)), out = [];
  const take = (list, why) => { if (list.length) out.push(list[hash(city.polis.seed, why, c.day) % list.length]); };
  take(can.filter((id) => WANTED[id].side === 'stoic'), 'elder'); take(can.filter((id) => WANTED[id].side === 'cynic'), 'fool'); take(can.filter((id) => !out.includes(id)), 'third');
  return out;
}
/** Picks one of the three wishes, or with null puts it back. Returns why not, or null. */
export function pickWish(city, id) {
  const c = councilOf(city); if (!c) return 'There is no council yet.';
  if (id === null) { c.pick = null; return null; }
  if (!c.offer.includes(id)) return 'The council does not wish that now.';
  c.pick = { id, ...(WANTED[id].base ? { base: WANTED[id].base(city) } : {}), ...(WANTED[id].days ? { run: 0 } : {}) }; return null;
}
function done(city, news) {
  const c = councilOf(city), { id } = c.pick, w = WANTED[id], text = `The council thanks you for “${w.name}”. Now ${SIGNS[w.sign]} stands on the market square.`;
  c.won.push({ id, day: today(city) }); c.pick = null; c.offer = []; c.day = today(city);
  city.polis.log.push({ day: today(city), text }); if (city.polis.log.length > 40) city.polis.log.shift(); news.push(text);
}
/** Hands over the goods of the picked wish. Returns why not, or null. */
export function give(city, news = []) {
  const p = councilOf(city)?.pick; if (!p || !WANTED[p.id].gives) return 'There is nothing to hand over.';
  const goods = Object.entries(asked(city, p.id)), short = goods.filter(([g, n]) => city.goods[g] < n);
  if (short.length) return `You need ${short.map(([g, n]) => `${Math.ceil(n - city.goods[g])} more ${g}`).join(' and ')}.`;
  for (const [g, n] of goods) city.goods[g] -= n; done(city, news); return null;
}
/** Every hour: looks whether a wish came true. */
export function look(city, news) {
  const p = councilOf(city)?.pick; if (!p) return; const w = WANTED[p.id];
  if (w.days) { if (city.minutes % 1440 === 720) p.run = w.holds(city) ? (p.run || 0) + 1 : 0; if ((p.run || 0) >= w.days) done(city, news); } else if (w.far && w.far(city, p.base || 0) >= w.need) done(city, news);
}
/** Every morning: the council meets, at first when the city is a stronghold and then seven days after a wish came true or was not picked. */
export function gather(city, news) {
  if (!meets(city)) return;
  const c = (city.polis.council ||= { day: today(city), offer: [], pick: null, won: [] });
  if (c.pick || (c.offer.length && today(city) < c.day + WISHES) || (!c.offer.length && c.won.length && today(city) < c.day + WISHES)) return;
  c.day = today(city); c.offer = name(city, c); news.push('The council has three wishes. You can pick one.');
}
/** Days until the council meets again, or 0 if it has wishes now. */
export const pause = (city) => { const c = councilOf(city); return c && !c.offer.length ? Math.max(1, c.day + WISHES - today(city)) : 0; };
/** If what a saved city says about its council can be used. */
export function counselled(p) {
  const c = p.council, whole = (n) => Number.isInteger(n) && n >= 0;
  return c === undefined || Boolean(c && whole(c.day) && Array.isArray(c.offer) && c.offer.length <= 3 && c.offer.every(known) && Array.isArray(c.won) && c.won.every((w) => w && known(w.id) && whole(w.day))
    && (c.pick === null || (c.pick && known(c.pick.id) && Number.isFinite(c.pick.base ?? 0) && whole(c.pick.run ?? 0))));
}
