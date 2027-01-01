// The pilot's own rocket: one of five colours and one of five flags, or none, chosen on Mars before take-off. The same
// rocket stands on the pad, flies between the meteors, lies in the snow and waits in the goodbye picture. The choice is
// two small numbers. It is kept with a passport on the device (passport-store.js) and otherwise only while this page is open.
import { keptRocket, rocketKept } from './passport-store.js';

/** Main colour, shade and light. The first is the Nikola Tesla as she was built. */
export const PAINTS = Object.freeze([
  { name: 'Red', colours: ['#FD6455', '#CC3F56', '#FFBD89'] }, { name: 'Orange', colours: ['#FF9A3D', '#D9662B', '#FFE0A3'] },
  { name: 'Green', colours: ['#4CC38A', '#23856A', '#C4F5C9'] }, { name: 'Blue', colours: ['#4C9BF5', '#2C63C7', '#BFE4FF'] },
  { name: 'Purple', colours: ['#A06BE8', '#6B3FB8', '#E3CCFF'] },
]);
/** Seven by five squares each. */
export const FLAGS = Object.freeze([
  { name: 'No flag', rows: /** @type {string[]} */ ([]) },
  { name: 'Star', rows: ['...o...', '.ooooo.', '..ooo..', '..o.o..', '.......'] },
  { name: 'Heart', rows: ['.oo.oo.', '.ooooo.', '..ooo..', '...o...', '.......'] },
  { name: 'Crown', rows: ['.o.o.o.', '.ooooo.', '.ooooo.', '.ooooo.', '.......'] },
  { name: 'Glider', rows: ['.......', '...o...', '....o..', '..ooo..', '.......'] },
  { name: 'Sun', rows: ['.o.o.o.', '..ooo..', '.ooooo.', '..ooo..', '.o.o.o.'] },
]);

/** @type {[number, number]} */
let now = keptRocket();
export const rocketNow = () => now;
/** @param {number} paint @param {number} flag */
export function paintRocket(paint, flag) {
  if (!PAINTS[paint] || !FLAGS[flag]) return;
  now = [paint, flag];
  rocketKept(now);
  wearPaint();
}
/** A passport made on this visit takes the rocket along; another pilot brings their own. */
export function rocketChanged() {
  const kept = keptRocket();
  if (kept[0] || kept[1]) now = kept; else rocketKept(now);
  wearPaint();
}

/** The flag's cloth, 28 by 20, from its top left corner. @param {number} flag */
export function flagCloth(flag) {
  const { rows } = FLAGS[flag];
  if (!rows.length) return '';
  const cells = rows.flatMap((row, y) => [...row].map((one, x) => one === 'o' ? `M${x * 4} ${y * 4}h4v4h-4z` : '')).join('');
  return `<path fill="#FFF6E6" d="M-2-2h32v24H-2z"/><path fill="${PAINTS[now[0]].colours[1]}" d="${cells}"/>`;
}
/** The flag on its mast beside the window, on the side away from Pip, in the rocket's own measures (flight.svg). In the round the rocket lies
 * on its side: there the mast stands up and the cloth turns back, so that its sign stands upright. @param {boolean} [lying] */
export function rocketFlag(lying = false) {
  const cloth = flagCloth(now[1]);
  if (!cloth) return '';
  const mast = (/** @type {string} */ d) => `<path d="${d}" stroke="#111C3D" stroke-width="5" stroke-linecap="round"/>`;
  return lying ? `${mast('M30 62H-8')}<g transform="translate(-4 96) rotate(-90)">${cloth}</g>` : `${mast('M90 62H128')}<g transform="translate(96 67)">${cloth}</g>`;
}

/** Every rocket on the page takes the colours, and each place for a flag gets it. The colours are handed to flight.svg. */
export function wearPaint() {
  const [main, shade, light] = PAINTS[now[0]].colours, style = document.documentElement.style;
  for (const [name, value] of Object.entries({ '--rocket': main, '--rocket-shade': shade, '--rocket-light': light })) {
    if (now[0]) style.setProperty(name, value); else style.removeProperty(name);
  }
  for (const place of document.querySelectorAll('[data-rocket-flag]')) place.innerHTML = rocketFlag(place.getAttribute('data-rocket-flag') === 'lying');
}
/** A drawing in squares with the red of the Nikola Tesla in the pilot's colour. @param {string} drawing */
export const inPaint = (drawing) => now[0] ? drawing.replaceAll(/#ff6b6b/gi, PAINTS[now[0]].colours[0]).replaceAll(/#b93a5c/gi, PAINTS[now[0]].colours[1]) : drawing;

/** The last thing to do in the workshop: a colour, a flag, and off. Both can be left as they are.
 * @param {{ colours: HTMLElement, flags: HTMLElement }} places */
export function paintShop({ colours, flags }) {
  /** @param {HTMLElement} row @param {number} index @param {{ name: string }[]} all @param {(i: number) => void} pick @param {(i: number) => string} look */
  const fill = (row, index, all, pick, look) => row.replaceChildren(...all.map(({ name }, i) => {
    const one = document.createElement('button');
    one.type = 'button';
    one.setAttribute('aria-label', name);
    one.setAttribute('aria-pressed', String(i === now[index]));
    one.innerHTML = look(i);
    one.addEventListener('click', () => { pick(i); [...row.children].forEach((other, at) => other.setAttribute('aria-pressed', String(at === i))); });
    return one;
  }));
  const cloths = () => fill(flags, 1, [...FLAGS], (i) => paintRocket(now[0], i), (i) => i ? `<svg viewBox="-4 -4 36 28" aria-hidden="true">${flagCloth(i)}</svg>` : '<svg viewBox="-4 -4 36 28" aria-hidden="true"><path stroke="currentColor" stroke-width="3" stroke-linecap="round" d="M6 2l16 16M22 2L6 18"/></svg>');
  fill(colours, 0, [...PAINTS], (i) => { paintRocket(i, now[1]); cloths(); }, (i) => `<i style="background:${PAINTS[i].colours[0]}"></i>`);
  cloths();
}
