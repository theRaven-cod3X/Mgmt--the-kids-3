// Drawing with a finger, a pen or a mouse, the same on every board of the game: hold and drag to draw, take the
// eraser, take a step back, zoom and move, and drag a ready-made piece onto the board. Every tool is a real button,
// and a piece can also be tapped, so nothing here needs dragging.
//
// It keeps nothing and sends nothing. Copied as it is into playground/ (scripts/shared-world.mjs).
/** @typedef {'pencil' | 'eraser' | 'move' | 'piece'} Tool */
/** @typedef {{ x: number, y: number }} Place */
/** @typedef {(text: string, values?: Record<string, string | number>) => string} Say */

/** Every square between two squares, so a fast stroke leaves no gaps. @param {number} from @param {number} to @param {number} n @returns {number[]} */
export function squaresBetween(from, to, n) {
  const x0 = from % n, y0 = Math.floor(from / n), dx = (to % n) - x0, dy = Math.floor(to / n) - y0, steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
  return Array.from({ length: steps + 1 }, (_, k) => Math.round(y0 + (dy * k) / steps) * n + Math.round(x0 + (dx * k) / steps));
}
/** A piece turned a quarter to the right. @param {readonly string[]} rows @returns {string[]} */
export const turned = (rows) => Array.from({ length: Math.max(...rows.map((r) => r.length)) }, (_, x) => rows.map((r) => r[x] || '.').reverse().join(''));
/** A shape given as places, as rows of text. @param {readonly (readonly [number, number])[]} cells @returns {string[]} */
export const rowsOf = (cells) => Array.from({ length: Math.max(...cells.map(([, y]) => y)) + 1 }, (_, y) =>
  Array.from({ length: Math.max(...cells.map(([x]) => x)) + 1 }, (__, x) => (cells.some(([a, b]) => a === x && b === y) ? '#' : '.')).join(''));
/** The squares a piece covers with its middle on square `at`. The board has no edges, so a piece wraps around.
 * @param {readonly string[]} rows @param {number} at @param {number} n @returns {number[]} */
export function pieceSquares(rows, at, n) {
  const wide = Math.max(...rows.map((r) => r.length)), left = (at % n) - Math.floor(wide / 2), top = Math.floor(at / n) - Math.floor(rows.length / 2);
  return rows.flatMap((row, y) => [...row].flatMap((c, x) => (c === '#' ? [((top + y + n) % n) * n + ((left + x + n) % n)] : [])));
}

/**
 * The steps back on one board. It remembers whole boards, a small one or the largest alike.
 * @param {() => ArrayLike<number>} look @param {(cells: Uint8Array) => void} put
 */
export function stepsBack(look, put) {
  /** @type {Uint8Array[]} */
  let past = [];
  return {
    /** Call it before a change. */
    remember() {
      const now = Uint8Array.from(look()), last = past[past.length - 1];
      if (last && last.length === now.length && last.every((v, i) => v === now[i])) return;
      past.push(now);
      if (past.length > 40) past.shift();
    },
    /** @returns {boolean} whether anything changed */
    undo() {
      const now = look();
      for (let last = past.pop(); last; last = past.pop()) {
        if (last.length !== now.length) break; // another board: its steps are not this one's
        const then = last;
        if (then.some((v, i) => v !== now[i])) { put(then); return true; }
      }
      past = [];
      return false;
    },
    forget() { past = []; },
    get any() { return past.length > 0; },
  };
}

/**
 * What one board lets a hand do.
 * @typedef {object} HandOptions
 * @property {() => number} size squares along one side
 * @property {() => boolean} open may anything be drawn now?
 * @property {(i: number) => boolean} alive
 * @property {(i: number, on: boolean) => void} put draws or erases one square
 * @property {() => void} redraw
 * @property {() => void} remember called before a stroke
 * @property {() => void} takeBack undoes the stroke that a second finger interrupted
 * @property {(i: number) => void} [touched] the last square under the hand
 * @property {() => void} [refused] a press while nothing may be drawn
 * @property {(i: number) => void} [stamp] puts the chosen piece on a square, with the tool 'piece'
 * @property {(i: number) => void} [aim] the square the chosen piece would land on, or -1
 */
