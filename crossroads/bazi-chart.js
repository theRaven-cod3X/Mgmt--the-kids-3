// The Four Pillars from a birth date, and the ten-year cycles after it. Calculation only: the same input and convention
// always give the same chart, and no sentence about a person is made here (bazi-roadmap.js has the words, as themes).
// Nothing is kept, logged or sent: the caller decides what happens to the input, and for kids and teenagers no birth
// date may ever reach this file (ai/RULES.md).
import { animalIndex } from './zodiac-calendar.js';
import { YEAR_DAYS, solarMonth, termStart } from './bazi-sun.js';
import { knownZone, meanSolar, moments, skippedMoment, trueSolar, wallTime, zoneOffset } from './bazi-time.js';
import { STEMS, branchOf, dayPillar, hourPillar, links, monthPillar, pillarAt, stemOf, strength, tenGod, visibleCount, yearPillar } from './bazi-signs.js';

/** @typedef {import('./bazi-signs.js').Pillar} Pillar */
/** @typedef {{ date: string, localTime?: string, timeAccuracy: 'exact' | 'approximate' | 'unknown', timezone?: string, longitude?: number, latitude?: number }} BirthInput
 * `latitude` changes nothing in BaZi; it is accepted and ignored. */
/** @typedef {{ yearBoundary: 'li-chun' | 'lunar-new-year', timeBasis: 'civil' | 'mean-solar' | 'true-solar', dayBoundary: 'midnight' | 'zi-hour', daYunDirection?: 'forward' | 'reverse', version: string }} CalculationConvention */
/** @typedef {{ year: Pillar, month: Pillar, day: Pillar, hour?: Pillar }} Pillars */
/** What the reader should know. `time-unknown`: no hour pillar. `time-approximate`: read with an hour either way.
 * `no-timezone`: read as Universal Time, with a day either way. `no-longitude`: solar time was asked for, clock time was used.
 * `clock-repeated`: clocks went back, the first of the two moments is used. `clock-skipped`: clocks jumped over this time.
 * `near-solar-term`: within five minutes of a new solar month. `old-timezone`: before 1970 the zone's history may be its neighbour's.
 * `year-may-differ` and so on: the pillar is another one somewhere in the possible times; see `alternatives`.
 * @typedef {'time-unknown' | 'time-approximate' | 'no-timezone' | 'no-longitude' | 'clock-repeated' | 'clock-skipped' | 'near-solar-term' | 'old-timezone' | 'year-may-differ' | 'month-may-differ' | 'day-may-differ' | 'hour-may-differ'} Uncertainty */
/** `instant` is the moment used, in ms. `convention` is the one really used.
 * @typedef {Pillars & { dayMaster: string, convention: CalculationConvention, uncertainty: Uncertainty[], alternatives: Pillars[], instant: number }} BirthChart */

/** Changes when any rule of the calculation changes, so that an old chart can be told from a new one. */
export const ENGINE_VERSION = '1';
/** Local mean solar time where the longitude is known. The day turns at midnight; the late 子 hour (23:00 to 24:00) already has the next day's hour stem.
 * @type {Readonly<CalculationConvention>} */
export const CONVENTION = Object.freeze({ yearBoundary: 'li-chun', timeBasis: 'mean-solar', dayBoundary: 'midnight', version: ENGINE_VERSION });
/** The years a birth may be in: the Lunar New Year table and the Sun's series are checked for them. */
export const FIRST_YEAR = 1900, LAST_YEAR = 2100;

/** Who may be asked for a birth date: grown-ups, and only when they choose to. Kids, teenagers and a visitor whose age is
 * not known pick an animal by hand instead (`animal` in bazi-roadmap.js). @param {unknown} age an age group of the passport */
export const mayAskBirth = (age) => age === 'youngadults' || age === 'adults';

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const NAMES = /** @type {const} */ (['year', 'month', 'day', 'hour']);

/** The pillars of one moment. @param {number} instant ms @param {number} wall the clock on the wall, as if in Universal Time
 * @param {CalculationConvention} convention @param {number | undefined} longitude @returns {Pillars} */
