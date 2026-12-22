// The short film on the practice page: how one game goes, from the first drawing to the mosaic.
// Everything on screen is the real game: the same rules (life.js), the same board sizes, the same
// placement of the two drawings and the same mosaic. Words are captions (translated, and spoken in
// the animal languages too); music is the film's own lullaby, only after a press. Nothing is kept or sent.
import { N, createPreview, createWorld, mosaic, place, population, step } from './life.js';
import { t } from './speak.js';
import { createFilmScore } from './film-score.js';

const rows = (/** @type {string[]} */ lines) => Uint8Array.from(lines.join(''), Number);
// Pip on the small square and a heart on the big one. Alone, each lives on; together they fill the board.
export const FILM_SMALL = rows(['01000010', '00100100', '01111110', '01011010', '01111110', '00100100', '01000010', '00000000']);
export const FILM_BIG = rows([
  '0000000000000000', '0000000000000000', '0001110001110000', '0011111011111000',
  '0011111111111000', '0011111111111000', '0001111111110000', '0000111111100000',
  '0000011111000000', '0000001110000000', '0000000100000000', '0000000000000000',
  '0000000000000000', '0000000000000000', '0000000000000000', '0000000000000000',
]);

/** @typedef {'title'|'small'|'wake'|'big'|'meet'|'prophecy'|'watch'|'mosaic'} Shot */
/** @typedef {{ shot: Shot, seconds: number, title: string, line: string }} Scene */

/** The film, in order. About 35 seconds. @returns {Scene[]} */
export function explainerScenes() {
  return [
    { shot: 'title', seconds: 3.5, title: t('The Game of Life'), line: t('Draw two patterns. Will life continue?') },
    { shot: 'small', seconds: 4, title: t('Draw on the small square'), line: t('Tap a square to bring it to life. Tap again to switch it off.') },
    { shot: 'wake', seconds: 4, title: t('Wake it up'), line: t('Watch it run on its own. Does it live, or die out? That is your first hint.') },
    { shot: 'big', seconds: 5, title: t('Draw on the bigger square, and wake it up too'), line: t('This one is 16 by 16. That is your second hint.') },
    { shot: 'meet', seconds: 3.5, title: t('The two drawings meet'), line: t('Both drawings join one 32 by 32 board, where they can meet.') },
    { shot: 'prophecy', seconds: 4, title: t('Make your prophecy'), line: t('Pip draws on your board too, with no more squares than you, and makes his own prophecy.') },
    { shot: 'watch', seconds: 7, title: t('Watch: the rules decide'), line: t('In the Game of Life a square lives on with two or three neighbours, and a new one is born with exactly three. From that come gliders, flowers and whole worlds.') },
    { shot: 'mosaic', seconds: 4, title: t('Your mosaic'), line: t('Right prophecy? You win. The world becomes a mosaic that stays on this device.') },
  ];
}

/** Every frame the film can show, worked out once by the game's own rules. */
export function explainerFrames() {
  /** Every board a run shows until it ends. @param {{ board: Uint8Array, done: boolean, tick: () => unknown }} run */
  const frames = (run) => { const out = [run.board]; while (!run.done) { run.tick(); if (!run.done) out.push(run.board); } return out; };
  const small = frames(createPreview(FILM_SMALL, 8));
  const big = frames(createPreview(FILM_BIG, 16));
  const start = place(FILM_SMALL, FILM_BIG, 3);
  const world = createWorld(start);
  const worldFrames = frames(world);
  // A quiet soup for the title: random, but the same every time.
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  /** @type {Uint8Array[]} */
  const soup = [Uint8Array.from({ length: N * N }, () => (random() < 0.3 ? 1 : 0))];
  for (let i = 0; i < 24; i++) soup.push(step(soup[soup.length - 1], N));
  return { small, big, start, world: worldFrames, alive: !!world.alive, gens: world.gen, tiles: mosaic(world), soup };
}

/** Which scene is on at a time, and how far into it (0 to 1). @param {Scene[]} scenes @param {number} at seconds */
export function sceneAt(scenes, at) {
  let left = Math.max(0, at);
  for (let i = 0; i < scenes.length; i++) {
    if (left < scenes[i].seconds || i === scenes.length - 1) return { index: i, progress: Math.min(1, left / scenes[i].seconds) };
    left -= scenes[i].seconds;
  }
  return { index: 0, progress: 0 };
}
/** @param {Scene[]} scenes @param {number} index */
export const sceneStart = (scenes, index) => scenes.slice(0, index).reduce((sum, s) => sum + s.seconds, 0);
/** @param {Scene[]} scenes */
export const filmLength = (scenes) => sceneStart(scenes, scenes.length);