/**
 * Gives a square canvas a hand: one finger or the mouse draws, two fingers zoom and move, the right mouse button
 * erases, and Ctrl or ⌘ with the wheel zooms. The canvas paints itself with `view`: how many times larger it is, and
 * the square at its top left corner.
 * @param {HTMLCanvasElement} canvas @param {HandOptions} o
 */
export function boardHand(canvas, o) {
  const view = { zoom: 1, x: 0, y: 0 };
  /** @type {Tool} */
  let tool = 'pencil';
  /** @type {Map<number, Place>} */
  const fingers = new Map();
  /** @type {{ kind: 'press', at: number, from: Place, off: boolean } | { kind: 'draw', last: number, on: boolean } | { kind: 'move', last: Place } | { kind: 'aim' } | { kind: 'pinch', apart: number, mid: Place } | null} */
  let doing = null;
  const most = () => Math.max(1, o.size() / 8); // never larger than eight squares across
  const keepIn = () => {
    const n = o.size(), room = n - n / view.zoom;
    view.x = Math.min(Math.max(view.x, 0), room); view.y = Math.min(Math.max(view.y, 0), room);
  };
  /** @param {{ clientX: number, clientY: number }} e @returns {Place} 0 to 1 across the canvas */
  const placeOf = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
  /** @param {Place} p */
  const squareOf = (p) => {
    if (p.x < 0 || p.y < 0 || p.x >= 1 || p.y >= 1) return -1;
    const n = o.size(), across = n / view.zoom;
    return Math.min(n - 1, Math.floor(view.y + p.y * across)) * n + Math.min(n - 1, Math.floor(view.x + p.x * across));
  };
  /** @param {number} times @param {Place} [on] the place that stays where it is */
  function zoomBy(times, on = { x: 0.5, y: 0.5 }) {
    const n = o.size(), before = n / view.zoom;
    view.zoom = Math.min(most(), Math.max(1, view.zoom * times));
    const after = n / view.zoom;
    view.x += on.x * (before - after); view.y += on.y * (before - after);
    keepIn(); o.redraw();
  }
  /** @param {number} dx @param {number} dy parts of the canvas */
  function moveBy(dx, dy) { const across = o.size() / view.zoom; view.x -= dx * across; view.y -= dy * across; keepIn(); o.redraw(); }
  const pinchNow = () => { const [a, b] = [...fingers.values()]; return { apart: Math.hypot(a.x - b.x, a.y - b.y) || 0.01, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }; };
  /** @param {number} i @param {boolean} on */
  const put = (i, on) => { if (o.alive(i) !== on) o.put(i, on); o.touched?.(i); };

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button > 2) return;
    const p = placeOf(e);
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, p);
    if (fingers.size === 2) {
      if (doing?.kind === 'draw') o.takeBack(); // the first finger only began a pinch
      o.aim?.(-1);
      doing = { kind: 'pinch', ...pinchNow() };
      return;
    }
    if (fingers.size > 2) return;
    const at = squareOf(p);
    if (tool === 'move' || e.button === 1) { doing = { kind: 'move', last: p }; return; }
    if (!o.open()) { o.refused?.(); doing = null; return; }
    if (tool === 'piece' && e.button !== 2) { doing = { kind: 'aim' }; o.aim?.(at); return; }
    doing = at < 0 ? null : { kind: 'press', at, from: { x: e.clientX, y: e.clientY }, off: tool === 'eraser' || e.button === 2 };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) { if (tool === 'piece' && o.open()) o.aim?.(squareOf(placeOf(e))); return; } // the mouse, before a click
    const p = placeOf(e);
    fingers.set(e.pointerId, p);
    if (!doing) return;
    if (doing.kind === 'pinch') {
      if (fingers.size < 2) return;
      const now = pinchNow();
      moveBy(now.mid.x - doing.mid.x, now.mid.y - doing.mid.y);
      zoomBy(now.apart / doing.apart, now.mid);
      doing = { kind: 'pinch', ...now };
      return;
    }
    if (doing.kind === 'move') { moveBy(p.x - doing.last.x, p.y - doing.last.y); doing.last = p; return; }
    const at = squareOf(p);
    if (doing.kind === 'aim') { o.aim?.(at); return; }
    if (doing.kind === 'press') {
      // A stroke begins on the next square, or after a small slide inside a large one.
      if (at === doing.at && Math.hypot(e.clientX - doing.from.x, e.clientY - doing.from.y) < 10) return;
      o.remember();
      doing = { kind: 'draw', last: doing.at, on: !doing.off };
      put(doing.last, doing.on);
    }
    if (at < 0 || at === doing.last) return;
    for (const i of squaresBetween(doing.last, at, o.size())) put(i, doing.on);
    doing.last = at;
  });
  /** @param {PointerEvent} e */
  const lift = (e) => {
    if (!fingers.delete(e.pointerId)) return;
    if (doing?.kind === 'aim') {
      const at = e.type === 'pointerup' ? squareOf(placeOf(e)) : -1;
      o.aim?.(-1);
      if (at >= 0) o.stamp?.(at);
      doing = null;
      return;
    }
    if (doing?.kind === 'press' && e.type === 'pointerup') { // a tap
      const on = !doing.off && !o.alive(doing.at);
      if (on || o.alive(doing.at)) o.remember();
      put(doing.at, on);
    }
    const [left] = fingers.values();
    doing = doing?.kind === 'pinch' && left ? { kind: 'move', last: left } : null; // the finger that stays goes on moving
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('pointerleave', () => { if (tool === 'piece' && !fingers.size) o.aim?.(-1); });
  canvas.addEventListener('contextmenu', (e) => { if (o.open()) e.preventDefault(); });
  canvas.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !e.metaKey || o.size() <= 8) return;
    e.preventDefault();
    zoomBy(Math.exp(-e.deltaY / 300), placeOf(e));
  }, { passive: false });

  return {
    view, zoomBy,
    get tool() { return tool; },
    /** @param {Tool} next */
    take(next) { tool = next; canvas.dataset.tool = next; },
    get most() { return most(); },
    fit() { view.zoom = 1; view.x = view.y = 0; o.redraw(); },
    /** The square under a point of the screen, or -1. @param {{ clientX: number, clientY: number }} e */
    squareAt: (e) => squareOf(placeOf(e)),
    /** Brings a square into view, for the keyboard. @param {number} i */
    reveal(i) {
      const n = o.size(), across = n / view.zoom, x = i % n, y = Math.floor(i / n);
      if (x < view.x) view.x = x; if (y < view.y) view.y = y;
      if (x + 1 > view.x + across) view.x = x + 1 - across; if (y + 1 > view.y + across) view.y = y + 1 - across;
      keepIn();
    },
  };
}

