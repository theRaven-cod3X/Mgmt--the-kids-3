// A long page becomes a few screens on one address. Each screen has its own fragment, so links, Back and a reload
// work. A row of links (nav[data-views]) names the screens; every element with data-view belongs to the screen it names.
// Without this script the row is a plain list of links and the whole page can be read from top to bottom.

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

/** @param {Element} row @param {string} name */
function open(row, name) {
  const links = linksOf(row), at = links.findIndex((link) => nameOf(link) === name), parts = partsOf(row);
  if (at < 0) return;
  shown.set(row, name);
  for (const link of links) {
    if (link === links[at]) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
  for (const part of parts) {
    // Words on the other screens can still be found with the browser's own search, where it knows how.
    if (part.dataset.view === name) part.removeAttribute('hidden');
    else if (!part.hasAttribute('hidden')) part.setAttribute('hidden', canFind ? 'until-found' : '');
  }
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
  if (next) { link.href = next.hash; link.textContent = next.textContent; }
}

/** A picture for each screen in the menu, as every other place there has one. @type {Record<string, string>} */
const PICTURES = {
  overview: '📖', game: '🎲', charter: '📜', dukat: '🪙', seats: '🏛️', roadmap: '🛤️', community: '💬', faq: '❓', glossary: '🔤',
  adults: '🎮', rooms: '🗣️', youngsters: '🔧', kids: '🌱',
  supply: '🪙', use: '🛠️', year: '📅', lock: '🔒', roads: '🛤️', handover: '🤝', before: '✅',
  play: '🎲', governance: '🏛️', art: '🎨', development: '🧰',
  'book-counter': '🔑', 'shelf-muses': '📗', 'shelf-children': '📘', 'shelf-project': '📙', 'pip-18': '🔞', print: '🖨️',
  assembly: '🗳️', practice: '✋', senate: '🏛️', election: '🗳️', meeting: '💬', constitution: '📜', change: '✏️',
  treasury: '💰', limits: '📏', team: '👥', simulator: '🧮', milestone: '🎵', validators: '🟩', training: '🧠', contribution: '🧮',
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
    open(row, screenFor(row, id) || shown.get(row) || (first ? nameOf(first) : ''));
  }
  const here = rows().find((row) => !row.closest('[hidden]'));
  if (here) listInMenu(here);
  else for (const old of document.querySelectorAll('.views-shelf')) old.remove();
}

/** Start a screen at its row of links, or at the exact place a link aimed at. */
function arrive() {
  const id = wanted();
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
    if (row) open(row, part.dataset.view ?? '');
  });
  showViews();
  addEventListener('load', arrive, { once: true });
}
