// Where Pip's passport is kept: this browser's localStorage on malign.io, where the introduction makes it, and on
// malign.me/makers/, where its page lives; passport-trip.js keeps the two alike. Two things are kept.
// `pip.age` is the age group alone, kept with or without a passport, so that a child who crosses to another of Pip's
// sites is never shown a page meant for adults. `pip.passport` is the passports of the family's pilots, each with its PIN's salted lock, kept only
// after a pilot chose a PIN. Nothing here is sent, no date is kept in them, and *Forget me* removes both. A third,
// `pip.journey`, is there only when a grown-up asked the Journey of Life (bazi.js) to keep theirs. It is locked with a
// password of their own (bazi-keep.js) and goes with its own button or with the last passport.
import { AGE_GROUPS, NO_TUNE, addStamp, ageToTrust, isYoung, safePassport, withCover, withJob, withFound, withGifts, withKnock, withMark, withMarks, withMet, withRocket, withWorld, withoutWorld, withShare, withSound, withTune, withWear } from './passport-core.js';

const AGE = 'pip.age', PASSPORT = 'pip.passport', TRIP = 'pip.trip', JOURNEY = 'pip.journey';
/** @typedef {Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>} Box */
/** A browser may refuse storage (private windows, settings): then nothing is kept and the page still works. @returns {Box | null} */
const own = () => { try { return globalThis.localStorage || null; } catch { return null; } };

// ---------- what the two sites have to tell each other ----------
/** Kept only once malign.io and malign.me/makers/ have met: this site's own key pair and the other's public key; how
 * often the age group or the pilot in the seat changed here (`seat`), and that number at the last meeting (`last`); the
 * random salts of passports forgotten here, until the other site has forgotten them too; and the trip under way.
 * @typedef {{ mine: { open: string, shut: JsonWebKey }, theirs: string, seat: number, last: number, gone: string[], word: string, to: string, round: number, print: string }} Trip */
/** @param {Box | null} [box] @returns {Trip | null} */
export function keptTrip(box = own()) {
  try {
    const trip = JSON.parse(box?.getItem(TRIP) || 'null');
    return trip && typeof trip === 'object' && typeof trip.mine?.open === 'string' && Array.isArray(trip.gone) ? trip : null;
  } catch { return null; }
}
/** @param {Trip} trip @param {Box | null} [box] @returns {boolean} */
export function keepTrip(trip, box = own()) {
  try { if (!box) return false; box.setItem(TRIP, JSON.stringify(trip)); return true; } catch { return false; }
}
/** @param {Box | null} [box] */
export function dropTrip(box = own()) { try { box?.removeItem(TRIP); } catch { /* nothing was kept */ } }
/** @param {Box | null} box @param {string} [gone] the salt of a passport that was just forgotten */
function seatChanged(box, gone) {
  const trip = keptTrip(box);
  if (trip) keepTrip({ ...trip, seat: trip.seat + 1, gone: gone && !trip.gone.includes(gone) ? [...trip.gone, gone] : trip.gone }, box);
}

/** @param {Box | null} [box] @returns {import('./passport-core.js').AgeGroup | null} */
export function keptAge(box = own()) {
  try { return ageToTrust(box?.getItem(AGE), null); } catch { return null; }
}

/** Keep the age group. A younger one always wins, unless a passport was just opened with its PIN.
 * @param {unknown} age @param {{ unlocked?: boolean, box?: Box | null }} [how] @returns {import('./passport-core.js').AgeGroup | null} what is kept now */
export function keepAge(age, { unlocked = false, box = own() } = {}) {
  const was = keptAge(box), now = ageToTrust(was, age, unlocked);
  try { if (now) box?.setItem(AGE, now); if (now !== was) seatChanged(box); } catch { /* nothing is kept */ }
  return now;
}

