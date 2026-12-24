// The match against Pip on the drawing board. In each drawing round Pip answers the player's squares with his own, on
// the same grid: never more than the player used, in his own colour. Then he makes his own prophecy, before he can
// know the player's. Points come from the prophecy, the squares at the end and how much of the player's
// own life survived.
//
// Pip is a deliberately simple opponent. He tries a few places for his squares, looks a few generations ahead and keeps
// the best one. He has no memory and learns nothing about anyone. Colour never changes who lives or dies (life.js).
import { fromDigits, place, step } from './life.js';
/** @typedef {import('./life.js').Cells} Cells */
/** @typedef {'lives' | 'dies'} Guess */
/**
 * Pip's side of a match, while it is played.
 * @typedef {object} Foe
 * @property {number} seed what his choices follow: the same drawing always gets the same answer within a match
 * @property {number} mark the player's block style in this match, 0 to MARKS - 1
 * @property {Uint8Array} small his squares on the 8 × 8 board
 * @property {Uint8Array} big his squares on the 16 × 16 board
 * @property {Guess | null} guess his prophecy, made before the player's; in the shared world he takes the other side
 * @property {Uint8Array} [start] a round of the shared world: the whole board it began with
 * @property {boolean} [won] and whether the player won it, by that world's own rule
 */
/** @typedef {{ squares: number, prophecy: number, share: number, points: number }} Side points for the prophecy and for the squares, and their sum */
/** @typedef {{ you: Side, pip: Side, survived: number, bonus: number, won: boolean | null }} Match won: true for the player, false for Pip, null for a draw */
/** What a finished match keeps on the device. `start` is the whole board of a round in the one shared world, whose own rule decided `won`. @typedef {{ small: string, big: string, guess: Guess, mark: number, won: boolean | null, start?: string }} FoeRecord */

export const PIP_NAME = 'Pip';
export const PIP_CELL = 4; // after red, green and blue (life.js)
export const PIP_COLOR = '#F2A33A'; // the orange he already wears in a round
export const MARKS = 6; // the player's block styles, m0 to m5 in gameplay.css
const TRIES = 6, LOOK = 4; // how many ideas he compares, and how far ahead he looks

/** A small repeatable random source (mulberry32). @param {number} seed @returns {() => number} */
function dice(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** @param {number} seed @param {number} mark @returns {Foe} */
export const newFoe = (seed, mark) => ({ seed, mark: ((mark % MARKS) + MARKS) % MARKS, small: new Uint8Array(64), big: new Uint8Array(256), guess: null });

/** How many squares of one colour are on a board. @param {Cells} board @param {number} color */
export function held(board, color) {
  let n = 0;
  for (let i = 0; i < board.length; i++) if (board[i] === color) n++;
  return n;
}

/** Both drawings on one grid. @param {Cells} mine @param {Cells} his @param {number} color @returns {Uint8Array} */
export const together = (mine, his, color) => Uint8Array.from(mine, (on, i) => (on ? color : his[i] ? PIP_CELL : 0));

// The shapes he knows, as steps right and down from their first square.
const SHAPES = [
  [[0, 0], [1, 0], [0, 1], [1, 1]], // a block, which stands still
  [[0, 0], [1, 0], [2, 0]], // a blinker
  [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]], // a glider
  [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]], // the r-pentomino, which grows
];

/**
 * Pip's squares for one drawing: on empty squares only, and never more than the player used.
 * @param {Cells} mine @param {number} size @param {number} seed @param {Cells | null} [land] a world that is already on the board @returns {Uint8Array}
 */
export function pipDraws(mine, size, seed, land = null) {
  const used = held(Uint8Array.from(mine, (on) => (on ? 1 : 0)), 1);
  const taken = land ? Uint8Array.from(mine, (on, i) => on || land[i]) : mine, free = taken.length - (land ? held(Uint8Array.from(taken, (on) => (on ? 1 : 0)), 1) : used);
  let mix = seed;
  for (let i = 0; i < mine.length; i++) if (mine[i]) mix = Math.imul(mix ^ (i + 1), 16777619);
  const roll = dice(mix ^ size), pick = (/** @type {number} */ n) => Math.floor(roll() * n);
  const budget = Math.min(land ? Math.ceil(free / 4) : free, used - pick(Math.floor(used / 4) + 1)); // on a shared world he leaves room to live
  let best = new Uint8Array(mine.length), bestLead = -Infinity;
  if (!budget) return best;
  for (let attempt = 0; attempt < TRIES; attempt++) {
    const his = new Uint8Array(mine.length);
    let left = budget;
    for (let turn = land ? budget : 40; left && turn; turn--) {
      const shape = SHAPES[pick(SHAPES.length)], x = pick(size), y = pick(size);
      const spots = shape.map(([dx, dy]) => ((y + dy) % size) * size + (x + dx) % size);
      if (shape.length > left || spots.some((i) => taken[i] || his[i])) continue;
      for (const i of spots) his[i] = 1;
      left -= shape.length;
    }
    // What is left over goes on single squares, so a crowded board still gets an answer.
    const open = [...his.keys()].filter((i) => !taken[i] && !his[i]);
    while (left) { his[open.splice(pick(open.length), 1)[0]] = 1; left--; }
    let board = together(taken, his, 1);
    for (let g = 0; g < LOOK; g++) board = step(board, size);
    const lead = held(board, PIP_CELL) - held(board, 1);
    if (lead > bestLead) { best = his; bestLead = lead; }
  }
  return best;
}

