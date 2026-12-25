// A long page becomes a few screens on one address. Each screen has its own fragment, so links, Back and a reload
// work. A row of links (nav[data-views]) names the screens; every element with data-view belongs to the screen it names.
// Without this script the row is a plain list of links and the whole page can be read from top to bottom.

import { christmasWanted, paintChristmas } from './christmas.js';

const canFind = typeof document !== 'undefined' && 'onbeforematch' in HTMLElement.prototype;
/** @type {WeakMap<Element, string>} the screen each row shows now */
const shown = new WeakMap();
/** @type {WeakMap<Element, HTMLAnchorElement>} the link to the next screen under each row's screens */
const onward = new WeakMap();

/** @param {Element} row */
const scopeOf = (row) => row.closest('[data-views-of]') ?? document.body;
/** @param {Element} row @returns {HTMLAnchorElement[]} */
const linksOf = (row) => [...row.querySelectorAll('a')].filter((link) => link.hash && link.pathname === location.pathname);
/** @param {HTMLAnchorElement} link */
const nameOf = (link) => decodeURIComponent(link.hash.slice(1));
/** @param {Element} row @returns {HTMLElement[]} */
const partsOf = (row) => /** @type {HTMLElement[]} */ ([...scopeOf(row).querySelectorAll('[data-view]')]
  .filter((part) => part.closest('[data-views-of]') === row.closest('[data-views-of]')));

/** @param {Element} part @param {boolean} visible */
function reveal(part, visible) {
  if (visible) part.removeAttribute('hidden');
  else if (!part.hasAttribute('hidden')) part.setAttribute('hidden', canFind ? 'until-found' : '');
}

// A directory is followed by its entries in reading order. Keep the original links and
// native disclosures for the continuous, script-free version of the page.
/** @param {Element} row @param {string} id @param {HTMLAnchorElement} current */
function readFrom(row, id, current) {
  const target = id ? document.getElementById(id) : null;
  const map = row.closest('details');
  if (map) {
    const index = target === row || (current.hash === '#overview' && id !== 'overview');
    map.open = index || matchMedia('(min-width: 60rem)').matches;
    const summary = map.querySelector('summary');
    if (summary) summary.textContent = [row.getAttribute('aria-label'), current.textContent].join(' · ');
  }
  // A field link can land anywhere in the table, including the last row of a group.
  const table = document.querySelector('.w-seats');
  if (table instanceof HTMLTableElement) {
    const groups = [...table.tBodies], group = groups.find(body => body.contains(target)) || groups[0];
    const pages = table.previousElementSibling?.querySelectorAll('a');
    groups.forEach((body, i) => {
      reveal(body, body === group);
      if (body === group) pages?.[i]?.setAttribute('aria-current', 'page');
      else pages?.[i]?.removeAttribute('aria-current');
    });
  }
  for (const list of document.querySelectorAll('[data-entries]')) {
    const directory = list.previousElementSibling;
    if (!(directory instanceof HTMLElement) || !directory.hasAttribute('data-directory')) continue;
    const entries = [...list.children], selected = entries.find(entry => entry.contains(target));
    for (const entry of entries) reveal(entry, entry === selected);
    directory.hidden = !!selected;
    const discussion = selected?.querySelector('details.f-topic');
    if (discussion instanceof HTMLDetailsElement) discussion.open = true;
    let back = directory.previousElementSibling;
    if (!back?.matches('.directory-back')) {
      const link = document.createElement('a');
      link.className = 'directory-back';
      link.href = '#' + list.getAttribute('data-entries');
      link.textContent = link.dataset.tip = directory.dataset.directory || '';
      directory.before(link);
      back = link;
    }
    back.toggleAttribute('hidden', !selected);
    if (back instanceof HTMLElement && directory.lang) {
      back.dir = directory.dir;
      back.lang = directory.lang;
    }
  }
}

