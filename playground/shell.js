// The shell: builds the game's top bar, wave and bottom bar on every one of Pip's sites (shell.css).
// One file, copied as it is into crossroads/ and playground/. It keeps nothing and sends nothing.
// The places in the bottom bar are the page's own list (nav.map) when it has one, moved there, so a kids' page
// still links only where it linked before; a page without one gets Pip's own places.
// On top of that, the same for every site: the age switch (who's flying?), a short opening card, a short flight
// between places, the bottom bar drawn as a flight map with Pip's ship where you are, and the credits.
import { saucer } from './pip-help.js';
import { AGES, MATCH, siteView, topicFor, viewFor, viewLink, returnStop } from './navigation.js';

const PLACES = [['https://malign.io', '🪐', 'Mars'], ['https://malign.io/music.html', '🎵', 'Music'], ['https://malign.me', '🌱', 'Garden'], ['https://malign.tech', '🔧', 'Workshop'], ['https://malign.shop', '🛍️', 'Shop'],
  ['https://malign.io/roadmap.html', '🧭', 'Journey'], ['https://malign.io/map.html', '🗺️', 'Map'], ['https://malign.io/community.html', '💬', 'Community']];
/** @type {Record<string, string>} the short name of a page that is not on the route, for its stop */
const SHORT = { '⭐': 'Heroes', '✨': 'Muses', '🎵': 'Music' };
const cls = document.body.classList;
const page = location.pathname;
const native = siteView(location.hostname, cls);
const home = !!document.querySelector('.sky');
// The separately served catalogue provides its own adult links. Preferences only adjust its layout.
const bookshop = !native && cls.contains('bookshop');
const shopView = bookshop ? (new URLSearchParams(location.search).get('slow') === '1' ? 'seniors' : 'adults') : '';
const night = home || cls.contains('journey');
function currentStop() {
  if (home) return ['Pip on Mars', 'https://malign.io', '🪐'];
  if (page === '/pip-books.html') return ['Pip’s little books', '', '📚'];
  if (/talk\.html$/.test(page)) return ['Pip’s talk corner', '', '💬'];
  if (cls.contains('kids')) return ['Pip’s garden', 'https://malign.me', '🌱'];
  if (cls.contains('teens')) return ['Pip’s workshop', 'https://malign.tech', '🔧'];
  if (bookshop) return ['Pip’s bookshop', '', '📚'];
  if (cls.contains('shop')) return [native ? 'Pip’s idea box' : 'Pip’s shop', 'https://malign.shop', '🛍️'];
  if (cls.contains('community')) return ['Pip’s community', '', '💬'];
  if (page === '/map.html') return ['Pip’s map', 'https://malign.io/map.html', '🗺️'];
  if (/^\/muse/.test(page)) return ['The muses', 'https://malign.io/muses.html', '✨'];
  if (/^\/hero/.test(page)) return ['Unsung Heroes', 'https://malign.io/heroes.html', '⭐'];
  if (page === '/music.html') return ['Music for SAUL', 'https://malign.io/music.html', '🎵'];
  if (page === '/community.html') return ['Pip’s community', 'https://malign.io/community.html', '💬'];
  return ['Pip’s journey', 'https://malign.io/roadmap.html', '🧭'];
}
const where = currentStop();
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || shopView === 'seniors' || viewFor(native, page, location.hash) === 'seniors';
/** @param {string} tag @param {Record<string, string>} attrs @param {(Node | string)[]} [kids] */
const el = (tag, attrs, kids = []) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...kids); return n; };
/** An SVG drawing from the page's own markup (Pip's ship), as one node. @param {string} viewBox @param {string} inner @param {string} className */
const drawing = (viewBox, inner, className) => { const box = document.createElement('span'); box.innerHTML = `<svg class="${className}" viewBox="${viewBox}" aria-hidden="true" focusable="false">${inner}</svg>`; return /** @type {Node} */ (box.firstChild); };
const ship = (/** @type {string} */ className) => drawing('-52 -42 104 78', saucer(), className);

