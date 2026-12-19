// Pip's garden: the Game of Life for small hands, in steps that grow. Plant seeds (the twelve animals of the zodiac,
// this year's first, or squares tapped one by one), wake the world for up to 6 generations, then grow it:
// twice as wide, with twice as many generations (STAGES in world.js). Friends take turns on the
// same device, each an animal with a colour. A world is kept on this device only when the child asks
// (garden-saves.js), or saved as a file to open on a friend's device. Nothing is sent.
import { SHAPES, WAVING_PIP as PIP, mountPlayBar, shapePreview } from './life-toy.js';
import { ANIMALS, cellsOf, fromYear, animalSvg, drawSticker } from './animals.js';
import { seasonLine, yearOf } from './season.js';
import { mountHelp } from './pip-help.js';
import { STAGES, LAST, MAX_PLAYERS, newWorld, tick, grow, mosaic, plant, scatter, canRun, toPaper, fromPaper } from './world.js';
import { keptWorlds, keepWorld, forgetWorld } from './garden-saves.js';
/** @typedef {ReturnType<typeof newWorld>} World a world, as world.js makes it */
import { createGardenBoard, COLOURS, COLOUR_NAMES } from './garden-board.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
$('pip').innerHTML = PIP;
$('season').textContent = seasonLine();
mountHelp({ audience: 'kids', here: 'garden' }); // Pip, nearly on Earth, asks for help: a kids' page lists only Pip's own places
const says = $('says'), play = $('play'), growButton = $('grow');
const year = yearOf();
const seeds = fromYear(year?.animal); // this year's animal first
const KEYS = ANIMALS.map((a) => a.key);
const byKey = (/** @type {string} */ key) => /** @type {typeof ANIMALS[number]} */ (ANIMALS.find((a) => a.key === key));

let world = newWorld([seeds[0].key]);
// An editable opening that lives through all six steps. Picking a first stamp replaces the example.
const heart = cellsOf(['.##..##.', '.######.', '########', '..####..', '...##...']);
let example = true;
plant(world, heart, 1);
/** Who plants now: an index into world.players. */
let planter = 0;
/** The animals planted in this step: they put their stickers on the sheet once the world wakes. @type {Set<string>} */
let plantedNow = new Set();
/** The id of this world on the device, once the child has kept it. @type {string | null} */
let keptId = null;
let timer = 0;

mountPlayBar('kids', () => { if (timer) pause(); });
const panels = document.querySelectorAll('.garden-drawer details');
for (const panel of panels) panel.addEventListener('toggle', () => {
  if (!panel.hasAttribute('open')) return;
  if (timer) pause();
  panel.querySelector('summary')?.scrollIntoView({ block: 'start' });
});

