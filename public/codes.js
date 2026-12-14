// The codes page: make a tag and its QR code, or read the tag in the address this page was opened with.
// Everything happens on this device. There is no network call in this file, and nothing is stored.
import { qrCode, qrSvg } from './qr.js';
import { newTag, tagLink, readTag, nftMetadata, priceText } from './tags.js';
import { SITES } from './config.js';

const $ = (id) => document.getElementById(id);
const el = (tag, attrs = {}, children = []) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') node.textContent = v; // words from a code are only ever text, never markup
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...[].concat(children).filter(Boolean));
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
function drawn(link) {
  const code = qrCode(link, { level: 'M' }), quiet = 4, scale = 8, side = (code.size + quiet * 2) * scale;
  const canvas = el('canvas', { width: side, height: side }), ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, side, side); ctx.fillStyle = '#000';
  for (let y = 0; y < code.size; y++) for (let x = 0; x < code.size; x++) if (code.dark(x, y)) ctx.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
  return canvas;
}
function picture(link, label) {
  const canvas = drawn(link);
  return el('img', { class: 'codes-qr', src: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height, alt: label });
}
const facts = (tag) => el('dl', { class: 'codes-facts' }, [
  ...(tag.name ? [el('dt', { text: 'Name' }), el('dd', { text: tag.name })] : []),
  el('dt', { text: 'Place' }), el('dd', { text: tag.location || 'not said' }),
  el('dt', { text: 'Quality' }), el('dd', { text: tag.quality || 'not said' }),
  el('dt', { text: 'Price' }), el('dd', { text: priceText(tag) }),
  ...(tag.made ? [el('dt', { text: 'Made' }), el('dd', { text: tag.made })] : []),
]);
const save = (blob, name) => { const a = el('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
// The same picture as a file.
const png = (link) => new Promise((done) => drawn(link).toBlob(done, 'image/png'));
async function copy(text, note, said) {
  try { await navigator.clipboard.writeText(text); note.textContent = said; } catch { note.textContent = 'Copying did not work here. Select the text and copy it by hand.'; }
}
const metadataBox = (tag) => el('details', {}, [el('summary', { text: 'The same facts, the way an NFT reads them' }), el('pre', { text: JSON.stringify(nftMetadata(tag, { site: SITE }), null, 2) })]);

// A code that was just made.
function showMade(tag) {
  const link = tagLink(tag, SITE), note = el('p', { class: 'codes-note', role: 'status' });
  const made = $('made');
  made.replaceChildren(
    el('h2', { text: 'Your code' }),
    picture(link, `QR code for ${tag.name || 'tag'} ${tag.id}`),
    el('p', { class: 'codes-id', text: tag.id }),
    facts(tag),
    el('div', { class: 'actions' }, [
      el('button', { class: 'btn primary', type: 'button', text: 'Save as a picture', onclick: async () => save(await png(link), `code-${tag.id}.png`) }),
      el('button', { class: 'btn', type: 'button', text: 'Save as SVG', onclick: () => save(new Blob([qrSvg(link, { level: 'M' })], { type: 'image/svg+xml' }), `code-${tag.id}.svg`) }),
      el('button', { class: 'btn', type: 'button', text: 'Copy the link', onclick: () => copy(link, note, 'The link is copied.') }),
      el('button', { class: 'btn', type: 'button', text: 'Copy the NFT facts', onclick: () => copy(JSON.stringify(nftMetadata(tag, { site: SITE }), null, 2), note, 'The NFT facts are copied.') }),
    ]),
    note,
    el('p', { class: 'soft', text: 'If a button does nothing where you are, press and hold the picture to save it.' }),
    el('p', { class: 'codes-link', text: link }),
    metadataBox(tag),
    el('p', { class: 'soft', text: 'The same form makes another code with a new identifier. Every identifier is made by chance on this device and is not kept anywhere: save the picture before you leave.' }),
  );
  made.hidden = false;
  made.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

$('make').addEventListener('submit', (event) => {
  event.preventDefault();
  const problem = $('make-error');
  try {
    problem.hidden = true;
    showMade(newTag({ name: $('tag-name').value, location: $('tag-location').value, quality: $('tag-quality').value, price: $('tag-price').value === '' ? NaN : $('tag-price').value, currency: $('tag-currency').value }));
  } catch (error) { problem.textContent = error.message; problem.hidden = false; }
});

// A code that was scanned: the camera opened this page with the tag after the #.
function showRead() {
  const box = $('read');
  if (!location.hash || location.hash === '#') { box.hidden = true; return; }
  const tag = readTag(location.hash);
  box.replaceChildren(...(tag ? [
    el('h2', { text: 'This code says' }),
    el('p', { class: 'codes-id', text: tag.id }),
    facts(tag),
    metadataBox(tag),
    el('p', { class: 'soft', text: 'Read on this device from the code itself. Nothing was looked up, and this page cannot tell whether the code was copied.' }),
  ] : [el('h2', { text: 'Not one of our codes' }), el('p', { class: 'soft', text: 'This address does not hold a tag this page can read.' })]));
  box.hidden = false;
}
addEventListener('hashchange', showRead);
showRead();
