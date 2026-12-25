// A board that somebody draws on, with a finger, a mouse or the keyboard. It knows nothing of the game: whoever makes it
// says what lies where, and what happens when a shape is put down or a line is drawn.
import { inside, line, PEN } from './palette.js';

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ n: number, hold: () => { rows: string[] }, paint: (g: CanvasRenderingContext2D, cell: number) => void, ink: () => string,
 *   free: (squares: number[]) => boolean, put: (squares: number[]) => void, pen: (squares: number[], first: boolean) => void,
 *   open?: () => boolean, around?: boolean, tells?: (x: number, y: number) => void }} of
 *   "free" says whether a shape may lie there, "put" lays it down, "pen" draws a piece of a line, whose first one begins it.
 *   "around" is for a board without edges.
 */
export function easel(canvas, of) {
  const { n } = of, open = of.open ?? (() => true);
  let at = { x: n >> 1, y: n >> 1 }, keys = false, ghost = false, last = -1; // "last" is where the line is, or -1
  const pen = () => of.hold().rows === PEN.rows;
  const lies = () => {
    const { rows } = of.hold();
    if (!of.around) return inside(rows, at.x, at.y, n);
    const left = at.x - ((rows[0].length - 1) >> 1), top = at.y - ((rows.length - 1) >> 1);
    return rows.flatMap((r, dy) => [...r].flatMap((c, dx) => (c === '#' ? [((top + dy + n) % n) * n + ((left + dx + n) % n)] : [])));
  };
  function draw() {
    const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d')), c = canvas.width / n;
    g.clearRect(0, 0, canvas.width, canvas.width);
    of.paint(g, c);
    const squares = open() && (ghost || keys) ? lies() : null;
    if (squares && (!pen() || keys)) {
      g.save();
      g.globalAlpha = of.free(squares) ? 0.75 : 0.25;
      g.fillStyle = of.ink();
      for (const i of squares) g.fillRect((i % n) * c, Math.floor(i / n) * c, c, c);
      g.restore();
    }
    if (keys && open()) { g.strokeStyle = of.ink(); g.lineWidth = 4; g.strokeRect(at.x * c - 2, at.y * c - 2, c + 4, c + 4); }
  }
  const move = (/** @type {PointerEvent} */ e) => {
    const r = canvas.getBoundingClientRect(), to = (/** @type {number} */ v, /** @type {number} */ size) => Math.floor((v / size) * n);
    const x = to(e.clientX - r.left - canvas.clientLeft, canvas.clientWidth), y = to(e.clientY - r.top - canvas.clientTop, canvas.clientHeight);
    at = { x: Math.max(0, Math.min(n - 1, x)), y: Math.max(0, Math.min(n - 1, y)) };
    return x >= 0 && y >= 0 && x < n && y < n;
  };
  const here = () => at.y * n + at.x;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button || !open()) return;
    move(e); keys = false;
    canvas.setPointerCapture(e.pointerId);
    if (pen()) { last = here(); of.pen([last], true); } else ghost = true;
    draw();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!open()) return;
    const on = move(e);
    if (last >= 0) { if (here() !== last) { of.pen(line(last, here(), n), false); last = here(); } } else ghost = on && (e.pointerType === 'mouse' || canvas.hasPointerCapture(e.pointerId));
    draw();
  });
  canvas.addEventListener('pointerup', (e) => {
    const drew = last >= 0, on = move(e);
    last = -1;
    if (!drew && ghost && on && open()) drop();
    ghost = ghost && e.pointerType === 'mouse';
    draw();
  });
  canvas.addEventListener('pointercancel', () => { last = -1; ghost = false; draw(); });
  canvas.addEventListener('pointerleave', () => { if (last < 0) { ghost = false; draw(); } });
  canvas.addEventListener('blur', () => { keys = false; draw(); });
  function drop() {
    const squares = lies();
    if (pen()) of.pen([here()], true); else of.put(squares ?? []);
  }
  canvas.addEventListener('keydown', (e) => {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!open() || (!way && e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault(); keys = true;
    if (way) { at = { x: (at.x + way[0] + n) % n, y: (at.y + way[1] + n) % n }; of.tells?.(at.x, at.y); } else drop();
    draw();
  });
  return { draw };
}

/** Fine lines between the squares, so that a finger finds them. @param {CanvasRenderingContext2D} g @param {number} n @param {string} colour @param {number} [every] a stronger line each so many squares */
export function lines(g, n, colour, every = 8) {
  const w = g.canvas.width, c = w / n;
  g.save();
  g.fillStyle = colour;
  for (let k = 1; k < n; k++) {
    g.globalAlpha = k % every ? 0.28 : 0.8;
    const at = Math.round(k * c) - 1;
    if (n > 32 && k % every) continue;
    g.fillRect(at, 0, 2, w); g.fillRect(0, at, w, 2);
  }
  g.restore();
}