const SVG = 'http://www.w3.org/2000/svg';
const ICONS = {
  pencil: ['M4 20 L5 15 L16 4 L20 8 L9 19 Z', 'M14 6 L18 10'], eraser: ['M9 19 L3 13 L13 3 L21 11 L13 19 Z', 'M8 8 L16 16 M9 19 H21'],
  undo: ['M9 4 L3 10 L9 16 M4 10 H14 A5 5 0 0 1 14 20 H9'], move: ['M12 3 V21 M3 12 H21 M9 6 L12 3 L15 6 M9 18 L12 21 L15 18 M6 9 L3 12 L6 15 M18 9 L21 12 L18 15'],
  out: ['M5 12 H19'], fit: ['M4 4 H20 V20 H4 Z'], in: ['M5 12 H19 M12 5 V19'], turn: ['M19 12 A7 7 0 1 1 15 5.7 M12 3 L16 6 L13 10'],
};
/** @param {keyof typeof ICONS} name @param {string} label @param {() => void} press @param {boolean} [words] show the label */
export function toolButton(name, label, press, words = false) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'bt-tool'; b.dataset.tool = name; b.dataset.tip = label;
  const picture = document.createElementNS(SVG, 'svg');
  picture.setAttribute('viewBox', '0 0 24 24'); picture.setAttribute('aria-hidden', 'true'); picture.setAttribute('focusable', 'false');
  for (const d of ICONS[name]) picture.appendChild(document.createElementNS(SVG, 'path')).setAttribute('d', d);
  b.append(picture);
  b.setAttribute('aria-label', label);
  if (words) b.append(Object.assign(document.createElement('span'), { textContent: label }));
  b.addEventListener('click', press);
  return b;
}
/**
 * The row of tools under a board: pencil, eraser and undo; on a larger board also move and zoom.
 * A chosen piece is the tool 'piece', which has no button here. @param {{ t: Say, take: (tool: Tool) => void, undo: () => void, zoom?: ((times: number) => void) | null, fit?: () => void }} o
 */
