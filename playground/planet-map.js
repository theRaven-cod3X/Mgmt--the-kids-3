// The planet that a finished shared world opens: its last board is one land of 256 squares, and everything around it,
// 16,384 squares each way, grows from a seed made of that board. The same board always gives the same planet.
//
// The ground follows the rules of the big world on the practice chain (tools/dukat-chain/realm/land.go, in its first
// age), so both look alike. It is only a map here: nothing is kept, nothing is sent, and it has no part in any coins.
// Nobody stores a planet. Each piece of the map is worked out when it is looked at.
//
// The desktop app's world maker shows planets with it too, from any seed. Copied as it is into playground/ and
// apps/dukat/src/lib/ (scripts/shared-world.mjs).

export const PLANET = 16384, LAND = 256;
const LANDS = PLANET / LAND;
/** How far apart the squares of a map lie: the whole planet first, and at last the land itself. */
export const ZOOMS = Object.freeze([64, 16, 4, 1]);
export const VIEW = 256; // so many points a map has each way

/** Heights below this are under water. */
export const WATER = 74;
const DEEP = 0, SEA = 1, SAND = 2, GRASS = 3, FOREST = 4, SWAMP = 5, ROCK = 6, SNOW = 7;
const COLOURS = [[24, 52, 98], [45, 104, 158], [232, 213, 158], [124, 172, 88], [58, 116, 66], [92, 122, 92], [139, 131, 119], [240, 243, 245]];

// ---------- chance, the same everywhere (splitmix64 over FNV-1a) ----------
const wrap = (/** @type {bigint} */ n) => BigInt.asUintN(64, n);
/** @param {bigint} z */
export const mix = (z) => { z = wrap((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n); z = wrap((z ^ (z >> 27n)) * 0x94d049bb133111ebn); return z ^ (z >> 31n); };
/** @param {string} text */
export function chanceOf(text) {
  let h = 0xcbf29ce484222325n;
  for (const b of new TextEncoder().encode(text)) h = wrap((h ^ BigInt(b)) * 0x100000001b3n);
  return h;
}
const across = (/** @type {number} */ x) => wrap(BigInt(x >>> 0) * 0x9e3779b97f4a7c15n);
const down = (/** @type {number} */ y) => mix(BigInt(y >>> 0) + 0x2545f4914f6cdd1dn);

// ---------- the ground: small Games of Life on top of each other ----------
const WARM = 16, MARGIN = WARM + 1, USUAL = 34;
const whole = Math.trunc;

/** How often the squares of a small world were alive, blurred. @param {bigint} chance @param {number} x0 @param {number} y0 @param {number} w @param {number} h */
function heat(chance, x0, y0, w, h) {
  const n = w + 2 * MARGIN, m = h + 2 * MARGIN, sum = new Uint8Array(n * m);
  let now = new Uint8Array(n * m), next = new Uint8Array(n * m);
  const columns = Array.from({ length: n }, (_, x) => wrap(chance + across(x0 - MARGIN + x)));
  for (let y = 0; y < m; y++) {
    const row = down(y0 - MARGIN + y);
    for (let x = 0; x < n; x++) if (Number(mix(columns[x] ^ row) & 7n) < 3) now[y * n + x] = 1;
  }
  const around = new Uint8Array(n * m);
  for (let t = 0; t < WARM; t++) {
    around.fill(0);
    for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) {
      if (!now[y * n + x]) continue;
      sum[y * n + x]++;
      for (let v = Math.max(0, y - 1); v <= Math.min(m - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(n - 1, x + 1); u++) around[v * n + u]++;
    }
    for (let i = 0; i < now.length; i++) next[i] = around[i] === 3 || (now[i] && around[i] === 4) ? 1 : 0; // each counts itself too
    [now, next] = [next, now];
  }
  const out = new Uint16Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let all = 0;
    for (let v = 0; v < 3; v++) for (let u = 0; u < 3; u++) all += sum[(y + MARGIN - 1 + v) * n + x + MARGIN - 1 + u];
    out[y * w + x] = all;
  }
  return out;
}

/** Adds up small worlds of several sizes. It stops after each, so that a page can breathe. @param {string} seed @param {string} about
 * @param {number} from @param {number} to @param {number} x0 @param {number} y0 @param {number} n @param {number} step @returns {Generator<void, Float64Array>} */