/** `turn` counts what the pilot chose for the passport (cover, badge and so on) since the two sites met: the later choice stays.
 * @typedef {{ passport: import('./passport-core.js').Passport, salt: string, lock: string, turn?: number }} Kept */
/** A family shares a device: up to six pilots keep a passport here, each behind its own PIN, and one of them is flying. */
export const MOST_PILOTS = 6;
/** @param {unknown} one @returns {Kept | null} */
export function safeKept(one) {
  const kept = /** @type {Record<string, unknown> | null} */ (one && typeof one === 'object' ? one : null), passport = safePassport(kept?.passport);
  return kept && passport && typeof kept.salt === 'string' && typeof kept.lock === 'string'
    ? { passport, salt: kept.salt, lock: kept.lock, ...(Number.isInteger(kept.turn) && Number(kept.turn) > 0 ? { turn: Number(kept.turn) } : {}) } : null;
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
 * @param {{ add?: boolean, chose?: boolean }} [how] chose: the pilot chose something for it @returns {boolean} whether it was kept */
export function keepPassport(passport, { salt, lock }, box = own(), { add = false, chose = false } = {}) {
  const safe = safePassport(passport);
  if (!safe || !box) return false;
  try {
    const { pilots, flying } = keptPilots(box), turn = (pilots.find((other) => other.salt === salt)?.turn || 0) + (chose && keptTrip(box) ? 1 : 0);
    /** @type {Kept} */
    const one = { passport: safe, salt, lock, ...(turn ? { turn } : {}) };
    if (!add && pilots.length) { pilots[flying] = one; keepPilots(box, pilots, flying); return true; }
    if (pilots.length >= MOST_PILOTS) return false;
    keepPilots(box, [...pilots, one], pilots.length);
    seatChanged(box);
    return true;
  } catch { return false; }
}

/** Another pilot takes the seat. The page that calls this has checked that pilot's PIN. @param {number} pilot @param {Box | null} [box] */
export function flyAs(pilot, box = own()) {
  try {
    const { pilots } = keptPilots(box);
    if (!box || !pilots[pilot]) return false;
    keepPilots(box, pilots, pilot);
    seatChanged(box);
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

/** The marks that the garden or the workshop brings home (age-answer.js). They go to the pilot of that name, whoever flies
 * now, and to nobody when that passport was forgotten or two share the name. @param {import('./navigation.js').Name} name @param {readonly string[]} marks @param {Box | null} [box] @returns {boolean} */
export function marksKept(name, marks, box = own()) {
  try {
    const { pilots, flying } = keptPilots(box), same = (/** @type {Kept | undefined} */ one) => one?.passport.name[0] === name[0] && one.passport.name[1] === name[1];
    const pilot = pilots.findIndex(same);
    if (!box || pilot < 0 || pilots.filter(same).length > 1) return false; // two of one name: better no stamp than the wrong pilot's
    pilots[pilot] = { ...pilots[pilot], passport: withMarks(pilots[pilot].passport, marks) };
    keepPilots(box, pilots, flying);
    return true;
  } catch { return false; }
}

/** Hang a world from the garden in the flying pilot's cabin. @param {string} world @param {Box | null} [box] @returns {'kept' | 'full' | 'no'} */
export function worldKept(world, box = own()) {
  const kept = keptPassport(box);
  if (!kept) return 'no';
  const hung = withWorld(kept.passport, world);
  return !hung ? 'full' : hung === kept.passport || keepPassport(hung, kept, box, { chose: true }) ? 'kept' : 'no';
}
/** @param {string} world @param {Box | null} [box] @returns {boolean} */
export function worldGone(world, box = own()) {
  const kept = keptPassport(box);
  return kept ? keepPassport(withoutWorld(kept.passport, world), kept, box, { chose: true }) : false;
}

/** A passport from a saved file (passport-move.js) takes the seat, behind its own PIN as before. One that is here already
 * keeps the stamps of both. The device's age group never rises by it. @param {Kept} one @param {Box | null} [box] @returns {'kept' | 'full' | 'no'} */
export function bringPassport(one, box = own()) {
  try {
    const safe = safeKept(one), { pilots } = keptPilots(box);
    if (!box || !safe) return 'no';
    let pilot = pilots.findIndex(({ salt }) => salt === safe.salt);
    if (pilot >= 0) pilots[pilot] = samePilot(pilots[pilot], safe);
    else if (pilots.length >= MOST_PILOTS) return 'full';
    else pilot = pilots.push(safe) - 1;
    keepPilots(box, pilots, pilot);
    const trip = keptTrip(box);
    if (trip) keepTrip({ ...trip, seat: trip.seat + 1, gone: trip.gone.filter((salt) => salt !== safe.salt) }, box); // forgotten here once, and wanted back
    keepAge(safe.passport.age, { box });
    return 'kept';
  } catch { return 'no'; }
}

/** A new cover for the kept passport, under the same lock. @param {typeof import('./passport-core.js').COVERS[number]} cover @param {Box | null} [box] @returns {boolean} */
export function coverKept(cover, box = own()) {
  const kept = keptPassport(box);
  return kept ? keepPassport(withCover(kept.passport, cover), kept, box, { chose: true }) : false;
}

/** What the star animal wears, kept with the passport under the same lock. @param {typeof import('./passport-core.js').WEARS[number]} wear @param {Box | null} [box] @returns {boolean} */
export function wearKept(wear, box = own()) {
  const kept = keptPassport(box);
  return kept ? keepPassport(withWear(kept.passport, wear), kept, box, { chose: true }) : false;
}

/** The job in Pip's crew, kept with the passport under the same lock. @param {import('./passport-core.js').Job} job @param {Box | null} [box] @returns {boolean} */
export function jobKept(job, box = own()) {
  const kept = keptPassport(box);
  return kept ? keepPassport(withJob(kept.passport, job), kept, box, { chose: true }) : false;
}

/** Keep whether a new stamp plays its five notes. @param {boolean} sound @param {Box | null} [box] @returns {boolean} */
export function soundKept(sound, box = own()) {
  const kept = keptPassport(box);
  return kept ? keepPassport(withSound(kept.passport, sound), kept, box, { chose: true }) : false;
}

/** How a grown-up wants the passport kept. It is a wish, kept here; nothing is sent. @param {import('./passport-core.js').Share} share @param {Box | null} [box] @returns {boolean} */
export function shareKept(share, box = own()) {
  const kept = keptPassport(box);
  return kept && (share === 'device' || !isYoung(kept.passport.age)) ? keepPassport(withShare(kept.passport, share), kept, box, { chose: true }) : false;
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
  return kept ? keepPassport(withMark(kept.passport, mark), kept, box, { chose: true }) : false;
}

/** Keep a met animal in the sticker album. @param {number} animal @param {Box | null} [box] @returns {boolean} whether it is new and was kept */
export function metKept(animal, box = own()) {
  const kept = keptPassport(box);
  if (!kept || kept.passport.met.includes(animal)) return false;
  return keepPassport(withMet(kept.passport, animal), kept, box);
}

/** Keep the presents caught on the flight. @param {readonly number[]} gifts @param {Box | null} [box] @returns {boolean} whether one is new and was kept */
export function giftsKept(gifts, box = own()) {
  const kept = keptPassport(box);
  if (!kept || gifts.every((gift) => kept.passport.gifts.includes(gift))) return false;
  return keepPassport(withGifts(kept.passport, gifts), kept, box);
}

/** The flying pilot's rocket: its paint and its flag; the first of both without one. @param {Box | null} [box] @returns {[number, number]} */
export const keptRocket = (box = own()) => keptPassport(box)?.passport.rocket || [0, 0];
/** Keep the rocket with the passport. Without a passport nothing is kept. @param {[number, number]} rocket @param {Box | null} [box] @returns {boolean} */
export function rocketKept(rocket, box = own()) {
  const kept = keptPassport(box);
  return kept ? kept.passport.rocket.join() === rocket.join() || keepPassport(withRocket(kept.passport, rocket), kept, box, { chose: true }) : false;
}
/** The knock that the flying pilot shares with Pip (knock.js); 0 without one. @param {Box | null} [box] @returns {number} */
export const keptKnock = (box = own()) => keptPassport(box)?.passport.knock || 0;
/** Keep a new knock with the passport. Without a passport nothing is kept. @param {number} knock @param {Box | null} [box] @returns {boolean} */
export function knockKept(knock, box = own()) {
  const kept = keptPassport(box);
  return kept ? kept.passport.knock === knock || keepPassport(withKnock(kept.passport, knock), kept, box, { chose: true }) : false;
}

/** The melody of the flying pilot; '' without one. @param {Box | null} [box] @returns {string} */
export const keptTune = (box = own()) => { const tune = keptPassport(box)?.passport.tune || NO_TUNE; return tune === NO_TUNE ? '' : tune; };
/** Keep a drawn melody with the passport. @param {string} tune @param {Box | null} [box] @returns {boolean} */
export function tuneKept(tune, box = own()) {
  const kept = keptPassport(box);
  return kept ? keepPassport(withTune(kept.passport, tune), kept, box, { chose: true }) : false;
}

/** Forget me: the flying pilot's passport goes. While other pilots stay, the device is locked to the youngest of them and
 * its age group never rises, so that forgetting a passport never opens a grown-up's door; with the last passport, or with none, the age group goes too.
 * @param {Box | null} [box] */
export function forget(box = own()) {
  try {
    const { pilots, flying } = keptPilots(box);
    const [gone] = pilots.splice(flying, 1);
    seatChanged(box, gone?.salt);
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

// ---------- two copies become one ----------
/** All that one site keeps, as it travels to the other. @typedef {{ age: import('./passport-core.js').AgeGroup | null, seat: number, pilots: Kept[], flying: string, gone: string[] }} Book */
/** @param {Box | null} [box] @returns {Book} */
export function keptBook(box = own()) {
  const { pilots, flying } = keptPilots(box), trip = keptTrip(box);
  return { age: keptAge(box), seat: trip?.seat || 0, pilots, flying: pilots[flying]?.salt || '', gone: trip?.gone || [] };
}
/** Read an arriving book. What is not part of one is dropped; anything else is null. @param {unknown} value @returns {Book | null} */
export function safeBook(value) {
  const one = /** @type {Record<string, unknown> | null} */ (value && typeof value === 'object' ? value : null);
  if (!one || !Array.isArray(one.pilots) || !Array.isArray(one.gone) || !Number.isSafeInteger(one.seat) || Number(one.seat) < 0) return null;
  return {
    age: ageToTrust(one.age, null), seat: Number(one.seat), flying: typeof one.flying === 'string' ? one.flying : '',
    pilots: one.pilots.flatMap((kept) => { const safe = safeKept(kept); return safe ? [safe] : []; }).slice(0, MOST_PILOTS),
    gone: one.gone.filter((salt) => typeof salt === 'string' && /^[0-9a-f]{32}$/.test(salt)).slice(0, 60),
  };
}

/** One pilot's two copies: every stamp, star and sticker of both, and the choices of the copy that was changed later.
 * @param {Kept} mine @param {Kept} theirs @returns {Kept} */
function samePilot(mine, theirs) {
  const later = (theirs.turn || 0) > (mine.turn || 0) ? theirs : mine, a = mine.passport, b = theirs.passport;
  const passport = safePassport({ ...later.passport, stamps: [...a.stamps, ...b.stamps], away: [...a.away, ...b.away], found: [...a.found, ...b.found], met: [...a.met, ...b.met], gifts: [...a.gifts, ...b.gifts], knock: later.passport.knock || a.knock || b.knock,
    worlds: (theirs.turn || 0) === (mine.turn || 0) ? [...a.worlds, ...b.worlds] : later.passport.worlds, // as many as fit
    tune: (theirs.turn || 0) === (mine.turn || 0) && later.passport.tune === NO_TUNE ? b.tune : later.passport.tune }); // the later choice counts, also when it cleared the melody
  return passport ? { ...later, passport } : mine;
}

/** The two sites' books as one. No passport is dropped, except one that its pilot forgot on either site. Who flies, and the
 * age group, come from the site where that changed since they last met; when both changed, or none, the younger age
 * group stays. So a passport opened with its PIN counts on both sites, and nothing else ever makes a device older.
 * @param {Book} mine @param {Book} theirs @param {number} [last] both sites' `seat` when they last met @returns {Book} */
export function oneBook(mine, theirs, last = 0) {
  const gone = new Set([...mine.gone, ...theirs.gone]);
  const pilots = mine.pilots.filter(({ salt }) => !gone.has(salt)).map((one) => { const other = theirs.pilots.find(({ salt }) => salt === one.salt); return other ? samePilot(one, other) : one; });
  // A crew is at most six. A seventh stays where it was made: this site cannot take it, and says nothing about it.
  for (const one of theirs.pilots) if (pilots.length < MOST_PILOTS && !gone.has(one.salt) && !pilots.some(({ salt }) => salt === one.salt)) pilots.push(one);
  const here = mine.seat > last, there = theirs.seat > last, sure = here !== there;
  const age = sure ? (here ? mine : theirs).age : ageToTrust(mine.age, theirs.age);
  const aboard = (/** @type {string} */ salt) => pilots.some((one) => one.salt === salt) ? salt : '';
  const youngest = [...pilots].sort((a, b) => AGE_GROUPS.indexOf(a.passport.age) - AGE_GROUPS.indexOf(b.passport.age))[0]?.salt || '';
  const flying = (sure ? aboard((here ? mine : theirs).flying) : here && mine.flying !== theirs.flying ? youngest : aboard(mine.flying) || aboard(theirs.flying)) || youngest;
  // A forgotten salt is remembered only until the other site has no passport under it either.
  return { age, seat: Math.max(mine.seat, theirs.seat), pilots, flying, gone: mine.gone.filter((salt) => theirs.pilots.some((one) => one.salt === salt)) };
}

/** Keep the one book on this site. @param {Book} book @param {Box | null} [box] @returns {boolean} */
export function keepBook(book, box = own()) {
  try {
    const trip = keptTrip(box);
    if (!box || !trip) return false;
    keepPilots(box, book.pilots, Math.max(0, book.pilots.findIndex(({ salt }) => salt === book.flying)));
    if (book.age) box.setItem(AGE, book.age); else box.removeItem(AGE);
    if (!book.age && !book.pilots.length) box.removeItem(JOURNEY); // the last pilot was forgotten on the other site: the journey goes too, as in forget()
    return keepTrip({ ...trip, seat: book.seat, last: book.seat, gone: book.gone }, box);
  } catch { return false; }
}

/** A grown-up's locked Journey of Life (bazi.js) moves house once instead of being kept twice. It is one sealed text and is
 * never read here. @param {Box | null} [box] @returns {string} */
export const sealedJourney = (box = own()) => { try { return box?.getItem(JOURNEY) || ''; } catch { return ''; } };
/** @param {string} sealed '' removes it @param {Box | null} [box] @returns {boolean} */
export function moveJourney(sealed, box = own()) {
  try {
    if (!box) return false;
    if (!sealed) { box.removeItem(JOURNEY); return true; }
    if (sealed.length > 200_000 || box.getItem(JOURNEY) || !keptAge(box) || isYoung(keptAge(box))) return false;
    box.setItem(JOURNEY, sealed);
    return true;
  } catch { return false; }
}
