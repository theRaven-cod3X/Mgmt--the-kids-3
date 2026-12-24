import { MIN_AGE } from './config.js';

// The year itself is never stored anywhere.
// The coarse age group kept instead of the birth year.
/** @param {number} year @param {Date} [today] @returns {string} */
export function ageGroupFor(year, today = new Date()) {
  const age = today.getFullYear() - year - 1; // the youngest they can be, so nobody is placed in an older group by mistake
  // Everyone the gate lets in is 18 or over, so the youngest group starts there. ('16-17' is only found in records
  // from before the game became adults only.)
  return age < 25 ? '18-24' : age < 45 ? '25-44' : age < 65 ? '45-64' : '65+';
}

// Seniors are no group of their own. The device still writes the two names it always wrote, so that an older release
// knows every player as an adult. Whatever is shown, said or sent uses the one group, 45 and over.
/** @param {string | null | undefined} group */
export const ageBand = group => group === '45-64' || group === '65+' ? '45+' : group ?? null;

/** @param {number} year @param {Date} [today] @returns {'ok' | 'young' | 'ask-birthday'} */
export function checkYear(year, today = new Date()) {
  const turning = today.getFullYear() - year; // the age reached during this calendar year
  if (turning > MIN_AGE) return 'ok';
  if (turning < MIN_AGE) return 'young';
  return 'ask-birthday';
}

// A birthday matters at both boundaries. Only the choice of destination survives a youth answer.
/** @param {number} year @param {string | null} birthday @param {Date} [today] */
export function ageDestination(year, birthday, today = new Date()) {
  const turning = today.getFullYear() - year;
  const gate = checkYear(year, today);
  if (gate === 'ok') return 'ok';
  if ((turning === 13 || gate === 'ask-birthday') && !birthday) return 'ask-birthday';
  if (gate === 'ask-birthday') return birthday === 'yes' ? 'ok' : 'teens';
  return turning < 13 || (turning === 13 && birthday !== 'yes') ? 'kids' : 'teens';
}

// An older release let 16–17 year olds play. Its 'ok' alone cannot enable accounts or chat.
/** @typedef {{gate: string, ageGroup: string | null}} Age */
/** @param {Age | null} p */
export const isAdult = (p) => p?.gate === 'ok' && ['18-24', '25-44', '45+'].includes(ageBand(p.ageGroup) || '');

/** A fragment can open Pip's landing page, never grant access to a player.
 * @param {string} route @param {(Age & { pin?: unknown, cryptoReady?: boolean }) | null} player @param {boolean} visitingPip
 */
export function ageRoute(route, player, visitingPip) {
  if (visitingPip || (player && !isAdult(player))) return 'pip';
  if (!player && ['play', 'wallet', 'matters', 'players', 'hero', 'you', 'human', 'pin', 'inbox', 'donate', 'jury'].includes(route)) return 'home';
  if (route === 'jury' && (!player?.pin || player.cryptoReady !== true)) return 'games';
  return route;
}

/** The leaderboard and the gallery are the adults' too: without a player of their own, a guest says the birth year first.
 * @param {string} route @param {Age | null} player @param {boolean} told */
export const asksYear = (route, player, told) => ['leaderboard', 'gallery'].includes(route) && !isAdult(player) && !told;

// A self-declaration for this visit only. No stored profile (including old 'young', 16–17
// and missing age bands), previous session or URL can speak for the person now at the screen.
// pagehide also runs on the way into the browser's back/forward cache.
/** @param {{ addEventListener(type: 'click', listener: (event: Event) => void): void }} button @param {(signal: AbortSignal) => void} open @param {() => void} close */
export function adultVisit(button, open, close) {
  /** @type {AbortController | null} */
  let visit = null;
  button.addEventListener('click', (event) => {
    if (!event.isTrusted || visit) return;
    visit = new AbortController();
    open(visit.signal);
  });
  const reset = () => {
    if (!visit) return;
    visit.abort();
    visit = null;
    close();
  };
  window.addEventListener('pagehide', reset);
  return Object.assign(() => visit?.signal, { reset });
}

// An interrupted setup has an adult age band, but hasn't yet protected the profile.
// Only the two setup questions and exits that discard the active player are safe until then.
/** @param {string} route @param {import('./store.js').Player | null} player */
export function setupRoute(route, player) {
  if (!player || player.pin || ['home', 'who', 'pip', 'practice', 'learn', 'rules', 'new', 'human'].includes(route)) return route;
  return player.humanCheck ? 'pin' : 'human';
}

// Reusing a local browser session for another service always requires a PIN.
/** @param {import('./store.js').Player} player */
export function reusableSession(player) {
  return isAdult(player) && !!player.pin && !!player.session &&
    (!player.sessionUntil || player.sessionUntil > new Date().toISOString());
}
