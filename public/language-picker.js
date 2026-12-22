// Earth, the shelves and a single language group share one history entry.
// A visitor who recognises the first suggestion can go straight home.
import { leave } from './screens.js';
import { el } from './elements.js';
import { LANGUAGES, LANGUAGE_GROUPS, LANGUAGES_WANTED, REPO_URL } from './config.js';
import { t, plain, baseLanguage, language, isAnimal } from './speak.js';
import { preferredLanguages, startup } from './boot.js';
import { filmArt } from './film-art.js';
import { handbookText } from './handbook.js';
import { languageIcon, languageGroupIcon } from './language-icons.js';
import { languageFlag } from './flags.js';
import { regionalLanguages, findLanguages } from './language-options.js';

/** A flag for a language people speak, Pip's own drawing for the animals and for all languages together. @param {string} code */
export function languageMark(code) {
  const flag = languageFlag(code);
  return el('span', { class: 'lingo-icon' + (flag ? ' lingo-flag' : ''), 'aria-hidden': 'true', html: flag || languageIcon(code) });
}

/** @param {string} group */
function groupMark(group) {
  return el('span', { class: 'lingo-icon', 'aria-hidden': 'true', html: languageGroupIcon(group) });
}

/** @param {string} code */
function nativeName(code) {
  return el('bdi', { lang: isAnimal(code) ? 'en' : code, text: LANGUAGES[code] });
}

/** @param {string} code */
function sample(code) {
  return el('bdi', { class: 'lingo-phrase', lang: isAnimal(code) ? 'en' : code,
    text: isAnimal(code) ? LANGUAGES[code] + '!' : startup[code][0] });
}

function translations() {
  return el('details', { class: 'lingo-translations' }, [
    el('summary', { text: t('Not translated yet') }),
    el('p', { class: 'soft' }, [t('These languages are waiting for a translator.') + ' ',
      el('a', { href: REPO_URL, target: '_blank', rel: 'noopener noreferrer', text: t('Help translate') })]),
    ...LANGUAGES_WANTED.map(([family, names]) => el('details', { class: 'waiting' }, [
      el('summary', {}, [t(family) + ' (' + names.length + ')']),
      el('ul', {}, names.map(n => el('li', { dir: 'auto', text: n }))),
    ])),
  ]);
}

