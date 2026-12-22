// Pip's workshop: the Game of Life for teenagers. A 16 by 16 board, the three rules, patterns, the prophecy that
// the adults' game is built on, and twelve stations with a puzzle each (stations.js), one for every stage of Pip's
// journey. The score and the stamps live in this page only. Nothing is kept and nothing is sent.
import { createBoard, living, settle, SHAPES, PIP, shapeButton, toyStops, visitToy } from './life-toy.js';
import { STATIONS, worldFact } from './stations.js';
import { seasonLine, STATION } from './season.js';
import { mountHelp } from './pip-help.js';
import { blinkerAnswer, nextGeneration, miniBoard, paint } from './welcome.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const SIZE = 16, CAP = 400, PACE = [800, 500, 300, 160, 80];
$('pip').innerHTML = PIP;
$('season').textContent = seasonLine();
mountHelp({ audience: 'teens', here: 'workshop' }); // Pip, nearly on Earth, asks for help
const play = $('play'), verdict = $('verdict'), speed = /** @type {HTMLInputElement} */ ($('speed'));
const rewind = $('rewind'), fact = $('world-fact');
/** The board as the visitor made it, before the rules changed it. Lives in this page only. @type {number[]} */
let start = [];
const board = createBoard({ mount: $('board'), size: SIZE, label: 'The board: sixteen rows of sixteen squares', speed: PACE[2], onChange: ({ cells, generation, playing }) => {
  play.textContent = playing ? 'Pause' : 'Wake it up';
  play.classList.toggle('is-playing', playing);
  $('generation').textContent = String(generation);
  $('alive').textContent = String(living(cells));
  if (!generation) start = cells;
  // The way back stays in place while the board runs; what the world does is said once it stops.
  rewind.hidden = !generation;
  const now = generation && !playing ? worldFact(cells, SIZE) : '';
  if (fact.textContent !== now) fact.textContent = now;
} });

// Keep the same board, timer and keyboard focus. Only the window onto the squares changes.
const zoom = $('board-zoom'), frame = $('board-window'), map = $('board-map');
let centreX = 0.5, centreY = 0.5;
// This small diagram shows which part of the 16 by 16 board is in view, even when it is empty.
function markView() {
  if (map.hidden) return;
  const area = $('board-area').style;
  area.width = (100 * frame.clientWidth / frame.scrollWidth) + '%';
  area.height = (100 * frame.clientHeight / frame.scrollHeight) + '%';
  area.left = (100 * frame.scrollLeft / frame.scrollWidth) + '%';
  area.top = (100 * frame.scrollTop / frame.scrollHeight) + '%';
}
frame.addEventListener('scroll', markView);
if ('ResizeObserver' in window) new ResizeObserver(markView).observe(frame);
function centreView() {
  frame.scrollTo(frame.scrollWidth * centreX - frame.clientWidth / 2, frame.scrollHeight * centreY - frame.clientHeight / 2);
  markView();
}
function centreOnSquare(/** @type {Event} */ event) {
  if (frame.classList.contains('zoomed') || !(event.target instanceof HTMLButtonElement)) return;
  const i = Number(event.target.dataset.i);
  centreX = (i % SIZE + 0.5) / SIZE;
  centreY = (Math.floor(i / SIZE) + 0.5) / SIZE;
}
$('board').addEventListener('focusin', centreOnSquare);
$('board').addEventListener('click', centreOnSquare); // Touch can activate a square without focusing it.
const touch = window.matchMedia('(pointer: coarse)');
const drawHint = touch.matches ? 'Tap to draw.' : 'Click to draw.';
zoom.hidden = false;
$('zoom-hint').textContent = drawHint;
zoom.addEventListener('click', () => {
  const enlarge = !frame.classList.contains('zoomed');
  if (!enlarge) {
    centreX = (frame.scrollLeft + frame.clientWidth / 2) / frame.scrollWidth;
    centreY = (frame.scrollTop + frame.clientHeight / 2) / frame.scrollHeight;
  }
  frame.classList.toggle('zoomed', enlarge);
  map.hidden = !enlarge;
  $('zoom-label').textContent = enlarge ? 'Fit board' : 'Zoom in';
  $('zoom-plus').style.display = enlarge ? 'none' : '';
  $('zoom-hint').textContent = enlarge ? (touch.matches ? 'Swipe to pan.' : 'Scroll to pan.') : drawHint;
  if (enlarge) centreView();
});