function backToGarden() {
  for (const panel of panels) panel.removeAttribute('open');
  $('board').focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

const board = createGardenBoard({ canvas: /** @type {HTMLCanvasElement} */ ($('board')), status: $('square-says'), onTap: (i) => {
  if (timer) pause();
  if (world.done) { says.textContent = world.stage < LAST ? 'This garden is ready. Grow the world to plant more!' : 'Your world is finished. Start a new one to plant again!'; return; }
  example = false;
  world.cells[i] = world.cells[i] ? 0 : planter + 1;
  says.textContent = world.cells[i] ? 'A new sprout! Try one step.' : 'Tap a square to plant a seed!';
  world.gen = 0; // planting starts the step's generations again
  show();
} });

const sizeWords = (/** @type {number} */ n) => `${n} by ${n} squares`;
const generationsWord = (/** @type {number} */ n) => `${n} ${n === 1 ? 'generation' : 'generations'}`;

/** @type {boolean | undefined} */
let lastDone;
function show() {
  const { generations } = STAGES[world.stage];
  const garden = `Garden ${world.stage + 1} of ${STAGES.length}`;
  board.show(world.size, world.cells, mosaic(world), `${garden}, ${sizeWords(world.size)}`);
  $('garden-no').textContent = garden;
  $('generation-no').textContent = world.done && world.gen < generations ? `Still at step ${world.gen}` : `Step ${world.gen} of ${generations}`;
  play.textContent = timer ? 'Pause' : 'Wake it up';
  play.classList.toggle('is-playing', !!timer);
  play.hidden = world.done;
  $('step').hidden = world.done;
  $('finish').hidden = !world.done || world.stage < LAST;
  growButton.hidden = !world.done || world.stage >= LAST;
  paintPlayers();
  paintStickers();
  if (world.done === lastDone) return;
  lastDone = world.done;
  for (const b of document.querySelectorAll('#patterns button:not(.player, .player-add)')) {
    if (b instanceof HTMLButtonElement) b.disabled = world.done;
  }
  $('full-garden').hidden = !world.done;
  if (world.done) $('full-garden').textContent = world.stage === LAST
    ? 'All five gardens grew! Keep this one or start again in My worlds.'
    : 'This garden is ready. Grow the world or start a new one in My worlds.';
}

function pause() { clearInterval(timer); timer = 0; show(); }

/** One generation, and what Pip says when something changes for good (not at every step: a screen reader would never stop). */
function advance() {
  example = false;
  const was = world.gen, result = tick(world);
  if (was === 0 && plantedNow.size) {
    const fresh = [...plantedNow].filter((k) => !world.stickers.includes(k));
    world.stickers.push(...fresh);
    plantedNow = new Set();
    if (fresh.length) says.textContent = world.stickers.length === ANIMALS.length ? 'All twelve animals grew in this world. What a garden!' : `The ${byKey(fresh[fresh.length - 1]).name} grew! Its sticker is on the sheet.`;
  }
  if (result === 'empty') { pause(); says.textContent = 'The garden is empty now. Plant some more seeds and wake it up again!'; return; }
  if (result === 'done') {
    const wasPlaying = document.activeElement === play || document.activeElement === $('step');
    pause();
    if (wasPlaying) (growButton.hidden ? $('finish') : growButton).focus({preventScroll: true});
    says.textContent = world.stage >= LAST ? 'All five gardens grew! Keep your world or start again.' : `Garden ${world.stage + 1} is ready to grow!`;
    autoKeep();
    return;
  }
  show();
}

function wake() {
  if (timer) { pause(); says.textContent = 'Paused. You can plant again.'; return; }
  if (!canRun(world)) { says.textContent = 'Plant some seeds first!'; return; }
  timer = window.setInterval(advance, Math.max(90, Math.round(550 / (world.stage + 1)))); // bigger worlds run a little faster
  says.textContent = 'Watch the sprouts change!';
  show();
}

$('finish').addEventListener('click', () => {
  /** @type {HTMLDetailsElement} */ ($('worlds')).open = true;
  $('keep').focus();
});
play.addEventListener('click', wake);
$('step').addEventListener('click', () => { if (timer) pause(); if (canRun(world)) advance(); else says.textContent = 'Plant some seeds first!'; });
growButton.addEventListener('click', () => {
  const next = grow(world);
  if (!next) return;
  world = next;
  planter = (planter + 1) % world.players.length; // the next friend plants
  says.textContent = world.players.length > 1 ? `${byKey(world.players[planter]).name}, your turn to plant!` : 'Plant around your little garden.';
  autoKeep();
  show();
  $('board').focus({ preventScroll: true });
});
$('surprise').addEventListener('click', () => {
  if (timer) pause();
  if (example) world.cells.fill(0);
  example = false;
  scatter(world, planter + 1, world.stage === 0 ? 0.3 : 0.08);
  world.gen = 0;
  says.textContent = 'Surprise! Wake it up to see what grows.';
  show(); backToGarden();
});
$('blank').addEventListener('click', () => {
  if (world.done) return;
  if (timer) pause();
  example = false;
  world.cells.fill(0); plantedNow.clear(); world.gen = 0;
  says.textContent = 'Tap a square to plant a seed!';
  show(); backToGarden();
});
$('clear').addEventListener('click', () => {
  if (timer) pause();
  example = false;
  world = newWorld(world.players); planter = 0; plantedNow = new Set(); keptId = null;
  says.textContent = 'A new garden! Plant a seed.';
  paintKept(); show(); backToGarden();
});

/** Plants a drawing for the friend whose turn it is. @param {[number, number][]} shape */
function plantShape(shape) {
  if (timer) pause();
  if (example) { world.cells.fill(0); example = false; }
  if (!plant(world, shape, planter + 1)) { says.textContent = 'This garden is ready. Grow the world to plant more!'; return false; }
  world.gen = 0;
  backToGarden();
  return true;
}
for (const shape of [{name: 'Heart', about: 'Pip’s first garden.', cells: heart}, SHAPES.block, SHAPES.blinker, SHAPES.glider, SHAPES.toad]) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn shape';
  b.innerHTML = shapePreview(shape.cells);
  b.append(shape.name, Object.assign(document.createElement('small'), { textContent: shape.about }));
  b.addEventListener('click', () => { if (plantShape(shape.cells)) { says.textContent = `A ${shape.name.toLowerCase()} is planted. Wake it up!`; show(); } });
  $('shapes').append(b);
}

