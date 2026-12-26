// One of the player's own grown worlds as a mosaic on the market square. Looks only: it changes no rule, no number and
// nothing on the chain. The city keeps the stones themselves, so the mosaic is there without the chain as well.

import { luck } from './blocks.js';

export const ACROSS = 26, FULL = 0.45; // stones along a side, and how much of the square may be coloured at most
/** Cream ground, the owner's squares, Pip's, and those of the people who grew the world. */
export const STONES = ['#E6DAC0', '#2C5C9E', '#C98A1B', '#B23A2E'];
const kind = (digit) => (digit === '0' ? 0 : digit === '4' ? 2 : digit === '5' ? 3 : 1);

/** The window of a small board with the most life in it. */
function window(board, side) {
  let best = [0, 0], most = -1;
  for (let y = 0; y <= side - ACROSS; y++) for (let x = 0; x <= side - ACROSS; x++) {
    let n = 0; for (let v = 0; v < ACROSS; v++) for (let u = 0; u < ACROSS; u++) if (board[(y + v) * side + x + u]) n++;
    if (n > most) { most = n; best = [x, y]; }
  }
  return Array.from({ length: ACROSS ** 2 }, (_, i) => board[(best[1] + Math.floor(i / ACROSS)) * side + best[0] + i % ACROSS]);
}
/** A wide board, seen from far away: each stone stands for a field, and the liveliest fields get a colour. */
function fields(side, live) {
  const sums = Array.from({ length: ACROSS ** 2 }, () => [0, 0, 0, 0]);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) { const [who, much] = live(y * side + x); if (who) sums[Math.floor(y * ACROSS / side) * ACROSS + Math.floor(x * ACROSS / side)][who] += much; }
  const all = sums.map((s) => s[1] + s[2] + s[3]), order = [...all].sort((a, b) => b - a), least = Math.max(1, order[Math.floor(ACROSS ** 2 * FULL)] + 1);
  return sums.map((s, i) => (all[i] < least ? 0 : s.indexOf(Math.max(...s.slice(1)), 1)));
}
/** The stones for a world as GET /api/world gives it, `points` already as bytes. Null if there is nothing to lay. */
export function tilesOf({ side, now, points }) {
  let out = null;
  if (points) { const n = Math.sqrt(points.length); if (Number.isInteger(n) && n >= ACROSS) out = fields(n, (i) => [points[i] ? 1 : 0, points[i]]); }
  else if (typeof now === 'string' && side >= ACROSS && now.length === side * side && /^[0-5]+$/.test(now)) { const board = Array.from(now, kind); out = side <= 32 ? window(board, side) : fields(side, (i) => [board[i], 1]); }
  return out?.some(Boolean) ? out.join('') : null;
}
/** A mosaic to try without a wallet: a small garden that grew by the rules of the Game of Life. */
export function sample() {
  const side = 32, fold = (v) => Math.min(v, side - 1 - v); // the same on all four sides
  let now = Array.from({ length: side * side }, (_, i) => luck(fold(i % side), fold(Math.floor(i / side)), 1) < 0.4);
  for (let turn = 0; turn < 8; turn++) now = now.map((on, i) => { let n = 0; for (const y of [-1, 0, 1]) for (const x of [-1, 0, 1]) if ((x || y) && now[((Math.floor(i / side) + y + side) % side) * side + (i + x + side) % side]) n++; return n === 3 || (on && n === 2); });
  return window(now.map((on, i) => { const far = Math.hypot(i % side - 15.5, Math.floor(i / side) - 15.5); return on ? (far < 5 ? 2 : far < 11 ? 1 : 3) : 0; }), side).join('');
}
/** If what a saved city says about its mosaic can be used. */
export const tiled = (m) => m === undefined || Boolean(m && typeof m.id === 'string' && /^[0-9a-zA-Z-]{1,80}$/.test(m.id) && Number.isInteger(m.side) && m.side > 0 && typeof m.tiles === 'string' && m.tiles.length === ACROSS ** 2 && /^[0-3]+$/.test(m.tiles));
/** A short name of a mosaic, for what is drawn once and kept. */
export const mark = (m) => { let h = 0x811C9DC5; for (const c of m?.tiles || '') h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0; return m ? h.toString(36) : ''; };
/** A flat picture of it, for the choice. */
export function preview(canvas, tiles) {
  const g = canvas.getContext('2d'), s = canvas.width / ACROSS;
  g.fillStyle = '#B9AB8D'; g.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < tiles.length; i++) { g.fillStyle = STONES[tiles[i]]; g.fillRect((i % ACROSS) * s + 0.5, Math.floor(i / ACROSS) * s + 0.5, s - 1, s - 1); }
}