play.addEventListener('click', () => (board.playing ? board.pause() : board.play()));
$('step').addEventListener('click', () => board.stepOnce());
rewind.addEventListener('click', () => { board.set(start); play.focus({ preventScroll: true }); });
$('surprise').addEventListener('click', () => board.surprise(0.3));
$('clear').addEventListener('click', () => board.clear());
speed.addEventListener('input', () => board.setPace(PACE[Number(speed.value) - 1] || PACE[2]));
for (const [key, shape] of Object.entries(SHAPES)) {
  const b = shapeButton(shape);
  b.addEventListener('click', () => {
    board.stamp(key);
    visitToy('board');
    // A keyboard return can focus a corner. Zoom should still find the new pattern.
    centreX = centreY = 0.5;
    if (frame.classList.contains('zoomed')) centreView();
  });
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
  verdict.textContent = `You said ${saysAlive ? 'life goes on' : 'it dies out'}. ${right ? 'You were right' : 'Not this time'}: ${ENDING[end.ending]}${end.ending === 'restless' ? '' : ` (after ${end.generations} ${end.generations === 1 ? 'generation' : 'generations'})`}. Right so far: ${score.right} of ${score.all}. Watch it happen.`;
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
const goal = $('goal'), said = $('goal-said'), next = $('next-puzzle');
/** One green button at a time: Try on board, or Next puzzle once this one is solved. @param {boolean} on */
const offerNext = (on) => { next.hidden = !on; $('goal-try').classList.toggle('go', !on); };
/** The first unsolved station after the chosen one, round past the twelfth. */
const nextStation = () => {
  const at = chosen ? STATIONS.indexOf(chosen) + 1 : 0;
  return [...STATIONS.slice(at), ...STATIONS.slice(0, at)].find((s) => !solved.has(s.id));
};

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
  myth.replaceChildren(Object.assign(document.createElement('i'), { textContent: s.myth.name }), '. ', `${s.myth.line} `,
    Object.assign(document.createElement('span'), { className: 'goal-phase', textContent: s.phase }));
  $('goal-task').textContent = s.task;
  $('goal-hint').textContent = s.hint;
  /** @type {HTMLDetailsElement} */ (goal.querySelector('details')).open = false;
  said.textContent = solved.has(s.id) ? 'Solved already. Try another way, or another station.' : 'Make it on the board above, then check it.';
  said.classList.toggle('is-solved', solved.has(s.id));
  offerNext(false);
  if (focus) {
    $('station-now').hidden = false;
    $('station-active').replaceChildren(`${s.emoji} `, `${s.id} ${s.animal}`);
    $('station-task').textContent = s.task;
    visitToy('goal-title');
  }
}
choose(STATIONS[0], false);
next.addEventListener('click', () => { const s = nextStation(); if (s) choose(s); });
$('pip-puzzle').hidden = false;
$('pip-puzzle').addEventListener('click', () => choose(STATIONS[STATION.at - 1]));
toyStops();

// The opening: the Blinker. Guess first, then step it yourself; it never moves on its own.
{
  const { start, answer } = blinkerAnswer();
  let cells = start, generation = 0, guessed = false;
  const grid = miniBoard(start, 5, 'blinker-board');
  $('blinker').replaceWith(grid);
  const said = $('blinker-said'), stepButton = $('blinker-step'), gen = $('blinker-gen');
  const build = /** @type {HTMLElement} */ (document.querySelector('.blinker-more [data-jump]'));
  build.hidden = true; // toyStops() shows every jump; this one waits for a guess
  const WORDS = { stays: 'stays as it is', turns: 'turns', fades: 'fades away' };
  const stepOnce = () => {
    cells = nextGeneration(cells, 5); generation++;
    paint(grid, cells);
    gen.textContent = `Generation ${generation}`;
  };
  for (const button of document.querySelectorAll('#blinker-choices [data-guess]')) {
    if (!(button instanceof HTMLButtonElement)) continue;
    button.addEventListener('click', () => {
      const guess = /** @type {keyof typeof WORDS} */ (button.dataset.guess);
      for (const other of document.querySelectorAll('#blinker-choices button')) other.setAttribute('aria-pressed', String(other === button));
      if (!guessed) { guessed = true; stepOnce(); }
      said.textContent = guess === answer
        ? 'Yes! The row turns into a column. The middle square keeps two neighbours, the ends die, and two new squares are born. Step again and it turns back.'
        : `You said it ${WORDS[guess]}. Look: the row turns into a column. The middle square keeps two neighbours, the ends die, and two new squares are born.`;
      stepButton.hidden = false;
      build.hidden = false;
    });
  }
  stepButton.addEventListener('click', () => {
    stepOnce();
    // The first step made a column, so the words follow the board from here.
    said.textContent = generation % 2 ? 'The row turns into a column.' : 'The column turns back into a row.';
  });
}

$('check').addEventListener('click', () => {
  if (!chosen) return;
  let answer = chosen.check(board.cells, SIZE);
  // The puzzles ask for a start. After Wake it up the board has moved on, so the start that was drawn counts too.
  if (!answer.ok && board.generation) {
    const first = chosen.check(start, SIZE);
    if (first.ok) answer = first;
  }
  const { ok, said: words } = answer;
  if (ok) {
    solved.add(chosen.id);
    const b = /** @type {HTMLButtonElement} */ (buttons.get(chosen.id));
    b.classList.add('is-solved');
    b.setAttribute('aria-label', labelOf(chosen));
  }
  const all = solved.size === STATIONS.length;
  // Each sentence is its own piece of text, so the shell can say every one in the page's language.
  if (ok) said.replaceChildren('Solved!', ' ', words, ' ', all ? 'That is all twelve: the whole journey, from the Rat to the Pig.' : '');
  else said.textContent = `Not yet. ${words}`;
  said.classList.toggle('is-solved', ok);
  offerNext(ok && !all);
});
