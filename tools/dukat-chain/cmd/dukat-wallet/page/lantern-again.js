// A lantern game as the chain has it, played again up to where it stands. The chain keeps what the player drew and what
// Pip and Beep chose by, and from these every board follows. So a game goes on in a window that never saw it.
import { freshWorld } from './rules/shared-world.js';
import { BEEP_CELL, STEPS, cellOf, field, grownBoard, othersDraw, rivalAdds, sidesOf } from './rules/world-rules.js';
import { LAMPS, closedIn, lampsIn, leaveMarks, liftIsland, squaresFrom, starsOf } from './rules/world-seed.js';

/**
 * @typedef {{ drawn: string | null, added: string | null, seed: number, halfSeed: number }} Drawing the player's squares as text, and what Pip and Beep chose by
 * @typedef {{ number: number, beep?: import('./rules/world-rules.js').BeepsWay, board: number, half: number, next: string, drawings: Drawing[], price?: string, here?: boolean, height?: number, world?: string }} Begun an open game on the chain (../lanterns.go)
 */
/** @param {Begun} game @param {import('./rules/shared-world.js').Unit[]} [units] the player's own patterns @returns {import('./rules/shared-world.js').SharedState} */
export function playedAgain(game, units = []) {
  const w = freshWorld(game.number, units, game.beep);
  for (let step = 0; step <= game.board; step++) {
    const n = STEPS[step].size, half = STEPS[step].gens / 2, lamps = lampsIn(w.world, step), closed = closedIn(w.world, step), now = step === game.board;
    if (step) {
      w.land = grownBoard(/** @type {Uint8Array} */ (w.board));
      Object.assign(w, { step, mode: 'draw', board: null, half: null, gen: 0, mine: new Uint8Array(n * n), his: new Uint8Array(n * n), lit: lamps.map(() => 0) });
    }
    if (now && game.next === 'draw' && !game.half) break; // the player's turn
    const { drawn, added, seed, halfSeed } = game.drawings[step];
    w.mine.fill(0);
    const mine = squaresFrom(drawn);
    for (const i of mine) w.mine[i] = 1;
    /** Runs half of the round. @param {Uint8Array} board @param {number} from @returns {Uint8Array} */
    const run = (board, from) => {
      const life = field(board, 1, lamps);
      life.run(half);
      life.met.forEach(({ gen, cell }, k) => {
        if (!cell || w.lit[k] || from + gen > LAMPS[step].wait) return;
        w.lit[k] = cell;
        if (cell !== BEEP_CELL) liftIsland(w.marks, lamps[k], step);
      });
      leaveMarks(w.marks, life.seen());
      return life.board().slice();
    };
    const land = w.land, before = land.map((v, i) => v || w.mine[i]), drawing = othersDraw(before, 1, mine.length, 2 * half, seed, closed, w.beep, lamps);
    let answer = drawing.next();
    while (!answer.done) answer = drawing.next();
    w.his = answer.value;
    w.first = before.map((v, i) => v || w.his[i]);
    w.half = w.board = run(w.first, 0);
    Object.assign(w, { gen: half, mode: 'half', extra: [] });
    if (now && game.next === 'draw') break;
    const board = w.half.slice();
    w.added = squaresFrom(added);
    for (const i of w.added) board[i] = 1;
    for (const who of /** @type {const} */ (['pip', 'beep'])) for (const i of rivalAdds(who, board, 1, half, halfSeed, closed, true, w.beep, lamps)) board[i] = cellOf(who);
    w.half = board;
    w.board = run(board, half);
    const [two, beep] = sidesOf(w.board);
    w.won = two > beep;
    w.past.push({ start: w.first, half: board, drawn: mine, added: w.added });
    w.rounds.push(w.won ? 'both' : 'beep');
    w.stars.push(starsOf(step, w.won, w.lit.filter((by) => by && by !== BEEP_CELL).length, mine.length));
    Object.assign(w, { gen: 2 * half, mode: 'result' });
  }
  return w;
}
