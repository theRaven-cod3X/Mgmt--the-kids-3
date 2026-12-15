// Pip's twelve stations: a sticker book along Pip's journey, the roadmap's twelve stages named after the animals of the
// zodiac (crossroads/roadmap.js). Each station has one challenge for a world, met by the world's own measured facts
// (traits.js): how it ended, what it left, how crowded and how wide it got. A sticker belongs to a world the player
// made on this device, and stays on this device. Stickers are worth nothing, never expire, and never ask anyone to
// come back: no streaks, no timers, no rewards. The book is in the adults' game only.
// Also here: the season, as one translated line (seasonWords), the same in English as season.js's seasonLine().
import { t } from './i18n.js';
import { STATION, yearOf } from './season.js';

/** @typedef {import('./traits.js').Facts} Facts */
/** @typedef {{ right?: boolean }} WorldRecord what the book reads about a world besides its facts: whether the prophecy was right */
/**
 * @typedef {object} Station
 * @property {string} id the roadmap stage, '01' to '12'
 * @property {string} animal the stage's Chinese label in the roadmap
 * @property {string} emoji
 * @property {'A0' | 'Alpha' | 'Beta' | 'Gamma' | 'Omega'} phase
 * @property {readonly string[]} versions the releases made in that stage
 * @property {((facts: Facts, world: WorldRecord) => boolean) | null} meets null for the twelfth, which is all the others
 */

/** @type {Station[]} */
const RAW = [
  { id: '01', animal: 'Rat', emoji: '🐀', phase: 'A0', versions: ['A0'], meets: (f) => f.ending === 'empty' },
  { id: '02', animal: 'Ox', emoji: '🐂', phase: 'A0', versions: ['A0'], meets: (f) => f.ending === 'still' },
  { id: '03', animal: 'Tiger', emoji: '🐅', phase: 'A0', versions: ['A0'], meets: (f) => f.badges.includes('glider') },
  { id: '04', animal: 'Rabbit', emoji: '🐇', phase: 'A0', versions: ['A0'], meets: (f) => f.symmetry !== null },
  { id: '05', animal: 'Dragon', emoji: '🐉', phase: 'A0', versions: ['A0'], meets: (f) => f.badges.includes('boom') },
  { id: '06', animal: 'Snake', emoji: '🐍', phase: 'A0', versions: ['A0'], meets: (f) => f.ending === 'restless' },
  { id: '07', animal: 'Horse', emoji: '🐎', phase: 'Alpha', versions: ['0.1', '0.2'], meets: (f) => f.ending === 'loop' },
  { id: '08', animal: 'Goat', emoji: '🐐', phase: 'Alpha', versions: ['0.3'], meets: (f) => f.badges.includes('zoo') },
  { id: '09', animal: 'Monkey', emoji: '🐒', phase: 'Beta', versions: ['0.4', '0.5', '0.6'], meets: (f) => f.badges.includes('methuselah') },
  { id: '10', animal: 'Rooster', emoji: '🐓', phase: 'Gamma', versions: ['0.7', '0.8'], meets: (f) => f.badges.includes('wide') },
  { id: '11', animal: 'Dog', emoji: '🐕', phase: 'Gamma', versions: ['0.9'], meets: (_f, w) => w.right === true },
  { id: '12', animal: 'Pig', emoji: '🐖', phase: 'Omega', versions: ['1.0'], meets: null },
];
/** @type {readonly Readonly<Station>[]} */
export const STATIONS = Object.freeze(RAW.map((s) => Object.freeze({ ...s, versions: Object.freeze([...s.versions]) })));

/** The phase as the road names it: A0, or Alpha 0.1, 0.2 and so on. @param {Station} s */
export const phaseOf = (s) => (s.phase === 'A0' ? 'A0' : `${s.phase} ${s.versions.join(', ')}`);

/**
 * A station's words, translated: the animal, the challenge, and what Pip says when a world meets it.
 * @param {string} id @returns {{ animal: string, challenge: string, pip: string }}
 */
