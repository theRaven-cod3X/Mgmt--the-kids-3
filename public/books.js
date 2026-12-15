// The books' home on gameoflife.digital: one card per book in the catalogue (BOOKS in config.js), each with its own
// address (books.html#gaia), and the print qualities with the prices they set. Nothing is sent anywhere.
import { BOOKS } from './config.js';
import { PRINT_LEVELS, SIGNED_EDITION, priceText } from './tags.js';
import { mountHelp } from './pip-help.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
/** @param {string} tag @param {Record<string, string>} [attrs] @param {(Node | string)[]} [children] */
const el = (tag, attrs = {}, children = []) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...children); return n; };

for (const b of BOOKS) {
  $('book-list').append(el('section', { class: 'card book', id: b.key }, [
    el('h2', {}, [b.title]),
    b.read ? el('p', { class: 'actions' }, [el('a', { class: 'btn primary', href: b.read }, ['Read it'])])
      : el('p', { class: 'soft' }, ['The book itself comes here soon: to read online, and to print.']),
    el('p', { class: 'actions' }, [el('a', { class: 'btn', href: `codes.html` }, ['Make a code for a printed copy'])]),
  ]));
}
for (const l of PRINT_LEVELS) $('level-list').append(el('li', {}, [el('b', {}, [l.name]), ` ${priceText(l)}`]));
$('signed-line').textContent = `Each quality costs ten times the one before. There are also ${SIGNED_EDITION.size} signed copies, numbered and signed by the maker, at ${priceText(SIGNED_EDITION)} each.`;
// Opened at a book's address: bring that book into view.
const at = location.hash.slice(1);
if (at && BOOKS.some((b) => b.key === at)) document.getElementById(at)?.scrollIntoView();
// Pip, nearly on Earth, asks for help here too: the adults' list, with the game on this very site.
mountHelp({ audience: 'adults', links: { life: './' } });
