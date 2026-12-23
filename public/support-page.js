// A shared link has no knowledge of the last player. Confirm each visit.
import { preferredLanguages } from './boot.js';
import { LANGUAGES, RTL_LANGUAGES } from './config.js';
import { el } from './elements.js';
import { addressLanguage, followLanguage } from './flags.js';
import { adultVisit } from './gate.js';
import { baseLanguage, isAnimal, loadLanguage, setLanguage, switchLanguage, translateMenus, plain } from './speak.js';
import { supportRoom } from './support.js';
import { SUPPORT_WORDS as words } from './support-words.js';
import { applyReadingView, setupViews } from './views.js';

/** @param {string} id */
function node(id) {
  const part = document.getElementById('cup-' + id);
  if (!part) throw new Error('Missing support control.');
  return part;
}
const selector = /** @type {HTMLSelectElement} */ (node('language'));
const door = node('door'), enter = node('enter'), container = node('visit');
const lang = new URLSearchParams(location.search).get('lang');
const preferred = lang && Object.hasOwn(LANGUAGES, lang) ? lang : addressLanguage() || preferredLanguages(navigator.languages, navigator.language)[0];
for (const [code, label] of Object.entries(LANGUAGES)) {
  if (!isAnimal(code)) selector.append(el('option', { value: code, lang: code, text: label }));
}
const night = matchMedia('(prefers-color-scheme: dark)');
function theme() { document.documentElement.dataset.theme = night.matches ? 'night' : 'day'; }
theme();
night.addEventListener('change', theme);
selector.hidden = false;
enter.hidden = false;

// Reuse the game's language catalogue. The generated view picker remains
// usable in English when scripts are disabled.
function viewLabels() {
  const panel = document.querySelector('.cup-nav .views-panel');
  if (!panel) return;
  const labels = ['Kids', 'Teens', 'Adults', 'Seniors'];
  const ages = ['< 13', '13–17', '18+', '18+'];
  const destinations = ['Ideas', 'Ideas', words.pool, 'Bigger and slower'];
  panel.querySelector('h2')?.replaceChildren(plain('Who is playing?'));
  panel.querySelector('p')?.replaceChildren(plain('Only for players of 18 and over.'));
  panel.querySelectorAll('.views-age').forEach((a, i) => {
    a.querySelector('b')?.replaceChildren(plain(labels[i]));
    a.querySelector('small')?.replaceChildren(el('bdi', { dir: 'ltr', text: ages[i] }));
    a.querySelector('.views-to')?.replaceChildren(plain(destinations[i]));
  });
  document.querySelectorAll('.cup-nav .views-regular, .cup-nav .views-large').forEach((part, i) => {
    part.replaceChildren(el('span', { 'aria-hidden': 'true', text: i ? '🫖' : '🎮' }), ' ' + plain(labels[i + 2]));
  });
}

function language() {
  document.documentElement.lang = baseLanguage();
  document.documentElement.dir = RTL_LANGUAGES.includes(baseLanguage()) ? 'rtl' : 'ltr';
  document.title = plain(words.pool) + ' · PIP the Bot LLM · 18+';
  selector.setAttribute('aria-label', plain('Language'));
  node('community').textContent = plain('Community');
  viewLabels();
  node('roadmap').replaceChildren(el('span', { 'aria-hidden': 'true', text: '✦' }), ' Raven · ' + plain('Roadmap'));
  node('title').textContent = plain(words.pool);
  node('age').textContent = plain('Only for players of 18 and over.');
  enter.textContent = plain('I am 18 or older');
  translateMenus('.pip-sites');
  for (const link of document.querySelectorAll('a[data-slow]')) {
    if (link instanceof HTMLAnchorElement) link.href = '?slow=' + link.dataset.slow + '&lang=' + baseLanguage();
  }
}

await loadLanguage(preferred).catch(() => false);
setLanguage(preferred);
selector.value = baseLanguage();
language();
setupViews();

let panel = new AbortController();
const show = () => {
  panel.abort();
  panel = new AbortController();
  container.replaceChildren(supportRoom(panel.signal, true));
  applyReadingView();
};
const visit = adultVisit(enter, () => {
  door.hidden = true;
  show();
  container.querySelector('h1')?.focus({ preventScroll: true });
}, () => {
  panel.abort();
  container.replaceChildren();
  door.hidden = false;
});
selector.addEventListener('change', async () => {
  const outcome = await switchLanguage(selector.value);
  if (outcome === 'replaced') return;
  if (outcome === 'failed') { selector.value = baseLanguage(); return; }
  void followLanguage(baseLanguage());
  language();
  if (visit()) show();
});
