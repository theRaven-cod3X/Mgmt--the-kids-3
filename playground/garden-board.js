// The growing world on the page: one canvas, so a board of 128 by 128 squares stays quick. A tap plants or picks a
// square. With the keyboard the board is one stop: the arrow keys move a frame from square to square, Space or Enter
// plants or picks, and a quiet line tells a screen reader where the frame is. Keeps nothing and sends nothing.
import { boardHand, pieceSquares, stepsBack } from './board-tools.js';

// The friends' colours, in turn: green (the garden's own), blue, orange, purple. Living squares also carry a
// dot while they are big enough to see one, so life is not told by colour alone. On the big boards the squares are too
// small for a dot, so each colour stands at least 3 to 1 against every soil of its look (test/garden-world.test.js).
export const COLOURS = ['#1F7A45', '#1F5FA8', '#A84E0C', '#7D3C98'];
/** The same four on the dark soils of night and Christmas. */
export const NIGHT_COLOURS = ['#7CEBBF', '#93C8FF', '#FFB862', '#E0B6FF'];
export const COLOUR_NAMES = ['green', 'blue', 'orange', 'purple'];
// The mosaic under the living squares: sand where life never came, then deeper greens where it stayed longer.
export const MOSAIC = ['#F6F0DF', '#E2EBD3', '#C8DFBC', '#A5CF9E'];
// At night (the shell's vn-night) the soil is the night sky's navy, greening the same way.
export const NIGHT_MOSAIC = ['#164A3F', '#1A5546', '#20614F', '#276C57'];
// At Christmas (vn-xmas) it is the pine sky's green, lighter where life stayed.
export const PINE_MOSAIC = ['#1C4430', '#234F38', '#2B5C41', '#356A4B'];
const night = () => document.body.classList.contains('vn-night');
const pine = () => document.body.classList.contains('vn-xmas');

/**
 * @param {{ canvas: HTMLCanvasElement, status: HTMLElement, open: () => boolean, onPut: (i: number, on: boolean) => void, onUndo: (cells: Uint8Array) => void, onRefused: () => void }} options
 *   open: may anything be planted now? onPut: plant or clear one square; onUndo: the board as it was a step ago
 */
export function createGardenBoard({ canvas, status, open, onPut, onUndo, onRefused }) {
  const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  let size = 8, at = 0, focused = false;
  /** @type {ArrayLike<number>} */
  let cells = [];
  /** @type {ArrayLike<number>} */
  let levels = [];
  /** @type {readonly number[]} where a piece would land */
  let ghost = [];
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');

  const draw = () => {
    const css = canvas.clientWidth || 320, ratio = Math.min(3, window.devicePixelRatio || 1), px = Math.round(css * ratio);
    if (canvas.width !== px) { canvas.width = px; canvas.height = px; }
    const { zoom, x: vx, y: vy } = hand.view, cell = (px / size) * zoom, gap = cell >= 10 ? Math.max(1, Math.round(cell * 0.1)) : 0;
    const dark = night(), xmas = pine(), ground = xmas ? '#0E2A1D' : dark ? '#08231F' : '#9CC79A', soil = xmas ? PINE_MOSAIC : dark ? NIGHT_MOSAIC : MOSAIC;
    const living = xmas || dark ? NIGHT_COLOURS : COLOURS, dot = xmas || dark ? '#0A2230' : '#FBF6EA';
    g.fillStyle = ground; g.fillRect(0, 0, px, px);
    for (let i = 0; i < size * size; i++) {
      const x = (i % size - vx) * cell, y = (Math.floor(i / size) - vy) * cell, s = cell - gap;
      if (x <= -cell || y <= -cell || x >= px || y >= px) continue;
      g.fillStyle = cells[i] ? living[cells[i] - 1] : soil[Math.min(3, levels[i] || 0)];
      g.fillRect(x + gap / 2, y + gap / 2, s, s);
      if (cells[i] && cell >= 14) { g.fillStyle = dot; g.beginPath(); g.arc(x + cell / 2, y + cell / 2, cell * 0.14, 0, Math.PI * 2); g.fill(); }
    }
    const line = Math.max(2, ratio * 2), wide = Math.max(cell, 4 * ratio) - line;
    g.lineWidth = line; g.strokeStyle = xmas ? '#9AD9B4' : dark ? '#8DB9E6' : '#1F5FA8';
    for (const i of focused ? [...ghost, at] : ghost) g.strokeRect((i % size - vx) * cell + line / 2, (Math.floor(i / size) - vy) * cell + line / 2, wide, wide);
  };
  const say = () => { status.textContent = `Row ${Math.floor(at / size) + 1}, square ${(at % size) + 1}: ${cells[at] ? `alive, ${COLOUR_NAMES[cells[at] - 1]}` : 'empty'}`; };

  // Hold and drag to plant a line. The eraser, the steps back and the zoom are in the row under the board.
  const past = stepsBack(() => cells, (then) => { onUndo(then); });
  const hand = boardHand(canvas, { size: () => size, open: () => open(), alive: (i) => !!cells[i], put: onPut, redraw: () => draw(),
    remember: () => past.remember(), takeBack: () => { past.undo(); }, touched: (i) => { at = i; }, refused: onRefused });
  canvas.addEventListener('keydown', (event) => {
    const move = /** @type {Record<string, [number, number]>} */ ({ ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] })[event.key];
    if (move) {
      event.preventDefault();
      at = ((Math.floor(at / size) + move[1] + size) % size) * size + ((at % size) + move[0] + size) % size;
      hand.reveal(at); draw(); say();
    } else if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      if (!open()) { onRefused(); return; }
      past.remember(); onPut(at, !cells[at]); say();
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); past.undo(); } else if (!event.ctrlKey && !event.metaKey) {
      if (event.key === '+' || event.key === '=') { hand.zoomBy(1.5); hand.reveal(at); draw(); } else if (event.key === '-') hand.zoomBy(1 / 1.5); else if (event.key === '0') hand.fit();
    }
  });
  canvas.addEventListener('focus', () => { focused = true; draw(); say(); });
  new MutationObserver(draw).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  canvas.addEventListener('blur', () => { focused = false; draw(); });
  new ResizeObserver(() => draw()).observe(canvas);

  return {
    hand,
    /** Call it before a change that the board does not make itself. */
    remember: () => past.remember(),
    undo: () => { if (open()) past.undo(); },
    forget: () => past.forget(),
    /** Marks where a piece would land; -1 marks nothing. @param {readonly string[]} rows @param {number} spot */
    mark(rows, spot) { ghost = spot < 0 ? [] : pieceSquares(rows, spot, size); draw(); },
    /** How wide a square is on the screen. */
    square: () => (canvas.clientWidth / size) * hand.view.zoom,
    /** @param {number} n @param {ArrayLike<number>} live @param {ArrayLike<number>} mosaic @param {string} label */
    show(n, live, mosaic, label) {
      if (n !== size) { at = Math.floor(n / 2) * n + Math.floor(n / 2); hand.view.zoom = 1; hand.view.x = hand.view.y = 0; } // a new board: whole, with the frame in the middle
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
