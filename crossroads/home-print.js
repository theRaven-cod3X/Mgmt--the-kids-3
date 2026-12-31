// The family's home print: one house with a ring for each pilot who keeps a passport on this device. "A home is a family's
// fingerprint" (the project's first brief), and like the pilot's own pattern it is a picture that recognises nobody.
// It is seen without a PIN, so it is made only of what Pip's first screen and the passport menu show without one: the
// animal, what it wears and the knock, with the colour of the cover. No age group, element, stamp or drawn badge is in
// it, and it says nothing about who is older. The picture to save leaves out the animals too: an animal hints at a birth
// year, and a saved picture can go anywhere. Nothing is kept for it, nothing is sent.
import { WEARS, nameWords } from './passport-core.js';
import { INK } from './passport-pattern.js';
import { ANIMAL_ART } from './passport-badges.js';
import { figure } from './star-animal.js';
import { BEAT, has, playKnock } from './knock.js';
import { SCALE, cheer, make, tone } from './tour-kit.js';
import { savePicture } from './picture.js';

const LINES = 12, PIECES = 8, STEPS = 12, OUTSIDE = 92, APART = 6.4, MIDDLE = 14;
/** What a ring is made of. @typedef {Pick<import('./passport-core.js').Passport, 'cover' | 'wear' | 'knock'>} Ring */
/** @typedef {Ring & Pick<import('./passport-core.js').Passport, 'animal' | 'name'>} Pilot */
const at = (/** @type {number} */ far, /** @type {number} */ turn) => [Math.round(Math.sin(turn) * far * 10) / 10, Math.round(-Math.cos(turn) * far * 10) / 10];
const inkOf = (/** @type {Ring} */ { cover }) => INK[cover] || INK.blue;

/** The rings, the first pilot's outside. Twelve lines are shared by everybody, so that the print is whole for two and for
 * six. What the animal wears gives a ring its waves; each line has eight pieces, one for each beat of the knock.
 * @param {readonly Ring[]} pilots @returns {{ ink: string, middle: [number, number], pieces: { d: string, beat: number, wide: number }[] }[]} */
export function homeRings(pilots) {
  const share = pilots.map((_, i) => Math.floor(LINES / pilots.length) + (i < LINES % pilots.length ? 1 : 0));
  let line = 0;
  return pilots.map((pilot, i) => {
    const first = line, waves = 3 + 2 * Math.max(0, WEARS.indexOf(pilot.wear)), pieces = [];
    for (; line < first + share[i]; line++) {
      const far = OUTSIDE - line * APART;
      for (let beat = 0; beat < PIECES; beat++) {
        const points = Array.from({ length: STEPS + 1 }, (_, step) => {
          const turn = (beat + line * .29 + .06 + step / STEPS * .86) / PIECES * Math.PI * 2;
          return at(far + Math.min(1.8, far / 26) * Math.sin(waves * turn + i), turn).join(' ');
        });
        pieces.push({ d: 'M' + points.join('L'), beat, wide: has(pilot.knock, beat) ? Math.round((2 + far / 35) * 10) / 10 : 1.7 });
      }
    }
    const [x, y] = at(OUTSIDE - (first + (share[i] - 1) / 2) * APART, i * 2.4 + .6);
    return { ink: inkOf(pilot), middle: [x, y], pieces };
  });
}

const HEART = 'M-9-7h4v-2h3v2h4v-2h3v2h4v7h-2v3h-3v3h-3v3h-2v-3h-3v-3h-3v-3h-2z';
const HOUSE = `<path fill="#8FB4D6" stroke="#101D3F" stroke-width="5" d="M62-150h28v60h-28z"/><path fill="#FFF6E6" stroke="#101D3F" stroke-width="5" stroke-linejoin="round" d="M0-150L124-58V118H-124V-58Z"/>
  <path fill="none" stroke="#101D3F" stroke-width="23" stroke-linecap="round" stroke-linejoin="round" d="M-132-54L0-151L132-54"/><path fill="none" stroke="#D5516B" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" d="M-132-54L0-151L132-54"/>`;
/** The house and its rings, around 0 0. @param {readonly Ring[]} pilots @returns {string} */
const drawn = (pilots) => `${HOUSE}<g transform="translate(0 ${MIDDLE})" fill="none" stroke-linecap="round" stroke-linejoin="round">${homeRings(pilots).map(({ ink, pieces }, i) =>
  `<g class="hp-ring" stroke="${ink}" style="--turn:${i}">${pieces.map(({ d, beat, wide }) => `<path data-beat="${beat}" stroke-width="${wide}" style="--now:${(wide + 1.4).toFixed(1)}px" d="${d}"/>`).join('')}</g>`).join('')}<path class="hp-heart" fill="#ff5f7e" d="${HEART}"/></g>`;

