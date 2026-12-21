// Draws the Senate's pages again in the reader's language. The page arrives as static English from
// scripts/community-demo.mjs; with a script, the same parts (senate.js) come back through t(). Nothing is kept or sent:
// the language comes from ?lang= or the browser, and the choice travels only in the address of the next Senate page.
import { preferredLanguages } from './boot.js';
import { LANGUAGES, RTL_LANGUAGES } from './config.js';
import { el } from './elements.js';
import { baseLanguage, isAnimal, plain, setLanguage } from './i18n.js';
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
  const first = asked && Object.hasOwn(LANGUAGES, asked) ? asked : preferredLanguages(navigator.languages, navigator.language)[0];
  for (const [code, label] of Object.entries(LANGUAGES)) {
    if (!isAnimal(code)) picker.append(el('option', { value: code, lang: code, text: label }));
  }
  picker.setAttribute('aria-label', 'Language');
  picker.closest('label')?.removeAttribute('hidden');

  /** @param {string} code @param {boolean} redraw */
  const show = (code, redraw) => {
    setLanguage(code);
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
    // The next Senate page opens in the same language; every other link stays as the page wrote it.
    for (const link of main.querySelectorAll('a[href]')) {
      if (!(link instanceof HTMLAnchorElement) || link.origin !== location.origin || !/^\/(senate|senator-[a-z]+)\.html$/.test(link.pathname)) continue;
      const to = new URL(link.href);
      if (lang === 'en') to.searchParams.delete('lang'); else to.searchParams.set('lang', lang);
      link.href = to.href;
    }
    applyReadingView();
  };
  setLanguage(first);
  show(baseLanguage(), baseLanguage() !== 'en');
  picker.addEventListener('change', () => {
    show(picker.value, true);
    const here = new URL(location.href);
    if (baseLanguage() === 'en') here.searchParams.delete('lang'); else here.searchParams.set('lang', baseLanguage());
    history.replaceState(history.state, '', here);
  });
}