/** @param {Element} row @param {string} name @param {string} [id] */
function open(row, name, id = name) {
  const links = linksOf(row), at = links.findIndex((link) => nameOf(link) === name), parts = partsOf(row);
  if (at < 0) return;
  shown.set(row, name);
  for (const link of links) {
    if (link === links[at]) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
  for (const part of parts) reveal(part, part.dataset.view === name);
  if (row.hasAttribute('data-reading')) readFrom(row, id, links[at]);
  scopeOf(row).setAttribute('data-screen', at > 0 ? 'later' : 'first');
  const next = links[at + 1], last = parts.at(-1);
  let link = onward.get(row);
  if (!link && last) {
    link = document.createElement('a');
    link.className = 'views-next';
    onward.set(row, link);
  }
  if (!link) return;
  if (last && link.previousElementSibling !== last) last.after(link);
  link.hidden = !next;
  if (next) {
    link.href = next.hash;
    link.textContent = next.textContent;
    if (row instanceof HTMLElement && row.hasAttribute('data-reading') && row.lang) {
      link.lang = next.lang || row.lang;
      link.dir = next.dir || row.dir;
    }
  }
}

/** A picture for each screen in the menu, as every other place there has one. @type {Record<string, string>} */
const PICTURES = {
  places: '🗺️', validators: '🟩', privacy: '🔒', heroes: '⭐', stations: '🚉', check: '🔎', 'book-list': '📚',
  overview: '📖', game: '🎲', charter: '📜', dukat: '🪙', seats: '🏛️', roadmap: '🛤️', community: '💬', faq: '❓', glossary: '🔤',
  adults: '🎮', rooms: '🗣️', youngsters: '🔧', kids: '🌱',
  supply: '🪙', use: '🛠️', year: '📅', lock: '🔒', roads: '🛤️', handover: '🤝', before: '✅',
  play: '🎲', governance: '🏛️', art: '🎨', development: '🧰',
  'book-counter': '🔑', 'shelf-muses': '📗', 'shelf-children': '📘', 'shelf-project': '📙', 'pip-18': '🔞', print: '🖨️',
  assembly: '🗳️', practice: '✋', senate: '🏛️', election: '🗳️', meeting: '💬', constitution: '📜', change: '✏️',
  treasury: '💰', limits: '📏', team: '👥', simulator: '🧮', milestone: '🎵', training: '🧠', contribution: '🧮',
};
/** The menu begins with the screens of the page it stands on. @param {Element} row */
function listInMenu(row) {
  for (const menu of document.querySelectorAll('.pip-menu')) {
    menu.querySelector('.views-shelf')?.remove();
    const shelf = document.createElement('div'), name = document.createElement('b');
    shelf.className = 'pip-shelf views-shelf';
    shelf.setAttribute('role', 'group');
    shelf.setAttribute('aria-label', name.textContent = row.getAttribute('aria-label') || 'On this page');
    name.setAttribute('aria-hidden', 'true');
    shelf.append(name, ...linksOf(row).map((link) => {
      const entry = document.createElement('a'), picture = document.createElement('i'), text = document.createElement('span');
      entry.href = link.hash;
      picture.setAttribute('aria-hidden', 'true');
      picture.textContent = PICTURES[nameOf(link)] ?? '▪️';
      text.textContent = (link.textContent ?? '').replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, '');
      if (link.hasAttribute('aria-current')) entry.setAttribute('aria-current', 'true');
      entry.append(picture, text);
      entry.addEventListener('click', () => { if (menu instanceof HTMLElement && menu.matches(':popover-open')) menu.hidePopover(); });
      return entry;
    }));
    menu.querySelector('.pip-menu-top')?.after(shelf);
  }
}

/** The screen that holds a fragment's target, or none. @param {Element} row @param {string} id */
function screenFor(row, id) {
  if (!id) return '';
  if (linksOf(row).some((link) => nameOf(link) === id)) return id;
  const target = document.getElementById(id);
  const part = target && partsOf(row).find((one) => one.contains(target));
  const first = !part && partsOf(row).find((one) => target?.contains(one) && one !== target && target !== scopeOf(row));
  return (part || first || null)?.dataset.view ?? '';
}
const wanted = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } };
const rows = () => [...document.querySelectorAll('nav[data-views]')];

/** Bring the screens in line with the address. Pages that draw parts of their own call this again.
 * @param {string} [id] The part to show, when the address names it in the page's own way */