function pillarsAt(instant, wall, convention, longitude) {
  const local = convention.timeBasis === 'civil' || longitude === undefined ? wall : (convention.timeBasis === 'mean-solar' ? meanSolar : trueSolar)(instant, longitude);
  const solar = solarMonth(instant), day = Math.floor(local / DAY), hour = Math.floor((local - day * DAY) / HOUR);
  let year = yearPillar(solar.year);
  if (convention.yearBoundary === 'lunar-new-year') {
    // The calendar date of the birthplace decides, as in the passport. Only the year's pillar changes: months follow the Sun.
    const on = new Date(wall), date = [on.getUTCFullYear(), on.getUTCMonth() + 1, on.getUTCDate()], animal = animalIndex(date[0], date[1], date[2]);
    if (animal !== null) year = yearPillar((date[0] - 4) % 12 === animal ? date[0] : date[0] - 1);
  }
  // Around midnight the 子 hour belongs to the day that begins, whichever way the day itself is counted.
  const late = hour === 23 ? 1 : 0;
  return { year, month: monthPillar(solar.year, solar.month), day: dayPillar(day + (convention.dayBoundary === 'zi-hour' ? late : 0)), hour: hourPillar(day + late, Math.floor((hour + 1) / 2) % 12) };
}

/** @param {Pillars} a @param {Pillars} b */
const differ = (a, b) => NAMES.filter((name) => a[name]?.index !== b[name]?.index);
/** @param {Pillars} pillars */
const key = (pillars) => NAMES.map((name) => pillars[name]?.index ?? '').join(' ');

/** The birth chart. Throws a RangeError for a date, time, zone or place that is not real; an unknown time is no error.
 * @param {BirthInput} birth @param {Partial<CalculationConvention>} [wanted] @returns {BirthChart} */
export function birthChart(birth, wanted = {}) {
  const unknown = birth.timeAccuracy === 'unknown' || !birth.localTime, wall = wallTime(birth.date, unknown ? '12:00' : /** @type {string} */ (birth.localTime));
  if (wall === null) throw new RangeError('A birth needs a real date, and a time as HH:MM.');
  const year = new Date(wall).getUTCFullYear();
  if (year < FIRST_YEAR || year > LAST_YEAR) throw new RangeError(`Births from ${FIRST_YEAR} to ${LAST_YEAR} only.`);
  if (birth.timezone !== undefined && !knownZone(birth.timezone)) throw new RangeError('No such time zone.');
  const { longitude } = birth;
  if (longitude !== undefined && !(Math.abs(longitude) <= 180)) throw new RangeError('A longitude is from -180 to 180.');

  /** @type {CalculationConvention} */
  const convention = { ...CONVENTION, ...wanted, version: ENGINE_VERSION };
  /** @type {Set<Uncertainty>} */
  const notes = new Set();
  if (convention.timeBasis !== 'civil' && longitude === undefined) { convention.timeBasis = 'civil'; notes.add('no-longitude'); }

  const zone = birth.timezone;
  if (zone && zone !== 'UTC' && year < 1970) notes.add('old-timezone');
  /** Every moment at which the wall showed this time. @param {number} at @returns {number[]} */
  const when = (at) => { const found = zone ? moments(at, zone) : [at]; return found.length ? found : [skippedMoment(at, /** @type {string} */ (zone))]; };
  /** Without a zone the moment may be half a day or more away. @type {{ instant: number, wall: number }[]} */
  const others = [];
  const add = (/** @type {number} */ at) => {
    // A clock never shows a time it jumps over: read what it showed at that moment.
    for (const instant of when(at)) others.push({ instant, wall: zone ? instant + zoneOffset(zone, instant) : at });
    if (!zone) for (const shift of [-14, 12]) others.push({ instant: at + shift * HOUR, wall: at });
  };
  const instant = when(wall)[0];
  // On a skipped time the clock already shows an hour more. Read what it really showed at that moment.
  const shown = zone ? instant + zoneOffset(zone, instant) : wall;
  if (!zone) notes.add('no-timezone');
  if (unknown) {
    notes.add('time-unknown');
    const start = /** @type {number} */ (wallTime(birth.date, '00:00'));
    // Both ends of the day, and every even hour: the day may turn at 23:00, or by solar time in between.
    for (let at = 0; at < DAY; at += 2 * HOUR) add(start + at);
    add(start + DAY - MINUTE);
  } else {
    if (zone && moments(wall, zone).length > 1) notes.add('clock-repeated');
    if (shown !== wall) notes.add('clock-skipped');
    add(wall);
    if (birth.timeAccuracy === 'approximate') { notes.add('time-approximate'); for (const shift of [-60, -30, 30, 60]) add(wall + shift * MINUTE); }
  }

  const read = (/** @type {{ instant: number, wall: number }} */ one) => {
    const pillars = pillarsAt(one.instant, one.wall, convention, longitude);
    if (unknown) delete pillars.hour;
    return pillars;
  };
  const base = read({ instant, wall: shown });
  /** @type {Map<string, Pillars>} */
  const alternatives = new Map();
  const offer = (/** @type {Pillars} */ pillars) => {
    const changed = differ(base, pillars);
    for (const name of changed) notes.add(`${name}-may-differ`);
    if (changed.length) alternatives.set(key(pillars), pillars);
  };
  others.forEach((one) => offer(read(one)));
  // The Sun crosses a boundary at a moment known to seconds, but a birth is written down to the minute.
  if (!unknown) for (const shift of [-5, 5]) {
    const near = solarMonth(instant + shift * MINUTE), here = solarMonth(instant);
    if (near.month === here.month) continue;
    notes.add('near-solar-term');
    offer({ ...base, month: monthPillar(near.year, near.month), ...(convention.yearBoundary === 'li-chun' ? { year: yearPillar(near.year) } : {}) });
  }
  return { ...base, dayMaster: base.day.stem, convention, uncertainty: [...notes], alternatives: [...alternatives.values()], instant };
}

