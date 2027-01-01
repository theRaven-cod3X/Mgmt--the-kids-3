// The address chooses an island to display; without one it is the island of the age group that this device keeps. All destinations are ordinary links in the
// document, including the routes through Mars. The map never opens a destination for you.
import { seasonLine } from './season.js';
import { islandFor } from './map-lights.js';
import { partyOpen } from './party-day.js';
import { keptAge } from './passport-store.js';

/** @type {HTMLElement} */ (document.getElementById('season')).textContent = seasonLine();
// The first party begins on Pip's birthday, and its door stays on the map from then on.
/** @type {HTMLElement} */ (document.getElementById('party-stop')).hidden = !partyOpen();
const islands = /** @type {HTMLElement[]} */ ([...document.querySelectorAll('.m-island')]);
const picks = /** @type {HTMLAnchorElement[]} */ ([...document.querySelectorAll('.m-pick a')]);

function light() {
  const key = islandFor(location.hash, keptAge());
  for (const island of islands) {
    island.hidden = island.id !== key;
    island.classList.toggle('lit', !island.hidden);
  }
  for (const pick of picks) pick.setAttribute('aria-current', String(pick.hash === '#' + key));
}

// A hidden fragment target cannot take native focus. Reveal it first, then put the
// reader at its heading. Leave initial loads and restored pages to the browser.
addEventListener('hashchange', () => {
  light();
  if (picks.some((pick) => pick.hash === location.hash)) {
    const heading = document.querySelector('.m-island.lit h2');
    if (heading instanceof HTMLElement) {
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: 'start' });
    }
  }
});
addEventListener('pageshow', light);
light();

// Jump back to the selector without losing the island in the URL or adding a history entry.
for (const back of document.querySelectorAll('.m-back')) {
  back.addEventListener('click', (event) => {
    if (!(event instanceof MouseEvent) || event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const pick = picks.find((link) => link.getAttribute('aria-current') === 'true');
    if (pick) {
      event.preventDefault();
      pick.focus({ preventScroll: true });
      pick.closest('nav')?.scrollIntoView({ block: 'nearest' });
    }
  });
}
