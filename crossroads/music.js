// The muse and the music (malign.io/music.html): a playlist of tunes, each played live by a tiny Game of Life, the
// way the game's own music is made (public/sound.js): every column of an 8 by 16 board is a beat, every living cell in
// it a note. When the board has been played through, the rules of Life make the next one. No audio files, nothing
// fetched, nothing kept: nothing sounds until a visitor presses play.

import { seasonLine } from './season.js';
import { SAUL, artSvg } from './heroes.js';

const ROWS = 8, COLS = 16;
// The scales, low row to high row. The pentatonic of the game; the Slovak soul (Dorian with a raised sixth); Mars, low.
const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
const SOUL = [440.0, 493.88, 523.25, 587.33, 659.25, 739.99, 783.99, 880.0];
const LOW = PENTA.map((f) => f / 2);
const BELLS = [1567.98, 2093.0, 1760.0, 2349.32];
const BASS = [130.81, 98.0, 110.0, 87.31];

/** @typedef {{ name: string, line: string, scale: number[], beat: number, seed: string, bells?: boolean, shape?: OscillatorType }} Track */
/** Each seed is the first board, written as rows of dots and hashes. @type {Track[]} */
export const TRACKS = [
  { name: 'For Saul', line: 'A heart of cells, and the Slovak soul', scale: SOUL, beat: 0.38, seed: '................|..##.##.........|.#######........|.#######........|..#####.........|...###..........|....#...........|................' },
  { name: 'Pip’s lullaby', line: 'Three blinkers, rocking on Mars', scale: PENTA, beat: 0.36, seed: '................|..###.....###...|................|................|......###.......|................|................|................' },
  { name: 'Christmas bells', line: 'Two gliders, and the bells between the beats', scale: PENTA, beat: 0.3, bells: true, seed: '.#..............|..#.......#.....|###........#....|..........###...|................|................|................|................' },
  { name: 'Mars at night', line: 'The acorn, slow and low', scale: LOW, beat: 0.5, shape: 'triangle', seed: '................|................|.....#..........|.......#........|....##..###.....|................|................|................' },
  { name: 'Beep bets the other way', line: 'The R-pentomino, quick, never the same twice', scale: PENTA, beat: 0.22, shape: 'square', seed: '................|................|.......##.......|......##........|.......#........|................|................|................' },
];

/** @param {string} seed */
const board = (seed) => Uint8Array.from(seed.split('|').join(''), (c) => (c === '#' ? 1 : 0));
/** One step of Life on the wrapping 8 by 16 board. @param {Uint8Array} cells */
export function lifeStep(cells) {
  const out = new Uint8Array(ROWS * COLS);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) n += cells[((y + dy + ROWS) % ROWS) * COLS + ((x + dx + COLS) % COLS)];
    out[y * COLS + x] = n === 3 || (cells[y * COLS + x] && n === 2) ? 1 : 0;
  }
  return out;
}