// ---------- the friends: each an animal with a colour, taking turns on this device ----------
const playersBox = $('players');
let playerList = '';
function paintPlayers() {
  const state = world.players.join(',') + ':' + planter;
  if (state === playerList) return;
  playerList = state;
  const choosing = playersBox.contains(document.activeElement);
  playersBox.replaceChildren(...world.players.map((key, i) => {
    const animal = byKey(key), b = document.createElement('button');
    b.type = 'button'; b.className = 'player';
    b.style.setProperty('--colour', COLOURS[i]);
    b.setAttribute('aria-pressed', String(i === planter));
    b.setAttribute('aria-label', `${animal.name}, ${COLOUR_NAMES[i]}${i === planter ? ', planting now' : ''}`);
    b.innerHTML = animalSvg(animal.rows, 'seed-cells');
    b.append(Object.assign(document.createElement('span'), { className: 'seed-emoji', textContent: animal.emoji }));
    b.addEventListener('click', () => { planter = i; says.textContent = `${animal.name} plants now, in ${COLOUR_NAMES[i]}.`; show(); });
    return b;
  }));
  if (world.players.length < MAX_PLAYERS) {
    const add = document.createElement('button');
    add.type = 'button'; add.className = 'btn player-add';
    add.textContent = '+ A friend joins';
    add.addEventListener('click', () => {
      const animal = seeds.find((a) => !world.players.includes(a.key));
      if (!animal || world.players.length >= MAX_PLAYERS) return;
      world.players.push(animal.key);
      planter = world.players.length - 1;
      says.textContent = `Hello, ${animal.name}! You plant in ${COLOUR_NAMES[planter]}.`;
      show();
    });
    playersBox.append(add);
  }
  if (choosing) /** @type {HTMLElement} */ (playersBox.querySelector('[aria-pressed="true"]')).focus({preventScroll: true});
}

// ---------- the animal seeds ----------
seeds.forEach((animal, i) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'seed' + (i === 0 && year ? ' is-year' : '');
  b.setAttribute('aria-label', i === 0 && year ? `Plant the ${animal.name}, this year’s animal` : `Plant the ${animal.name}`);
  b.innerHTML = animalSvg(animal.rows, 'seed-cells');
  b.append(Object.assign(document.createElement('span'), { className: 'seed-emoji', textContent: animal.emoji }));
  b.addEventListener('click', () => {
    if (!plantShape(cellsOf(animal.rows))) return;
    plantedNow.add(animal.key);
    says.textContent = i === 0 && year ? `The ${animal.name} is this year’s animal! Wake it up to see it grow.` : `A ${animal.name} seed! Wake it up to see it grow.`;
    show();
  });
  $('seeds').append(b);
});

// ---------- the garden's sticker sheet: it belongs to the world ----------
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
let stickerList = '-';
function paintStickers() {
  const state = world.stickers.join(',');
  if (state === stickerList) return;
  stickerList = state;
  for (const animal of seeds) {
    const li = /** @type {HTMLLIElement} */ (slots.get(animal.key)), has = world.stickers.includes(animal.key);
    li.classList.toggle('is-grown', has);
    /** @type {HTMLElement} */ (li.querySelector('.sr')).textContent = has ? `${animal.name}: grew in this world` : `${animal.name}: not yet`;
  }
}

// ---------- the steps, from world.js ----------
$('steps').replaceChildren(...STAGES.map((s) => Object.assign(document.createElement('li'), { textContent: `${sizeWords(s.size)}, up to ${generationsWord(s.generations)}` })));

