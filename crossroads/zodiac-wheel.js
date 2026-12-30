// The big wheel of Pip's passport (passport-steps.js): the five elements behind, the twelve animals in front, and a
// round place in the middle for the pilot's age. The page works out where it stops (fromAge in passport-core.js); the
// wheel only turns there. It keeps nothing, sends nothing and knows no age.
import { ELEMENTS } from './passport-core.js';
import { ANIMAL_ART } from './passport-badges.js';
import { SCALE, calm, make, tone } from './tour-kit.js';

export const ELEMENT_ART = Object.freeze(/** @type {Record<import('./passport-core.js').Element, string>} */ ({ wood: '🌳', fire: '🔥', earth: '⛰️', metal: '🔔', water: '💧' }));
// Set here and not in the stylesheet: the cream and the Christmas look must not turn water into another wood.
const COLOUR = { wood: '#4FA86B', fire: '#E2664A', earth: '#C99A45', metal: '#A9B4C6', water: '#4C93D6' };
const ns = 'http://www.w3.org/2000/svg', SPIN = 3400;
/** @param {string} tag @param {Record<string, string | number>} attrs @param {string} [text] */
function svg(tag, attrs, text = '') {
  const one = document.createElementNS(ns, tag);
  for (const [name, value] of Object.entries(attrs)) one.setAttribute(name, String(value));
  if (text) one.textContent = text;
  return one;
}
/** A point on a circle; 0 is the top and the wheel counts clockwise. @param {number} turn in degrees @param {number} far */
const at = (turn, far) => { const a = (turn - 90) * Math.PI / 180; return `${(Math.cos(a) * far).toFixed(1)} ${(Math.sin(a) * far).toFixed(1)}`; };
/** One slice of a ring. @param {number} middle @param {number} wide in degrees @param {number} near @param {number} far */
const slice = (middle, wide, near, far) => `M${at(middle - wide / 2, near)}L${at(middle - wide / 2, far)}A${far} ${far} 0 0 1 ${at(middle + wide / 2, far)}L${at(middle + wide / 2, near)}A${near} ${near} 0 0 0 ${at(middle - wide / 2, near)}Z`;

/** @returns {{ el: HTMLElement, hub: HTMLElement, stop: (animal: number, element: import('./passport-core.js').Element, spin?: boolean) => Promise<void> }}
 *   hub: the round place in the middle. stop: turn until this animal is at the pointer, with its element behind it;
 *   half a number (3.5) stops between two animals. */
export function zodiacWheel() {
  const el = make('div', 'pass-wheel'), hub = make('div', 'pass-hub'), drawing = svg('svg', { viewBox: '-160 -168 320 332', 'aria-hidden': 'true' });
  const back = svg('g', { class: 'pass-elements' }), front = svg('g', { class: 'pass-animals' });
  ELEMENTS.forEach((element, i) => back.append(svg('path', { d: slice(i * 72, 72, 40, 154), fill: COLOUR[element] }), svg('text', { transform: `rotate(${i * 72}) translate(0 -138)` }, ELEMENT_ART[element]),
    svg('text', { transform: `rotate(${i * 72 + 24}) translate(0 -138)`, class: 'small' }, ELEMENT_ART[element]), svg('text', { transform: `rotate(${i * 72 - 24}) translate(0 -138)`, class: 'small' }, ELEMENT_ART[element])));
  ANIMAL_ART.forEach((animal, i) => front.append(svg('path', { d: slice(i * 30, 30, 68, 122) }), svg('text', { transform: `rotate(${i * 30}) translate(0 -96)` }, animal)));
  drawing.append(back, front, svg('path', { class: 'pass-pointer', d: 'M-13 -166H13L0 -138Z' }));
  el.append(drawing, hub);
  let turned = 0, behind = 0;
  /** The turn that brings a place to the top, on from where the wheel is. @param {number} now @param {number} place in degrees @param {number} rounds */
  const onward = (now, place, rounds) => { const rest = (((-place - now) % 360) + 360) % 360; return now + (rounds ? rounds * 360 + rest : rest > 180 ? rest - 360 : rest); };
  return {
    el, hub,
    async stop(animal, element, spin = true) {
      const still = calm.matches || document.body.classList.contains('vn-larger'), time = still ? 0 : spin ? SPIN : 500;
      turned = onward(turned, animal * 30, still || !spin ? 0 : 4);
      behind = still || !spin ? onward(behind, ELEMENTS.indexOf(element) * 72, 0) : onward(behind, ELEMENTS.indexOf(element) * 72, 1) - 1080; // the elements turn the other way
      for (const [ring, turn] of /** @type {const} */ ([[front, turned], [back, behind]])) {
        /** @type {SVGElement} */ (ring).style.transition = time ? `transform ${time}ms cubic-bezier(.12, .72, .18, 1)` : 'none';
        /** @type {SVGElement} */ (ring).style.transform = `rotate(${turn}deg)`;
      }
      // A click for each animal that passes, slower and slower.
      if (time === SPIN) for (let i = 0; i < 22; i++) setTimeout(() => { if (el.isConnected) tone(SCALE[i % 3], .05, .05); }, 2900 * (i / 22) ** 2);
      if (time) await new Promise((done) => setTimeout(done, time + 80));
    },
  };
}
