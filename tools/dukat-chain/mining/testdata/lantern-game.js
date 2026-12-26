// A lantern game of six boards, played by the website's own rules as public/shared-world.js plays them. The drawings are
// patterns laid without a plan. The tests of the chain (lantern_test.go) replay it.
import { BEEP_CELL, STEPS, cellOf, dice, field, grownBoard, othersDraw, patternsOf, rivalAdds, sidesOf, stepAt } from '../../../../public/world-rules.js';
import { PIP_CELL } from '../../../../public/duel.js';
import { LAMPS, GROUND, closedIn, groundIn, holdLamps, holdLand, nobodysLand, kindsOf, lampRule, lampsIn, landShare, leaveMarks, liftIsland, rivalIn, squaresAsText, squaresFrom, startIn, starsOf } from '../../../../public/world-seed.js';
import { roundOn } from '../../cmd/dukat-wallet/page/lantern-again.js';

/** @param {Uint8Array} board @param {number} side */
const held = (board, side) => board.reduce((sum, v) => sum + (v === side ? 1 : 0), 0);

/** @param {number} world @param {number} color @param {number} seed what the drawings follow @param {import('../../../../public/world-rules.js').BeepsWay} [way] how Beep plays @param {number[]} [seeds] two for each board, what Pip and Beep choose by. Without them it is as on the website */
export function playLanterns(world, color, seed, way, seeds) {
  const roll = dice(seed), marks = new Uint8Array(GROUND * GROUND), ground = nobodysLand(), out = { drawings: [], rounds: [], boards: [], marks, held: ground, lamps: [], land: 0, stars: 0 };
  let land = new Uint8Array(64);
  STEPS.forEach(({ size: n, gens, ink }, step) => {
    const lamps = lampsIn(world, step), closed = closedIn(world, step), [first, second] = seeds ? seeds.slice(2 * step) : [rivalIn(world) + step, rivalIn(world) + step];
    /** Lays patterns until so many squares are used. @param {Uint8Array} board @param {number} most @param {number} times */
    const lay = (board, most, times) => {
      const all = [];
      for (let k = 0; k < times; k++) {
        const list = patternsOf(5).filter((u) => u.rows.length <= n && u.rows[0].length <= n), { rows } = list[Math.floor(roll() * list.length)];
        const x0 = Math.floor(roll() * n), y0 = Math.floor(roll() * n), spots = [];
        rows.forEach((row, y) => [...row].forEach((c, x) => { if (c === '#') spots.push((y0 + y) % n * n + (x0 + x) % n); }));
        if (all.length + spots.length > most || spots.some((i) => board[i] || closed[i])) continue;
        for (const i of spots) { board[i] = color; all.push(i); }
      }
      return all;
    };
    const animal = step ? [] : [...startIn(world).keys()].filter((i) => startIn(world)[i]); // the first drawing begins with it
    for (const i of animal) land[i] = color;
    const drawn = [...animal, ...lay(land, Math.max(0, Math.floor(roll() * (ink + 1)) - animal.length), 60)], drawing = othersDraw(land, color, drawn.length, gens, first, closed, way, lamps);
    let now = drawing.next();
    while (!now.done) now = drawing.next();
    let board = land.map((v, i) => v || now.value[i]), added = [];
    const lit = lamps.map(() => 0);
    for (const from of [0, gens / 2]) {
      if (from) {
        added = lay(board, ink, 1);
        for (const who of ['pip', 'beep']) for (const i of rivalAdds(who, board, color, gens / 2, second, closed, true, way, lamps)) board[i] = cellOf(who);
      }
      out.boards.push(board.slice());
      const life = field(board, color, lamps);
      life.run(gens / 2);
      board = life.board().slice();
      life.met.forEach(({ gen, cell }, k) => {
        if (!cell || lit[k] || from + gen > LAMPS[step].wait) return;
        lit[k] = cell;
        if (cell !== BEEP_CELL) liftIsland(marks, lamps[k], step);
      });
      leaveMarks(marks, life.seen());
      holdLand(ground, board);
    }
    holdLamps(ground, lamps, lit, n);
    const [two, beep] = sidesOf(board), litNow = lit.filter((by) => by && by !== BEEP_CELL).length;
    out.lamps.push(lamps);
    out.drawings.push({ drawn: squaresAsText(drawn), added: squaresAsText(added), seed: first >>> 0, half_seed: second >>> 0 });
    out.rounds.push({ yours: held(board, color), pips: held(board, PIP_CELL), beeps: beep, won: two > beep, lit: litNow, beeps_lit: lit.filter((by) => by === BEEP_CELL).length });
    out.stars += starsOf(step, two > beep, litNow, drawn.length).filter(Boolean).length;
    if (step === STEPS.length - 1) { out.boards.push(board); out.land = landShare(kindsOf(groundIn(world), marks, GROUND)); } else land = grownBoard(board);
  });
  return out;
}

