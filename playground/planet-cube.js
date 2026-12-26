// A planet from far away: a cube with round edges and ocean all around. In front is one planet, and on the four sides
// around it lie its real neighbours. An empty place and the back show only the sea. Six planets would fit on a cube, but
// on the map (planet-atlas.js) a planet has four neighbours, so the back never shows one.
//
// It is drawn point by point, without WebGL, so that it looks the same on every computer.
import { SIDES } from './planet-atlas.js';

/** A picture of a planet: `n` by `n` points, four bytes each. @typedef {{ n: number, data: Uint8ClampedArray }} Picture */

const FACE = 320, MARGIN = 26, SEA = [20, 43, 80]; // a face in points, and how much of it is sea around the planet
/** Where a side comes to the front: how far to turn right, and how far down. */
const TURNS = [[0, 1], [1, 0], [0, -1], [-1, 0]].map(([a, b]) => [a * Math.PI / 2, b * Math.PI / 2]);
const REST = [0.5, 0.42]; // so three sides can be seen

/** One side of the cube: the planet, which fades into the sea. @param {Picture | null} picture */
function face(picture) {
  const out = new Uint8Array(FACE * FACE * 3), wide = FACE - 2 * MARGIN;
  for (let y = 0; y < FACE; y++) for (let x = 0; x < FACE; x++) {
    const i = (y * FACE + x) * 3, wave = Math.sin(x * 0.21 + Math.sin(y * 0.07) * 2) * Math.sin(y * 0.19) > 0.62 ? 1.14 : 1;
    const u = x - MARGIN, v = y - MARGIN, edge = Math.min(u, v, wide - 1 - u, wide - 1 - v), k = picture ? Math.max(0, Math.min(1, edge / 9)) : 0;
    const from = picture && k ? (Math.floor(v * picture.n / wide) * picture.n + Math.floor(u * picture.n / wide)) * 4 : 0;
    for (let c = 0; c < 3; c++) out[i + c] = SEA[c] * wave * (1 - k) + (picture && k ? picture.data[from + c] * k : 0);
  }
  return out;
}
const open = face(null);

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ calm: () => boolean, onTap: (side: number | null) => void }} options `onTap` hears which neighbour was touched, by its number in SIDES, or null for the planet in front
 */
