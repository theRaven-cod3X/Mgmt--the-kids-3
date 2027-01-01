// Pip in the classroom: draws the grids of the sheets, prints one lesson or the whole kit, and keeps a copy of the page on
// this device when the teacher asks for it. The plans are plain text in classroom.html. Nothing is written down or sent.
import { NIGHT_PICTURES, WIDE } from './night-games.js';

/** Lesson 1: boards on paper, so their edges do not meet. */
export const BOARDS = [
  ['.....', '.###.', '.....', '.....', '.....'], ['.....', '.##..', '.#...', '.....', '.....'],
  ['#...#', '.#...', '.....', '..##.', '.....'], ['.....', '..#..', '.#.#.', '..#..', '.....'],
];
/** Lesson 2. */
export const PATTERNS = /** @type {const} */ ([
  ['Block', ['.....', '.##..', '.##..', '.....', '.....']],
  ['Blinker', ['.....', '..#..', '..#..', '..#..', '.....']],
  ['Glider', ['.....', '.#...', '..##.', '.##..', '.....']],
]);
/** Lesson 5: which number of the key each letter of the picture is. */
export const NUMBERS = /** @type {Record<string, number>} */ ({ '.': 1, r: 2, w: 3, y: 4, n: 5, g: 6 });

/** One step of life on paper: nothing lives outside the board. @param {readonly string[]} rows @returns {string[]} */
export const stepOf = (rows) => rows.map((row, y) => [...row].map((cell, x) => {
  let friends = 0;
  for (const j of [-1, 0, 1]) for (const i of [-1, 0, 1]) if ((i || j) && rows[y + j]?.[x + i] === '#') friends++;
  return friends === 3 || (friends === 2 && cell === '#') ? '#' : '.';
}).join(''));
/** The house of game night in six pieces, seven squares wide and four high, A to F. */
export function pieces(rows = NIGHT_PICTURES[0]) {
  return [0, 1, 2, 3, 4, 5].map((n) => rows.slice((n >> 1) * 4, (n >> 1) * 4 + 4).map((row) => [...row.slice(n % 2 * 7, n % 2 * 7 + WIDE / 2)].map((letter) => NUMBERS[letter])));
}

/** A grid that prints without the browser's own setting for backgrounds.
 * @param {number} wide @param {number} high @param {(x: number, y: number) => { fill?: string, text?: string | number }} cell */
function grid(wide, high, cell) {
  let inside = '';
  for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) {
    const { fill = '#fff', text = '' } = cell(x, y);
    inside += `<rect x="${x * 10}" y="${y * 10}" width="10" height="10" fill="${fill}" stroke="#33407f" stroke-width=".5"/>${text ? `<text x="${x * 10 + 5}" y="${y * 10 + 7}" text-anchor="middle" font-size="5.500" fill="#1b2045">${text}</text>` : ''}`;
  }
  return `<svg viewBox="-.5 -.5 ${wide * 10 + 1} ${high * 10 + 1}" aria-hidden="true" focusable="false">${inside}</svg>`;
}
const LIT = '#ffce63';
/** @param {string} svg @param {string} [name] */
function figure(svg, name = '') {
  const one = document.createElement('figure');
  one.innerHTML = svg;
  if (name) one.append(Object.assign(document.createElement('figcaption'), { textContent: name }));
  return one;
}
/** @param {readonly string[]} rows @param {readonly string[]} [after] with a cross where a sleeping square wakes up */
const board = (rows, after) => grid(rows[0].length, rows.length, (x, y) => ({ fill: rows[y][x] === '#' ? LIT : '#fff', text: after && rows[y][x] === '.' && after[y][x] === '#' ? '✕' : '' }));

function draw() {
  /** @type {Record<string, () => HTMLElement[]>} */
  const sheets = {
    1: () => BOARDS.map((rows) => figure(board(rows))),
    2: () => PATTERNS.flatMap(([name, rows]) => [figure(board(rows), name), figure(grid(5, 5, () => ({})), 'After one step')]),
    5: () => pieces().map((rows, n) => figure(grid(7, 4, (x, y) => ({ text: rows[y][x] })), 'ABCDEF'[n])),
    answers: () => [...BOARDS.map((rows) => figure(board(rows, stepOf(rows)))), ...PATTERNS.map(([name, rows]) => figure(board(stepOf(rows)), name))],
  };
  for (const place of document.querySelectorAll('[data-sheet]')) if (place instanceof HTMLElement) place.append(...sheets[place.dataset.sheet || '']());
}

function start() {
  draw();
  const lessons = /** @type {HTMLDetailsElement[]} */ ([...document.querySelectorAll('.cl-lesson')]), said = document.getElementById('cl-said');
  /** What was open before the printing. @type {boolean[] | null} */
  let open = null;
  addEventListener('beforeprint', () => { open ??= lessons.map((one) => one.open); for (const one of lessons) one.open = true; });
  addEventListener('afterprint', () => {
    lessons.forEach((one, i) => { if (open) one.open = open[i]; one.classList.remove('cl-away'); });
    document.body.classList.remove('cl-one');
    open = null;
  });
  for (const button of document.querySelectorAll('[data-print]')) {
    if (!(button instanceof HTMLButtonElement)) continue;
    button.hidden = false;
    button.addEventListener('click', () => {
      const which = button.dataset.print;
      document.body.classList.toggle('cl-one', which !== 'all');
      for (const one of lessons) one.classList.toggle('cl-away', which !== 'all' && one.id !== 'lesson-' + which);
      print();
    });
  }
  /** @type {HTMLElement} */ (document.getElementById('cl-all')).hidden = false;
  const keep = /** @type {HTMLButtonElement} */ (document.getElementById('cl-keep'));
  document.addEventListener('pip-offline', (event) => {
    keep.disabled = false;
    if (said) said.textContent = /** @type {CustomEvent<boolean>} */ (event).detail ? 'Done. This page now opens on this device without internet.' : 'This browser cannot keep the page. Print it instead.';
  });
  keep.addEventListener('click', () => {
    keep.disabled = true;
    document.dispatchEvent(new Event('pip-keep')); // offline.js, which the shell brings along, keeps the copy
  });
}
if (globalThis.document) start();
