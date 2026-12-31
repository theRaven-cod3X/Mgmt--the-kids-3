// The BaZi roadmap: decades, years, months and days as themes for play. The calendar gives the dates and pillars
// (bazi-chart.js); this file only turns them into ideas, which a player may use or ignore. A period never says what will
// happen, what a person is like, or what they must do. A clash is a theme about adapting, never a warning or a penalty.
// No sentence here is about health, death, money to be made, who to love or who should lead; test/bazi.test.js reads
// them all. Nothing is kept or sent. The owner said yes to these words on 30 Dec 2026: a change needs a new yes.
import { termStart, solarMonth } from './bazi-sun.js';
import { ELEMENTS, bond, branchOf, clash, dayPillar, harmonise, monthPillar, stemOf, yearPillar } from './bazi-signs.js';
import { daYun } from './bazi-chart.js';

/** @typedef {import('./bazi-signs.js').Element} Element */
/** @typedef {import('./bazi-signs.js').Pillar} Pillar */
/** @typedef {import('./bazi-signs.js').Bond} Bond */
/** @typedef {import('./bazi-chart.js').BirthChart} BirthChart */
/** @typedef {'decade' | 'year' | 'month' | 'day'} Granularity */
/** `start` and `end` are moments in Universal Time; the end is the next period's start. A day has dates alone.
 * @typedef {{ id: string, start: string, end: string, granularity: Granularity, pillar: Pillar, themes: string[], opportunities: string[], challenges: string[], suggestedActivities: string[], interpretationVersion: string }} RoadmapPeriod */
/** Who reads the roadmap. All of it is optional: with nothing, everybody gets the same simple roadmap. `animal` (Rat 0 to
 * Pig 11) is a sign picked by hand, for anyone who gives no birth date. `decade` is the current ten-year cycle.
 * @typedef {{ chart?: BirthChart, animal?: number, decade?: Pillar, focus?: Focus }} Reader */

/** Changes with any word or rule below. Dates and pillars never depend on it. */
export const INTERPRETATION_VERSION = '1';

/** No element is better than another. @type {Readonly<Record<Element, { domain: string, focus: string, activities: readonly string[] }>>} */
export const ELEMENT_THEMES = Object.freeze({
  wood: { domain: 'Growth', focus: 'Creation, exploration, learning', activities: ['Start one small thing and give it a name.', 'Explore a game you have not opened yet.'] },
  fire: { domain: 'Expression', focus: 'Creativity, activity, challenges', activities: ['Draw a pattern as bright as you like.', 'Try a puzzle one step harder than usual.'] },
  earth: { domain: 'Stability', focus: 'Construction, community, foundations', activities: ['Build a pattern that stays still.', 'Help somebody with something they are building.'] },
  metal: { domain: 'Refinement', focus: 'Logic, craftsmanship, quality', activities: ['Take something you made and leave out one part.', 'Solve a puzzle in fewer squares.'] },
  water: { domain: 'Adaptability', focus: 'Knowledge, strategy, communication', activities: ['Read about something you wondered about.', 'Look at a problem from the other side of the board.'] },
});

/** How a period's element stands to the reader's Day Master. @type {Readonly<Record<Bond, { theme: string, opportunity: string, challenge: string }>>} */
const BOND_THEMES = Object.freeze({
  same: { theme: 'Company', opportunity: 'A theme of doing things side by side.', challenge: 'Leaving room for other ideas.' },
  output: { theme: 'Making', opportunity: 'A theme of showing what you make.', challenge: 'Finishing one thing before the next.' },
  wealth: { theme: 'Tending', opportunity: 'A theme of looking after what you have.', challenge: 'Choosing what matters and letting the rest wait.' },
  order: { theme: 'Shape', opportunity: 'A theme of rules and good habits.', challenge: 'Keeping it playful when the rules are strict.' },
  resource: { theme: 'Learning', opportunity: 'A theme of learning and taking help.', challenge: 'Trying it out, not only reading about it.' },
});

