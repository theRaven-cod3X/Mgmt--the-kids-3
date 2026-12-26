// A lantern game as the chain has it, played again up to where it stands. The chain keeps what the player drew and what
// Pip and Beep chose by, and from these every board follows. So a game goes on in a window that never saw it.
import { freshWorld } from './rules/shared-world.js';
import { PIP_CELL } from './rules/duel.js';
import { BEEP_CELL, STEPS, stepAt, cellOf, field, grownBoard, othersDraw, rivalAdds, sidesOf } from './rules/world-rules.js';
import { LAMPS, closedIn, holdLamps, holdLand, lampsIn, leaveMarks, liftIsland, squaresFrom, starsOf } from './rules/world-seed.js';

/**
 * @typedef {{ drawn: string | null, added: string | null, seed: number, halfSeed: number }} Drawing the player's squares as text, and what Pip and Beep chose by
 * @typedef {{ on?: string, east?: number, south?: number, lamps?: number[], cells?: string, lit?: number[] }} OnWide a round on a wide board: its world, the place of its squares there, its lanterns, the squares as they are, and who lit which lantern
 * @typedef {OnWide & { number: number, beep?: import('./rules/world-rules.js').BeepsWay, board: number, half: number, next: string, drawings: Drawing[], price?: string, here?: boolean, height?: number, world?: string }} Begun an open game on the chain (../lanterns.go)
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
      if (w.held) holdLand(w.held, life.board());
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
    if (w.held) holdLamps(w.held, lamps, w.lit, n);
    const [two, beep] = sidesOf(w.board);
    w.won = two > beep;
    w.past.push({ start: w.first, half: board, drawn: mine, added: w.added });
    w.rounds.push(w.won ? 'both' : 'beep');
    w.stars.push(starsOf(step, w.won, w.lit.filter((by) => by && by !== BEEP_CELL).length, mine.length));
    Object.assign(w, { gen: 2 * half, mode: 'result' });
  }
  return w;
}

/** The living squares of a wide round, as the chain keeps them: how many empty ones lie before each, times three, plus whose it is
 * (../../../mining/rounds.go). A crowded board comes in two bits for each square. @param {string} text @param {number} n @returns {Uint8Array} */
export function cellsFrom(text, n) {
  const board = new Uint8Array(n * n), kept = atob(text);
  if (kept.length === board.length / 4) return board.map((_, i) => [0, 1, PIP_CELL, BEEP_CELL][(kept.charCodeAt(i >> 2) >> (i % 4 * 2)) & 3]);
  let at = 0, value = 0, scale = 1;
  for (const sign of kept) {
    const byte = sign.charCodeAt(0);
    value += (byte & 127) * scale; scale *= 128;
    if (byte > 127) continue;
    at += Math.floor(value / 3);
    board[at++] = [1, PIP_CELL, BEEP_CELL][value % 3];
    value = 0; scale = 1;
  }
  return board;
}
/** A round on a wide board where the chain has it. It begins on squares that nobody can work out from the start, so the chain gives
 * them. @param {Begun} game @param {number} won the rounds won before @param {Uint8Array} [first] the marks on the ground of the first six boards @param {import('./rules/shared-world.js').Unit[]} [units]
 * @returns {import('./rules/shared-world.js').SharedState} */
export function roundOn(game, won, first, units = []) {
  const step = game.board, { size: n, gens } = stepAt(step), lamps = game.lamps ?? [], board = cellsFrom(game.cells ?? '', n), half = gens / 2;
  const w = freshWorld(game.number, units, game.beep), mine = new Uint8Array(n * n), { drawn } = game.drawings[0] ?? {};
  for (const i of squaresFrom(drawn, step)) mine[i] = 1;
  Object.assign(w, { step, mode: 'draw', land: board, mine, his: new Uint8Array(n * n), lit: lamps.map((_, k) => [0, 1, PIP_CELL, BEEP_CELL][game.lit?.[k] ?? 0]),
    wide: { on: game.on, east: game.east ?? 0, south: game.south ?? 0, lamps, won, ...(first && !game.east && !game.south && { first }) } });
  if (game.next === 'draw' && !game.half) return w;
  Object.assign(w, { first: board, half: board, board, gen: half, mode: 'half', extra: [] });
  if (game.next === 'draw') return w;
  const life = field(board, 1);
  life.run(half);
  leaveMarks(w.marks, life.seen());
  w.board = life.board().slice();
  w.added = squaresFrom(game.drawings[0]?.added, step);
  const [two, beep] = sidesOf(w.board), used = mine.reduce((sum, v) => sum + v, 0);
  w.won = two > beep;
  w.past.push({ start: board, half: board, drawn: squaresFrom(drawn, step), added: w.added });
  w.rounds.push(w.won ? 'both' : 'beep');
  w.stars.push(starsOf(step, w.won, w.lit.filter((by) => by && by !== BEEP_CELL).length, used, lamps.length));
  return Object.assign(w, { gen: gens, mode: 'result' });
}
