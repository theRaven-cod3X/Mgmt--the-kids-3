// Shared header for the entrance and the separately hosted adult bookshop.
import { PIP, bookInPageLanguage } from './life-toy.js';
import { seasonLine } from './season.js';
import { mountHelp } from './pip-help.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
$('pip').innerHTML = PIP;
$('season').textContent = seasonLine();
const free = document.querySelector('.shop-feature');
if (free) bookInPageLanguage(free, '.feature-words b');
// An older Caddy configuration also rewrites both youth shop roots to the entrance.
// Use the idea box on those hosts while the operator installs the new routes.
if (location.hostname === 'shop.malign.me' || location.hostname === 'shop.malign.tech') {
  location.replace('/ideas.html');
} else if (document.getElementById('book-list')) {
  // Only the separately served bookshop includes a book list.
  mountHelp({ audience: 'adults' });
  // Once the shelves are filled, the free Little Book wears its cover in the page's language there too.
  addEventListener('DOMContentLoaded', () => {
    for (const book of document.querySelectorAll('.free-list .book-entry:has(.cover)')) bookInPageLanguage(book, 'h3');
  }, { once: true });
} else {
  mountHelp({ audience: 'kids' });
}
