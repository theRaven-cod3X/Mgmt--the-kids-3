// Pip's map (malign.io/map.html): every place of Violent Night, one island for each age. The links are plain links
// in the page, so it works without this script; the script only lights the island the address names (#kids, ...),
// as the age switch on every site (shell.js) and the buttons above the islands ask. It keeps nothing and sends nothing.
import { seasonLine } from './season.js';

/** @type {HTMLElement} */ (document.getElementById('season')).textContent = seasonLine();
const islands = /** @type {HTMLElement[]} */ ([...document.querySelectorAll('.m-island')]);
const picks = /** @type {HTMLAnchorElement[]} */ ([...document.querySelectorAll('.m-pick a')]);
function light() {
  const key = location.hash.slice(1);
  for (const island of islands) island.classList.toggle('lit', island.id === key);
  for (const pick of picks) pick.setAttribute('aria-current', String(pick.hash === location.hash));
}
addEventListener('hashchange', light);
light();
