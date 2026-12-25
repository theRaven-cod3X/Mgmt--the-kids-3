// The window of the match against Beep. The rules are in beep.js. It signs nothing and sends nothing.
import { $, ask, el, fromBase64, whyNot } from './keplr.js';
import { ahead, BEEP, drawFor, DRAWS, ground, GROUND, held, INK, join, LINES, NEXT, onward, put, RUN, SHAPES, WILD, winner, YOU } from './beep.js';

const KEEP = 'dukat-beep';
/** The matches on this computer: for each world and width whether the last one was won, and how many were. */
export function met(id) {
  try { return JSON.parse(localStorage.getItem(KEEP) || '{}')[id] || {}; } catch { return {}; }
}
function keep(id, side, won) {
  let all = {};
  try { all = JSON.parse(localStorage.getItem(KEEP) || '{}'); } catch { /* it begins anew */ }
  const had = all[id]?.[side];
  all[id] = { ...all[id], [side]: { won: won || Boolean(had?.won), wins: (had?.wins || 0) + (won ? 1 : 0), played: (had?.played || 0) + 1 } };
  try { localStorage.setItem(KEEP, JSON.stringify(all)); } catch { /* it is full, and the match counts only until the page closes */ }
}

const count = (n) => n.toLocaleString('en');
const squares = (n) => n + (n === 1 ? ' square' : ' squares');
let world = null, start = null, shape = 1, mode = 'wait', turn = 0, place = 0, draw = 0, ended = () => {};
// The two boards. "later" is where the player drew on the next one, which otherwise follows from the first.
let now = new Uint8Array(GROUND * GROUND), next = now, later = now, left = { now: INK, next: INK };
const undo = [];
const boards = ['now', 'next'].map((id) => ({ id, canvas: $('beep-' + id), at: { x: GROUND >> 1, y: GROUND >> 1 }, keys: false })); // "at" is the square the arrow keys are on

/** On a phone one board is large and the other small beside the shapes. Pressing the small one makes it the large one. */
function front(id) { for (const b of boards) b.canvas.closest('figure').classList.toggle('front', b.id === id); }
front('now');
const isSmall = (canvas) => getComputedStyle(canvas).getPropertyValue('--small').trim() === '1';

function paint() {
  for (const { id, canvas, at, keys } of boards) {
    const g = canvas.getContext('2d'), c = canvas.width / GROUND, of = getComputedStyle(canvas), board = id === 'now' ? now : next;
    const ink = (word) => getComputedStyle($(word).parentElement).color; // the colours of the words beside the boards
    g.fillStyle = of.backgroundColor; g.fillRect(0, 0, canvas.width, canvas.width);
    for (const [who, colour] of [[WILD, of.color], [YOU, ink('beep-you')], [BEEP, ink('beep-his')]]) {
      g.fillStyle = colour;
      board.forEach((v, i) => { if (v === who) g.fillRect((i % GROUND) * c + 1, Math.floor(i / GROUND) * c + 1, c - 1, c - 1); });
    }
    if (keys && mode === 'draw') { g.strokeStyle = ink('beep-you'); g.lineWidth = 3; g.strokeRect(at.x * c - 2, at.y * c - 2, c + 4, c + 4); }
  }
  const you = held(now, YOU), his = held(now, BEEP);
  $('beep-you').textContent = count(you); $('beep-his').textContent = count(his);
  $('beep-tug').max = Math.max(1, you + his); $('beep-tug').value = you + his ? you : 0.5;
}
function show() {
  paint();
  $('beep-tools').hidden = mode !== 'draw';
  $('beep').classList.toggle('plays', mode === 'run' || mode === 'end');
  $('beep-go').hidden = mode !== 'draw'; $('beep-go').disabled = left.now === INK && left.next === INK;
  $('beep-again').hidden = $('beep-done').hidden = mode !== 'end'; $('beep-leave').hidden = mode === 'end';
  $('beep-undo').disabled = !undo.length;
  for (const { id } of boards) $('beep-left-' + id).textContent = mode === 'draw' ? squares(left[id]) + ' left' : '';
  if (mode === 'draw') $('beep-news').textContent = 'Draw ' + draw + ' of ' + DRAWS + '. Choose a shape, then press either board.';
}
const keepLast = () => undo.push([now, next, later, { ...left }]);
/** Draws on one of the boards with "how", which gives how many squares are left. */
function drawOn(id, how) {
  if (id === 'now') {
    now = now.slice(); left.now = how(now, left.now);
    const plain = ahead(now); // what the first board becomes has changed, and squares on the next one can lose their place
    later = later.map((v, i) => (v && !plain[i] ? 1 : 0));
    left.next = INK - held(later, 1);
    next = join(plain, later, YOU);
  } else {
    const before = next;
    next = next.slice(); left.next = how(next, left.next);
    later = later.map((v, i) => (v || (next[i] && !before[i]) ? 1 : 0));
  }
}
function press(id, x, y) {
  if (mode !== 'draw') return;
  const { rows } = SHAPES[shape], cost = rows.join('').replaceAll('.', '').length;
  if (!put((id === 'now' ? now : next).slice(), rows, x, y, left[id])) { $('beep-news').textContent = cost > left[id] ? 'You have only ' + squares(left[id]) + ' left on this board.' : 'Something lives there already. Press a free place.'; return; }
  keepLast(); drawOn(id, (board, ink) => ink - put(board, rows, x, y, ink)); show();
}
for (const b of boards) {
  b.canvas.addEventListener('pointerdown', (e) => {
    if (isSmall(b.canvas)) { front(b.id); return; }
    const r = b.canvas.getBoundingClientRect(), to = (v, from, size) => Math.max(0, Math.min(GROUND - 1, Math.floor(((v - from) / size) * GROUND)));
    b.keys = false; b.at = { x: to(e.clientX, r.left, r.width), y: to(e.clientY, r.top, r.height) };
    press(b.id, b.at.x, b.at.y);
  });
  b.canvas.addEventListener('keydown', (e) => {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!way && e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault(); b.keys = true; front(b.id);
    if (way) { b.at = { x: (b.at.x + way[0] + GROUND) % GROUND, y: (b.at.y + way[1] + GROUND) % GROUND }; paint(); $('beep-news').textContent = 'Column ' + (b.at.x + 1) + ', row ' + (b.at.y + 1) + '. ' + squares(left[b.id]) + ' left.'; } else press(b.id, b.at.x, b.at.y);
  });
}