if (typeof document !== 'undefined') {
  const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
  $('season').textContent = seasonLine();
  // Saul's shrine: the note in its little shrine, drawn in cells that come alive, as on the heroes' pages.
  $('shrine').innerHTML = artSvg(SAUL, 'h-art m-shrine-art');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const grid = $('grid'), list = $('playlist'), now = $('now'), said = $('said'), play = $('play');
  const squares = Array.from({ length: ROWS * COLS }, () => { const s = document.createElement('span'); grid.append(s); return s; });
  /** @type {AudioContext | null} */
  let ctx = null;
  /** @type {GainNode | null} */
  let master = null;
  let at = 0, cells = board(TRACKS[0].seed), column = 0, bars = 0, timer = 0, playing = false;
  const BARS = 8; // boards played before the next tune

  const draw = () => squares.forEach((s, i) => { s.className = (cells[i] ? 'on' : '') + (i % COLS === column && playing ? ' beat' : ''); });
  /** @param {number} frequency @param {number} when @param {number} [loud] @param {number} [length] @param {OscillatorType} [shape] */
  const beep = (frequency, when, loud = 0.4, length = 0.7, shape = 'sine') => {
    if (!ctx || !master) return;
    const env = ctx.createGain(), osc = ctx.createOscillator();
    env.gain.setValueAtTime(0.0001, when); env.gain.exponentialRampToValueAtTime(loud, when + 0.012); env.gain.exponentialRampToValueAtTime(0.0001, when + length);
    osc.type = shape; osc.frequency.value = frequency; osc.detune.value = (Math.random() - 0.5) * 10;
    osc.connect(env); env.connect(master); osc.start(when); osc.stop(when + length + 0.05);
  };
  const tick = () => {
    if (!ctx) return;
    const track = TRACKS[at], when = ctx.currentTime + 0.05;
    let notes = 0;
    for (let y = 0; y < ROWS; y++) if (cells[y * COLS + column]) { if (notes++ < 3) beep(track.scale[ROWS - 1 - y], when, 0.22, 0.8, track.shape); }
    if (column % 4 === 0) beep(BASS[(bars % 4)], when, 0.3, 1.2, 'triangle');
    if (track.bells && column % 4 === 2) beep(BELLS[(column / 4 + bars) % 4 | 0], when, 0.08, 0.5);
    draw();
    column++;
    if (column >= COLS) {
      column = 0; bars++;
      const nextCells = lifeStep(cells);
      // A board that died out or stands still starts again from the tune's own seed.
      cells = nextCells.some(Boolean) && nextCells.some((c, i) => c !== cells[i]) ? nextCells : board(track.seed);
      if (bars >= BARS) { choose((at + 1) % TRACKS.length, true); return; }
    }
    timer = window.setTimeout(tick, track.beat * 1000);
  };
  const paintBar = () => {
    play.setAttribute('aria-pressed', String(playing));
    play.setAttribute('aria-label', playing ? 'Stop the music' : 'Play the music');
    play.classList.toggle('busy', playing);
    play.innerHTML = playing ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5 L19 12 L8 19 Z"/></svg>';
    for (const [i, li] of [...list.children].entries()) /** @type {HTMLElement} */ (li.firstElementChild).setAttribute('aria-current', String(i === at));
    now.textContent = `${TRACKS[at].name}: ${TRACKS[at].line}`;
    document.body.classList.toggle('m-playing', playing && !calm);
  };
  /** @param {number} i @param {boolean} [keepPlaying] */
  function choose(i, keepPlaying = playing) {
    clearTimeout(timer);
    at = i; cells = board(TRACKS[at].seed); column = 0; bars = 0;
    playing = keepPlaying;
    paintBar(); draw();
    if (playing) { said.textContent = `Now playing: ${TRACKS[at].name}.`; tick(); }
  }
  const toggle = async () => {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain(); master.gain.value = 0.35;
      const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 2600;
      master.connect(tone); tone.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') await ctx.resume();
    playing = !playing;
    clearTimeout(timer);
    paintBar(); draw();
    said.textContent = playing ? `Now playing: ${TRACKS[at].name}.` : 'The music stopped.';
    if (playing) tick();
  };
  TRACKS.forEach((track, i) => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = '<b></b><small></small>';
    /** @type {HTMLElement} */ (b.children[0]).textContent = track.name;
    /** @type {HTMLElement} */ (b.children[1]).textContent = track.line;
    b.addEventListener('click', () => { if (!playing) { choose(i, false); void toggle(); } else choose(i, true); });
    li.append(b); list.append(li);
  });
  play.addEventListener('click', () => void toggle());
  $('prev').addEventListener('click', () => choose((at + TRACKS.length - 1) % TRACKS.length));
  $('next').addEventListener('click', () => choose((at + 1) % TRACKS.length));
  // A page in the background or closed: the music stops, so it never plays on where nobody listens.
  addEventListener('pagehide', () => { if (playing) void toggle(); });
  paintBar(); draw();
}
