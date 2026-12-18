// Shared header for the entrance and the separately hosted adult bookshop.
import { PIP } from './life-toy.js';
import { seasonLine } from './season.js';
import { mountHelp } from './pip-help.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
$('pip').innerHTML = PIP;
$('season').textContent = seasonLine();
// An older Caddy configuration also rewrites both youth shop roots to the entrance.
// Use the idea box on those hosts while the operator installs the new routes.
if (location.hostname === 'shop.malign.me' || location.hostname === 'shop.malign.tech') {
  location.replace('/ideas.html');
} else if (document.getElementById('book-list')) {
  // Only the separately served bookshop includes a book list.
  mountHelp({ audience: 'adults' });
} else {
  mountHelp({ audience: 'kids' });
}
