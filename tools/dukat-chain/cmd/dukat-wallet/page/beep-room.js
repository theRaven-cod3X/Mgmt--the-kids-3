// The window of the match against Beep. The rules are in beep.js. It signs nothing, sends nothing
// and knows no wallet: the page that opens it hands it the piece, or it plays on a ready one.
import { $ } from './parts.js';
import { ahead, BEEP, drawFor, DRAWS, ground, GROUND, held, INK, join, LINES, NEXT, onward, PIP, readyGround, RUN, WILD, winner, YOU } from './beep.js';
import { easel, lines } from './easel.js';
import { trimmed } from './testing.js';
import { held as inHand, ink, serve, show as showMenu, tellHand, zoomBar } from './shape-menu.js';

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
let world = null, piece = null, start = null, mode = 'wait', turn = 0, place = 0, draw = 0, ended = () => {};
// The two boards. "after" is where the player drew on the next one, which otherwise follows from the first.
let now = new Uint8Array(GROUND * GROUND), next = now, after = now, left = { now: INK, next: INK };
const undo = [];
const boards = ['now', 'next'].map((id) => {
  const canvas = $('beep-' + id), board = () => (id === 'now' ? now : next);
  const room = easel(canvas, {
    n: GROUND, around: true, hold: inHand, ink, open: () => mode === 'draw' && !small(canvas),
    zoomed: zoomBar(canvas.closest('figure').querySelector('figcaption'), (by) => room.zoom(by)),
    paint: (g, c) => {
      const colourOf = (at) => getComputedStyle(at).color;
      for (const [who, colour] of [[WILD, colourOf(canvas)], [YOU, ink()], [PIP, '#F2A33A'], [BEEP, colourOf($('beep-says'))]]) {
        g.fillStyle = colour;
        board().forEach((v, i) => { if (v === who) g.fillRect((i % GROUND) * c + 1, Math.floor(i / GROUND) * c + 1, c - 1, c - 1); });
      }
      lines(g, GROUND, getComputedStyle(canvas).borderTopColor);
    },
    free: (squares) => squares.length <= left[id] && squares.every((i) => !board()[i]),
    put: (squares) => {
      if (squares.length > left[id]) return tellHand('Only ' + (left[id] === 1 ? '1 square' : left[id] + ' squares') + ' left on this board.');
      if (squares.some((i) => board()[i])) return tellHand('Something lives there already. Press a free place.');
      tellHand(''); keepLast(); lay(id, squares); show();
    },
    pen: (squares, begins) => {
      const free = squares.filter((i) => !board()[i]).slice(0, left[id]);
      if (!free.length) { if (begins) tellHand(left[id] ? 'Something lives there already. Press a free place.' : 'No squares left on this board.'); return; }
      if (begins) { tellHand(''); keepLast(); }
      lay(id, free); show();
    },
    tells: (x, y) => { front(id); tellHand('Row ' + (y + 1) + ', column ' + (x + 1)); },
  });
  canvas.addEventListener('pointerdown', () => { if (small(canvas)) { front(id); room.draw(); } });
  return { id, canvas, room };
});
/** On a phone one board is large and the other small beside the counts. Pressing the small one makes it the large one. */
function front(id) { for (const b of boards) b.canvas.closest('figure').classList.toggle('front', b.id === id); }
function small(canvas) { return getComputedStyle(canvas).getPropertyValue('--small').trim() === '1'; }
front('now');

function paint() {
  for (const { room } of boards) room.draw();
  const all = [['you', YOU], ['pip', PIP], ['his', BEEP]].map(([is, who]) => [is, held(now, who)]), sum = all.reduce((n, [, k]) => n + k, 0);
  for (const [is, k] of all) { $('beep-' + is).textContent = count(k); $('beep-' + is).parentElement.style.flexGrow = sum ? 1 + (6 * k) / sum : 1; }
}
const drew = () => left.now < INK || left.next < INK;
function show() {
  paint();
  $('beep-tools').hidden = $('beep-place').hidden = mode !== 'draw'; $('beep-place').hidden ||= drew() || draw > 1;
  $('beep').classList.toggle('plays', mode === 'run' || mode === 'end');
  $('beep-go').hidden = mode !== 'draw'; $('beep-go').disabled = !drew();
  $('beep-again').hidden = $('beep-done').hidden = mode !== 'end'; $('beep-leave').hidden = mode === 'end';
  for (const { id } of boards) $('beep-left-' + id).textContent = mode === 'draw' ? left[id] + ' left' : '';
  if (mode === 'draw') { $('beep-news').textContent = 'Draw ' + draw + ' of ' + DRAWS; serve($('beep-tools'), forBeep, paint); showMenu(); }
}
const keepLast = () => undo.push([now, next, after, { ...left }]);
/** Puts the player's squares on one of the boards. */
function lay(id, squares) {
  const put = (board) => { const b = board.slice(); for (const i of squares) b[i] = YOU; return b; };
  left[id] -= squares.length;
  if (id === 'next') { next = put(next); after = after.slice(); for (const i of squares) after[i] = 1; return; }
  now = put(now);
  const plain = ahead(now); // what the first board becomes has changed, and squares on the next one can lose their place
  after = after.map((v, i) => (v && !plain[i] ? 1 : 0));
  left.next = INK - held(after, 1);
  next = join(plain, after, YOU);
}
function back() { const last = undo.pop(); if (last) [now, next, after, left] = last; show(); }
const forBeep = { zooms: true, most: INK, undo: back, canUndo: () => undo.length > 0,
  forMe: () => {
    keepLast();
    for (const [id, board] of [['now', () => now], ['next', () => next]]) { const was = board(), b = was.slice(); drawFor(b, left[id]); lay(id, [...b.keys()].filter((i) => b[i] && !was[i])); }
    show();
  },
  keep: () => trimmed(now.map((v) => (v === YOU ? 1 : 0)), GROUND) };

