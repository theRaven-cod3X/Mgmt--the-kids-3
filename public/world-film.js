// A film of a world, from its first drawing to where it stands now: about ten seconds. After the last round it goes on for
// eight more and shows how the board becomes a planet to live on (world-film-planet.js). The browser makes it on the
// player's device: an MP4 where it can, and a GIF elsewhere. Nothing is sent. Only the adults' game loads this file.
import { gif } from './gif.js';
import { BEEP_CELL, STEPS, field } from './world-rules.js';
import { PIP_CELL } from './duel.js';
import { leave } from './screens.js';
import { TRIP, groundOf, painter, trip } from './world-film-planet.js';

/**
 * One finished round, as the game remembers it (shared-world.js).
 * @typedef {object} FilmRound
 * @property {Uint8Array} start the board when it began to run
 * @property {Uint8Array} half the board after half-time, with everybody's new patterns
 */
/** @typedef {{ board: Uint8Array, round: number, gen: number, wide: number, end: boolean, trip?: import('./world-film-planet.js').Trip }} Picture `wide` is how many squares fit across the film */
/** @typedef {{ you: string, pip: string, beep: string, soil: string, well: string }} Look */
/** @typedef {{ title: string, address: string, won: string, ask: string, planet: string, begins: string }} Said */
/** @typedef {ReturnType<typeof painter>} Paint */

export const PACE = 20; // pictures a second
const LAST = 40; // pictures for the words at the end
const MOST = 26; // pictures for a round, at most

/** Every picture of the rounds, one after the other. @param {readonly FilmRound[]} rounds @param {number} color @returns {Generator<Picture, void>} */
export function* pictures(rounds, color) {
  const each = Math.min(MOST, Math.max(12, Math.floor((PACE * 10 - LAST) / rounds.length)));
  for (const [round, { start, half }] of rounds.entries()) {
    const n = Math.sqrt(start.length), total = STEPS[round].gens, stand = round ? 7 : 5, run = each - stand;
    // The board becomes twice as wide, and then stands still for a moment.
    for (let k = 1; k <= stand; k++) yield { board: start, round, gen: 0, wide: round && k < 5 ? (n / 2) * (1 + k / 5) : n, end: false };
    let world = field(start, color), from = 0;
    for (let k = 1; k <= run; k++) {
      const gen = Math.round((total * k) / run);
      if (!from && gen > total / 2) { world = field(half, color); from = total / 2; }
      world.run(gen - from - world.gen);
      yield { board: world.board(), round, gen, wide: n, end: false };
    }
  }
}
/** The whole film. Only the board of the last round is large enough to be a land. @param {number} rounds */
export const lengthOf = (rounds) => (rounds === STEPS.length ? TRIP : 0) + rounds * Math.min(MOST, Math.max(12, Math.floor((PACE * 10 - LAST) / rounds))) + LAST;

const DARK = '#14173A', LIGHT = '#FFFFFF';
const GROUNDS = ['#122850', '#2A6296', '#DEC898', '#7AA854', '#38703F', '#58765A', '#8B8377', '#FFCC73', '#A0442F']; // for the GIF, which has sixteen colours
/** @param {CanvasRenderingContext2D} g @param {number} px @param {Picture} p @param {number} color @param {Look} look @param {Said} said @param {Paint | null} [paint] */
export function draw(g, px, p, color, look, said, paint = null) {
  const n = Math.sqrt(p.board.length), side = Math.round(px * 0.84), left = Math.round((px - side) / 2), top = Math.round(px * 0.03);
  const c = side / p.wide, off = (n - p.wide) / 2;
  g.fillStyle = look.well; g.fillRect(0, 0, px, px);
  g.save();
  g.beginPath(); g.rect(left, top, side, side); g.clip();
  g.fillStyle = look.soil; g.fillRect(left, top, side, side);
  if (p.trip) paint?.(g, left, top, side, p.trip);
  if (!p.trip || p.trip.melt < 1) {
    const gap = c > 8 ? Math.max(1, c * 0.08) : 0;
    for (const [colour, whose] of /** @type {[string, number][]} */ ([[look.you, color], [look.pip, PIP_CELL], [look.beep, BEEP_CELL]])) {
      g.fillStyle = colour; g.beginPath();
      for (let i = 0; i < p.board.length; i++) {
        if (p.board[i] !== whose) continue;
        const x = left + (i % n - off) * c, y = top + (Math.floor(i / n) - off) * c;
        g.rect(x + gap / 2, y + gap / 2, Math.max(1.4, c - gap), Math.max(1.4, c - gap));
      }
      g.fill();
    }
  }
  g.restore();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = LIGHT;
  const line = (/** @type {string} */ text, /** @type {number} */ y, /** @type {number} */ size) => {
    let fit = size;
    do g.font = `600 ${fit}px Nunito, sans-serif`; while (g.measureText(text).width > px * 0.92 && --fit > 10);
    g.fillText(text, px / 2, y);
  };
  if (p.end) {
    g.fillStyle = DARK; g.fillRect(left, top + side * 0.74, side, side * 0.26);
    g.fillStyle = LIGHT;
    line(said.won, top + side * 0.825, px * 0.055);
    line(said.ask, top + side * 0.925, px * 0.042);
  }
  line(p.end || !p.trip ? `${said.title}  ·  ${said.address}` : p.trip.tick < 0 ? said.planet : said.begins, px * 0.935, px * 0.04);
}

