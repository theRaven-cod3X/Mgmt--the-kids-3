// The shell: builds the game's top bar, wave and bottom bar on every one of Pip's sites (shell.css).
// One file, copied as it is into crossroads/ and playground/. It keeps nothing and sends nothing.
// The places in the bottom bar are the page's own list (nav.map) when it has one, moved there, so a kids' page
// still links only where it linked before; a page without one gets Pip's own places.
// On top of that, the same for every site: the age switch (who's flying?), a short opening card, a short flight
// between places, the bottom bar drawn as a flight map with Pip's ship where you are, and the credits.
import { saucer } from './pip-help.js';

const PLACES = [['https://malign.io', '🪐', 'Mars'], ['https://malign.me', '🌱', 'Garden'], ['https://malign.tech', '🔧', 'Workshop'], ['https://malign.shop', '🛍️', 'Shop'],
  ['https://malign.io/roadmap.html', '🧭', 'Journey'], ['https://malign.io/map.html', '🗺️', 'Map'], ['https://malign.io/community.html', '💬', 'Community']];
const cls = document.body.classList;
const where = /talk\.html$/.test(location.pathname) ? ['Pip’s talk corner', '', '💬'] : cls.contains('kids') ? ['Pip’s garden', 'https://malign.me', '🌱'] : cls.contains('teens') ? ['Pip’s workshop', 'https://malign.tech', '🔧'] : cls.contains('shop') ? ['Pip’s shop', 'https://malign.shop', '🛍️']
  : cls.contains('community') ? ['Pip’s community', '', '💬'] : document.querySelector('.sky') ? ['Pip on Mars', 'https://malign.io', '🪐'] : /map\.html$/.test(location.pathname) ? ['Pip’s map', 'https://malign.io/map.html', '🗺️'] : /muse-|muses\.html$/.test(location.pathname) ? ['The muses', 'https://malign.io/muses.html', '✨'] : /hero/.test(location.pathname) ? ['Pip’s heroes', 'https://malign.io/heroes.html', '⭐']
  : /music\.html$/.test(location.pathname) ? ['The muse and the music', 'https://malign.io/music.html', '🎵'] : /community/.test(location.pathname) ? ['Pip’s community', 'https://malign.io/community.html', '💬'] : ['Pip’s journey', 'https://malign.io/roadmap.html', '🧭'];
const night = !!document.querySelector('.sky') || cls.contains('journey');
const home = !!document.querySelector('.sky');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** @param {string} tag @param {Record<string, string>} attrs @param {(Node | string)[]} [kids] */
const el = (tag, attrs, kids = []) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...kids); return n; };
/** An SVG drawing from the page's own markup (Pip's ship), as one node. @param {string} viewBox @param {string} inner @param {string} className */
const drawing = (viewBox, inner, className) => { const box = document.createElement('span'); box.innerHTML = `<svg class="${className}" viewBox="${viewBox}" aria-hidden="true" focusable="false">${inner}</svg>`; return /** @type {Node} */ (box.firstChild); };
const ship = (/** @type {string} */ className) => drawing('-52 -42 104 78', saucer(), className);