export function stationWords(id) {
  /** @type {Record<string, [string, string, string]>} */
  const words = {
    '01': [t('Rat'), t('An empty sky: every cell goes out.'), t('Quick as the Rat: the riddle is solved when nothing is left to ask.')],
    '02': [t('Ox'), t('A still life: the world freezes into shapes that never change.'), t('Steady as the Ox. A foundation that stays where you put it.')],
    '03': [t('Tiger'), t('A glider on the loose: one is still flying when the world ends.'), t('Brave as the Tiger: it ran off to face whatever comes.')],
    '04': [t('Rabbit'), t('A mirror start: the start looks the same mirrored, or turned half way round.'), t('Light as the Rabbit: one side shows the way to the other, like Ariadne’s thread.')],
    '05': [t('Dragon'), t('A boom: at its busiest, twice as many cells as at the start, and at least twenty more.'), t('From the Dragon’s teeth, a whole crowd stood up.')],
    '06': [t('Snake'), t('A long life: the world is still changing when the 33 generations are up.'), t('The Snake sheds its skin and goes on. So did your world.')],
    '07': [t('Horse'), t('A heartbeat: the world ends in a loop that repeats for ever.'), t('Round and round like a horse on its track. Pegasus would approve.')],
    '08': [t('Goat'), t('A zoo: three or more kinds of known shapes are left at the end.'), t('A herd, like the Goat’s: enough for everyone.')],
    '09': [t('Monkey'), t('A methuselah: 20 cells or fewer at the start, still changing when the 33 generations are up.'), t('A Monkey’s trick: so little, for so long.')],
    '10': [t('Rooster'), t('A wide world: a quarter of the board was alive at some time.'), t('The Rooster crows across the whole yard.')],
    '11': [t('Dog'), t('A prophecy you got right.'), t('Loyal as the Dog: you knew your world, and it kept its word.')],
    '12': [t('Pig'), t('All eleven other stickers.'), t('The Pig closes the twelve: all the heroes together, and the honour shared.')],
  };
  const [animal, challenge, pip] = words[id] || ['', '', ''];
  return { animal, challenge, pip };
}

/**
 * The stations a finished world meets: never the twelfth, which comes with the other eleven (addToBook).
 * Reads the world's facts and whether its prophecy was right, nothing about the player.
 * @param {Facts} facts @param {WorldRecord} world @returns {string[]}
 */
export const stationsMet = (facts, world) => STATIONS.filter((s) => s.meets && s.meets(facts, world)).map((s) => s.id);

/**
 * Puts a world's stickers in a book (station → the world that earned it). A sticker, once in, stays with the first
 * world that earned it. The twelfth comes when the other eleven are in. Returns the stations that are new.
 * @param {Record<string, string>} book changed in place @param {string} worldId @param {string[]} ids @returns {string[]}
 */
export function addToBook(book, worldId, ids) {
  const fresh = [];
  for (const id of ids) if (id !== '12' && STATIONS.some((s) => s.id === id) && !book[id]) { book[id] = worldId; fresh.push(id); }
  if (!book['12'] && STATIONS.every((s) => s.id === '12' || book[s.id])) { book['12'] = worldId; fresh.push('12'); }
  return fresh;
}

// The zodiac years' names, translated (season.js keeps them in English).
/** @type {() => Record<string, string>} */
const SIGNS = () => ({ 'Wood Snake': t('Wood Snake'), 'Fire Horse': t('Fire Horse'), 'Fire Goat': t('Fire Goat'), 'Earth Monkey': t('Earth Monkey'),
  'Earth Rooster': t('Earth Rooster'), 'Metal Dog': t('Metal Dog'), 'Metal Pig': t('Metal Pig') });

/**
 * The season in one translated line: the zodiac year, and the station Pip is at. In English it is season.js's
 * seasonLine() word for word (a test checks). @param {string} [day] YYYY-MM-DD
 */
export function seasonWords(day) {
  const y = yearOf(day), station = STATIONS[STATION.at - 1];
  const animal = station && station.animal === STATION.animal ? stationWords(station.id).animal : STATION.animal;
  return (y ? `${y.emoji} ${t('The Year of the {sign}.', { sign: SIGNS()[y.sign] || y.sign })} ` : '')
    + t('Pip is at station {at} of {of}, the {animal} {emoji}.', { at: STATION.at, of: STATION.of, animal, emoji: STATION.emoji });
}
