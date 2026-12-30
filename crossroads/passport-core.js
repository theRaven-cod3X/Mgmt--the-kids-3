// Pip's passport: the rules of the profile a visitor may make on malign.io. It lives only on the visitor's device,
// behind a PIN, and is never sent. A birth date is asked once to find the animal of that year, its element and the age
// group, and is not kept: nothing here returns or stores it. With or without a passport, a device keeps one small
// marker, the age group, so that a child who moves between Pip's sites never lands on a page meant for adults.
// The marker and the boarding pass name no person and carry no number of their own: they say an age group, never who.
// No DOM, no storage and no network here: the page that uses this decides where to keep what these functions return.
import { animalIndex, lunarNewYear, validDate } from './zodiac-calendar.js';

export const AGE_GROUPS = /** @type {const} */ (['kids', 'teens', 'youngadults', 'adults']);
export const ELEMENTS = /** @type {const} */ (['wood', 'fire', 'earth', 'metal', 'water']);
// One stamp for each small game on malign.io: the three of the passport, Pip's six questions, the flight, the landing,
// then one for each screen of the landing tour. The Senate's is for grown-ups only (YOUNG_STAMPS leaves it out).
export const STAMPS = /** @type {const} */ (['builder', 'animal', 'pilot', 'thinker', 'flyer', 'landed', 'life', 'games', 'beat', 'family', 'quiz', 'journey', 'shop', 'books', 'heroes', 'music', 'words', 'dao']);
export const INTRO_STAMPS = STAMPS.slice(0, 6);
export const YOUNG_STAMPS = STAMPS.filter((stamp) => stamp !== 'dao');
export const LOOKS = /** @type {const} */ (['night', 'cream']);
/** The colour of the passport's cover, chosen by its pilot. It says nothing about them. */
export const COVERS = /** @type {const} */ (['blue', 'green', 'purple', 'red', 'orange']);
/** @typedef {typeof AGE_GROUPS[number]} AgeGroup */
/** @typedef {typeof ELEMENTS[number]} Element */
/** @typedef {typeof STAMPS[number]} Stamp */
/** A made-up name is two places in the lists below, never typed text. @typedef {[number, number]} Name */
/** @typedef {{ v: 1, lang: string, age: AgeGroup, animal: number | null, element: Element | null, name: Name, look: typeof LOOKS[number], cover: typeof COVERS[number], wear: typeof WEARS[number], sound: boolean, found: typeof HIDDEN[number][], mark: string, met: number[], stamps: Stamp[] }} Passport */
/** What flies from one of Pip's sites to the next, after the # of a link. @typedef {{ age: AgeGroup, lang?: string, animal?: number, element?: Element, name?: Name, look?: typeof LOOKS[number], tune?: number }} Pass */

// Pip's made-up names: a sky word and a small animal. 16 × 16 names, so a name tells nothing about a person.
export const NAME_FIRST = Object.freeze(['Comet', 'Meteor', 'Lunar', 'Solar', 'Starry', 'Cosmic', 'Misty', 'Sunny', 'Frosty', 'Cloudy', 'Breezy', 'Golden', 'Silver', 'Sparkly', 'Dreamy', 'Quiet']);
export const NAME_SECOND = Object.freeze(['Otter', 'Fox', 'Owl', 'Hedgehog', 'Seal', 'Robin', 'Badger', 'Squirrel', 'Turtle', 'Dolphin', 'Sparrow', 'Lynx', 'Beaver', 'Heron', 'Mole', 'Stork']);