// ---------- who's flying? the age switch ----------
// Four ages, the crossroads' four flight paths. Kids and teenagers have their own sites and go straight there. The
// adults' and seniors' game is never linked from here: those two lead to Mars, where Pip waits on that flight path
// and a grown-up taps it. On a kids' or a teenagers' page they wear a padlock and say so.
const AGES = [
  { key: 'kids', icon: '🌱', name: 'Kids', who: 'under 13', to: 'https://malign.me' },
  { key: 'teens', icon: '🔧', name: 'Teens', who: '13 to 17', to: 'https://malign.tech' },
  { key: 'adults', icon: '🎮', name: 'Adults', who: '18 and over', to: 'https://malign.io/#adults' },
  { key: 'seniors', icon: '🫖', name: 'Seniors', who: 'slow and big', to: 'https://malign.io/#seniors' },
];
// The page's own age: the garden and the workshop say it, and so does the shop on an age's own name (shop.malign.me).
const host = location.hostname;
const age = cls.contains('kids') || host.endsWith('malign.me') ? 'kids' : cls.contains('teens') || host.endsWith('malign.tech') ? 'teens' : '';
const young = age === 'kids' || age === 'teens';
const ages = el('nav', { class: 'vn-ages', 'aria-label': 'Who’s flying? Choose an age' }, [el('span', { class: 'vn-ages-ask', 'aria-hidden': 'true' }, ['Who’s flying?']),
  ...AGES.map((a) => {
    const locked = young && (a.key === 'adults' || a.key === 'seniors');
    const label = a.key === age ? `${a.name}, ${a.who}: you are here` : locked ? `${a.name}, ${a.who}: for grown-ups, chosen on Mars` : `${a.name}, ${a.who}: fly there`;
    const attrs = { class: `vn-age${locked ? ' locked' : ''}`, href: a.to, 'aria-label': label, title: label, 'data-age': a.key, ...(a.key === age ? { 'aria-current': 'page' } : {}) };
    return el('a', attrs, [el('span', { class: 'vn-age-icon', 'aria-hidden': 'true' }, [a.icon]), ...(locked ? [el('span', { class: 'vn-lock', 'aria-hidden': 'true' }, ['🔒'])] : []), el('span', { class: 'vn-age-name' }, [a.name])]);
  })]);

cls.add('has-shell'); if (night) cls.add('vn-night');
const names = el('span', { class: 'vn-names' }, [el('span', { class: 'vn-name' }, ['Violent Night']), el('span', { class: 'vn-status' }, [where[0]])]);
const top = el('header', { class: 'vn-top' }, [el('div', { class: 'vn-bar' }, [
  el('a', { class: 'vn-brand', href: 'https://malign.io', 'aria-label': `Violent Night, ${where[0]}. To the crossroads` }, [el('img', { src: 'ring.svg', alt: '', width: '48', height: '48' }), names]),
  ages]),
  el('div', { class: 'vn-wave', 'aria-hidden': 'true' })]);

let places = /** @type {HTMLElement | null} */ (document.querySelector('nav.map'));
if (places) { const title = document.querySelector('.map-title'); if (title) title.remove(); places.classList.add('vn-places'); }
else places = el('nav', { class: 'map vn-places', 'aria-label': 'Pip’s places' }, PLACES.map(([href, icon, name]) => el('a', href === where[1] ? { href, 'aria-current': 'page' } : { href }, [`${icon} ${name}`])));
// The flight map: the places are stops on Pip's dotted route, and his ship sits on the stop where you are.
places.classList.add('vn-route');
const here = places.querySelector('a[aria-current="page"]');
if (here) here.prepend(ship('vn-here'));
// On a narrow screen the route scrolls sideways: start with Pip's stop in view.
const centre = () => { if (here instanceof HTMLElement && places) places.scrollLeft += here.getBoundingClientRect().left - places.getBoundingClientRect().left - (places.clientWidth - here.offsetWidth) / 2; };
const creditsButton = el('button', { class: 'vn-credits-open', type: 'button', 'aria-haspopup': 'dialog', title: 'Credits: who made Pip’s places' }, [el('span', { 'aria-hidden': 'true' }, ['🎬']), el('span', { class: 'vn-credits-word' }, ['Credits'])]);
const hud = el('footer', { class: 'vn-hud' }, home ? [places, creditsButton] : [
  el('a', { class: 'vn-back', href: 'https://malign.io', 'aria-label': 'Back to Mars, the crossroads' }, [drawing('0 0 24 24', '<path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>', 'vn-back-arrow'), 'Back']),
  places, creditsButton]);
document.body.prepend(top); document.body.append(hud);
// On the crossroads the footer's links to Pip's places now live in the bottom bar: the same links, in one place.
if (home) { const there = new Set([...places.querySelectorAll('a')].map((a) => a.getAttribute('href'))); for (const a of document.querySelectorAll('.foot .links a, .foot > a')) { const href = a.getAttribute('href') || ''; if (there.has(href) || there.has(new URL(href, 'https://malign.io/').href)) a.remove(); } }
// The page keeps clear of both bars, whatever their height on this screen.
const fit = () => { document.documentElement.style.setProperty('--vn-top', `${top.offsetHeight}px`); document.documentElement.style.setProperty('--vn-hud', `${hud.offsetHeight}px`); };
new ResizeObserver(fit).observe(top); new ResizeObserver(fit).observe(hud); fit(); centre();