/** @typedef {{ paper: string, line: string, ink: string, mine: string, beep: string, good: string, bad: string, tiles: string[] }} Colours */
/** @returns {Colours} */
function colours() {
  const css = getComputedStyle(document.documentElement);
  /** @param {string} name @param {string} fallback */
  const v = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
  const mine = v('--sea', '#1F5FA8');
  return { paper: v('--marble', '#FBF6EA'), line: v('--line', '#E3D8BF'), ink: v('--ink', '#1E2A44'), mine, beep: v('--gold', '#E39B1C'),
    good: v('--olive', '#3E9B5F'), bad: v('--clay', '#B5462F'), tiles: ['#F4EEDF', '#D8E6F5', '#9DBFE6', '#4F86C6', mine] };
}

/**
 * Draws one moment of the film. Pure: the same scene and progress always give the same picture.
 * @param {CanvasRenderingContext2D} ctx @param {number} w @param {number} h
 * @param {ReturnType<typeof explainerFrames>} f @param {Shot} shot @param {number} p @param {Colours} c
 */
export function drawExplainer(ctx, w, h, f, shot, p, c) {
  ctx.clearRect(0, 0, w, h);
  if (w < 40 || h < 40) return;
  ctx.fillStyle = c.paper;
  ctx.fillRect(0, 0, w, h);
  const ease = (/** @type {number} */ x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;
  /**
   * @param {ArrayLike<number>} cells @param {number} n @param {number} x @param {number} y @param {number} size
   * @param {{ colour?: string, show?: number, alpha?: number, grid?: boolean, tiles?: string }} [o]
   */
  const board = (cells, n, x, y, size, o = {}) => {
    const cell = size / n, gap = Math.max(1, cell * 0.12);
    ctx.globalAlpha = o.alpha ?? 1;
    ctx.fillStyle = c.paper; ctx.strokeStyle = c.ink; ctx.lineWidth = Math.max(2, size / 90);
    ctx.beginPath(); ctx.roundRect(x - gap, y - gap, size + 2 * gap, size + 2 * gap, Math.max(4, cell * 0.6)); ctx.fill(); ctx.stroke();
    let shown = 0;
    const limit = o.show ?? Infinity;
    for (let i = 0; i < n * n; i++) {
      const cx = x + (i % n) * cell + gap / 2, cy = y + Math.floor(i / n) * cell + gap / 2, s = cell - gap;
      let fill = c.line;
      if (o.tiles) fill = c.tiles[Number(o.tiles[i])] ?? c.line;
      else if (cells[i] && shown++ < limit) fill = o.colour ?? c.mine;
      else if (!o.grid) continue;
      ctx.fillStyle = fill;
      if (s <= 0) continue;
      ctx.beginPath(); ctx.roundRect(cx, cy, s, s, Math.max(0, Math.min(s / 2.4, 6))); ctx.fill();
    }
    ctx.globalAlpha = 1;
  };
  /** @param {ArrayLike<number>[]} list @param {number} at */
  const frame = (list, at) => list[Math.min(list.length - 1, Math.floor(at * list.length))];
  const big = Math.min(h * 0.82, w * 0.5), top = (h - big) / 2;
  const centre = (w - big) / 2;
  const pill = (/** @type {string} */ text, /** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ fill, /** @type {boolean} */ on) => {
    ctx.font = `700 ${Math.round(h / 17)}px Nunito, system-ui, sans-serif`;
    const width = Math.min(w * 0.42, ctx.measureText(text).width + h / 8), height = h / 8.5;
    ctx.fillStyle = on ? fill : c.paper; ctx.strokeStyle = on ? fill : c.ink; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(x - width / 2, y - height / 2, width, height, height / 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = on ? '#fff' : c.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y, width - h / 16);
  };
  if (shot === 'title') {
    ctx.globalAlpha = 0.35;
    board(frame(f.soup, p), N, -w * 0.05, -h * 0.4, w * 1.1, { colour: c.mine });
    ctx.globalAlpha = 1;
    board(FILM_SMALL, 8, centre + big * 0.2, top + big * 0.2, big * 0.6, { colour: c.mine, alpha: ease(p * 2) });
  } else if (shot === 'small') {
    board(FILM_SMALL, 8, centre, top, big, { grid: true, show: Math.round(population(FILM_SMALL) * ease(p * 1.3)) });
  } else if (shot === 'wake') {
    board(frame(f.small, Math.min(1, p * 1.1)), 8, centre, top, big, { grid: true });
  } else if (shot === 'big') {
    const drawing = p < 0.5;
    board(drawing ? FILM_BIG : frame(f.big, (p - 0.5) * 2), 16, centre, top, big,
      { grid: true, show: drawing ? Math.round(population(FILM_BIG) * ease(p * 2.4)) : Infinity });
  } else if (shot === 'meet') {
    // The two drawings fly in to where place() puts them on the 32 by 32 board.
    const cell = big / N, k = ease(p * 1.4);
    board(new Uint8Array(N * N), N, centre, top, big, { grid: true, alpha: k });
    const from = (/** @type {number} */ side) => centre + side * w * 0.3;
    board(FILM_SMALL, 8, from(-1) + (centre + 3 * cell - from(-1)) * k, top + 12 * cell, 8 * cell, { colour: c.mine });
    board(FILM_BIG, 16, from(1) + (centre + 13 * cell - from(1)) * k, top + 8 * cell, 16 * cell, { colour: c.mine });
  } else if (shot === 'prophecy') {
    const side = big * 0.78;
    board(f.start, N, (w - side) / 2, h * 0.05, side, { grid: true });
    const chosen = p > 0.45;
    pill(t('Life continues'), w * 0.28, h * 0.88, c.good, chosen);
    pill(t('Life dies out'), w * 0.72, h * 0.88, c.beep, p > 0.7);
  } else if (shot === 'watch') {
    board(frame(f.world, p), N, centre, top, big, { grid: true });
  } else {
    const k = ease(p * 1.6);
    board(f.world[f.world.length - 1], N, centre, top, big, { grid: true, alpha: 1 - k });
    board([], N, centre, top, big, { tiles: f.tiles, alpha: k });
  }
}

/**
 * The film with its captions and buttons. It starts by itself, silently, once it can be seen, and
 * rests while it can't; calm mode and reduced motion show still pictures that turn at the viewer's pace.
 * @param {HTMLElement} host
 * @param {{ calm: boolean, tip?: (key: string) => string }} options
 * @returns {() => void} stops the film and its music
 */
export function mountExplainer(host, { calm, tip = (key) => key }) {
  const scenes = explainerScenes(), frames = explainerFrames(), length = filmLength(scenes);
  const scope = new AbortController(), { signal } = scope, score = createFilmScore();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let still = calm || reduce.matches, playing = false, seen = false, music = false;
  let at = 0, last = 0, raf = 0, shownIndex = -1;
  /** @param {string} tag @param {string} cls @param {string} [text] */
  const part = (tag, cls, text) => { const n = document.createElement(tag); n.className = cls; if (text) n.textContent = text; return n; };
  /** @param {string} cls @param {string} label @param {() => void} click */
  const button = (cls, label, click) => {
    const b = /** @type {HTMLButtonElement} */ (part('button', 'explainer-' + cls));
    b.type = 'button'; b.dataset.tip = tip('film.' + cls); b.setAttribute('aria-label', label);
    b.addEventListener('click', click, { signal });
    return b;
  };
  const film = part('figure', 'explainer' + (still ? ' is-still' : ''));
  film.setAttribute('role', 'group');
  film.setAttribute('aria-label', t('How to play: a short film'));
  const screen = part('div', 'explainer-screen');
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  const counter = part('span', 'explainer-gen');
  counter.setAttribute('aria-hidden', 'true');
  screen.append(canvas, counter);
  const caption = part('figcaption', 'explainer-caption');
  const number = part('span', 'explainer-number');
  number.dir = 'ltr';
  const title = part('strong', 'explainer-title'), line = part('span', 'explainer-line');
  caption.setAttribute('aria-live', still ? 'polite' : 'off');
  caption.setAttribute('aria-atomic', 'true');
  caption.append(title, line);
  const bar = part('div', 'explainer-bar');
  const play = button('play', t('Play'), () => (playing ? pause() : start(true)));
  const replay = button('replay', t('Replay'), () => { at = 0; shownIndex = -1; if (still) paint(); else start(true); });
  const sound = button('sound', t('Music'), toggleMusic);
  sound.setAttribute('aria-pressed', 'false');
  const dots = part('div', 'explainer-dots');
  dots.setAttribute('role', 'group');
  dots.setAttribute('aria-label', t('Scenes'));
  const dotButtons = scenes.map((scene, i) => {
    const dot = button('dot', (i + 1) + '. ' + scene.title, () => { seen = true; at = sceneStart(scenes, i) + 0.01; shownIndex = -1; paint(); });
    dot.append(part('span', 'explainer-fill'), String(i + 1));
    dots.append(dot);
    return dot;
  });
  // Longer translations and later captions must not move the controls under the player's finger.
  bar.append(number, play, sound, replay, dots);
  film.append(screen, bar, caption);
  host.replaceChildren(film);

  let colourSet = colours();
  function size() {
    const box = screen.getBoundingClientRect(), ratio = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(box.width * ratio)), height = Math.max(1, Math.round(box.height * ratio));
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  }
  function paint() {
    if (!ctx) return;
    size();
    const { index, progress } = sceneAt(scenes, still ? sceneStart(scenes, sceneAt(scenes, at).index) + scenes[sceneAt(scenes, at).index].seconds * 0.999 : at);
    const scene = scenes[index];
    drawExplainer(ctx, canvas.width, canvas.height, frames, scene.shot, progress, colourSet);
    if (index !== shownIndex) {
      shownIndex = index;
      number.textContent = (index + 1) + ' / ' + scenes.length;
      title.textContent = scene.title; line.textContent = scene.line;
      caption.classList.remove('is-new'); void caption.offsetWidth; caption.classList.add('is-new');
      dotButtons.forEach((dot, i) => dot.setAttribute('aria-current', String(i === index)));
    }
    dotButtons.forEach((dot, i) => {
      const fill = /** @type {HTMLElement} */ (dot.firstElementChild);
      fill.style.inlineSize = (i < index ? 100 : i > index ? 0 : still ? 100 : progress * 100) + '%';
    });
    const gen = Math.min(frames.world.length - 1, Math.floor(progress * frames.world.length));
    const watching = scene.shot === 'watch';
    counter.textContent = watching ? t('Generation {g}: {n} cells alive.', { g: gen, n: population(frames.world[gen]) }) : '';
    counter.hidden = !watching;
  }
  /** @param {number} now */
  function tick(now) {
    if (!playing) return;
    at += Math.min(0.1, (now - last) / 1000); last = now;
    if (at >= length) { at = length - 0.001; paint(); pause(); return; }
    paint();
    raf = requestAnimationFrame(tick);
  }
  /** @param {boolean} [asked] */
  function start(asked = false) {
    seen = true;
    if (still) {
      // Still pictures: Play turns to the next one.
      const { index } = sceneAt(scenes, at);
      at = sceneStart(scenes, (index + 1) % scenes.length) + 0.01;
      paint();
      return;
    }
    if (at >= length - 0.01) { at = 0; shownIndex = -1; }
    playing = true; last = performance.now();
    film.classList.add('is-playing');
    play.setAttribute('aria-label', t('Pause'));
    cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
    if (asked && music) void score.start('lullaby');
  }
  function pause() {
    playing = false; cancelAnimationFrame(raf);
    film.classList.remove('is-playing');
    play.setAttribute('aria-label', t(still ? 'Next' : 'Play'));
  }
  function toggleMusic() {
    music = !music;
    sound.setAttribute('aria-pressed', String(music));
    if (music) void score.start('lullaby').then((ok) => { if (!ok) { music = false; sound.setAttribute('aria-pressed', 'false'); } });
    else score.stop();
  }
  if (still) {
    play.setAttribute('aria-label', t('Next'));
    film.classList.add('is-still');
  }
  reduce.addEventListener('change', () => {
    still = reduce.matches || document.documentElement.classList.contains('slow');
    seen = true;
    pause();
    film.classList.toggle('is-still', still);
    caption.setAttribute('aria-live', still ? 'polite' : 'off');
    paint();
  }, { signal });
  // Start silently once at least half of the film can be seen; rest while it is scrolled away or the tab is hidden.
  const watch = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    const entry = entries[entries.length - 1];
    if (!entry.isIntersecting || document.hidden) { if (playing) pause(); }
    else if (!seen && !still && entry.intersectionRatio >= 0.5) start();
  }, { threshold: [0, 0.5] }) : null;
  watch?.observe(film);
  if (!watch && !still && !document.hidden) start();
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); score.stop(); music = false; sound.setAttribute('aria-pressed', 'false'); } }, { signal });
  const resize = 'ResizeObserver' in window ? new ResizeObserver(() => paint()) : null;
  resize?.observe(screen);
  const theme = new MutationObserver(() => { colourSet = colours(); paint(); });
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
  paint();
  return () => { pause(); score.stop(); scope.abort(); watch?.disconnect(); resize?.disconnect(); theme.disconnect(); film.remove(); };
}