const isAge = (/** @type {unknown} */ value) => AGE_GROUPS.includes(/** @type {AgeGroup} */ (value));
const isElement = (/** @type {unknown} */ value) => ELEMENTS.includes(/** @type {Element} */ (value));
const isAnimal = (/** @type {unknown} */ value) => Number.isInteger(value) && /** @type {number} */ (value) >= 0 && /** @type {number} */ (value) < 12;
const isLang = (/** @type {unknown} */ value) => typeof value === 'string' && /^[a-z]{2}$/.test(value);
/** What the star animal beside Pip wears. A choice for fun; it says nothing about its pilot. */
export const WEARS = /** @type {const} */ (['none', 'hat', 'crown', 'star', 'heart']);
const isWear = (/** @type {unknown} */ value) => WEARS.includes(/** @type {typeof WEARS[number]} */ (value));
/** The pages of malign.io that hide one small star each. A found star is kept as the page's name, nothing else. */
export const HIDDEN = /** @type {const} */ (['index', 'map', 'music', 'roadmap', 'heroes']);
/** A pilot's own badge: 8 by 8 cells, on or off, as 16 hex digits. Drawn on the device and never sent anywhere. */
export const NO_MARK = '0000000000000000';
const isMark = (/** @type {unknown} */ value) => typeof value === 'string' && /^[0-9a-f]{16}$/.test(value);
/** @param {string} mark @returns {boolean[]} 64 cells, row by row */
export const markCells = (mark) => [...(isMark(mark) ? mark : NO_MARK)].flatMap((digit) => [8, 4, 2, 1].map((bit) => (parseInt(digit, 16) & bit) !== 0));
/** @param {readonly boolean[]} cells @returns {string} */
export const markOf = (cells) => Array.from({ length: 16 }, (_, i) => [8, 4, 2, 1].reduce((sum, bit, j) => sum + (cells[i * 4 + j] ? bit : 0), 0).toString(16)).join('');
const isCover = (/** @type {unknown} */ value) => COVERS.includes(/** @type {typeof COVERS[number]} */ (value));
const isLook = (/** @type {unknown} */ value) => LOOKS.includes(/** @type {typeof LOOKS[number]} */ (value));
/** @param {unknown} value @returns {value is Name} */
const isName = (value) => Array.isArray(value) && value.length === 2 && value.every((n) => Number.isInteger(n) && n >= 0 && n < 16);

/** Under 13, 13 to 17, 18 to 24, 25 and over. @param {number} years whole years @returns {AgeGroup | null} */
export function ageGroupFor(years) {
  if (!Number.isInteger(years) || years < 0 || years > 120) return null;
  return years < 13 ? 'kids' : years < 18 ? 'teens' : years < 25 ? 'youngadults' : 'adults';
}

/** What Pip learns from a birth date: the animal (Rat 0 to Pig 11), the element of that lunar year and the age group.
 * The date itself is not in the answer, and the caller must not keep it.
 * @param {number} year @param {number} month 1 to 12 @param {number} day
 * @param {{ year: number, month: number, day: number }} today
 * @returns {{ animal: number, element: Element, age: AgeGroup } | null} null for a date that cannot be a birthday */
export function fromBirthDate(year, month, day, today) {
  if (!validDate(year, month, day) || !validDate(today.year, today.month, today.day)) return null;
  const animal = animalIndex(year, month, day), start = lunarNewYear(year);
  if (animal === null || !start) return null;
  const had = today.month > month || (today.month === month && today.day >= day);
  const age = ageGroupFor(today.year - year - (had ? 0 : 1));
  if (!age) return null;
  // The lunar year begins at Chinese New Year. Its element repeats every ten years, two years each: 1984 was wood.
  const lunar = year - (month < start.month || (month === start.month && day < start.day) ? 1 : 0);
  return { animal, element: ELEMENTS[Math.floor((((lunar - 4) % 10) + 10) % 10 / 2)], age };
}

/** @param {Name} name */
export const nameWords = (name) => `${NAME_FIRST[name[0]]} ${NAME_SECOND[name[1]]}`;

/** Three names to choose from. @param {() => number} [random] a number from 0 up to 1 @returns {Name[]} */
export function suggestNames(random = Math.random) {
  /** @type {Name[]} */
  const out = [];
  while (out.length < 3) {
    /** @type {Name} */
    const name = [Math.floor(random() * 16) % 16, Math.floor(random() * 16) % 16];
    if (!out.some((one) => one[0] === name[0] || one[1] === name[1])) out.push(name);
  }
  return out;
}

/** @param {{ lang: string, age: AgeGroup, name: Name, animal?: number | null, element?: Element | null, look?: typeof LOOKS[number] }} from @returns {Passport} */
export function newPassport({ lang, age, name, animal = null, element = null, look = 'night' }) {
  const made = safePassport({ v: 1, lang, age, animal, element, name, look, stamps: [] });
  if (!made) throw new RangeError('A passport needs a language, an age group and one of Pip’s names.');
  return made;
}

/** Read a passport that was kept on the device. Anything else in it, such as a date, is dropped; a broken one is refused.
 * @param {unknown} value @returns {Passport | null} */
