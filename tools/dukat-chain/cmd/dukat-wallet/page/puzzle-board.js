// The board of 144 buttons and the small picture that both pages of puzzles share (puzzle-room.js, day-puzzle.js).
import { el } from './parts.js';
import { SIDE } from './puzzles.js';

/** Draws a shape as big as fits. */
export function draw(canvas, places) {
  const p = canvas.getContext('2d'), side = canvas.width;
  p.fillStyle = '#10234a'; p.fillRect(0, 0, side, side);
  if (!places?.length) return;
  const xs = places.map((i) => i % SIDE), ys = places.map((i) => Math.floor(i / SIDE)), x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x + 1, h = Math.max(...ys) - y + 1;
  const q = Math.floor(side / (Math.max(w, h) + 2)), left = (side - w * q) / 2, top = (side - h * q) / 2;
  p.fillStyle = '#5CE6F2';
  for (const i of places) p.fillRect(left + (i % SIDE - x) * q + 1, top + (Math.floor(i / SIDE) - y) * q + 1, q - 2, q - 2);
}

const STEPS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** A board of 144 buttons. One of them is in the order of the Tab key, and the arrows move from there. */
export function board(host, press) {
  const all = Array.from({ length: SIDE * SIDE }, (_, i) => {
    const b = el('button', { type: 'button', tabIndex: i ? -1 : 0 });
    b.addEventListener('click', () => { all.forEach((o) => { o.tabIndex = -1; }); b.tabIndex = 0; press(i); });
    b.addEventListener('keydown', (e) => {
      const to = STEPS[e.key]; if (!to) return;
      e.preventDefault();
      const x = i % SIDE + to[0], y = Math.floor(i / SIDE) + to[1];
      if (Math.min(x, y) < 0 || Math.max(x, y) >= SIDE) return;
      b.tabIndex = -1; all[y * SIDE + x].tabIndex = 0; all[y * SIDE + x].focus();
    });
    return b;
  });
  host.append(...all);
  return (lives, marks = [], mark = '') => all.forEach((b, i) => {
    const alive = lives.includes(i), marked = marks.includes(i);
    b.className = marked ? mark : alive ? 'lives' : '';
    b.setAttribute('aria-label', `Row ${Math.floor(i / SIDE) + 1}, column ${i % SIDE + 1}${marked ? (mark === 'taken' ? ', taken away' : ', yours') : alive ? ', alive' : ''}`);
    b.setAttribute('aria-pressed', String(marked || alive));
  });
}
