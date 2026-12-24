import { t } from './speak.js';

// A board for big worlds, drawn on a canvas. Squares keep the same size on every screen (CELL pixels at 100%),
// so they stay easy to tap; a board bigger than the screen is moved and zoomed instead of shrunk:
//   one finger or the mouse: tap a square to switch it, drag to paint (on a board you can draw on), or drag to move it
//   two fingers: pinch to zoom, move together to pan
//   mouse wheel: move; with Ctrl or ⌘: zoom.  Keys: arrows move the cursor, Space or Enter switches, + and − zoom, 0 fits.
export const CELL = 22;

// Both the small grids of buttons and the canvas keep the same physical orientation in RTL.
/** @param {number} at @param {number} size @param {string} key @param {boolean} [whole] */
export function nextSquare(at, size, key, whole = false) {
  const first = at - at % size, last = first + size - 1;
  switch (key) {
    case 'ArrowLeft': return Math.max(first, at - 1);
    case 'ArrowRight': return Math.min(last, at + 1);
    case 'ArrowUp': return at < size ? at : at - size;
    case 'ArrowDown': return at + size >= size * size ? at : at + size;
    case 'Home': return whole ? 0 : first;
    case 'End': return whole ? size * size - 1 : last;
    default: return null;
  }
}

/** @typedef {{ x: number, y: number }} Point a place on the canvas, in CSS pixels */
/** @typedef {{ x: number, y: number }} Square a square of the board, by column and row */
/**
 * What the pointers are doing now.
 * @typedef {{ kind: 'pinch', d: number, mx: number, my: number }
 *   | { kind: 'pan', last: Point }
 *   | { kind: 'pending', start: Point, cell: Square | null }
 *   | { kind: 'paint', value: number, last: Square }} Gesture
 */
/**
 * @typedef {object} ZoomBoard
 * @property {HTMLDivElement} el
 * @property {(board: Uint8Array) => void} show a board (live or still)
 * @property {(text: string, palette: string[]) => void} showLevels a mosaic: one digit per cell, coloured from palette
 * @property {() => void} fit
 * @property {(e: { clientX: number, clientY: number }) => number} squareAt the square under a point of the screen, or -1
 * @property {() => number} square how wide a square is on the screen
 * @property {(squares: readonly number[]) => void} mark shows where a piece would land
 * @property {() => void} destroy
 */
/**
 * @param {object} options
 * @param {number} options.size squares along one side
 * @param {Uint8Array | null} [options.cells] the board to draw on (kept and changed in place); a new empty one when not given
 * @param {boolean} [options.editable]
 * @param {Record<number, string>} options.colors a colour for each team number
 * @param {string} options.label
 * @param {(index: number, value: number) => void} [options.onChange]
 * @param {'actual' | 'fit'} [options.start]
 * @param {Square | null} [options.focus] where to look first at 100%
 * @param {number} [options.scale] how big the squares are at first, on a board you draw on (1 is CELL pixels)
 * @param {string} [options.keys] how the keys work, read out with the label (in the player's language)
 * @param {(x: number, y: number, alive: boolean) => void} [options.say] told where the keyboard's square is, and whether it is alive, after every key
 * @param {() => import('./board-tools.js').Tool} [options.tool] what a finger does on a board you can draw on
 * @param {() => void} [options.remember] told before every stroke
 * @returns {ZoomBoard}
 */
