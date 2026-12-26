// One deed that only one law of the city can do. All three cost little or nothing, come once a week and last for a day or
// two, so that none of the laws is clearly best (scripts/try-city.mjs plays with each of them). Practice only, no coins.
import { BREAD, DEED } from './balance.js';
import { gift } from './guests.js';
import { note, today } from './polis.js';
import { outside, placesNear, seat, uncover } from './world.js';

const DAY = 1440;
export const DEEDS = {
  stoic: {
    name: 'Open the store to a neighbour', about: `A town nearby has empty bowls. Your people send ${BREAD} grain. Homes are proud of it for two days, and the town makes room at your border in the world.`,
    felt: ['a shared loaf', 8], lasts: 2 * DAY, no: (city) => (city.goods.grain < BREAD ? `The neighbours need ${BREAD} grain.` : null),
    does(city) {
      city.goods.grain -= BREAD; if (city.chain) return `A cart with ${BREAD} grain went to a town in need.`; // there is no practice world around it
      const w = outside(city), [x, y] = seat(city);
      const town = placesNear(x, y, 24).filter((p) => p.kind === 'town' && !(p.n in w.been)).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
      if (!town) return `A cart with ${BREAD} grain went to a town in need.`;
      w.been[town.n] = today(city); uncover(town.x, town.y, 3); return `A cart with ${BREAD} grain went to ${town.name}. The town is on your map now, and pushes less against your border.`;
    } },
  cynic: {
    name: 'Hold a feast without goods', about: 'Nobody taps a barrel. People bring what they have, sing and dance in the streets for a day.',
    lasts: DAY, no: (city) => (city.party ? 'The feast is still going on.' : null),
    does(city) { city.party = DAY + (gift(city, 'goat') ? DAY : 0); return 'The city held a feast without a single barrel. Everybody brought a song.'; } },
  mixed: {
    name: 'Invite both advisers', about: 'Dobrava and Kubo sit at one table, and for once they agree. For two days people work a tenth more, and homes like the quiet.',
    felt: ['both advisers at one table', 4], works: 1.1, lasts: 2 * DAY, no: () => null,
    does: () => 'Dobrava and Kubo sat at one table until late. Nobody shouted.' },
};
/** The deed of the law that counts now, or nothing. */
export const deedOf = (city) => DEEDS[city.polis?.law];
/** The deed whose days are not over yet. */
export const lasting = (city) => { const d = city.polis?.deed; return d && d.until > city.minutes ? DEEDS[d.law] : null; };
/** Days until the city can do a deed again, whichever law it has then. */
export const rests = (city) => { const d = city.polis?.deed; return d ? Math.max(0, d.day + DEED - today(city)) : 0; };
export function undone(city) {
  const deed = deedOf(city); if (!deed) return 'Without a law there is no such deed.';
  const days = rests(city); return days ? `Once a week is enough. Again in ${days === 1 ? 'one day' : `${days} days`}.` : deed.no(city);
}
/** Does it. Returns why not, as a sentence, or null. */
export function act(city) {
  const no = undone(city); if (no) return no;
  const { law } = city.polis, deed = DEEDS[law]; city.polis.deed = { law, day: today(city), until: city.minutes + deed.lasts }; note(city, deed.does(city)); return null;
}
/** If what a saved city says about its last deed can be used. */
export const meant = ({ deed: d }) => d === undefined || Boolean(d && Object.hasOwn(DEEDS, d.law) && [d.day, d.until].every((n) => Number.isFinite(n) && n >= 0));