/** @param {{firstRun: boolean, suggested?: boolean, calm: boolean, choose: (code:string) => void}} options */
export function languagePicker({ firstRun, suggested = false, calm, choose }) {
  const current = language();
  const root = el('div', { class: 'column lingo' + (firstRun ? ' first-language' : '') });
  const panel = el('section', { class: 'lingo-panel', 'aria-labelledby': 'language-title' });
  root.append(panel);
  const screens = ['suggest', 'browse', 'group'];
  let initial = true;

  /** @param {string} step @param {string} heading @param {(() => void) | null} previous */
  function headingRow(step, heading, previous) {
    const index = screens.indexOf(step) + 1;
    const before = screens.indexOf(panel.dataset.step || '') + 1;
    panel.dataset.step = step;
    panel.dataset.direction = !initial && index < before ? 'back' : 'forward';
    const progress = el('span', { class: 'lingo-steps' }, [
      el('span', { text: t('Step {n} of {m}', { n: index, m: screens.length }) }),
      ...screens.map((_, i) => el('i', { 'aria-hidden': 'true', class: i < index ? 'passed' : '' })),
    ]);
    const bar = el('div', { class: 'lingo-bar' }, [
      previous && el('button', { type: 'button', class: 'lingo-prev', onclick: previous }, [
        el('span', { 'aria-hidden': 'true', text: '←' }), t('Back'),
      ]),
      progress,
    ]);
    const title = el('h1', { id: 'language-title', tabindex: '-1', text: heading });
    // The suggestion can be accepted immediately. Only show the progress
    // strip if the visitor chooses to explore the full language collection.
    panel.replaceChildren(...(previous ? [bar] : []));
    if (!initial) queueMicrotask(() => {
      if (!title.isConnected) return;
      const view = panel.closest('.language-overlay, main');
      if (view) view.scrollTop = 0;
      title.focus({ preventScroll: true });
    });
    initial = false;
    return title;
  }

  /** @param {string} code */
  function languageButton(code) {
    return el('button', { class: 'lingo-tile', type: 'button', 'data-language': code,
      'aria-pressed': String(current === code), onclick: () => choose(code) }, [
      languageMark(code), el('span', { class: 'lingo-copy' }, [nativeName(code), sample(code)]),
    ]);
  }

  /** @param {string[]} codes */
  function choices(codes) {
    return el('div', { class: 'lingo-grid', role: 'group', 'aria-label': t('Choose your language') }, codes.map(languageButton));
  }

  /** @param {string} name @param {string[]} codes */
  function group(name, codes) {
    const title = headingRow('group', t(name), browse);
    panel.append(el('div', { class: 'lingo-heading' }, [groupMark(name), title]), choices(codes));
    if (name === 'Animal') panel.append(el('span', { class: 'person soon', title: t('Coming soon') }, [
      el('span', { class: 'qmark', 'aria-hidden': 'true', text: '?' }),
      el('span', { text: t('Planet Earth') }), el('span', { class: 'progress', text: t('Coming soon') }),
    ]));
  }

  function browse() {
    const title = headingRow('browse', t('All languages'), suggest);
    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'lingo-search';
    search.autocomplete = 'off';
    search.spellcheck = false;
    search.setAttribute('autocorrect', 'off');
    search.maxLength = 64;
    search.dir = 'auto';
    search.placeholder = t('Find a language');
    search.setAttribute('aria-label', search.placeholder);
    const groups = el('div', { class: 'lingo-grid lingo-groups', role: 'group', 'aria-label': t('Language groups') },
      LANGUAGE_GROUPS.map(([name, codes]) => el('button', {
        type: 'button', class: 'lingo-tile', 'data-group': name, onclick: () => group(name, codes),
      }, [groupMark(name), el('span', { class: 'lingo-copy' }, [
        el('span', { text: t(name) }), el('span', { class: 'lingo-names' }, codes.flatMap((code, i) => [i ? ' · ' : '', nativeName(code)])),
      ])])));
    const results = el('div', { hidden: true });
    const count = el('p', { class: 'lingo-count', role: 'status' });
    const reset = el('button', { type: 'button', class: 'lingo-prev', hidden: true, text: t('Clear'), onclick: () => {
      search.value = '';
      filter();
      search.focus();
    } });
    function filter() {
      const term = search.value.trim();
      const codes = findLanguages(term, baseLanguage());
      groups.hidden = codes.length > 0;
      results.hidden = !codes.length;
      reset.hidden = !term;
      count.textContent = term ? (codes.length ? t('All languages') : t('Try again')) + ' · ' + codes.length : '';
      results.replaceChildren(choices(codes));
    }
    search.addEventListener('input', filter);
    panel.append(title, el('div', { class: 'lingo-field' }, [search, reset]), count, groups, results);
    if (!firstRun) panel.append(translations(), el('div', { class: 'notice', role: 'note' }, [
      el('p', { class: 'display', text: t('For players who cannot see the screen: coming soon.') }),
      el('p', { text: t('This game is not ready for you yet. We are working on it.') }),
    ]));
  }

  /** Open only on request. Do not retain a location or the result of the region lookup.
   * @param {HTMLElement} opener */
  function requestRegion(opener) {
    const dialog = document.createElement('dialog');
    dialog.className = 'lingo-dialog';
    dialog.setAttribute('aria-labelledby', 'region-title');
    dialog.setAttribute('aria-describedby', 'region-detail');
    dialog.addEventListener('close', () => { leave(dialog); if (opener.isConnected) opener.focus(); }, { once: true });
    function allow() {
      const codes = regionalLanguages(navigator.language);
      dialog.close();
      const title = headingRow('suggest', plain('Suggested languages'), suggest);
      panel.append(title, codes.length ? choices(codes) : el('p', { role: 'status', text: plain('No region found. Choose any language.') }),
        browseButton());
    }
    dialog.append(el('h2', { id: 'region-title', text: plain('Suggest languages for this region?') }),
      el('p', { id: 'region-detail', text: plain('Pip can use the region in your browser settings once. No GPS. Nothing is sent or saved.') }),
      el('div', { class: 'lingo-actions' }, [
        el('button', { type: 'button', class: 'btn clay', autofocus: true, text: plain('Cancel'), onclick: () => dialog.close() }),
        el('button', { type: 'button', class: 'btn primary', text: plain('Allow once'), onclick: allow }),
      ]));
    root.append(dialog);
    dialog.showModal();
  }

  function browseButton() {
    return el('button', { type: 'button', class: 'lingo-browse', onclick: browse }, [
      languageMark(''),
      t('All languages'), el('span', { class: 'lingo-forward', 'aria-hidden': 'true', text: '→' }),
    ]);
  }

  function suggest() {
    const title = headingRow('suggest', t('Choose your language'), null);
    const quick = preferredLanguages(navigator.languages, navigator.language);
    const alternatives = [...new Set([...quick, 'en'])].filter(code => code !== current).slice(0, 3);
    const regional = el('button', { class: 'lingo-region', type: 'button', 'aria-haspopup': 'dialog',
      text: plain('Use device region'), onclick: () => requestRegion(regional) });
    panel.append(el('div', { class: 'language-welcome' }, [
      el('div', { class: 'language-sky' + (calm ? ' film-still' : ''), 'aria-hidden': 'true', html: filmArt('earth') }),
      el('div', { class: 'language-choice' }, [title, sample(current),
        el('button', { type: 'button', class: 'person btn primary language-continue', lang: baseLanguage(),
          'data-tip': t(handbookText('start.language')), onclick: () => choose(current) },
          [languageMark(current), el('span', { class: 'lingo-default' }, [
            nativeName(current), el('span', { text: t('Continue') }),
          ]), el('span', { class: 'lingo-forward', 'aria-hidden': 'true', text: '→' })]),
      ]),
    ]));
    if (alternatives.length) panel.append(choices(alternatives));
    panel.append(browseButton());
    if (typeof HTMLDialogElement !== 'undefined' && typeof HTMLDialogElement.prototype.showModal === 'function') panel.append(regional);
  }

  root.addEventListener('browse-languages', browse);
  if (firstRun || suggested) suggest();
  else browse();
  return root;
}
