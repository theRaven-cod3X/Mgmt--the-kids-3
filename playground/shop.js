// Pip's shop (malign.shop). Two shelves: kids bring ideas, never money; grown-ups see the books and the print
// qualities. A kid's idea becomes a postcard on this device, with an animal sticker of the zodiac, to show a
// grown-up. Nothing is kept and nothing is sent.
import { createBoard, PIP } from './life-toy.js';
import { fromYear, animalSvg, drawSticker } from './animals.js';
import { seasonLine, yearOf } from './season.js';
import { mountHelp } from './pip-help.js';

// The same catalogue and prices as the game (BOOKS in public/config.js, PRINT_LEVELS and SIGNED_EDITION in
// public/tags.js). This page cannot reach those files on its own site, so they are repeated here; a test keeps
// both the same.
export const BOOKS = [{ key: 'gaia', title: 'Gaia’s book' }, { key: 'gaia-2', title: 'Gaia’s second book' }, { key: 'tayo', title: 'Tayo’s book' }, { key: 'pip-christmas', title: 'Pip and the Not-So-Scary AI' }, { key: 'draw-pip', title: 'Pip is coming: draw your own Pip' }, { key: 'little', title: 'Violent Night: the little book' }, { key: 'dao', title: 'The book of the Game of Life DAO' }, { key: 'pip-omega', title: 'Pip Ω Omega' }, { key: 'book-of-books', title: 'Kniha kníh: the book of books' }, { key: 'last-sentence', title: 'From the last sentence' }, { key: 'thank-you', title: 'Thank you, in every language' }, { key: 'recipe-for-peace', title: 'A recipe for peace' }];
export const LEVELS = [{ name: 'Bronze', price: '0.50 EUR' }, { name: 'Silver', price: '5 EUR' }, { name: 'Gold', price: '50 EUR' }];
export const SIGNED = { size: 99, price: '5,000,000 USD' };
export const IDEA_KINDS = [
  { key: 'game', label: 'A new game' },
  { key: 'pip', label: 'Something for Pip' },
  { key: 'world', label: 'Making the world kinder' },
  { key: 'book', label: 'A story for a book' },
];

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
$('pip').innerHTML = PIP;
$('season').textContent = seasonLine();
mountHelp({ audience: 'kids', here: 'ideas' }); // kids come to the shop too: the kids' list, Pip's own places only
const says = $('says'), kids = $('kids-shelf'), grown = $('grown-shelf');
const forKids = $('for-kids'), forGrown = $('for-grown-ups');

/** @param {'kids' | 'grown'} who */
function open(who) {
  kids.hidden = who !== 'kids'; grown.hidden = who !== 'grown';
  forKids.setAttribute('aria-pressed', String(who === 'kids')); forGrown.setAttribute('aria-pressed', String(who === 'grown'));
  says.textContent = who === 'kids' ? 'Welcome! Here you never pay. You bring me an idea instead.' : 'Welcome! Here are the books, and what each print costs.';
  (who === 'kids' ? kids : grown).querySelector('h2')?.setAttribute('tabindex', '-1');
  /** @type {HTMLElement} */ ((who === 'kids' ? kids : grown).querySelector('h2')).focus();
}
forKids.addEventListener('click', () => open('kids'));
forGrown.addEventListener('click', () => open('grown'));


// ---------- the grown-ups' shelf ----------
// Each book's home is on gameoflife.digital, the adults' site: only the grown-ups' shelf links there.
for (const b of BOOKS) {
  const li = document.createElement('li');
  li.append(Object.assign(document.createElement('a'), { href: `https://gameoflife.digital/books.html#${b.key}`, textContent: b.title }));
  $('book-list').append(li);
}
for (const l of LEVELS) {
  const li = document.createElement('li');
  li.append(Object.assign(document.createElement('b'), { textContent: l.name }), ` ${l.price}`);
  $('level-list').append(li);
}
// A child is one tap from the grown-ups' shelf, so its links (to the adults' site and to GitHub) are links only on the
// adults' own shop (shop.gameoflife.digital). On malign.shop, shop.malign.me and shop.malign.tech they are plain words.
if (!/(^|\.)gameoflife\.digital$/.test(location.hostname)) {
  for (const a of grown.querySelectorAll('a')) a.replaceWith(Object.assign(document.createElement('span'), { textContent: a.textContent }));
}
$('signed-line').textContent = `Each quality costs ten times the one before. There are also ${SIGNED.size} signed books, numbered and signed by the maker, at ${SIGNED.price} each.`;

// ---------- the kids' shelf: the idea box ----------
const kinds = $('idea-kinds');
IDEA_KINDS.forEach((k, i) => {
  const label = document.createElement('label');
  label.className = 'idea-kind';
  const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'idea-kind', value: k.key, checked: i === 0 });
  label.append(input, Object.assign(document.createElement('span'), { textContent: k.label }));
  kinds.append(label);
});
// The sticker: one of the twelve animals, this year's first. Picking one is the small game of the idea box.
const year = yearOf();
const STICKERS = fromYear(year?.animal);
const pick = $('sticker-pick');
STICKERS.forEach((animal, i) => {
  const label = document.createElement('label');
  label.className = 'sticker-choice';
  const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'sticker', value: animal.key, checked: i === 0 });
  input.setAttribute('aria-label', i === 0 && year ? `${animal.name}, this year’s animal` : animal.name);
  label.innerHTML = animalSvg(animal.rows, 'seed-cells');
  label.prepend(input);
  const emoji = Object.assign(document.createElement('span'), { className: 'seed-emoji', textContent: animal.emoji });
  emoji.setAttribute('aria-hidden', 'true');
  label.append(emoji);
  input.addEventListener('change', () => {
    says.textContent = i === 0 && year ? `The ${animal.name}, this year’s animal! It goes on your postcard.` : `The ${animal.name}! It goes on your postcard.`;
  });
  pick.append(label);
});
const sticker = () => STICKERS.find((a) => a.key === /** @type {HTMLInputElement | null} */ (document.querySelector('input[name="sticker"]:checked'))?.value) || STICKERS[0];

