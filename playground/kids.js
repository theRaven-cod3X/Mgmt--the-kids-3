// Pip's garden: the Game of Life for small hands, in steps that grow. Plant seeds (the twelve animals of the zodiac,
// this year's first, or squares tapped one by one), wake the world for up to 6 generations, then grow it:
// twice as wide, with twice as many generations (STAGES in world.js). Friends take turns on the
// same device, each an animal with a colour. A world is kept on this device only when the child asks
// (garden-saves.js), or saved as a file to open on a friend's device. Nothing is sent.
import { SHAPES, PIP, shapeButton, toyStops, visitToy } from './life-toy.js';
import { ANIMALS, cellsOf, fromYear, animalSvg, drawSticker } from './animals.js';
import { seasonLine, today, yearOf } from './season.js';
import { mountHelp } from './pip-help.js';
import { STAGES, LAST, MAX_PLAYERS, newWorld, tick, grow, mosaic, plant, scatter, canRun, population, toPaper, fromPaper, worldPicture } from './world.js';
import { keptWorlds, keepWorld, forgetWorld, MAX_KEPT } from './garden-saves.js';
import { GARDEN_DEMO, cellsFrom, nextGeneration, miniBoard } from './welcome.js';
/** @typedef {ReturnType<typeof newWorld>} World a world, as world.js makes it */
import { carryPiece, pieceArt, rowsOf, toolRow } from './board-tools.js';
import { createGardenBoard, COLOURS, NIGHT_COLOURS, COLOUR_NAMES } from './garden-board.js';
// The picture's words in the page's language, when the shell has them (shell.js pipSay); English otherwise.
const say = (/** @type {string} */ text) => /** @type {{ pipSay?: (t: string) => string }} */ (globalThis).pipSay?.(text) ?? text;

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
$('pip').innerHTML = PIP;
$('season').textContent = seasonLine();
// The first two weeks of the Year of the Goat, until the Lantern Festival (crossroads/goat-year.js has the scene on Mars).
if (today() >= '2027-02-06' && today() <= '2027-02-20') {
  const goat = document.createElement('p');
  goat.className = 'goat-here';
  goat.innerHTML = '<span aria-hidden="true">🏮</span> <span>The goat has arrived in the garden! It is the first seed, if you want to plant it.</span> <span aria-hidden="true">🏮</span>';
  $('season').after(goat);
}
mountHelp({ audience: 'kids', here: 'garden' }); // Pip, just landed, asks for help: a kids' page lists only Pip's own places
const says = $('says'), play = $('play'), growButton = $('grow'), progress = $('progress');
const year = yearOf();
const seeds = fromYear(year?.animal); // this year's animal first
const KEYS = ANIMALS.map((a) => a.key);
const byKey = (/** @type {string} */ key) => /** @type {typeof ANIMALS[number]} */ (ANIMALS.find((a) => a.key === key));

let world = newWorld([seeds[0].key]);
/** Who plants now: an index into world.players. */
let planter = 0;
/** The animals planted in this step: they put their stickers on the sheet once the world wakes. @type {Set<string>} */
let plantedNow = new Set();
/** The id of this world on the device, once the child has kept it. @type {string | null} */
let keptId = null;
let timer = 0;

const board = createGardenBoard({ canvas: /** @type {HTMLCanvasElement} */ ($('board')), status: $('square-says'), open: () => !world.done,
  onPut: (i, on) => { if (timer) pause(); world.cells[i] = on ? planter + 1 : 0; world.gen = 0; show(); }, // planting starts the step's generations again
  onUndo: (cells) => { if (timer) pause(); world.cells.set(cells); world.gen = 0; show(); },
  onRefused: () => { says.textContent = world.stage < LAST ? 'This step is over. Grow the world to plant more!' : 'Your world is finished. Start a new one to plant again!'; } });
const tools = toolRow({ t: (text) => text, take: (tool) => board.hand.take(tool), undo: () => board.undo(), zoom: (times) => board.hand.zoomBy(times), fit: () => board.hand.fit() });
// Six seeds wait right under the board, near enough to drag (the whole sheet is further down).
const tray = Object.assign(document.createElement('div'), { className: 'piece-tray' });
tray.setAttribute('role', 'group');
tray.setAttribute('aria-label', 'Hold and drag to draw. Drag a piece onto the board, or tap it.');
$('board').after(tools.el, tray);
/** Lets a seed or a shape be dragged onto the garden. @param {HTMLElement} button @param {readonly string[]} rows @param {(at: number) => void} drop */
const carry = (button, rows, drop) => carryPiece(button, { rows: () => rows, square: () => board.square(), over: (e) => (world.done ? -1 : board.hand.squareAt(e)), show: (at) => board.mark(rows, at), drop,
  ink: () => (document.body.matches('.vn-night, .vn-xmas') ? NIGHT_COLOURS : COLOURS)[planter] });

