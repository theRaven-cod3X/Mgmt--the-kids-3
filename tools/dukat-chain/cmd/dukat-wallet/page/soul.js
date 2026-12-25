// The soul animal of a player: the animal of the Chinese zodiac in whose year somebody was born. The game asks for the
// birth date once, on this computer. It works out the animal and whether the player is 18 or older, and then forgets the
// date: only the animal is kept, in this browser. It is in no code for friends. Who plays as the animal wears its costume,
// and its gift counts in every year of the city (guests.js). What somebody types here is their own word and not checked.
import { ANIMALS, RACE, playAs } from './guests.js';
import { ZODIAC } from './zodiac.js';
import { figure } from './city-draw.js';

const SAVE = 'dukat-soul', FROM = 1910, ADULT = 18;
/** The first day of each Chinese year from 1910 to 2030, as days after 20 January. The dates are those of the calendar in Unicode's ICU. */
const NEW_YEARS = 'lath6pe3mcvj8rg4od3lash6pf4mbuj7qg5od2l9sh7pf4nbtj8qg5od1kash7qe3mbti8rg5odvk9sh7qf3lbui8rg4nc2k9ti6pe3lbuj8rg5nc2l9si6od';
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** If there is such a day, after 1910 and not after `now`. */
export function real(y, m, d, now = new Date()) {
  if (![y, m, d].every(Number.isInteger) || y <= FROM) return false;
  const t = new Date(y, m - 1, d); return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d && t <= now;
}
/** The animal of a birth date. The Chinese year begins between 21 January and 20 February, so before that it is still the year before. */
export function animalOf(y, m, d) {
  const days = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 20)) / 864e5), year = days < parseInt(NEW_YEARS[y - FROM] ?? 'f', 36) ? y - 1 : y;
  return RACE[(year - 4) % 12];
}
export const adult = (y, m, d, now = new Date()) => now >= new Date(y + ADULT, m - 1, d);
/** What is kept: `animal`, or null for a player without one, and `plays`, if the player goes about as it. */
export function readSoul(text) {
  try { const s = JSON.parse(text); if (s && (s.animal === null || RACE.includes(s.animal))) return { animal: s.animal, plays: Boolean(s.animal) && s.plays === true }; } catch { /* then the game asks */ }
  return null;
}
export let soul = null;
try { soul = readSoul(localStorage.getItem(SAVE)); } catch { /* then it asks each time */ }
/** The animal as which the player goes about now, or undefined. */
export const costumed = () => (soul?.plays ? soul.animal : undefined);
playAs(costumed());
const heard = [];
/** `does` is called after every change. */
export const whenSoul = (does) => heard.push(does);
export function keepSoul(next) {
  soul = next; playAs(costumed());
  try { localStorage.setItem(SAVE, JSON.stringify(soul)); } catch { /* until the page is closed */ }
  for (const does of heard) does();
}

