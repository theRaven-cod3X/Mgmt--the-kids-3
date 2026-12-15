// Pip's garden: the Game of Life for small hands. Eight by eight squares, four big buttons, twelve animal seeds of
// the zodiac (this year's animal first), the garden's sticker sheet, and Pip saying what he sees. The stickers last
// only while the page is open; a picture of the garden is made on the device when the child asks for one.
// It keeps nothing and sends nothing.
import { createBoard, living, stamp, SHAPES, PIP } from './life-toy.js';
import { ANIMALS, cellsOf, fromYear, animalSvg, drawSticker } from './animals.js';
import { seasonLine, yearOf } from './season.js';
import { mountHelp } from './pip-help.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const SIZE = 8;
$('pip').innerHTML = PIP;
$('season').textContent = seasonLine();
mountHelp({ audience: 'kids', here: 'garden' }); // Pip, nearly on Earth, asks for help: a kids' page lists only Pip's own places
const says = $('says'), play = $('play');
const year = yearOf();
const seeds = fromYear(year?.animal); // this year's animal first
/** The animal last planted, until the garden is changed some other way. @type {Readonly<typeof ANIMALS[number]> | null} */
let planted = null;
/** The garden's stickers: the animals that grew here while the page is open. @type {Set<string>} */
const grown = new Set();
let wasPlaying = false;
const board = createBoard({ mount: $('board'), size: SIZE, label: 'The garden: eight rows of eight squares', speed: 550, onChange: ({ cells, generation, playing }) => {
  play.textContent = playing ? 'Pause' : 'Wake it up';
  play.classList.toggle('is-playing', playing);
  const count = living(cells);
  // Pip speaks when something changes for good, not at every step: a screen reader would otherwise never stop talking.
  if (planted && generation >= 1 && !grown.has(planted.key)) {
    grown.add(planted.key);
    paintStickers();
    says.textContent = grown.size === ANIMALS.length ? `The ${planted.name} grew! All twelve animals grew in the garden. What a garden!` : `The ${planted.name} grew! Its sticker is on the sheet.`;
  } else if (!count) says.textContent = generation ? 'The garden is empty now. Plant some more seeds!' : 'Tap the squares to plant seeds. Then wake it up.';
  else if (playing && !wasPlaying) says.textContent = 'Watch them grow!';
  else if (!playing && wasPlaying) says.textContent = generation ? `The garden rested after ${generation} ${generation === 1 ? 'step' : 'steps'}. Plant more, or try a shape!` : 'Wake it up when you are ready.';
  else if (!playing && !generation && !planted) says.textContent = count === 1 ? 'One seed. It needs friends!' : `${count} seeds planted. Wake it up!`;
  wasPlaying = playing;
} });
play.addEventListener('click', () => (board.playing ? board.pause() : board.play()));
$('step').addEventListener('click', () => board.stepOnce());
$('surprise').addEventListener('click', () => { planted = null; board.surprise(0.32); });
$('clear').addEventListener('click', () => { planted = null; board.clear(); });
for (const key of ['block', 'blinker', 'glider', 'toad']) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn shape';
  b.append(SHAPES[key].name, Object.assign(document.createElement('small'), { textContent: SHAPES[key].about }));
  b.addEventListener('click', () => { planted = null; board.stamp(key); });
  $('shapes').append(b);
}

// ---------- the animal seeds ----------
seeds.forEach((animal, i) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'seed' + (i === 0 && year ? ' is-year' : '');
  b.setAttribute('aria-label', i === 0 && year ? `Plant the ${animal.name}, this year’s animal` : `Plant the ${animal.name}`);
  b.innerHTML = animalSvg(animal.rows, 'seed-cells');
  b.append(Object.assign(document.createElement('span'), { className: 'seed-emoji', textContent: animal.emoji }));
  b.addEventListener('click', () => {
    planted = null; // set it again after the board has said what changed
    board.set(stamp(Array(SIZE * SIZE).fill(0), SIZE, cellsOf(animal.rows)));
    planted = animal;
    says.textContent = i === 0 && year ? `The ${animal.name} is this year’s animal! Wake it up to see it grow.` : `A ${animal.name} seed! Wake it up to see it grow.`;
  });
  $('seeds').append(b);
});

// ---------- the garden's sticker sheet ----------
const sheet = $('stickers');
/** @type {Map<string, HTMLLIElement>} */
const slots = new Map();
for (const animal of seeds) {
  const li = document.createElement('li');
  li.className = 'sticker-slot';
  li.innerHTML = animalSvg(animal.rows, 'sticker-cells');
  li.append(Object.assign(document.createElement('span'), { className: 'sr' }));
  slots.set(animal.key, li);
  sheet.append(li);
}
function paintStickers() {
  for (const animal of seeds) {
    const li = /** @type {HTMLLIElement} */ (slots.get(animal.key)), has = grown.has(animal.key);
    li.classList.toggle('is-grown', has);
    /** @type {HTMLElement} */ (li.querySelector('.sr')).textContent = has ? `${animal.name}: grew in the garden` : `${animal.name}: not yet`;
  }
}
paintStickers();

// ---------- a picture of the garden ----------
// Drawn on the device, like the postcard in Pip's shop, and saved where the child saves it. Nothing is sent.
$('save-picture').addEventListener('click', () => {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1000, height: 640 });
  const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  g.fillStyle = '#F4F1E6'; g.fillRect(0, 0, canvas.width, canvas.height);
  g.strokeStyle = '#1E2A44'; g.lineWidth = 10; g.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
  g.fillStyle = '#0F1B3D'; g.font = '600 56px Fredoka, ui-rounded, sans-serif'; g.fillText('My garden', 50, 96);
  // the board, on the left
  const cells = board.cells, box = 420, cell = box / SIZE, x0 = 50, y0 = 150;
  g.fillStyle = '#1E2A44'; g.fillRect(x0 - 8, y0 - 8, box + 16, box + 16);
  cells.forEach((on, i) => {
    const x = x0 + (i % SIZE) * cell + 3, y = y0 + Math.floor(i / SIZE) * cell + 3;
    g.fillStyle = on ? '#1F7A45' : '#FFFFFF'; g.fillRect(x, y, cell - 6, cell - 6);
    if (on) { g.fillStyle = '#F5D547'; g.beginPath(); g.arc(x + (cell - 6) / 2, y + (cell - 6) / 2, cell * 0.17, 0, Math.PI * 2); g.fill(); }
  });
  // the sticker sheet, on the right: four by three
  seeds.forEach((animal, i) => {
    const cx = 560 + (i % 4) * 104, cy = 200 + Math.floor(i / 4) * 128;
    if (grown.has(animal.key)) drawSticker(g, animal, cx, cy, 46);
    else { g.beginPath(); g.arc(cx, cy, 46, 0, Math.PI * 2); g.setLineDash([8, 8]); g.lineWidth = 3; g.strokeStyle = '#9AA0B8'; g.stroke(); g.setLineDash([]); }
  });
  g.font = '700 26px Nunito, ui-rounded, sans-serif'; g.fillStyle = '#44507A';
  g.fillText(`Pip’s garden · malign.me${year ? ` · the Year of the ${year.sign}` : ''}`, 50, 610);
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement('a'), { href: url, download: 'my-garden.png' });
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    says.textContent = 'Here is a picture of your garden. Show it to a grown-up!';
  });
});