/** The 32 × 32 board with everybody's drawings. @param {Cells} small @param {Cells} big @param {Pick<Foe, 'small' | 'big'>} foe @param {number} color @returns {Uint8Array} */
export function placeMatch(small, big, foe, color) {
  const board = place(small, big, color), his = place(foe.small, foe.big, PIP_CELL);
  for (let i = 0; i < board.length; i++) if (!board[i]) board[i] = his[i];
  return board;
}

/** His prophecy: he watches a few generations in his head and trusts what he sees. @param {Uint8Array} board @returns {Guess} */
export function pipProphecy(board) {
  let now = board;
  for (let g = 0; g < LOOK; g++) now = step(now);
  return now.filter(Boolean).length > 8 ? 'lives' : 'dies';
}

export const PROPHECY_POINTS = 10, SQUARE_POINTS = 10, SURVIVAL_POINTS = 5;
/** How much of the player's life is left, in percent of the squares they drew; more than 100 when it grew. @param {number} left @param {number} drawn */
export const survival = (left, drawn) => (drawn ? Math.round((left / drawn) * 100) : 0);

/**
 * The points for the squares: ten shared out by what each side holds, and up to five for the player alone, by how much
 * of their own life survived. So the player can win although Pip's life survives too.
 * @param {Cells} board @param {number} color @param {number} drawn how many squares the player drew
 */
export function squarePoints(board, color, drawn) {
  const mine = held(board, color), theirs = held(board, PIP_CELL), all = mine + theirs;
  const share = all ? Math.round((SQUARE_POINTS * mine) / all) : 0;
  const survived = survival(mine, drawn);
  return { mine, theirs, survived, share, hisShare: all ? SQUARE_POINTS - share : 0, bonus: Math.round((SURVIVAL_POINTS * Math.min(100, survived)) / 100) };
}

/**
 * Who won: the prophecy, the squares at the end and the player's survival, added up.
 * @param {{ board: Cells, alive: boolean | null }} run a finished world
 * @param {Guess} guess @param {Guess} his @param {number} color @param {number} drawn how many squares the player drew @returns {Match}
 */
export function matchResult(run, guess, his, color, drawn) {
  const truth = run.alive ? 'lives' : 'dies', s = squarePoints(run.board, color, drawn);
  const right = guess === truth ? PROPHECY_POINTS : 0, hisRight = his === truth ? PROPHECY_POINTS : 0;
  const you = { squares: s.mine, prophecy: right, share: s.share, points: right + s.share + s.bonus };
  const pip = { squares: s.theirs, prophecy: hisRight, share: s.hisShare, points: hisRight + s.hisShare };
  return { you, pip, survived: s.survived, bonus: s.bonus, won: you.points === pip.points ? null : you.points > pip.points };
}

/**
 * What decided a match, so that Pip never says something the board does not show. The prophecy only counts as the reason
 * when the winner does not hold more squares; `survived` is a win with fewer squares than Pip.
 * @param {Match} m @returns {'even' | 'prophecy' | 'survived' | 'squares'}
 */
export function decidedBy({ you, pip, won }) {
  if (won === null) return 'even';
  const [first, second] = won ? [you, pip] : [pip, you];
  if (first.squares <= second.squares && first.prophecy > second.prophecy) return 'prophecy';
  return won && you.squares < pip.squares ? 'survived' : 'squares';
}

/** The start of a match kept on this device; null when its record is damaged. @param {string} small @param {string} big @param {unknown} foe @param {number} color */
export function recordedStart(small, big, foe, color) {
  const f = /** @type {Partial<FoeRecord> | null} */ (foe);
  if (typeof f?.start === 'string') return /^[0-4]{1024}$/.test(f.start) ? fromDigits(f.start) : null;
  if (!f || typeof f.small !== 'string' || typeof f.big !== 'string' || !/^[01]{64}$/.test(f.small) || !/^[01]{256}$/.test(f.big)) return null;
  return placeMatch(fromDigits(small), fromDigits(big), { small: fromDigits(f.small), big: fromDigits(f.big) }, color);
}
