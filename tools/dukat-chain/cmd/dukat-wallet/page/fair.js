// The weekly market. On one day of the week neighbours come with their carts and take the grain that a city can spare. They
// leave a decoration for the market square. It is there to be looked at: no goods, no coins, no luck, and nothing is lost
// by a city that has nothing to spare. The numbers are in balance.js, and nothing here is on the chain.
import { FAIR } from './balance.js';
import { room } from './city-rules.js';
import { today } from './polis.js';

/** What neighbours leave, in this order. */
export const GIFTS = { sheaf: 'a crown of ears', tub: 'a tub of flowers', birds: 'a birdhouse', spokes: 'a painted cart wheel' };
const kinds = Object.keys(GIFTS);
/** The grain that a city can spare now. */
export const surplus = (city) => Math.max(0, Math.floor(city.goods.grain - room(city) * FAIR.keep));
/** The decoration that came with the market of this number, counted from 0. */
export const giftOf = (n) => kinds[n % kinds.length];
/** Every hour: begins the market at dawn, lets the carts take what is spare for a day, and ends it. */
export function trade(city, news) {
  const p = city.polis, f = p.fair;
  if (f?.until) {
    const take = surplus(city); city.goods.grain -= take; f.took += take;
    if (city.minutes < f.until) return;
    f.until = 0; f.held++;
    const text = `Market day is over. The neighbours took ${f.took} grain and left ${GIFTS[giftOf(f.held - 1)]} on the market square.`;
    p.log.push({ day: today(city), text }); if (p.log.length > 40) p.log.shift(); news.push(text); return;
  }
  const day = today(city) % 7, due = day === FAIR.day || (day === FAIR.again && city.goods.grain >= room(city) * FAIR.full);
  if (!city.best || !due || city.minutes % 1440 !== 360 || surplus(city) < FAIR.least) return;
  p.fair = { held: f?.held || 0, took: 0, until: city.minutes + FAIR.lasts };
  news.push('Market day. The neighbours come for your spare grain.');
}
/** If what a saved city says about its market can be used. */
export const traded = ({ fair: f }) => f === undefined || Boolean(f && [f.held, f.took, f.until].every((n) => Number.isSafeInteger(n) && n >= 0));
