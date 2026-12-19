// Pip's workshop: the Game of Life for teenagers. A 16 by 16 board, the three rules, patterns, the prophecy that
// the adults' game is built on, and twelve stations with a puzzle each (stations.js), one for every stage of Pip's
// journey. The score and the stamps live in this page only. Nothing is kept and nothing is sent.
import { createBoard, living, settle, SHAPES, WAVING_PIP as PIP, mountPlayBar, shapePreview } from './life-toy.js';
import { STATIONS } from './stations.js';
import { seasonLine, STATION } from './season.js';
import { mountHelp } from './pip-help.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const SIZE = 16, CAP = 400, PACE = [800, 500, 300, 160, 80];
$('pip').innerHTML = PIP;
$('season').textContent = seasonLine();
mountHelp({ audience: 'teens', here: 'workshop' }); // Pip, nearly on Earth, asks for help
const play = $('play'), verdict = $('verdict'), speed = /** @type {HTMLInputElement} */ ($('speed'));
const says = $('says'), boardEl = $('board');
const details = (/** @type {string} */ id) => /** @type {HTMLDetailsElement} */ ($(id));
let wasPlaying = false;
const board = createBoard({ mount: boardEl, size: SIZE, label: 'The board: sixteen rows of sixteen squares', speed: PACE[2], onChange: ({ cells, generation, playing }) => {
  const alive = living(cells);
  if (playing !== wasPlaying) {
    play.textContent = playing ? 'Pause' : 'Wake it up';
    play.classList.toggle('is-playing', playing);
    says.textContent = playing ? 'Tap to pause and edit.' : 'Paused. Try one step.';
    wasPlaying = playing;
  }
  if (generation && !alive) says.textContent = 'All gone! Draw a new start.';
  $('generation').textContent = String(generation);
  $('alive').textContent = String(alive);
} });
mountPlayBar('teens', () => { if (board.playing) board.pause(); });
board.stamp('glider');

// Magnify the real board, so panning never paints a square or copies a second game.
const bench = $('workbench'), windowMark = $('board-window');
const middle = boardEl.getElementsByTagName('button')[(SIZE / 2 - 1) * (SIZE + 1)];
let cursor = middle;
boardEl.addEventListener('focusin', ({ target }) => {
  if (target instanceof HTMLButtonElement) cursor = target;
});
function locate() {
  if (!bench.classList.contains('zoomed')) return;
  const { scrollLeft, scrollTop, scrollWidth, scrollHeight, clientWidth, clientHeight } = boardEl;
  if (!scrollWidth || !scrollHeight) return;
  windowMark.setAttribute('x', String(2 + 28 * scrollLeft / scrollWidth));
  windowMark.setAttribute('y', String(2 + 28 * scrollTop / scrollHeight));
  windowMark.setAttribute('width', String(28 * clientWidth / scrollWidth));
  windowMark.setAttribute('height', String(28 * clientHeight / scrollHeight));
}
boardEl.addEventListener('scroll', locate, { passive: true });
new ResizeObserver(locate).observe(boardEl);
function centerCursor() {
  cursor.focus({ preventScroll: true });
  if (!bench.classList.contains('zoomed')) return;
  const cell = cursor.getBoundingClientRect(), view = boardEl.getBoundingClientRect();
  boardEl.scrollBy(cell.left + cell.width / 2 - view.left - view.width / 2,
    cell.top + cell.height / 2 - view.top - view.height / 2);
  locate();
}
const panHint = 'Swipe or use the arrow keys.';
let previousHint = '';
function toggleZoom() {
  const zoomed = bench.classList.toggle('zoomed');
  $('zoom-label').textContent = zoomed ? 'Fit all' : 'Zoom in';
  if (zoomed) {
    previousHint = says.textContent || '';
    says.textContent = panHint;
    centerCursor();
    cursor.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  } else if (says.textContent === panHint) says.textContent = previousHint;
}
$('zoom').addEventListener('click', toggleZoom);
boardEl.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && bench.classList.contains('zoomed')) toggleZoom();
});

function focusBoard() {
  const current = boardEl.querySelector('.square[tabindex="0"]');
  if (current instanceof HTMLButtonElement) current.focus({ preventScroll: true });
  $('workbench').scrollIntoView({ block: 'center' });
  current?.scrollIntoView({ block: 'nearest' });
}
// Keep an opened activity in view on a phone, even when its summary was just above the bottom bar.
for (const section of document.querySelectorAll('.projects > details')) {
  section.addEventListener('toggle', () => {
    if (!(section instanceof HTMLDetailsElement && section.open)) return;
    if (section.id === 'prediction' && board.playing) board.pause();
    section.scrollIntoView({ block: 'nearest' });
  });
}
function canStart() {
  if (living(board.cells)) return true;
  says.textContent = 'Tap or choose a pattern.';
  return false;
}
// An edit starts a new round. Keep the score and stamps, but retire feedback about the old board.
function newRound() {
  if (!$('watch').hidden) {
    $('watch').hidden = true;
    verdict.textContent = score.all ? `Right so far: ${score.right} of ${score.all}.` : '';
  }
  if (said.textContent) said.textContent = '';
}
play.addEventListener('click', () => {
  if (board.playing) board.pause();
  else if (canStart()) board.play();
});
$('step').addEventListener('click', () => {
  if (!canStart()) return;
  const before = board.generation;
  board.stepOnce();
  if (before === board.generation) says.textContent = 'A still life! Nothing changes.';
  else if (living(board.cells)) says.textContent = 'One generation ahead.';
});
boardEl.addEventListener('click', (event) => {
  if (!(event.target instanceof Element && event.target.closest('.square'))) return;
  if (board.playing) board.pause();
  newRound();
  says.textContent = 'Your board. Try one step.';
}, true);
$('clear').addEventListener('click', () => {
  board.clear();
  newRound();
  says.textContent = 'Board cleared. Tap to draw.';
});
speed.addEventListener('input', () => board.setPace(PACE[Number(speed.value) - 1] || PACE[2]));

