// The room of the puzzles that players make: a shelf, a board to solve one, a board to draw one, and codes for friends.
// The rules are in puzzles.js. A friend's words are only ever set as text.
import { LIMITS, SIDE, add, codeOf, drop, ending, full, has, make, next, read, shelf, solved, solves, ways, KEEP } from './puzzles.js';
import { starOf } from './sky-book.js';
import { animalName } from './names.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside); return e; };
const still = matchMedia('(prefers-reduced-motion: reduce)');
const plural = (n, one) => `${['no', 'one', 'two', 'three'][n] ?? n} ${one}${n === 1 ? '' : 's'}`;
const cap = (text) => text[0].toUpperCase() + text.slice(1);
const nameOf = (puzzle) => puzzle.title || 'A puzzle without a name';
/** Who lives in a shape that stands still, as in the big world. The raven takes every other shape. */
const TENANTS = { 'oo/oo': 'Tortoise', '.o/o.o/o.o/.o': 'Bee', '..o/.o.o/o..o/.oo': 'Hare', '.o/o.o/.oo': 'Seal', '.oo/o.o/oo': 'Goat', '.o/o.o/.o': 'Frog', '.oo/o..o/o..o/.oo': 'Ant', '..o/.o.o/o.o/oo': 'Owl', '..o/.o.o/o.o/.o': 'Owl' };
const tenant = (shape) => animalName(TENANTS[shape] || 'Raven').toLowerCase();
const shapeWords = (shape) => (starOf(shape)?.name || 'A rare shape').toLowerCase();

/** Draws a shape as big as fits. */
function draw(canvas, places) {
  const p = canvas.getContext('2d'), side = canvas.width;
  p.fillStyle = '#10234a'; p.fillRect(0, 0, side, side);
  if (!places?.length) return;
  const xs = places.map((i) => i % SIDE), ys = places.map((i) => Math.floor(i / SIDE)), x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x + 1, h = Math.max(...ys) - y + 1;
  const q = Math.floor(side / (Math.max(w, h) + 2)), left = (side - w * q) / 2, top = (side - h * q) / 2;
  p.fillStyle = '#5CE6F2';
  for (const i of places) p.fillRect(left + (i % SIDE - x) * q + 1, top + (Math.floor(i / SIDE) - y) * q + 1, q - 2, q - 2);
}

const STEPS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** A board of 144 buttons. One of them is in the order of the Tab key, and the arrows move from there. */
function board(host, press) {
  const all = Array.from({ length: SIDE * SIDE }, (_, i) => {
    const b = el('button', { type: 'button', tabIndex: i ? -1 : 0 });
    b.addEventListener('click', () => { all.forEach((o) => { o.tabIndex = -1; }); b.tabIndex = 0; press(i); });
    b.addEventListener('keydown', (e) => {
      const to = STEPS[e.key]; if (!to) return;
      e.preventDefault();
      const x = i % SIDE + to[0], y = Math.floor(i / SIDE) + to[1];
      if (Math.min(x, y) < 0 || Math.max(x, y) >= SIDE) return;
      b.tabIndex = -1; all[y * SIDE + x].tabIndex = 0; all[y * SIDE + x].focus();
    });
    return b;
  });
  host.append(...all);
  return (lives, marks = [], mark = '') => all.forEach((b, i) => {
    const alive = lives.includes(i), marked = marks.includes(i);
    b.className = marked ? mark : alive ? 'lives' : '';
    b.setAttribute('aria-label', `Row ${Math.floor(i / SIDE) + 1}, column ${i % SIDE + 1}${marked ? (mark === 'taken' ? ', taken away' : ', yours') : alive ? ', alive' : ''}`);
    b.setAttribute('aria-pressed', String(marked || alive));
  });
}
let film = 0; // only the newest film goes on
/** Shows the life of a board until it stands still. False if something else has begun meanwhile. */
async function live(show, places, steps) {
  const mine = ++film;
  for (let t = 0; t < steps; t++) {
    if (!still.matches) { show(places); await new Promise((r) => setTimeout(r, 110)); }
    if (mine !== film) return false;
    places = next(places);
  }
  show(places);
  return true;
}

// ---------- the shelf ----------

