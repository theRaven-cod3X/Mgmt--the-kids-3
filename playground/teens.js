// Pip's workshop: the Game of Life for teenagers. A 16 by 16 board, the three rules, patterns, the prophecy that
// the adults' game is built on, and twelve stations with a puzzle each (stations.js), one for every stage of Pip's
// journey. The score and the stamps live in this page only. Nothing is kept and nothing is sent.
import { createBoard, living, settle, SHAPES, PIP } from './life-toy.js';
import { STATIONS } from './stations.js';
import { seasonLine, STATION } from './season.js';
import { mountHelp } from './pip-help.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const SIZE = 16, CAP = 400, PACE = [800, 500, 300, 160, 80];
$('pip').innerHTML = PIP;
$('season').textContent = seasonLine();
mountHelp({ audience: 'teens', here: 'workshop' }); // Pip, nearly on Earth, asks for help
const play = $('play'), verdict = $('verdict'), speed = /** @type {HTMLInputElement} */ ($('speed'));
const board = createBoard({ mount: $('board'), size: SIZE, label: 'The board: sixteen rows of sixteen squares', speed: PACE[2], onChange: ({ cells, generation, playing }) => {
  play.textContent = playing ? 'Pause' : 'Wake it up';
  play.classList.toggle('is-playing', playing);
  $('generation').textContent = String(generation);
  const count = living(cells);
  $('alive').textContent = String(count);
  if (count) $('board-hint').textContent = '';
} });
function ready() {
  if (living(board.cells)) return true;
  $('board-hint').textContent = 'Tap a square or choose Random start first.';
  return false;
}
play.addEventListener('click', () => {
  if (board.playing) board.pause();
  else if (ready()) board.play();
});
$('step').addEventListener('click', () => { if (ready()) board.stepOnce(); });
function backToBoard() {
  const grid = $('board');
  const square = grid.querySelector('[tabindex="0"]');
  if (square instanceof HTMLElement) square.focus({ preventScroll: true });
  grid.scrollIntoView({ block: 'center' });
}
for (const link of document.querySelectorAll('a[href="#board"]')) link.addEventListener('click', (event) => {
  if (event instanceof MouseEvent && (event.ctrlKey || event.shiftKey || event.metaKey || event.altKey)) return;
  event.preventDefault();
  backToBoard();
});
$('surprise').addEventListener('click', () => board.surprise(0.3));
$('clear').addEventListener('click', () => board.clear());
speed.addEventListener('input', () => board.setPace(PACE[Number(speed.value) - 1] || PACE[2]));
for (const [key, shape] of Object.entries(SHAPES)) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn shape';
  b.append(shape.name, Object.assign(document.createElement('small'), { textContent: shape.about }));
  b.addEventListener('click', () => { board.stamp(key); backToBoard(); });
  $('shapes').append(b);
}

// The prophecy: say how the board ends, then watch. Worked out here, on this device, by the same three rules.
const score = { right: 0, all: 0 };
const ENDING = { empty: 'everything died out', still: 'it froze into a still picture', loop: 'it fell into a loop that repeats for ever', restless: `it was still changing after ${CAP} generations` };
/** @param {boolean} saysAlive */
function prophesy(saysAlive) {
  const cells = board.cells;
  if (!living(cells)) { verdict.textContent = 'Draw something first, or pick a pattern.'; return; }
  const end = settle(cells, SIZE, CAP);
  const right = saysAlive === end.alive;
  score.all++; if (right) score.right++;
  verdict.textContent = `You said ${saysAlive ? 'life goes on' : 'it dies out'}. ${right ? 'You were right' : 'Not this time'}: ${ENDING[end.ending]}${end.ending === 'restless' ? '' : ` after ${end.generations} ${end.generations === 1 ? 'generation' : 'generations'}`}. Right so far: ${score.right} of ${score.all}. Watch it happen.`;
  board.set(cells);
  board.play();
}
$('lives').addEventListener('click', () => prophesy(true));
$('dies').addEventListener('click', () => prophesy(false));

// ---------- the twelve stations ----------
// The first station's puzzle waits under the board; pick another station and its puzzle takes the place. Check the
// board against it; a solved station gets a stamp that lasts until the page is closed. No timer, no streak, nothing
// to lose.
/** @type {Set<string>} */
const solved = new Set();
/** @type {Map<string, HTMLButtonElement>} */
const buttons = new Map();
let chosen = /** @type {(typeof STATIONS)[number] | null} */ (null);
const goal = $('goal'), said = $('goal-said');

/** The button's words for a screen reader: which station, and whether it is stamped. @param {(typeof STATIONS)[number]} s */
const labelOf = (s) => `Station ${s.id}, the ${s.animal}${Number(s.id) === STATION.at ? ', where Pip is now' : ''}${solved.has(s.id) ? ', solved' : ''}`;
for (const s of STATIONS) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'station'; b.dataset.id = s.id;
  b.setAttribute('aria-pressed', 'false');
  b.setAttribute('aria-label', labelOf(s));
  b.append(Object.assign(document.createElement('span'), { className: 'station-emoji', textContent: s.emoji }),
    Object.assign(document.createElement('span'), { className: 'station-name', textContent: `${s.id} ${s.animal}` }),
    Object.assign(document.createElement('span'), { className: 'station-stamp', textContent: 'Solved' }));
  if (Number(s.id) === STATION.at) b.append(Object.assign(document.createElement('span'), { className: 'station-pip', textContent: 'Pip is here' }));
  b.addEventListener('click', () => choose(s));
  buttons.set(s.id, b);
  const li = document.createElement('li');
  li.append(b);
  $('stations').append(li);
}

/** @param {(typeof STATIONS)[number]} s @param {boolean} [focus] move the keyboard to the puzzle */
function choose(s, focus = true) {
  chosen = s;
  for (const [id, b] of buttons) b.setAttribute('aria-pressed', String(id === s.id));
  $('goal-title').textContent = `Station ${s.id}: the ${s.animal} ${s.emoji}`;
  const myth = $('goal-myth');
  myth.replaceChildren(Object.assign(document.createElement('i'), { textContent: `${s.myth.name}.` }), ` ${s.myth.line} `,
    Object.assign(document.createElement('span'), { className: 'goal-phase', textContent: s.phase }));
  $('goal-task').textContent = s.task;
  $('goal-hint').textContent = s.hint;
  /** @type {HTMLDetailsElement} */ (goal.querySelector('details')).open = false;
  said.textContent = solved.has(s.id) ? 'Solved already. Try another way, or another station.' : 'Make it on the board above, then check it.';
  said.classList.toggle('is-solved', solved.has(s.id));
  if (focus) $('goal-title').focus();
}
choose(STATIONS[0], false);

$('check').addEventListener('click', () => {
  if (!chosen) return;
  const { ok, said: words } = chosen.check(board.cells, SIZE);
  if (ok) {
    solved.add(chosen.id);
    const b = /** @type {HTMLButtonElement} */ (buttons.get(chosen.id));
    b.classList.add('is-solved');
    b.setAttribute('aria-label', labelOf(chosen));
  }
  const all = solved.size === STATIONS.length;
  said.textContent = ok ? `Solved! ${words}${all ? ' That is all twelve: the whole journey, from the Rat to the Pig.' : ''}` : `Not yet. ${words}`;
  said.classList.toggle('is-solved', ok);
});
