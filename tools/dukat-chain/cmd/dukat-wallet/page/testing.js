// The board of the testing grounds: how it lives, and how shapes go on it. No page and no storage, so a test can run it.
export const WIDEST = 64; // squares a preset can be wide and high
export const MOST = 24; // presets one browser keeps

/** One generation on a board without edges. */
export function step(cells, n) {
  const next = new Uint8Array(cells.length);
  for (let y = 0; y < n; y++) {
    const up = ((y + n - 1) % n) * n, here = y * n, down = ((y + 1) % n) * n;
    for (let x = 0; x < n; x++) {
      const l = (x + n - 1) % n, r = (x + 1) % n;
      const near = cells[up + l] + cells[up + x] + cells[up + r] + cells[here + l] + cells[here + r] + cells[down + l] + cells[down + x] + cells[down + r];
      next[here + x] = near === 3 || (near === 2 && cells[here + x]) ? 1 : 0;
    }
  }
  return next;
}

/** A quarter turn to the right. */
export const turned = (rows) => Array.from(rows[0], (_, x) => rows.map((r) => r[x]).reverse().join(''));

/** The squares a shape covers when its middle is at x, y. */
export function covered(rows, x, y, n) {
  const left = x - (rows[0].length >> 1), top = y - (rows.length >> 1);
  return rows.flatMap((r, dy) => [...r].flatMap((c, dx) => (c === '#' ? [((top + dy + n) % n) * n + ((left + dx + n) % n)] : [])));
}

/** A drawing without the empty rows and columns around it, or null when nothing is alive. */
export function trimmed(cells, n) {
  const lives = [...cells.keys()].filter((i) => cells[i]);
  if (!lives.length) return null;
  const xs = lives.map((i) => i % n), ys = lives.map((i) => Math.floor(i / n));
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return Array.from({ length: bottom - top + 1 }, (_, y) => Array.from({ length: right - left + 1 }, (_, x) => (cells[(top + y) * n + left + x] ? '#' : '.')).join(''));
}

/** The same drawing on a board of another size, in the middle. */
export function moved(cells, from, to) {
  const next = new Uint8Array(to * to), by = (to - from) / 2;
  cells.forEach((c, i) => {
    const x = (i % from) + by, y = Math.floor(i / from) + by;
    if (c && x >= 0 && y >= 0 && x < to && y < to) next[y * to + x] = 1;
  });
  return next;
}

/** The presets in a stored text, without anything that is none. */
export function presetsIn(text) {
  try {
    const list = JSON.parse(text ?? '[]');
    const good = (p) => typeof p?.name === 'string' && Array.isArray(p.rows) && p.rows.length > 0 && p.rows.length <= WIDEST && p.rows.every((r) => typeof r === 'string' && r.length === p.rows[0].length && r.length <= WIDEST && /^[.#]+$/.test(r));
    return Array.isArray(list) ? list.filter(good).slice(0, MOST) : [];
  } catch {
    return [];
  }
}