const sizeWords = (/** @type {number} */ n) => `${n} by ${n} squares`;
const seedHint = $('seed-hint').textContent, keepHint = $('kept-note').textContent;
const generationsWord = (/** @type {number} */ n) => `${n} ${n === 1 ? 'generation' : 'generations'}`;

function show() {
  const { generations } = STAGES[world.stage];
  board.show(world.size, world.cells, mosaic(world), `The garden: ${sizeWords(world.size)}, step ${world.stage + 1} of ${STAGES.length}`);
  progress.textContent = `Step ${world.stage + 1}/${STAGES.length} · ${world.size}×${world.size} · Generation ${world.gen}/${generations}`;
  tools.large(world.size > 8);
  play.textContent = timer ? 'Pause' : 'Wake it up';
  play.classList.toggle('is-playing', !!timer);
  const finishHere = world.done && (document.activeElement === play || document.activeElement === $('step'));
  play.hidden = world.done;
  /** @type {HTMLButtonElement} */ ($('step')).disabled = world.done;
  /** @type {HTMLButtonElement} */ ($('surprise')).disabled = world.done;
  growButton.hidden = !world.done || world.stage >= LAST;
  $('bring-back').hidden = !aside;
  $('keep-here').hidden = !world.done || !!keptId; // a step is over: keeping it is one tap away, beside the board
  // A pilot who came with a boarding pass can hang the finished step in the passport's cabin. Only the small picture goes, after the #.
  const cabin = /** @type {HTMLAnchorElement} */ ($('hang-world')), picture = world.done && document.querySelector('.vn-traveller') ? worldPicture(world) : '';
  cabin.hidden = !picture;
  if (picture) cabin.href = 'https://malign.io/passport.html#hang-' + picture;
  if (finishHere) (growButton.hidden ? $('board') : growButton).focus({ preventScroll: true });
  paintPlayers();
  paintStickers();
  if (!plantedNow.size) {
    $('seed-hint').textContent = world.done ? (world.stage < LAST ? 'Grow the world to plant more!' : 'Start a new world to plant again!') : seedHint;
    for (const seed of document.querySelectorAll('.seed.is-planted')) seed.classList.remove('is-planted');
  }
}

function pause() { clearInterval(timer); timer = 0; show(); }

/** One generation, and what Pip says when something changes for good (not at every step: a screen reader would never stop). */
function advance() {
  aside = null; // this world is awake: the one before it is let go
  const was = world.gen, result = tick(world);
  if (was === 0 && plantedNow.size) {
    const fresh = [...plantedNow].filter((k) => !world.stickers.includes(k));
    world.stickers.push(...fresh);
    plantedNow = new Set();
    if (fresh.length) says.textContent = world.stickers.length === ANIMALS.length ? 'All twelve animals grew in this world. What a garden!' : `The ${byKey(fresh[fresh.length - 1]).name} grew! Its sticker is on the sheet.`;
  }
  if (result === 'empty') { pause(); says.textContent = 'The garden is empty now. Plant some more seeds and wake it up again!'; return; }
  if (result === 'done') {
    pause();
    document.dispatchEvent(new CustomEvent('pip-played', { detail: 'garden' })); // a stamp for the passport (shell.js)
    says.textContent = world.stage >= LAST
      ? `Your world is finished: ${sizeWords(world.size)}, after ${generationsWord(world.lived)}! Save a picture, keep it, or start a new one.`
      : `Step ${world.stage + 1} is done! Tap “Grow the world” to make it bigger.`;
    autoKeep();
    return;
  }
  show();
}

function wake() {
  if (timer) return pause();
  if (!canRun(world)) { says.textContent = 'Plant some seeds first!'; return; }
  timer = window.setInterval(advance, Math.max(90, Math.round(550 / (world.stage + 1)))); // bigger worlds run a little faster
  if (world.gen === 0) says.textContent = `Watch them grow for up to ${generationsWord(STAGES[world.stage].generations)}!`;
  show();
}

