// The map uses ordinary fragment links. The active island changes the list of stops,
// never eligibility to enter one. Adult routes still wait for confirmation on Mars.
import { seasonLine } from './season.js';
import { viewFor } from './navigation.js';

/** @type {HTMLElement} */ (document.getElementById('season')).textContent = seasonLine();
const islands = /** @type {HTMLElement[]} */ ([...document.querySelectorAll('.m-island')]);
const picks = /** @type {HTMLAnchorElement[]} */ ([...document.querySelectorAll('.m-pick a')]);

function light() {
  const view = viewFor('', '/map.html', location.hash);
  const key = view || 'everyone';
  const selected = islands.find(island => island.id === key);
  for (const island of islands) {
    island.hidden = island !== selected;
    island.classList.toggle('lit', island === selected);
  }
  for (const pick of picks) pick.setAttribute('aria-current', String(pick.hash === '#' + key));
  if (view || location.hash === '#everyone') return selected;
}

// A hidden fragment target cannot take native focus. Restore the same next Tab stop
// as an ordinary section link, without disturbing restored positions on pageshow.
addEventListener('hashchange', () => {
  const island = light();
  if (!island) return;
  island.focus({ preventScroll: true });
  island.scrollIntoView({ block: 'start' });
});
addEventListener('pageshow', light);
light();
