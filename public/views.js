// Only presentation travels with a link. Never copy player IDs, invites or a fragment into another origin.
import { SITES } from './config.js';

/** @param {string} route @param {'kids' | 'teens'} age */
export function youthDestination(route, age) {
  const home = SITES[age];
  if (route === 'inbox') return home + '/' + age + '-talk.html';
  if (route === 'manual' && age === 'kids') return home + '/pip-books.html';
  if (route === 'donate') return age === 'kids' ? 'https://shop.malign.me' : 'https://shop.malign.tech';
  return home;
}

/** Carry the larger view only to another presentation page. Leave downloads, external sites,
 * the current section and explicit view choices alone.
 * @param {URL} to @param {string} origin */
export function seniorLink(to, origin) {
  if (to.origin === SITES.crossroads && !to.hash) {
    to.hash = ['/', '/map.html'].includes(to.pathname) ? 'seniors' : 'view-seniors';
  } else if (to.href === 'https://shop.gameoflife.digital/') {
    to.search = '?slow=1';
  } else if (to.origin === origin) {
    if (/^\/(forum|wiki)\.html$/.test(to.pathname)) {
      to.searchParams.set('slow', '1');
      if (!to.hash) to.hash = 'seniors';
    }
    if (/^\/(?:index\.html|books\.html|community\.html|patrons?(-[a-z]+)?\.html)?$/.test(to.pathname)) to.searchParams.set('slow', '1');
  }
  return to.href;
}

// The static links remain usable without scripting. On pages with a script, preserve the
// current book, patron or other section when following either adult view in a new tab.
export function setupViews() {
  const drawer = document.querySelector('details.views');
  if (!(drawer instanceof HTMLDetailsElement)) return;
  const slow = new URLSearchParams(location.search).get('slow') === '1';
  if (slow) {
    document.documentElement.classList.add('slow', 'calm');
    for (const link of document.querySelectorAll('a[href]')) {
      if (!(link instanceof HTMLAnchorElement) || link.closest('.views') || link.getAttribute('href')?.startsWith('#')) continue;
      link.href = seniorLink(new URL(link.href), location.origin);
    }
  }
  const mark = () => {
    for (const link of drawer.querySelectorAll('a[data-slow]')) {
      if (!(link instanceof HTMLAnchorElement)) continue;
      link.hash = location.hash;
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
