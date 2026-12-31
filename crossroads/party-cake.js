// The birthday cake as a small board of Conway's Game of Life: only squares that are cake can live. When the cake has
// grown quiet a new pattern is put on it, so there is always something to see. Pure: no page, no clock, no chance.
export const WIDE = 21, HIGH = 13;
/** Is this square cake? The upper layer stands in the middle of the lower one. @param {number} i */
export const caked = (i) => i >= 0 && i < WIDE * HIGH && (i >= 6 * WIDE || (i % WIDE > 5 && i % WIDE < 15));

const FRESH = ['.....................', '........o..o.........', '.......o....o........', '.......oo..oo........', '........oooo.........', '.....................',
  '..o......o......o....', '...o.....o.......o...', '.ooo.....o.....ooo...', '.....................', '......oo.....oo......', '.....o..o...o..o.....', '......oo.....oo......'];
export const freshCake = () => Uint8Array.from(FRESH.join(''), (one) => Number(one === 'o'));

/** One generation. A cake that no longer changes, or blinks between two pictures, is decorated anew.
 * @param {Uint8Array} cells */
export function grow(cells) {
  const next = step(cells), after = step(next);
  return same(next, cells) || same(after, cells) || !next.includes(1) ? freshCake() : next;
}
/** @param {Uint8Array} a @param {Uint8Array} b */
const same = (a, b) => a.every((one, i) => one === b[i]);
/** @param {Uint8Array} cells */
function step(cells) {
  return cells.map((alive, i) => {
    if (!caked(i)) return 0;
    let near = 0;
    for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) {
      const across = i % WIDE + x, at = i + y * WIDE + x;
      if ((x || y) && across >= 0 && across < WIDE && caked(at)) near += cells[at];
    }
    return Number(near === 3 || (near === 2 && alive === 1));
  });
}
/** A finger on the cake wakes five squares, which grow well. @param {Uint8Array} cells @param {number} x @param {number} y */
export function drop(cells, x, y) {
  const next = cells.slice();
  for (const [a, b] of [[0, -1], [1, -1], [-1, 0], [0, 0], [0, 1]]) {
    const across = x + a, at = (y + b) * WIDE + across;
    if (across >= 0 && across < WIDE && y + b >= 0 && caked(at)) next[at] = 1;
  }
  return next;
}
