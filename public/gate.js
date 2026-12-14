import { MIN_AGE } from './config.js';

// Returns 'ok', 'young', or 'ask-birthday' when the birth year alone cannot decide.
// The year itself is never stored anywhere.
// The coarse age group kept instead of the birth year.
/** @param {number} year @param {Date} [today] @returns {string} */
export function ageGroupFor(year, today = new Date()) {
  const age = today.getFullYear() - year - 1; // the youngest they can be, so nobody is placed in an older group by mistake
  return age < 18 ? '16-17' : age < 25 ? '18-24' : age < 45 ? '25-44' : age < 65 ? '45-64' : '65+';
}

/** @param {number} year @param {Date} [today] @returns {'ok' | 'young' | 'ask-birthday'} */
export function checkYear(year, today = new Date()) {
  const turning = today.getFullYear() - year; // the age reached during this calendar year
  if (turning > MIN_AGE) return 'ok';
  if (turning < MIN_AGE) return 'young';
  return 'ask-birthday';
}