// ---------- worlds kept on this device, only when the child asks ----------
function autoKeep() { if (keptId) { keptId = keepWorld(keptId, toPaper(world)); paintKept(); } }
$('keep').addEventListener('click', () => {
  if (timer) pause();
  const id = keepWorld(keptId, toPaper(world));
  if (!id) { $('kept-note').textContent = 'This device would not keep the world. Save a world file instead!'; return; }
  keptId = id;
  $('kept-note').textContent = 'Kept on this device. You can play on later.';
  paintKept();
});
/** A small picture of a world's mosaic. @param {World} w */
function miniature(w) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 96, height: 96, className: 'kept-picture' });
  const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d')), levels = mosaic(w), cell = 96 / w.size;
  const shades = ['#EFE6D2', '#E2EBD3', '#C8DFBC', '#A5CF9E'];
  for (let i = 0; i < w.cells.length; i++) {
    g.fillStyle = w.cells[i] ? COLOURS[w.cells[i] - 1] : shades[Math.min(3, levels[i])];
    g.fillRect((i % w.size) * cell, Math.floor(i / w.size) * cell, Math.ceil(cell), Math.ceil(cell));
  }
  canvas.setAttribute('aria-hidden', 'true');
  return canvas;
}
function paintKept() {
  const list = keptWorlds().map((k) => ({ id: k.id, w: fromPaper(k.paper, KEYS) })).filter((k) => k.w);
  $('kept').replaceChildren(...list.map(({ id, w }) => {
    const kw = /** @type {World} */ (w), li = document.createElement('li');
    li.className = 'kept-world' + (id === keptId ? ' is-here' : '');
    const who = kw.players.map((k) => byKey(k).emoji).join(' ');
    const words = Object.assign(document.createElement('span'), { className: 'kept-words', textContent: `${who} Garden ${kw.stage + 1} of ${STAGES.length} · ${sizeWords(kw.size)}${kw.done && kw.stage >= LAST ? ' · finished' : ''}${id === keptId ? ' · playing now' : ''}` });
    const open = Object.assign(document.createElement('button'), { type: 'button', className: 'btn go', textContent: 'Play' });
    open.addEventListener('click', () => { if (timer) pause(); load(kw, id); says.textContent = `Here is your world again: garden ${kw.stage + 1}. Play on!`; });
    const forget = Object.assign(document.createElement('button'), { type: 'button', className: 'btn cancel', textContent: 'Forget' });
    forget.addEventListener('click', () => { forgetWorld(id); if (id === keptId) keptId = null; $('kept-note').textContent = 'That world is gone from this device.'; paintKept(); $('keep').focus(); });
    li.append(miniature(kw), words, open, forget);
    return li;
  }));
}
/** @param {World} w @param {string | null} id */
function load(w, id) {
  example = false;
  world = w; keptId = id; planter = 0; plantedNow = new Set();
  if (!world.players.length) world.players.push(seeds[0].key);
  paintKept(); show(); backToGarden();
}

// ---------- a world file for a friend's device: made here, saved where the child saves it, opened here ----------
$('save-file').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(toPaper(world))], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: 'pip-world.json' });
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  $('file-note').textContent = 'Here is your world file. A grown-up can give it to your friend.';
});
const opener = /** @type {HTMLInputElement} */ ($('open-file'));
opener.addEventListener('change', async () => {
  const file = opener.files?.[0];
  opener.value = '';
  if (!file) return;
  /** @type {World | null} */
  let w = null;
  if (file.size <= 400_000) try { w = fromPaper(JSON.parse(await file.text()), KEYS); } catch { w = null; }
  if (!w) { $('file-note').textContent = 'That is not a world from Pip’s garden. Try another file!'; return; }
  if (timer) pause();
  load(w, null);
  says.textContent = `A friend’s world, at garden ${w.stage + 1}! Join in and play on. Keep it if you like.`;
});

// ---------- a picture of the garden ----------
// Drawn on the device, like the postcard in Pip's shop, and saved where the child saves it. Nothing is sent.
$('save-picture').addEventListener('click', () => {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1000, height: 640 });
  const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  g.fillStyle = '#F4F1E6'; g.fillRect(0, 0, canvas.width, canvas.height);
  g.strokeStyle = '#1E2A44'; g.lineWidth = 10; g.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
  g.fillStyle = '#0F1B3D'; g.font = '600 56px Fredoka, ui-rounded, sans-serif'; g.fillText('My garden', 50, 96);
  // the world, on the left
  const box = 420, x0 = 50, y0 = 150;
  g.fillStyle = '#1E2A44'; g.fillRect(x0 - 8, y0 - 8, box + 16, box + 16);
  g.fillStyle = '#FBF6EA'; g.fillRect(x0, y0, box, box);
  board.paint(g, x0, y0, box);
  // the sticker sheet, on the right: four by three
  seeds.forEach((animal, i) => {
    const cx = 560 + (i % 4) * 104, cy = 200 + Math.floor(i / 4) * 128;
    if (world.stickers.includes(animal.key)) drawSticker(g, animal, cx, cy, 46);
    else { g.beginPath(); g.arc(cx, cy, 46, 0, Math.PI * 2); g.setLineDash([8, 8]); g.lineWidth = 3; g.strokeStyle = '#9AA0B8'; g.stroke(); g.setLineDash([]); }
  });
  g.font = '700 26px Nunito, ui-rounded, sans-serif'; g.fillStyle = '#44507A';
  g.fillText(`Pip’s garden · malign.me · garden ${world.stage + 1}, ${world.size} by ${world.size}${year ? ` · the Year of the ${year.sign}` : ''}`, 50, 610);
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement('a'), { href: url, download: 'my-garden.png' });
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    $('file-note').textContent = 'Here is a picture of your garden. Show it to a grown-up!';
  });
});

paintKept();
show();
