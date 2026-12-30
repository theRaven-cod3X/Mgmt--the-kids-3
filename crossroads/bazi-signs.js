// The signs of BaZi and how tradition relates them: ten Heavenly Stems, twelve Earthly Branches, five elements, hidden
// stems, Ten Gods, harmonies and clashes. Facts of a tradition, as tables and sums; what they may mean in the game is in
// bazi-roadmap.js. Signs of a culture, never a measure of a person.

export const ELEMENTS = /** @type {const} */ (['wood', 'fire', 'earth', 'metal', 'water']);
/** @typedef {typeof ELEMENTS[number]} Element */
/** @typedef {'yin' | 'yang'} Polarity */
/** @typedef {{ index: number, char: string, pinyin: string, element: Element, polarity: Polarity }} Stem */
/** @typedef {{ index: number, char: string, pinyin: string, animal: string, element: Element, polarity: Polarity, hidden: readonly number[] }} Branch */
/** A pillar: a stem over a branch. `element` and `polarity` are the stem's. `index` is its place in the cycle of sixty.
 * @typedef {{ index: number, stem: string, branch: string, element: Element, polarity: Polarity, animal: string }} Pillar */

const polarity = (/** @type {number} */ index) => /** @type {Polarity} */ (index % 2 ? 'yin' : 'yang');
/** @type {readonly Readonly<Stem>[]} */
export const STEMS = Object.freeze(['甲 Jia', '乙 Yi', '丙 Bing', '丁 Ding', '戊 Wu', '己 Ji', '庚 Geng', '辛 Xin', '壬 Ren', '癸 Gui'].map((name, index) => {
  const [char, pinyin] = name.split(' ');
  return Object.freeze({ index, char, pinyin, element: ELEMENTS[Math.floor(index / 2)], polarity: polarity(index) });
}));

/** Each branch with its animal, its element, and the stems hidden in it: the main one first, then the middle, then the rest.
 * @type {readonly Readonly<Branch>[]} */
export const BRANCHES = Object.freeze(/** @type {[string, string, Element, string][]} */ ([
  ['子 Zi', 'Rat', 'water', '癸'], ['丑 Chou', 'Ox', 'earth', '己癸辛'], ['寅 Yin', 'Tiger', 'wood', '甲丙戊'], ['卯 Mao', 'Rabbit', 'wood', '乙'],
  ['辰 Chen', 'Dragon', 'earth', '戊乙癸'], ['巳 Si', 'Snake', 'fire', '丙庚戊'], ['午 Wu', 'Horse', 'fire', '丁己'], ['未 Wei', 'Goat', 'earth', '己丁乙'],
  ['申 Shen', 'Monkey', 'metal', '庚壬戊'], ['酉 You', 'Rooster', 'metal', '辛'], ['戌 Xu', 'Dog', 'earth', '戊辛丁'], ['亥 Hai', 'Pig', 'water', '壬甲'],
]).map(([name, animal, element, hidden], index) => {
  const [char, pinyin] = name.split(' ');
  return Object.freeze({ index, char, pinyin, animal, element, polarity: polarity(index), hidden: Object.freeze([...hidden].map((one) => STEMS.findIndex((stem) => stem.char === one))) });
}));

const mod = (/** @type {number} */ value, /** @type {number} */ by) => ((value % by) + by) % by;
/** @param {string} char */
export const stemOf = (char) => /** @type {Stem} */ (STEMS.find((stem) => stem.char === char));
/** @param {string} char */
export const branchOf = (char) => /** @type {Branch} */ (BRANCHES.find((branch) => branch.char === char));

