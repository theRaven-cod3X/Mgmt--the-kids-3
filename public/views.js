// Only presentation travels with a link. Never copy player IDs, invites or a fragment into another origin.
import { SITES } from './config.js';
import { carryLanguage, plainPath } from './flags.js';

// The books, authenticity guide and community are public adult pages. A
// visitor following their support link may have no unlocked game profile.
/** @param {boolean} large */
export function adultHelpLinks(large) {
  const view = large ? '?slow=1' : '';
  return { life: './' + view, donate: 'support.html' + view };
}

/** @param {string} route @param {'kids' | 'teens'} age */
export function youthDestination(route, age) {
  const home = SITES[age];
  if (route === 'stations') return home + (age === 'kids' ? '/#seeds-title' : '/#stations-title');
  if (route === 'inbox') return home + '/' + age + '-talk.html';
  if (route === 'manual' && age === 'kids') return home + '/pip-books.html';
  if (route === 'donate') return age === 'kids' ? 'https://shop.malign.me' : 'https://shop.malign.tech';
  return home;
}

/** Carry the larger view only to another presentation page. Leave downloads, external sites,
 * the current section and explicit view choices alone.
 * @param {URL} to @param {string} origin */
export function largerLink(to, origin) {
  // The makers' pages on malign.me are for every age and take the larger print, as the crossroads do.
  const makers = to.origin === SITES.kids && to.pathname.startsWith('/makers/');
  if ((to.origin === SITES.crossroads || makers) && /^(?:#(?:view-)?adults)?$/.test(to.hash)) {
    to.searchParams.set('slow', '1');
    // The rooftop is the young adults' page: it stays theirs in larger print.
    if (plainPath(to.pathname) !== '/rooftop.html') to.hash = ['/', '/map.html'].includes(plainPath(to.pathname)) ? 'adults' : 'view-adults';
  } else if (to.origin === SITES.raven && !to.search && !to.username && !to.password &&
             ['/', '/author.html', '/roadmap.html'].includes(plainPath(to.pathname))) {
    to.hostname = new URL(SITES.ravenLarge).hostname;
  } else if (to.href === 'https://shop.gameoflife.digital/') {
    to.search = '?slow=1';
  } else if (to.origin === origin) {
    // Change the reading link, never a printed code, existing query or signed destination.
    if (plainPath(to.pathname) === '/codes.html' && !to.search && !to.hash) to.search = '?slow=1';
    if (/^\/(dao|support|office|project-guides)\.html$/.test(plainPath(to.pathname)) && !to.search) to.search = '?slow=1';
    if (/^\/(forum|wiki)\.html$/.test(plainPath(to.pathname))) {
      to.searchParams.set('slow', '1');
      if (!to.hash) to.hash = 'larger';
    }
    if (/^\/(?:index\.html|books\.html|community\.html|chamber\.html|patrons?(-[a-z]+)?\.html|senate\.html|senator-[a-z]+\.html)?$/.test(plainPath(to.pathname))) to.searchParams.set('slow', '1');
  }
  return to.href;
}

/** One of Pip's shared pages on Mars, in the adults' view and the size this player reads in.
 * @param {string} page such as 'music.html', or '' for Mars itself @param {boolean} large */
export function marsPage(page, large) {
  return SITES.crossroads + '/' + page + (large ? '?slow=1' : '') + (['', 'map.html'].includes(page) ? '#adults' : '#view-adults');
}

/** Pip's page for young adults, 18 to 24. @param {boolean} large */
export const rooftopPage = large => SITES.crossroads + '/rooftop.html' + (large ? '?slow=1' : '');

/** A dedicated public path, independent of the current game URL, invitation or section.
 * @param {boolean} large */
export const roadmapUrl = large => (large ? SITES.ravenLarge : SITES.raven) + '/roadmap.html';

// Decoration only. The original anchor still handles the destination, referrer policy and history.
const flightSites = new Set([SITES.raven, SITES.crossroads, SITES.kids, SITES.teens, SITES.shop,
  'https://shop.gameoflife.digital', 'https://shop.malign.me', 'https://shop.malign.tech']);
/** @param {URL} from @param {URL} to */
export function flightDestination(from, to) {
  if (to.username || to.password || to.search) return false;
  // Consecutive letters are pages in the same book.
  const patron = /^\/patron-[a-z-]+\.html$/;
  if (to.origin === from.origin && patron.test(plainPath(from.pathname)) && patron.test(plainPath(to.pathname))) return false;
  if (to.origin === from.origin || to.origin === SITES.crypto || to.origin === 'https://www.gameoflife.digital') {
    return (from.origin !== to.origin || plainPath(from.pathname) !== plainPath(to.pathname)) &&
      /^\/(?:(?:index|books|codes|community|dao|support|forum|wiki|patrons|patron-[a-z-]+|project-guides)\.html)?$/.test(plainPath(to.pathname));
  }
  if (to.origin === SITES.wiki || to.origin === SITES.forum) return to.pathname === '/' || (to.origin === SITES.wiki && to.pathname === '/wiki/Charter');
  return flightSites.has(to.origin) && /^\/(?:[a-z0-9-]+\.html)?$/.test(plainPath(to.pathname));
}

/** Leave native navigation and the game's own pagehide lock untouched, even on a slow connection.
 * @param {boolean} [arriving] */
export function setupFlights(arriving = false) {
  const body = document.body;
  const calm = () => document.hidden || document.documentElement.matches('.calm, .slow') ||
    new URLSearchParams(location.search).get('slow') === '1' ||
    matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)').matches;
  body.classList.add('flight-ready');
  carryLanguage();
  if (arriving && !calm()) {
    const entry = /** @type {PerformanceNavigationTiming | undefined} */ (performance.getEntriesByType('navigation')[0]);
    if (!entry || entry.type === 'navigate') body.classList.add('flight-in');
  }
  /** @param {AnimationEvent} event */
  const finish = event => {
    if (event.target !== body) return;
    if (event.animationName === 'ship-leaves') body.classList.remove('flight-out');
    if (event.animationName === 'ship-arrives') body.classList.remove('flight-in');
  };
  body.addEventListener('animationend', finish);
  body.addEventListener('animationcancel', finish);
  addEventListener('pagehide', () => body.classList.remove('flight-in', 'flight-out'));
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!(link instanceof HTMLAnchorElement) || (link.target && link.target !== '_self') ||
        link.hasAttribute('download') || link.relList.contains('external') || calm()) return;
    if (!link.hostname || !flightDestination(new URL(location.href), new URL(link.href))) return;
    body.classList.remove('flight-in');
    body.classList.add('flight-out');
  });
}

