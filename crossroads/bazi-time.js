// From the clock on the wall to a moment, and to the Sun's own time, for BaZi. Historical time zones and daylight
// saving come from the time zone database every browser and Node already carry (Intl), so nothing is asked over the
// network. Nothing here is kept.
import { validDate } from './zodiac-calendar.js';
import { equationOfTime } from './bazi-sun.js';

const MINUTE = 60_000, DAY = 86_400_000;
/** @type {Map<string, Intl.DateTimeFormat>} */
const clocks = new Map();

/** @param {unknown} zone @returns {zone is string} */
export function knownZone(zone) {
  if (typeof zone !== 'string' || !zone) return false;
  try { clock(zone); return true; } catch { return false; }
}
/** @param {string} zone */
function clock(zone) {
  let one = clocks.get(zone);
  if (!one) {
    one = new Intl.DateTimeFormat('en-US-u-ca-gregory-nu-latn', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    clocks.set(zone, one);
  }
  return one;
}

/** How far a zone's clocks are ahead of Universal Time at a moment, in ms. @param {string} zone @param {number} ms */
export function zoneOffset(zone, ms) {
  const second = Math.floor(ms / 1000) * 1000;
  const { year, month, day, hour, minute, second: s } = /** @type {Record<string, number>} */ (Object.fromEntries(clock(zone).formatToParts(second).map(({ type, value }) => [type, Number(value)])));
  return Date.UTC(year, month - 1, day, hour, minute, s) - second;
}

/** A date and a time as they stood on the wall, as if in Universal Time. Null when they are not real, or before the year 100.
 * @param {string} date YYYY-MM-DD @param {string} time HH:MM */
export function wallTime(date, time) {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date), t = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  // Date.UTC would read the years 1 to 99 as 1901 to 1999.
  return d && t && +d[1] > 99 && validDate(+d[1], +d[2], +d[3]) ? Date.UTC(+d[1], +d[2] - 1, +d[3], +t[1], +t[2]) : null;
}

/** Every moment at which a zone's clocks showed this wall time: usually one, two when clocks were put back, and none
 * when they were put forward past it. @param {number} wall @param {string} zone @returns {number[]} */
export function moments(wall, zone) {
  const offsets = new Set([zoneOffset(zone, wall - DAY), zoneOffset(zone, wall + DAY)]);
  return [...offsets].map((offset) => wall - offset).filter((ms) => wall - zoneOffset(zone, ms) === ms).sort((a, b) => a - b);
}

/** The moment for a wall time that the clocks jumped over: read with the clock from before the jump.
 * @param {number} wall @param {string} zone */
export const skippedMoment = (wall, zone) => wall - zoneOffset(zone, wall - DAY);

/** Local mean solar time: four minutes for each degree of longitude east. @param {number} ms @param {number} longitude */
export const meanSolar = (ms, longitude) => ms + longitude * 4 * MINUTE;
/** True solar time: what a sundial at that longitude shows. @param {number} ms @param {number} longitude */
export const trueSolar = (ms, longitude) => meanSolar(ms, longitude) + equationOfTime(ms) * MINUTE;
