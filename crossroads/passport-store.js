// Where Pip's passport is kept: this browser's localStorage on malign.io, and nowhere else. Two things are kept.
// `pip.age` is the age group alone, kept with or without a passport, so that a child who crosses to another of Pip's
// sites is never shown a page meant for adults. `pip.passport` is the passports of the family's pilots, each with its PIN's salted lock, kept only
// after a pilot chose a PIN. Nothing here is sent, no date is kept in them, and *Forget me* removes both. A third,
// `pip.journey`, is there only when a grown-up asked the Journey of Life (bazi.js) to keep theirs. It is locked with a
// password of their own (bazi-keep.js) and goes with its own button or with the last passport.
import { AGE_GROUPS, addStamp, ageToTrust, isYoung, safePassport, withCover, withFound, withMark, withMet, withShare, withSound, withWear } from './passport-core.js';

const AGE = 'pip.age', PASSPORT = 'pip.passport', JOURNEY = 'pip.journey';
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

/** @typedef {{ passport: import('./passport-core.js').Passport, salt: string, lock: string }} Kept */
/** A family shares a device: up to six pilots keep a passport here, each behind its own PIN, and one of them is flying. */
export const MOST_PILOTS = 6;
/** @param {unknown} one @returns {Kept | null} */
function safeKept(one) {
  const kept = /** @type {Record<string, unknown> | null} */ (one && typeof one === 'object' ? one : null), passport = safePassport(kept?.passport);
  return kept && passport && typeof kept.salt === 'string' && typeof kept.lock === 'string' ? { passport, salt: kept.salt, lock: kept.lock } : null;
}
/** Every passport kept on this device and which of them is flying. A device from before keeps one passport: it is the crew of one.
 * @param {Box | null} [box] @returns {{ pilots: Kept[], flying: number }} */
export function keptPilots(box = own()) {
  try {
    const kept = JSON.parse(box?.getItem(PASSPORT) || 'null');
    const pilots = /** @type {unknown[]} */ (Array.isArray(kept?.pilots) ? kept.pilots : [kept]).flatMap((one) => { const safe = safeKept(one); return safe ? [safe] : []; }).slice(0, MOST_PILOTS);
    return { pilots, flying: Number.isInteger(kept?.flying) && kept.flying >= 0 && kept.flying < pilots.length ? kept.flying : 0 };
  } catch { return { pilots: [], flying: 0 }; }
}
/** @param {Box} box @param {Kept[]} pilots @param {number} flying */
function keepPilots(box, pilots, flying) {
  if (!pilots.length) { box.removeItem(PASSPORT); return; }
  box.setItem(PASSPORT, JSON.stringify({ pilots, flying }));
}

/** The passport of the pilot who is flying. @param {Box | null} [box] @returns {Kept | null} */
export function keptPassport(box = own()) {
  const { pilots, flying } = keptPilots(box);
  return pilots[flying] || null;
}

/** Keep a passport: the flying pilot's own, or with `add` a new pilot's, who then flies.
 * @param {import('./passport-core.js').Passport} passport @param {{ salt: string, lock: string }} lock from lockFor @param {Box | null} [box]
 * @param {{ add?: boolean }} [how] @returns {boolean} whether it was kept */
export function keepPassport(passport, { salt, lock }, box = own(), { add = false } = {}) {
  const safe = safePassport(passport);
  if (!safe || !box) return false;
  try {
    const { pilots, flying } = keptPilots(box), one = { passport: safe, salt, lock };
    if (!add && pilots.length) { pilots[flying] = one; keepPilots(box, pilots, flying); return true; }
    if (pilots.length >= MOST_PILOTS) return false;
    keepPilots(box, [...pilots, one], pilots.length);
    return true;
  } catch { return false; }
}

/** Another pilot takes the seat. The page that calls this has checked that pilot's PIN. @param {number} pilot @param {Box | null} [box] */
export function flyAs(pilot, box = own()) {
  try {
    const { pilots } = keptPilots(box);
    if (!box || !pilots[pilot]) return false;
    keepPilots(box, pilots, pilot);
    return true;
  } catch { return false; }
}

/** Lock the device: it flies as its youngest pilot again, whoever opened a passport before. That pilot takes the seat as
 * well, so a child who plays next neither earns a grown-up's stamps nor sees them. @param {Box | null} [box] */
