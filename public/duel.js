// The match against Pip on the drawing board. The small board is the player's alone. On the bigger one Pip answers both
// drawings with his own squares, in his own colour: as many as the player used, or up to 5% fewer. Then both foretell how
// many squares will live at the end: far fewer than at the start, about as many, or clearly more. Points come from the
// prophecy, the squares at the end and how much of each side's own life survived.
//
// Pip wants a close match, whatever the player draws. He has 24 ideas, many of them borrowed from the player's own
// shapes, and plays each to its end in his head. He takes the one that ends nearest to a small lead for one side or the
// other; which side and how small is up to chance. His prophecy is what came out most often in his first three ideas, so
// he can be wrong about the one he takes. So no drawing beats him nearly every time, and a beginner is not lost against
// him (scripts/try-pip.mjs measures both). He has no memory and learns nothing about anyone. Colour never changes who lives
// or dies (life.js).
import { CAP, N, fromDigits, place, population } from './life.js';
/** @typedef {import('./life.js').Cells} Cells */
/** @typedef {'few' | 'same' | 'more'} Count what somebody foretells about the squares at the end, beside those at the start */
/** @typedef {'lives' | 'dies' | Count} Guess the first two are from matches before 26 December 2026 */
/**
 * Pip's side of a match, while it is played.
 * @typedef {object} Foe
 * @property {number} seed what his choices follow: the same drawings always get the same answer within a match
 * @property {number} mark the player's block style in this match, 0 to MARKS - 1
 * @property {Uint8Array} small his squares on the 8 × 8 board, where he only drew in matches from before
 * @property {Uint8Array} big his squares on the 16 × 16 board
 * @property {Count | null} guess his prophecy, made before the player's
 */
/** @typedef {{ squares: number, prophecy: number, share: number, survived: number, bonus: number, points: number }} Side squares left, points for the prophecy and for them, how much of the own life survived in percent, the points for that, and all points */
/** @typedef {{ you: Side, pip: Side, won: boolean | null }} Match won: true for the player, false for Pip, null for a draw */
/** What a finished match keeps on the device. `start` is the whole board of a round in the shared world of December 2026, whose own rule decided `won`; new rounds are not kept. @typedef {{ small: string, big: string, guess: Guess, mark: number, won: boolean | null, start?: string }} FoeRecord */

export const PIP_NAME = 'Pip';
export const PIP_CELL = 4; // after red, green and blue (life.js)
export const PIP_COLOR = '#F2A33A'; // the orange he already wears in a round
export const MARKS = 6; // the player's block styles, m0 to m5 in gameplay.css
/** How many squares the player may draw on the small and on the bigger board, so that Pip finds room for his answer to both. */
export const MOST = { small: 32, big: 96 };
const IDEAS = 24, TRUSTED = 3, CLOSE = 4; // his ideas, those his prophecy comes from, and how far from even he aims at most
const BIG = 16; // squares along the board where he draws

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
  [[0, 0], [1, 0], [2, 0], [1, 1]], // a T, which grows and then stands still
];

/**
 * One of his ideas: so many squares, all where nobody drew. He borrows the player's shapes first if he is to, turned and
 * moved, and goes on with his own.
 * @param {Cells} small @param {Cells} big @param {number} budget @param {boolean} borrows @param {(n: number) => number} pick
 */
function idea(small, big, budget, borrows, pick) {
  const his = new Uint8Array(big.length);
  let left = budget;
  if (borrows) for (const [drawing, wide] of /** @type {const} */ ([[big, BIG], [small, BIG / 2]])) {
    const turns = pick(4), flipped = pick(2), right = pick(BIG), down = pick(BIG);
    for (let i = 0; i < drawing.length && left; i++) {
      if (!drawing[i]) continue;
      let x = i % wide, y = Math.floor(i / wide);
      if (flipped) x = wide - 1 - x;
      for (let k = 0; k < turns; k++) [x, y] = [y, wide - 1 - x];
      const at = ((y + down) % BIG) * BIG + (x + right) % BIG;
      if (!big[at] && !his[at]) { his[at] = 1; left--; }
    }
  }
  for (let turn = 40; left && turn; turn--) {
    const shape = SHAPES[pick(SHAPES.length)], x = pick(BIG), y = pick(BIG);
    const spots = shape.map(([dx, dy]) => ((y + dy) % BIG) * BIG + (x + dx) % BIG);
    if (shape.length > left || spots.some((i) => big[i] || his[i])) continue;
    for (const i of spots) his[i] = 1;
    left -= shape.length;
  }
  // What is left over goes on single squares, so a crowded board still gets an answer.
  const open = [...his.keys()].filter((i) => !big[i] && !his[i]);
  while (left) { his[open.splice(pick(open.length), 1)[0]] = 1; left--; }
  return his;
}

