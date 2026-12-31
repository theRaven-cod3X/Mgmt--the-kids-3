// The secret knock that a pilot and Pip share: eight beats, each with a knock or without. A tap counts for the nearest beat
// and the moment itself is thrown away, because the exact rhythm of a hand can recognise a person and eight beats cannot.
// It is a game and opens nothing: the passport's lock is its PIN.
import { SCALE, tone } from './tour-kit.js';

export const BEATS = 8, BEAT = 240;
/** The beat a tap belongs to. @param {number} since milliseconds after the first knock @returns {number} 0 to 7 */
export const beatOf = (since) => Math.max(0, Math.min(BEATS - 1, Math.round(since / BEAT)));
/** @param {number} knock @param {number} beat */
export const has = (knock, beat) => (knock >> beat & 1) === 1;
/** One knock on wood; only ever after the visitor's own tap. */
export function rap() { tone(196, .07, .2); tone(98, .11, .25); }

/** Knock it back. @param {number} knock @param {(beat: number) => void} show the beat that sounds now, and -1 at the end
 * @param {boolean} [aloud] @returns {() => void} what stops it */
export function playKnock(knock, show, aloud = true) {
  let beat = 0, timer = 0;
  const next = () => {
    if (beat === BEATS) { show(-1); return; }
    show(beat);
    if (aloud && has(knock, beat)) rap();
    beat++;
    timer = window.setTimeout(next, BEAT);
  };
  next();
  return () => clearTimeout(timer);
}

// ---------- the pilot's own melody ----------
// Sixteen beats that a pilot drew in the passport, each one of five notes or a rest. It is as long as the countdown and the lift-off.
export const NOTES = 5, PACE = 300;
/** One note of a melody, 1 to 5; 0 is a rest. @param {number} note */
export function sing(note) { if (note > 0 && note <= NOTES) tone(SCALE[note + 1], .34); }
/** Play a melody once; only ever after the visitor's own tap. It stops by itself when the page goes out of sight.
 * @param {string} tune @param {(beat: number) => void} [show] the beat that sounds now, and -1 at the end @returns {() => void} what stops it */
export function playTune(tune, show = () => {}) {
  let beat = 0, timer = 0;
  const next = () => {
    if (beat === tune.length || document.hidden) { show(-1); return; }
    show(beat);
    sing(Number(tune[beat++]));
    timer = window.setTimeout(next, PACE);
  };
  if (tune) next();
  return () => { clearTimeout(timer); show(-1); };
}
