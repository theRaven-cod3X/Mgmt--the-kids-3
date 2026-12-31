// Pip's optional flight. The caller supplies only taps and elapsed play time.
// The same seven openings arrive at the same times on a phone or a wide screen.
// A present for Bonnie's family floats before each opening, on the line a pilot flies anyway. Missing one costs nothing.
const COURSES = [
  [200, 165, 203, 236, 190, 157, 203],
  [200, 235, 190, 149, 211, 251, 196],
  [200, 157, 225, 251, 180, 145, 210],
  [200, 225, 243, 204, 172, 155, 200],
];
const HZ = 120, INTERVAL = 2.2 * HZ, RADIUS = 19, HEIGHT = 400, SHIELD = 1.4, REACH = 38;

/** @typedef {{id: string, x: number, y: number, r: number}} Rock */
/** @typedef {{id: number, x: number, y: number}} Gift */
/** @typedef {{x: number, y: number, vy: number, lives: number, passed: number, total: number,
 * shield: number, progress: number, status: 'playing' | 'won' | 'crashed', rocks: Rock[],
 * caught: number, got: number[], gifts: Gift[]}} Flight got: which presents were caught, by number */

/** @param {number} [pathIndex] @param {number} [width] Width of the view in a 400-unit-high sky. */
export function createRun(pathIndex = 0, width = 720) {
  if (!Number.isFinite(width) || width < 240) width = 720;
  const course = Number.isInteger(pathIndex) && COURSES[pathIndex] || COURSES[0];
  const x = Math.min(145, width * .23), speed = (width - x) / 2.5;
  // Give the tail of the rocket room to clear the last pair before the descent.
  const clearance = Math.ceil(66 / speed * HZ);
  const finish = INTERVAL * course.length + clearance;
  /** @type {Flight} */
  const state = { x, y: 200, vy: 0, lives: 3, passed: 0, total: course.length, shield: 0,
    progress: 0, status: 'playing', rocks: [], caught: 0, got: [], gifts: [] };
  const gates = course.map((middle, i) => {
    const gap = 90 - i * 2;
    /** @type {Rock[]} */
    const rocks = [];
    for (const side of [-1, 1]) {
      const edge = middle + side * gap;
      rocks.push({ id: i + ':' + side, x: 0, y: edge + side * 40, r: 40 });
      if (side < 0 ? edge > 106 : HEIGHT - edge > 106) {
        rocks.push({ id: i + ':' + side + ':outer', x: 0, y: edge + side * 122, r: 36 });
      }
    }
    return { at: (i + 1) * INTERVAL, rocks };
  });
  // Halfway between two openings, at the height between them.
  const presents = course.map((middle, i) => ({ id: i, at: (i + .5) * INTERVAL, x: 0, y: ((i ? course[i - 1] : 200) + middle) / 2, taken: false }));
  let ticks = 0, pending = 0, protectedUntil = 0, started = false, recovering = false;
  function moveRocks() {
    state.rocks.length = 0;
    for (const gate of gates) {
      const centre = x + (gate.at - ticks) * speed / HZ;
      for (const rock of gate.rocks) {
        rock.x = centre;
        if (centre >= -rock.r && centre <= width + rock.r) state.rocks.push(rock);
      }
    }
    state.gifts.length = 0;
    for (const gift of presents) {
      if (gift.taken) continue;
      gift.x = x + (gift.at - ticks) * speed / HZ;
      if (gift.x < -30 || gift.x > width + 30) continue;
      if (ticks && (gift.x - x) ** 2 + (gift.y - state.y) ** 2 <= REACH ** 2) { gift.taken = true; state.caught++; state.got.push(gift.id); }
      else state.gifts.push({ id: gift.id, x: gift.x, y: gift.y });
    }
  }
  moveRocks();

  function flap() {
    if (state.status !== 'playing') return;
    started = true;
    recovering = false;
    state.vy = -202;
  }

  function tick() {
    ticks++;
    moveRocks();
    state.progress = ticks / finish;
    state.passed = Math.max(0, Math.floor((ticks - clearance) / INTERVAL));
    state.shield = Math.max(0, (protectedUntil - ticks) / HZ);
    // Pip hovers briefly after a bump. A tap puts the pilot back in control immediately.
    if (!recovering || !state.shield) {
      state.vy = Math.min(290, state.vy + 570 / HZ);
      state.y += state.vy / HZ;
    }
    const edge = state.y <= RADIUS || state.y >= HEIGHT - RADIUS;
    const hit = !state.shield && state.rocks.some(r => (r.x - x) ** 2 + (r.y - state.y) ** 2 <= (RADIUS + r.r) ** 2);
    if (edge || hit) {
      state.y = Math.max(RADIUS, Math.min(HEIGHT - RADIUS, state.y));
      if (!state.shield) {
        state.lives--;
        if (!state.lives) {
          state.status = 'crashed';
          return;
        }
        state.shield = SHIELD;
        protectedUntil = ticks + Math.round(HZ * SHIELD);
      }
      recovering = true;
      state.vy = 0;
      state.y = HEIGHT / 2;
    }
    if (ticks === finish) state.status = 'won';
  }

  // Small fixed steps keep a dropped frame from jumping through a rock.
  /** @param {number} seconds */
  function step(seconds) {
    if (!started || state.status !== 'playing' || !Number.isFinite(seconds) || seconds <= 0) return;
    pending += seconds * HZ;
    // Allow roundoff when a display frame is a fraction of a tick (e.g. at 144 Hz).
    while (pending >= 1 - 1e-8 && state.status === 'playing') {
      tick();
      pending--;
    }
  }
  return { flap, step, state };
}
