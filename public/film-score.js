/// <reference path="./types.d.ts" />
import { createInstrument, lifeStep, sound } from './sound.js';

// Two arrangements of the boards on Music for SAUL. The game also runs offline on
// Android, so it carries the short scores locally. Play one octave below the originals.
const themes = {
  lullaby: {
    rows: ['', '..###.....###', '', '', '......###'],
    scale: [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51],
    bass: [130.81, 110, 98],
  },
  heart: {
    rows: ['', '..##.##', '.#######', '.#######', '..#####', '...###', '....#'],
    scale: [440, 493.88, 523.25, 587.33, 659.25, 739.99, 783.99, 880],
    bass: [110, 98, 110],
  },
};
/** @typedef {keyof typeof themes} Theme */
const BEAT = 0.375; // Three bars of 16 beats make an 18-second phrase.

/** @param {Theme} theme @param {ReturnType<typeof createInstrument>} instrument */
function phrase(theme, { beep }) {
  const { rows, scale, bass } = themes[theme];
  const seed = Uint8Array.from({ length: 128 }, (_, i) => rows[Math.floor(i / 16)]?.[i % 16] === '#' ? 1 : 0);
  const second = lifeStep(seed);
  const boards = [seed, second, lifeStep(second)];
  const warm = theme === 'heart';
  let beat = 0;
  /** @param {number} when */
  return (when) => {
    const bar = Math.floor(beat / 16), col = beat % 16;
    beat = (beat + 1) % 48;
    // A soft broken chord anchors the changing board. A higher last note leads back home.
    if (col % 4 === 0) {
      const base = bass[bar];
      beep(base * (col === 8 ? 1.5 : 1), when, { loud: 0.23, length: 2.8, octave: 0.22 });
      beep(base * (col === 12 ? 4 : 3), when + BEAT * 1.5, { loud: 0.11, length: 1.8 });
    }
    // The heart spans half the board. Stretch it out, tracing the top and bottom
    // of each column in turn. The lullaby's three blinkers open into arpeggios.
    const x = warm ? Math.floor(col / 2) : col;
    const notes = [];
    for (let y = 0; y < 8; y++) if (boards[bar][16 * y + x]) notes.push(scale[7 - y] / 2);
    if (!notes.length) return;
    if (warm) {
      if (col % 2 === 0) beep(notes[0], when, { loud: 0.31, length: 2.6, octave: 0.1 });
      else if (notes.length > 1) beep(notes[notes.length - 1], when, { loud: 0.19, length: 2 });
    } else {
      notes.reverse().forEach((note, i) => beep(note, when + i * 0.115,
        { loud: col % 4 === 2 ? 0.28 : 0.19, length: bar === 2 ? 2.4 : 1.6, octave: 0.2 }));
    }
  };
}

// The film owns a separate audio context so closing it cancels even the notes
// already scheduled in Web Audio. Only a press of the film's sound control starts it.
export function createFilmScore() {
  /** @type {AudioContext | null} */
  let active = null;
  /** @type {ReturnType<typeof setInterval> | undefined} */
  let timer;
  function stop() {
    clearInterval(timer);
    const old = active;
    active = null;
    if (old && old.state !== 'closed') void old.close().catch(() => {});
  }

  /** @param {Theme} theme @returns {Promise<boolean>} */
  async function start(theme) {
    stop();
    if (typeof window === 'undefined' || document.hidden) return false;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return false;
    let pending = null;
    try {
      const ctx = new Audio();
      active = pending = ctx;
      if (ctx.state === 'suspended') await ctx.resume();
      if (active !== ctx) return false;
      if (document.hidden || ctx.state !== 'running') { stop(); return false; }
      if (sound.isOn()) sound.turnOff();
      const instrument = createInstrument(ctx);
      const play = phrase(theme, instrument);
      let next = ctx.currentTime + 0.04;
      const schedule = () => {
        if (active !== ctx) return;
        if (document.hidden || sound.isOn() || ctx.state !== 'running') { stop(); return; }
        instrument.master.gain.value = 0.008 * sound.volume();
        // Use the audio clock for timing. Never catch up a stalled tab in one loud chord.
        const now = ctx.currentTime;
        next = Math.max(now, next);
        while (next < now + 0.45) { play(next); next += BEAT; }
      };
      schedule();
      timer = setInterval(schedule, 120);
      return true;
    } catch {
      if (active === pending) stop();
      return false;
    }
  }
  return { start, stop };
}