export function lockToYoungest(box = own()) {
  const { pilots, flying } = keptPilots(box);
  let youngest = flying;
  pilots.forEach(({ passport }, pilot) => {
    keepAge(passport.age, { box });
    if (AGE_GROUPS.indexOf(passport.age) < AGE_GROUPS.indexOf(pilots[youngest].passport.age)) youngest = pilot;
  });
  if (youngest !== flying) flyAs(youngest, box);
  return keptAge(box);
}

/** Add a stamp to the kept passport, under the same lock. @param {import('./passport-core.js').Stamp} stamp @param {Box | null} [box]
 * @returns {boolean} whether the stamp is new and was kept; false without a passport */
export function stampKept(stamp, box = own()) {
  const kept = keptPassport(box);
  if (!kept || kept.passport.stamps.includes(stamp)) return false;
  return keepPassport(addStamp(kept.passport, stamp), kept, box);
}

/** A new cover for the kept passport, under the same lock. @param {typeof import('./passport-core.js').COVERS[number]} cover @param {Box | null} [box] @returns {boolean} */
export function coverKept(cover, box = own()) {
  const kept = keptPassport(box);
  return kept ? keepPassport(withCover(kept.passport, cover), kept, box) : false;
}

/** What the star animal wears, kept with the passport under the same lock. @param {typeof import('./passport-core.js').WEARS[number]} wear @param {Box | null} [box] @returns {boolean} */
export function wearKept(wear, box = own()) {
  const kept = keptPassport(box);
  return kept ? keepPassport(withWear(kept.passport, wear), kept, box) : false;
}

/** Keep whether a new stamp plays its five notes. @param {boolean} sound @param {Box | null} [box] @returns {boolean} */
export function soundKept(sound, box = own()) {
  const kept = keptPassport(box);
  return kept ? keepPassport(withSound(kept.passport, sound), kept, box) : false;
}

/** How a grown-up wants the passport kept. It is a wish, kept here; nothing is sent. @param {import('./passport-core.js').Share} share @param {Box | null} [box] @returns {boolean} */
export function shareKept(share, box = own()) {
  const kept = keptPassport(box);
  return kept && (share === 'device' || !isYoung(kept.passport.age)) ? keepPassport(withShare(kept.passport, share), kept, box) : false;
}

/** Keep a found star with the passport. @param {string} page @param {Box | null} [box] @returns {boolean} whether it is new and was kept */
export function foundKept(page, box = own()) {
  const kept = keptPassport(box);
  if (!kept || kept.passport.found.some((one) => one === page)) return false;
  return keepPassport(withFound(kept.passport, page), kept, box);
}

/** The pilot's own badge, kept with the passport under the same lock. @param {string} mark @param {Box | null} [box] @returns {boolean} */
export function markKept(mark, box = own()) {
  const kept = keptPassport(box);
  return kept ? keepPassport(withMark(kept.passport, mark), kept, box) : false;
}

/** Keep a met animal in the sticker album. @param {number} animal @param {Box | null} [box] @returns {boolean} whether it is new and was kept */
export function metKept(animal, box = own()) {
  const kept = keptPassport(box);
  if (!kept || kept.passport.met.includes(animal)) return false;
  return keepPassport(withMet(kept.passport, animal), kept, box);
}

/** Forget me: the flying pilot's passport goes. While other pilots stay, the device is locked to the youngest of them and
 * its age group never rises, so that forgetting a passport never opens a grown-up's door; with the last passport, or with none, the age group goes too.
 * @param {Box | null} [box] */
export function forget(box = own()) {
  try {
    const { pilots, flying } = keptPilots(box);
    pilots.splice(flying, 1);
    if (box && pilots.length) { keepPilots(box, pilots, 0); lockToYoungest(box); return; }
    box?.removeItem(PASSPORT); box?.removeItem(AGE); box?.removeItem(JOURNEY);
  } catch { /* nothing was kept */ }
}

/** The grown-up's locked Journey of Life, as bazi-keep.js sealed it, or null. One for the device. @param {Box | null} [box] @returns {string | null} */
export function keptJourney(box = own()) {
  try { return isYoung(keptAge(box)) ? null : box?.getItem(JOURNEY) || null; } catch { return null; }
}
/** Keep a sealed journey; null removes it. Never kept on a device that flies as a child or a teenager, or whose age group is not known.
 * @param {string | null} sealed @param {Box | null} [box] @returns {boolean} */
export function keepJourney(sealed, box = own()) {
  try {
    if (!box || (sealed !== null && (!keptAge(box) || isYoung(keptAge(box))))) return false;
    if (sealed === null) box.removeItem(JOURNEY); else box.setItem(JOURNEY, sealed);
    return true;
  } catch { return false; }
}