function* blend(seed, about, from, to, x0, y0, n, step) {
  const out = new Float64Array(n * n);
  let weight = 65536, all = 0;
  for (let shift = from; shift >= to; shift--, weight = whole(weight * 3 / 4)) {
    all += weight;
    const size = 2 ** shift;
    if (size < step) { const plain = whole(USUAL * weight); for (let i = 0; i < out.length; i++) out[i] += plain; continue; }
    const cx = Math.floor(x0 / size), cy = Math.floor(y0 / size), wide = Math.floor((x0 + (n - 1) * step) / size) - cx + 2, high = Math.floor((y0 + (n - 1) * step) / size) - cy + 2;
    const warm = heat(chanceOf(`${seed}\0${about}${String.fromCharCode(97 + shift)}`), cx, cy, wide, high);
    const ease = (/** @type {number} */ t) => Math.floor(t * t * (3 * size - 2 * t) * 256 / size ** 3);
    const places = Array.from({ length: n }, (_, k) => { const gx = x0 + k * step; return [Math.floor(gx / size) - cx, ease(gx % size)]; });
    for (let y = 0; y < n; y++) {
      const gy = y0 + y * step, top = (Math.floor(gy / size) - cy) * wide, ty = ease(gy % size);
      for (let x = 0; x < n; x++) {
        const at = top + places[x][0], tx = places[x][1];
        const a = warm[at] * (256 - tx) + warm[at + 1] * tx, b = warm[at + wide] * (256 - tx) + warm[at + wide + 1] * tx;
        out[y * n + x] += Math.floor(Math.floor((a * (256 - ty) + b * ty) / 256) * weight / 256);
      }
    }
    yield;
  }
  const share = Math.floor(all / 256);
  for (let i = 0; i < out.length; i++) out[i] = Math.floor(out[i] / share);
  return out;
}

// ---------- continents and oceans ----------
const WIDE = 1500, DEEPEST = 230, LOWEST = 5400, HIGHEST = 12600;
/** The middles of the continents. @param {string} seed @returns {[number, number][]} */
export function continents(seed) {
  let dice = mix(chanceOf(`${seed}\0continents`) ^ down(0));
  const next = (/** @type {number} */ n) => { dice = wrap(dice + 0x9e3779b97f4a7c15n); return Number(mix(dice) % BigInt(n)); };
  const many = 3 + next(6);
  return Array.from({ length: many }, () => { const x = PLANET / 8 + next(PLANET * 3 / 4); return [x, PLANET / 8 + next(PLANET * 3 / 4)]; });
}

/**
 * A square piece of a planet: n by n points that lie `step` apart. Call next() until it is done.
 * @param {string} seed @param {number} x0 @param {number} y0 @param {number} n @param {number} step
 * @returns {Generator<void, { tiles: Uint8Array, heights: Uint8Array }>}
 */
export function* look(seed, x0, y0, n, step) {
  const high = yield* blend(seed, 'height', 11, 2, x0, y0, n, step), rain = yield* blend(seed, 'rain', 9, 3, x0, y0, n, step), coast = yield* blend(seed, 'coast', 11, 7, x0, y0, n, step);
  const middles = continents(seed), tiles = new Uint8Array(n * n), heights = new Uint8Array(n * n);
  for (let i = 0; i < tiles.length; i++) {
    const x = x0 + (i % n) * step, y = y0 + Math.floor(i / n) * step, dx = (x >> 6) - 128, dy = (y >> 6) - 128;
    let first = Infinity, second = Infinity;
    for (const [mx, my] of middles) { const far = (x - mx) ** 2 + (y - my) ** 2; if (far < first) { second = first; first = far; } else if (far < second) second = far; }
    const gap = Math.floor(Math.sqrt(second)) - Math.floor(Math.sqrt(first)) + whole((coast[i] - USUAL * 256) / 4);
    let h = whole((high[i] - LOWEST) * 256 / (HIGHEST - LOWEST)) - Math.floor((dx ** 4 + dy ** 4) * 220 / 2 ** 28);
    if (gap < WIDE) h -= Math.floor(DEEPEST * (WIDE - Math.max(0, gap)) / WIDE); // the oceans between the continents
    h = Math.max(0, Math.min(255, h));
    heights[i] = h;
    tiles[i] = h < WATER - 34 ? DEEP : h < WATER ? SEA : h >= 214 ? SNOW : h >= 190 ? ROCK : h < WATER + 7 ? SAND : h < WATER + 26 && rain[i] > 10200 ? SWAMP : rain[i] > 8900 ? FOREST : GRASS;
  }
  return { tiles, heights };
}

