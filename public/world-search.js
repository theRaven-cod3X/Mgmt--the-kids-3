// Looks for a number that keeps a bigger board changing long enough, away from the page so the board stays quick.
// It works only on this computer: it asks for nothing and sends nothing but its answer to the page that started it.
import { tryNumber } from './world-rules.js';

/** @param {MessageEvent<import('./world-rules.js').Puzzle>} event */
globalThis.onmessage = ({ data }) => {
  // A new start for everyone who looks, so two computers do not walk the same way.
  const from = crypto.getRandomValues(new Uint32Array(1))[0];
  for (let k = 0; ; k++) {
    const number = from + k, { ok } = tryNumber(data, number);
    globalThis.postMessage({ number, ok });
    if (ok) return;
  }
};