// ---------- who's flying? the age switch ----------
// Four ages, the crossroads' four flight paths. Kids and teenagers have their own sites and go straight there. The
// adults' and seniors' game is never linked from here: those two lead to Mars, where Pip waits on that flight path
// and a grown-up taps it. On a kids' or a teenagers' page they wear a padlock and say so.
const topic = topicFor(page, cls.contains('shop'));
const reading = cls.contains('journey') && topic === 'home';
let age = viewFor(native || shopView, page, location.hash);
const ages = el('nav', { class: 'vn-ages', 'aria-label': 'Who’s flying? Choose an age' }, [
  el('span', { class: 'vn-ages-ask', 'aria-hidden': 'true' }, ['Who’s flying?']),
  ...AGES.map((a) => el('a', { class: 'vn-age', 'data-age': a.key }, [
    el('span', { class: 'vn-age-icon', 'aria-hidden': 'true' }, [a.icon]),
    el('span', { class: 'vn-lock', 'aria-hidden': 'true' }, ['🔒']),
    el('span', { class: 'vn-age-name' }, [a.name])]))]);
const compact = el('button', { type: 'button', class: 'vn-choose', 'data-tip': 'Change the age view', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-controls': 'vn-view' });

cls.add('has-shell'); if (night) cls.add('vn-night');
const names = el('span', { class: 'vn-names' }, [el('span', { class: 'vn-name' }, ['Violet Night']), el('span', { class: 'vn-status' }, [where[0]])]);
const top = el('header', { class: 'vn-top' }, [el('div', { class: 'vn-bar' }, [
  el('a', { class: 'vn-brand', href: 'https://malign.io', 'aria-label': `Violet Night, ${where[0]}. To the crossroads` }, [el('img', { src: 'ring.svg', alt: '', width: '48', height: '48' }), names]),
  ages, compact]),
  el('div', { class: 'vn-wave', 'aria-hidden': 'true' })]);

let places = /** @type {HTMLElement | null} */ (document.querySelector('nav.map'));
if (places) { const title = document.querySelector('.map-title'); if (title) title.remove(); places.classList.add('vn-places'); }
else {
  // A page of Pip's that is not a stop of its own (the heroes, the muses, the music) gets one, just after the map, so
  // Pip's ship always shows where you are.
  const stops = PLACES.some(([href]) => href === where[1]) || !where[1] || !SHORT[where[2]] ? PLACES
    : [...PLACES.slice(0, -1), [where[1], where[2], SHORT[where[2]]], ...PLACES.slice(-1)];
  places = el('nav', { class: 'map vn-places', 'aria-label': 'Pip’s places' }, stops.map(([href, icon, name]) => el('a', href === where[1] ? { href, 'aria-current': 'page' } : { href }, [`${icon} ${name}`])));
}
// The flight map: the places are stops on Pip's dotted route, and his ship sits on the stop where you are.
places.classList.add('vn-route');
// A shared music page and map are available from every age site. Their real href carries the return path.
if (cls.contains('shop') || cls.contains('community') || native) {
  const before = places.querySelector('a[aria-current="page"]')?.nextElementSibling || null;
  const extra = [['music', '🎵 Music'], ['map', '🗺️ Map']];
  if (native === 'teens') extra.push(['roadmap', '🧭 Journey']);
  for (const [file, name] of extra) places.insertBefore(el('a', { href: `https://malign.io/${file}.html` }, [name]), before);
}
const here = places.querySelector('a[aria-current="page"]');
if (here) here.prepend(ship('vn-here'));
// On a narrow screen the route scrolls sideways: start with Pip's stop in view.
function showStop() {
  if (!(here instanceof HTMLElement) || !places) return;
  const inset = places.clientWidth < 360 ? 5 : (places.clientWidth - here.offsetWidth) / 2;
  places.scrollLeft += here.getBoundingClientRect().left - places.getBoundingClientRect().left - inset;
}
const creditsButton = el('button', { class: 'vn-credits-open', type: 'button', 'aria-haspopup': 'dialog', title: 'Credits: who made Pip’s places' }, [el('span', { 'aria-hidden': 'true' }, ['🎬']), el('span', { class: 'vn-credits-word' }, ['Credits'])]);
// ---------- the view drawer ----------
// The age switch again, at the bottom of every page, always in reach: a button that says whose view this is, and a
// drawer with the four ages, each saying where it leads from here.
const viewButton = el('button', { class: 'vn-view-open', type: 'button', 'data-tip': 'Change the age view', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-controls': 'vn-view', title: 'Switch the view: kids, teens, adults or seniors' }, [
  el('span', { class: 'vn-view-icon', 'aria-hidden': 'true' }, ['👥']), el('span', { class: 'vn-view-word' }, ['View']), el('span', { class: 'vn-view-caret', 'aria-hidden': 'true' }, ['▴'])]);
// The drawer is Lovable's design (its port file public/port/view-drawer.html, 16 Dec 2026): a sheet that rises from
// the bottom over a dimmed page, a modal dialog (the page behind is inert, Tab stays inside, Escape, Close or a tap
// outside closes it and the focus goes back to the button), four cards that each say where they lead, and on a kids'
// or teens' page one line that says why two of them wear a padlock.
const why = el('p', { class: 'vn-view-why', id: 'vn-view-why' }, [el('span', { 'aria-hidden': 'true' }, ['🔒']), ' Grown-ups go through Mars first.']);
const drawer = el('section', { class: 'vn-view', id: 'vn-view', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'vn-view-title' }, [
  el('div', { class: 'vn-view-head' }, [el('h2', { class: 'vn-view-title', id: 'vn-view-title' }, ['Who’s flying?']), el('button', { class: 'vn-view-close', type: 'button' }, ['Close'])]),
  el('ul', { class: 'vn-view-list' }, AGES.map((a) => el('li', {}, [
    el('a', { class: 'vn-view-age', 'data-age': a.key }, [
      el('span', { class: 'vn-view-age-icon', 'aria-hidden': 'true' }, [a.icon]), el('b', {}, [a.name]),
      el('small', {}, [a.who]), el('span', { class: 'vn-view-to' }),
      el('span', { class: 'vn-view-lock', 'aria-hidden': 'true' }, ['🔒'])])]))),
  why]);
const scrim = el('div', { class: 'vn-view-scrim', hidden: '' }, [drawer]);
let opener = viewButton;
const openView = (/** @type {boolean} */ open) => {
  compact.setAttribute('aria-expanded', String(open));
  scrim.hidden = !open; viewButton.setAttribute('aria-expanded', String(open)); cls.toggle('vn-view-on', open);
  for (const n of document.body.children) if (n !== scrim && n instanceof HTMLElement) n.inert = open;
  if (open) /** @type {HTMLElement} */ (drawer.querySelector('a[aria-current]') || drawer.querySelector('a')).focus();
  else (opener.offsetWidth ? opener : viewButton).focus();
};
for (const button of [compact, viewButton]) button.addEventListener('click', () => { opener = button; openView(true); });
/** @type {HTMLElement} */ (drawer.querySelector('.vn-view-close')).addEventListener('click', () => openView(false));
// a choice on this same page (an island of the map) closes the drawer; one elsewhere flies there
drawer.addEventListener('click', (e) => {
  const link = /** @type {Element} */ (e.target).closest('a');
  if (!link || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  if (link.hasAttribute('aria-current')) e.preventDefault(); // keep any unfinished drawing or puzzle
  openView(false);
});
scrim.addEventListener('click', (e) => { if (e.target === scrim) openView(false); });
addEventListener('keydown', (e) => {
  if (scrim.hidden) return;
  if (e.key === 'Escape') { openView(false); return; }
  if (e.key !== 'Tab') return;
  const stops = /** @type {HTMLElement[]} */ ([...drawer.querySelectorAll('a[href], button')]);
  const first = stops[0], last = stops[stops.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});
const hud = el('footer', { class: 'vn-hud' }, home ? [places, viewButton, creditsButton] : [
  el('a', { class: 'vn-back', href: 'https://malign.io', 'aria-label': 'Back to Mars, the crossroads' }, [drawing('0 0 24 24', '<path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>', 'vn-back-arrow'), 'Back']),
  places, viewButton, creditsButton]);
document.body.prepend(top); document.body.append(hud, scrim);
// On the crossroads the footer's links to Pip's places now live in the bottom bar: the same links, in one place.
if (home) { const there = new Set([...places.querySelectorAll('a')].map((a) => a.getAttribute('href'))); for (const a of document.querySelectorAll('.foot .links a, .foot > a')) { const href = a.getAttribute('href') || ''; if (there.has(href) || there.has(new URL(href, 'https://malign.io/').href)) a.remove(); } }
// The page keeps clear of both bars, whatever their height on this screen.
const fit = () => { document.documentElement.style.setProperty('--vn-top', `${top.offsetHeight}px`); document.documentElement.style.setProperty('--vn-hud', `${hud.offsetHeight}px`); };
new ResizeObserver(fit).observe(top); new ResizeObserver(fit).observe(hud); fit(); showStop();

// Keep Pip's help button in the reading order. On narrow screens the ship stays beside the
// announcement instead of floating over the bottom of the board or the text being read.
addEventListener('DOMContentLoaded', () => {
  const note = document.querySelector('.vn-note');
  const help = document.querySelector('.pip-help-ship');
  if (note && help) note.append(help);
}, { once: true });

// ---------- where you are: a trail of crumbs ----------
// On a page under another (a hero under Pip's heroes, a talk corner under the garden), a short trail at the top of the
// page shows the way back up, a step at a time. The places' own front pages need none.
const title = (document.querySelector('main h1')?.textContent || '').trim();
/** @type {[string, string][]} each step: its words and where it leads ('' for this page) */
const trail = /\/hero-[\w-]+\.html$/.test(page) ? [['🪐 Mars', 'https://malign.io'], ['⭐ Unsung Heroes', 'https://malign.io/heroes.html'], [title, '']]
  : /\/muse-[\w-]+\.html$/.test(page) ? [['🪐 Mars', 'https://malign.io'], ['✨ The muses', 'https://malign.io/muses.html'], [title, '']]
  : !native && /\/(heroes|muses|music|map|roadmap|community)\.html$/.test(page) ? [['🪐 Mars', 'https://malign.io'], [`${where[2]} ${where[0]}`, '']]
  : bookshop ? [['🪐 Mars', 'https://malign.io'], ['📚 Bookshop', '']]
  : native && (cls.contains('shop') || cls.contains('community')) ? [native === 'kids' ? ['🌱 Pip’s garden', 'https://malign.me'] : ['🔧 Pip’s workshop', 'https://malign.tech'], [where[0], '']]
  : page === '/pip-books.html' ? [['🌱 Pip’s garden', 'https://malign.me'], ['📚 Books', '']]
  : /kids-talk\.html$/.test(page) ? [['🌱 Pip’s garden', 'https://malign.me'], ['💬 Talk corner', '']]
  : /teens-talk\.html$/.test(page) ? [['🔧 Pip’s workshop', 'https://malign.tech'], ['💬 Talk corner', '']] : [];
const main = document.querySelector('main');
if (trail.length && main) main.prepend(el('nav', { class: 'vn-crumbs', 'aria-label': 'You are here' }, [el('ol', {}, trail.map(([words, href]) =>
  el('li', {}, [href ? el('a', { href }, [words]) : el('span', { 'aria-current': 'page' }, [words])])))]));
// Back goes one step up the trail (a hero back to all the heroes, a talk corner back to the garden), else to Mars.
const back = /** @type {HTMLAnchorElement | null} */ (hud.querySelector('.vn-back'));
const up = trail.length > 1 ? trail[trail.length - 2] : null;
if (back && up && up[1] !== 'https://malign.io') { back.href = up[1]; back.setAttribute('aria-label', `Back to ${up[0].replace(/^\S+ /, '')}`); }
// A first stop for the keyboard: straight past both bars to the page itself.
if (main) {
  if (!main.id) main.id = 'main';
  const skip = el('a', { class: 'vn-skip', href: `#${main.id}` }, ['Skip to the page']);
  skip.addEventListener('click', (e) => { e.preventDefault(); main.setAttribute('tabindex', '-1'); main.focus(); });
  document.body.prepend(skip);
}

// ---------- turning the page ----------
// Pages that come in a row (the heroes, the muses) turn like a book: the arrow keys, or a swipe to the side.
const turn = document.querySelector('.h-bar');
if (turn) {
  const go = (/** @type {string} */ which) => { const a = /** @type {HTMLAnchorElement | null} */ (turn.querySelector(which)); if (a) a.click(); };
  addEventListener('keydown', (e) => {
    const t = /** @type {Element} */ (e.target);
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || t.closest('input, textarea, select, [contenteditable], dialog, .vn-view')) return;
    if (e.key === 'ArrowLeft') go(document.dir === 'rtl' ? '.h-next' : '.h-prev'); else if (e.key === 'ArrowRight') go(document.dir === 'rtl' ? '.h-prev' : '.h-next');
  });
  let x0 = 0, y0 = 0;
  addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if (e.defaultPrevented || !scrim.hidden || e.touches.length || !(e.target instanceof Element) || !e.target.closest('main')) return;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) go((dx < 0) !== (document.dir === 'rtl') ? '.h-next' : '.h-prev');
  }, { passive: true });
  turn.after(el('p', { class: 'vn-turn-hint' }, ['Turn the page with ← and →. On a phone, swipe.']));
}

