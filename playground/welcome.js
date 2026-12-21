// The opening of Pip's garden and Pip's workshop: a short welcome from Pip and a tiny board to try at once.
// Everything here is drawn on the page. Nothing is kept and nothing is sent.

/** @param {string[]} rows a pattern as rows of '.' and '#' @returns {Uint8Array} */
export const cellsFrom = (rows) => Uint8Array.from(rows.join(''), (c) => (c === '#' ? 1 : 0));

/** One generation of Life on a small board with dead edges (no wrapping), so a little demo never surprises.
 * @param {Uint8Array} cells @param {number} size */
export function nextGeneration(cells, size) {
  const out = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const yy = y + dy, xx = x + dx;
      if (yy >= 0 && yy < size && xx >= 0 && xx < size) n += cells[yy * size + xx];
    }
    out[y * size + x] = n === 3 || (cells[y * size + x] && n === 2) ? 1 : 0;
  }
  return out;
}

/** @param {Uint8Array} cells */
export const count = (cells) => cells.reduce((a, b) => a + b, 0);

/** A small board drawn in spans, for a picture beside the words. @param {Uint8Array} cells @param {number} size @param {string} cls */
export function miniBoard(cells, size, cls = '') {
  const grid = document.createElement('span');
  grid.className = 'mini-board ' + cls;
  grid.style.setProperty('--n', String(size));
  for (const alive of cells) {
    const s = document.createElement('span');
    if (alive) s.className = 'on';
    grid.append(s);
  }
  return grid;
}

/** Repaint a board made by miniBoard. @param {HTMLElement} grid @param {Uint8Array} cells */
export function paint(grid, cells) {
  [...grid.children].forEach((s, i) => s.classList.toggle('on', !!cells[i]));
}

// The garden's demonstration: three seeds become a little square that stays. Plant, wake, grow.
export const GARDEN_DEMO = ['.....', '.##..', '.#...', '.....', '.....'];
// The workshop's Blinker: three in a row turn into three in a column, and back again, forever.
export const BLINKER = ['.....', '.....', '.###.', '.....', '.....'];

/** The prediction for the Blinker: what really happens to three in a row. */
export function blinkerAnswer() {
  const start = cellsFrom(BLINKER), next = nextGeneration(start, 5);
  const turned = next[1 * 5 + 2] && next[2 * 5 + 2] && next[3 * 5 + 2] && count(next) === 3;
  return { start, next, answer: turned ? 'turns' : count(next) ? 'stays' : 'fades' };
}
