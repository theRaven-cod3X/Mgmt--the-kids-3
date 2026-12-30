// The pilot's pattern: rings like a fingerprint's, drawn from what a pilot chose, drew and collected in the game.
// It is a picture and not a way to recognise anyone. It reads nothing from the device, the browser or the body, and
// nothing of it is kept or sent: the same passport draws the same pattern again.
// It leaves out the age group, the animal, the element, the language and the name, so that it hints at no birth year.
// It shows the pilot's own badge, and a drawing can spell a name: like the badge, it belongs behind the PIN only.
import { COVERS, HIDDEN, STAMPS, WEARS, markCells } from './passport-core.js';

/** What the pattern is made of. Anything missing counts as not chosen yet.
 * @typedef {Partial<Pick<import('./passport-core.js').Passport, 'cover' | 'wear' | 'mark' | 'stamps' | 'found' | 'met'>>} Choices */
/** @typedef {{ cover: string, rings: { d: string, bold: boolean }[][], dots: { kind: 'stamp' | 'animal' | 'star', x: number, y: number }[] }} Pattern */

const SIDES = 8, STEPS = 6;
const at = (/** @type {number} */ far, /** @type {number} */ turn) => [Math.round(Math.sin(turn) * far * 10) / 10, Math.round(-Math.cos(turn) * far * 10) / 10];

/** The pattern as numbers, around 0 0 and within 100 of it.
 * The badge's eight rows are the eight rings, the first row outside; its eight columns go round like a clock, each ring
 * starting a little further on so that the gaps swirl, and a
 * cell that is on makes its piece of the ring bold. What the animal wears bends the rings. The stamps stand around
 * them, the animals met just inside the stamps, the hidden stars in the middle, and the cover gives the colour.
 * @param {Choices} choices @returns {Pattern} */
export function patternOf({ cover = 'blue', wear = 'none', mark = '', stamps = [], found = [], met = [] }) {
  const cells = markCells(mark), bends = Math.max(0, WEARS.indexOf(wear)) + 2;
  const rings = Array.from({ length: SIDES }, (_, row) => Array.from({ length: SIDES }, (_, column) => {
    const points = Array.from({ length: STEPS + 1 }, (_, step) => {
      const turn = (column + row * .37 + .06 + step / STEPS * .88) / SIDES * Math.PI * 2;
      return at((70 - row * 7) * (1 + .07 * Math.sin(bends * turn + row * .35)), turn).join(' ');
    });
    return { d: 'M' + points.join('L'), bold: cells[row * SIDES + column] };
  }));
  /** @type {Pattern['dots']} */
  const dots = [];
  /** @param {'stamp' | 'animal' | 'star'} kind @param {number} far @param {boolean[]} got */
  const around = (kind, far, got) => got.forEach((on, i) => { if (on) { const [x, y] = at(far, i / got.length * Math.PI * 2); dots.push({ kind, x, y }); } });
  around('star', 8, HIDDEN.map((page) => found.includes(page)));
  around('animal', 83, Array.from({ length: 12 }, (_, animal) => met.includes(animal)));
  around('stamp', 94, STAMPS.map((stamp) => stamps.includes(stamp)));
  return { cover: COVERS.includes(cover) ? cover : 'blue', rings, dots };
}

/** The pattern as a picture. With `grow` its rings appear one after another, unless the visitor asked for less motion.
 * @param {Choices} choices @param {{ grow?: boolean }} [how] @returns {SVGSVGElement} */
export function pilotPattern(choices, { grow = false } = {}) {
  const ns = 'http://www.w3.org/2000/svg', { cover, rings, dots } = patternOf(choices);
  const picture = document.createElementNS(ns, 'svg');
  picture.setAttribute('class', grow ? 'pp-pattern grow' : 'pp-pattern');
  picture.setAttribute('viewBox', '-104 -104 208 208');
  picture.setAttribute('aria-hidden', 'true'); // the heading and the words beside it say what it is
  picture.dataset.cover = cover;
  /** @param {number} turn */
  const layer = (turn) => { const one = document.createElementNS(ns, 'g'); one.style.setProperty('--turn', String(turn)); picture.append(one); return one; };
  const middle = layer(0);
  [...rings].reverse().forEach((ring, i) => {
    const group = layer(i + 1);
    for (const { d, bold } of ring) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      if (bold) path.setAttribute('class', 'bold');
      group.append(path);
    }
  });
  const outside = layer(rings.length + 1);
  for (const { kind, x, y } of dots) {
    const dot = document.createElementNS(ns, 'circle');
    dot.setAttribute('class', `pp-dot-${kind}`);
    dot.setAttribute('cx', String(x));
    dot.setAttribute('cy', String(y));
    dot.setAttribute('r', kind === 'stamp' ? '4.5' : '3');
    (kind === 'star' ? middle : outside).append(dot);
  }
  return picture;
}
