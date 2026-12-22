// Puts the one shared world on the garden's and the workshop's page: the same game the adults play, with this page's
// words and pace. It lives in this page only. Nothing is kept and nothing is sent.
import { sharedWorld } from './shared-world.js';

const place = /** @type {HTMLElement} */ (document.getElementById('shared-world'));
const view = document.body.classList.contains('kids') ? 'kids' : 'teens';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
place.append(sharedWorld({ view, calm }).el);
