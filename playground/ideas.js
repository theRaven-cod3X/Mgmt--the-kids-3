// Only the idea box lives on the two youth shop hosts. The picture never leaves the device.
import { createBoard, PIP, bookInPageLanguage } from './life-toy.js';
import { fromYear, animalSvg, drawSticker } from './animals.js';
import { seasonLine, today, yearOf } from './season.js';
import { mountHelp } from './pip-help.js';
// The picture's words in the page's language, when the shell has them (shell.js pipSay); English otherwise.
const say = (/** @type {string} */ text) => /** @type {{ pipSay?: (t: string) => string }} */ (globalThis).pipSay?.(text) ?? text;

export const IDEA_KINDS = [
  { key: 'game', label: 'A new game' },
  { key: 'pip', label: 'Something for Pip' },
  { key: 'world', label: 'Making the world kinder' },
  { key: 'book', label: 'A story for a book' },
];

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
$('pip').innerHTML = PIP;
$('season').textContent = seasonLine();
const reading = document.querySelector('.window-read');
if (reading) bookInPageLanguage(reading, 'b');
mountHelp({ audience: location.hostname === 'shop.malign.tech' ? 'teens' : 'kids', here: 'ideas' });
const says = $('says');
// The entrance: one sentence and one first step for each host. Teens design a pixel postcard; kids start with an animal.
const teens = location.hostname === 'shop.malign.tech';
if (teens) {
  says.textContent = 'Make a pixel postcard. Add a message if you like, then save it here.';
  $('make-title').textContent = 'Design a postcard';
  $('make-line').textContent = 'Draw a pixel design, add a short message and save the card. It stays on this device.';
  $('read-line').textContent = 'Stories, games and songs, with a chapter of big questions for teens. Free, in 32 languages.';
}
const firstStep = /** @type {HTMLButtonElement} */ ($('first-step'));
firstStep.textContent = teens ? 'Start a design' : 'Pick an animal';
firstStep.hidden = false;
firstStep.addEventListener('click', () => {
  const target = $(teens ? 'sketch' : 'sticker-pick');
  const control = target.querySelector('input:checked, input, button');
  target.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  if (control instanceof HTMLElement) control.focus({ preventScroll: true });
});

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
// The first screen's card shows this year's sticker, drawn in cells like on the postcard.
$('window-art').innerHTML = animalSvg(STICKERS[0].rows, 'seed-cells') + '<span>✏️</span>';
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
// An edit can happen before the browser finishes encoding a PNG. Never offer an older drawing to save.
let revision = 0;
function stale() {
  if (place.hidden) return;
  revision++;
  place.hidden = true;
  if (save.href.startsWith('blob:')) URL.revokeObjectURL(save.href);
  save.removeAttribute('href');
  save.hidden = true;
  make.classList.add('go');
  says.textContent = 'Make a new postcard to include your changes.';
}
for (const name of ['idea-kind', 'sticker']) for (const input of document.querySelectorAll(`input[name="${name}"]`)) input.addEventListener('change', stale);
const SIZE = 8;
const sketch = createBoard({ mount: $('sketch'), size: SIZE, label: 'Draw your idea: eight rows of eight squares', onChange: stale });

// Never trim the end off a child's idea. Keep words together where possible,
// and wrap long words by grapheme, so a mark or emoji stays with its partner.
/** @param {CanvasRenderingContext2D} g @param {string} text */
function drawWords(g, text) {
  const width = 428;
  const segmenter = typeof Intl.Segmenter === 'function' && new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  for (let size = 36; size >= 16; size -= 2) {
    g.font = `700 ${size}px Nunito, ui-rounded, sans-serif`;
    const lines = [];
    let line = '';
    for (const word of text.split(' ')) {
      if (line && g.measureText(line + ' ' + word).width > width) { lines.push(line); line = ''; }
      const letters = segmenter ? [...segmenter.segment(word)].map(s => s.segment) : [...word];
      if (line) line += ' ';
      for (const letter of letters) {
        if (line && g.measureText(line + letter).width > width) { lines.push(line); line = ''; }
        line += letter;
      }
    }
    if (line) lines.push(line);
    if (size > 16 && lines.length * size * 1.3 > 240) continue;
    const pitch = Math.min(size * 1.3, 240 / lines.length);
    lines.forEach((value, i) => g.fillText(value, 430, 222 + size + i * pitch, width));
    return;
  }
}

function makeCard() {
  stale();
  const drawing = ++revision;
  const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  // The picture keeps its left-to-right layout when the page is in Arabic, Hebrew, Persian or Urdu.
  g.direction = 'ltr';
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
  g.fillStyle = '#0F1B3D'; g.font = '600 54px Fredoka, ui-rounded, sans-serif'; g.fillText(say('An idea for Pip'), 50, 100);
  g.font = '800 38px Nunito, ui-rounded, sans-serif'; g.fillStyle = '#1F7A45'; g.fillText(say(kind.label), 430, 195, 428);
  g.fillStyle = '#0F1B3D';
  const said = words.value.replace(/\s+/g, ' ').trim() || say('My drawing says it all.');
  drawWords(g, said);
  g.font = '600 26px Nunito, ui-rounded, sans-serif'; g.fillStyle = '#44507A'; g.fillText(say('Made in Pip’s idea box'), 430, 515);
  // the sticker, in the top right corner, a little crooked like a real one
  g.save(); g.translate(790, 104); g.rotate(0.12); drawSticker(g, sticker(), 0, 0, 70); g.restore();
  // The same picture in words for a screen reader, and a file name that tells saved postcards apart.
  canvas.setAttribute('aria-label', `${say('Your postcard for Pip')}. ${say(kind.label)}. ${say(sticker().name)}. ${said}`);
  save.download = `idea-for-pip-${sticker().key}-${today()}.png`;
  place.hidden = false;
  says.textContent = 'Making your postcard…';
  canvas.toBlob((blob) => {
    if (drawing !== revision) return;
    if (!blob) { says.textContent = 'Pip couldn’t make the picture. You can try again.'; return; }
    save.href = URL.createObjectURL(blob);
    save.hidden = false;
    make.classList.remove('go');
    says.textContent = 'Your postcard is ready. Save it here or show it to a grown-up.';
    if (document.activeElement === make) save.focus();
  });
  place.scrollIntoView({ block: 'nearest' });
}
// The page's words are in Nunito, so Fredoka would load only once the postcard is drawn, too late for the first one.
// A canvas doesn't wait for its letters: they load now, and a press waits for them, but never longer than a moment.
const letters = Promise.all(['600 54px Fredoka', '800 38px Nunito'].map((font) => document.fonts.load(font))).catch(() => {});
make.addEventListener('click', async () => {
  await Promise.race([letters, new Promise((done) => setTimeout(done, 1200))]);
  makeCard();
});
function countCharacters() {
  $('word-count').textContent = `${words.value.length} / ${words.maxLength}`;
}
words.addEventListener('input', () => { stale(); countCharacters(); });
countCharacters();
$('new-idea').addEventListener('click', () => {
  sketch.clear();
  words.value = '';
  countCharacters();
  stale();
  says.textContent = 'A new idea! Pick what it is about and draw it.';
  const first = kinds.querySelector('input:checked');
  if (first instanceof HTMLInputElement) first.focus();
});
$('kids-shelf').hidden = false;
