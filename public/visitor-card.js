// A card on the visitors' board: what it may hold, and which usernames will do. For grown-ups only. The page
// (visitors.js) and the server (server/visitors-board.js) both read cards through here. The stamps, the number of
// hidden stars and the username's shape are those of crossroads/passport-core.js: test/visitors-board.test.js compares them.
// Pure: nothing here is kept or sent.
import { FIRST, SECOND } from './handle.js';

/** The passport's stamps, each with its picture and its name. @type {Readonly<Record<string, [string, string]>>} */
export const VISITOR_STAMPS = Object.freeze({
  builder: ['🚀', 'Builder'], animal: ['✨', 'My animal'], pilot: ['🪪', 'Pilot'], thinker: ['🧠', 'Thinker'], flyer: ['🐦', 'Flyer'], landed: ['🌍', 'Landed'], life: ['🟩', 'Game of Life'], games: ['🎮', 'Pip’s games'], beat: ['🐾', 'Bonnie’s Beat'], family: ['💛', 'Balanced Family'], quiz: ['❓', 'Pip’s AI alignment quiz'], journey: ['🛰️', 'Pip’s journey'], shop: ['💡', 'Shop'], books: ['📚', 'Books'], heroes: ['⭐', 'Heroes'], music: ['🎵', 'Music'], words: ['🗺️', 'Word traveller'], dao: ['🏛️', 'Senate'],
});
export const VISITOR_STARS = 5; // the hidden stars there are to find
export const VISITOR_ANIMALS = Object.freeze([['🐀', 'Rat'], ['🐂', 'Ox'], ['🐅', 'Tiger'], ['🐇', 'Rabbit'], ['🐉', 'Dragon'], ['🐍', 'Snake'], ['🐎', 'Horse'], ['🐐', 'Goat'], ['🐒', 'Monkey'], ['🐓', 'Rooster'], ['🐕', 'Dog'], ['🐖', 'Pig']]);

/** What was ticked on the passport page. @typedef {{ animal?: number, stamps?: string[], stars?: number }} VisitorFacts */
/** A card as the board shows it: no name on an anonymous one. @typedef {VisitorFacts & { name: string | null, number: number }} VisitorCard */

const FACTS = ['animal', 'stamps', 'stars'];
/** Known fields with known values, or null. Anything else (an element, an age, a language, any text) refuses the whole card,
 * so that nothing can ride along. @param {unknown} value @returns {VisitorFacts | null} */
export function readFacts(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const one = /** @type {Record<string, unknown>} */ (value);
  if (Object.keys(one).some((key) => !FACTS.includes(key))) return null;
  /** @type {VisitorFacts} */
  const facts = {};
  if (one.animal !== undefined) {
    if (!Number.isInteger(one.animal) || Number(one.animal) < 0 || Number(one.animal) > 11) return null;
    facts.animal = Number(one.animal);
  }
  if (one.stamps !== undefined) {
    const got = one.stamps;
    if (!Array.isArray(got) || got.some((stamp) => typeof stamp !== 'string' || !Object.hasOwn(VISITOR_STAMPS, stamp))) return null;
    facts.stamps = Object.keys(VISITOR_STAMPS).filter((stamp) => got.includes(stamp));
  }
  if (one.stars !== undefined) {
    if (!Number.isInteger(one.stars) || Number(one.stars) < 0 || Number(one.stars) > VISITOR_STARS) return null;
    facts.stars = Number(one.stars);
  }
  return facts;
}

/** The ticked facts that arrive from malign.io after the # of the address, which no server receives. Never a name.
 * @param {string} hash @returns {VisitorFacts | null} */
export function factsFrom(hash) {
  const found = /^#card-([A-Za-z0-9_-]{1,800})$/.exec(hash);
  if (!found) return null;
  try { return readFacts(JSON.parse(atob(found[1].replace(/-/g, '+').replace(/_/g, '/')))); } catch { return null; }
}

/** The same shape as boardName on the passport page: 3 to 16 letters or digits of any script. @param {unknown} text @returns {string | null} */
export function visitorName(text) {
  if (typeof text !== 'string') return null;
  const name = text.normalize('NFC').trim();
  return /^(?:[\p{L}\p{N}]\p{M}{0,3}){3,16}$/u.test(name) ? name : null;
}

const YOUNG_WORDS = new Set(['kid', 'kids', 'child', 'children', 'teen', 'teens', 'teenager', 'preteen', 'tween', 'toddler', 'underage', 'schoolgirl', 'schoolboy']);
const YEARS_OLD = /(?<!\d)(?:[1-9]|1[0-7])(?:yo|yrs?|years?|jahre|jaar|ans|anni|anos|años|ani|let|rokov|lat|éves|vuotta|yaş|лет|років|歳|岁|歲|살|साल|ปี|tuổi)(?!\p{L})/u;
const MY_AGE = /(?<!\p{L})(?:age|aged|im|iam)(?:[1-9]|1[0-7])(?!\d)/u;
/** Whether a username says that its owner is under 18: an age, a birth year or a word for a child. The board is for
 * grown-ups, so such a name is refused. A guard against stumbling: it cannot know who is typing.
 * @param {string} name @param {number} year this year @returns {boolean} */
export function saysYoung(name, year) {
  const plain = name.normalize('NFKC'), low = plain.toLowerCase().normalize('NFC');
  if (YEARS_OLD.test(low) || MY_AGE.test(low)) return true;
  if ((low.match(/(?<!\d)20\d\d(?!\d)/g) || []).some((born) => Number(born) > year - 18 && Number(born) <= year)) return true;
  return plain.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').toLowerCase().split(/[^\p{L}]+/u).some((word) => YOUNG_WORDS.has(word));
}

/** A friendly made-up username without a space, such as BraveOwl. @returns {string} */
export function suggestVisitorName() {
  const r = crypto.getRandomValues(new Uint32Array(2));
  return FIRST[r[0] % FIRST.length] + SECOND[r[1] % SECOND.length];
}

/** @param {{ name: string | null, number: number }} card */
export const visitorLabel = (card) => `${card.name ?? 'Visitor'}#${card.number}`;