export function zoomBoard({ size, cells = null, editable = false, colors, label, onChange = () => {}, start = editable ? 'actual' : 'fit', focus = null,
  scale = 1, keys = 'Arrow keys move, Space switches a square, plus and minus zoom.', say = () => {}, tool: hold = () => 'pencil', remember = () => {} }) {
  let grid = cells || new Uint8Array(size * size); // the board shown: 0 empty, 1..3 team colours
  /** @type {string | null} */
  let levels = null;                               // a mosaic instead of a board, when set
  /** @type {string[]} */
  let levelColors = [];
  /** @type {readonly number[]} */
  let spots = [];
  const view = { zoom: 1, x: 0, y: 0 };            // x, y: the board point (in 100% pixels) at the top-left corner
  const cursor = { x: Math.floor(size / 2), y: Math.floor(size / 2), shown: false };
  const canvas = document.createElement('canvas');
  canvas.className = 'zoom-canvas';
  canvas.tabIndex = 0;
  canvas.setAttribute('role', editable ? 'application' : 'img');
  canvas.setAttribute('aria-label', label + (editable ? `. ${keys}` : ''));
  const box = document.createElement('div');
  box.className = 'zoombox' + (editable ? ' editable' : '');
  const tools = document.createElement('div');
  tools.className = 'zoom-tools';
  /** @param {string} text @param {string} title @param {() => void} onclick */
  const tool = (text, title, onclick) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'zoom-tool'; b.textContent = text; b.dataset.tip = title; b.setAttribute('aria-label', title); b.onclick = onclick; return b; };
  tools.append(tool('−', t('Zoom out'), () => zoomAt(1 / 1.5)), tool('▢', t('Fit board'), () => fit()), tool('+', t('Zoom in'), () => zoomAt(1.5)));
  box.append(canvas, tools);

  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  let width = 0, height = 0, dpr = 1, frame = 0;
  const minZoom = () => Math.min(1, Math.min(width, height) / (size * CELL));
  const clampView = () => {
    const span = size * CELL * view.zoom;
    const maxX = Math.max(0, (span - width) / view.zoom), maxY = Math.max(0, (span - height) / view.zoom);
    view.x = span <= width ? -(width - span) / 2 / view.zoom : Math.min(Math.max(view.x, 0), maxX);
    view.y = span <= height ? -(height - span) / 2 / view.zoom : Math.min(Math.max(view.y, 0), maxY);
  };
  function fit() { view.zoom = Math.max(minZoom(), Math.min(4, Math.min(width, height) / (size * CELL))); clampView(); draw(); }
  /** @param {number} factor @param {number} [px] @param {number} [py] */
  function zoomAt(factor, px = width / 2, py = height / 2) {
    const bx = view.x + px / view.zoom, by = view.y + py / view.zoom;
    view.zoom = Math.max(minZoom(), Math.min(4, view.zoom * factor));
    view.x = bx - px / view.zoom; view.y = by - py / view.zoom;
    clampView(); draw();
  }
  /** @param {number} px @param {number} py @returns {Square | null} */
  const cellAt = (px, py) => {
    const x = Math.floor((view.x + px / view.zoom) / CELL), y = Math.floor((view.y + py / view.zoom) / CELL);
    return x >= 0 && y >= 0 && x < size && y < size ? { x, y } : null;
  };

  function paint() {
    frame = 0;
    if (!width) return;
    const style = getComputedStyle(box);
    const empty = style.getPropertyValue('--cell-empty').trim() || '#EFE6D2', line = style.getPropertyValue('--cell-line').trim() || 'rgba(30,42,68,0.10)';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = style.getPropertyValue('--zoom-bg').trim() || '#FBF6EA';
    ctx.fillRect(0, 0, width, height);
    const s = CELL * view.zoom, gap = s >= 8 ? Math.max(1, s * 0.08) : 0;
    const x0 = Math.max(0, Math.floor(view.x / CELL)), y0 = Math.max(0, Math.floor(view.y / CELL));
    const x1 = Math.min(size - 1, Math.floor((view.x + width / view.zoom) / CELL)), y1 = Math.min(size - 1, Math.floor((view.y + height / view.zoom) / CELL));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * size + x;
        ctx.fillStyle = levels ? levelColors[+levels[i]] : grid[i] ? colors[grid[i]] : empty;
        ctx.fillRect((x * CELL - view.x) * view.zoom, (y * CELL - view.y) * view.zoom, s - gap, s - gap);
      }
    }
    if (gap === 0 && s >= 3) { // a faint grid when squares are small
      ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.beginPath();
      for (let x = x0; x <= x1 + 1; x++) { const px = Math.round((x * CELL - view.x) * view.zoom) + 0.5; ctx.moveTo(px, 0); ctx.lineTo(px, height); }
      for (let y = y0; y <= y1 + 1; y++) { const py = Math.round((y * CELL - view.y) * view.zoom) + 0.5; ctx.moveTo(0, py); ctx.lineTo(width, py); }
      ctx.stroke();
    }
    ctx.strokeStyle = style.getPropertyValue('--cursor').trim() || '#E39B1C'; ctx.lineWidth = 3;
    for (const i of spots) ctx.strokeRect(((i % size) * CELL - view.x) * view.zoom + 1.5, (Math.floor(i / size) * CELL - view.y) * view.zoom + 1.5, s - 3, s - 3);
    if (cursor.shown && editable) {
      ctx.strokeStyle = style.getPropertyValue('--cursor').trim() || '#E39B1C'; ctx.lineWidth = 3;
      ctx.strokeRect((cursor.x * CELL - view.x) * view.zoom + 1.5, (cursor.y * CELL - view.y) * view.zoom + 1.5, s - 3, s - 3);
    }
  }
  const draw = () => { if (!frame) frame = requestAnimationFrame(paint); };

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    const first = !width;
    width = rect.width; height = rect.height; dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    if (first) {
      if (start === 'fit') fit();
      else { // 100%, showing the area to draw first (or the middle)
        const at = focus || { x: size / 2, y: size / 2 };
        view.zoom = Math.max(minZoom(), Math.min(4, scale)); view.x = at.x * CELL - width / 2 / view.zoom; view.y = at.y * CELL - height / 2 / view.zoom; clampView();
      }
    } else clampView();
    paint();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  // ---------- touch, pen and mouse ----------
  /** @type {Map<number, Point>} */
  const pointers = new Map();
  /** @type {Gesture | null} */
  let gesture = null; // { kind: 'pending' | 'paint' | 'pan' | 'pinch', ... }
  /** @param {MouseEvent} e @returns {Point} */
  const local = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  /** @param {Square} c @param {number} value */
  const setCell = (c, value) => {
    const i = c.y * size + c.x;
    if (!!grid[i] === !!value) return;
    grid[i] = value ? 1 : 0;
    onChange(i, grid[i]); draw();
  };
  /** @param {Square} from @param {Square} to @param {number} value */
  const paintLine = (from, to, value) => { // every square between two points, so a fast stroke leaves no gaps
    const steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y), 1);
    for (let k = 0; k <= steps; k++) setCell({ x: Math.round(from.x + ((to.x - from.x) * k) / steps), y: Math.round(from.y + ((to.y - from.y) * k) / steps) }, value);
  };
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; gesture = { kind: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; return; }
    if (pointers.size > 2) return;
    const p = local(e);
    // Drawing boards: the main button or a finger draws (a tap switches one square). Otherwise, or with another mouse button, it moves.
    gesture = editable && e.button === 0 && hold() !== 'move' ? { kind: 'pending', start: p, cell: cellAt(p.x, p.y) } : { kind: 'pan', last: p };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    const p = local(e);
    pointers.set(e.pointerId, p);
    if (!gesture) return;
    if (gesture.kind === 'pinch' && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      view.x -= (mx - gesture.mx) / view.zoom; view.y -= (my - gesture.my) / view.zoom;
      if (gesture.d > 0) zoomAt(d / gesture.d, mx, my); else { clampView(); draw(); }
      Object.assign(gesture, { d, mx, my });
      return;
    }
    if (gesture.kind === 'pan') { view.x -= (p.x - gesture.last.x) / view.zoom; view.y -= (p.y - gesture.last.y) / view.zoom; gesture.last = p; clampView(); draw(); return; }
    if (gesture.kind === 'pending' && gesture.cell && Math.hypot(p.x - gesture.start.x, p.y - gesture.start.y) > 6) {
      const value = hold() === 'eraser' ? 0 : 1;
      remember();
      gesture = { kind: 'paint', value, last: gesture.cell };
      setCell(gesture.last, value);
    }
    if (gesture.kind === 'paint') { const c = cellAt(p.x, p.y); if (c) { paintLine(gesture.last, c, gesture.value); gesture.last = c; } }
  });
  /** @param {PointerEvent} e */
  const end = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (gesture && gesture.kind === 'pending' && e.type === 'pointerup' && gesture.cell) { // a tap
      const i = gesture.cell.y * size + gesture.cell.x;
      cursor.x = gesture.cell.x; cursor.y = gesture.cell.y;
      remember();
      setCell(gesture.cell, grid[i] || hold() === 'eraser' ? 0 : 1);
    }
    if (pointers.size === 0) gesture = null;
    else if (gesture && gesture.kind === 'pinch') { const [p] = [...pointers.values()]; gesture = { kind: 'pan', last: p }; }
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); const p = local(e); zoomAt(Math.exp(-e.deltaY / 300), p.x, p.y); return; }
    const span = size * CELL * view.zoom;
    if (span <= width && span <= height) return; // nothing to move: let the page scroll
    e.preventDefault();
    view.x += e.deltaX / view.zoom; view.y += e.deltaY / view.zoom; clampView(); draw();
  }, { passive: false });
  // A keyboard zoom must not strand the active square outside the visible canvas.
  const revealCursor = () => {
    const s = CELL * view.zoom, cx = (cursor.x * CELL - view.x) * view.zoom, cy = (cursor.y * CELL - view.y) * view.zoom;
    if (cx < 0) view.x = cursor.x * CELL; if (cy < 0) view.y = cursor.y * CELL;
    if (cx + s > width) view.x = (cursor.x + 1) * CELL - width / view.zoom; if (cy + s > height) view.y = (cursor.y + 1) * CELL - height / view.zoom;
    clampView(); draw();
  };
  canvas.addEventListener('keydown', (e) => {
    const next = nextSquare(cursor.y * size + cursor.x, size, e.key, e.ctrlKey);
    if (editable && next !== null) {
      e.preventDefault(); cursor.shown = true;
      cursor.x = next % size; cursor.y = Math.floor(next / size);
      revealCursor();
      say(cursor.x, cursor.y, !!grid[cursor.y * size + cursor.x]);
    } else if ((e.key === ' ' || e.key === 'Enter') && editable) {
      e.preventDefault(); cursor.shown = true;
      revealCursor();
      remember();
      setCell(cursor, grid[cursor.y * size + cursor.x] ? 0 : 1);
      say(cursor.x, cursor.y, !!grid[cursor.y * size + cursor.x]);
    } else if (!e.ctrlKey && !e.metaKey && ['+', '=', '-', '0'].includes(e.key)) {
      e.preventDefault();
      if (e.key === '0') fit(); else zoomAt(e.key === '-' ? 1 / 1.5 : 1.5);
      if (cursor.shown) revealCursor();
    }
  });
  canvas.addEventListener('blur', () => { cursor.shown = false; draw(); });

  return {
    el: box,
    /** @param {Uint8Array} board */
    show(board) { grid = board; levels = null; draw(); },              // a board (live or still)
    /** @param {string} text @param {string[]} palette */
    showLevels(text, palette) { levels = text; levelColors = palette; draw(); }, // a mosaic
    fit,
    squareAt(e) { const p = local(/** @type {MouseEvent} */ (e)), c = p.x < 0 || p.y < 0 || p.x > width || p.y > height ? null : cellAt(p.x, p.y); return c ? c.y * size + c.x : -1; },
    square: () => CELL * view.zoom,
    mark(squares) { spots = squares; draw(); },
    destroy() { observer.disconnect(); },
  };
}