/** What a player may choose to look at first. */
export const FOCUSES = Object.freeze(/** @type {const} */ ({
  personal: ['Personal development', 'Write down one thing you would like to try.'], relationships: ['Relationships', 'Play one round together with somebody.'],
  creativity: ['Creativity', 'Make something nobody asked for.'], career: ['Career', 'Write down one skill you enjoy using.'],
  community: ['Community', 'Thank somebody whose work you use.'], learning: ['Learning', 'Explain something you know in two sentences.'],
  finances: ['Financial organisation', 'Sort one drawer or folder of papers.'], balance: ['General balance', 'Leave one evening without a plan.'],
}));
/** @typedef {keyof typeof FOCUSES} Focus */

/** One question for Pip's journal in each period, by its element. @type {Readonly<Record<Element, string>>} */
export const REFLECTIONS = Object.freeze({
  wood: 'What would you like to see grow?', fire: 'What did you enjoy showing to somebody?', earth: 'What are you glad is still there?',
  metal: 'What became better when you made it simpler?', water: 'What did you see differently this time?',
});

/** @param {Granularity} granularity @param {string} id @param {string} start @param {string} end @param {Pillar} pillar @param {Reader} reader @returns {RoadmapPeriod} */
function period(granularity, id, start, end, pillar, reader) {
  const { chart, decade, focus } = reader, element = ELEMENT_THEMES[pillar.element], branch = branchOf(pillar.branch).index;
  const themes = [element.domain], opportunities = [element.focus], challenges = [], suggestedActivities = [...element.activities];
  if (chart) {
    const own = BOND_THEMES[bond(stemOf(chart.dayMaster).element, pillar.element)];
    themes.push(own.theme);
    opportunities.push(own.opportunity);
    challenges.push(own.challenge);
  }
  const animal = chart ? branchOf(chart.year.branch).index : reader.animal;
  if (animal !== undefined && harmonise(animal, branch)) { themes.push('Harmony'); opportunities.push('Your animal and this one are old friends in the stories. A good excuse to play as a team.'); }
  if (animal !== undefined && clash(animal, branch)) { themes.push('Adapting'); suggestedActivities.push('Your animal and this one stand across the wheel from each other. Try a puzzle that asks you to change your plan.'); }
  // The decade is the slow background: named only when it shares the period's element.
  if (decade && granularity !== 'decade' && decade.element === pillar.element) themes.push('In step with your decade');
  if (focus) suggestedActivities.push(FOCUSES[focus][1]);
  return { id, start, end, granularity, pillar, themes, opportunities, challenges, suggestedActivities, interpretationVersion: INTERPRETATION_VERSION };
}

const DAY = 86_400_000;
const iso = (/** @type {number} */ ms) => new Date(ms).toISOString();
const two = (/** @type {number} */ value) => String(value).padStart(2, '0');

/** The BaZi years that touch a span, each from Li Chun to Li Chun. @param {number} from ms @param {number} to ms @param {Reader} [reader] */
export function yearPeriods(from, to, reader = {}) {
  /** @type {RoadmapPeriod[]} */
  const out = [];
  for (let year = solarMonth(from).year, start = termStart(year, 0); start < to; year++) {
    const end = termStart(year + 1, 0);
    out.push(period('year', `year-${year}`, iso(start), iso(end), yearPillar(year), reader));
    start = end;
  }
  return out;
}

/** The solar months that touch a span, each from one of the twelve boundary terms to the next. @param {number} from ms @param {number} to ms @param {Reader} [reader] */
export function monthPeriods(from, to, reader = {}) {
  /** @type {RoadmapPeriod[]} */
  const out = [];
  let { year, month } = solarMonth(from);
  for (let start = termStart(year, month * 2); start < to;) {
    const end = termStart(year, month * 2 + 2);
    out.push(period('month', `month-${year}-${two(month + 1)}`, iso(start), iso(end), monthPillar(year, month), reader));
    start = end;
    if (++month === 12) { month = 0; year++; }
  }
  return out;
}

/** Whole calendar days, wherever the player is: from midnight to midnight. Optional and light. @param {string} date YYYY-MM-DD @param {number} count @param {Reader} [reader] */
export function dayPeriods(date, count, reader = {}) {
  const first = Date.parse(date + 'T00:00:00Z') / DAY, name = (/** @type {number} */ day) => iso(day * DAY).slice(0, 10);
  return Array.from({ length: count }, (_, i) => period('day', `day-${name(first + i)}`, name(first + i), name(first + i + 1), dayPillar(first + i), reader));
}

