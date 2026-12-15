// Pip's workshop: the Game of Life for teenagers. A 16 by 16 board, the three rules, patterns, and the prophecy
// that the adults' game is built on. The score lives in this page only. Nothing is kept and nothing is sent.
import { createBoard, living, settle, SHAPES, PIP } from './life-toy.js';
import { mountHelp } from './pip-help.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const SIZE = 16, CAP = 400, PACE = [800, 500, 300, 160, 80];
$('pip').innerHTML = PIP;
mountHelp({ audience: 'teens', here: 'workshop' }); // Pip, nearly on Earth, asks for help
const play = $('play'), verdict = $('verdict'), speed = /** @type {HTMLInputElement} */ ($('speed'));
const board = createBoard({ mount: $('board'), size: SIZE, label: 'The board: sixteen rows of sixteen squares', speed: PACE[2], onChange: ({ cells, generation, playing }) => {
  play.textContent = playing ? 'Pause' : 'Play';
  $('generation').textContent = String(generation);
  $('alive').textContent = String(living(cells));
} });
play.addEventListener('click', () => (board.playing ? board.pause() : board.play()));
$('step').addEventListener('click', () => board.stepOnce());
$('surprise').addEventListener('click', () => board.surprise(0.3));
$('clear').addEventListener('click', () => board.clear());
speed.addEventListener('input', () => board.setPace(PACE[Number(speed.value) - 1] || PACE[2]));
for (const [key, shape] of Object.entries(SHAPES)) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn shape';
  b.append(shape.name, Object.assign(document.createElement('small'), { textContent: shape.about }));
  b.addEventListener('click', () => board.stamp(key));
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
