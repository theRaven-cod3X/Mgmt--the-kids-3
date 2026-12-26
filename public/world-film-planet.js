// The second half of the film: the finished board becomes the first land of its planet, and somebody goes to live there.
// It is a planet by chance, drawn from the pattern of the board (planetOf in planet-map.js). The little pictures are those of the big world game
// (tools/dukat-chain/cmd/dukat-wallet/page/art.js), and they stand where that game puts them.
import { LAND, PLANET, VIEW, ZOOMS, firstLand, look, painted, planetOf } from './planet-map.js';

/** @typedef {{ x: number, y: number, step: number, tiles: Uint8Array, heights: Uint8Array }} Piece */
/** @typedef {{ pieces: Piece[], land: { x: number, y: number }, spot: { x: number, y: number } }} Ground `pieces` go from the whole planet to the land itself */
/** @typedef {{ x: number, y: number, wide: number, melt: number, tick: number }} Trip where the film looks, how much of the ground is there, and how long somebody has lived there */

const CLOSE = 22, SAND = 2, GRASS = 3, FOREST = 4;
const MELT = 16, OUT = 40, STAY = 10, IN = 34;
export const LIFE = 66; // pictures of the life on the land
export const TRIP = MELT + OUT + STAY + IN + LIFE;

/** A place for a camp: green, dry and without old life in the way. @param {Uint8Array} tiles @param {Uint8Array} board */
export function campOn(tiles, board) {
  let best = { x: LAND / 2, y: LAND / 2 }, most = -Infinity;
  for (let y = 48; y <= LAND - 48; y += 4) for (let x = 48; x <= LAND - 48; x += 4) {
    let good = -Math.hypot(x - LAND / 2, y - LAND / 2);
    for (let v = -16; v < 16; v++) for (let u = -16; u < 16; u++) {
      const at = (y + v) * LAND + x + u, near = Math.abs(u) < 7 && Math.abs(v) < 7;
      good += tiles[at] === GRASS ? 1.3 : tiles[at] === FOREST ? 0.7 : 1; // a wood alone is dull to look at
      if (near && (tiles[at] < SAND || tiles[at] > FOREST || board[at])) good -= 40;
    }
    if (good > most) { most = good; best = { x, y }; }
  }
  return best;
}

/** Works out the ground, a little at a time. @param {Uint8Array} board @returns {Generator<void, Ground>} */
export function* groundOf(board) {
  const seed = planetOf(board), whole = yield* look(seed, 0, 0, VIEW, ZOOMS[0]), land = firstLand(whole.tiles);
  const pieces = [{ x: 0, y: 0, step: ZOOMS[0], ...whole }];
  for (const step of ZOOMS.slice(1)) {
    const wide = VIEW * step, corner = (/** @type {number} */ v) => Math.max(0, Math.min(PLANET - wide, Math.floor((v + LAND / 2 - wide / 2) / step) * step));
    const x = corner(land.x), y = corner(land.y);
    pieces.push({ x, y, step, ...yield* look(seed, x, y, VIEW, step) });
  }
  const camp = campOn(pieces[pieces.length - 1].tiles, board);
  return { pieces, land, spot: { x: land.x + camp.x, y: land.y + camp.y } };
}

/** The way out to the whole planet and back to the camp. @param {Ground} ground @returns {Generator<Trip, void>} */
export function* trip({ land, spot }) {
  const home = { x: land.x + LAND / 2, y: land.y + LAND / 2 };
  const at = (/** @type {{ x: number, y: number }} */ to, /** @type {number} */ wide, melt = 1, tick = -1) => {
    const fit = (/** @type {number} */ v) => Math.max(wide / 2, Math.min(PLANET - wide / 2, v));
    return { x: fit(to.x), y: fit(to.y), wide, melt, tick };
  };
  const ease = (/** @type {number} */ v) => v * v * (3 - 2 * v);
  for (let k = 1; k <= MELT; k++) yield at(home, LAND, k / MELT);
  for (let k = 1; k <= OUT; k++) yield at(home, LAND * (PLANET / LAND) ** ease(k / OUT));
  for (let k = 0; k < STAY; k++) yield at(home, PLANET);
  for (let k = 1; k <= IN; k++) yield at(spot, PLANET * (CLOSE / PLANET) ** ease(k / IN));
  for (let k = 0; k < LIFE; k++) yield at(spot, CLOSE, 1, k);
}

