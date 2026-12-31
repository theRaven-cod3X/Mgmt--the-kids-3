// Pip's door, on the first screen of malign.io (crossroads.js): the visitor can answer "How are you?" with one of four
// kinds of weather, and the sky over Mars changes to match; and can knock on the door, and Pip knocks the same back.
// The weather is a feeling, so it is never kept, not even until the next page. The knock is eight beats on or off (knock.js), kept
// with a passport (passport-store.js) and otherwise only while this page is open. Neither is asked for, and Play waits for neither.
import { WEATHERS, nameOf } from './door-words.js';
import { BEAT, BEATS, beatOf, has, playKnock, rap } from './knock.js';
import { keptKnock, knockKept } from './passport-store.js';

const cloud = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ size, colour = '#F4F6FF') =>
  `<path transform="translate(${x} ${y}) scale(${size})" fill="${colour}" d="M-34 14Q-48 14-48 2T-34-10Q-32-28-12-28Q2-28 8-18Q14-23 23-20Q33-17 33-7Q48-7 48 4T34 14Z"/>`;
const SUN = '<path stroke="#FFCE63" stroke-width="6" d="M0-35V-45M0 35V45M-35 0H-45M35 0H45M-25-25l-7-7M25 25l7 7M-25 25l-7 7M25-25l7-7"/><circle r="26" fill="#FFCE63"/>';
const GLINT = 'M0-12Q1-1 10 0Q1 1 0 12Q-1 1-10 0Q-1-1 0-12';
/** @type {Record<import('./door-words.js').Weather, string>} */
const ICONS = {
  sun: `<g transform="scale(.8)">${SUN}</g>`,
  cloud: cloud(0, 6, .8),
  rain: `${cloud(0, -5, .72, '#C9D6F5')}<path stroke="#6FD0FF" stroke-width="6" d="M-18 17l-5 14M2 17l-5 14M22 17l-5 14"/>`,
  stars: `<path fill="#FFE9A7" d="${GLINT}" transform="translate(-9 5) scale(2.3)"/><path fill="#CCE4FF" d="${GLINT}" transform="translate(23-20) scale(1.2)"/>`,
};
const DOOR = '<path fill="#4A3B86" stroke="#FFF6D6" stroke-width="4" d="M-22 34V-8a22 22 0 0 1 44 0V34Z"/><circle cx="11" cy="8" r="4" fill="#FFDC88"/><path stroke="#FFCE63" stroke-width="5" d="M-33-12l-9-5M-34 4h-10M33-12l9-5M34 4h10"/>';
const icon = (/** @type {string} */ inside) => `<svg viewBox="-48 -44 96 88" aria-hidden="true" focusable="false" fill="none" stroke-linecap="round">${inside}</svg>`;
/** Behind and before the house, in its own measures. @type {Record<import('./door-words.js').Weather, [string, string]>} */
const SKIES = {
  sun: [`<g class="w-sun" transform="translate(-62 -118) scale(1.15)">${SUN}</g>`, ''],
  cloud: ['', `<g class="w-drift">${cloud(-104, -166, .9)}${cloud(38, -150, 1.05, '#DDE5FA')}</g>`],
  rain: ['', `${cloud(-104, -178, 1, '#AEBCE0')}${cloud(26, -166, 1.15, '#8FA0CC')}<path class="w-rain" stroke="#8FDBFF" stroke-width="3.4" stroke-dasharray="11 25" d="M-34-146l-14 86M-8-140l-7 40M20-140l-6 32M50-142l-8 58M78-146l-20 158M100-146l-22 158"/>
    <path stroke="#101D3F" stroke-width="4" d="M-82-122V-44q0 9-9 9"/><path fill="#FF6B7A" stroke="#101D3F" stroke-width="4" stroke-linejoin="round" d="M-160-118Q-156-166-119-166T-78-118Q-88-128-98-118Q-108-128-119-118Q-130-128-140-118Q-150-128-160-118Z"/>`],
  stars: ['', `<g class="w-shine">${[[-178, -120, 1.3], [-150, -176, .9], [-92, -160, 1.6], [-30, -188, 1.1], [16, -146, .8], [82, -170, 1.5], [128, -118, 1]].map(([x, y, size], i) => `<path fill="${i % 2 ? '#CCE4FF' : '#FFE9A7'}" d="${GLINT}" transform="translate(${x} ${y}) scale(${size})"/>`).join('')}</g><path class="w-comet" stroke="#FFF6D6" stroke-width="3.5" d="M60-214l-46 24"/>`],
};
const NS = 'http://www.w3.org/2000/svg';
/** @param {string} id @param {string} inside */
function layer(id, inside) {
  document.getElementById(id)?.remove();
  const one = document.createElementNS(NS, 'g');
  one.id = id;
  one.setAttribute('fill', 'none');
  one.setAttribute('stroke', 'none');
  one.innerHTML = inside;
  return one;
}