/**
 * How many squares each side holds when these drawings have been played to their end. The same as createWorld on the
 * whole board (a test compares them), but 32 squares at a time, because Pip plays 24 boards for one answer.
 * @param {Cells} small @param {Cells} big @param {Cells} hisBig @returns {{ mine: number, his: number }}
 */
export function lastSquares(small, big, hisBig) {
  let mine = rows(place(small, big)), his = rows(place(new Uint8Array(small.length), hisBig));
  /** @type {Uint32Array[]} */
  const seen = [];
  for (;;) {
    const all = new Uint32Array(N);
    for (let y = 0; y < N; y++) all[y] = mine[y] | his[y];
    if (seen.length >= CAP || seen.some((before) => before.every((row, y) => row === all[y])) || all.every((row) => !row)) return { mine: bits(mine), his: bits(his) };
    seen.push(all);
    const nextMine = new Uint32Array(N), nextHis = new Uint32Array(N);
    for (let y = 0; y < N; y++) {
      // One, two and four count the living neighbours of each square; "some" and "most" are one and at least two of Pip's.
      let one = 0, two = 0, four = 0, some = 0, most = 0;
      for (let k = 0; k < 9; k++) {
        if (k === 4) continue; // the square itself
        const near = (y + N - 1 + Math.floor(k / 3)) % N, by = k % 3;
        const a = beside(all[near], by), p = beside(his[near], by), carry = one & a;
        one ^= a; four |= two & carry; two ^= carry;
        most |= some & p; some ^= p;
      }
      const three = one & two & ~four, stays = two & ~four, born = three & ~all[y]; // stays: two or three neighbours
      nextMine[y] = (mine[y] & stays) | (born & ~most);
      nextHis[y] = (his[y] & stays) | (born & most);
    }
    mine = nextMine; his = nextHis;
  }
}
/** A row moved one square to the left (0), not at all (1) or to the right (2). It has no edge. @param {number} row @param {number} way */
const beside = (row, way) => (way === 1 ? row : way ? (row >>> 1) | (row << 31) : (row << 1) | (row >>> 31));
/** A board as one number for each row. @param {Cells} board */
const rows = (board) => Uint32Array.from({ length: N }, (_, y) => { let row = 0; for (let x = 0; x < N; x++) if (board[y * N + x]) row |= 1 << x; return row; });
/** @param {Uint32Array} all */
function bits(all) {
  let n = 0;
  for (let row of all) for (; row; row &= row - 1) n++;
  return n;
}

/**
 * Pip's answer to both drawings: his squares on the bigger board, and his prophecy. Both follow from the drawings and the
 * seed alone, never from what the player foretells.
 * @param {Cells} small @param {Cells} big @param {number} seed @returns {{ big: Uint8Array, guess: Count }}
 */
export function pipAnswers(small, big, seed) {
  let mix = seed, used = 0;
  [...Array.from(small), ...Array.from(big)].forEach((on, i) => { if (on) { mix = Math.imul(mix ^ (i + 1), 16777619); used++; } });
  const roll = dice(mix), pick = (/** @type {number} */ n) => Math.floor(roll() * n);
  const budget = Math.min(big.length - population(big), used - pick(Math.floor(used / 20) + 1));
  let aim = pick(2 * CLOSE) - CLOSE; // the lead he would like, never none: a draw is dull
  if (aim >= 0) aim++;
  /** @type {Record<Count, number>} */
  const seen = { few: 0, same: 0, more: 0 };
  let best = new Uint8Array(big.length), least = Infinity;
  for (let i = 0; i < IDEAS; i++) {
    const his = idea(small, big, budget, i % 4 < 3, pick);
    const end = lastSquares(small, big, his);
    if (i < TRUSTED) seen[ending(used + budget, end.mine + end.his)]++;
    const s = squarePoints(end.mine, end.his, used, budget), off = Math.abs(s.pip.share + s.pip.bonus - s.you.share - s.you.bonus - aim);
    if (off < least) { best = his; least = off; }
  }
  const guess = COUNTS.reduce((most, count) => (seen[count] > seen[most] ? count : most));
  return { big: best, guess };
}

