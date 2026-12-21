// One canonical Conway transition per block. No player game is an input.
import { createHash } from 'node:crypto';
import { createWorld, endState, fromDigits, MAX_LEVEL, N, place, placeContinued, population, sizes } from '../../public/life.js';
import { KEEPING } from '../../public/consensus.js';

/** @typedef {{side:number, generation:number, limit:number, cells:string, seed:string,
 * ending:import('../../public/life.js').World['ending'], seen:string[], digest:string}} World */

const base = sizes();
const stages = [
  { side: base.small, limit: base.hints[0], level: -2 },
  { side: base.big, limit: base.hints[1], level: -1 },
  ...Array.from({ length: MAX_LEVEL + 1 }, (_, level) => {
    const { board, cap } = sizes(level);
    return { side: board, limit: cap, level };
  }),
];

/** @param {unknown[]} fields */
const hash = fields => createHash('sha256').update(JSON.stringify(['life-world/1', ...fields])).digest();
/** @param {string} text */
const hex = text => typeof text === 'string' && /^[a-f0-9]{64}$/.test(text);
/** @param {Omit<World,'digest'>} w */
const commitment = w => hash(['frame', w.seed, w.side, w.generation, w.limit, w.cells, w.ending, w.seen]).toString('hex');

// Draw once from the public seed. Replay these same original drawings on the
// combined board. The preview's last generation is never the drawing.
/** @param {string} seed @param {number} side */
function drawing(seed, side) {
  const cells = new Uint8Array(side * side);
  for (let start = 0; start < cells.length; start += 32) {
    const chunk = hash(['drawing', seed, side, start]);
    for (let j = 0; j < chunk.length; j++) cells[start + j] = chunk[j] < 80 ? 1 : 0;
  }
  if (population(cells) < 3) cells.fill(1, 0, 3);
  return cells;
}

/** @param {World | null} previous @param {typeof stages[number]} stage @param {string} seed */
function start(previous, { side, level }, seed) {
  if (level < 0) return drawing(seed, side);
  const layout = sizes(level);
  const small = drawing(seed, layout.small), big = drawing(seed, layout.big);
  if (level === 0) return place(small, big, 1);
  if (!previous || previous.side * 2 !== side) throw new Error('Missing continuation.');
  return placeContinued(fromDigits(previous.cells), small, big, level, level + 1);
}

// The parent is the last finalized frame. A digest bounds local integrity
// checks. Accept a proposed frame only by recomputing it from its parent.
/** @param {World} w */
function stageOf(w) {
  const i = stages.findIndex(stage => stage.side === w.side);
  if (i < 0 || !hex(w.seed) || !hex(w.digest) || Object.keys(w).length !== 8 ||
      typeof w.cells !== 'string' || w.cells.length !== w.side ** 2 || !/^[0-3]+$/.test(w.cells) ||
      w.limit !== stages[i].limit || !Number.isInteger(w.generation) || w.generation < 1 || w.generation > w.limit ||
      ![null, 'empty', 'loop', 'still', 'restless'].includes(w.ending) ||
      (w.ending === null && w.generation === w.limit) || (w.ending === 'restless' && w.generation !== w.limit) ||
      !Array.isArray(w.seen) || w.seen.length !== w.generation ||
      w.seen.some(k => typeof k !== 'string' || k.length > (w.side === N ? N * N : 32)) ||
      commitment(w) !== w.digest) throw new Error('Invalid parent world.');
  return i;
}

/** @param {World | null} previous @param {string} parentHash @returns {World} */
export function nextWorld(previous, parentHash) {
  if (!hex(parentHash)) throw new Error('Expected the previous block hash.');
  const running = previous?.ending === null;
  const stage = stages[previous ? (stageOf(previous) + (running ? 0 : 1)) % stages.length : 0];
  const { side, limit, level } = stage;
  if (side ** 2 * limit > KEEPING.blockWork) throw new Error('World exceeds replay budget.');
  const seed = previous && (running || level === -1 || level === 0) ? previous.seed : parentHash;
  const initial = running ? fromDigits(previous.cells) : start(previous, stage, seed);
  const generation = running ? previous.generation + 1 : 1;
  // The engine detects endings at the entrance to tick(). Stop at this
  // block's generation so the second call only inspects the new board.
  const run = createWorld(initial, side, generation);
  if (running) {
    run.gen = previous.generation;
    previous.seen.forEach((key, index) => run.seen.set(key, index));
  }
  run.tick().tick();
  if (run.gen !== generation || run.seen.size !== generation) throw new Error('Parent world already ended.');
  const ending = run.ending === 'restless' && generation < limit ? null : run.ending;
  const frame = { side, generation, limit, seed, cells: endState(run), ending, seen: [...run.seen.keys()] };
  return { ...frame, digest: commitment(frame) };
}