/** @type {Record<string, string>} */
const INK = { k: '#24130A', w: '#FFFFFF', g: '#3E9B5F', G: '#8FD07A', b: '#8A5A33', B: '#C98F55', y: '#FFC857', o: '#F2A33A', r: '#D9434A', s: '#9AA3AD', S: '#5C6670', V: '#B9C8F0', p: '#F0B7A4' };
/** @type {Record<string, string[]>} */
export const ART = {
  player: ['..rrrr..', '.rykkyr.', '..kppk..', '..pppp..', '.wwwwww.', '.pwyywp.', '..wwww..', '..b..b..'],
  camp: ['....r...', '....rr..', '...ww...', '..wwww..', '.wwwwww.', '..w..w..', '..wyyw..', '.ssssss.'],
  cypress: ['...g....', '..ggg...', '..gGg...', '.ggggg..', '.gGggg..', '.ggggg..', '...b....', '...b....'],
  olive: ['..GGG...', '.GgGGG..', 'GGGGgGG.', 'GgGGGGg.', '.GGbGG..', '...b....', '..bb....', '........'],
  stone: ['........', '........', '...ss...', '..ssSs..', '.sssSSs.', '.sSSSSS.', '........', '........'],
  wave: ['........', '........', '.V......', 'V.V..V..', '...VV.V.', '........', '........', '........'],
  reed: ['........', '.y...y..', '.g.y.g..', '.g.g.g..', '.ggg.g..', '..g.gg..', '..g.g...', '........'],
  farm: ['........', 'y.y.y.y.', 'yyyyyyyy', '.g.g.g.g', 'y.y.y.y.', 'yyyyyyyy', '.g.g.g.g', '........'],
  workshop: ['.....ss.', '.rrrrss.', 'rrrrrrr.', '.wwwwww.', '.wkkwyw.', '.wkkwyw.', '.wkkwww.', '........'],
  wall: ['........', '........', 's.ss.ss.', 'ssssssss', 'sSssSssS', 'ssssssss', 'SssSssSs', '........'],
  watchtower: ['..rrr...', '.rrrrr..', '..wkw...', '..www...', '..wsw...', '..www...', '..wsw...', '.sssss..'],
  shrine: ['........', '...yy...', '..wwww..', '.wwwwww.', '..w..w..', '..w..w..', '.ssssss.', '........'],
  Hare: ['.w..w...', '.wp.wp..', '.ww.ww..', '.wwwww..', '.wkwkw..', '.wwpww..', '.wwwwwww', '.ww..ww.'],
};
// What is built, around the camp, and at which picture.
const BUILT = /** @type {[string, number, number, number][]} */ ([['camp', 0, 0, 20], ['farm', -4, 0, 28], ['workshop', 4, 0, 34], ['wall', 0, 4, 40], ['watchtower', 3, -4, 46], ['shrine', -3, -4, 52]]);
/** @param {number} x @param {number} y @param {number} tile what grows on a square, as in the big world game */
function grows(x, y, tile) {
  const luck = (Math.imul(x + 7, 0x9E3779B1) ^ Math.imul(y + 13, 0x85EBCA77)) >>> 8;
  if (tile === FOREST) return luck % 5 < 2 ? 'cypress' : luck % 5 === 2 ? 'olive' : '';
  return (tile === GRASS && luck % 90 === 1) ? 'olive' : (tile === 6 && luck % 6 === 0) || (tile === SAND && luck % 23 === 0) ? 'stone' : tile < SAND && luck % 19 === 0 ? 'wave' : tile === 5 && luck % 7 === 0 ? 'reed' : '';
}

