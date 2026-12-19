// The growing world on the page: one canvas, so a board of 128 by 128 squares stays quick. A tap plants or picks a
// square. With the keyboard the board is one stop: the arrow keys move a frame from square to square, Space or Enter
// plants or picks, and a quiet line tells a screen reader where the frame is. Keeps nothing and sends nothing.

// The friends' colours, in turn: green (the garden's own), blue, orange, purple. Living squares also carry a light
// sprout or dot while they are big enough to see one, so life is not told by colour alone.
export const COLOURS = ['#398806', '#1F5FA8', '#B95411', '#7D3C98'];
export const COLOUR_NAMES = ['green', 'blue', 'orange', 'purple'];
// The mosaic under the living squares: sand where life never came, then deeper greens where it stayed longer.
const MOSAIC = ['#F5E6C7', '#E2EBD3', '#C8DFBC', '#A5CF9E'];

/**
 * @param {{ canvas: HTMLCanvasElement, status: HTMLElement, onTap: (i: number) => void }} options
 */
export function createGardenBoard({ canvas, status, onTap }) {
  const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  let size = 8, at = 0, focused = false;
  /** @type {ArrayLike<number>} */
  let cells = [];
  /** @type {ArrayLike<number>} */
  let levels = [];
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  const sprout = new Path2D('M50 61Q21 61 19 34Q45 32 50 55Q55 32 81 34Q79 61 52 61L52 76H48L48 61Z');

  const draw = () => {
    const css = canvas.clientWidth || 320, ratio = Math.min(3, window.devicePixelRatio || 1), px = Math.round(css * ratio);
    if (canvas.width !== px) { canvas.width = px; canvas.height = px; }
    const cell = px / size, gap = css / size >= 8 ? Math.max(1, Math.round(cell * 0.08)) : 0;
    g.fillStyle = '#FFFCF6'; g.fillRect(0, 0, px, px);
    for (let i = 0; i < size * size; i++) {
      const x = (i % size) * cell, y = Math.floor(i / size) * cell, s = cell - gap;
      g.fillStyle = cells[i] ? COLOURS[cells[i] - 1] : MOSAIC[Math.min(3, levels[i] || 0)];
      if (css / size >= 16 && g.roundRect) {
        g.beginPath();
        g.roundRect(x + gap / 2, y + gap / 2, s, s, s * (cells[i] ? .13 : .055));
        g.fill();
      } else g.fillRect(x + gap / 2, y + gap / 2, s, s);
      if (cells[i] && css / size >= 18) {
        g.save();
        g.translate(x, y); g.scale(cell / 100, cell / 100);
        g.fillStyle = '#E9FFB6'; g.fill(sprout);
        g.restore();
      } else if (cells[i] && css / size >= 8) {
        g.fillStyle = '#FBF6EA'; g.beginPath(); g.arc(x + cell / 2, y + cell / 2, cell * .14, 0, Math.PI * 2); g.fill();
      }
    }
    if (focused) {
      const x = (at % size) * cell, y = Math.floor(at / size) * cell, line = Math.max(2, ratio * 2);
      g.lineWidth = line; g.strokeStyle = '#1F5FA8';
      g.strokeRect(x + line / 2, y + line / 2, Math.max(cell, 4 * ratio) - line, Math.max(cell, 4 * ratio) - line);
    }
  };
  const say = () => { status.textContent = `Row ${Math.floor(at / size) + 1}, square ${(at % size) + 1}: ${cells[at] ? `alive, ${COLOUR_NAMES[cells[at] - 1]}` : 'empty'}`; };

  // Wait for a completed tap. A finger scrolling past the garden must not plant a seed.
  canvas.addEventListener('click', (event) => {
    if (!event.detail) { onTap(at); say(); return; }
    const box = canvas.getBoundingClientRect();
    const x = Math.floor(((event.clientX - box.left) / box.width) * size), y = Math.floor(((event.clientY - box.top) / box.height) * size);
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    focused = false; at = y * size + x;
    onTap(at);
  });
  canvas.addEventListener('keydown', (event) => {
    focused = true;
    const move = /** @type {Record<string, [number, number]>} */ ({ ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] })[event.key];
    if (move) {
      event.preventDefault();
      at = ((Math.floor(at / size) + move[1] + size) % size) * size + ((at % size) + move[0] + size) % size;
      draw(); say();
    } else if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); onTap(at); say(); }
  });
  canvas.addEventListener('focus', () => { focused = canvas.matches(':focus-visible'); draw(); say(); });
  canvas.addEventListener('blur', () => { focused = false; draw(); });
  new ResizeObserver(() => draw()).observe(canvas);

  return {
    /** @param {number} n @param {ArrayLike<number>} live @param {ArrayLike<number>} mosaic @param {string} label */
    show(n, live, mosaic, label) {
      if (n !== size) at = Math.floor(n / 2) * n + Math.floor(n / 2); // a new board: the frame starts in the middle
      size = n; cells = live; levels = mosaic;
      canvas.setAttribute('aria-label', label);
      draw();
    },
    /** Draws the board on another canvas (the picture of the garden). @param {CanvasRenderingContext2D} to @param {number} x0 @param {number} y0 @param {number} box */
    paint(to, x0, y0, box) {
      const cell = box / size, gap = cell >= 10 ? Math.max(1, Math.round(cell * 0.1)) : 0;
      for (let i = 0; i < size * size; i++) {
        to.fillStyle = cells[i] ? COLOURS[cells[i] - 1] : MOSAIC[Math.min(3, levels[i] || 0)];
        to.fillRect(x0 + (i % size) * cell + gap / 2, y0 + Math.floor(i / size) * cell + gap / 2, cell - gap, cell - gap);
      }
    },
  };
}
