// The pages for adults that speak of the coin, the DAO, the community or the NFT books ask for the birth year before they open, like the leaderboard and the gallery.
// The answer opens this one page view. It is never stored or sent, and leaving the page closes the door again.
// Without scripts the page stays open to read (age-door-open.css).
import { preferredLanguages } from './boot.js';
import { LANGUAGES, RTL_LANGUAGES } from './config.js';
import { addressLanguage } from './flags.js';
import { ageDestination } from './gate.js';
import { BARS, DRAWN, sketch } from './scenes.js';
import { baseLanguage, language, loadLanguage, plain, setLanguage } from './speak.js';

/** @template {HTMLElement} T @param {string} name @param {{ new (): T }} kind */
function part(name, kind) {
  const found = document.querySelector('#age-door [data-door="' + name + '"]');
  if (!(found instanceof kind)) throw new Error('Missing age question: ' + name);
  return found;
}
const door = /** @type {HTMLElement} */ (document.getElementById('age-door'));
const next = part('next', HTMLButtonElement), year = part('year', HTMLInputElement);
const error = part('error', HTMLElement), birthday = part('birthday', HTMLElement);
const boxes = part('boxes', HTMLElement);
const rest = [...document.body.children].filter((child) => child !== door);

// The same cake and the same four squares as the game's own question: the field lies over them, and each digit lights bars.
part('cake', HTMLElement).innerHTML = sketch('cake');
boxes.innerHTML = ('<span class="door-box">' + BARS.map((bar) => `<i class="on-${bar}"></i>`).join('') + '</span>').repeat(4);
function paint() {
  const digits = year.value.replace(/\D/g, '').slice(0, 4);
  if (digits !== year.value) year.value = digits;
  [...boxes.children].forEach((box, i) => {
    box.classList.toggle('now', i === Math.min(digits.length, 3));
    box.classList.toggle('filled', i < digits.length);
    [...box.children].forEach((bar, k) => bar.classList.toggle('on', (DRAWN[digits[i]] ?? '').includes(BARS[k])));
  });
}

// Pages that open more than reading (a wallet, a session, the pool) wait for the same answer instead of asking again:
// adultVisit(adultAnswer, …) in gate.js. It passes on the visitor's own click or key, also when the page's script is ready later.
/** @type {Event | null} */
let answered = null;
/** @type {((event: Event) => void)[]} */
const waiting = [];
export const adultAnswer = {
  /** @param {'click'} _type @param {(event: Event) => void} listener */
  addEventListener(_type, listener) {
    waiting.push(listener);
    queueMicrotask(() => { if (answered) listener(answered); });
  },
};

/** @param {boolean} open */
function set(open) {
  if (!open) answered = null;
  document.body.toggleAttribute('data-year-told', open);
  for (const child of rest) child.toggleAttribute('inert', !open);
  year.value = '';
  paint();
  for (const choice of birthday.querySelectorAll('input')) choice.checked = false;
  year.removeAttribute('aria-invalid');
  error.hidden = birthday.hidden = true;
}
function told() {
  const picked = birthday.hidden ? null : birthday.querySelector('input:checked');
  const now = new Date().getFullYear(), born = Number(year.value);
  if (!/^\d{4}$/.test(year.value) || born < now - 120 || born > now) return 'wrong';
  return ageDestination(born, picked instanceof HTMLInputElement ? picked.value : null);
}

/** Only the visitor's own click or key answers, never a script. @param {Event} event */
function answer(event) {
  if (!event.isTrusted) return;
  const says = told();
  error.hidden = says !== 'wrong';
  year.setAttribute('aria-invalid', String(says === 'wrong'));
  if (says === 'wrong') { year.focus(); return; }
  if (says === 'ask-birthday') {
    birthday.hidden = false;
    birthday.querySelector('input')?.focus();
    return;
  }
  // The game's own page for the young shows the doors to the garden and the workshop.
  if (says !== 'ok') { location.replace('./#pip'); return; }
  set(true);
  // A screen of a long page (page-views.js) starts at its own link in the row.
  const aimed = location.hash.length > 1 && ([...document.querySelectorAll('nav[data-views] a[aria-current]')].find((link) =>
    link.getAttribute('href') === location.hash && !link.closest('[hidden]') && '#' + link.closest('[data-views-of]')?.id !== location.hash) ?? document.getElementById(location.hash.slice(1)));
  if (aimed) aimed.scrollIntoView();
  // The keyboard goes on from the place a link aimed at, or from the page's title.
  for (const place of [aimed, document.querySelector('main h1')]) {
    if (!(place instanceof HTMLElement) || place === document.body) continue;
    if (place.tabIndex < 0) { place.tabIndex = -1; place.dataset.yearFocus = ''; }
    place.focus({ preventScroll: true });
    if (document.activeElement === place) break; // a hidden place takes no focus
  }
  answered = event;
  for (const listener of waiting) listener(event);
}
next.addEventListener('click', answer);
door.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return;
  event.preventDefault(); // or the same press would also reach the button that takes the focus on the page behind
  answer(event);
});
year.addEventListener('input', () => { paint(); year.removeAttribute('aria-invalid'); error.hidden = birthday.hidden = true; });
year.enterKeyHint = 'go';
// Also on the way into the browser's back/forward cache: the next person is asked again.
addEventListener('pagehide', () => set(false));

set(false);
year.focus({ preventScroll: true });
// The language the page's address asks for, or the browser's. A page such as books.js speaks its own language with the same
// module, so the page's choice is put back as soon as the question has its words.
const asked = new URLSearchParams(location.search).get('lang') ?? '';
const chosen = Object.hasOwn(LANGUAGES, asked) ? asked : addressLanguage() || preferredLanguages(navigator.languages, navigator.language)[0];
door.dir = RTL_LANGUAGES.includes(chosen) ? 'rtl' : 'ltr'; // at once, so nothing changes sides when the words arrive
await loadLanguage(chosen).catch(() => false);
const before = language();
setLanguage(chosen);
door.lang = baseLanguage();
door.dir = RTL_LANGUAGES.includes(baseLanguage()) ? 'rtl' : 'ltr';
for (const words of door.querySelectorAll('[data-say]')) words.textContent = plain(words.textContent?.trim() || '');
setLanguage(before);
