// The land of a world that began with a lantern game, under its living squares, as the game shows it. The chain keeps the
// drawings, and the wallet's program plays them again and says where life has been ("land"). The rest follows from the
// world's number (rules/world-seed.js). The app draws its worlds with this file too.
import { GROUND, groundIn, kindsOf, onGround } from './rules/world-seed.js';
import { SOIL } from './rules/shared-world.js';

/** @typedef {{ id: string, lanterns?: { number: number }, land?: string }} Kept a world as the wallet's program tells it */
/** @type {Map<string, { before: HTMLCanvasElement, after: HTMLCanvasElement }>} */
const drawn = new Map();

/** @param {Uint8Array} kinds */
function map(kinds) {
  const c = document.createElement('canvas'), dots = new ImageData(GROUND, GROUND);
  c.width = c.height = GROUND;
  kinds.forEach((kind, i) => { const v = parseInt(SOIL[kind].slice(1), 16); dots.data.set([v >> 16, (v >> 8) & 255, v & 255, 255], i * 4); });
  /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')).putImageData(dots, 0, 0);
  return c;
}

/**
 * Lays the ground under what is on the canvas already. The boards of the game lie in the middle of the ground, as it was
 * before anybody drew. The finished world is the first land of every wider board, in its corner, with the sea around it.
 * @param {CanvasRenderingContext2D} g @param {Kept} world @param {number} side how wide the board is @param {number} [edge] where it begins on the canvas @param {number} [size] how large it is there
 */
export function landUnder(g, world, side, edge = 0, size = g.canvas.width) {
  if (!world.lanterns || !world.land) return;
  let maps = drawn.get(world.id);
  if (!maps) {
    const ground = groundIn(world.lanterns.number), marks = Uint8Array.from(atob(world.land), (c) => c.charCodeAt(0));
    maps = { before: map(kindsOf(ground, new Uint8Array(marks.length), GROUND)), after: map(kindsOf(ground, marks, GROUND)) };
    drawn.set(world.id, maps);
  }
  g.save();
  g.globalCompositeOperation = 'destination-over'; // what lives stays on top
  g.imageSmoothingEnabled = false;
  if (side < GROUND) { const from = onGround(0, side) % GROUND; g.drawImage(maps.before, from, from, side, side, edge, edge, size, size); }
  else { g.drawImage(maps.after, edge, edge, size * GROUND / side, size * GROUND / side); g.fillStyle = SOIL[0]; g.fillRect(edge, edge, size, size); }
  g.restore();
}
