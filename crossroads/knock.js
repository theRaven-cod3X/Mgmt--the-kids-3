// The secret knock that a pilot and Pip share: eight beats, each with a knock or without. A tap counts for the nearest beat
// and the moment itself is thrown away, because the exact rhythm of a hand can recognise a person and eight beats cannot.
// It is a game and opens nothing: the passport's lock is its PIN.
import { tone } from './tour-kit.js';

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