export function toolRow({ t, take, undo, zoom = null, fit = () => {} }) {
  const row = document.createElement('div');
  row.className = 'bt-row';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', t('Drawing tools'));
  /** @type {[Tool, HTMLButtonElement][]} */
  const hands = [];
  const pick = (/** @type {Tool} */ tool) => { take(tool); for (const [name, b] of hands) b.setAttribute('aria-pressed', String(name === tool)); };
  hands.push(['pencil', toolButton('pencil', t('Pencil'), () => pick('pencil'), true)], ['eraser', toolButton('eraser', t('Eraser'), () => pick('eraser'), true)]);
  const move = toolButton('move', t('Move the board'), () => pick('move'));
  hands.push(['move', move]);
  const zooms = [move, toolButton('out', t('Zoom out'), () => zoom?.(1 / 1.5)), toolButton('fit', t('Fit board'), fit), toolButton('in', t('Zoom in'), () => zoom?.(1.5))];
  row.append(hands[0][1], hands[1][1], toolButton('undo', t('Undo'), undo, true), ...zooms);
  /** A small board needs no zoom. @param {boolean} on */
  const large = (on) => { for (const b of zooms) b.hidden = !on; row.classList.toggle('is-large', on); if (!on && move.getAttribute('aria-pressed') === 'true') pick('pencil'); };
  /** A board that only scrolls inside its window can be moved, too. @param {boolean} on */
  const movable = (on) => { move.hidden = !on; pick(on ? 'move' : 'pencil'); };
  pick('pencil'); large(!!zoom);
  return { el: row, pick, large, movable };
}

/**
 * Dragging across a board made of buttons (.square or .cell with a number in data-i): the pencil draws, the eraser
 * clears. A click with the mouse or a key stays the button's own, except with the eraser. A finger's tap is settled as it
 * lifts, because not every browser sends a click after an earlier drag.
 * @param {HTMLElement} board
 * @param {{ tool: () => Tool, size: number, alive: (i: number) => boolean, put: (i: number, on: boolean) => void, remember: () => void }} o
 */
export function paintButtons(board, { tool, size, alive, put, remember }) {
  /** @type {{ id: number, last: number, on: boolean, moved: boolean } | null} */
  let stroke = null;
  let painted = false;
  const under = (/** @type {PointerEvent} */ e) => {
    const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-i]');
    return b instanceof HTMLElement && board.contains(b) ? Number(b.dataset.i) : -1;
  };
  board.addEventListener('pointerdown', (e) => {
    painted = false;
    if (stroke) { stroke = null; painted = true; return; } // a second finger: no drawing
    if (e.button || tool() === 'move') return;
    const i = under(e);
    if (i >= 0) stroke = { id: e.pointerId, last: i, on: tool() === 'pencil', moved: false };
  });
  board.addEventListener('pointermove', (e) => {
    if (!stroke || stroke.id !== e.pointerId) return;
    const i = under(e);
    if (i < 0 || i === stroke.last) return;
    if (!stroke.moved) { stroke.moved = true; remember(); if (alive(stroke.last) !== stroke.on) put(stroke.last, stroke.on); }
    for (const k of squaresBetween(stroke.last, i, size)) if (alive(k) !== stroke.on) put(k, stroke.on);
    stroke.last = i;
  });
  const lift = () => { if (stroke?.moved) painted = true; stroke = null; };
  addEventListener('pointerup', (e) => {
    const tap = stroke && !stroke.moved && stroke.id === e.pointerId && e.pointerType !== 'mouse' ? stroke : null;
    lift();
    if (!tap) return;
    painted = true; // a click that still comes has nothing left to do
    const on = tap.on && !alive(tap.last);
    if (alive(tap.last) !== on) { remember(); put(tap.last, on); }
  });
  board.addEventListener('pointercancel', lift);
  board.addEventListener('click', (e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest('[data-i]');
    if (e.detail && painted) { painted = false; e.stopImmediatePropagation(); e.preventDefault(); return; }
    if (!(b instanceof HTMLElement)) return;
    remember();
    if (tool() !== 'eraser') return;
    e.stopImmediatePropagation();
    if (alive(Number(b.dataset.i))) put(Number(b.dataset.i), false);
  }, true);
}