// ---------- the planet of a board ----------
/** How far apart the two nearest continents of a planet lie. @param {string} seed */
export function apart(seed) {
  const all = continents(seed);
  let least = Infinity;
  all.forEach(([x, y], i) => { for (const [u, v] of all.slice(i + 1)) least = Math.min(least, Math.hypot(x - u, y - v)); });
  return least;
}

/** The seed of a finished board's planet. Of sixty-four that the board gives it is the one whose continents lie furthest apart, so that oceans split the
 * planet. @param {Uint8Array} board one byte a square, 0 where nothing lives @returns {string} */
export function planetOf(board) {
  let text = 0xcbf29ce484222325n; // the pattern of life counts, and not whose squares they are
  for (let i = 0; i < board.length; i += 32) { let word = 0; for (let k = 0; k < 32; k++) if (board[i + k]) word |= 1 << k; text = wrap((text ^ BigInt(word >>> 0)) * 0x100000001b3n); }
  const about = mix(text).toString(16).padStart(16, '0');
  let best = '', most = -1;
  for (let k = 0; k < 64; k++) {
    const seed = `${about}-${k}`;
    if (continents(seed).length < 6) continue;
    const least = apart(seed);
    if (least > most) { most = least; best = seed; }
  }
  return best || `${about}-0`;
}

/** Where the finished board lies: on dry ground, as near to the middle as can be. @param {Uint8Array} tiles the map of the whole planet @returns {{ x: number, y: number }} its corner */
export function firstLand(tiles) {
  const each = VIEW / LANDS;
  let best = { x: PLANET / 2, y: PLANET / 2 }, least = Infinity;
  for (let y = 0; y < LANDS; y++) for (let x = 0; x < LANDS; x++) {
    let dry = 0;
    for (let k = 0; k < each * each; k++) if (tiles[(y * each + Math.floor(k / each)) * VIEW + x * each + k % each] > SAND) dry++;
    const far = Math.hypot(x + 0.5 - LANDS / 2, y + 0.5 - LANDS / 2) + (each * each - dry) * 4;
    if (far < least) { least = far; best = { x: x * LAND, y: y * LAND }; }
  }
  return best;
}

/** Paints a piece of a map. @param {{ tiles: Uint8Array, heights: Uint8Array }} piece @returns {ImageData} */
export function painted({ tiles, heights }) {
  const n = Math.sqrt(tiles.length), dots = new ImageData(n, n);
  tiles.forEach((tile, i) => {
    const light = tile <= SEA ? 0.78 + heights[i] / 420 : 0.9 + ((heights[i] >> 2) % 5) * 0.035;
    dots.data.set([COLOURS[tile][0] * light, COLOURS[tile][1] * light, COLOURS[tile][2] * light, 255], i * 4);
  });
  return dots;
}

// ---------- the map on the page ----------
/**
 * What a map shows: its corner on the planet, how far its points lie apart, and the ground.
 * @typedef {{ seed: string, x: number, y: number, step: number, tiles: Uint8Array, heights: Uint8Array }} Shown
 */
/**
 * The map of a planet, of a finished board or of any seed. A tap comes closer, down to single squares. With a board, and
 * where there is no wish for less motion, it begins on that board and moves out until the whole planet is in view.
 * `cover` is the board's own ground, drawn over the planet's where the board lies.
 * @param {{ t: (text: string, values?: Record<string, string | number>) => string, board?: Uint8Array, cover?: CanvasImageSource, seed?: string, ink?: (cell: number) => string, calm: boolean, label: string, button: (sign: string, press: () => void) => HTMLButtonElement, onShow?: (shown: Shown) => void }} options
 * @returns {{ el: HTMLElement, stop: () => void }}
 */
