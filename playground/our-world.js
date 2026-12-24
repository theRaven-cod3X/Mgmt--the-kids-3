// Puts the one shared world on the garden's and the workshop's page: the same game the adults play, with this page's
// words and pace. It lives in this page only. Nothing is kept and nothing is sent.
import { sharedWorld } from './shared-world.js';

const place = /** @type {HTMLElement} */ (document.getElementById('shared-world'));
const view = document.body.classList.contains('kids') ? 'kids' : 'teens';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const page = /** @type {HTMLElement} */ (place.parentElement), own = /** @type {HTMLElement} */ (document.getElementById('own-title'));
// The main game takes the screen, and Pip's other games come right under it. The page's own board is for practice: it
// waits in the game menu, and opens by itself for a link or a button that leads there.
const games = page.querySelector('.pip-games');
if (games) place.after(games);
const practise = () => page.classList.remove('practice-closed');
const led = () => { const to = location.hash.length > 1 && document.getElementById(location.hash.slice(1)); if (to && to.closest('.own-board, .play-pair')) { practise(); requestAnimationFrame(() => to.scrollIntoView()); } };
page.classList.add('practice-closed');
page.addEventListener('click', (e) => {
  const from = e.target instanceof Element ? e.target.closest('button, a') : null;
  if (from && !from.closest('#shared-world, .pip-games')) practise();
}, true);
addEventListener('hashchange', led);
led();
const menu = () => {
  const open = document.createElement('a');
  open.className = 'btn'; open.href = '#own-title'; open.textContent = own.textContent;
  open.addEventListener('click', (e) => { e.preventDefault(); practise(); setTimeout(() => (own.closest('.own-board') || own).scrollIntoView()); }); // after the menu has closed
  return [open];
};
place.append(sharedWorld({ view, calm, menu }).el);
