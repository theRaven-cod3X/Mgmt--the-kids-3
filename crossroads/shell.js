// The shell: builds the game's top bar, wave and bottom bar on every one of Pip's sites (shell.css).
// One file, copied as it is into crossroads/ and playground/. It keeps nothing and sends nothing.
// The places in the bottom bar are the page's own list (nav.map) when it has one, moved there, so a kids' page
// still links only where it linked before; a page without one gets Pip's own places.
const PLACES = [['https://malign.io', '🪐', 'Mars'], ['https://malign.me', '🌱', 'Garden'], ['https://malign.tech', '🔧', 'Workshop'], ['https://malign.shop', '🛍️', 'Shop'],
  ['https://malign.io/roadmap.html', '🧭', 'Journey'], ['https://malign.io/community.html', '💬', 'Community']];
const cls = document.body.classList;
const where = cls.contains('kids') ? ['Pip’s garden', 'https://malign.me'] : cls.contains('teens') ? ['Pip’s workshop', 'https://malign.tech'] : cls.contains('shop') ? ['Pip’s shop', 'https://malign.shop']
  : cls.contains('community') ? ['Pip’s community', ''] : document.querySelector('.sky') ? ['Pip on Mars', 'https://malign.io'] : /community/.test(location.pathname) ? ['Pip’s community', 'https://malign.io/community.html'] : ['Pip’s journey', 'https://malign.io/roadmap.html'];
const night = !!document.querySelector('.sky') || cls.contains('journey');
const home = !!document.querySelector('.sky');
/** @param {string} tag @param {Record<string, string>} attrs @param {(Node | string)[]} [kids] */
const el = (tag, attrs, kids = []) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...kids); return n; };

cls.add('has-shell'); if (night) cls.add('vn-night');
const names = el('span', { class: 'vn-names' }, [el('span', { class: 'vn-name' }, ['Violent Night']), el('span', { class: 'vn-status' }, [where[0]])]);
const top = el('header', { class: 'vn-top' }, [el('div', { class: 'vn-bar' }, [
  el('a', { class: 'vn-brand', href: 'https://malign.io', 'aria-label': `Violent Night, ${where[0]}. To the crossroads` }, [el('img', { src: 'ring.svg', alt: '', width: '48', height: '48' }), names]),
  el('a', { class: 'vn-square', href: 'https://malign.io', 'aria-label': 'Mars: choose your path', title: 'Mars: choose your path' }, ['🪐'])]),
  el('div', { class: 'vn-wave', 'aria-hidden': 'true' })]);

let places = /** @type {HTMLElement | null} */ (document.querySelector('nav.map'));
if (places) { const title = document.querySelector('.map-title'); if (title) title.remove(); places.classList.add('vn-places'); }
else places = el('nav', { class: 'map vn-places', 'aria-label': 'Pip’s places' }, PLACES.map(([href, icon, name]) => el('a', href === where[1] ? { href, 'aria-current': 'page' } : { href }, [`${icon} ${name}`])));
const hud = el('footer', { class: 'vn-hud' }, home ? [places] : [
  el('a', { class: 'vn-back', href: 'https://malign.io', 'aria-label': 'Back to Mars, the crossroads' }, [(() => { const s = el('span', {}); s.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'; return /** @type {Node} */ (s.firstChild); })(), 'Back']),
  places]);
document.body.prepend(top); document.body.append(hud);
// On the crossroads the footer's links to Pip's places now live in the bottom bar: the same links, in one place.
if (home) { const there = new Set([...places.querySelectorAll('a')].map((a) => a.getAttribute('href'))); for (const a of document.querySelectorAll('.foot .links a, .foot > a')) { const href = a.getAttribute('href') || ''; if (there.has(href) || there.has(new URL(href, 'https://malign.io/').href)) a.remove(); } }
// The page keeps clear of both bars, whatever their height on this screen.
const fit = () => { document.documentElement.style.setProperty('--vn-top', `${top.offsetHeight}px`); document.documentElement.style.setProperty('--vn-hud', `${hud.offsetHeight}px`); };
new ResizeObserver(fit).observe(top); new ResizeObserver(fit).observe(hud); fit();
