// Pip's garden: the Game of Life for small hands. Eight by eight squares, four big buttons, and Pip saying what he sees.
// It keeps nothing and sends nothing.
import { createBoard, living, SHAPES, PIP } from './life-toy.js';
import { mountHelp } from './pip-help.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
$('pip').innerHTML = PIP;
mountHelp({ audience: 'kids', here: 'garden' }); // Pip, nearly on Earth, asks for help: a kids' page lists only Pip's own places
const says = $('says'), play = $('play');
let wasPlaying = false;
const board = createBoard({ mount: $('board'), size: 8, label: 'The garden: eight rows of eight squares', speed: 550, onChange: ({ cells, generation, playing }) => {
  play.textContent = playing ? 'Pause' : 'Play';
  const seeds = living(cells);
  // Pip speaks when something changes for good, not at every step: a screen reader would otherwise never stop talking.
  if (!seeds) says.textContent = generation ? 'The garden is empty now. Plant some more seeds!' : 'Tap the squares to plant seeds. Then press Play.';
  else if (playing && !wasPlaying) says.textContent = 'Watch them grow!';
  else if (!playing && wasPlaying) says.textContent = generation ? `The garden rested after ${generation} ${generation === 1 ? 'step' : 'steps'}. Plant more, or try a shape!` : 'Press Play when you are ready.';
  else if (!playing && !generation) says.textContent = seeds === 1 ? 'One seed. It needs friends!' : `${seeds} seeds planted. Press Play!`;
  wasPlaying = playing;
} });
play.addEventListener('click', () => (board.playing ? board.pause() : board.play()));
$('step').addEventListener('click', () => board.stepOnce());
$('surprise').addEventListener('click', () => board.surprise(0.32));
$('clear').addEventListener('click', () => board.clear());
for (const key of ['block', 'blinker', 'glider', 'toad']) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn shape';
  b.append(SHAPES[key].name, Object.assign(document.createElement('small'), { textContent: SHAPES[key].about }));
  b.addEventListener('click', () => board.stamp(key));
  $('shapes').append(b);
}