const pauseFor = (/** @type {number} */ ms) => new Promise((done) => { setTimeout(done, ms); });

/** The kind of film this browser can write and nearly every phone and chat can play. */
export const filmKind = () => (typeof MediaRecorder !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype
  ? ['video/mp4;codecs=avc1.42E01F', 'video/mp4;codecs=avc1', 'video/mp4'].find((kind) => MediaRecorder.isTypeSupported(kind)) : undefined) || 'image/gif';

/**
 * @param {{ rounds: readonly FilmRound[], color: number, look: Look, said: Said, kind?: string, going?: (part: number) => void, stopped?: () => boolean }} what
 * @returns {Promise<Blob | null>} null if it was stopped
 */
export async function makeFilm({ rounds, color, look, said, kind = filmKind(), going = () => {}, stopped = () => false }) {
  const moving = kind.startsWith('video/'), px = moving ? 720 : 480;
  const canvas = document.createElement('canvas'), g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d', { willReadFrequently: !moving }));
  canvas.width = canvas.height = px;
  // Everything is worked out first, so the recording never waits for a large world. Only the boards are kept, not the
  // pictures: 360 of those would fill the memory of a phone.
  /** @type {Picture[]} */
  const all = [];
  for (const p of pictures(rounds, color)) {
    if (stopped()) return null;
    all.push(p);
    going((all.length / lengthOf(rounds.length)) * 0.25);
    if (all.length % 4 === 0) await pauseFor(0);
  }
  /** @type {Paint | null} */
  let paint = null;
  const last = all[all.length - 1];
  if (rounds.length === STEPS.length) {
    const work = groundOf(last.board);
    let now = work.next();
    while (!now.done) { if (stopped()) return null; await pauseFor(0); now = work.next(); }
    paint = painter(now.value, last.board, (cell) => (cell === PIP_CELL ? look.pip : cell === BEEP_CELL ? look.beep : look.you));
    for (const one of trip(now.value)) all.push({ ...last, trip: one });
  }
  for (let k = 0, end = { ...all[all.length - 1], end: true }; k < LAST; k++) all.push(end);
  const BEFORE = 0.3;
  if (moving) {
    const stream = canvas.captureStream(PACE), recorder = new MediaRecorder(stream, { mimeType: kind, videoBitsPerSecond: 5_000_000 });
    /** @type {Blob[]} */
    const parts = [];
    recorder.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    const over = new Promise((end, fail) => { recorder.onstop = end; recorder.onerror = () => fail(new Error('recorder')); });
    draw(g, px, all[0], color, look, said, paint);
    recorder.start();
    const began = performance.now();
    for (let k = 0; k < all.length && !stopped(); k++) {
      draw(g, px, all[k], color, look, said, paint);
      going(BEFORE + (k / all.length) * (1 - BEFORE));
      await pauseFor(Math.max(0, began + ((k + 1) * 1000) / PACE - performance.now()));
    }
    recorder.stop();
    await over;
    for (const one of [...stream.getTracks()]) one.stop();
    return stopped() ? null : new Blob(parts, { type: 'video/mp4' });
  }
  const shades = [look.well, look.soil, look.you, look.pip, look.beep, DARK, LIGHT, ...(paint ? GROUNDS : ['#8A8CA0'])].map(rgb), film = gif(px, px, shades);
  /** @type {Map<number, number>} */
  const nearest = new Map();
  for (const [k, p] of all.entries()) {
    if (stopped()) return null;
    if (p.end ? all[k - 1].end : k % 2) continue; // ten pictures a second, and one for the end
    going(BEFORE + (k / all.length) * (1 - BEFORE));
    draw(g, px, p, color, look, said, paint);
    film.add(numbers(g.getImageData(0, 0, px, px).data, shades, nearest), p.end ? (LAST * 100) / PACE : 200 / PACE);
    await pauseFor(0);
  }
  return new Blob(/** @type {BlobPart[]} */ (film.end()), { type: 'image/gif' });
}

