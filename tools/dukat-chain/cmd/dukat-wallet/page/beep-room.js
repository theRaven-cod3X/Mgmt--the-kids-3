// The window of the match against Beep. The rules are in beep.js. It signs nothing and sends nothing.
import { $, ask, el, fromBase64, whyNot } from './keplr.js';
import { answer, BEEP, drawFor, ground, GROUND, held, INK, life, LINES, put, RUN, SHAPES, WILD, winner, YOU } from './beep.js';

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

const canvas = $('beep-board'), count = (n) => n.toLocaleString('en');
const squares = (n) => n + (n === 1 ? ' square' : ' squares');
let world = null, start = null, board = null, left = INK, shape = 1, mode = 'draw', turn = 0, place = 0, ended = () => {};
const undo = [];
let at = { x: GROUND >> 1, y: GROUND >> 1 }, keys = false; // the square the arrow keys are on

function paint() {
  const g = canvas.getContext('2d'), c = canvas.width / GROUND, of = getComputedStyle(canvas);
  const ink = (id) => getComputedStyle($(id).parentElement).color; // the colours of the words beside the board
  g.fillStyle = of.backgroundColor; g.fillRect(0, 0, canvas.width, canvas.width);
  for (const [who, colour] of [[WILD, of.color], [YOU, ink('beep-you')], [BEEP, ink('beep-his')]]) {
    g.fillStyle = colour;
    board.forEach((v, i) => { if (v === who) g.fillRect((i % GROUND) * c + 1, Math.floor(i / GROUND) * c + 1, c - 1, c - 1); });
  }
  if (keys && mode === 'draw') { g.strokeStyle = ink('beep-you'); g.lineWidth = 3; g.strokeRect(at.x * c - 2, at.y * c - 2, c + 4, c + 4); }
  const you = held(board, YOU), his = held(board, BEEP);
  $('beep-you').textContent = count(you); $('beep-his').textContent = count(his);
  $('beep-tug').max = Math.max(1, you + his); $('beep-tug').value = you;
}
function show() {
  paint();
  $('beep-tools').hidden = mode !== 'draw';
  $('beep-go').hidden = mode !== 'draw'; $('beep-go').disabled = left === INK;
  $('beep-again').hidden = $('beep-done').hidden = mode !== 'end'; $('beep-leave').hidden = mode === 'end';
  $('beep-undo').disabled = !undo.length;
  if (mode === 'draw') $('beep-news').textContent = left === INK ? 'Choose a shape, then press the board. You have ' + INK + ' squares.' : squares(left) + ' left.';
}
function press(x, y) {
  if (mode !== 'draw') return;
  const before = board.slice(), used = put(board, SHAPES[shape].rows, x, y, left);
  if (!used) { $('beep-news').textContent = SHAPES[shape].rows.join('').replaceAll('.', '').length > left ? 'You have only ' + squares(left) + ' left.' : 'Something lives there already. Press a free place.'; return; }
  undo.push([before, left]); left -= used; show();
}
canvas.addEventListener('pointerdown', (e) => {
  const r = canvas.getBoundingClientRect(), to = (v, from, size) => Math.max(0, Math.min(GROUND - 1, Math.floor(((v - from) / size) * GROUND)));
  keys = false; at = { x: to(e.clientX, r.left, r.width), y: to(e.clientY, r.top, r.height) };
  press(at.x, at.y);
});
canvas.addEventListener('keydown', (e) => {
  const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!way && e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault(); keys = true;
  if (way) { at = { x: (at.x + way[0] + GROUND) % GROUND, y: (at.y + way[1] + GROUND) % GROUND }; paint(); $('beep-news').textContent = 'Column ' + (at.x + 1) + ', row ' + (at.y + 1) + '. ' + squares(left) + ' left.'; } else press(at.x, at.y);
});

const says = (line) => { $('beep-says').hidden = !LINES[line]; $('beep-says').textContent = LINES[line] ? '“' + LINES[line] + '”' : ''; };
function begin() {
  turn++; board = start.slice(); left = INK; undo.length = 0; mode = 'draw';
  $('beep-title').textContent = 'Beep wants to play'; $('beep-does').hidden = false;
  says(met(world.id)[world.side] ? 'before' : 'joins');
  show();
}
async function load() {
  const now = world, number = place;
  $('beep-news').textContent = 'Reading a piece of your world.';
  const got = await ask('ground?id=' + now.id + '&place=' + number);
  if (now !== world || number !== place) return; // closed or moved on meanwhile
  start = ground(fromBase64(got.board));
  $('beep-where').textContent = 'A real piece of your world: ' + GROUND + ' × ' + GROUND + ' squares, from column ' + count(got.x + 1) + ' and row ' + count(got.y + 1) + '.';
  begin();
}
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const rest = (ms) => new Promise((done) => { setTimeout(done, ms); });

async function run() {
  if (mode !== 'draw' || left === INK) return;
  const mine = ++turn;
  mode = 'run'; $('beep-does').hidden = true; says('before');
  board = answer(board);
  $('beep-news').textContent = 'Beep has drawn ' + squares(held(board, BEEP)) + '. You drew ' + (INK - left) + '.';
  show(); $('beep-title').focus();
  await rest(calm() ? 0 : 1300);
  const goes = life(board);
  for (let t = calm() ? RUN : 1; t <= RUN; t++) {
    if (mine !== turn) return;
    board = goes.to(t); paint();
    $('beep-news').textContent = 'Generation ' + t + ' of ' + RUN;
    if (!calm()) await rest(45);
  }
  if (mine !== turn) return;
  mode = 'end';
  const won = winner(board);
  keep(world.id, world.side, won === 'you');
  $('beep-title').textContent = { you: 'You win', beep: 'Beep wins', draw: 'A draw' }[won];
  $('beep-news').textContent = 'You have ' + count(held(board, YOU)) + ' living squares, Beep has ' + count(held(board, BEEP)) + '. Your world stays as it was.';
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
$('beep-undo').onclick = () => { const last = undo.pop(); if (last) [board, left] = last; show(); };
$('beep-draw').onclick = () => { undo.push([board.slice(), left]); left = drawFor(board, left); show(); };
$('beep-place').onclick = () => { place++; load().catch(lost); };
$('beep-go').onclick = run;
$('beep-again').onclick = begin;
$('beep').addEventListener('close', () => { turn++; world = null; ended(); });
const lost = (e) => { $('beep-news').textContent = whyNot(e); };

/** Opens the match on a piece of this world. "after" is called when the window closes. */
export function playBeep(w, after) {
  world = w; ended = after; place = 0; turn++;
  start = board = new Uint8Array(GROUND * GROUND); left = INK; undo.length = 0; mode = 'wait';
  show(); $('beep-title').textContent = 'Beep wants to play'; $('beep').showModal(); $('beep-title').focus();
  load().catch(lost);
}