/** A little picture of a piece. @param {readonly string[]} rows @param {number} [cell] @param {string} [ink] */
export function pieceArt(rows, cell = 8, ink = '#FFFFFF') {
  const c = document.createElement('canvas');
  c.width = Math.max(...rows.map((r) => r.length)) * cell; c.height = rows.length * cell; c.setAttribute('aria-hidden', 'true');
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
  g.fillStyle = ink;
  rows.forEach((r, y) => [...r].forEach((v, x) => { if (v === '#') g.fillRect(x * cell + 0.5, y * cell + 0.5, cell - 1, cell - 1); }));
  return c;
}
/**
 * Lets a button's piece be dragged onto a board. A tap or a key press still works as the button's own click.
 * @param {HTMLElement} button
 * @param {{ rows: () => readonly string[], square: () => number, over: (e: { clientX: number, clientY: number }) => number, show: (at: number) => void, drop: (at: number) => void, ink?: () => string }} o
 *   square: how wide one square of the board is on the screen; over: the board's square under a point, or -1; show: marks where the piece would land (-1: nowhere)
 */
export function carryPiece(button, { rows, square, over, show, drop, ink = () => '#FFFFFF' }) {
  /** @type {{ id: number, x: number, y: number, art: HTMLCanvasElement | null, at: number, lift: number } | null} */
  let held = null;
  let carried = false, scroll = 0, last = { clientX: 0, clientY: 0 };
  button.classList.add('bt-piece');
  // The piece rides above the finger, so the finger does not hide where it will land.
  const place = () => {
    if (!held?.art) return;
    held.art.style.transform = `translate(${last.clientX}px, ${last.clientY - held.lift}px) translate(-50%, -50%)`;
    const shape = rows(), half = square() / 2; // the middle of an even side lies between two squares
    held.at = over({ clientX: last.clientX + (Math.max(...shape.map((r) => r.length)) % 2 ? 0 : half), clientY: last.clientY - held.lift + (shape.length % 2 ? 0 : half) });
    show(held.at);
  };
  const stop = () => {
    cancelAnimationFrame(scroll); scroll = 0;
    held?.art?.remove();
    held = null;
    show(-1);
    removeEventListener('keydown', leave, true);
  };
  const leave = (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Escape') { e.stopPropagation(); stop(); } };
  // Near the top or the bottom of the screen the page moves along, so a board further away can be reached.
  const roll = () => {
    if (!held?.art) return;
    const y = last.clientY, by = y < 110 ? -9 : y > innerHeight - 90 ? 9 : 0;
    if (by && held.at < 0) { scrollBy(0, by); place(); }
    scroll = requestAnimationFrame(roll);
  };
  button.addEventListener('pointerdown', (e) => {
    if (e.button || held) return;
    carried = false;
    held = { id: e.pointerId, x: e.clientX, y: e.clientY, art: null, at: -1, lift: e.pointerType === 'mouse' ? 0 : 46 };
  });
  button.addEventListener('pointermove', (e) => {
    if (!held || held.id !== e.pointerId) return;
    last = { clientX: e.clientX, clientY: e.clientY };
    if (!held.art) {
      if (Math.hypot(e.clientX - held.x, e.clientY - held.y) < 8) return;
      button.setPointerCapture(e.pointerId);
      const cell = Math.max(5, square());
      held.art = pieceArt(rows(), Math.round(cell), ink());
      held.art.className = 'bt-held';
      document.body.append(held.art);
      addEventListener('keydown', leave, true);
      carried = true;
      scroll = requestAnimationFrame(roll);
    }
    place();
  });
  button.addEventListener('pointerup', (e) => {
    if (!held || held.id !== e.pointerId) return;
    const { at, art } = held;
    stop();
    if (art && at >= 0) drop(at);
  });
  button.addEventListener('pointercancel', () => { if (held) stop(); });
  button.addEventListener('click', (e) => { if (carried) { carried = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  button.addEventListener('dragstart', (e) => e.preventDefault());
}
