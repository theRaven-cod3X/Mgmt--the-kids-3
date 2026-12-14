/// <reference path="./types.d.ts" />
import { MUSIC_TRACK_URL } from './config.js';

// Every sound in the game is a beep made here in the browser: no audio files, unless the owner sets MUSIC_TRACK_URL.
// The background music is played by a tiny game of Life. Each column of an 8 x 16 board is a beat and each
// living cell in it is a note, so the tune grows, drifts and settles the way the game does.
// Nothing sounds until the player switches music on.

// The tune now sits in the middle of the range: C major pentatonic, low row to high row, one octave up from before.
const SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
// The soul of the tune is Slovakia: a Dorian line with a raised sixth, as in Slovak folk songs. Every other bar.
const SOUL = [440.0, 493.88, 523.25, 587.33, 659.25, 739.99, 783.99, 880.0];
// The heart is Czechia: the bright major of the bells and the lullabies. The brain is the Game of Life that picks the notes.
// Christmas bells on the off beats: bright, high, and a little bit of a jingle.
const BELLS = [1567.98, 2093.0, 1760.0, 2349.32];
// The boops underneath follow a simple Christmas round: C, G, A, F, one chord per bar.
const BASS = [130.81, 98.0, 110.0, 87.31];
const ROWS = 8, COLS = 16, BEAT = 0.3; // seconds per column

/** @param {ArrayLike<number>} cells an 8 x 16 board, 0 or 1 per cell @returns {Uint8Array} */
export function lifeStep(cells) {
  const out = new Uint8Array(ROWS * COLS);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) n += cells[((y + dy + ROWS) % ROWS) * COLS + ((x + dx + COLS) % COLS)];
    out[y * COLS + x] = n === 3 || (cells[y * COLS + x] && n === 2) ? 1 : 0;
  }
  return out;
}

// Builds the instrument on any audio context (a live one in the browser, an offline one in tests).
/** @typedef {{ length?: number, loud?: number, shape?: OscillatorType, octave?: number }} BeepOptions */
/**
 * @typedef {object} Instrument
 * @property {(frequency: number, when: number, options?: BeepOptions) => void} beep
 * @property {(when: number) => void} playColumn
 * @property {GainNode} master
 */
/** @param {BaseAudioContext} ctx @param {() => number} [random] @returns {Instrument} */
export function createInstrument(ctx, random = Math.random) {
  const master = ctx.createGain(); master.gain.value = 0.4; // the player's volume is applied on top by sound.setVolume
  const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 2600;
  const echo = ctx.createDelay(1); echo.delayTime.value = BEAT * 1.5;
  const feedback = ctx.createGain(); feedback.gain.value = 0.3;
  const wet = ctx.createGain(); wet.gain.value = 0.28;
  tone.connect(master); tone.connect(echo); echo.connect(feedback); feedback.connect(echo); echo.connect(wet); wet.connect(master);
  master.connect(ctx.destination);

  // One beep: a soft sine with a quiet octave above it, a quick rise and a long fade.
  /** @param {number} frequency @param {number} when @param {BeepOptions} [options] */
  function beep(frequency, when, { length = 0.7, loud = 0.5, shape = 'sine', octave = 0.18 } = {}) {
    const start = Math.max(when, ctx.currentTime);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(loud, start + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, start + length);
    env.connect(tone);
    for (const [ratio, level] of [[1, 1], [2, octave]]) {
      const osc = ctx.createOscillator(), part = ctx.createGain();
      osc.type = shape; osc.frequency.value = frequency * ratio; osc.detune.value = (random() - 0.5) * 10; // never quite in tune twice
      part.gain.value = level;
      osc.connect(part); part.connect(env);
      osc.start(start); osc.stop(start + length + 0.05);
    }
  }

  /** @type {Uint8Array | null} */
  let cells = null;
  /** @type {Uint8Array | null} */
  let before = null;
  let column = 0, bar = 0;
  const seed = () => { cells = Uint8Array.from({ length: ROWS * COLS }, () => (random() < 0.3 ? 1 : 0)); before = null; };
  // Schedules one column of the music at the given time and moves on.
  /** @param {number} when */
  function playColumn(when) {
    if (!cells) seed();
    const board = /** @type {Uint8Array} */ (cells); // seed() has just filled it
    // The boops: a square wave, low and round, on the first and ninth beat of every bar.
    if (column === 0 || column === 8) {
      beep(BASS[bar % BASS.length], when, { length: BEAT * 7.5, loud: column === 0 ? 0.2 : 0.12, shape: 'square', octave: 0.06 });
      if (column === 0) bar++;
    }
    // Sleigh bells: a bright high ting on every other beat, with a second ting a fifth above on every fourth bar.
    if (column % 2 === 1) beep(BELLS[(bar + (column >> 1)) % BELLS.length], when + 0.01, { length: 0.35, loud: 0.16, shape: 'triangle', octave: 0.3 });
    if (column === 6 && bar % 4 === 0) beep(BELLS[3], when, { length: 0.5, loud: 0.2, shape: 'triangle', octave: 0.3 });
    /** @type {number[]} */
    const alive = [];
    for (let y = 0; y < ROWS; y++) if (board[y * COLS + column]) alive.push(y);
    // At most two notes a beat, the lowest and the highest alive, and now and then a rest.
    const notes = alive.length > 2 ? [alive[0], alive[alive.length - 1]] : alive;
    const scale = bar % 2 === 0 ? SCALE : SOUL; // heart and soul take turns; the board chooses which notes sound
    for (const row of notes) if (random() < 0.85) beep(scale[ROWS - 1 - row], when + random() * 0.018, { length: 0.5 + random() * 0.5, loud: 0.26 + random() * 0.2, shape: 'triangle' });
    if (++column === COLS) {
      column = 0;
      const next = lifeStep(board);
      const count = next.reduce((a, b) => a + b, 0), same = (/** @type {Uint8Array} */ a, /** @type {Uint8Array | null} */ b) => b && a.every((v, i) => v === b[i]);
      if (count < 5 || same(next, board) || same(next, before)) seed(); // died, froze or started to blink: begin a new tune
      else { before = board; cells = next; }
    }
  }
  return { beep, playColumn, master };
}