// ---------- the flight between places ----------
// A link in the bars to another of Pip's places is a short flight: the stars streak past, then the next site opens
// with #landed on its address, so it greets you with a short landing card instead of the whole opening. The mark is in
// the address only (never sent to a server, never kept), and the next page takes it off again.
const PIP = /(^|\.)malign\.(io|me|tech|shop)$/;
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
  if (!to.hash) to.hash = 'landed';
  if (calm) { location.assign(to.href); return; }
  cls.add('vn-warping');
  setTimeout(() => location.assign(to.href), 420);
});
// Coming back with the browser's Back button brings the page back as it was left: put the stars away.
addEventListener('pageshow', () => cls.remove('vn-warping'));

// ---------- the opening ----------
// The first look at a site is a title card, as in the game: "RTPP presents", Violent Night, and where you are, with Pip's
// ship flying past. Arriving from another of Pip's places, only a short landing card. A tap, a key or a moment ends
// it; with less motion asked for, there is none. Nothing is kept to know whether it was seen before.
// Coming to Mars from the age switch (#adults, #seniors…) is a landing too: the crossroads then shows that path.
const landed = location.hash === '#landed' || (home && /^#(kids|teens|adults|seniors)$/.test(location.hash));
if (location.hash === '#landed') history.replaceState(history.state, '', location.pathname + location.search);
if (!calm) {
  const card = el('div', { class: `vn-intro${landed ? ' vn-landing' : ''}`, 'aria-hidden': 'true' }, landed
    ? [ship('vn-intro-ship'), el('p', { class: 'vn-intro-kicker' }, ['Pip flew to']), el('p', { class: 'vn-intro-place' }, [`${where[2]} ${where[0]}`])]
    : [el('p', { class: 'vn-intro-kicker' }, ['RTPP presents']), el('p', { class: 'vn-intro-title' }, ['Violent Night']), ship('vn-intro-ship'),
      el('p', { class: 'vn-intro-place' }, [`${where[2]} ${where[0]}`]), el('p', { class: 'vn-intro-skip' }, ['Tap to go on'])]);
  document.body.append(card);
  let gone = false;
  const end = () => { if (gone) return; gone = true; card.classList.add('gone'); setTimeout(() => card.remove(), 300); removeEventListener('keydown', end); };
  card.addEventListener('pointerdown', end);
  addEventListener('keydown', end);
  setTimeout(end, landed ? 1100 : 2400);
}

// ---------- the credits ----------
// The same roll on every one of Pip's sites, in the game's words (its end credits): who presents it, who made it,
// who stars in it, and thanks. No links in it, so a kids' page leads nowhere new.
/** @type {[string, string[]][]} */
const ROLL = [
  ['', ['Violent Night']],
  ['Presented by', ['RTPP']],
  ['Created by', ['Life and RTPP']],
  ['Starring', ['Pip, a little ghost from Mars', 'Beep, the robot who always bets the other way', 'The twelve animals of Pip’s journey']],
  ['Rules of life', ['John Conway, 1970']],
  ['Pip’s places', ['🪐 Mars, the crossroads', '🌱 Pip’s garden, for kids', '🔧 Pip’s workshop, for teenagers', '🛍️ Pip’s shop, for ideas']],
  ['Drawn in cells', ['RTPP’s wolf']],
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
      el('div', { class: 'vn-roll-block vn-roll-end' }, [ship('vn-roll-ship'), el('p', { class: 'vn-roll-big' }, ['The end… nearly.']), el('p', { class: 'vn-roll-name' }, ['Pip still can’t land on his own.'])])]);
    const close = el('button', { class: 'vn-credits-close', type: 'button' }, ['Close']);
    credits = /** @type {HTMLDialogElement} */ (el('dialog', { class: 'vn-credits', 'aria-labelledby': 'vn-credits-title' }, [
      el('h2', { id: 'vn-credits-title', class: 'vn-credits-title' }, ['🎬 Credits']), el('div', { class: 'vn-roll-window', tabindex: '0', 'aria-label': 'The credits' }, [roll]), close]));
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
