// A city on a land that the player holds on the chain. It is played like every other, in the browser, and each move is
// written down (moves.js). Only when the player saves are the moves handed in, and every validator plays them again.
import { fresh } from './city-rules.js';
import { folkOf } from './folk.js';
import { polisOf } from './polis.js';

/** A new camp on a land of the chain, as every validator founds it. `on` is { planet, land }. */
export function found(on, seed) {
  const c = fresh(); c.chain = { ...on }; folkOf(c, seed); c.folk.next = c.minutes + 60; polisOf(c);
  return c;
}
/** What the chain keeps of a city: everything but the stories, the news and what Pip has said already. For the tests. */
export function bare(city) {
  const drop = new Set(['chain', 'mosaic', 'gifts', 'log', 'story', 'facts', 'verdict', 'heard', 'tried', 'rest', 'did', 'say', 'words', 'own', 'end', 'why', 'seen', 'ready', 'word']);
  const lean = (v) => {
    if (Array.isArray(v)) return v.map((o) => lean(o));
    if (!v || typeof v !== 'object') return v;
    const out = {}; for (const [k, o] of Object.entries(v)) { if ((drop.has(k) && !(k === 'rest' && 'kind' in v)) || (k === 'judged' && Array.isArray(o))) continue; const n = lean(o); if (n !== undefined && n !== null && n !== 0 && n !== false && n !== '' && !(typeof n === 'object' && !Object.keys(n).length)) out[k] = n; }
    return out;
  };
  return lean(city);
}
