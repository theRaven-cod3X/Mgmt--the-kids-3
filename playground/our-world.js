// Puts the one shared world on the garden's and the workshop's page: the same game the adults play, with this page's
// words and pace. It lives in this page only, and nothing is sent. Only a
// planet that somebody names stays, on this device.
import { sharedWorld } from './shared-world.js';
import { planetShelf } from './garden-saves.js';

const place = /** @type {HTMLElement} */ (document.getElementById('shared-world'));
const view = document.body.classList.contains('kids') ? 'kids' : 'teens';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
// The main game fills the first view of the page. The page's own board is for practice and has a view of its own
// (shell.js): the row under the game leads there, and so does the game menu.
const own = /** @type {HTMLElement} */ (document.getElementById('own-title'));
const practice = own.closest('[data-screen]')?.getAttribute('data-screen')?.split(' ')[0];
const menu = () => {
  const open = document.createElement('a');
  open.className = 'btn'; open.href = '#' + practice; open.textContent = own.textContent;
  return [open];
};
place.append(sharedWorld({ view, calm, menu, shelf: planetShelf }).el);