/** The ten-year cycles as periods. @param {BirthChart} chart @param {'forward' | 'reverse'} direction @param {number} [count] @param {Reader} [reader] */
export const decadePeriods = (chart, direction, count = 8, reader = { chart }) => daYun(chart, direction, count).map(({ pillar, start, end }, i) => period('decade', `decade-${direction}-${i + 1}`, iso(start), iso(end), pillar, reader));

/** Where a roadmap ends: so many years on, or on a day of the player's own. @param {number} from ms @param {1 | 3 | 12 | 60 | string} horizon years, or YYYY-MM-DD @returns {number} ms */
export function horizonEnd(from, horizon) {
  const end = new Date(from);
  if (typeof horizon === 'number') end.setUTCFullYear(end.getUTCFullYear() + horizon);
  else end.setTime(Date.parse(horizon + 'T00:00:00Z') + DAY); // the chosen day is still on the roadmap
  if (!(end.getTime() > from)) throw new RangeError('A roadmap ends after it begins.');
  return end.getTime();
}

// ---------- two timelines beside each other ----------
/** @type {Readonly<Record<string, string>>} */
const MISSIONS = Object.freeze({
  'wood wood': 'Creative building mission', 'fire fire': 'Bright pattern festival', 'earth earth': 'Build something that lasts', 'metal metal': 'Fewest squares challenge', 'water water': 'Story and strategy evening',
  'metal water': 'Logic and strategy puzzle', 'wood earth': 'Community gardening challenge', 'fire water': 'Creative problem-solving challenge', 'earth metal': 'Construction and refinement mission',
});
/** An activity to offer when the player's period and the application's share a theme, or null. The order does not matter,
 * nobody loses anything by leaving it. @param {Element} own @param {Element} app @returns {string | null} */
export function sharedMission(own, app) {
  const [a, b] = [own, app].sort((x, y) => ELEMENTS.indexOf(x) - ELEMENTS.indexOf(y));
  return MISSIONS[`${a} ${b}`] || null;
}

const GARDEN = 'https://malign.tech/garden/#game-', WORKSHOP = 'https://malign.tech/#game-';
/** @typedef {{ name: string, way: string, picture: string }} Game its name, its address and its small picture in navigation.js */
/** Every mission is a game that is there. A way without a site in front belongs to malign.io. The five of the arcade have a
 * gentler round in the garden; the twelve puzzles are in the workshop, so a child gets another game for those.
 * @type {Readonly<Record<string, readonly [name: string, picture: string, way: string, child?: readonly [string, string, string]]>>} */
const MISSION_GAMES = Object.freeze({
  'wood wood': ['Build the rocket', 'flappy', 'index.html#build'],
  'fire fire': ['Pip’s signal from Mars', 'signal', 'music.html#signal'],
  'earth earth': ['One Seed of Life', 'seed', ''],
  'metal metal': ['Puzzles', 'puzzles', 'https://malign.tech/#stations-title', ['One Seed of Life', 'seed', '']],
  'water water': ['Balanced Family', 'family', 'family.html'],
  'metal water': ['Which animal comes next?', 'zodiac', 'roadmap.html#next-title'],
  'wood earth': ['Falling Garden', 'falling', ''],
  'fire water': ['Mars Mail', 'mail', ''],
  'earth metal': ['Puzzles', 'puzzles', 'https://malign.tech/#stations-title', ['Falling Garden', 'falling', '']],
});
/** The game that a mission opens, or null where there is no mission. Whoever's age is not known gets the child's.
 * @param {Element} own @param {Element} app @param {boolean} child @returns {Game | null} */
export function missionGame(own, app, child) {
  const [a, b] = [own, app].sort((x, y) => ELEMENTS.indexOf(x) - ELEMENTS.indexOf(y)), all = MISSION_GAMES[`${a} ${b}`];
  if (!all) return null;
  const [name, picture, way] = child && all[3] || all;
  return { name, picture, way: way || (child ? GARDEN : WORKSHOP) + picture };
}