export function planetView({ t, board = new Uint8Array(0), cover, seed = planetOf(board), ink = () => '', calm, label, button, onShow = () => {} }) {
  const canvas = document.createElement('canvas'), pen = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d')), side = VIEW * 3;
  const last = ZOOMS.length - 1;
  /** @type {Map<string, { c: HTMLCanvasElement, tiles: Uint8Array, heights: Uint8Array }>} the pieces worked out so far */
  const pieces = new Map();
  let land = { x: PLANET / 2, y: PLANET / 2 }, level = 0, corner = { x: 0, y: 0 }, turn = 0, clock = 0, asked = 0;
  canvas.width = canvas.height = side;
  canvas.className = 'sw-board sw-map';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', label);

  /** Works out a piece, a little at a time, so that the page never stands still. @param {number} step @param {number} x @param {number} y @param {(known: { c: HTMLCanvasElement, tiles: Uint8Array, heights: Uint8Array }) => void} then */
  function piece(step, x, y, then) {
    const key = [step, x, y].join(), known = pieces.get(key), mine = ++asked;
    if (known) { then(known); return; }
    const work = look(seed, x, y, VIEW, step);
    const on = () => {
      if (mine !== asked) return;
      const now = work.next();
      if (!now.done) { clock = window.setTimeout(on, 0); return; }
      if (step === ZOOMS[0]) land = firstLand(now.value.tiles);
      const c = document.createElement('canvas');
      c.width = c.height = VIEW;
      /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')).putImageData(painted(now.value), 0, 0);
      const made = { c, ...now.value };
      pieces.set(key, made);
      then(made);
    };
    on();
  }
  /** Shows the map so close, around a place. @param {number} to @param {number} x @param {number} y @param {() => void} [then] */
  function show(to, x, y, then) {
    const step = ZOOMS[to], wide = VIEW * step, fit = (/** @type {number} */ v) => Math.max(0, Math.min(PLANET - wide, Math.floor((v - wide / 2) / step) * step));
    const at = { x: fit(x), y: fit(y) };
    piece(step, at.x, at.y, ({ c, tiles, heights }) => {
      level = to; corner = at;
      const px = side / wide; // of one square of the planet
      pen.imageSmoothingEnabled = false;
      pen.drawImage(c, 0, 0, side, side);
      const left = (land.x - at.x) * px, top = (land.y - at.y) * px;
      if (cover) pen.drawImage(cover, left, top, LAND * px, LAND * px);
      if (step <= 4) for (let i = 0; i < board.length; i++) if (board[i]) { pen.fillStyle = ink(board[i]); pen.fillRect(left + (i % LAND) * px, top + Math.floor(i / LAND) * px, Math.max(1, px), Math.max(1, px)); }
      // The frame is as thick on a phone as on a large screen.
      const thin = Math.max(1, side / (canvas.clientWidth || side)), room = LAND * px + thin * 5;
      if (board.length) for (const [thick, colour] of /** @type {[number, string][]} */ ([[6, '#14173A'], [3, '#FFCC73']])) {
        pen.lineWidth = thick * thin; pen.strokeStyle = colour; pen.strokeRect(left - thin * 2.5, top - thin * 2.5, room, room);
      }
      closer.setAttribute('aria-disabled', String(level === last)); further.setAttribute('aria-disabled', String(!level)); // still there, so the focus stays on the key
      onShow({ seed, x: at.x, y: at.y, step, tiles, heights });
      then?.();
    });
  }
  const middle = () => ({ x: corner.x + VIEW * ZOOMS[level] / 2, y: corner.y + VIEW * ZOOMS[level] / 2 });
  const home = () => ({ x: land.x + LAND / 2, y: land.y + LAND / 2 });
  const halt = () => { clearTimeout(turn); turn = 0; };
  const closer = button('+', () => { halt(); const at = level ? middle() : home(); show(Math.min(last, level + 1), at.x, at.y); });
  const further = button('−', () => { halt(); const at = middle(); show(Math.max(0, level - 1), at.x, at.y); });
  canvas.addEventListener('click', (e) => {
    halt();
    const box = canvas.getBoundingClientRect(), edge = canvas.clientLeft, wide = VIEW * ZOOMS[level];
    show(Math.min(last, level + 1), corner.x + ((e.clientX - box.left - edge) / canvas.clientWidth) * wide, corner.y + ((e.clientY - box.top - edge) / canvas.clientHeight) * wide);
  });
  const frame = document.createElement('div'), row = document.createElement('div'), el = document.createElement('div'), globe = document.createElement('div');
  closer.setAttribute('aria-label', t('Zoom in')); further.setAttribute('aria-label', t('Zoom out'));
  frame.className = 'sw-frame'; row.className = 'sw-near'; el.className = 'sw-desk'; globe.className = 'sw-globe';
  row.append(further, closer); globe.append(canvas, row); frame.append(globe); el.append(frame);
  // The whole planet comes first, because it says where the land lies.
  piece(ZOOMS[0], 0, 0, () => {
    const out = (/** @type {number} */ to) => show(to, home().x, home().y, () => { if (to) turn = window.setTimeout(() => out(to - 1), to === last ? 1600 : 900); });
    out(calm || !board.length ? 0 : last);
  });
  return { el, stop: () => { halt(); clearTimeout(clock); asked++; } };
}