/** The pillar at a place of the cycle of sixty. 0 is 甲子; the cycle runs on in both directions. @param {number} place @returns {Pillar} */
export function pillarAt(place) {
  const index = mod(place, 60), stem = STEMS[index % 10], branch = BRANCHES[index % 12];
  return { index, stem: stem.char, branch: branch.char, element: stem.element, polarity: stem.polarity, animal: branch.animal };
}
/** The pillar of a stem and a branch. Only sixty of the pairs exist: both yang or both yin. @param {number} stem @param {number} branch */
export function pillarOf(stem, branch) {
  const s = mod(stem, 10), b = mod(branch, 12);
  if (s % 2 !== b % 2) throw new RangeError('No such pillar.');
  return pillarAt(6 * s - 5 * b);
}

/** 1984 began a cycle of sixty. @param {number} year the year of its Li Chun */
export const yearPillar = (year) => pillarAt(year - 1984);
/** Month 0 begins at Li Chun and is always a Tiger month. @param {number} year @param {number} month 0 to 11 */
export const monthPillar = (year, month) => pillarAt((year - 1984) * 12 + 2 + month);
/** The days have run through the cycle without a break; 1 January 2000 was 戊午. @param {number} day whole days since 1 January 1970 */
export const dayPillar = (day) => pillarAt(day + 17);
/** Twelve double hours; the first, 子, is around midnight and belongs to the day that begins. @param {number} day days since 1970 @param {number} branch 0 to 11 */
export const hourPillar = (day, branch) => pillarAt((day + 17) * 12 + branch);

// ---------- the five elements ----------
const place = (/** @type {Element} */ element) => ELEMENTS.indexOf(element);
/** Wood feeds fire, fire makes earth, earth bears metal, metal gathers water, water feeds wood. @param {Element} element */
export const generates = (element) => ELEMENTS[(place(element) + 1) % 5];
/** Wood holds earth, earth holds water, water holds fire, fire holds metal, metal holds wood. @param {Element} element */
export const controls = (element) => ELEMENTS[(place(element) + 2) % 5];

/** How an element stands to one's own, in the order of the generating cycle.
 * @typedef {'same' | 'output' | 'wealth' | 'order' | 'resource'} Bond */
const BONDS = /** @type {const} */ (['same', 'output', 'wealth', 'order', 'resource']);
/** @param {Element} own @param {Element} other @returns {Bond} */
export const bond = (own, other) => BONDS[mod(place(other) - place(own), 5)];

// The traditional names. Some sound harsh when translated word for word, so the English is a plain description.
const GODS = /** @type {const} */ ({
  same: [['比肩', 'Bi Jian', 'Companion'], ['劫财', 'Jie Cai', 'Friendly rival']], output: [['食神', 'Shi Shen', 'Easy expression'], ['伤官', 'Shang Guan', 'Bold expression']],
  wealth: [['偏财', 'Pian Cai', 'Chance resources'], ['正财', 'Zheng Cai', 'Steady resources']], order: [['七杀', 'Qi Sha', 'Challenge'], ['正官', 'Zheng Guan', 'Structure']],
  resource: [['偏印', 'Pian Yin', 'Unusual learning'], ['正印', 'Zheng Yin', 'Support and learning']],
});
/** The Ten Gods: how a stem stands to the Day Master, by element and by polarity. @param {Stem} master @param {Stem} other */
export function tenGod(master, other) {
  const kind = bond(master.element, other.element), [char, pinyin, meaning] = GODS[kind][master.polarity === other.polarity ? 0 : 1];
  return { char, pinyin, meaning, bond: kind };
}

// ---------- harmonies and clashes ----------
const TRIOS = /** @type {const} */ ({ water: [8, 0, 4], wood: [11, 3, 7], fire: [2, 6, 10], metal: [5, 9, 1] });
/** @typedef {{ kind: 'six-harmony' | 'clash' | 'three-harmony' | 'half-harmony' | 'stem-harmony', at: number[], element?: Element }} Link */
/** @param {number} a branch 0 to 11 @param {number} b */
export const harmonise = (a, b) => (a + b) % 12 === 1;
/** @param {number} a branch 0 to 11 @param {number} b */
export const clash = (a, b) => mod(a - b, 12) === 6;

