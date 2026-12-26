// Where a world lies on the map of all worlds: its own land in the middle, and the eight places around it. The chain chose the
// place by the transaction that recorded the world (../../../realm/arrive.go), so the neighbours are those that were
// recorded before and after it, and each says in which block. Only a ship crosses the sea between them.
import { PLANET, VIEW, look, painted } from './rules/planet-map.js';
import { at, ring } from './rules/planet-atlas.js';

/**
 * @typedef {{ e: number, s: number, kind: 'common' | 'player', seed: string, name: string, block?: number }} Spot
 * @typedef {{ here: { e: number, s: number }, spots: Spot[], go?: { label: string, act: (e: Event) => unknown } | null }} WorldMap
 */
const EACH = 256, SIDE = EACH * 3;

/** @param {{ t: import('./rules/board-tools.js').Say }} options */
export function worldMap({ t }) {
  const el = document.createElement('canvas'), pen = /** @type {CanvasRenderingContext2D} */ (el.getContext('2d'));
  /** @type {Map<string, HTMLCanvasElement | null>} the pictures of the lands, or null while one waits */
  const pictures = new Map();
  /** @type {WorldMap | null} */
  let map = null;
  let clock = 0, busy = false;
  el.className = 'sw-map'; el.width = el.height = SIDE;
  el.setAttribute('role', 'img');

  const places = () => (map ? [...ring(map.here), map.here].map((p) => ({ p, spot: /** @type {Spot | undefined} */ (at(/** @type {any} */ (map?.spots), p)) })) : []);
  /** The next picture that is missing, a little at a time, so that the page never stands still. The own land comes first. */
  function work() {
    const next = places().reverse().find(({ spot }) => spot && !pictures.get(spot.seed))?.spot;
    busy = Boolean(next);
    if (!next) return;
    const job = look(next.seed, 0, 0, VIEW, PLANET / VIEW);
    const on = () => {
      const now = job.next();
      if (!now.done) { clock = window.setTimeout(on, 0); return; }
      const dots = painted(now.value), c = document.createElement('canvas');
      c.width = c.height = dots.width;
      /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')).putImageData(dots, 0, 0);
      pictures.set(next.seed, c);
      paint(); work();
    };
    on();
  }
  function paint() {
    if (!map) return;
    // The letters are as large on a phone as on a wide screen.
    const { here } = map, own = /** @type {Spot | undefined} */ (at(/** @type {any} */ (map.spots), here)), letters = 12 * Math.min(2.4, Math.max(1, SIDE / (el.clientWidth || SIDE)));
    pen.fillStyle = '#142B50'; pen.fillRect(0, 0, SIDE, SIDE);
    pen.imageSmoothingEnabled = false; pen.textAlign = 'center'; pen.lineJoin = 'round';
    const label = (/** @type {string} */ words, /** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ colour) => {
      pen.font = `800 ${letters}px Nunito, system-ui, sans-serif`; pen.lineWidth = letters / 3; pen.strokeStyle = '#0B1730'; pen.fillStyle = colour;
      pen.strokeText(words, x, y, EACH - 12); pen.fillText(words, x, y, EACH - 12);
    };
    for (const { p, spot } of places()) {
      const x = (p.e - here.e + 1) * EACH, y = (p.s - here.s + 1) * EACH, picture = spot && pictures.get(spot.seed);
      if (picture) pen.drawImage(picture, x, y, EACH, EACH);
      pen.setLineDash([3, 6]); pen.lineWidth = 1.5; pen.strokeStyle = '#5E7FB0'; pen.strokeRect(x, y, EACH, EACH); pen.setLineDash([]);
      if (!spot) { label(t('Open sea'), x + EACH / 2, y + EACH / 2, '#9FC3E8'); continue; }
      label(spot.name, x + EACH / 2, y + EACH - 10 - (spot.block ? letters * 1.3 : 0), spot.kind === 'common' ? '#9BE8E0' : '#FBF6FF');
      if (spot.block) label(t('Block {n}', { n: spot.block }), x + EACH / 2, y + EACH - 10, '#FFCC73');
    }
    pen.lineWidth = 5; pen.strokeStyle = '#FFCC73'; pen.strokeRect(EACH + 3, EACH + 3, EACH - 6, EACH - 6);
    el.setAttribute('aria-label', [own, ...places().slice(0, 8).map(({ spot }) => spot)].filter((spot) => spot !== undefined).map((spot) => (spot ? spot.name + (spot.block ? ', ' + t('Block {n}', { n: spot.block }) : '') : '')).join('. '));
  }
  const sized = new ResizeObserver(paint);
  sized.observe(el);
  return {
    el,
    /** @param {WorldMap} next */
    show(next) { map = next; paint(); if (!busy) work(); },
    stop() { clearTimeout(clock); sized.disconnect(); },
  };
}
