// Pip's workshop: the Game of Life for teenagers. A 16 by 16 board, the three rules, patterns, the prophecy that
// the adults' game is built on, and twelve stations with a puzzle each (stations.js), one for every stage of Pip's
// journey. The score lives in this page only. Solved puzzles stay solved on this device (garden-saves.js) until the
// visitor forgets them. Nothing is sent.
import { createBoard, living, settle, SHAPES, PIP, shapeButton, toyStops, visitToy } from './life-toy.js';
import { carryPiece, paintButtons, pieceArt, pieceSquares, rowsOf, stepsBack, toolRow } from './board-tools.js';
import { STATIONS, worldFact } from './stations.js';
import { forgetSolved, keepSolved, solvedPuzzles } from './garden-saves.js';
import { seasonLine, stationOn } from './season.js';
import { mountHelp } from './pip-help.js';
import { blinkerAnswer, nextGeneration, miniBoard, paint } from './welcome.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const SIZE = 16, CAP = 400, PACE = [800, 500, 300, 160, 80];
$('pip').innerHTML = PIP;
$('season').textContent = seasonLine();
mountHelp({ audience: 'teens', here: 'workshop' }); // Pip, just landed, asks for help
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

// Hold and drag to draw or erase, take a step back, and drag a pattern onto the board (board-tools.js).
/** @type {import('./board-tools.js').Tool} */
let tool = 'pencil';
const past = stepsBack(() => board.cells, (cells) => board.set([...cells]));
const tools = toolRow({ t: (text) => text, undo: () => { past.undo(); }, take: (next) => { tool = next; $('board').classList.toggle('is-moved', next === 'move'); } });
// On a phone the patterns are further down, so the small ones also wait right under the board.
const tray = Object.assign(document.createElement('div'), { className: 'piece-tray is-phone' });
tray.setAttribute('role', 'group');
tray.setAttribute('aria-label', 'Hold and drag to draw. Drag a piece onto the board, or tap it.');
$('board-window').after(tools.el, tray);
paintButtons($('board'), { tool: () => tool, size: SIZE, alive: (i) => !!board.cells[i], put: (i, on) => board.put(i, on), remember: () => past.remember() });
const squares = /** @type {HTMLElement[]} */ ([...document.querySelectorAll('#board .square')]);
/** Marks where a pattern would land. @param {readonly number[]} spots */
const markSpots = (spots) => squares.forEach((b, i) => b.classList.toggle('is-spot', spots.includes(i)));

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
  tools.movable(enlarge); // a swipe moves the larger board, a tap still draws; the pencil draws lines there, too
  map.hidden = !enlarge;
  $('zoom-label').textContent = enlarge ? 'Fit board' : 'Zoom in';
  $('zoom-plus').style.display = enlarge ? 'none' : '';
  $('zoom-hint').textContent = enlarge ? (touch.matches ? 'Swipe to pan.' : 'Scroll to pan.') : drawHint;
  if (enlarge) centreView();
});

play.addEventListener('click', () => (board.playing ? board.pause() : board.play()));
$('step').addEventListener('click', () => board.stepOnce());
rewind.addEventListener('click', () => { board.set(start); play.focus({ preventScroll: true }); });
$('surprise').addEventListener('click', () => { past.remember(); board.surprise(0.3); });
$('clear').addEventListener('click', () => { past.remember(); board.clear(); });
speed.addEventListener('input', () => board.setPace(PACE[Number(speed.value) - 1] || PACE[2]));
for (const [key, shape] of Object.entries(SHAPES)) {
  const b = shapeButton(shape), near = document.createElement('button');
  near.type = 'button'; near.className = 'btn';
  const rows = rowsOf(shape.cells);
  near.append(pieceArt(rows), Object.assign(document.createElement('span'), { textContent: shape.name }));
  near.addEventListener('click', () => b.click());
  if (key !== 'pulsar') tray.append(near);
  for (const piece of [b, near]) carryPiece(piece, { rows: () => rows, square: () => squares[1].getBoundingClientRect().left - squares[0].getBoundingClientRect().left, show: (at) => markSpots(at < 0 ? [] : pieceSquares(rows, at, SIZE)),
    over: ({ clientX, clientY }) => { const at = document.elementsFromPoint(clientX, clientY).find((n) => squares.includes(/** @type {HTMLElement} */ (n))); return at ? squares.indexOf(/** @type {HTMLElement} */ (at)) : -1; },
    ink: () => (document.body.matches('.vn-night, .vn-xmas') ? '#7FE9D8' : '#1C6E6A'), drop: (at) => { past.remember(); board.stamp(key, at); } });
  b.addEventListener('click', () => {
    past.remember();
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
// board against it; a solved station gets a stamp, which stays on this device until it is forgotten. No timer, no streak, nothing
// to lose.
/** @type {Set<string>} */
const solved = new Set(solvedPuzzles().filter((id) => STATIONS.some((s) => s.id === id)));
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

// A station's own words are its name for a screen reader and for voice control, so what is said is what is shown.
for (const s of STATIONS) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'station'; b.dataset.id = s.id;
  b.setAttribute('aria-pressed', 'false');
  const emoji = Object.assign(document.createElement('span'), { className: 'station-emoji', textContent: s.emoji });
  emoji.setAttribute('aria-hidden', 'true');
  b.append(emoji,
    Object.assign(document.createElement('span'), { className: 'station-name', textContent: `${s.id} ${s.animal}` }),
    Object.assign(document.createElement('span'), { className: 'station-stamp', textContent: 'Solved' }));
  b.classList.toggle('is-solved', solved.has(s.id));
  if (Number(s.id) === stationOn().at) b.append(Object.assign(document.createElement('span'), { className: 'station-pip', textContent: 'Pip is here' }));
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
const forget = $('forget-solved');
forget.hidden = !solved.size;
forget.addEventListener('click', () => {
  forgetSolved(); solved.clear();
  for (const b of buttons.values()) b.classList.remove('is-solved');
  if (chosen) choose(chosen, false);
  forget.hidden = true;
  said.textContent = 'All twelve puzzles are new again.';
  $('stations-title').tabIndex = -1; $('stations-title').focus({ preventScroll: true });
});
next.addEventListener('click', () => { const s = nextStation(); if (s) choose(s); });
$('pip-puzzle').hidden = false;
$('pip-puzzle').addEventListener('click', () => choose(STATIONS[stationOn().at - 1]));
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
    keepSolved([...solved]); // where the device keeps nothing, the stamp lasts as long as the page
    forget.hidden = false;
    document.dispatchEvent(new CustomEvent('pip-played', { detail: 'workshop' })); // a stamp for the passport (shell.js)
    const b = /** @type {HTMLButtonElement} */ (buttons.get(chosen.id));
    b.classList.add('is-solved');
  }
  const all = solved.size === STATIONS.length;
  // Each sentence is its own piece of text, so the shell can say every one in the page's language.
  if (ok) said.replaceChildren('Solved!', ' ', words, ' ', all ? 'That is all twelve: the whole journey, from the Rat to the Pig.' : '');
  else said.textContent = `Not yet. ${words}`;
  said.classList.toggle('is-solved', ok);
  offerNext(ok && !all);
});