export function safePassport(value) {
  if (!value || typeof value !== 'object') return null;
  const one = /** @type {Record<string, unknown>} */ (value);
  if (one.v !== 1 || !isLang(one.lang) || !isAge(one.age) || !isName(one.name) || !Array.isArray(one.stamps)) return null;
  const whole = isAnimal(one.animal) && isElement(one.element);
  return {
    v: 1, lang: /** @type {string} */ (one.lang), age: /** @type {AgeGroup} */ (one.age),
    animal: whole ? /** @type {number} */ (one.animal) : null, element: whole ? /** @type {Element} */ (one.element) : null,
    name: [one.name[0], one.name[1]], look: isLook(one.look) ? /** @type {typeof LOOKS[number]} */ (one.look) : 'night',
    cover: isCover(one.cover) ? /** @type {typeof COVERS[number]} */ (one.cover) : 'blue',
    wear: isWear(one.wear) ? /** @type {typeof WEARS[number]} */ (one.wear) : 'none',
    sound: one.sound === true, // five notes for a new stamp: off until its pilot turns it on
    met: Array.from({ length: 12 }, (_, animal) => animal).filter((animal) => Array.isArray(one.met) && one.met.includes(animal)),
    mark: isMark(one.mark) ? /** @type {string} */ (one.mark) : NO_MARK,
    found: HIDDEN.filter((page) => Array.isArray(one.found) && one.found.includes(page)),
    stamps: STAMPS.filter((stamp) => /** @type {unknown[]} */ (one.stamps).includes(stamp)),
  };
}

/** @param {Passport} passport @param {typeof COVERS[number]} cover @returns {Passport} */
export function withCover(passport, cover) {
  if (!isCover(cover)) throw new RangeError('No such cover.');
  return { ...passport, cover };
}

/** A hidden star is found once. @param {Passport} passport @param {string} page @returns {Passport} */
export function withFound(passport, page) {
  const known = HIDDEN.find((one) => one === page);
  if (!known) throw new RangeError('No star is hidden there.');
  return passport.found.includes(known) ? passport : { ...passport, found: HIDDEN.filter((one) => one === known || passport.found.includes(one)) };
}

/** The sticker album: an animal met in the zodiac game is kept once, as its number 0 to 11. @param {Passport} passport @param {number} animal @returns {Passport} */
export function withMet(passport, animal) {
  if (!Number.isInteger(animal) || animal < 0 || animal > 11) throw new RangeError('No such animal.');
  return passport.met.includes(animal) ? passport : { ...passport, met: [...passport.met, animal].sort((a, b) => a - b) };
}

/** @param {Passport} passport @param {string} mark @returns {Passport} */
export function withMark(passport, mark) {
  if (!isMark(mark)) throw new RangeError('A badge is 8 by 8 cells.');
  return { ...passport, mark };
}

/** @param {Passport} passport @param {typeof WEARS[number]} wear @returns {Passport} */
export function withWear(passport, wear) {
  if (!isWear(wear)) throw new RangeError('No such thing to wear.');
  return { ...passport, wear };
}

/** Turn the five notes for a new stamp on or off. @param {Passport} passport @param {boolean} sound @returns {Passport} */
export const withSound = (passport, sound) => ({ ...passport, sound: sound === true });

/** The stamp for flying in another language than the one the passport was made in.
 * @param {Passport} passport @param {string} now the page's language @returns {boolean} */
export const spokeAnother = (passport, now) => { const code = now.slice(0, 2).toLowerCase(); return isLang(code) && code !== passport.lang; };

/** A medal for a third, two thirds and all of the stamps a pilot can earn. It is never taken back and nothing is timed.
 * @param {number} got @param {number} all @returns {'bronze' | 'silver' | 'gold' | null} */
export const medalFor = (got, all) => got >= all ? 'gold' : got >= Math.ceil(all * 2 / 3) ? 'silver' : got >= Math.ceil(all / 3) ? 'bronze' : null;

/** A stamp is given once. @param {Passport} passport @param {Stamp} stamp @returns {Passport} */
export function addStamp(passport, stamp) {
  if (!STAMPS.includes(stamp)) throw new RangeError('No such stamp.');
  return passport.stamps.includes(stamp) ? passport : { ...passport, stamps: STAMPS.filter((one) => one === stamp || passport.stamps.includes(one)) };
}

/** Kids and teenagers: the ones who are never shown a door to an adults' place. @param {unknown} age */
export const isYoung = (age) => age === 'kids' || age === 'teens';

/** The public ledger is not open: nothing can be sent. The owner opens it, when there is a public ledger at all. */
export const LEDGER_OPEN = false;
/** What a grown-up could put on the public ledger, by their own choice: the made-up name, the animal, the age group
 * and the stamps. No element (with the animal it would tell the birth year), no number of the device, no language, no date,
 * no PIN. Nothing for kids and teenagers, ever.
 * @param {Passport} passport */
