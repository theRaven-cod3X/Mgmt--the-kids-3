// Draws the Senate's pages again in the reader's language. The page arrives as static English from
// scripts/community-demo.mjs; with a script, the same parts (senate.js) come back through t(). Nothing is kept or sent:
// the language comes from ?lang= or the browser, and the choice travels only in the address of the next Senate page.
import { preferredLanguages } from './boot.js';
import { LANGUAGES, RTL_LANGUAGES } from './config.js';
import { el } from './elements.js';
import { addressLanguage, followLanguage, plainPath } from './flags.js';
import { baseLanguage, isAnimal, loadLanguage, plain, setLanguage, switchLanguage, translateMenus } from './speak.js';
import { SENATE_WORDS, senateParts, senatorParts } from './senate.js';
import { applyReadingView } from './views.js';

/** @param {import('./senate.js').Part} part @returns {Node} */
function toDom(part) {
  if (typeof part === 'string') return document.createTextNode(part);
  const node = document.createElement(part.tag);
  for (const [k, v] of Object.entries(part.attrs)) node.setAttribute(k, v);
  node.append(...part.kids.map(toDom));
  return node;
}

const main = document.getElementById('senate-main');
const picker = document.getElementById('senate-language');
const seat = document.body.dataset.seat || null;
if (main && picker instanceof HTMLSelectElement) {
  const asked = new URLSearchParams(location.search).get('lang');
  const first = asked && Object.hasOwn(LANGUAGES, asked) ? asked : addressLanguage() || preferredLanguages(navigator.languages, navigator.language)[0];
  for (const [code, label] of Object.entries(LANGUAGES)) {
    if (!isAnimal(code)) picker.append(el('option', { value: code, lang: code, text: label }));
  }
  picker.setAttribute('aria-label', 'Language');
  picker.closest('label')?.removeAttribute('hidden');

  /** @param {boolean} redraw */
  const show = (redraw) => {
    const lang = baseLanguage();
    picker.value = lang;
    document.documentElement.lang = lang;
    document.documentElement.dir = RTL_LANGUAGES.includes(lang) ? 'rtl' : 'ltr';
    picker.setAttribute('aria-label', plain('Language'));
    if (redraw) {
      main.replaceChildren(...(seat ? senatorParts(seat, plain) : senateParts(plain)).map(toDom));
      const h1 = main.querySelector('h1');
      document.title = (h1?.textContent || plain(SENATE_WORDS.senate)) + ' · PIP the Bot LLM';
      const foot = document.getElementById('senate-foot');
      if (foot) foot.textContent = plain(SENATE_WORDS.footer);
    }
    // Keep an explicit choice, including English, on seat links, the header and the text-size switch.
    // Start from each link's own URL so no other query parameters travel to another page.
    for (const link of document.querySelectorAll('a[href]')) {
      if (!(link instanceof HTMLAnchorElement) || link.origin !== location.origin || !/^\/(senate|senator-[a-z]+)\.html$/.test(plainPath(link.pathname))) continue;
      if (lang === 'en' && !redraw && asked !== 'en') continue;
      const to = new URL(link.href);
      to.searchParams.set('lang', lang);
      link.href = to.href;
    }
    translateMenus('.demo-top .demo-more, .pip-sites, .views');
    applyReadingView();
  };
  // The page is already readable in English, so a language that cannot be fetched leaves it as it is.
  await loadLanguage(first).catch(() => false);
  setLanguage(first);
  show(baseLanguage() !== 'en');
  picker.addEventListener('change', async () => {
    const outcome = await switchLanguage(picker.value);
    if (outcome === 'replaced') return;
    if (outcome === 'failed') { picker.value = baseLanguage(); return; }
    show(true);
    const here = new URL(location.href);
    here.searchParams.set('lang', baseLanguage());
    history.replaceState(history.state, '', here);
    void followLanguage(baseLanguage());
  });
}