/** A round on a wide board, as the wallet's page plays it on. @param {import('../../cmd/dukat-wallet/page/lantern-again.js').Begun} game the round before the player draws @param {{ drawn: string, added: string, seed: number, half_seed: number }} drawing */
export function playRound(game, drawing) {
  const step = game.board, { land, wide: { lamps } } = roundOn(game, 0), closed = closedIn(game.number, step, lamps), { gens } = stepAt(step), rule = lampRule(step, lamps.length);
  const drawn = squaresFrom(drawing.drawn, step), added = squaresFrom(drawing.added, step), lit = lamps.map(() => 0);
  for (const i of drawn) land[i] = 1;
  const others = othersDraw(land, 1, drawn.length, gens, drawing.seed, closed, game.beep, lamps);
  let now = others.next();
  while (!now.done) now = others.next();
  let board = land.map((v, i) => v || now.value[i]);
  for (const from of [0, gens / 2]) {
    if (from) {
      for (const i of added) board[i] = 1;
      for (const who of ['pip', 'beep']) for (const i of rivalAdds(who, board, 1, gens / 2, drawing.half_seed, closed, true, game.beep, lamps)) board[i] = cellOf(who);
    }
    const life = field(board, 1, lamps);
    life.run(gens / 2);
    board = life.board().slice();
    life.met.forEach(({ gen, cell }, k) => { if (cell && !lit[k] && from + gen <= rule.wait) lit[k] = cell; });
  }
  const [two, beep] = sidesOf(board), litNow = lit.filter((by) => by && by !== BEEP_CELL).length;
  return { board, round: { yours: held(board, 1), pips: held(board, PIP_CELL), beeps: beep, won: two > beep, lit: litNow, beeps_lit: lit.filter((by) => by === BEEP_CELL).length }, stars: starsOf(step, two > beep, litNow, drawn.length, lamps.length).filter(Boolean).length };
}

/** Patterns laid without a plan on the free squares of a round as it stands: as many as there are squares for, or one at half-time.
 * @param {import('../../cmd/dukat-wallet/page/lantern-again.js').Begun} game @param {number} seed */
export function drawRound(game, seed) {
  const step = game.board, { size: n, ink } = stepAt(step), state = roundOn(game, 0), board = (state.board ?? state.land).slice(), closed = closedIn(game.number, step, state.wide.lamps), roll = dice(seed), all = [];
  for (let k = 0; k < (game.half ? 1 : 400); k++) {
    const list = patternsOf(5), { rows } = list[Math.floor(roll() * list.length)], x0 = Math.floor(roll() * n), y0 = Math.floor(roll() * n), spots = [];
    rows.forEach((row, y) => [...row].forEach((c, x) => { if (c === '#') spots.push((y0 + y) % n * n + (x0 + x) % n); }));
    if (all.length + spots.length > ink || spots.some((i) => board[i] || closed[i])) continue;
    for (const i of spots) { board[i] = 1; all.push(i); }
  }
  return squaresAsText(all, step);
}