const says = (line) => { $('beep-says').hidden = !LINES[line]; $('beep-says').textContent = LINES[line] ? '“' + LINES[line] + '”' : ''; };
/** The next draw, on the board as it is now. */
function again(board) {
  draw++; mode = 'draw'; front('now'); undo.length = 0; left = { now: INK, next: INK };
  now = board; next = ahead(board); later = new Uint8Array(board.length);
  show();
}
function begin() {
  turn++; draw = 0;
  $('beep-title').textContent = 'Beep wants to play'; $('beep-does').hidden = false;
  says(met(world.id)[world.side] ? 'before' : 'joins');
  again(start);
}
async function load() {
  const mine = world, number = place;
  $('beep-news').textContent = 'Reading a piece of your world.';
  const got = await ask('ground?id=' + mine.id + '&place=' + number);
  if (mine !== world || number !== place) return; // closed or moved on meanwhile
  start = ground(fromBase64(got.board));
  $('beep-where').textContent = 'A real piece of your world: ' + GROUND + ' × ' + GROUND + ' squares, from column ' + count(got.x + 1) + ' and row ' + count(got.y + 1) + '.';
  begin();
}
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const rest = (ms) => new Promise((done) => { setTimeout(done, ms); });

async function run() {
  if (mode !== 'draw' || (left.now === INK && left.next === INK)) return;
  const mine = ++turn, all = onward(now, later, INK - left.now);
  mode = 'run'; front('now'); $('beep-does').hidden = true; says('before');
  now = all[0]; next = all[NEXT];
  $('beep-news').textContent = 'Beep has drawn on both boards.';
  show(); $('beep-title').focus({ preventScroll: true }); $('beep-now').closest('.two').scrollIntoView({ block: 'nearest' });
  await rest(calm() ? 0 : 1300);
  for (let t = calm() ? RUN : 1; t <= RUN; t++) {
    if (mine !== turn) return;
    now = all[t]; next = all[Math.min(RUN, t + NEXT)]; paint();
    $('beep-news').textContent = 'Generation ' + ((draw - 1) * RUN + t) + ' of ' + DRAWS * RUN;
    if (!calm()) await rest(45);
  }
  if (mine !== turn) return;
  if (draw < DRAWS) { again(now); $('beep-title').focus(); return; }
  mode = 'end';
  const won = winner(now);
  keep(world.id, world.side, won === 'you');
  $('beep-title').textContent = { you: 'You win', beep: 'Beep wins', draw: 'A draw' }[won];
  $('beep-news').textContent = 'You have ' + count(held(now, YOU)) + ' living squares, Beep has ' + count(held(now, BEEP)) + '. Your world stays as it was.';
  says(won);
  show(); $('beep-title').focus();
}

$('beep-shapes').append(...SHAPES.map((s, i) => {
  const picture = el('span', { className: 'shape' }), wide = s.rows[0].length;
  picture.classList.add('wide-' + wide);
  picture.append(...s.rows.flatMap((row) => [...row].map((c) => el('i', { className: c === '#' ? 'on' : '' }))));
  const b = el('button', { type: 'button', title: s.name, onclick: () => { shape = i; for (const [k, x] of [...$('beep-shapes').children].entries()) x.setAttribute('aria-pressed', String(k === i)); } }, picture);
  b.setAttribute('aria-label', s.name); b.setAttribute('aria-pressed', String(i === shape));
  return b;
}));
$('beep-undo').onclick = () => { const last = undo.pop(); if (last) [now, next, later, left] = last; show(); };
$('beep-draw').onclick = () => { keepLast(); drawOn('now', drawFor); drawOn('next', drawFor); show(); };
$('beep-place').onclick = () => { place++; load().catch(lost); };
$('beep-go').onclick = run;
$('beep-again').onclick = begin;
$('beep').addEventListener('close', () => { turn++; world = null; ended(); });
const lost = (e) => { $('beep-news').textContent = whyNot(e); };

/** Opens the match on a piece of this world. "after" is called when the window closes. */
export function playBeep(w, after) {
  world = w; ended = after; place = 0; turn++;
  start = now = next = later = new Uint8Array(GROUND * GROUND); undo.length = 0; mode = 'wait';
  show(); $('beep-title').textContent = 'Beep wants to play'; $('beep').showModal(); $('beep-title').focus();
  load().catch(lost);
}
