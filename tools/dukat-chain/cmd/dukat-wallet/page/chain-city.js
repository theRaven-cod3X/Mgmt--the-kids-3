// A city on a land that the player holds on the chain. It is played like every other, in the browser, and each move is
// written down (moves.js). Only when the player saves are the moves handed in, and every validator plays them again.
import { fresh, read } from './city-rules.js';
import { folkOf } from './folk.js';
import { polisOf } from './polis.js';

/** A new camp on a land of the chain, as every validator founds it. `on` is { planet, land }. */
export function found(on, seed) {
  const c = fresh(); c.chain = { ...on }; folkOf(c, seed); c.folk.next = c.minutes + 60; polisOf(c);
  return c;
}
/** The city as the chain handed it over, ready to be played on. Null if it can't be read. */
export function revive(on, view) {
  const c = read(JSON.stringify(view)); if (!c) return null;
  c.chain = { ...on }; folkOf(c); polisOf(c); return c;
}
/** What the chain keeps of a city: everything but the stories, the news and what Pip has said already. */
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
/** When what a block draws for a city counts: at a midnight, `ahead` days after the save or a little later (Draw in realm/city). */
export const turnAt = (minutes, ahead) => Math.ceil((minutes + ahead * 1440) / 1440) * 1440;
/** If the chain came to the same city. What it has drawn for later is news to the page. */
export function alike(a, b) {
  const steady = (v) => (Array.isArray(v) ? `[${v.map(steady)}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${k}:${steady(v[k])}`)}}` : JSON.stringify(v));
  const core = (c) => { const { turn, ...rest } = bare(c); return steady(rest); };
  return core(a) === core(b);
}