play.addEventListener('click', wake);
$('step').addEventListener('click', () => { if (timer) pause(); if (canRun(world)) advance(); else says.textContent = 'Plant some seeds first!'; });
growButton.addEventListener('click', () => {
  const next = grow(world);
  if (!next) return;
  world = next;
  planter = (planter + 1) % world.players.length; // the next friend plants
  says.textContent = `The world grew! Now it is ${sizeWords(world.size)}, with your garden in the middle. ${world.players.length > 1 ? `${byKey(world.players[planter]).name}, your turn to plant!` : 'Plant new seeds around it.'}`;
  autoKeep();
  show();
  $('board').focus({ preventScroll: true });
});
$('surprise').addEventListener('click', () => {
  if (timer) pause();
  board.remember();
  scatter(world, planter + 1, world.stage === 0 ? 0.3 : 0.08);
  world.gen = 0;
  says.textContent = 'Surprise! Wake it up to see what grows.';
  show();
});
$('clear').addEventListener('click', () => {
  if (timer) pause();
  setAside();
  world = newWorld(world.players); planter = 0; plantedNow = new Set(); keptId = null;
  $('kept-note').textContent = keepHint;
  says.textContent = 'A new world! Tap the squares to plant seeds. Then wake it up.';
  paintKept(); show();
});

// A tap on "Start a new world", or on another world, puts the one on the board aside, for this visit only. One tap
// brings it back, until the next world wakes.
/** @type {{ world: World, keptId: string | null, planter: number, plantedNow: Set<string> } | null} */
let aside = null;
const untouched = (/** @type {World} */ w) => !w.lived && !population(w.cells);
function setAside() { if (!untouched(world)) aside = { world, keptId, planter, plantedNow }; }
$('bring-back').addEventListener('click', () => {
  if (!aside) return;
  if (timer) pause();
  const back = aside;
  aside = null; greeting = false;
  world = back.world; planter = back.planter; plantedNow = back.plantedNow;
  keptId = keptWorlds().some((k) => k.id === back.keptId) ? back.keptId : null; // it may have been forgotten meanwhile
  says.textContent = `Here is your world again: step ${world.stage + 1}. Play on!`;
  paintKept(); show();
  visitToy('board');
});

/** Plants a drawing for the friend whose turn it is. @param {[number, number][]} shape @param {number} [at] where its middle goes */
function plantShape(shape, at) {
  if (timer) pause();
  if (!world.done) board.remember();
  if (!plant(world, shape, planter + 1, at)) {
    says.textContent = world.stage < LAST ? 'Grow the world to plant more!' : 'Start a new world to plant again!';
    visitToy('board');
    return false;
  }
  world.gen = 0;
  return true;
}
for (const key of ['block', 'blinker', 'glider', 'toad']) {
  const b = shapeButton(SHAPES[key]);
  const planted = () => { says.textContent = `A ${SHAPES[key].name.toLowerCase()} is planted. Wake it up!`; show(); };
  b.addEventListener('click', () => { if (plantShape(SHAPES[key].cells)) { planted(); visitToy('board'); } });
  carry(b, rowsOf(SHAPES[key].cells), (at) => { if (plantShape(SHAPES[key].cells, at)) planted(); });
  $('shapes').append(b);
}

