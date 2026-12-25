// A board that somebody draws on, with a finger, a mouse or the keyboard. It knows nothing of the game: whoever makes it
// says what lies where, and what happens when a shape is put down or a line is drawn. Two fingers, the wheel with Ctrl, or
// + and - look closer at a board of 16 squares and more, until 8 squares fill it.
import { inside, line, PEN } from './palette.js';

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ n: number, hold: () => { rows: string[] }, paint: (g: CanvasRenderingContext2D, cell: number) => void, ink: () => string,
 *   free: (squares: number[]) => boolean, put: (squares: number[]) => void, pen: (squares: number[], first: boolean) => void,
 *   open?: () => boolean, around?: boolean, tells?: (x: number, y: number) => void, zoomed?: (level: number, most: number) => void }} of
 *   "free" says whether a shape may lie there, "put" lays it down, "pen" draws a piece of a line, whose first one begins it.
 *   "around" is for a board without edges, and "zoomed" hears how close the look is, from 1 to the last step.
 */
export function easel(canvas, of) {
  const { n } = of, open = of.open ?? (() => true), closest = Math.max(1, n / 8);
  let at = { x: n >> 1, y: n >> 1 }, keys = false, ghost = false, last = -1; // "last" is where the line is, or -1
  let view = { z: 1, x: 0, y: 0 }; // how close, and the square in the top left corner
  /** @type {Map<number, { x: number, y: number }>} */
  const fingers = new Map();
  /** @type {{ x: number, y: number, square: number } | null} */
  let waits = null; // a finger that may still become a pinch
  /** @type {{ wide: number, z: number, x: number, y: number } | null} */
  let pinch = null; // from the second finger until all are lifted
  const pen = () => of.hold().rows === PEN.rows;
  const lies = () => {
    const { rows } = of.hold();
    if (!of.around) return inside(rows, at.x, at.y, n);
    const left = at.x - ((rows[0].length - 1) >> 1), top = at.y - ((rows.length - 1) >> 1);
    return rows.flatMap((r, dy) => [...r].flatMap((c, dx) => (c === '#' ? [((top + dy + n) % n) * n + ((left + dx + n) % n)] : [])));
  };
  const seen = () => (open() ? view : { z: 1, x: 0, y: 0 }); // somebody who only watches sees the whole board
  function draw() {
    const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d')), wide = canvas.width, c = wide / n, { z, x, y } = seen();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, wide, wide);
    g.setTransform(z, 0, 0, z, -x * c * z, -y * c * z);
    of.paint(g, c);
    const squares = open() && (ghost || keys) ? lies() : null;
    if (squares && (!pen() || keys)) {
      g.save();
      g.globalAlpha = of.free(squares) ? 0.75 : 0.25;
      g.fillStyle = of.ink();
      for (const i of squares) g.fillRect((i % n) * c, Math.floor(i / n) * c, c, c);
      g.restore();
    }
    if (keys && open()) { g.strokeStyle = of.ink(); g.lineWidth = 4 / z; g.strokeRect(at.x * c - 2 / z, at.y * c - 2 / z, c + 4 / z, c + 4 / z); }
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (z > 1) { // two bars say which part of the board this is
      g.fillStyle = of.ink();
      g.fillRect((x / n) * wide, wide - 8, wide / z, 8);
      g.fillRect(wide - 8, (y / n) * wide, 8, wide / z);
    }
  }
  /** Where on the canvas something is, from 0 to 1. @param {{ clientX: number, clientY: number }} e */
  const spot = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left - canvas.clientLeft) / canvas.clientWidth, y: (e.clientY - r.top - canvas.clientTop) / canvas.clientHeight };
  };
  /** Looks so close that this place of the board lies at this spot of the canvas. @param {number} z @param {{ x: number, y: number }} place @param {{ x: number, y: number }} on */
  function look(z, place, on) {
    z = Math.max(1, Math.min(closest, z));
    if (z < 1.05) z = 1;
    const most = n - n / z, to = (/** @type {number} */ v) => Math.max(0, Math.min(most, v));
    view = { z, x: to(place.x - (on.x * n) / z), y: to(place.y - (on.y * n) / z) };
    of.zoomed?.(z, closest);
    draw();
  }
  const placeAt = (/** @type {{ x: number, y: number }} */ on) => ({ x: view.x + (on.x * n) / view.z, y: view.y + (on.y * n) / view.z });
  /** Closer, or further away with a number below 1, and 0 shows the whole board. What was pressed last stays in view. @param {number} by */
  function zoom(by) {
    const middle = { x: 0.5, y: 0.5 }, place = { x: at.x + 0.5, y: at.y + 0.5 };
    const on = { x: ((place.x - view.x) / n) * view.z, y: ((place.y - view.y) / n) * view.z };
    if (on.x > 0 && on.y > 0 && on.x < 1 && on.y < 1) look(view.z * by, place, view.z === 1 ? middle : on);
    else look(view.z * by, placeAt(middle), middle);
  }
  const move = (/** @type {PointerEvent} */ e) => {
    const on = spot(e), place = placeAt(on), to = (/** @type {number} */ v) => Math.max(0, Math.min(n - 1, Math.floor(v)));
    at = { x: to(place.x), y: to(place.y) };
    return on.x >= 0 && on.y >= 0 && on.x < 1 && on.y < 1;
  };
  const here = () => at.y * n + at.x;
  const between = () => {
    const [a, b] = [...fingers.values()];
    return { wide: Math.max(0.02, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button || !open()) return;
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType === 'touch') {
      if (e.isPrimary) { fingers.clear(); pinch = null; } // a finger whose end was never told
      fingers.set(e.pointerId, spot(e));
      if (fingers.size > 1) { // the first finger was no drawing
        last = -1; ghost = false; waits = null;
        if (fingers.size === 2) { const now = between(); pinch = { wide: now.wide, z: view.z, ...placeAt(now) }; }
        draw();
        return;
      }
    }
    move(e); keys = false;
    if (!pen()) ghost = true;
    else if (e.pointerType === 'touch' && closest > 1) waits = { x: e.clientX, y: e.clientY, square: here() };
    else { last = here(); of.pen([last], true); }
    draw();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!open()) return;
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, spot(e));
    if (pinch) {
      if (fingers.size === 2) { const now = between(); look((pinch.z * now.wide) / pinch.wide, pinch, now); }
      return;
    }
    const on = move(e);
    if (waits && Math.hypot(e.clientX - waits.x, e.clientY - waits.y) > 6) { last = waits.square; waits = null; of.pen([last], true); }
    if (waits) return;
    if (last >= 0) { if (here() !== last) { of.pen(line(last, here(), n), false); last = here(); } } else ghost = on && (e.pointerType === 'mouse' || canvas.hasPointerCapture(e.pointerId));
    draw();
  });
  canvas.addEventListener('pointerup', (e) => {
    fingers.delete(e.pointerId);
    if (pinch) { if (!fingers.size) pinch = null; return; }
    if (waits && open()) of.pen([waits.square], true);
    const drew = last >= 0 || waits, on = move(e);
    last = -1; waits = null;
    if (!drew && ghost && on && open()) drop();
    ghost = ghost && e.pointerType === 'mouse';
    draw();
  });
  canvas.addEventListener('pointercancel', (e) => {
    fingers.delete(e.pointerId);
    if (!fingers.size) pinch = null;
    last = -1; ghost = false; waits = null;
    draw();
  });
  canvas.addEventListener('pointerleave', () => { if (last < 0) { ghost = false; draw(); } });
  canvas.addEventListener('blur', () => { keys = false; draw(); });
  canvas.addEventListener('wheel', (e) => {
    const near = e.ctrlKey || e.metaKey;
    if (!open() || closest === 1 || (!near && view.z === 1)) return; // the page scrolls
    e.preventDefault();
    const on = spot(e), by = e.deltaMode ? 16 : 1, place = placeAt(on);
    if (near) return look(view.z * Math.exp(-e.deltaY * by * 0.01), place, on);
    const step = (n / view.z / canvas.clientWidth) * by;
    look(view.z, { x: place.x + e.deltaX * step, y: place.y + e.deltaY * step }, on);
  }, { passive: false });
  function drop() {
    const squares = lies();
    if (pen()) of.pen([here()], true); else of.put(squares ?? []);
  }
  canvas.addEventListener('keydown', (e) => {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    const by = { '+': 2, '=': 2, '-': 0.5, 0: 0 }[e.key];
    if (!open() || e.ctrlKey || e.metaKey || (!way && by === undefined && e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault(); keys = true;
    if (by !== undefined) return zoom(by);
    if (way) {
      at = { x: (at.x + way[0] + n) % n, y: (at.y + way[1] + n) % n };
      const wide = n / view.z, follow = (/** @type {number} */ from, /** @type {number} */ v) => Math.max(v + 1 - wide, Math.min(v, from));
      view = { ...view, x: follow(view.x, at.x), y: follow(view.y, at.y) };
      of.tells?.(at.x, at.y);
    } else drop();
    draw();
  });
  return { draw, zoom };
}

/**
 * The boards of one drawing, with everything done to them so far, so that a step can be taken back.
 * @param {number[]} sizes @param {() => void} after
 */
export function drawing(sizes, after) {
  /** @type {Uint8Array[][]} */
  const before = [];
  /** @type {Uint8Array[]} */
  let boards = sizes.map((n) => new Uint8Array(n * n));
  let value = 1; // "value" is what a line draws: alive or empty
  const change = (/** @type {number} */ k, /** @type {number[]} */ squares, /** @type {number} */ v) => {
    boards = boards.map((b, i) => { if (i !== k) return b; const next = b.slice(); for (const at of squares) next[at] = v; return next; });
    after();
  };
  const keep = () => { before.push(boards); if (before.length > 60) before.shift(); };
  const count = (/** @type {number} */ k) => boards[k].reduce((a, b) => a + b, 0);
  return {
    count, of: (/** @type {number} */ k) => boards[k], text: (/** @type {number} */ k) => boards[k].join(''),
    put: (/** @type {number} */ k, /** @type {number[]} */ squares) => { keep(); change(k, squares, 1); },
    pen: (/** @type {number} */ k, /** @type {number[]} */ squares, /** @type {boolean} */ first, most = Infinity) => {
      if (first) { value = boards[k][squares[0]] ? 0 : 1; keep(); }
      change(k, value ? squares.filter((i) => !boards[k][i]).slice(0, Math.max(0, most - count(k))) : squares, value);
    },
    all: (/** @type {Uint8Array[]} */ next) => { keep(); boards = next; after(); },
    forget: () => { before.length = 0; boards = sizes.map((n) => new Uint8Array(n * n)); after(); },
    undo: () => { boards = before.pop() ?? boards; after(); },
    canUndo: () => before.length > 0,
  };
}

/** Fine lines between the squares, so that a finger finds them. @param {CanvasRenderingContext2D} g @param {number} n @param {string} colour @param {number} [every] a stronger line each so many squares */
export function lines(g, n, colour, every = 8) {
  const w = g.canvas.width, c = w / n, close = g.getTransform().a, thick = 2 / close; // as thin when somebody looks closer
  g.save();
  g.fillStyle = colour;
  for (let k = 1; k < n; k++) {
    g.globalAlpha = k % every ? 0.28 : 0.8;
    const at = Math.round(k * c) - thick / 2;
    if (n / close > 32 && k % every) continue;
    g.fillRect(at, 0, thick, w); g.fillRect(0, at, w, thick);
  }
  g.restore();
}