const el = (tag, props, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside); return e; };
const low = (s) => s[0].toLowerCase() + s.slice(1);
const portrait = (animal) => { const c = el('canvas', { width: 240, height: 180, className: 'soul' }); c.setAttribute('aria-hidden', 'true'); figure(c, ZODIAC[animal](), 0); return c; };
const button = (text, does, go) => { const b = el('button', { type: 'button', textContent: text, className: go ? 'go' : '' }); b.addEventListener('click', does); return b; };
/** Asks for the birth date, in a box that stays until there is an answer. `done` is called with it closed. */
export function askSoul(done = () => {}, again = false) {
  const box = el('dialog', { id: 'soul-box' }), title = el('h2', { id: 'soul-title', tabIndex: -1, textContent: 'When were you born?' }), inside = el('div', { className: 'sheet' });
  box.setAttribute('aria-labelledby', 'soul-title'); box.append(inside);
  const close = () => { box.close(); box.remove(); done(); };
  box.addEventListener('cancel', (e) => { if (!again) e.preventDefault(); }); box.addEventListener('close', () => { if (box.isConnected && again) { box.remove(); done(); } });
  const pick = (name, options) => { const s = el('select', { id: `soul-${low(name)}` }, el('option', { value: '', textContent: name }), ...options.map(([value, textContent]) => el('option', { value, textContent }))); return el('label', {}, el('span', { textContent: name }), s); };
  const year = new Date().getFullYear(), no = el('p', { id: 'soul-no', className: 'warn' }); no.setAttribute('role', 'alert');
  const show = (...parts) => { inside.replaceChildren(title, ...parts); box.scrollTop = 0; title.focus({ preventScroll: true }); };
  function answer() {
    const [d, m, y] = ['day', 'month', 'year'].map((k) => Number(document.getElementById(`soul-${k}`).value));
    if (!real(y, m, d)) { no.textContent = 'Please choose a day, a month and a year that fit together.'; return; }
    if (!adult(y, m, d)) { again = false; title.textContent = 'This game is for adults'; show(el('p', { textContent: 'You can play it when you are 18. Your birth date was not saved.' })); return; }
    const animal = animalOf(y, m, d), a = ANIMALS[animal], go = (plays) => { keepSoul({ animal, plays }); close(); };
    title.textContent = `Your soul animal is the ${low(a.name)}`;
    show(portrait(animal), el('p', { textContent: `${a.is}.` }), el('p', { textContent: `Play as the ${low(a.name)}, and your figure wears its costume. In your city its gift then counts in every year: ${low(a.gives)}` }),
      el('p', { className: 'quiet small', textContent: 'All twelve are meant to be equally strong. You can change it at any time under “Your figure”. Your birth date is already forgotten, and only the animal stays, in this browser.' }),
      el('div', { className: 'acts' }, button(`Play as the ${low(a.name)}`, () => go(true), true), button('Play without a costume', () => go(false))));
  }
  show(el('p', { textContent: 'Your birth date shows which animal of the Chinese zodiac is yours, and that you are 18 or older. This game is for adults.' }),
    el('div', { className: 'born' }, pick('Day', Array.from({ length: 31 }, (_, i) => [i + 1, i + 1])), pick('Month', MONTHS.map((name, i) => [i + 1, name])), pick('Year', Array.from({ length: year - FROM }, (_, i) => [year - i, year - i]))), no,
    el('p', { className: 'quiet small', textContent: 'The date stays on this device and is not saved.' }),
    el('div', { className: 'acts' }, button('Show my animal', answer, true), again ? button('Back', close) : button('I am 18 or older, go on without an animal', () => { keepSoul({ animal: null, plays: false }); close(); })));
  document.body.append(box); box.showModal(); title.focus({ preventScroll: true });
}
/** The part about the soul animal in the box of the figure. */
export function soulChoice() {
  const set = el('fieldset', { className: 'mine' });
  const paint = () => {
    const a = soul?.animal && ANIMALS[soul.animal], had = set.contains(document.activeElement);
    const plays = a && button(soul.plays ? `You play as the ${low(a.name)}` : `Play as the ${low(a.name)}`, () => { keepSoul({ ...soul, plays: !soul.plays }); set.querySelector('button').focus(); }); if (plays) plays.setAttribute('aria-pressed', String(soul.plays));
    set.replaceChildren(el('legend', { textContent: 'Your soul animal' }), ...(a ? [portrait(soul.animal), el('p', { textContent: `${a.name}. In your city, while you play as it: ${low(a.gives)}` }), plays] : [el('p', { textContent: 'Your birth date shows which of the twelve animals is yours.' })]),
      button(a ? 'Type the date again' : 'Find my animal', () => askSoul(() => set.querySelector('button:last-of-type')?.focus(), true)));
    if (had) set.querySelector('button')?.focus();
  };
  paint(); whenSoul(paint); return set;
}