// Keep each preview tied to the exact cells it places. Selecting one returns the keyboard to the board.
/** @param {string} cue */
function showPattern(cue) {
  newRound();
  says.textContent = cue;
  details('patterns').open = false;
  cursor = middle;
  centerCursor();
  focusBoard();
}
$('surprise').addEventListener('click', () => {
  board.surprise(0.3);
  showPattern('Random start. What will survive?');
});
for (const [key, shape] of Object.entries(SHAPES)) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn shape';
  b.innerHTML = shapePreview(shape.cells);
  b.append(shape.name);
  b.addEventListener('click', () => {
    board.stamp(key);
    showPattern(`${shape.name} · ${shape.about}`);
  });
  $('shapes').insertBefore(b, $('surprise'));
}

// The prophecy: say how the board ends, then watch. Worked out here, on this device, by the same three rules.
const score = { right: 0, all: 0 };
const ENDING = { empty: 'everything died out', still: 'it froze into a still picture', loop: 'it fell into a loop that repeats for ever', restless: `it was still changing after ${CAP} generations` };
/** @param {boolean} saysAlive */
function prophesy(saysAlive) {
  const cells = board.cells;
  $('watch').hidden = false;
  if (!living(cells)) {
    verdict.textContent = 'Draw something first, or pick a pattern.';
    $('watch').scrollIntoView({ block: 'nearest' });
    return;
  }
  const end = settle(cells, SIZE, CAP);
  const right = saysAlive === end.alive;
  score.all++; if (right) score.right++;
  verdict.textContent = `You said ${saysAlive ? 'life goes on' : 'it dies out'}. ${right ? 'You were right' : 'Not this time'}: ${ENDING[end.ending]}${end.ending === 'restless' ? '' : ` after ${end.generations} ${end.generations === 1 ? 'generation' : 'generations'}`}. Right so far: ${score.right} of ${score.all}.`;
  $('watch').scrollIntoView({ block: 'nearest' });
  board.set(cells);
  board.play();
}
$('watch').addEventListener('click', focusBoard);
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
const said = $('goal-said');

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
  $('goal-title').textContent = `Station ${s.id} · ${s.animal} ${s.emoji}`;
  const myth = $('goal-myth');
  myth.replaceChildren(Object.assign(document.createElement('i'), { textContent: `${s.myth.name}.` }), ` ${s.myth.line} `,
    Object.assign(document.createElement('span'), { className: 'goal-phase', textContent: s.phase }));
  $('goal-task').textContent = s.task;
  $('goal-hint').textContent = s.hint;
  for (const id of ['hint', 'story', 'station-list']) details(id).open = false;
  said.classList.toggle('is-solved', solved.has(s.id));
  said.textContent = solved.has(s.id) ? 'Solved! Try another way, or another station.' : '';
  $('next-station').hidden = !solved.has(s.id) || solved.size === STATIONS.length;
  $('return-puzzle').textContent = `Back to the ${s.animal} puzzle ↓`;
  if (focus) $('goal-title').focus();
}
choose(STATIONS[0], false);

details('puzzles').addEventListener('toggle', () => {
  $('return-puzzle').hidden = !details('puzzles').open;
});
$('draw').addEventListener('click', () => {
  if (board.playing) board.pause();
  focusBoard();
});
$('return-puzzle').addEventListener('click', () => $('goal-title').focus());
$('next-station').addEventListener('click', () => {
  const start = STATIONS.findIndex(s => s === chosen) + 1;
  const next = [...STATIONS.slice(start), ...STATIONS.slice(0, start)].find(s => !solved.has(s.id));
  if (next) choose(next);
});

$('check').addEventListener('click', () => {
  if (!chosen) return;
  if (board.playing) board.pause();
  const { ok, said: words } = chosen.check(board.cells, SIZE);
  if (ok) {
    solved.add(chosen.id);
    const b = /** @type {HTMLButtonElement} */ (buttons.get(chosen.id));
    b.classList.add('is-solved');
    b.setAttribute('aria-label', labelOf(chosen));
  }
  const all = solved.size === STATIONS.length;
  $('solved').textContent = String(solved.size);
  $('next-station').hidden = !ok || all;
  said.textContent = ok ? `Solved! ${words}${all ? ' That is all twelve: the whole journey, from the Rat to the Pig.' : ''}` : `Not yet. ${words}`;
  said.classList.toggle('is-solved', ok);
  said.scrollIntoView({ block: 'nearest' });
});
