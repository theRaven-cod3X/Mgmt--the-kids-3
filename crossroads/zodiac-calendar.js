// Gregorian calendar dates, used locally. No time, time zone or birth location is needed.
// Chinese New Year, month × 100 + day, ten consecutive years per full row.
// 1901–2100: Hong Kong Observatory, Gregorian-Lunar Calendar Conversion Table,
// https://www.hko.gov.hk/en/gts/time/conversion1_text.htm (first day of the first lunar month).
// 1900: 31 January, checked with ICU's Chinese calendar and the US Naval Observatory's new moon
// https://aa.usno.navy.mil/api/moon/phases/year?year=1900
const FIRST_YEAR = 1900;
const NEW_YEARS = [
  131, 219, 208, 129, 216, 204, 125, 213, 202, 122, // 1900
  210, 130, 218, 206, 126, 214, 203, 123, 211, 201, // 1910
  220, 208, 128, 216, 205, 124, 213, 202, 123, 210, // 1920
  130, 217, 206, 126, 214, 204, 124, 211, 131, 219, // 1930
  208, 127, 215, 205, 125, 213, 202, 122, 210, 129, // 1940
  217, 206, 127, 214, 203, 124, 212, 131, 218, 208, // 1950
  128, 215, 205, 125, 213, 202, 121, 209, 130, 217, // 1960
  206, 127, 215, 203, 123, 211, 131, 218, 207, 128, // 1970
  216, 205, 125, 213, 202, 220, 209, 129, 217, 206, // 1980
  127, 215, 204, 123, 210, 131, 219, 207, 128, 216, // 1990
  205, 124, 212, 201, 122, 209, 129, 218, 207, 126, // 2000
  214, 203, 123, 210, 131, 219, 208, 128, 216, 205, // 2010
  125, 212, 201, 122, 210, 129, 217, 206, 126, 213, // 2020
  203, 123, 211, 131, 219, 208, 128, 215, 204, 124, // 2030
  212, 201, 122, 210, 130, 217, 206, 126, 214, 202, // 2040
  123, 211, 201, 219, 208, 128, 215, 204, 124, 212, // 2050
  202, 121, 209, 129, 217, 205, 126, 214, 203, 123, // 2060
  211, 131, 219, 207, 127, 215, 205, 124, 212, 202, // 2070
  122, 209, 129, 217, 206, 126, 214, 203, 124, 210, // 2080
  130, 218, 207, 127, 215, 205, 125, 212, 201, 121, // 2090
  209, // 2100
];

/** Chinese New Year in a Gregorian year. @param {number} year */
export function lunarNewYear(year) {
  if (!Number.isInteger(year) || year < FIRST_YEAR || year >= FIRST_YEAR + NEW_YEARS.length) return null;
  const code = NEW_YEARS[year - FIRST_YEAR];
  return { month: Math.floor(code / 100), day: code % 100 };
}

const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Check a whole Gregorian date independently of the lunar table. Months start at 1.
 * @param {number} year @param {number} month @param {number} day */
export function validDate(year, month, day) {
  if (!Number.isInteger(year) || year < 1 || year > 9999 ||
      !Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(day) || day < 1) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return day <= (month === 2 && leap ? 29 : MONTH_LENGTHS[month - 1]);
}

/** Rat (0) through Pig (11). The previous animal lasts until the day before Chinese New Year.
 * @param {number} year @param {number} month @param {number} day */
export function animalIndex(year, month, day) {
  if (!validDate(year, month, day)) return null;
  const start = lunarNewYear(year);
  if (!start) return null;
  const before = month < start.month || (month === start.month && day < start.day);
  // 1900 is a Rat year. Adding eleven wraps January 1900 back to Pig.
  return (year - FIRST_YEAR + (before ? 11 : 0)) % 12;
}

// Common fixed tropical sign dates for this game. The first change is to Aquarius on 20 January.
const SIGN_STARTS = [20, 19, 21, 20, 21, 21, 23, 23, 23, 23, 22, 22];

/** Aries (0) through Pisces (11). A month and day alone can include 29 February.
 * @param {number} month @param {number} day */
export function signIndex(month, day) {
  if (!validDate(2000, month, day)) return null;
  const next = (month + 9) % 12;
  return day >= SIGN_STARTS[month - 1] ? next : (next + 11) % 12;
}
