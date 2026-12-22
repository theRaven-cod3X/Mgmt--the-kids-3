// The codes page: make a tag and its QR code, or read the tag in the address this page was opened with.
// Everything happens on this device. There is no network call in this file, and nothing is stored.
import { qrCode, qrSvg } from './qr.js';
import { newTag, tagLink, readTag, priceText, checkSignature, PRINT_LEVELS, SIGNED_EDITION, levelOf , titleOf } from './tags.js';
import { SITES, SIGN_PUBLIC_KEY, CURRENT_BOOKS } from './config.js';
import { mountHelp } from './pip-help.js';
import { adultHelpLinks, applyReadingView, setupFlights } from './views.js';

/** @typedef {import('./tags.js').Tag} Tag */
/** @typedef {string | number | boolean | null | undefined | ((event: Event) => unknown)} Attr text, an attribute, or an on… listener */
/** @typedef {Node | string | null | undefined | false} Child */

// Every element this page asks for by id is in codes.html.
/** @param {string} id @returns {HTMLElement} */
const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
/**
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag
 * @param {Record<string, Attr>} [attrs]
 * @param {Child | Child[]} [children]
 * @returns {HTMLElementTagNameMap[K]}
 */
const el = (tag, attrs = {}, children = []) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') node.textContent = /** @type {string} */ (v); // words from a code are only ever text, never markup
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), /** @type {EventListener} */ (v));
    else if (v !== false && v != null) node.setAttribute(k, /** @type {string} */ (v === true ? '' : v));
  }
  node.append(.../** @type {(Node | string)[]} */ (/** @type {Child[]} */ ([]).concat(children).filter(Boolean)));
  return node;
};
// The game's day or night, when this device has chosen one there.
try { const theme = JSON.parse(localStorage.getItem('gol.theme') || 'null'); if (theme === 'night' || (theme === null && matchMedia('(prefers-color-scheme: dark)').matches)) document.documentElement.dataset.theme = 'night'; } catch { /* no storage: day */ }

// Where the codes point: the site for the crypto community, whichever copy of this page made them, so a printed
// code keeps working. On a developer's own machine they point at that machine, so a code can be tried first.
const SITE = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? location.origin + location.pathname.replace(/\/[^/]*$/, '') : SITES.crypto;

