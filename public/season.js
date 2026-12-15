// The season: which zodiac year it is, and where Pip is on his journey. Every site shows it, so the calendar and
// the roadmap are felt everywhere, not only on malign.io/roadmap.html. Pure: nothing is kept or sent.
// One file, copied as it is into crossroads/, playground/ and public/ (test/season.test.js checks the copies, and
// that STATION is the roadmap's station).
//
// Lunar New Year dates: the Hong Kong Observatory's Gregorian-Lunar calendar conversion tables (2026 to 2031).
// The years are cultural reference points, never predictions or deadlines.

/** @typedef {{ sign: string, animal: string, emoji: string, from: string }} Year */
/** @type {readonly Readonly<Year>[]} */
export const YEARS = Object.freeze([
  { sign: 'Wood Snake', animal: 'Snake', emoji: '🐍', from: '2025-01-29' },
  { sign: 'Fire Horse', animal: 'Horse', emoji: '🐎', from: '2026-02-17' },
  { sign: 'Fire Goat', animal: 'Goat', emoji: '🐐', from: '2027-02-06' },
  { sign: 'Earth Monkey', animal: 'Monkey', emoji: '🐒', from: '2028-01-26' },
  { sign: 'Earth Rooster', animal: 'Rooster', emoji: '🐓', from: '2029-02-13' },
  { sign: 'Metal Dog', animal: 'Dog', emoji: '🐕', from: '2030-02-03' },
  { sign: 'Metal Pig', animal: 'Pig', emoji: '🐖', from: '2031-01-23' },
].map((y) => Object.freeze(y)));

/** Where Pip is on the roadmap (crossroads/roadmap.js): station `at` of `of`, and its animal. */
export const STATION = Object.freeze({ at: 6, of: 12, animal: 'Snake', emoji: '🐍', phase: 'A0, the preparation' });

/** A date as YYYY-MM-DD in the visitor's own time zone. @param {Date} [d] */
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The zodiac year a day falls in (null before 2025's Lunar New Year). @param {string} [day] YYYY-MM-DD */
export function yearOf(day = today()) {
  let found = null;
  for (const y of YEARS) if (day >= y.from) found = y;
  return found;
}

/** One line for any page: “The Year of the Fire Horse. Pip is at station 6 of 12, the Snake.” @param {string} [day] */
export function seasonLine(day = today()) {
  const y = yearOf(day);
  return `${y ? `${y.emoji} The Year of the ${y.sign}. ` : ''}Pip is at station ${STATION.at} of ${STATION.of}, the ${STATION.animal} ${STATION.emoji}.`;
}