let gone = null; // what was taken off last
function list() {
  const held = document.activeElement?.dataset?.key; // the keyboard stays where it is
  $('shelf').replaceChildren(...shelf().map((one) => {
    const { puzzle, code } = one, icon = el('canvas', { width: 92, height: 92 }), title = el('h2', { textContent: nameOf(puzzle), dir: 'auto' });
    icon.setAttribute('aria-hidden', 'true'); draw(icon, puzzle.end);
    const button = (word, act, key, className = '') => { const b = el('button', { type: 'button', textContent: word, className, onclick: act }); b.setAttribute('aria-label', `${word}: ${nameOf(puzzle)}`); b.dataset.key = key + code; return b; };
    const acts = [button(one.solved ? 'Play again' : 'Play', () => play(one), 'play', 'go'), button('Share', () => give(code), 'give')];
    if (!one.example) acts.push(button('Take off', () => { if (!drop(code)) return; gone = one; list(); undo(); }, 'drop'));
    return el('li', {}, icon, title, el('p', {}, `${cap(plural(puzzle.out.length, 'square'))} missing. ${one.mine ? 'Made by you.' : one.example ? 'From the game.' : 'From a friend.'}`, ...(one.solved ? [' ', el('span', { className: 'solved', textContent: 'Solved.' })] : [])), el('div', { className: 'acts' }, ...acts));
  }));
  if (held) [...$('shelf').querySelectorAll('button')].find((b) => b.dataset.key === held)?.focus();
}
function undo() {
  const back = el('button', { type: 'button', className: 'raised', textContent: 'Put it back', onclick: () => { if (gone && add(gone.code, gone.mine, gone.solved)) { gone = null; $('undo').replaceChildren(); list(); $('to-draw').focus(); } } });
  $('undo').replaceChildren(el('span', { dir: 'auto', textContent: `“${nameOf(gone.puzzle)}” is off your list.` }), back); back.focus();
}
const show = (id) => { film++; for (const d of document.querySelectorAll('dialog[open]')) d.close(); $(id).showModal(); $(id).scrollTop = 0; };
for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => b.closest('dialog').close());
for (const d of document.querySelectorAll('dialog')) d.addEventListener('close', () => {
  if (document.querySelector('dialog[open]')) return; // another one has taken its place
  film++; list();
  if (document.activeElement === document.body || document.activeElement.closest('dialog')) $('to-draw').focus();
});
addEventListener('storage', (e) => { if (e.key === KEEP || e.key === null) list(); });

// ---------- solving ----------

let game = null; // { puzzle, code, added, runs, done }
const showPlay = board($('play-board'), (i) => {
  if (!game || game.runs || game.puzzle.given.includes(i)) return;
  game.done = false;
  if (game.added.includes(i)) game.added = game.added.filter((a) => a !== i);
  else game.added = [...game.added, i].slice(-game.puzzle.out.length); // the oldest moves
  table();
});
const left = () => game.puzzle.out.length - game.added.length;
function table(word) {
  showPlay(game.puzzle.given, game.added, 'added');
  $('play-news').textContent = word || (left() ? `${cap(plural(left(), 'square'))} left to put back.` : 'All are back. Let it live!');
  $('play-try').textContent = 'Let it live';
}
function play({ puzzle, code }) {
  game = { puzzle, code, added: [], runs: false, done: false };
  $('play-title').textContent = nameOf(puzzle); $('play-title').dir = 'auto';
  $('play-words').textContent = `Put ${plural(puzzle.out.length, 'square')} back, so that the Game of Life settles into the shape in the picture. It may lie elsewhere or be turned. Try as often as you like.`;
  draw($('play-end'), puzzle.end); $('play-end').setAttribute('aria-label', `The shape at the end: ${shapeWords(puzzle.shape)}`);
  $('play-home').textContent = `Home of the ${tenant(puzzle.shape)}`;
  show('play'); table(); $('play-title').focus();
}
$('play-try').addEventListener('click', async () => {
  const mine = game;
  if (!mine || mine.runs) return;
  if (mine.done) { $('play').close(); return; }
  if (!mine.added.length) { $('play-news').textContent = 'Press an empty square first.'; return; }
  mine.runs = true;
  const whole = [...mine.puzzle.given, ...mine.added], end = ending(whole), right = solves(mine.puzzle, mine.added);
  $('play-news').textContent = 'Life goes on …';
  const seen = await live(showPlay, whole, end.steps ?? LIMITS.steps);
  mine.runs = false;
  if (!seen || game !== mine) return;
  if (right) {
    mine.done = true;
    const saved = solved(mine.code);
    $('play-news').textContent = `Solved! It stood still after ${end.steps} steps, and the ${tenant(mine.puzzle.shape)} is home.${saved ? '' : ' This browser can’t keep that.'}`;
    $('play-try').textContent = 'Done';
    return;
  }
  $('play-news').textContent = `${end.dead ? 'Nothing was left.' : end.restless ? 'It never stood still.' : 'It settled into another shape.'} Try other squares.`;
  await new Promise((r) => setTimeout(r, 1200));
  if (game === mine && !mine.runs && !mine.done && $('play').open) showPlay(mine.puzzle.given, mine.added, 'added');
});
$('play-clear').addEventListener('click', () => { if (!game || game.runs) return; game.added = []; game.done = false; table(); });
$('play-help').addEventListener('click', () => {
  if (!game || game.runs) return;
  const { out } = game.puzzle, good = game.added.filter((i) => out.includes(i)), one = out.find((i) => !good.includes(i));
  game.done = false;
  if (one === undefined) { table('All squares are right. Let it live!'); return; }
  game.added = [...good, one];
  table(`One belongs in row ${Math.floor(one / SIDE) + 1}, column ${one % SIDE + 1}.${left() ? ` ${cap(plural(left(), 'square'))} left to put back.` : ' Let it live!'}`);
});