// The picture of a code: a real image, so that pressing and holding it (or a right click) can save it anywhere,
// also where a page is not allowed to start a download by itself.
// Eight dots to a module, with the quiet border a camera needs.
/** @param {string} link */
function drawn(link) {
  const code = qrCode(link, { level: 'M' }), quiet = 4, scale = 8, side = (code.size + quiet * 2) * scale;
  const canvas = el('canvas', { width: side, height: side }), ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, side, side); ctx.fillStyle = '#000';
  for (let y = 0; y < code.size; y++) for (let x = 0; x < code.size; x++) if (code.dark(x, y)) ctx.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
  return canvas;
}
/** @param {string} link @param {string} label */
function picture(link, label) {
  const canvas = drawn(link);
  return el('img', { class: 'codes-qr', src: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height, alt: label });
}
// A tag that claims to be signed shows its number and price only when the maker's signature checks out.
/** @param {Tag} tag @param {boolean} [proven] */
const facts = (tag, proven = true) => !proven ? el('dl', { class: 'codes-facts' }, [
  el('dt', { text: 'Print quality' }), el('dd', { text: 'Says it is signed: not proven' }),
  el('dt', { text: 'Price' }), el('dd', { text: 'None until the signature is proven' }),
]) : el('dl', { class: 'codes-facts' }, [
  el('dt', { text: 'Book' }), el('dd', {}, [el('a', { href: `${SITE}/books.html#${tag.book}`, text: titleOf(tag) })]),
  el('dt', { text: 'Place' }), el('dd', { text: tag.location || 'not said' }),
  el('dt', { text: 'Print quality' }), el('dd', { text: /** @type {import('./tags.js').PrintLevel} */ (levelOf(tag.level)).name + (tag.number ? `, number ${tag.number} of ${SIGNED_EDITION.size}` : '') }),
  el('dt', { text: 'Price' }), el('dd', { text: priceText(tag) }),
  ...(tag.made ? [el('dt', { text: 'Made' }), el('dd', { text: tag.made })] : []),
]);
// Use ordinary radios for keyboard navigation. The folded shelf shows the
// complete title, even when it needs two or three lines on a phone.
const books = $('tag-books');
const shelf = /** @type {HTMLDetailsElement} */ ($('tag-shelf'));
const selectedTitle = () => {
  const title = books.querySelector('input:checked + .codes-level-name');
  $('tag-selection').textContent = title?.textContent || '';
};
books.addEventListener('change', selectedTitle);
addEventListener('pageshow', selectedTitle);
$('tag-use').addEventListener('click', () => {
  shelf.open = false;
  $('tag-location').focus();
});
shelf.addEventListener('keydown', event => {
  if (event.key === 'Escape' && shelf.open) {
    event.stopPropagation();
    shelf.open = false;
    shelf.querySelector('summary')?.focus();
  }
});
CURRENT_BOOKS.forEach((b, i) => books.append(el('label', { class: 'codes-level' }, [
  el('input', { type: 'radio', name: 'book', value: b.key, checked: i === 0 }),
  el('span', { class: 'codes-level-name', text: b.title }),
])));
// The print levels as picture-less cards: a name and the price it sets. "Signed" is not offered: only the maker signs.
const levels = $('tag-levels');
PRINT_LEVELS.forEach((l, i) => levels.append(el('label', { class: 'codes-level' }, [
  el('input', { type: 'radio', name: 'level', value: l.key, checked: i === 0 }),
  el('span', { class: 'codes-level-name', text: l.name }), el('span', { class: 'codes-level-price', text: priceText(l) }),
])));
$('signed-note').textContent = `Each level costs ten times the one before. Signed books are not made here: there are ${SIGNED_EDITION.size} of them, signed by the maker with his own key, at ${priceText(SIGNED_EDITION)} each.`;
/** @param {Blob} blob @param {string} name */
const save = (blob, name) => { const a = el('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
// The same picture as a file.
/** @param {string} link @returns {Promise<Blob | null>} */
const png = (link) => new Promise((done) => drawn(link).toBlob(done, 'image/png'));
/** @param {string} text @param {HTMLElement} note @param {string} said */
async function copy(text, note, said) {
  try { await navigator.clipboard.writeText(text); note.textContent = said; } catch { note.textContent = 'Copying did not work here. Select the text and copy it by hand.'; }
}

// A code that was just made.
/** @param {Tag} tag */
function showMade(tag) {
  const link = tagLink(tag, SITE), note = el('p', { class: 'codes-note', role: 'status' });
  const made = $('made');
  made.replaceChildren(
    el('h2', { text: 'Your code' }),
    picture(link, `QR code for a copy of ${titleOf(tag)}, ${tag.id}`),
    el('p', { class: 'codes-id', text: tag.id }),
    facts(tag),
    el('div', { class: 'actions' }, [
      el('button', { class: 'btn primary', type: 'button', text: 'Save as a picture', onclick: async () => save(/** @type {Blob} */ (await png(link)), `code-${tag.id}.png`) }),
      el('button', { class: 'btn', type: 'button', text: 'Save as SVG', onclick: () => save(new Blob([qrSvg(link, { level: 'M' })], { type: 'image/svg+xml' }), `code-${tag.id}.svg`) }),
      el('button', { class: 'btn', type: 'button', text: 'Copy the link', onclick: () => copy(link, note, 'The link is copied.') }),
    ]),
    note,
    el('p', { class: 'soft', text: 'If a button does nothing where you are, press and hold the picture to save it.' }),
    el('p', { class: 'codes-link', text: link }),
    el('p', { class: 'soft', text: 'The same form makes another code with a new identifier. Every identifier is made by chance on this device and is not kept anywhere: save the picture before you leave.' }),
  );
  made.hidden = false;
  made.tabIndex = -1;
  made.focus({ preventScroll: true });
  made.scrollIntoView({ block: 'start', behavior: larger || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

// A changed title, location or print quality must never leave the old QR
// visible as the result for a different book.
$('make').addEventListener('input', () => {
  const result = $('made');
  result.hidden = true;
  result.replaceChildren();
});
$('make').addEventListener('submit', (event) => {
  event.preventDefault();
  const problem = $('make-error');
  try {
    problem.hidden = true;
    const level = /** @type {HTMLInputElement | { value?: undefined }} */ (document.querySelector('input[name="level"]:checked') || {}).value;
    const book = /** @type {HTMLInputElement | { value?: undefined }} */ (document.querySelector('input[name="book"]:checked') || {}).value;
    showMade(newTag({ book, location: /** @type {HTMLInputElement} */ ($('tag-location')).value, level }));
  } catch (error) { problem.textContent = /** @type {Error} */ (error).message; problem.hidden = false; }
});

// A code that was scanned: the camera opened this page with the tag after the #.
// What a signed book's signature says, in words. Only a signature that checks out against the maker's key is "signed".
/** @type {Record<string, [string, string]>} */
const SEAL = {
  signed: ['seal ok', 'Signed by the maker. The signature checks out.'],
  forged: ['seal bad', 'This code says it is signed, but the signature does not check out. It is not one of the signed books.'],
  unchecked: ['seal bad', 'This code says it is signed, but its signature cannot be checked here (the maker’s key is not published yet, or this browser cannot check it). Treat it as not signed.'],
};
async function showRead() {
  const box = $('read');
  if (!location.hash || location.hash === '#') { box.hidden = true; return; }
  const tag = readTag(location.hash), asked = location.hash;
  const seal = tag ? await checkSignature(tag, SIGN_PUBLIC_KEY) : null;
  if (location.hash !== asked) return; // another code was opened meanwhile
  box.replaceChildren(...(tag ? [
    el('h2', { text: 'This code says' }),
    ...(SEAL[/** @type {string} */ (seal)] ? [el('p', { class: SEAL[/** @type {string} */ (seal)][0], text: SEAL[/** @type {string} */ (seal)][1] })] : []), // seal is set whenever tag is
    el('p', { class: 'codes-id', text: tag.id }),
    facts(tag, seal !== 'forged' && seal !== 'unchecked'),
    el('p', { class: 'soft', text: 'Read on this device from the code itself. Nothing was looked up, and this page cannot tell whether the code was copied.' }),
  ] : [el('h2', { text: 'Not one of our codes' }), el('p', { class: 'soft', text: 'This address does not hold a tag this page can read.' })]));
  box.hidden = false;
}
selectedTitle();
const larger = applyReadingView();
addEventListener('hashchange', showRead);
showRead();
setupFlights(!location.hash);
// Pip, nearly on Earth, asks for help here too: the adults' list, with the game on this very site.
mountHelp({ audience: 'adults', links: adultHelpLinks(larger) });