/** Puts the four kinds of weather and the door into `row`.
 * @param {{ row: HTMLElement, language: string, still: () => boolean, say: (what: import('./door-words.js').Weather | 'knock' | null) => void }} door
 * say: Pip has an answer, or none any more
 * @returns {{ speak: (code: string) => void, close: () => void }} speak: the names in another language */
export function pipDoor({ row, language, still, say }) {
  const house = /** @type {SVGGElement} */ (/** @type {unknown} */ (document.getElementById('house'))), body = document.body;
  const back = layer('weather-back', ''), front = layer('weather-front', ''), lamps = layer('knock-lamps', Array.from({ length: BEATS }, (_, i) => `<path d="M${i * 14 - 54.5} ${-66 + Math.abs(i - 3.5) * 1.6}h11v11h-11z"/>`).join(''));
  house.prepend(back);
  house.append(front, lamps);
  let begun = 0, knock = keptKnock(), first = 0, stop = () => {}, timer = 0;
  /** @param {number} beats @param {number} [now] */
  const light = (beats, now = -1) => [...lamps.children].forEach((lamp, i) => { lamp.classList.toggle('on', has(beats, i)); lamp.classList.toggle('now', i === now); });

  /** @param {import('./door-words.js').Weather | null} weather */
  function sky(weather) {
    const [behind, before] = weather ? SKIES[weather] : ['', ''];
    back.innerHTML = behind;
    front.innerHTML = before;
    if (weather) body.dataset.weather = weather; else delete body.dataset.weather;
    for (const one of answers) one.setAttribute('aria-pressed', String(one.dataset.weather === weather));
  }
  const button = (/** @type {string} */ inside) => { const one = document.createElement('button'); one.type = 'button'; one.innerHTML = icon(inside); return one; };
  const answers = WEATHERS.map((weather) => {
    const one = button(ICONS[weather]);
    one.dataset.weather = weather;
    one.addEventListener('click', () => { const now = one.getAttribute('aria-pressed') === 'true' ? null : weather; sky(now); say(now); });
    return one;
  });

  function hop() {
    house.classList.remove('knocked');
    if (still()) return;
    void house.getBoundingClientRect();
    house.classList.add('knocked');
  }
  function heard() {
    knock = begun;
    begun = 0;
    knockKept(knock);
    say('knock');
    light(knock);
    timer = window.setTimeout(() => { stop = playKnock(knock, (beat) => { light(knock, beat); if (beat >= 0 && has(knock, beat)) hop(); }); }, 450);
  }
  function tap() {
    const now = performance.now();
    rap();
    hop();
    if (begun) { begun |= 1 << beatOf(now - first); light(begun, beatOf(now - first)); return; }
    stop();
    clearTimeout(timer);
    begun = 1;
    first = now;
    light(1, 0);
    const pass = (/** @type {number} */ beat) => { if (beat === BEATS) { heard(); return; } light(begun, beat); timer = window.setTimeout(pass, BEAT, beat + 1); };
    timer = window.setTimeout(pass, BEAT, 1);
  }
  const door = button(DOOR);
  door.className = 'door-knock';
  door.addEventListener('click', tap);
  house.onclick = tap;
  row.replaceChildren(...answers, door);
  sky(null);
  light(knock);
  // Pip remembers the knock: he shows it once, in silence, because nobody has tapped yet.
  if (knock && !still()) timer = window.setTimeout(() => { stop = playKnock(knock, (beat) => light(knock, beat), false); }, 1500);

  /** @param {string} code */
  function speak(code) {
    for (const one of [...answers, door]) { const name = nameOf(code, /** @type {import('./door-words.js').Weather} */ (one.dataset.weather) || 'knock'); one.setAttribute('aria-label', name); one.title = name; one.lang = code; }
  }
  speak(language);
  return { speak, close: () => { stop(); clearTimeout(timer); begun = 0; house.onclick = null; } };
}