/** @param {string} colour such as #24273C @returns {[number, number, number]} */
export const rgb = (colour) => { const n = parseInt(colour.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
/** The number of the nearest shade for each point. @param {Uint8ClampedArray} data @param {readonly [number, number, number][]} shades @param {Map<number, number>} known */
function numbers(data, shades, known) {
  const out = new Uint8Array(data.length / 4);
  for (let i = 0; i < out.length; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2], key = (r << 16) | (g << 8) | b;
    let at = known.get(key);
    if (at === undefined) {
      const far = shades.map(([x, y, z]) => (x - r) ** 2 + (y - g) ** 2 + (z - b) ** 2);
      known.set(key, at = far.indexOf(Math.min(...far)));
    }
    out[i] = at;
  }
  return out;
}

/**
 * The window that makes the film and hands it over.
 * @param {{ rounds: readonly FilmRound[], won: number, color: number, look: Look, address: string, calm: boolean, t: (text: string, values?: Record<string, string | number>) => string, kind?: string }} what
 */
export async function filmDialog({ rounds, won, color, look, address, calm, t, kind = filmKind() }) {
  const dialog = document.createElement('dialog'), stage = document.createElement('div'), actions = document.createElement('div'), news = document.createElement('p');
  dialog.className = 'share-review world-film'; stage.className = 'film-stage'; actions.className = 'share-actions';
  dialog.setAttribute('aria-labelledby', 'film-title');
  const title = document.createElement('h2'), note = document.createElement('p'), bar = document.createElement('progress');
  title.id = 'film-title'; title.textContent = t('A film of your world');
  note.textContent = t('It is made on this device and sent to nobody. You decide who sees it.');
  news.setAttribute('role', 'status');
  bar.max = 100;
  const button = (/** @type {string} */ label, /** @type {string} */ cls, /** @type {() => void} */ press) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = cls; b.textContent = label; b.onclick = press;
    actions.append(b);
    return b;
  };
  let open = true, at = '';
  button(t('Back'), 'btn', () => dialog.close()).autofocus = true;
  dialog.addEventListener('close', () => { open = false; if (at) URL.revokeObjectURL(at); leave(dialog); }, { once: true });
  stage.append(bar);
  dialog.append(title, stage, news, note, actions);
  document.body.append(dialog);
  dialog.showModal();
  bar.setAttribute('aria-label', t('Making the film… {n}%', { n: 0 }));
  const going = (/** @type {number} */ part) => { bar.value = Math.round(part * 100); bar.setAttribute('aria-label', t('Making the film… {n}%', { n: bar.value })); };
  /** @type {Blob | null} */
  let film = null;
  try {
    const said = { title: 'Game of Life', address, won: t('Rounds won: {a} of {b}', { a: won, b: rounds.length }), ask: t('Can you keep a world alive?'),
      planet: t('It becomes the first land of a planet'), begins: t('Here the next game begins') };
    const ask = { rounds, color, look, said, going, stopped: () => !open };
    film = await makeFilm({ ...ask, kind });
    // A recorder that says it can and then writes nothing: the GIF always works.
    if (open && film && film.size < 2000) film = await makeFilm({ ...ask, kind: 'image/gif' });
  } catch { film = null; }
  if (!open) return;
  if (!film) { stage.remove(); news.textContent = t('The film did not work in this browser.'); return; }
  at = URL.createObjectURL(film);
  const video = film.type === 'video/mp4', name = video ? 'my-world.mp4' : 'my-world.gif', file = new File([film], name, { type: film.type });
  if (video) {
    const show = document.createElement('video');
    Object.assign(show, { src: at, controls: true, loop: true, muted: true, playsInline: true, autoplay: !calm });
    show.setAttribute('aria-label', t('A film of your world'));
    stage.replaceChildren(show);
  } else {
    const show = document.createElement('img');
    show.src = at; show.alt = t('A film of your world');
    stage.replaceChildren(show);
  }
  const save = document.createElement('a');
  save.className = 'btn primary'; save.href = at; save.download = name; save.textContent = t('Save the film');
  actions.append(save);
  if (navigator.canShare?.({ files: [file] })) button(t('Send the film'), 'btn', () => { navigator.share({ files: [file] }).catch(() => {}); });
  save.focus(); // a screen reader says it is ready
}