export function ledgerRecord(passport) {
  if (isYoung(passport.age) || !AGE_GROUPS.includes(passport.age)) return null;
  return { name: nameWords(passport.name), animal: passport.animal, age: passport.age, stamps: [...passport.stamps] };
}

/** The visitors' board is not open: nothing can be sent. The owner opens it, once the sign-in is on (owner, 27 Dec 2026). */
export const BOARD_OPEN = false;
/** A username for the visitors' board: 3 to 16 letters or digits of any script, nothing that looks like an address or a
 * full name (no spaces, dots or at signs). The board adds # and a number of its own when a card is published.
 * @param {unknown} text @returns {string | null} the username, or null when it will not do */
export function boardName(text) {
  if (typeof text !== 'string') return null;
  const name = text.normalize('NFC').trim();
  // A letter may carry up to three marks: Hindi, Bengali, Thai, Arabic and Hebrew write their vowels that way.
  return /^(?:[\p{L}\p{N}]\p{M}{0,3}){3,16}$/u.test(name) ? name : null;
}
/** What a grown-up could put on the visitors' board, by their own choice: the chosen username and, each only if ticked,
 * the animal, the stamps and how many hidden stars were found. Never the element, the age group, the made-up name,
 * the drawing, the language or anything of the device. Nothing for kids and teenagers, ever (owner's card, 27 Dec 2026).
 * @param {Passport} passport @param {unknown} name @param {{ animal?: boolean, stamps?: boolean, stars?: boolean }} [show]
 * @returns {{ name: string, animal?: number, stamps?: Stamp[], stars?: number } | null} */
export function boardCard(passport, name, show = {}) {
  const called = boardName(name), facts = boardFacts(passport, show);
  return called && facts ? { name: called, ...facts } : null;
}
/** @param {Passport} passport @param {{ animal?: boolean, stamps?: boolean, stars?: boolean }} show
 * @returns {{ animal?: number, stamps?: Stamp[], stars?: number } | null} only what was ticked; null for kids and teenagers */
function boardFacts(passport, show) {
  if (isYoung(passport.age) || !AGE_GROUPS.includes(passport.age)) return null;
  /** @type {{ animal?: number, stamps?: Stamp[], stars?: number }} */
  const card = {};
  if (show.animal && passport.animal !== null) card.animal = passport.animal;
  if (show.stamps) card.stamps = [...passport.stamps];
  if (show.stars) card.stars = passport.found.length;
  return card;
}
/** The way to the board's page on the adults' site, with the ticked facts after the #, which no server receives. Known
 * values only: a username is typed there, never here. Null while the board is closed, and always for kids and teenagers.
 * @param {Passport} passport @param {{ animal?: boolean, stamps?: boolean, stars?: boolean }} [show] @param {boolean} [opened] for the tests
 * @returns {string | null} */
export function boardLink(passport, show = {}, opened = BOARD_OPEN) {
  const facts = opened ? boardFacts(passport, show) : null;
  return facts && 'https://gameoflife.digital/visitors.html#card-' + toUrl(JSON.stringify(facts));
}

/** The age group a site goes by when it already holds one and a link brings another: always the younger. A device
 * that was a child's stays a child's until a passport is opened with its PIN on malign.io (`unlocked`).
 * @param {unknown} held @param {unknown} arriving @param {boolean} [unlocked] @returns {AgeGroup | null} */
export function ageToTrust(held, arriving, unlocked = false) {
  const a = isAge(held) ? /** @type {AgeGroup} */ (held) : null, b = isAge(arriving) ? /** @type {AgeGroup} */ (arriving) : null;
  if (!a || !b) return a || b;
  return unlocked ? b : AGE_GROUPS[Math.min(AGE_GROUPS.indexOf(a), AGE_GROUPS.indexOf(b))];
}

const PASS = /^#pass-([A-Za-z0-9_-]{1,400})$/;
const toUrl = (/** @type {string} */ text) => btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromUrl = (/** @type {string} */ text) => atob(text.replace(/-/g, '+').replace(/_/g, '/'));

/** The fragment that carries a visitor to the next site. It is never sent to a server. The PIN and the stamps stay behind.
 * @param {Pass} pass @returns {string} */
export function packPass(pass) {
  const safe = readPass('#pass-' + toUrl(JSON.stringify(pass)));
  if (!safe) throw new RangeError('A boarding pass needs an age group.');
  return '#pass-' + toUrl(JSON.stringify(safe));
}

/** Read an arriving boarding pass. Only known fields with known values pass: no text of any kind can ride along.
 * @param {string} hash location.hash @returns {Pass | null} */