// ---------- drawing ----------

const sheet = { whole: [], out: [], runs: false, wait: 0 };
const showDraw = board($('draw-board'), (i) => {
  if (sheet.runs) return;
  if (document.querySelector('[name=mode]:checked').value === 'take') {
    if (!sheet.whole.includes(i)) { $('draw-news').textContent = 'Only a living square can be taken away.'; return; }
    sheet.out = sheet.out.includes(i) ? sheet.out.filter((o) => o !== i) : [...sheet.out, i].slice(-LIMITS.missing);
  } else if (sheet.whole.includes(i)) { sheet.whole = sheet.whole.filter((w) => w !== i); sheet.out = sheet.out.filter((o) => o !== i); } else sheet.whole = [...sheet.whole, i];
  paper();
});
const made = () => make(sheet.whole, sheet.out, $('draw-name').value);
function paper() {
  showDraw(sheet.whole.filter((i) => !sheet.out.includes(i)), sheet.out, 'taken');
  const end = ending(sheet.whole), { puzzle, why } = made();
  draw($('draw-end'), end.places);
  $('draw-end').setAttribute('aria-label', end.places ? `How it ends: ${shapeWords(end.shape)}` : 'How it ends: no still shape');
  clearTimeout(sheet.wait);
  $('draw-news').textContent = puzzle ? `It can be solved. It ends as the home of the ${tenant(puzzle.shape)}.` : end.places && !sheet.out.length ? `It stands still after ${end.steps} steps, as the home of the ${tenant(end.shape)}. ${why}` : why;
  if (puzzle?.out.length < 3) sheet.wait = setTimeout(() => { // counting takes a moment, so it waits until the hand rests
    const n = ways(puzzle);
    if (!sheet.runs) $('draw-news').textContent = `${n === 1 ? 'There is only one way to solve it.' : `There are ${n} ways to solve it.`} It ends as the home of the ${tenant(puzzle.shape)}.`;
  }, 500);
}
$('to-draw').addEventListener('click', () => { show('draw'); paper(); $('draw-title').focus(); });
$('draw').addEventListener('close', () => clearTimeout(sheet.wait));
$('draw-clear').addEventListener('click', () => { if (sheet.runs) return; sheet.whole = []; sheet.out = []; document.querySelector('[value=draw]').checked = true; paper(); });
$('draw-watch').addEventListener('click', async () => {
  if (sheet.runs) return;
  if (!sheet.whole.length) { paper(); return; }
  sheet.runs = true; clearTimeout(sheet.wait);
  $('draw-news').textContent = 'Life goes on …';
  const seen = await live(showDraw, sheet.whole, ending(sheet.whole).steps ?? LIMITS.steps);
  if (seen) await new Promise((r) => setTimeout(r, 1000));
  sheet.runs = false; paper();
});
$('draw-make').addEventListener('click', () => {
  if (sheet.runs) return;
  const { puzzle, why } = made();
  if (!puzzle) { $('draw-news').textContent = why; return; }
  const code = codeOf(puzzle), known = has(code);
  if (!known && full()) { $('draw-news').textContent = `Your list holds ${LIMITS.kept} puzzles. Take one off first.`; return; }
  if (!known && !add(code, true)) { $('draw-news').textContent = 'This browser can’t keep it.'; return; }
  sheet.whole = []; sheet.out = []; $('draw-name').value = ''; document.querySelector('[value=draw]').checked = true;
  give(code);
});

// ---------- codes ----------

function give(code) { $('give-code').value = code; $('give-word').textContent = ''; show('give'); $('give-title').focus(); }
$('give-copy').addEventListener('click', async () => {
  const field = $('give-code');
  try { await navigator.clipboard.writeText(field.value); $('give-word').textContent = 'Copied. Now paste it into a message to your friend.'; } catch { field.focus(); field.select(); $('give-word').textContent = 'Copying is off here. The code is marked, so copy it by hand.'; }
});
$('to-open').addEventListener('click', () => { $('open-code').value = ''; $('open-word').textContent = ''; show('open'); $('open-code').focus(); });
$('open-go').addEventListener('click', () => {
  const { puzzle, code, why } = read($('open-code').value);
  if (!puzzle) { $('open-word').textContent = why; $('open-code').focus(); return; }
  if (!has(code)) {
    if (full()) { $('open-word').textContent = `Your list holds ${LIMITS.kept} puzzles. Take one off first.`; return; }
    if (!add(code, false)) { $('open-word').textContent = 'This browser can’t keep it.'; return; }
  }
  play({ puzzle, code });
});

list();
