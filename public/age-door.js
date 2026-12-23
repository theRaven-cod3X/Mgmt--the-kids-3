// The coin's pages are for adults: they ask for the birth year before they open, like the leaderboard and the gallery.
// The answer opens this one page view. It is never stored or sent, and leaving the page closes the door again.
// Without scripts the page stays open to read (age-door-open.css).
import { preferredLanguages } from './boot.js';
import { RTL_LANGUAGES } from './config.js';
import { addressLanguage } from './flags.js';
import { ageDestination } from './gate.js';
import { baseLanguage, loadLanguage, plain, setLanguage } from './speak.js';

/** @template {HTMLElement} T @param {string} name @param {{ new (): T }} kind */
function part(name, kind) {
  const found = document.querySelector('#age-door [data-door="' + name + '"]');
  if (!(found instanceof kind)) throw new Error('Missing age question: ' + name);
  return found;
}
const door = /** @type {HTMLElement} */ (document.getElementById('age-door'));
const next = part('next', HTMLButtonElement), year = part('year', HTMLInputElement);
const error = part('error', HTMLElement), birthday = part('birthday', HTMLElement);
const rest = [...document.body.children].filter((child) => child !== door);

/** @param {boolean} open */
function set(open) {
  document.body.toggleAttribute('data-year-told', open);
  for (const child of rest) child.toggleAttribute('inert', !open);
  year.value = '';
  for (const choice of birthday.querySelectorAll('input')) choice.checked = false;
  error.hidden = birthday.hidden = true;
}
function told() {
  const picked = birthday.hidden ? null : birthday.querySelector('input:checked');
  const now = new Date().getFullYear(), born = Number(year.value);
  if (!/^\d{4}$/.test(year.value) || born < now - 120 || born > now) return 'wrong';
  return ageDestination(born, picked instanceof HTMLInputElement ? picked.value : null);
}

next.addEventListener('click', () => {
  const answer = told();
  error.hidden = answer !== 'wrong';
  if (answer === 'wrong') { year.focus(); return; }
  if (answer === 'ask-birthday') {
    birthday.hidden = false;
    birthday.querySelector('input')?.focus();
    return;
  }
  // The game's own page for the young shows the doors to the garden and the workshop.
  if (answer !== 'ok') { location.replace('./#pip'); return; }
  set(true);
  const aimed = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
  const title = document.querySelector('main h1');
  if (aimed) aimed.scrollIntoView();
  if (title instanceof HTMLElement) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
});
door.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && event.target instanceof HTMLInputElement) next.click();
});
year.addEventListener('input', () => { error.hidden = birthday.hidden = true; });
// Also on the way into the browser's back/forward cache: the next person is asked again.
addEventListener('pagehide', () => set(false));

set(false);
year.focus({ preventScroll: true });
const language = addressLanguage() || preferredLanguages(navigator.languages, navigator.language)[0];
await loadLanguage(language).catch(() => false);
setLanguage(language);
door.lang = baseLanguage();
door.dir = RTL_LANGUAGES.includes(baseLanguage()) ? 'rtl' : 'ltr';
for (const words of door.querySelectorAll('[data-say]')) words.textContent = plain(words.textContent?.trim() || '');