// The books, community and standalone tools use the same presentation preference.
export function applyReadingView() {
  const slow = new URLSearchParams(location.search).get('slow') === '1';
  carryLanguage();
  if (slow) {
    document.documentElement.classList.add('slow', 'calm');
    for (const link of document.querySelectorAll('a[href]')) {
      if (!(link instanceof HTMLAnchorElement) || link.closest('.views') || link.getAttribute('href')?.startsWith('#')) continue;
      link.href = largerLink(new URL(link.href), location.origin);
    }
  }
  return slow;
}

// The static links remain usable without scripting. On pages with a script, preserve the
// current book, patron or other section when following either adult view in a new tab.
export function setupViews(arriving = true) {
  const drawer = document.querySelector('details.views');
  if (!(drawer instanceof HTMLDetailsElement)) return;
  const slow = applyReadingView();
  setupFlights(arriving);
  const mark = () => {
    for (const link of drawer.querySelectorAll('a[data-slow]')) {
      if (!(link instanceof HTMLAnchorElement)) continue;
      if (plainPath(location.pathname) !== '/support.html') link.hash = location.hash;
      if (link.dataset.slow === (slow ? '1' : '0')) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  };
  mark();
  addEventListener('hashchange', mark);
  drawer.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && drawer.open) {
      drawer.open = false;
      drawer.querySelector('summary')?.focus();
    }
  });
  document.addEventListener('click', (event) => {
    if (event.target instanceof Node && !drawer.contains(event.target)) drawer.open = false;
  });
}
