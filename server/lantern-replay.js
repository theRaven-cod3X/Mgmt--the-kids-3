// A finished lantern game, played again from its drawings by the game's own rules (public/world-rules.js). What a shared
// world shows, its land, stars and rounds won, comes from here and never from the browser that sends it.
import { BEEP_CELL, STEPS, cellOf, field, grownBoard, othersDraw, rivalAdds, sidesOf } from '../public/world-rules.js';
import { GROUND, LAMPS, WORLDS, closedIn, groundIn, kindsOf, lampsIn, landShare, leaveMarks, liftIsland, rivalIn, squaresAsText, starsOf } from '../public/world-seed.js';

/** @typedef {{ number: number, drawings: { drawn: number[], added: number[] }[] }} LanternGame */
/** @typedef {{ land: number, stars: number, won: number, picture: string }} LanternFacts picture: what every square of the finished ground is, 64 by 64, one digit each */

export const PICTURE = 64;
const YOU = 1; // the player's own colour changes nothing in the game
const AT_ONCE = 500; // generations between two pauses, so that other visitors are answered meanwhile
const pause = () => new Promise((resolve) => { setImmediate(resolve); });

/** The squares of a drawing, or null: two bytes each, in rising order, on the board and no more than there is ink for.
 * @param {unknown} text @param {number} step @returns {number[] | null} */
function squaresFrom(text, step) {
  const { size, ink } = STEPS[step];
  if (typeof text !== 'string' || text.length > ink * 3) return null;
  const bytes = Buffer.from(text, 'base64'), squares = Array.from({ length: bytes.length >> 1 }, (_, k) => bytes.readUInt16BE(k * 2));
  if (squares.length > ink || squares.some((i, k) => i >= size * size || (k > 0 && i <= squares[k - 1]))) return null;
  return squaresAsText(squares) === text ? squares : null; // one way to write a game, so it has one name
}

/** A game as gameAsText (public/world-seed.js) writes it down, or null when it is none. @param {unknown} body @returns {LanternGame | null} */
export function readLanternGame(body) {
  const { number, drawings } = /** @type {{ number?: unknown, drawings?: unknown }} */ (body && typeof body === 'object' ? body : {});
  if (typeof number !== 'number' || !Number.isInteger(number) || number < 0 || number >= WORLDS || !Array.isArray(drawings) || drawings.length !== STEPS.length) return null;
  const read = [];
  for (const [step, d] of drawings.entries()) {
    const drawn = squaresFrom(d?.drawn, step), added = squaresFrom(d?.added, step);
    if (!drawn || !added) return null;
    read.push({ drawn, added });
  }
  return { number, drawings: read };
}

/** Plays it again, or gives null when a drawing breaks the rules. About a second of work. @param {LanternGame} game @returns {Promise<LanternFacts | null>} */
export async function replayLanterns({ number, drawings }) {
  const marks = new Uint8Array(GROUND * GROUND);
  /** @type {Uint8Array} */
  let land = new Uint8Array(STEPS[0].size ** 2), stars = 0, won = 0;
  for (const [step, { gens }] of STEPS.entries()) {
    const lamps = lampsIn(number, step), closed = closedIn(number, step), choice = rivalIn(number) + step, { drawn, added } = drawings[step];
    /** Puts the player's squares on free ground. @param {Uint8Array} board @param {number[]} squares */
    const put = (board, squares) => squares.every((i) => { if (board[i] || closed[i]) return false; board[i] = YOU; return true; });
    if (!put(land, drawn)) return null;
    const drawing = othersDraw(land, YOU, drawn.length, gens, choice, closed, undefined, lamps);
    let theirs = drawing.next();
    while (!theirs.done) { await pause(); theirs = drawing.next(); }
    const his = theirs.value, lit = lamps.map(() => 0);
    /** @type {Uint8Array} */
    let board = land.map((v, i) => v || his[i]);
    for (const from of [0, gens / 2]) {
      if (from) {
        if (!put(board, added)) return null;
        for (const who of /** @type {const} */ (['pip', 'beep'])) for (const i of rivalAdds(who, board, YOU, gens / 2, choice, closed, true, undefined, lamps)) board[i] = cellOf(who);
      }
      const life = field(board, YOU, lamps);
      for (let left = gens / 2; left > 0; left -= AT_ONCE) { life.run(Math.min(left, AT_ONCE)); await pause(); }
      life.met.forEach(({ gen, cell }, k) => {
        if (!cell || lit[k] || from + gen > LAMPS[step].wait) return;
        lit[k] = cell;
        if (cell !== BEEP_CELL) liftIsland(marks, lamps[k], step);
      });
      leaveMarks(marks, life.seen());
      board = life.board();
    }
    const [two, beep] = sidesOf(board);
    if (two > beep) won++;
    stars += starsOf(step, two > beep, lit.filter((by) => by && by !== BEEP_CELL).length, drawn.length).filter(Boolean).length;
    if (step < STEPS.length - 1) land = grownBoard(board);
  }
  const kinds = kindsOf(groundIn(number), marks, GROUND), wide = GROUND / PICTURE;
  const picture = Array.from({ length: PICTURE * PICTURE }, (_, i) => kinds[Math.floor(i / PICTURE) * wide * GROUND + (i % PICTURE) * wide]).join('');
  return { land: landShare(kinds), stars, won, picture };
}