/** @type {AudioContext | null} */
let ctx = null;
/** @type {Instrument | null} */
let instrument = null;
/** @type {ReturnType<typeof setInterval> | null} */
let timer = null;
let nextTime = 0, on = false;
let level = 50; // music volume, 0 to 100
/** @type {HTMLAudioElement | null} */
let track = null; // the owner's own music file, when MUSIC_TRACK_URL is set
const fraction = () => level / 100;

// Runs only while music is on, so the context and the instrument exist.
function schedule() {
  while (nextTime < /** @type {AudioContext} */ (ctx).currentTime + 0.4) { /** @type {Instrument} */ (instrument).playColumn(nextTime); nextTime += BEAT; }
}

export const sound = {
  isOn: () => on,
  volume: () => level,
  // Applies at once to the synth tune, the short signals and the owner's track.
  /** @param {number | string} percent */
  setVolume(percent) {
    level = Math.min(100, Math.max(0, Math.round(Number(percent)) || 0));
    if (instrument) instrument.master.gain.value = 0.8 * fraction(); // 0.8 at 100 percent, so the default of 50 is the old level
    if (track) track.volume = fraction();
  },
  // Must be called from a click or key press: browsers only allow sound to start that way.
  /** @returns {Promise<boolean>} whether sound started */
  async turnOn() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return false;
    if (!ctx) { ctx = new AudioContextClass(); instrument = createInstrument(ctx); instrument.master.gain.value = 0.8 * fraction(); }
    const live = ctx;
    await live.resume();
    if (MUSIC_TRACK_URL) {
      if (!track) { track = new window.Audio(MUSIC_TRACK_URL); track.loop = true; }
      track.volume = fraction();
      try { await track.play(); } catch { return false; }
    } else {
      nextTime = live.currentTime + 0.1;
      clearInterval(/** @type {ReturnType<typeof setInterval>} */ (timer));
      timer = setInterval(schedule, 120);
    }
    on = true;
    return true;
  },
  turnOff() {
    on = false;
    clearInterval(/** @type {ReturnType<typeof setInterval>} */ (timer)); // clearInterval(null) does nothing
    if (track) track.pause();
    if (ctx) ctx.suspend();
  },
  // Short signals, only heard while music is on.
  /** @param {boolean} playerAhead */
  lead(playerAhead) { // the lead changes while the board runs
    if (!on) return;
    const t = /** @type {AudioContext} */ (ctx).currentTime + 0.02; // music is on, so the context exists
    const [a, b] = playerAhead ? [523.25, 783.99] : [392.0, 293.66]; // up when the player takes the lead, down when Pip does
    const play = /** @type {Instrument} */ (instrument);
    play.beep(a, t, { length: 0.18, loud: 0.5, shape: 'triangle' });
    play.beep(b, t + 0.12, { length: 0.3, loud: 0.5, shape: 'triangle' });
  },
  /** @param {boolean} playerWon */
  verdict(playerWon) {
    if (!on) return;
    const t = /** @type {AudioContext} */ (ctx).currentTime + 0.05;
    const notes = playerWon ? [523.25, 659.25, 783.99, 1046.5] : [392.0, 329.63, 261.63];
    notes.forEach((f, i) => /** @type {Instrument} */ (instrument).beep(f, t + i * 0.14, { length: 0.45, loud: 0.55, shape: 'triangle' }));
  },
  /** @param {number} row @param {number} rows */
  tap(row, rows) { // a cell switched on or off while drawing
    if (!on) return;
    /** @type {Instrument} */ (instrument).beep(SCALE[Math.min(7, Math.floor(((rows - 1 - row) / rows) * 8))], /** @type {AudioContext} */ (ctx).currentTime, { length: 0.16, loud: 0.3 });
  },
};

// Quiet when the page is in the background.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!ctx || !on) return;
    if (document.hidden) { ctx.suspend(); if (track) track.pause(); } else { ctx.resume(); if (track) track.play().catch(() => {}); }
  });
}