// ---------- the friends: each an animal with a colour, taking turns on this device ----------
const playersBox = $('players');
let lastPlayers = '';
function paintPlayers() {
  // A tick should never remove the focused animal from under the keyboard.
  const key = world.players.join(',') + '/' + planter;
  if (lastPlayers === key) return;
  lastPlayers = key;
  const restore = playersBox.contains(document.activeElement);
  playersBox.replaceChildren(...world.players.map((key, i) => {
    const animal = byKey(key), b = document.createElement('button');
    b.type = 'button'; b.className = 'player';
    b.style.setProperty('--day', COLOURS[i]); b.style.setProperty('--night', NIGHT_COLOURS[i]);
    b.setAttribute('aria-pressed', String(i === planter));
    b.innerHTML = animalSvg(animal.rows, 'seed-cells');
    const face = Object.assign(document.createElement('span'), { className: 'seed-emoji', textContent: animal.emoji });
    face.setAttribute('aria-hidden', 'true');
    // The name a screen reader says: two words of their own, so each is said in the page's language.
    b.append(face, ...[animal.name, COLOUR_NAMES[i]].map((word) => Object.assign(document.createElement('span'), { className: 'sr', textContent: word + ' ' })));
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
  const pressed = playersBox.querySelector('[aria-pressed=true]');
  if (restore && pressed instanceof HTMLButtonElement) pressed.focus({ preventScroll: true });
}

// ---------- the animal seeds ----------
seeds.forEach((animal, i) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'seed' + (i === 0 && year ? ' is-year' : '');
  b.setAttribute('aria-label', i === 0 && year ? `Plant the ${animal.name}, this year’s animal` : `Plant the ${animal.name}`);
  b.innerHTML = animalSvg(animal.rows, 'seed-cells');
  b.append(Object.assign(document.createElement('span'), { className: 'seed-emoji', textContent: animal.emoji }));
  /** @param {number} [at] */
  const sow = (at) => {
    if (!plantShape(cellsOf(animal.rows), at)) return;
    plantedNow.add(animal.key);
    b.classList.add('is-planted');
    $('seed-hint').textContent = `${animal.name} planted! Go back to the garden to wake it up.`;
    says.textContent = i === 0 && year ? `The ${animal.name} is this year’s animal! Wake it up to see it grow.` : `A ${animal.name} seed! Wake it up to see it grow.`;
    show();
  };
  b.addEventListener('click', () => sow());
  carry(b, animal.rows, sow);
  $('seeds').append(b);
  if (i < 6) {
    const near = document.createElement('button');
    near.type = 'button'; near.className = 'btn';
    near.append(pieceArt(animal.rows), Object.assign(document.createElement('span'), { textContent: animal.name }));
    near.addEventListener('click', () => sow());
    carry(near, animal.rows, sow);
    tray.append(near);
  }
  // The opening offers the first four seeds (this year's animal first). Each is the same seed as on the sheet.
  if (i < 4) {
    const quick = document.createElement('button');
    quick.type = 'button'; quick.className = 'seed quick-seed';
    quick.dataset.tip = `Plant the ${animal.name}`;
    quick.setAttribute('aria-label', b.getAttribute('aria-label') || animal.name);
    quick.innerHTML = animalSvg(animal.rows, 'seed-cells');
    quick.append(Object.assign(document.createElement('span'), { className: 'seed-emoji', textContent: animal.emoji }));
    quick.addEventListener('click', () => {
      $('play').dispatchEvent(new Event('pip-show', { bubbles: true }));
      b.click();
      // Bring the board and Wake it up into view together, above the bottom bar.
      $('play').scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
    carry(quick, animal.rows, sow);
    $('quick-seeds').append(quick);
  }
});

// The little demonstration in the opening: three seeds, then a square of four that stays, then a wider world.
{
  const planted = cellsFrom(GARDEN_DEMO), woke = nextGeneration(planted, 5);
  const wide = new Uint8Array(49);
  woke.forEach((alive, i) => { if (alive) wide[(Math.floor(i / 5) + 1) * 7 + (i % 5) + 1] = 1; });
  $('demo-plant').replaceWith(miniBoard(planted, 5, 'demo-plant'));
  $('demo-wake').replaceWith(miniBoard(woke, 5, 'demo-wake'));
  $('demo-grow').replaceWith(miniBoard(wide, 7, 'demo-grow'));
}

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
function paintStickers() {
  for (const animal of seeds) {
    const li = /** @type {HTMLLIElement} */ (slots.get(animal.key)), has = world.stickers.includes(animal.key);
    li.classList.toggle('is-grown', has);
    /** @type {HTMLElement} */ (li.querySelector('.sr')).textContent = has ? `${animal.name}: grew in this world` : `${animal.name}: not yet`;
  }
  $('sticker-count').textContent = `Stickers: ${world.stickers.length} of ${ANIMALS.length}`;
}

// ---------- the steps, from world.js ----------
$('steps').replaceChildren(...STAGES.map((s) => Object.assign(document.createElement('li'), { textContent: `${sizeWords(s.size)}, up to ${generationsWord(s.generations)}` })));

// ---------- worlds kept on this device, only when the child asks ----------
function autoKeep() { if (keptId) {
  keptId = keepWorld(keptId, toPaper(world));
  if (!keptId) $('kept-note').textContent = 'This device could not keep the new step. Save a world file instead!';
  paintKept();
} }
/** Keeps the world the child sees, and says how it went. @returns {boolean} */
function keepNow() {
  if (timer) pause();
  // An empty board would take one of the six places.
  if (untouched(world)) { $('kept-note').textContent = 'Plant some seeds first!'; return false; }
  const full = !keptId && keptWorlds().length >= MAX_KEPT;
  const id = full ? null : keepWorld(keptId, toPaper(world));
  if (id) keptId = id;
  $('kept-note').textContent = id ? 'Your world is kept on this device. Come back and play on, with friends too!'
    : full ? 'Six worlds fit on this device. Forget one first, then keep this one.'
      : 'This device would not keep the world. Save a world file instead!';
  if (id) paintKept();
  return !!id;
}
$('keep').addEventListener('click', () => { keepNow(); show(); });
$('keep-here').addEventListener('click', () => {
  const kept = keepNow();
  says.textContent = $('kept-note').textContent;
  show();
  if (kept) (growButton.hidden ? $('board') : growButton).focus({ preventScroll: true });
  else visitToy('kept-title'); // the worlds to choose from, and the world file, are there
});
/** A small picture of a world's mosaic. @param {World} w @param {HTMLCanvasElement} [canvas] */
function miniature(w, canvas = Object.assign(document.createElement('canvas'), { width: 96, height: 96, className: 'kept-picture' })) {
  const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d')), levels = mosaic(w), cell = 96 / w.size;
  const shades = ['#EFE6D2', '#E2EBD3', '#C8DFBC', '#A5CF9E'];
  for (let i = 0; i < w.cells.length; i++) {
    g.fillStyle = w.cells[i] ? COLOURS[w.cells[i] - 1] : shades[Math.min(3, levels[i])];
    g.fillRect((i % w.size) * cell, Math.floor(i / w.size) * cell, Math.ceil(cell), Math.ceil(cell));
  }
  canvas.setAttribute('aria-hidden', 'true');
  return canvas;
}
/** What a kept world is like: its friends, its step and its size. Each part is a text of its own, so each is translated.
 * @param {World} w @param {boolean} [here] the child is playing it now @returns {string[]} */
const worldWords = (w, here = false) => [`${w.players.map((k) => byKey(k).emoji).join(' ')} Step ${w.stage + 1} of ${STAGES.length} · ${sizeWords(w.size)}`,
  ...[w.done && w.stage >= LAST ? 'finished' : '', here ? 'playing now' : ''].filter(Boolean).flatMap((word) => [' · ', word])];
/** What it has done so far, measured from the world itself. @param {World} w */
const worldFacts = (w) => `Stickers: ${w.stickers.length} of ${ANIMALS.length} · Generations: ${w.lived}`;
/** @param {World} w @param {string} id */
function playOn(w, id) {
  $('board').dispatchEvent(new Event('pip-show', { bubbles: true })); // shell.js opens the garden's view
  if (timer) pause();
  load(w, id);
  says.textContent = `Here is your world again: step ${w.stage + 1}. Play on!`;
}
// The opening offers the world last played, until the child opens a world. It never comes back by itself, so the
// board does not move under a finger.
let greeting = true;
/** @param {{ id: string, w: World | null }[]} list */
function paintBack(list) {
  const last = greeting ? list.find((k) => k.id !== keptId) : undefined;
  greeting = !!last;
  $('welcome-back').hidden = !last;
  $('welcome-demo').hidden = !!last; // a child with a world knows how it goes
  if (!last?.w) return;
  const { id, w } = last;
  miniature(w, /** @type {HTMLCanvasElement} */ ($('back-picture')));
  $('back-words').replaceChildren(...worldWords(w));
  $('back-facts').textContent = worldFacts(w);
  $('play-on').onclick = () => playOn(w, id);
}
function paintKept() {
  const list = keptWorlds().map((k) => ({ id: k.id, w: fromPaper(k.paper, KEYS) })).filter((k) => k.w);
  paintBack(list);
  $('kept').replaceChildren(...list.map(({ id, w }) => {
    const kw = /** @type {World} */ (w), li = document.createElement('li');
    li.className = 'kept-world' + (id === keptId ? ' is-here' : '');
    const words = Object.assign(document.createElement('span'), { className: 'kept-words' });
    words.append(...worldWords(kw, id === keptId));
    const facts = Object.assign(document.createElement('small'), { className: 'kept-facts', textContent: worldFacts(kw) });
    const about = Object.assign(document.createElement('div'), { className: 'kept-about' });
    about.append(words, facts);
    const open = Object.assign(document.createElement('button'), { type: 'button', className: 'btn go', textContent: 'Play' });
    open.addEventListener('click', () => playOn(kw, id));
    // A second, separate choice keeps an accidental tap from erasing a saved garden.
    const action = document.createElement('details');
    action.className = 'kept-action';
    const ask = Object.assign(document.createElement('summary'), { className: 'btn', textContent: 'Forget…' });
    const check = Object.assign(document.createElement('p'), { textContent: 'Forget this world on this device?' });
    const cancel = Object.assign(document.createElement('button'), { type: 'button', className: 'btn', textContent: 'Keep it' });
    const forget = Object.assign(document.createElement('button'), { type: 'button', className: 'btn cancel', textContent: 'Forget' });
    cancel.addEventListener('click', () => { action.open = false; ask.focus(); });
    forget.addEventListener('click', () => {
      forgetWorld(id);
      if (keptWorlds().some((k) => k.id === id)) {
        $('kept-note').textContent = 'This device could not forget that world. Ask a grown-up for help.';
      } else {
        if (id === keptId) keptId = null;
        $('kept-note').textContent = 'That world is gone from this device.';
      }
      paintKept();
      $('keep').focus();
    });
    action.append(ask, check, cancel, forget);
    li.append(miniature(kw), about, open, action);
    return li;
  }));
}
/** @param {World} w @param {string | null} id */
function load(w, id) {
  greeting = false;
  setAside();
  world = w; keptId = id; planter = 0; plantedNow = new Set();
  $('kept-note').textContent = keepHint;
  if (!world.players.length) world.players.push(seeds[0].key);
  paintKept(); show();
  visitToy('board');
}

// ---------- a world file for a friend's device: made here, saved where the child saves it, opened here ----------
$('save-file').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(toPaper(world))], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: 'pip-world.json' });
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  says.textContent = 'Here is your world file. A grown-up can give it to your friend.';
});
const opener = /** @type {HTMLInputElement} */ ($('open-file'));
opener.addEventListener('change', async () => {
  const file = opener.files?.[0];
  opener.value = '';
  if (!file) return;
  /** @type {World | null} */
  let w = null;
  if (file.size <= 400_000) try { w = fromPaper(JSON.parse(await file.text()), KEYS); } catch { w = null; }
  if (!w) { says.textContent = 'That is not a world from Pip’s garden. Try another file!'; return; }
  if (timer) pause();
  load(w, null);
  says.textContent = `A friend’s world, at step ${w.stage + 1}! Join in and play on. Keep it if you like.`;
});