/** The same birth under every combination of conventions, grouped by result, the asked one first. One group: they all agree.
 * @param {BirthInput} birth @param {Partial<CalculationConvention>} [wanted] @returns {{ pillars: Pillars, conventions: CalculationConvention[] }[]} */
export function compareConventions(birth, wanted = {}) {
  /** @type {Map<string, { pillars: Pillars, conventions: CalculationConvention[] }>} */
  const groups = new Map();
  const add = (/** @type {Partial<CalculationConvention>} */ one) => {
    const chart = birthChart(birth, one), id = key(chart), { convention } = chart;
    const pillars = { year: chart.year, month: chart.month, day: chart.day, ...(chart.hour ? { hour: chart.hour } : {}) };
    const group = groups.get(id) || { pillars, conventions: [] };
    if (!group.conventions.some((other) => JSON.stringify(other) === JSON.stringify(convention))) group.conventions.push(convention);
    groups.set(id, group);
  };
  const first = { ...CONVENTION, ...wanted };
  add(first);
  for (const yearBoundary of /** @type {const} */ (['li-chun', 'lunar-new-year'])) for (const timeBasis of /** @type {const} */ (['civil', 'mean-solar', 'true-solar'])) for (const dayBoundary of /** @type {const} */ (['midnight', 'zi-hour'])) {
    if (timeBasis === 'civil' || birth.longitude !== undefined) add({ ...first, yearBoundary, timeBasis, dayBoundary });
  }
  return [...groups.values()];
}

/** The pillars a chart has, year first. @param {Pillars} chart @returns {Pillar[]} */
export const pillarsOf = (chart) => NAMES.flatMap((name) => chart[name] ? [/** @type {Pillar} */ (chart[name])] : []);

/** Everything tradition reads from the pillars, still as facts: hidden stems and Ten Gods for each pillar, the visible
 * count of the elements, their weighted strength (another thing), harmonies and clashes. @param {Pillars} chart */
export function details(chart) {
  const pillars = pillarsOf(chart), master = stemOf(chart.day.stem), month = branchOf(chart.month.branch).index;
  return {
    dayMaster: master,
    pillars: pillars.map((pillar, i) => ({
      name: NAMES[i], pillar, god: NAMES[i] === 'day' ? null : tenGod(master, stemOf(pillar.stem)),
      hidden: branchOf(pillar.branch).hidden.map((stem) => ({ stem: STEMS[stem], god: tenGod(master, STEMS[stem]) })),
    })),
    count: visibleCount(pillars), strength: strength(pillars, month), links: links(pillars),
  };
}

// ---------- Da Yun, the ten-year cycles ----------
/** The old convention: forward for a yang year and a man or a yin year and a woman, otherwise in reverse. Offered only to a
 * reader who asks for it. The answer is used for this one sum and never kept. @param {Pillar} year @param {'male' | 'female'} sex */
export const traditionalDirection = (year, sex) => /** @type {'forward' | 'reverse'} */ ((year.polarity === 'yang') === (sex === 'male') ? 'forward' : 'reverse');

/** The ten-year cycles. The distance from the birth to the next solar month (or back to the last) gives the start: three
 * days stand for a year. Each cycle has the next pillar after the month's (or the one before it).
 * @param {BirthChart} chart @param {'forward' | 'reverse'} direction @param {number} [count]
 * @returns {{ pillar: Pillar, start: number, end: number, age: number }[]} start and end in ms, age in years at the start */
export function daYun(chart, direction, count = 8) {
  const { year, month } = solarMonth(chart.instant), step = direction === 'forward' ? 1 : -1;
  const border = termStart(year, (direction === 'forward' ? month + 1 : month) * 2), first = Math.abs(border - chart.instant) / DAY / 3;
  const at = (/** @type {number} */ age) => Math.round(chart.instant + age * YEAR_DAYS * DAY);
  return Array.from({ length: count }, (_, i) => ({ pillar: pillarAt(chart.month.index + step * (i + 1)), start: at(first + i * 10), end: at(first + i * 10 + 10), age: first + i * 10 }));
}