/** The three prophecies, from fewest to most. @type {readonly Count[]} */
export const COUNTS = ['few', 'same', 'more'];
/**
 * What became of the squares: "few" is less than two thirds of those at the start, "more" is over a quarter more, and "same"
 * is what lies between. Over many kinds of drawings each of them happens often enough to be worth foretelling.
 * @param {number} start @param {number} end @returns {Count}
 */
export const ending = (start, end) => (end * 3 < start * 2 ? 'few' : end * 4 > start * 5 ? 'more' : 'same');

/** The 32 × 32 board with everybody's drawings. @param {Cells} small @param {Cells} big @param {Pick<Foe, 'small' | 'big'>} foe @param {number} color @returns {Uint8Array} */
export function placeMatch(small, big, foe, color) {
  const board = place(small, big, color), his = place(foe.small, foe.big, PIP_CELL);
  for (let i = 0; i < board.length; i++) if (!board[i]) board[i] = his[i];
  return board;
}

export const PROPHECY_POINTS = 10, SQUARE_POINTS = 10, SURVIVAL_POINTS = 5;
/** How much of one side's life is left, in percent of the squares they drew; more than 100 when it grew. @param {number} left @param {number} drawn */
export const survival = (left, drawn) => (drawn ? Math.round((left / drawn) * 100) : 0);

/**
 * The points for the squares, by one rule for both: ten shared out by what each side holds, and up to five for how much of
 * its own life survived.
 * @param {number} mine @param {number} theirs @param {number} drawn how many squares the player drew @param {number} pipDrawn and how many Pip did
 */
export function squarePoints(mine, theirs, drawn, pipDrawn) {
  const all = mine + theirs;
  const share = all ? Math.round((SQUARE_POINTS * mine) / all) : 0;
  /** @param {number} squares @param {number} part @param {number} from */
  const side = (squares, part, from) => {
    const survived = survival(squares, from);
    return { squares, share: part, survived, bonus: Math.round((SURVIVAL_POINTS * Math.min(100, survived)) / 100) };
  };
  return { you: side(mine, share, drawn), pip: side(theirs, all ? SQUARE_POINTS - share : 0, pipDrawn) };
}

/**
 * Who won: the prophecy, the squares at the end and each side's survival, added up.
 * @param {Cells} board how a match ended @param {Guess} guess @param {Guess} his @param {number} color
 * @param {number} drawn how many squares the player drew @param {number} pipDrawn and how many Pip did @returns {Match & { truth: Count }}
 */
export function matchResult(board, guess, his, color, drawn, pipDrawn) {
  const truth = ending(drawn + pipDrawn, population(board)), s = squarePoints(held(board, color), held(board, PIP_CELL), drawn, pipDrawn);
  /** @param {typeof s.you} side @param {Guess} said @returns {Side} */
  const total = (side, said) => {
    const prophecy = said === truth ? PROPHECY_POINTS : 0;
    return { ...side, prophecy, points: prophecy + side.share + side.bonus };
  };
  const you = total(s.you, guess), pip = total(s.pip, his);
  return { you, pip, truth, won: you.points === pip.points ? null : you.points > pip.points };
}

/**
 * What decided a match, so that Pip never says something the board does not show. The prophecy only counts as the reason
 * when the winner does not hold more squares; `survived` is a win with fewer squares than Pip, and `close` is one that
 * Pip has no line for: the winner holds no more squares, and what survived of their life decided.
 * @param {Match} m @returns {'even' | 'prophecy' | 'survived' | 'squares' | 'close'}
 */
export function decidedBy({ you, pip, won }) {
  if (won === null) return 'even';
  const [first, second] = won ? [you, pip] : [pip, you];
  if (first.squares > second.squares) return 'squares';
  if (first.prophecy > second.prophecy) return 'prophecy';
  return won && you.squares < pip.squares ? 'survived' : 'close';
}

/** The start of a match kept on this device; null when its record is damaged. @param {string} small @param {string} big @param {unknown} foe @param {number} color */
export function recordedStart(small, big, foe, color) {
  const f = /** @type {Partial<FoeRecord> | null} */ (foe);
  if (typeof f?.start === 'string') return /^[0-4]{1024}$/.test(f.start) ? fromDigits(f.start) : null;
  if (!f || typeof f.small !== 'string' || typeof f.big !== 'string' || !/^[01]{64}$/.test(f.small) || !/^[01]{256}$/.test(f.big)) return null;
  return placeMatch(fromDigits(small), fromDigits(big), { small: fromDigits(f.small), big: fromDigits(f.big) }, color);
}
