// The drawings of the Journey of Life: pillars, the five elements, and small helpers for its page (bazi.js). Every picture
// has the same facts beside it in words. Nothing here is kept or sent.
import { ELEMENTS, branchOf, controls, generates, stemOf } from './bazi-signs.js';
import { ANIMAL_ART } from './passport-badges.js';
import { ELEMENT_ART } from './zodiac-wheel.js';
import { make } from './tour-kit.js';

/** @typedef {import('./bazi-signs.js').Element} Element */
/** @typedef {import('./bazi-signs.js').Pillar} Pillar */
// The element, not the planet: small letters here, and the page (.pp-element) writes the first one large.
export const ELEMENT_NAME = Object.freeze({ wood: 'Wood', fire: 'Fire', earth: 'earth', metal: 'Metal', water: 'Water' });
export const COLOUR = Object.freeze({ wood: '#4FA86B', fire: '#E2664A', earth: '#C99A45', metal: '#A9B4C6', water: '#4C93D6' });
const VIETNAMESE = Object.freeze(/** @type {Record<string, [string, string]>} */ ({ Ox: ['🐃', 'Buffalo'], Rabbit: ['🐈', 'Cat'] }));
/** @typedef {import('./bazi-keep.js').Journey['look']} Look */

/** The picture and name of a branch's animal in the tradition a player chose. It changes the picture, never the sum.
 * @param {number} branch 0 to 11 @param {string} animal @param {Look} look @returns {[string, string]} */
export const animalFor = (branch, animal, look) => (look === 'vietnamese' && VIETNAMESE[animal]) || [ANIMAL_ART[branch], animal];

/** Text that is the same in every language: signs, numbers and dates. @param {string} tag @param {string} text @param {string} [cls] */
export function plain(tag, text, cls = '') {
  const one = make(/** @type {'span'} */ (tag), cls, text);
  one.translate = false;
  return one;
}
/** A picture that a screen reader passes over: the words beside it say the same. @param {string} text @param {string} [cls] */
export function picture(text, cls = '') {
  const one = make('span', cls, text);
  one.setAttribute('aria-hidden', 'true');
  return one;
}

/** "Yang · Fire · Horse" in single words, so that each is translated by itself. @param {Pillar} pillar @param {Look} look */
export function pillarWords(pillar, look) {
  const line = make('span', 'bz-words'), words = [pillar.polarity === 'yang' ? 'Yang' : 'Yin', ELEMENT_NAME[pillar.element]];
  if (look !== 'signs') words.push(animalFor(branchOf(pillar.branch).index, pillar.animal, look)[1]);
  words.forEach((word, i) => { if (i) line.append(' · '); line.append(make('span', word === ELEMENT_NAME[pillar.element] ? 'pp-element' : '', word)); });
  return line;
}

/** One pillar as a card. @param {string} title @param {Pillar} pillar @param {Look} look @param {HTMLElement[]} [more] */
export function pillarCard(title, pillar, look, more = []) {
  const box = make('li', 'bz-pillar'), stem = stemOf(pillar.stem), branch = branchOf(pillar.branch);
  box.style.setProperty('--bz', COLOUR[pillar.element]);
  box.append(make('b', '', title), plain('span', pillar.stem, 'bz-sign'), plain('span', pillar.branch, 'bz-sign'), plain('small', `${stem.pinyin} ${branch.pinyin}`));
  if (look !== 'signs') box.append(picture(animalFor(branch.index, pillar.animal, look)[0], 'bz-animal'));
  box.append(pillarWords(pillar, look), ...more);
  return box;
}

const ns = 'http://www.w3.org/2000/svg';
/** @param {string} tag @param {Record<string, string | number>} attrs @param {string} [text] */
function svg(tag, attrs, text = '') {
  const one = document.createElementNS(ns, tag);
  for (const [name, value] of Object.entries(attrs)) one.setAttribute(name, String(value));
  if (text) one.textContent = text;
  return one;
}

/** The five elements in a round: the arrows around feed, the thin ones across hold. With a chart, the size of each is its strength.
 * @param {Record<Element, number> | null} strength in percent */
export function elementWheel(strength) {
  const far = 104, spot = (/** @type {number} */ i, /** @type {number} */ r = far) => { const a = (i * 72 - 90) * Math.PI / 180; return [Math.cos(a) * r, Math.sin(a) * r]; };
  const drawing = svg('svg', { viewBox: '-160 -156 320 306', class: 'bz-wheel', 'aria-hidden': 'true' });
  const size = (/** @type {Element} */ element) => strength ? 17 + Math.sqrt(strength[element]) * 3 : 32;
  /** @param {Element} from @param {Element} to @param {string} cls */
  const arrow = (from, to, cls) => {
    const [x1, y1] = spot(ELEMENTS.indexOf(from)), [x2, y2] = spot(ELEMENTS.indexOf(to)), long = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / long, uy = (y2 - y1) / long;
    const sx = x1 + ux * (size(from) + 4), sy = y1 + uy * (size(from) + 4), ex = x2 - ux * (size(to) + 6), ey = y2 - uy * (size(to) + 6);
    drawing.append(svg('path', { class: cls, d: `M${sx.toFixed(1)} ${sy.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}m${(-ux * 9 - uy * 5).toFixed(1)} ${(-uy * 9 + ux * 5).toFixed(1)}l${(ux * 9 + uy * 5).toFixed(1)} ${(uy * 9 - ux * 5).toFixed(1)}l${(-ux * 9 + uy * 5).toFixed(1)} ${(-uy * 9 - ux * 5).toFixed(1)}` }));
  };
  for (const element of ELEMENTS) { arrow(element, controls(element), 'holds'); arrow(element, generates(element), 'feeds'); }
  ELEMENTS.forEach((element, i) => {
    const [x, y] = spot(i);
    drawing.append(svg('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: size(element).toFixed(1), fill: COLOUR[element] }), svg('text', { x: x.toFixed(1), y: y.toFixed(1), 'font-size': (size(element) * .95).toFixed(0) }, ELEMENT_ART[element]));
  });
  return /** @type {HTMLElement} */ (/** @type {unknown} */ (drawing));
}