// ---------- a picture of the garden ----------
// Drawn on the device, like the postcard in Pip's shop, and saved where the child saves it. Nothing is sent.
$('save-picture').addEventListener('click', async () => {
  // A canvas doesn't wait for its letters, so the first picture would be written in the device's own font.
  const letters = Promise.all(['600 56px Fredoka', '700 26px Nunito'].map((font) => document.fonts.load(font))).catch(() => {});
  await Promise.race([letters, new Promise((done) => setTimeout(done, 1200))]);
  const canvas = Object.assign(document.createElement('canvas'), { width: 1000, height: 640 });
  const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  // The picture keeps its left-to-right layout when the page is in Arabic, Hebrew, Persian or Urdu.
  g.direction = 'ltr';
  g.fillStyle = '#F4F1E6'; g.fillRect(0, 0, canvas.width, canvas.height);
  g.strokeStyle = '#1E2A44'; g.lineWidth = 10; g.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
  g.fillStyle = '#0F1B3D'; g.font = '600 56px Fredoka, ui-rounded, sans-serif'; g.fillText(say('My garden'), 50, 96);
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
  g.fillText(say(`Pip’s garden · malign.me · step ${world.stage + 1}, ${world.size} by ${world.size}${year ? ` · the Year of the ${year.sign}` : ''}`), 50, 610);
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement('a'), { href: url, download: 'my-garden.png' });
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    says.textContent = 'Here is a picture of your garden. Show it to a grown-up!';
  });
});

// The browser's own bar takes the page's colour: night, cream or Christmas green.
const barColour = () => {
  const look = document.body.classList;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', look.contains('vn-xmas') ? '#0C2419' : look.contains('vn-night') ? '#0A2230' : '#CDEBE3');
};
new MutationObserver(barColour).observe(document.body, { attributes: true, attributeFilter: ['class'] });
barColour();

toyStops();
paintKept();
show();
if (population(world.cells) === 0 && keptWorlds().length) says.textContent = 'Plant a new world, or play on with one you kept below.';