export function showViews(id = wanted()) {
  for (const row of rows()) {
    const first = linksOf(row)[0];
    // On the bookshelf the language file and catalogue can finish after the age question.
    if (!shown.has(row) && row.hasAttribute('data-reading') && id && document.body.hasAttribute('data-year-told')) {
      requestAnimationFrame(arrive);
    }
    const previous = row.hasAttribute('data-reading') ? '' : shown.get(row);
    open(row, screenFor(row, id) || previous || (first ? nameOf(first) : ''), id);
  }
  const here = rows().find((row) => !row.closest('[hidden]'));
  if (here) listInMenu(here);
  else for (const old of document.querySelectorAll('.views-shelf')) old.remove();
}

/** Start a screen at its row of links, or at the exact place a link aimed at. */
function arrive() {
  const id = wanted();
  const reading = document.querySelector('nav[data-reading]');
  if (reading) {
    if (!document.body.hasAttribute('data-year-told')) return;
    const target = id ? document.getElementById(id) : document.querySelector('main h1');
    if (!(target instanceof HTMLElement) || target.closest('[hidden]')) return;
    const heading = target.querySelector(':scope > h2, :scope > details.f-topic > summary, :scope > h3:not([hidden])');
    const focus = heading instanceof HTMLElement && !target.matches('.dk-stage') ? heading : target;
    if (focus.tabIndex < 0) focus.tabIndex = -1;
    focus.focus({ preventScroll: true });
    const map = reading.closest('details');
    const back = target.closest('[data-entries]')?.previousElementSibling?.previousElementSibling;
    const start = back?.matches('.directory-back') ? back :
      map && id && screenFor(reading, id) === id ? map : target;
    start.scrollIntoView({ block: 'start' });
    // With large text or a short viewport the chosen heading may still be below the controls.
    focus.scrollIntoView({ block: 'nearest' });
    return;
  }
  if (!id) return;
  const row = rows().find((one) => screenFor(one, id));
  if (!row || row.closest('[data-views-of]')?.id === id) return; // a room of the DAO starts at its own title
  if (shown.get(row) !== screenFor(row, id)) return; // the page itself chose another screen for this address
  const link = linksOf(row).find((one) => nameOf(one) === id);
  if (!link) { document.getElementById(id)?.scrollIntoView(); return; }
  // A row that is still in sight stays where it is, and only the part under it changes.
  const { top, bottom } = row.getBoundingClientRect();
  if (top < 0 || bottom > innerHeight * .6) row.scrollIntoView({ block: 'start' });
  if (document.activeElement !== link) link.focus({ preventScroll: true });
}

if (typeof document !== 'undefined') {
  // A direct link can be behind the age question or inside a closed contents list.
  // Wait for the page to become available before handing the keyboard to the text.
  if (document.querySelector('[data-reading], body[data-page="game-books"]')) {
    const root = document.documentElement;
    if (new URLSearchParams(location.search).get('slow') === '1') root.classList.add('slow', 'calm');
    const christmas = christmasWanted();
    let theme;
    try { theme = JSON.parse(localStorage.getItem('gol.theme') || 'null'); } catch { /* use the device preference */ }
    root.dataset.theme = christmas ? 'night' : theme === 'night' || theme === 'day' ? theme :
      matchMedia('(prefers-color-scheme: light)').matches ? 'day' : 'night';
    if (christmas) paintChristmas(true);

    new MutationObserver(() => {
      if (wanted() && document.body.hasAttribute('data-year-told')) arrive();
    }).observe(document.body, { attributes: true, attributeFilter: ['data-year-told'] });
    document.addEventListener('click', event => {
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      if (!link || link.href !== location.href || !link.hash || event.defaultPrevented ||
          event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      showViews();
      requestAnimationFrame(arrive);
    });
  }
  addEventListener('hashchange', () => {
    // An address without a fragment is the page as it first opened.
    if (!wanted()) for (const row of rows()) shown.delete(row);
    showViews();
    requestAnimationFrame(arrive); // after the page's own answer to the new address
  });
  document.addEventListener('beforematch', (event) => {
    const part = event.target instanceof Element ? event.target.closest('[data-view]') : null;
    if (!(part instanceof HTMLElement)) return;
    const row = rows().find((one) => partsOf(one).includes(part));
    if (row) {
      const entry = event.target instanceof Element ? event.target.closest('[data-entries] > *, .w-seats tbody') : null;
      open(row, part.dataset.view ?? '', entry?.id || entry?.querySelector('summary, tr[id]')?.id || part.dataset.view);
    }
  });
  showViews();
  addEventListener('load', () => { if (wanted()) arrive(); }, { once: true });
}