// ---------- the flight between places ----------
// A link in the bars to another of Pip's places is a short flight: the stars streak past, then the next site opens
// with #landed on its address, so it greets you with a short landing card instead of the whole opening. The mark is in
// the address only (never sent to a server, never kept), and the next page takes it off again.
const PIP = /(^|\.)malign\.(io|me|tech|shop)$/;
// Every place a flight can start from, by its picture: the landing card says where Pip came from.
const FROM = ['🪐', '🌱', '🔧', '🛍️', '🧭', '🗺️', '💬', '⭐', '✨', '🎵', '📚'];
const FROM_NAME = ['Mars', 'the garden', 'the workshop', 'the shop', 'the journey', 'the map', 'the community', 'the heroes', 'the muses', 'the music', 'the books'];
const warp = el('div', { class: 'vn-warp', 'aria-hidden': 'true' }, [ship('vn-warp-ship')]);
document.body.append(warp);
for (const bar of [top, hud]) bar.addEventListener('click', (event) => {
  const e = /** @type {MouseEvent} */ (event);
  const a = /** @type {HTMLAnchorElement | null} */ (/** @type {Element} */ (e.target).closest('a[href]'));
  if (!a || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0 || a.target) return; // a new tab or window: let the link be a link
  const to = new URL(a.href, location.href);
  if (!(to.origin === location.origin || PIP.test(to.hostname))) return; // somewhere else: an ordinary link
  if (to.origin === location.origin && to.pathname === location.pathname && to.hash) return; // a place on this same page
  if (to.href === location.href || a.getAttribute('aria-current') === 'page' && to.origin === location.origin && to.pathname === location.pathname) { e.preventDefault(); return; } // already here
  e.preventDefault();
  if (bookshop && to.origin === location.origin && to.search !== location.search) { location.assign(to.href); return; }
  if (to.hash.startsWith('#view-')) to.hash = ''; // a flight carries the view in its own marker
  if (!to.hash) to.hash = to.hostname === 'malign.io' && to.pathname === '/' && age ? age // Mars: Pip waits on this age's path
    : `landed-${Math.max(0, FROM.indexOf(where[2]))}${age ? `-${age}` : ''}`; // where Pip flew from, by its picture's place in FROM, and whose view
  if (calm || age === 'seniors') { location.assign(to.href); return; }
  cls.add('vn-warping');
  setTimeout(() => location.assign(to.href), 240);
});
// Coming back with the browser's Back button brings the page back as it was left: put the stars away.
addEventListener('pageshow', () => cls.remove('vn-warping'));

