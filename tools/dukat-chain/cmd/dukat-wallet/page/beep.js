// The match against Beep on a grown world. He joins once a world is BEEP_JOINS squares wide. Before that a player builds
// it with Pip alone.
//
// The match takes a small piece of the world as it is, and always shows two boards: now, and next, which is what now
// becomes a little later. The player draws on both, with a few squares for each. Beep answers on both with no more squares
// than the player used. Then it lives on until the next draw. After the last one, whoever has more living squares wins.
// What lived there before counts for nobody.
// Beep draws by the rules of the website's game (public/world-rules.js), and nothing in the match is left to chance: the
// same drawing on the same piece always ends the same way.
//
// It is played on a copy, on this computer. The world, its NFT and all coins stay as they are, whoever wins.
import { BEEP_CELL, costOf, field, PIECES, PRIZES, rivalDraws } from './rules/world-rules.js';

/** How wide a world has to be before Beep plays. Boards double, so this is one of 1,024, 2,048, 4,096, 8,192 and 16,384. */
export const BEEP_JOINS = 8192;
export const GROUND = 64; // the piece is so many squares wide
export const DRAWS = 3; // how often both draw
export const INK = 10; // how many squares the player may draw on each of the two boards, each time
export const NEXT = 24; // how many generations the next board lies ahead
export const RUN = 72; // how many generations it runs from one draw to the next
export const YOU = 1, WILD = 4, BEEP = BEEP_CELL; // whose square it is. Wild ones were there before
/** What the player draws with. "Square" is a single one. @type {{ name: string, rows: readonly string[] }[]} */
export const SHAPES = [{ name: 'Square', rows: ['#'] }, ...PIECES.slice(0, 3), ...PRIZES[0], PRIZES[1][0]];

/** What Beep and Pip say about it. */
export const LINES = {
  joins: 'Nice world. Now I play too.',
  before: 'You draw first. I answer.',
  you: 'You win. I counted twice.', // the player won
  beep: 'My squares win. Try again?', // he won
  pip: 'That is Beep. He only wants more squares than you. Nothing here can be lost.',
};

/** The piece as the wallet sends it: one bit a square. @param {Uint8Array} bits */
export const ground = (bits) => Uint8Array.from({ length: GROUND * GROUND }, (_, i) => ((bits[i >> 3] >> (i & 7)) & 1 ? WILD : 0));
/** @param {Uint8Array} board @param {number} who */
export const held = (board, who) => board.reduce((sum, v) => sum + (v === who ? 1 : 0), 0);

/** Where a shape lies when its middle is pressed. The board has no edge. @param {readonly string[]} rows @param {number} x @param {number} y */
export function spots(rows, x, y) {
  const left = x - ((rows[0].length - 1) >> 1), top = y - ((rows.length - 1) >> 1), round = (/** @type {number} */ v) => (v + GROUND) % GROUND;
  return rows.flatMap((row, dy) => [...row].flatMap((c, dx) => (c === '#' ? [round(top + dy) * GROUND + round(left + dx)] : [])));
}

/** Puts a shape on free squares and gives how many it took, or 0 if it does not fit or there are too few left. @param {Uint8Array} board @param {readonly string[]} rows @param {number} x @param {number} y @param {number} left */
export function put(board, rows, x, y, left) {
  const at = spots(rows, x, y);
  if (at.length > left || at.some((i) => board[i])) return 0;
  for (const i of at) board[i] = YOU;
  return at.length;
}

/** Draws for the player with what is left. "roll" gives numbers from 0 to 1. @param {Uint8Array} board @param {number} left */
export function drawFor(board, left, roll = Math.random) {
  for (let turn = 400; left > 0 && turn; turn--) {
    const { rows } = SHAPES[1 + Math.floor(roll() * (SHAPES.length - 1))];
    if (costOf(rows) <= left) left -= put(board, rows, Math.floor(roll() * GROUND), Math.floor(roll() * GROUND), left);
    else if (left < 4) break;
  }
  return left;
}

/** The board with the player's or Beep's squares on it, where nothing lives. @param {Uint8Array} board @param {ArrayLike<number>} squares @param {number} who */
export const join = (board, squares, who) => board.map((v, i) => v || (squares[i] ? who : 0));

/** Beep's answer: a new board with his squares on it, no more than "used". @param {Uint8Array} board @param {number} used */
export function answer(board, used) {
  const draws = rivalDraws('beep', board, YOU, used, RUN, GROUND);
  let next = draws.next();
  while (!next.done) next = draws.next();
  return join(board, next.value, BEEP);
}

/** Runs a board from where it is. "to" gives the board at a later generation. @param {Uint8Array} board */
export function life(board) {
  const world = field(board, YOU);
  return { to: (/** @type {number} */ generation) => { world.run(generation - world.gen); return world.board(); } };
}

/** The next board: what this one becomes if nobody draws any more. @param {Uint8Array} board */
export const ahead = (board) => life(board).to(NEXT);

/**
 * Every board from one draw to the next one, RUN + 1 of them. "now" is the board with the player's squares, "later" says
 * where the player drew on the next board. Those join when it is reached, and one that finds its place taken is lost.
 * @param {Uint8Array} now @param {Uint8Array} later @param {number} used how many squares the player drew on the first board
 */
export function onward(now, later, used) {
  const boards = [answer(now, used)];
  let goes = life(boards[0]);
  for (let t = 1; t <= RUN; t++) {
    let board = goes.to(t > NEXT ? t - NEXT : t);
    if (t === NEXT) {
      const joined = join(board, later, YOU);
      board = answer(joined, held(joined, YOU) - held(board, YOU));
      goes = life(board);
    }
    boards.push(board.slice());
  }
  return boards;
}

/** @param {Uint8Array} board */
export const winner = (board) => { const lead = held(board, YOU) - held(board, BEEP); return lead > 0 ? 'you' : lead < 0 ? 'beep' : 'draw'; };