export function readPass(hash) {
  const found = PASS.exec(hash);
  if (!found) return null;
  /** @type {Record<string, unknown>} */
  let raw;
  try { raw = JSON.parse(fromUrl(found[1])); } catch { return null; }
  if (!raw || typeof raw !== 'object' || !isAge(raw.age)) return null;
  /** @type {Pass} */
  const pass = { age: /** @type {AgeGroup} */ (raw.age) };
  if (isLang(raw.lang)) pass.lang = /** @type {string} */ (raw.lang);
  if (isAnimal(raw.animal) && isElement(raw.element)) { pass.animal = /** @type {number} */ (raw.animal); pass.element = /** @type {Element} */ (raw.element); }
  if (isName(raw.name)) pass.name = [raw.name[0], raw.name[1]];
  if (isLook(raw.look)) pass.look = /** @type {typeof LOOKS[number]} */ (raw.look);
  if (Number.isInteger(raw.tune) && /** @type {number} */ (raw.tune) >= 0 && /** @type {number} */ (raw.tune) < 16) pass.tune = /** @type {number} */ (raw.tune);
  return pass;
}

/** @param {Passport} passport @param {number} [tune] the tune that is playing, if any @returns {Pass} */
export function passFor(passport, tune) {
  /** @type {Pass} */
  const pass = { age: passport.age, lang: passport.lang, name: passport.name, look: passport.look };
  if (passport.animal !== null && passport.element) { pass.animal = passport.animal; pass.element = passport.element; }
  if (tune !== undefined) pass.tune = tune;
  return pass;
}

// The PIN: four digits. Only a salted, slow fingerprint of it is kept, so the digits are not readable on the device.
// It keeps family out of each other's passports. It is not a safe against someone who knows the browser's tools.
const ROUNDS = 100_000;
const hex = (/** @type {Uint8Array} */ bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
/** @param {unknown} pin @returns {pin is string} */
export const validPin = (pin) => typeof pin === 'string' && /^\d{4}$/.test(pin);

/** @param {string} pin @param {string} salt 32 hex characters @returns {Promise<string>} */
async function stretch(pin, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bytes = Uint8Array.from(/** @type {string[]} */ (salt.match(/../g)), (pair) => parseInt(pair, 16));
  return hex(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes, iterations: ROUNDS }, key, 256)));
}

/** What to keep in place of the PIN. @param {string} pin @returns {Promise<{ salt: string, lock: string }>} */
export async function lockFor(pin) {
  if (!validPin(pin)) throw new RangeError('A PIN is four digits.');
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return { salt, lock: await stretch(pin, salt) };
}

/** @param {unknown} pin @param {unknown} kept what lockFor returned @returns {Promise<boolean>} */
export async function opens(pin, kept) {
  if (!validPin(pin) || !kept || typeof kept !== 'object') return false;
  const { salt, lock } = /** @type {Record<string, unknown>} */ (kept);
  if (typeof salt !== 'string' || !/^[0-9a-f]{32}$/.test(salt) || typeof lock !== 'string' || !/^[0-9a-f]{64}$/.test(lock)) return false;
  const tried = await stretch(pin, salt);
  let differ = 0;
  for (let i = 0; i < lock.length; i++) differ |= tried.charCodeAt(i) ^ lock.charCodeAt(i);
  return differ === 0;
}

// ---------- the age hop's answer (the asking side is ageHop in navigation.js) ----------
/** Pip's own sites: the only places malign.io tells the age group to. */
export const PIP_HOSTS = ['malign.io', 'malign.me', 'malign.tech', 'malign.shop', 'shop.malign.me', 'shop.malign.tech', 'gameoflife.digital', 'shop.gameoflife.digital'];

/** Where malign.io sends the visitor back to, with the age group it keeps. Null for any address that is not Pip's.
 * @param {string} search the answer page's own query (?to=…) @param {string | null} kept @returns {string | null} */
export function ageAnswer(search, kept) {
  let to;
  try { to = new URL(new URLSearchParams(search).get('to') || ''); } catch { return null; }
  if (to.protocol !== 'https:' || !PIP_HOSTS.includes(to.hostname) || to.username || to.password || to.port) return null;
  // The place on the page the visitor was going to (#games) rides along after a ~, so the hop loses nothing.
  const was = /^#([\w-]{1,60})$/.exec(to.hash)?.[1];
  to.hash = 'pip-age-' + (AGE_GROUPS.some((age) => age === kept) ? kept : 'none') + (was && !was.startsWith('pip-age-') ? '~' + was : '');
  return to.href;
}