// ---------- the opening ----------
// The first look at a site is a title card, as in the game: "RTPP presents", Violet Night, and where you are, with Pip's
// ship flying past. Arriving from another of Pip's places, only a short landing card. A tap, a key or a moment ends
// it; with less motion asked for, there is none. Nothing is kept to know whether it was seen before.
// Coming to Mars from the age switch (#adults, #seniors…) is a landing too: the crossroads then shows that path.
const flight = /^#landed(?:-(\d+))?(?:-(?:kids|teens|adults|seniors))?$/.exec(location.hash);
const landed = !!flight || (home && /^#(kids|teens|adults|seniors)(-\w+)?$/.test(location.hash));
const came = flight && flight[1] !== undefined ? Number(flight[1]) : -1;
// Replace only the one-off arrival animation. A shared page keeps its view through refresh and history.
if (flight) history.replaceState(history.state, '', location.pathname + location.search + (age && !native ? `#view-${age}` : ''));
// Set real destinations before a click. Never rewrite a link from its previous view, especially after Back.
const shared = [...document.links]
  .filter((a) => (a.hostname === 'malign.io' || a.hostname === 'malign.shop') && (!a.hash || /^#adults-(earth|music)$/.test(a.hash)) && !a.hasAttribute('aria-current'))
  .map((a) => ({ a, href: a.href }));
function showView() {
  age = viewFor(native || shopView, page, location.hash);
  cls.toggle('vn-larger', age === 'seniors');
  const young = age === 'kids' || age === 'teens';
  const now = AGES.find((a) => a.key === age);
  why.hidden = !young || topic === 'map' || reading;
  compact.textContent = `${now?.name || 'View'} ▾`;
  for (const button of [compact, viewButton]) button.setAttribute('aria-label', now ? `Switch view, currently ${now.name}` : 'Switch view');
  /** @type {HTMLElement} */ (viewButton.querySelector('.vn-view-icon')).textContent = now?.icon || '👥';
  /** @type {HTMLElement} */ (viewButton.querySelector('.vn-view-word')).textContent = now?.name || 'View';
  for (const a of AGES) {
    const mine = a.key === age && !(topic === 'shop' && !native && !bookshop);
    const resizeShop = bookshop && (a.key === 'adults' || a.key === 'seniors');
    const locked = !why.hidden && (a.key === 'adults' || a.key === 'seniors');
    const [href, to] = MATCH[topic][a.key];
    const note = mine ? 'You are here' : resizeShop ? 'Keep browsing the books' : reading ? 'Stay on this page' : `To ${to}`;
    for (const container of [ages, drawer]) {
      const link = /** @type {HTMLAnchorElement} */ (container.querySelector(`[data-age="${a.key}"]`));
      link.href = mine ? location.href : resizeShop ? (a.key === 'seniors' ? '/?slow=1' : '/') : reading ? `#view-${a.key}` : href;
      if (mine) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
      if (locked) link.setAttribute('aria-describedby', 'vn-view-why'); else link.removeAttribute('aria-describedby');
      link.classList.toggle('locked', locked);
      /** @type {HTMLElement} */ (link.querySelector('.vn-lock, .vn-view-lock')).hidden = !locked;
      const line = link.querySelector('.vn-view-to');
      if (line) line.textContent = note;
      else {
        link.title = `${a.name}, ${a.who}. ${note}`;
        link.setAttribute('aria-label', link.title);
      }
    }
  }
  for (const { a, href } of shared) {
    const target = viewLink(href, age);
    if (target !== a.href) a.href = target;
  }
  // The first crumb and Back stay in sync after a change of view, refresh or browser history.
  if (!native && trail[0]?.[1] === 'https://malign.io') {
    const [label, href] = returnStop(age);
    const first = document.querySelector('.vn-crumbs a');
    if (first instanceof HTMLAnchorElement) { first.href = href; first.textContent = label; }
    if (back && up === trail[0]) {
      back.href = href;
      back.setAttribute('aria-label', `Back to ${label.replace(/^\S+ /, '')}`);
    }
  }
}
addEventListener('hashchange', showView);
addEventListener('pageshow', showView);
showView();

// One line under the title for each place: what Pip does there.
/** @type {Record<string, string>} */
const TAGLINE = { '🪐': 'A little ghost, alone on Mars, and four ways to Earth', '🌱': 'Plant a seed, wake it up, watch it grow', '🔧': 'Twelve puzzles and a prophecy',
  '🛍️': 'Bring Pip an idea', '🧭': 'Twelve stations from Mars to Earth', '🗺️': 'Every place, on one map', '💬': 'Where people talk about the game',
  '⭐': 'The people this game is made to reach', '✨': 'Who and what inspires the game', '🎵': 'A shrine for SAUL, and tunes made of cells', '📚': 'Read, draw and sing with Pip' };
/** The title, a letter at a time. @param {string} text */
const letters = (text) => [...text].map((ch, i) => el('span', { style: `--i:${i}` }, [ch]));
if (!calm) {
  const from = came >= 0 && came < FROM.length && FROM[came] !== where[2] ? came : -1;
  const card = el('div', { class: `vn-intro${landed ? ' vn-landing' : ''}`, 'aria-hidden': 'true' }, landed
    ? [el('div', { class: 'vn-trip' }, [el('span', { class: 'vn-trip-end' }, [from >= 0 ? FROM[from] : '✦']), el('span', { class: 'vn-trip-line' }, [ship('vn-intro-ship')]), el('span', { class: 'vn-trip-end' }, [where[2]])]),
      el('p', { class: 'vn-intro-kicker' }, [from >= 0 ? `Pip flew from ${FROM_NAME[from]} to` : 'Pip flew to']), el('p', { class: 'vn-intro-place' }, [where[0]])]
    : [el('p', { class: 'vn-intro-kicker' }, ['RTPP presents']), el('p', { class: 'vn-intro-title' }, letters('Violet Night')), ship('vn-intro-ship'),
      el('p', { class: 'vn-intro-place' }, [`${where[2]} ${where[0]}`]), ...(TAGLINE[where[2]] ? [el('p', { class: 'vn-intro-line' }, [TAGLINE[where[2]]])] : []),
      el('p', { class: 'vn-intro-skip' }, ['Tap or press any key to go on'])]);
  document.body.append(card);
  let gone = false;
  const end = () => { if (gone) return; gone = true; card.classList.add('gone'); setTimeout(() => card.remove(), 300); removeEventListener('keydown', end); };
  card.addEventListener('pointerdown', end);
  addEventListener('keydown', end);
  setTimeout(end, landed ? 1400 : 3000);
}

// ---------- the credits ----------
// The same roll on every one of Pip's sites, in the game's words (its end credits): who presents it, who made it,
// who stars in it, and thanks. No links in it, so a kids' page leads nowhere new.
/** @type {[string, string[]][]} */
const ROLL = [
  ['', ['Violet Night']],
  ['Presented by', ['RTPP']],
  ['Created by', ['Life and RTPP']],
  ['Starring', ['Pip, a little ghost from Mars', 'Beep, the robot who always bets the other way', 'The twelve animals of Pip’s journey']],
  ['Rules of life', ['John Conway, 1970']],
  ['Pip’s places', ['🪐 Mars, the crossroads', '🌱 Pip’s garden, for kids', '🔧 Pip’s workshop, for teenagers', '🛍️ Pip’s shop, for ideas', '🧭 Pip’s journey', '🗺️ Pip’s map', '💬 Pip’s talk corners and community']],
  ['The muses', ['SAUL, the maker’s favourite Slovak artist', 'John Conway', 'The Ghost', 'The Mentalist', 'Odin, the All-Father', 'Slovácko', 'Gaia, Mother Earth', 'Tayo, a childhood friend']],
  ['Music', ['Tunes played by a tiny Game of Life, for SAUL']],
  ['Drawn in cells', ['RTPP’s wolf', 'Pip’s ship', 'A symbol for every hero and every muse']],
  ['Built with help from', ['Claude, Codex, Gemini, ChatGPT and other AI helpers']],
  ['Thanks to', ['Everyone who helps Pip land']],
  ['', ['Nothing kept. Nothing sent.', 'Made with love, RTPP 🙏❤️']],
];
/** @type {HTMLDialogElement | null} */
let credits = null;
creditsButton.addEventListener('click', () => {
  if (!credits) {
    const roll = el('div', { class: 'vn-roll' }, [...ROLL.map(([role, lines]) => el('div', { class: 'vn-roll-block' }, [
      ...(role ? [el('p', { class: 'vn-roll-role' }, [role])] : []), ...lines.map((line) => el('p', { class: role ? 'vn-roll-name' : 'vn-roll-big' }, [line]))])),
      el('div', { class: 'vn-roll-block vn-roll-end' }, [ship('vn-roll-ship'), el('p', { class: 'vn-roll-big' }, ['The end… nearly.']), el('p', { class: 'vn-roll-name' }, ['Pip still can’t land on his own.'])]),
      // after the credits, as in the films: one more little scene
      el('div', { class: 'vn-roll-block vn-roll-after' }, [el('p', { class: 'vn-roll-role' }, ['After the credits']),
        el('p', { class: 'vn-roll-line' }, ['🤖 Beep: I bet there is no next part.']), el('p', { class: 'vn-roll-line' }, ['👻 Pip: There is always a next generation.']),
        el('p', { class: 'vn-roll-line' }, ['🤖 Beep: …I bet the other way.'])])]);
    const again = el('button', { class: 'vn-credits-again', type: 'button' }, ['Roll again']);
    const close = el('button', { class: 'vn-credits-close', type: 'button' }, ['Close']);
    again.addEventListener('click', () => { const r = /** @type {HTMLElement} */ (roll); r.classList.remove('rolling'); void r.offsetWidth; r.classList.add('rolling'); });
    credits = /** @type {HTMLDialogElement} */ (el('dialog', { class: 'vn-credits', 'aria-labelledby': 'vn-credits-title' }, [
      el('h2', { id: 'vn-credits-title', class: 'vn-credits-title' }, ['🎬 Credits']), el('div', { class: 'vn-roll-window', tabindex: '0', 'aria-label': 'The credits' }, [roll]),
      el('p', { class: 'vn-credits-hint' }, [calm ? 'Scroll to read.' : 'Point at the roll, or focus it, to pause.']), el('div', { class: 'vn-credits-buttons' }, [...(calm ? [] : [again]), close])]));
    const dialog = credits;
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); }); // a tap on the dark around it closes it too
    dialog.addEventListener('close', () => creditsButton.focus());
    document.body.append(dialog);
  }
  credits.showModal();
  // The roll starts again from the top each time it is opened.
  const roll = /** @type {HTMLElement} */ (credits.querySelector('.vn-roll'));
  roll.classList.remove('rolling'); void roll.offsetWidth; roll.classList.add('rolling');
  /** @type {HTMLElement} */ (credits.querySelector('.vn-credits-close')).focus();
});