/**
 * Draws the ground, and what lives on it, into a square of the film.
 * @param {Ground} ground @param {Uint8Array} board the finished board @param {(cell: number) => string} ink
 */
export function painter(ground, board, ink) {
  const layers = ground.pieces.map((piece) => {
    const c = document.createElement('canvas');
    c.width = c.height = VIEW;
    /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')).putImageData(painted(piece), 0, 0);
    return { c, ...piece };
  });
  const alive = [...board.keys()].filter((i) => board[i]), last = ground.pieces[ground.pieces.length - 1];
  /** @param {CanvasRenderingContext2D} g @param {number} left @param {number} top @param {number} side @param {Trip} trip */
  return (g, left, top, side, { x, y, wide, melt, tick }) => {
    const size = side / wide, X = (/** @type {number} */ v) => left + (v - x + wide / 2) * size, Y = (/** @type {number} */ v) => top + (v - y + wide / 2) * size;
    g.globalAlpha = melt;
    for (const one of layers) { // the finer ones lie on top, as far as they reach
      const px = one.step * size;
      if (px < 0.4) continue;
      g.imageSmoothingEnabled = px < 1;
      g.drawImage(one.c, X(one.x), Y(one.y), VIEW * px, VIEW * px);
    }
    g.imageSmoothingEnabled = false;
    g.globalAlpha = 1;
    const { land, spot } = ground;
    if (size > 0.2) for (const i of alive) {
      const at = X(land.x + i % LAND), down = Y(land.y + Math.floor(i / LAND)), each = Math.max(1.4, size);
      if (at < left - each || down < top - each || at > left + side || down > top + side) continue;
      g.fillStyle = ink(board[i]); g.fillRect(at, down, each, each);
    }
    if (melt === 1 && wide > LAND) for (const [thick, colour] of /** @type {[number, string][]} */ ([[6, '#14173A'], [3, '#FFCC73']])) {
      g.lineWidth = (thick * side) / 600; g.strokeStyle = colour; // the frame of the first land
      g.strokeRect(X(land.x) - 4, Y(land.y) - 4, LAND * size + 8, LAND * size + 8);
    }
    if (wide > 64) return;
    const stamp = (/** @type {string} */ name, /** @type {number} */ u, /** @type {number} */ v, much = 1) => ART[name].forEach((row, k) => [...row].forEach((dot, i) => {
      if (dot === '.') return;
      const each = (size * much) / 8;
      g.fillStyle = INK[dot];
      g.fillRect(X(u + 0.5) + (i - 4) * each, Y(v + 0.5) + (k - 4) * each, each + 0.5, each + 0.5);
    }));
    // Somebody comes from the left, and leaves their way and the places of the houses free of trees.
    const free = (/** @type {number} */ u, /** @type {number} */ v) => v === spot.y + 2 || BUILT.some(([, a, b]) => Math.abs(u - spot.x - a) < 2 && Math.abs(v - spot.y - b) < 2);
    for (let v = Math.floor(y - wide / 2); v < y + wide / 2; v++) for (let u = Math.floor(x - wide / 2); u < x + wide / 2; u++) {
      const a = u - last.x, b = v - last.y;
      if (a < 0 || b < 0 || a >= LAND || b >= LAND || board[b * LAND + a] || (tick >= 0 && free(u, v))) continue;
      const name = grows(u, v, last.tiles[b * LAND + a]);
      if (name) stamp(name, u, v);
    }
    if (tick < 0) return;
    for (const [name, a, b, when] of BUILT) if (tick >= when) stamp(name, spot.x + a, spot.y + b, tick < when + 2 ? 1.9 : 1.6);
    const walk = tick < 20 ? -13 + tick * 0.55 : tick < 34 ? -2 : -2 + (tick - 34) * 0.25;
    stamp('Hare', spot.x + walk - 2.2, spot.y + 2 - (tick % 4 < 2 && (tick < 20 || tick > 34) ? 0.25 : 0), 1.2);
    stamp('player', spot.x + walk, spot.y + 2, 1.5);
  };
}
