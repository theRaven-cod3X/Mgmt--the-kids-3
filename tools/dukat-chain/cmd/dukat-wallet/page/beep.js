// The match against Beep on a grown world. He joins once a world is BEEP_JOINS squares wide. Before that a player builds
// it with Pip alone.
//
// The match takes a small piece of the world as it is, and always shows two boards: now, and next, which is what now
// becomes a little later. The player draws on both, with a few squares for each. Pip and Beep draw on the next board
// only, each with as many squares as the player used on both, or up to 5% fewer. Pip plays after the player and close to
// their squares. Beep comes last and wants chaos: he looks for the drawing that leaves the two others the least, most of
// all the one who leads. Then it lives on until the next draw. After the last one, whoever has the most living squares
// wins. What lived there before counts for nobody.
// Nothing in the match is left to chance: the same drawing on the same piece always ends the same way.
//
// Before that anybody can practise with him on a ready piece (readyGround), without a world, a wallet or a chain.
//
// It is played on a copy, on this computer. The world, its NFT and all coins stay as they are, whoever wins.
import { step } from './rules/life.js';
import { BEEP_CELL, costOf, dice, PIECES, PRIZES } from './rules/world-rules.js';

/** How wide a world has to be before Beep plays. Boards double, so this is one of 1,024, 2,048, 4,096, 8,192 and 16,384. */
export const BEEP_JOINS = 8192;
export const GROUND = 64; // the piece is so many squares wide
export const DRAWS = 3; // how often both draw
export const INK = 36; // how many squares the player may draw on each of the two boards, each time
export const NEXT = 24; // how many generations the next board lies ahead
export const RUN = 72; // how many generations it runs from one draw to the next
export const YOU = 1, PIP = 4, BEEP = BEEP_CELL, WILD = 6; // whose square it is. Wild ones were there before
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
/** A ready piece to practise on: chance squares that have lived for a while. Each place is another one, the same for everybody. @param {number} place */
export function readyGround(place) {
  const roll = dice(Math.imul(place + 1, 2654435761));
  return later(Uint8Array.from({ length: GROUND * GROUND }, () => (roll() < 0.3 ? WILD : 0)), 300);
}
/** @param {Uint8Array} board @param {number} who */
export const held = (board, who) => board.reduce((sum, v) => sum + (v === who ? 1 : 0), 0);

/** Where a shape lies when its middle is pressed. The board has no edge. @param {readonly string[]} rows @param {number} x @param {number} y */
export function spots(rows, x, y) {
  const left = x - ((rows[0].length - 1) >> 1), top = y - ((rows.length - 1) >> 1), round = (/** @type {number} */ v) => (v + GROUND) % GROUND;
  return rows.flatMap((row, dy) => [...row].flatMap((c, dx) => (c === '#' ? [round(top + dy) * GROUND + round(left + dx)] : [])));
}

/** Puts a shape on free squares and gives how many it took, or 0 if it does not fit or there are too few left. @param {Uint8Array} board @param {readonly string[]} rows @param {number} x @param {number} y @param {number} left */
export function put(board, rows, x, y, left, who = YOU) {
  const at = spots(rows, x, y);
  if (at.length > left || at.some((i) => board[i])) return 0;
  for (const i of at) board[i] = who;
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

/** The board with somebody's squares on it, where nothing lives. @param {Uint8Array} board @param {ArrayLike<number>} squares @param {number} who */
export const join = (board, squares, who) => board.map((v, i) => v || (squares[i] ? who : 0));

/** How many squares Pip and Beep get for the player's: as many, or up to 5% fewer. @param {number} used */
export const fewer = (used) => Math.ceil(used * 0.95);

// Pip likes what lasts and what grows, and Beep what travels.
/** @type {Record<number, (readonly string[])[]>} */
const HANDS = {
  [PIP]: [PIECES[0].rows, PIECES[1].rows, PRIZES[0][0].rows, PIECES[2].rows, PRIZES[0][0].rows],
  [BEEP]: [PIECES[2].rows, PRIZES[1][0].rows, PRIZES[0][0].rows, PIECES[1].rows],
};
/** How many drawings each compares. @type {Record<number, number>} */
const TRIES = { [PIP]: 2, [BEEP]: 4 };
const REACH = 7; // how far from the others' squares they begin

/** How good a board looks to one of them, NEXT generations on. @param {Uint8Array} board @param {number} who */
function worth(board, who) {
  const then = ahead(board), you = held(then, YOU), pip = held(then, PIP);
  return who === PIP ? pip : -Math.max(you, pip) - (you + pip) / 2;
}
/** The board with Pip's or Beep's answer on it, of "budget" squares. @param {Uint8Array} board @param {number} who @param {number} budget */
export function answer(board, who, budget) {
  const near = [...board.keys()].filter((i) => board[i] === YOU || (who === BEEP && board[i] === PIP));
  if (!budget || !near.length) return board;
  let seed = who;
  for (const i of near) seed = Math.imul(seed ^ (i + 1), 16777619);
  const roll = dice(seed), pick = (/** @type {number} */ n) => Math.floor(roll() * n), hands = HANDS[who];
  let best = board, most = -Infinity;
  for (let attempt = 0; attempt < TRIES[who]; attempt++) {
    const all = board.slice();
    let left = budget;
    for (let turn = 400; left && turn; turn--) {
      const at = near[pick(near.length)], turns = pick(4);
      let rows = turn < 60 ? ['#'] : hands[pick(hands.length)]; // the last few go down one by one
      for (let k = 0; k < turns; k++) { const was = rows; rows = Array.from(was[0], (_, x) => was.map((r) => r[x]).reverse().join('')); }
      left -= put(all, rows, (at % GROUND) + pick(2 * REACH + 1) - REACH, Math.floor(at / GROUND) + pick(2 * REACH + 1) - REACH, left, who);
    }
    const good = worth(all, who);
    if (good > most) { best = all; most = good; }
  }
  return best;
}

/** A board so many generations later. @param {Uint8Array} board @param {number} generations */
export function later(board, generations) {
  for (let t = 0; t < generations; t++) board = step(board, GROUND);
  return board;
}
/** The next board: what this one becomes if nobody draws any more. @param {Uint8Array} board */
export const ahead = (board) => later(board, NEXT);

/**
 * Every board from one draw to the next one, RUN + 1 of them. "now" is the board with the player's squares, "after" says
 * where the player drew on the next board. Those join when it is reached, and one that finds its place taken is lost.
 * Then Pip and Beep answer both drawings there.
 * @param {Uint8Array} now @param {Uint8Array} after @param {number} used how many squares the player drew on the first board
 */
export function onward(now, after, used) {
  const boards = [now];
  for (let t = 1; t <= RUN; t++) {
    let board = step(boards[t - 1], GROUND);
    if (t === NEXT) {
      const mine = join(board, after, YOU), budget = fewer(used + held(mine, YOU) - held(board, YOU));
      board = answer(answer(mine, PIP, budget), BEEP, budget);
    }
    boards.push(board);
  }
  return boards;
}

/** Who has the most living squares. @param {Uint8Array} board */
export function winner(board) {
  const all = /** @type {const} */ ([['you', held(board, YOU)], ['pip', held(board, PIP)], ['beep', held(board, BEEP)]]).toSorted((a, b) => b[1] - a[1]);
  return all[0][1] === all[1][1] ? 'draw' : all[0][0];
}