const words = /** @type {HTMLTextAreaElement} */ ($('idea-words'));
const place = $('postcard-place'), canvas = /** @type {HTMLCanvasElement} */ ($('postcard')), save = /** @type {HTMLAnchorElement} */ ($('save-card'));
const make = $('make-card');
// One green thing at a time: Make my postcard until there is one, then Save my postcard. A change to the idea
// puts the old postcard away, and Make is the green one again.
function stale() {
  if (place.hidden) return;
  place.hidden = true;
  make.classList.add('go');
}
for (const name of ['idea-kind', 'sticker']) for (const input of document.querySelectorAll(`input[name="${name}"]`)) input.addEventListener('change', stale);
const SIZE = 8;
const sketch = createBoard({ mount: $('sketch'), size: SIZE, label: 'Draw your idea: eight rows of eight squares', onChange: stale });

/** Long words wrapped into lines that fit. @param {CanvasRenderingContext2D} g @param {string} text @param {number} width */
function lines(g, text, width) {
  /** @type {string[]} */
  const out = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width > width && line) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  return out.slice(0, 4);
}

function makeCard() {
  const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  const kind = IDEA_KINDS.find((k) => k.key === /** @type {HTMLInputElement | null} */ (document.querySelector('input[name="idea-kind"]:checked'))?.value) || IDEA_KINDS[0];
  g.fillStyle = '#F4F1E6'; g.fillRect(0, 0, canvas.width, canvas.height);
  g.strokeStyle = '#1E2A44'; g.lineWidth = 10; g.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
  // the drawing, on the left
  const cells = sketch.cells, box = 340, cell = box / SIZE, x0 = 50, y0 = 150;
  g.fillStyle = '#1E2A44'; g.fillRect(x0 - 6, y0 - 6, box + 12, box + 12);
  cells.forEach((on, i) => {
    g.fillStyle = on ? '#1F7A45' : '#FFFFFF';
    g.fillRect(x0 + (i % SIZE) * cell + 2, y0 + Math.floor(i / SIZE) * cell + 2, cell - 4, cell - 4);
  });
  // the words, on the right
  g.fillStyle = '#0F1B3D'; g.font = '600 54px Fredoka, ui-rounded, sans-serif'; g.fillText('An idea for Pip', 50, 100);
  g.font = '800 38px Nunito, ui-rounded, sans-serif'; g.fillStyle = '#1F7A45'; g.fillText(kind.label, 430, 195);
  g.font = '700 36px Nunito, ui-rounded, sans-serif'; g.fillStyle = '#0F1B3D';
  const said = words.value.replace(/\s+/g, ' ').trim() || 'My drawing says it all.';
  lines(g, said, 430).forEach((l, i) => g.fillText(l, 430, 262 + i * 50));
  g.font = '600 26px Nunito, ui-rounded, sans-serif'; g.fillStyle = '#44507A'; g.fillText('Made in Pip’s shop · malign.shop', 430, 515);
  // the sticker, in the top right corner, a little crooked like a real one
  g.save(); g.translate(790, 104); g.rotate(0.12); drawSticker(g, sticker(), 0, 0, 70); g.restore();
  place.hidden = false;
  make.classList.remove('go');
  canvas.toBlob((blob) => { if (blob) { if (save.href.startsWith('blob:')) URL.revokeObjectURL(save.href); save.href = URL.createObjectURL(blob); } });
  says.textContent = 'What a great idea! Save your postcard and show it to a grown-up.';
  place.scrollIntoView({ block: 'nearest' });
}
make.addEventListener('click', makeCard);
words.addEventListener('input', stale);
$('new-idea').addEventListener('click', () => { sketch.clear(); words.value = ''; stale(); says.textContent = 'A new idea! Pick what it is about and draw it.'; });
save.addEventListener('click', (event) => { if (!save.href.startsWith('blob:')) event.preventDefault(); });

// The shop on each age's own site (shop.malign.me, shop.malign.tech, shop.gameoflife.digital) opens that age's shelf
// only, with no door: a kid's or a teenager's shop holds no grown-ups' shelf at all, so it links nowhere near the
// adults' site. malign.shop itself keeps the door.
/** @returns {'kids' | 'teens' | 'adults' | null} */
function ageOfSite() {
  const host = location.hostname;
  if (/(^|\.)malign\.me$/.test(host)) return 'kids';
  if (/(^|\.)malign\.tech$/.test(host)) return 'teens';
  if (/(^|\.)gameoflife\.digital$/.test(host)) return 'adults';
  return null;
}
const age = ageOfSite();
if (age) {
  $('door').remove();
  if (age === 'adults') { kids.remove(); grown.hidden = false; says.textContent = 'Welcome! Here are the books, and what each print costs.'; }
  else {
    grown.remove(); kids.hidden = false;
    says.textContent = age === 'teens' ? 'Welcome! Nobody pays here. Bring me an idea instead.' : 'Welcome! Here you never pay. You bring me an idea instead.';
    const shop = /** @type {HTMLAnchorElement | null} */ (document.querySelector('.map a[aria-current="page"]'));
    if (shop) shop.href = location.origin;
  }
}