export function planetCube(canvas, { calm, onTap }) {
  const pen = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  /** @type {Uint8Array[]} front, north, east, south, west, back */
  let faces = Array.from({ length: 6 }, () => open);
  let [right, down] = REST, frame = 0, moving = false;

  /** The way from a point of the screen into the cube. @param {number} x @param {number} y */
  function hit(x, y) {
    const ca = Math.cos(right), sa = Math.sin(right), cb = Math.cos(down), sb = Math.sin(down);
    // The screen looks along z. Turned back, that is this way through the cube:
    const dx = -sa * cb, dy = sb, dz = ca * cb;
    const y1 = y * cb - 2 * sb, z1 = -y * sb - 2 * cb; // the point two steps in front of the cube
    let px = x * ca - z1 * sa, py = y1, pz = x * sa + z1 * ca;
    for (let i = 0; i < 26; i++) {
      const x2 = px * px, y2 = py * py, z2 = pz * pz, x6 = x2 * x2 * x2, y6 = y2 * y2 * y2, z6 = z2 * z2 * z2, far = x6 * x2 + y6 * y2 + z6 * z2 - 1;
      if (far < 0.004) return [px, py, pz];
      const slope = 8 * (x6 * px * dx + y6 * py * dy + z6 * pz * dz);
      if (slope >= 0) return null; // it leads past the cube
      const step = -far / slope;
      if (step > 6) return null;
      px += dx * step; py += dy * step; pz += dz * step;
    }
    return null;
  }
  /** Which side a point of the cube is on, and where on it. @param {number[]} p */
  function side([x, y, z]) {
    const a = Math.abs(x), b = Math.abs(y), c = Math.abs(z);
    if (c >= a && c >= b) return z < 0 ? [0, x, y] : [5, -x, y];
    if (a >= b) return x > 0 ? [2, z, y] : [4, -z, y];
    return y < 0 ? [1, x, -z] : [3, x, z];
  }
  const REACH = 1.5; // from the middle of the canvas to its edge
  function draw() {
    const n = moving ? 260 : 520, image = pen.createImageData(n, n), out = image.data;
    const ca = Math.cos(right), sa = Math.sin(right), cb = Math.cos(down), sb = Math.sin(down);
    const l = [0.16, -0.55, -0.82], l1 = l[1] * cb + l[2] * sb, l2 = -l[1] * sb + l[2] * cb; // the light stays where it is while the cube turns
    const lx = l[0] * ca - l2 * sa, ly = l1, lz = l[0] * sa + l2 * ca;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const p = hit(((i + 0.5) / n * 2 - 1) * REACH, ((j + 0.5) / n * 2 - 1) * REACH);
      if (!p) continue;
      const [which, u, v] = side(p), from = faces[which];
      const at = (Math.min(FACE - 1, Math.max(0, Math.floor((v + 1) / 2 * FACE))) * FACE + Math.min(FACE - 1, Math.max(0, Math.floor((u + 1) / 2 * FACE)))) * 3;
      const nx = p[0] ** 7, ny = p[1] ** 7, nz = p[2] ** 7, light = 0.55 + 0.62 * Math.max(0, (nx * lx + ny * ly + nz * lz) / Math.hypot(nx, ny, nz)), o = (j * n + i) * 4;
      out[o] = from[at] * light; out[o + 1] = from[at + 1] * light; out[o + 2] = from[at + 2] * light; out[o + 3] = 255;
    }
    if (canvas.width !== n) canvas.width = canvas.height = n;
    pen.putImageData(image, 0, 0);
  }
  const soon = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); }); };
  const limit = (/** @type {number} */ v) => Math.max(-1.5, Math.min(1.5, v));

  /** Turns to a place in so many milliseconds. @param {number} a @param {number} b @param {number} time @returns {Promise<void>} */
  function turn(a, b, time) {
    if (calm() || document.hidden) { right = a; down = b; moving = false; soon(); return Promise.resolve(); }
    const from = [right, down], start = performance.now();
    moving = true;
    return new Promise((done) => {
      const go = () => {
        const t = Math.min(1, (performance.now() - start) / time), k = t * t * (3 - 2 * t);
        right = from[0] + (a - from[0]) * k; down = from[1] + (b - from[1]) * k;
        if (t < 1) requestAnimationFrame(go); else moving = false;
        draw();
        if (t === 1) done();
      };
      go();
    });
  }

  /** @type {{ x: number, y: number, right: number, down: number, far: number } | null} */
  let held = null;
  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', (e) => { if (e.button) return; held = { x: e.clientX, y: e.clientY, right, down, far: 0 }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!held) return;
    const x = e.clientX - held.x, y = e.clientY - held.y, k = 3 / canvas.clientWidth;
    held.far = Math.max(held.far, Math.hypot(x, y));
    if (held.far < 6) return;
    moving = true;
    right = held.right - x * k; down = limit(held.down + y * k);
    soon();
  });
  const drop = (/** @type {PointerEvent} */ e) => {
    const was = held;
    held = null; moving = false;
    if (!was) return;
    if (was.far >= 6 || e.type === 'pointercancel') { soon(); return; }
    const box = canvas.getBoundingClientRect(), p = hit(((e.clientX - box.left) / box.width * 2 - 1) * REACH, ((e.clientY - box.top) / box.height * 2 - 1) * REACH);
    if (!p) return;
    const [which] = side(p);
    if (which < 5) onTap(which ? which - 1 : null);
  };
  canvas.addEventListener('pointerup', drop);
  canvas.addEventListener('pointercancel', drop);
  canvas.addEventListener('keydown', (e) => {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (!way) return;
    e.preventDefault();
    right += way[0] * 0.2; down = limit(down + way[1] * 0.2);
    soon();
  });

  return {
    /** Shows a planet and what lies north, east, south and west of it. @param {Picture | null} front @param {(Picture | null)[]} neighbours */
    show(front, neighbours) { faces = [front, ...neighbours, null].map((p) => (p ? face(p) : open)); soon(); },
    /** Brings a neighbour to the front, as a ship does. Then show() puts it there. @param {number} to its number in SIDES */
    toSide: (to) => turn(TURNS[to % SIDES.length][0], TURNS[to % SIDES.length][1], 900),
    /** Straight ahead at once, for the next crossing of a longer way. */
    ahead() { right = down = 0; draw(); return new Promise((done) => { setTimeout(done, calm() ? 0 : 120); }); },
    /** Back to where three sides can be seen. @param {boolean} [atOnce] straight ahead first, after a ship has arrived */
    rest(atOnce = false) { if (atOnce) right = down = 0; return turn(REST[0], REST[1], 700); },
  };
}