const says = (line) => { $('beep-says').hidden = !LINES[line]; $('beep-says').textContent = LINES[line] ? '“' + LINES[line] + '”' : ''; };
/** The next draw, on the board as it is now. */
function again(board) {
  draw++; mode = 'draw'; front('now'); for (const { room } of boards) room.zoom(0); undo.length = 0; left = { now: INK, next: INK };
  now = board; next = ahead(board); after = new Uint8Array(board.length);
  show();
}
function begin() {
  turn++; draw = 0;
  $('beep-title').textContent = 'Beep wants to play'; $('beep-does').hidden = false;
  says(!piece || met(world.id)[world.side] ? 'before' : 'joins');
  again(start);
}
async function load() {
  const mine = world, number = place;
  if (!piece) {
    start = readyGround(number);
    $('beep-where').textContent = 'A ready board for practice. Nothing is kept or sent.';
    return begin();
  }
  $('beep-news').textContent = 'Reading a piece of your world.';
  const got = await piece(number);
  if (mine !== world || number !== place) return; // closed or moved on meanwhile
  start = ground(got.board);
  $('beep-where').textContent = 'A real piece of your world: ' + GROUND + ' × ' + GROUND + ' squares, from column ' + count(got.x + 1) + ' and row ' + count(got.y + 1) + '.';
  begin();
}
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const rest = (ms) => new Promise((done) => { setTimeout(done, ms); });

async function run() {
  if (mode !== 'draw' || !drew()) return;
  const mine = ++turn, all = onward(now, after, INK - left.now);
  mode = 'run'; front('now'); $('beep-does').hidden = true; says('before');
  now = all[0]; next = all[NEXT];
  $('beep-news').textContent = 'Pip and Beep have drawn on the next board.';
  show(); $('beep-title').focus({ preventScroll: true }); $('beep-now').closest('.two').scrollIntoView({ block: 'nearest' });
  await rest(calm() ? 0 : 1600);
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
  if (piece) keep(world.id, world.side, won === 'you');
  $('beep-title').textContent = { you: 'You win', pip: 'Pip wins', beep: 'Beep wins', draw: 'A draw' }[won];
  $('beep-news').textContent = 'You have ' + count(held(now, YOU)) + ' living squares, Pip ' + count(held(now, PIP)) + ' and Beep ' + count(held(now, BEEP)) + '.' + (!piece ? '' : ' Your world stays as it was.');
  says(won);
  show(); $('beep-title').focus();
}

$('beep-place').onclick = () => { place++; load().catch(lost); };
$('beep-go').onclick = run;
$('beep-again').onclick = begin;
$('beep').addEventListener('close', () => { turn++; world = null; ended(); });
const lost = (e) => { $('beep-news').textContent = e.message; };

/**
 * Opens the match on a piece of this world. "whenDone" is called when the window closes, and "read" gives the piece at
 * a place, with its first column x and row y. Without "read" it is played on a ready piece.
 */
export function playBeep(w, whenDone, read = null) {
  world = w; piece = read; ended = whenDone; place = 0; turn++;
  start = now = next = after = new Uint8Array(GROUND * GROUND); undo.length = 0; mode = 'wait';
  show(); $('beep-title').textContent = 'Beep wants to play'; $('beep').showModal(); $('beep-title').focus();
  load().catch(lost);
}
/** Opens a practice match on a ready piece. It needs no world and no wallet, and its result is kept nowhere. */
export const practiseWithBeep = () => playBeep({}, () => {});