/** The picture to save: the house at night. No name, no animal and no words. @param {readonly Ring[]} pilots @returns {string} */
export function homePicture(pilots) {
  const stars = [[-205, -190], [-170, -110], [-215, -30], [-150, -215], [-60, -205], [40, -215], [130, -195], [205, -170], [180, -90], [215, -20], [-190, 40], [190, 60]];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="-240 -240 480 480"><path fill="#131A45" d="M-240-240H240V240H-240z"/><path fill="#FFE9A7" d="${stars.map(([x, y], i) => `M${x} ${y}h${i % 3 + 3}v${i % 3 + 3}h-${i % 3 + 3}z`).join('')}"/>
    <path fill="#E2EAFC" d="M-240 150Q-120 128 0 146T240 142V240H-240z"/><g transform="translate(0 28) scale(1.18)">${drawn(pilots)}</g></svg>`;
}

/** The home print as a small game on the passport page: everybody taps their own animal, their ring lights up and gives
 * their knock back. Nobody is waited for, and nothing says who has not tapped.
 * @param {readonly Pilot[]} pilots @returns {HTMLElement[]} */
export function homePrint(pilots) {
  const frame = make('div', 'hp-house'), row = make('div', 'hp-pilots'), note = make('p', 'hp-note'), ns = 'http://www.w3.org/2000/svg';
  frame.innerHTML = `<svg viewBox="-146 -166 292 292" aria-hidden="true" focusable="false">${drawn(pilots)}</svg>`;
  note.setAttribute('role', 'status');
  const house = /** @type {SVGSVGElement} */ (frame.firstElementChild), rings = [...house.querySelectorAll('.hp-ring')], tapped = new Set();
  let stop = () => {};
  const signs = homeRings(pilots).map(({ ink, middle: [x, y] }, i) => {
    const { animal, wear } = pilots[i], sign = document.createElementNS(ns, 'g');
    sign.setAttribute('class', 'hp-sign');
    sign.setAttribute('transform', `translate(${x} ${y + MIDDLE})`);
    sign.innerHTML = `<g class="hp-hop"><circle r="13" fill="#FFF6E6" stroke="${ink}" stroke-width="2.4"/></g>`;
    const inside = /** @type {Element} */ (sign.firstElementChild);
    if (animal === null) inside.insertAdjacentHTML('beforeend', '<path fill="#8FB4D6" stroke="#101D3F" stroke-width="1.6" d="M-5-1a5 5 0 0 1 10 0"/><ellipse cy="1.5" rx="9.5" ry="3.6" fill="#FFCE63" stroke="#101D3F" stroke-width="1.6"/>');
    else { const one = figure(animal, wear, '#FFCE63'); one.setAttribute('transform', `translate(-8 ${wear === 'none' ? -6.6 : -4}) scale(${wear === 'none' ? .45 : .4})`); inside.append(one); }
    house.append(sign);
    return sign;
  });
  /** @param {number} i */
  function tap(i) {
    stop();
    for (const piece of house.querySelectorAll('.now')) piece.classList.remove('now');
    rings.forEach((ring, other) => ring.classList.toggle('lit', other === i));
    signs.forEach((sign, other) => sign.classList.toggle('lit', other === i));
    const { knock } = pilots[i], light = (/** @type {number} */ beat) => { for (const piece of rings[i].children) piece.classList.toggle('now', Number(/** @type {SVGElement} */ (piece).dataset.beat) === beat); };
    if (knock) stop = playKnock(knock, light);
    else tone(SCALE[i], .4);
    if (tapped.add(i).size < pilots.length || house.classList.contains('whole')) return;
    house.classList.add('whole');
    note.textContent = 'Everybody is home!';
    setTimeout(cheer, knock ? BEAT * PIECES : 300);
  }
  pilots.forEach((pilot, i) => {
    const one = make('button', 'hp-pilot'), sign = make('span', '', pilot.animal === null ? '🛸' : ANIMAL_ART[pilot.animal]), called = make('b', '', nameWords(pilot.name));
    sign.setAttribute('aria-hidden', 'true');
    called.translate = false;
    one.style.setProperty('--ink', inkOf(pilot));
    one.append(sign, called);
    one.addEventListener('click', () => tap(i));
    row.append(one);
  });
  const save = make('button', 'go', 'Save our picture');
  save.addEventListener('click', async () => { try { await savePicture(homePicture(pilots), 'pip-home.png'); } catch { note.textContent = 'Pip couldn’t make the picture. You can try again.'; } });
  return [frame, row, note, save, make('p', 'hp-small', 'The picture you save has no names and no animals.')];
}

// The passport page listens for this (passport.js); a test in Node has no page.
if (typeof document !== 'undefined') document.dispatchEvent(new CustomEvent('pip-home-print', { detail: homePrint }));
