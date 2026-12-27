// Where Pip's passport is kept: this browser's localStorage on malign.io, and nowhere else. Two things are kept.
// `pip.age` is the age group alone, kept with or without a passport, so that a child who crosses to another of Pip's
// sites is never shown a page meant for adults. `pip.passport` is the passport with the PIN's salted lock, kept only
// after the visitor chose a PIN. Nothing here is sent, no date is kept, and *Forget me* removes both.
import { addStamp, ageToTrust, safePassport } from './passport-core.js';

const AGE = 'pip.age', PASSPORT = 'pip.passport';
/** @typedef {Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>} Box */
/** A browser may refuse storage (private windows, settings): then nothing is kept and the page still works. @returns {Box | null} */
const own = () => { try { return globalThis.localStorage || null; } catch { return null; } };

/** @param {Box | null} [box] @returns {import('./passport-core.js').AgeGroup | null} */
export function keptAge(box = own()) {
  try { return ageToTrust(box?.getItem(AGE), null); } catch { return null; }
}

/** Keep the age group. A younger one always wins, unless a passport was just opened with its PIN.
 * @param {unknown} age @param {{ unlocked?: boolean, box?: Box | null }} [how] @returns {import('./passport-core.js').AgeGroup | null} what is kept now */
export function keepAge(age, { unlocked = false, box = own() } = {}) {
  const now = ageToTrust(keptAge(box), age, unlocked);
  try { if (now) box?.setItem(AGE, now); } catch { /* nothing is kept */ }
  return now;
}

/** @param {Box | null} [box] @returns {{ passport: import('./passport-core.js').Passport, salt: string, lock: string } | null} */
export function keptPassport(box = own()) {
  try {
    const kept = JSON.parse(box?.getItem(PASSPORT) || 'null'), passport = safePassport(kept?.passport);
    return passport && typeof kept.salt === 'string' && typeof kept.lock === 'string' ? { passport, salt: kept.salt, lock: kept.lock } : null;
  } catch { return null; }
}

/** @param {import('./passport-core.js').Passport} passport @param {{ salt: string, lock: string }} lock from lockFor @param {Box | null} [box] @returns {boolean} whether it was kept */
export function keepPassport(passport, { salt, lock }, box = own()) {
  const safe = safePassport(passport);
  if (!safe || !box) return false;
  try { box.setItem(PASSPORT, JSON.stringify({ passport: safe, salt, lock })); return true; } catch { return false; }
}

/** Add a stamp to the kept passport, under the same lock. @param {import('./passport-core.js').Stamp} stamp @param {Box | null} [box]
 * @returns {boolean} whether the stamp is new and was kept; false without a passport */
export function stampKept(stamp, box = own()) {
  const kept = keptPassport(box);
  if (!kept || kept.passport.stamps.includes(stamp)) return false;
  return keepPassport(addStamp(kept.passport, stamp), kept, box);
}

/** Forget me: the passport and the age group both go. @param {Box | null} [box] */
export function forget(box = own()) {
  try { box?.removeItem(PASSPORT); box?.removeItem(AGE); } catch { /* nothing was kept */ }
}