/** The links among some pillars, by their places in the list. A half harmony is two of three branches, the middle one among them.
 * @param {readonly Pillar[]} pillars @returns {Link[]} */
export function links(pillars) {
  /** @type {Link[]} */
  const found = [];
  const branches = pillars.map((one) => branchOf(one.branch).index), stems = pillars.map((one) => stemOf(one.stem).index);
  for (let a = 0; a < pillars.length; a++) for (let b = a + 1; b < pillars.length; b++) {
    if (Math.abs(stems[a] - stems[b]) === 5) found.push({ kind: 'stem-harmony', at: [a, b] });
    if (harmonise(branches[a], branches[b])) found.push({ kind: 'six-harmony', at: [a, b] });
    if (clash(branches[a], branches[b])) found.push({ kind: 'clash', at: [a, b] });
  }
  for (const element of /** @type {(keyof typeof TRIOS)[]} */ (Object.keys(TRIOS))) {
    const trio = /** @type {readonly number[]} */ (TRIOS[element]), at = branches.flatMap((branch, i) => trio.includes(branch) ? [i] : []), kinds = new Set(at.map((i) => branches[i]));
    if (kinds.size === 3) found.push({ kind: 'three-harmony', at, element });
    else if (kinds.size === 2 && kinds.has(trio[1])) found.push({ kind: 'half-harmony', at, element });
  }
  return found;
}

// ---------- counts and strength: two different things ----------
/** How many of the visible signs (each stem, each branch) have each element. @param {readonly Pillar[]} pillars @returns {Record<Element, number>} */
export function visibleCount(pillars) {
  const count = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
  for (const one of pillars) { count[one.element]++; count[branchOf(one.branch).element]++; }
  return count;
}

/** The weights of `strength`. Schools differ, so this is a convention of ours with a version, not a fact. */
export const STRENGTH_VERSION = '1';
const HIDDEN = [[1], [0.7, 0.3], [0.6, 0.3, 0.1]];
/** By how the element stands to the season's own. */
const SEASON = /** @type {const} */ ({ same: ['leading', 2], output: ['supported', 1.5], resource: ['resting', 1], order: ['held', 0.75], wealth: ['quiet', 0.5] });
/** @typedef {typeof SEASON[Bond][0]} Season */
/** Where an element stands in the season of a month branch. The season's own element leads (旺) and the one it feeds is
 * supported (相); the one that feeds the season rests (休), the one that holds it is held (囚), and the one it holds is
 * quiet (死). @param {Element} element @param {number} month branch 0 to 11 @returns {{ season: Season, weight: number }} */
export function seasonOf(element, month) {
  const [season, weight] = SEASON[bond(BRANCHES[month].element, element)];
  return { season, weight };
}
/** Weighted strength in whole percent: each stem counts 1, each branch is shared among its hidden stems, and all of it is
 * weighed by the season of the month. @param {readonly Pillar[]} pillars @param {number} month branch 0 to 11 @returns {Record<Element, number>} */
export function strength(pillars, month) {
  const sum = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
  for (const one of pillars) {
    sum[one.element] += 1;
    const { hidden } = branchOf(one.branch);
    hidden.forEach((stem, i) => { sum[STEMS[stem].element] += HIDDEN[hidden.length - 1][i]; });
  }
  for (const element of ELEMENTS) sum[element] *= seasonOf(element, month).weight;
  const all = ELEMENTS.reduce((total, element) => total + sum[element], 0);
  // Whole percent that add up to 100: the largest remainders take what rounding leaves over.
  const parts = ELEMENTS.map((element) => ({ element, exact: sum[element] / all * 100 }));
  for (const part of parts) sum[part.element] = Math.floor(part.exact);
  const left = 100 - ELEMENTS.reduce((total, element) => total + sum[element], 0);
  parts.sort((a, b) => (b.exact % 1) - (a.exact % 1)).slice(0, left).forEach(({ element }) => { sum[element]++; });
  return sum;
}
