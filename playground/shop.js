// Shared header for the entrance and the separately hosted adult bookshop.
import { bookInPageLanguage } from './life-toy.js';
import { seasonLine } from './season.js';
import { mountHelp } from './pip-help.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
$('season').textContent = seasonLine();
const front = document.querySelector('.shop-front');
if (front) {
  // The window's front cover speaks the page's language; a neighbour in the same language makes room for the English one.
  front.querySelector(`.cover:not(.cover-front).cover-${document.documentElement.lang.toUpperCase()}`)?.setAttribute('class', 'cover cover-EN');
  bookInPageLanguage(front, '.shop-free h2');
}
// An older Caddy configuration also rewrites both youth shop roots to the entrance.
// Use the idea box on those hosts while the operator installs the new routes.
if (location.hostname === 'shop.malign.me' || location.hostname === 'shop.malign.tech') {
  location.replace('/ideas.html');
} else if (document.getElementById('book-list')) {
  // Only the separately served bookshop includes a book list.
  mountHelp({ audience: 'adults' });
  // Once the shelves are filled, the free Little Book wears its cover in the page's language there too.
  addEventListener('DOMContentLoaded', () => {
    for (const book of document.querySelectorAll('.shelf-book:has(.cover-EN), .open-book:has(.cover-EN)')) bookInPageLanguage(book, '.book-name');
  }, { once: true });
} else {
  mountHelp({ audience: 'kids' });
}
