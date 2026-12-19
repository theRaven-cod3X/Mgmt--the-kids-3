// No identity, provider, wall-clock event stream or raw quiz answers. An unlocked adult's
// player record may keep this book. Guests and youth receive an in-memory book only.
import { isArcadeGame, isNewGame, challengeDay, verifyRound, movesOf, CLASSICS, EXTRA } from './arcade-rules.js';
/** @typedef {import('./arcade-types.js').Round} Round */
/** @typedef {import('./arcade-types.js').VerifiedRound} VerifiedRound */
/** @typedef {'solo'|'daily'|'relaxed'|'pip'|'beep'|'yesterday'|'challenge'} Mode */
/** @typedef {{round:Round, mode:Mode, seconds:number, target?:number}} Entry */
/** @typedef {{score:number, won:boolean, day:number, seconds:number, game:string, relaxed:boolean, mode:Mode, stats:Record<string,number>}} Result */
/** @typedef {{version:1, recent:Result[], best:Record<string,Result>, totals:Record<string,{plays:number,wins:number,seconds:number}>, last:Record<string,Entry>, pending:Record<string,Entry>}} Book */

/** @returns {Book} */
export function emptyBook() {
  return {version:1, recent:[], best:{}, totals:{}, last:{}, pending:{}};
}
const modes = new Set(['solo','daily','relaxed','pip','beep','yesterday','challenge']);
/** @param {unknown} n @param {number} [max] @returns {n is number} */
const count = (n, max = 1e9) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max;
/** @param {unknown} value @param {string} game @param {boolean} done @returns {Entry|null} */
function entry(value, game, done) {
  const x = /** @type {Partial<Entry>|null} */ (value);
  if (!x || !x.mode || !modes.has(x.mode) || !count(x.seconds) ||
      (x.target !== undefined && (!isNewGame(game) || !count(x.target,1e6)))) return null;
  const r = verifyRound(x.round);
  if (!r || r.game !== game || r.done !== done || (!done && !isNewGame(game))) return null;
  return {round:movesOf(r), mode:x.mode, seconds:x.seconds, ...(x.target !== undefined ? {target:x.target} : {})};
}
// Summaries are private history, never evidence for publication. Keep the
// version-one measurements only. Empty quiz metrics cannot carry answers.
/** @type {Record<string, Record<string, number>>} */
const maxima = {
  falling: {flowers:14, chains:13, turns:24}, // nine starter seeds + 24 pairs, at least four per bloom
  beat: {accuracy:100, streak:16, perfect:16},
  mail: {deliveries:3, moves:192, difficulty:3},
  comet: {precision:100, longest:187, points:500}, // five shots, farthest hit within 28 of a target
  seed: {rescued:4, generations:90, population:196}, // four 7 × 7 worlds
  flight: {moves:5, mistakes:3, hearts:3},
  stars: {moves:9, mistakes:4}, rocket: {moves:5, mistakes:2},
  music: {moves:8, mistakes:4}, pairs: {moves:5, mistakes:2},
  ai: {}, family: {},
};
/** @param {Result} row */
function validStats({game, stats:s, relaxed, score, won}) {
  const limits = maxima[game];
  if (!limits || !s || typeof s !== 'object' || Array.isArray(s) ||
      Object.keys(s).length !== Object.keys(limits).length ||
      !Object.entries(limits).every(([key,max]) => Object.hasOwn(s,key) && count(s[key],max))) return false;
  switch (game) {
    case 'ai': case 'family': return relaxed && won && score === 1;
    case 'stars': case 'rocket': case 'music': case 'pairs':
      return s.moves - s.mistakes === (game === 'stars' ? 5 : game === 'music' ? 4 : 3);
    case 'flight': return s.mistakes + s.hearts === 3 && s.moves >= 3 && (s.moves === 5 || !s.hearts);
    case 'falling': return s.turns >= 11 && s.flowers * 4 <= 9 + s.turns * 2 && s.chains <= Math.max(0,s.flowers-1);
    case 'mail': return s.moves >= 3 && s.moves <= (relaxed ? 192 : 120) && s.deliveries <= s.difficulty;
    case 'comet': return s.points === score && s.precision <= s.points && s.points <= 5 * s.precision;
    case 'seed': return s.population >= s.rescued && s.population <= s.rescued * 49;
    case 'beat': {
      const hits = Math.round(s.accuracy * 16 / 100);
      return Math.round(hits * 100 / 16) === s.accuracy && s.streak <= hits && s.perfect <= hits;
    }
    default: return false;
  }
}
/** @param {unknown} raw @returns {Result|null} */
function summary(raw) {
  const r = /** @type {Result} */ (raw);
  if (!r || typeof r.game !== 'string' || !isArcadeGame(r.game) || !count(r.score,1e6) || !count(r.day) ||
      !count(r.seconds) || typeof r.won !== 'boolean' || typeof r.relaxed !== 'boolean' || !modes.has(r.mode) ||
      !validStats(r)) return null;
  const {game, score, day, seconds, won, relaxed, mode, stats} = r;
  return {game, score, day, seconds, won, relaxed, mode, stats:{...stats}};
}

/** Parse an untrusted device save. A damaged entry must not hide another game.
 * @param {unknown} raw @returns {Book} */
export function readBook(raw) {
  const data = /** @type {Partial<Book>|null} */ (raw), book = emptyBook();
  if (data?.version !== 1) return book;
  for (const id of [...CLASSICS, ...EXTRA]) {
    const totals = data.totals?.[id];
    if (totals && count(totals.plays) && count(totals.wins, totals.plays) && count(totals.seconds))
      book.totals[id] = {plays:totals.plays, wins:totals.wins, seconds:totals.seconds};
    for (const key of [id,id+'-relaxed']) {
      const row = summary(data.best?.[key]);
      if (row && category(row) === key) book.best[key] = row;
    }
    const last = entry(data.last?.[id], id, true), pending = entry(data.pending?.[id], id, false);
    if (last) book.last[id] = last;
    if (pending) book.pending[id] = pending;
  }
  if (Array.isArray(data.recent)) for (const item of data.recent.slice(0,120)) {
    const row = summary(item);
    if (row) book.recent.push(row);
  }
  return book;
}

/** @param {Pick<Result,'game'|'relaxed'>} r */
export const category = r => r.game + (r.relaxed ? '-relaxed' : '');
/** @param {Book} book @param {VerifiedRound} r @param {Mode} mode @param {number} seconds @param {number} [target] */
export function finish(book, r, mode, seconds, target) {
  if (!modes.has(mode) || !count(seconds) || (target !== undefined && (!isNewGame(r.game) || !count(target,1e6))))
    throw Error('Invalid round details');
  // Rebuild a fresh result before touching the book, even for an imported
  // round. Only the bounded move list determines its score and metrics.
  const {game, version, relaxed, seed, actions} = r;
  const checked = verifyRound({game, version, relaxed, seed, actions});
  if (!r.done || !checked?.done) throw Error('Incomplete round');
  const {score, won, stats} = checked, key = category(checked);
  const record = {game, score, won, stats, relaxed, day:challengeDay(), mode, seconds};
  const previous = book.best[key];
  const improved = !previous || score > previous.score;
  if (improved) book.best[key] = record;
  const totals = book.totals[game] ??= {plays:0,wins:0,seconds:0};
  totals.plays++; totals.wins += Number(won); totals.seconds += seconds;
  book.recent.unshift(record);
  if (book.recent.length > 120) book.recent.pop();
  book.last[game] = {round:movesOf(checked), mode, seconds, ...(target !== undefined ? {target} : {})};
  delete book.pending[game];
  return improved;
}
/** @param {Book} book @param {string} game @param {string} period @param {boolean} relaxed @param {number} [day] */
export function localScores(book, game, period, relaxed, day = challengeDay()) {
  const start = period === 'today' ? day : period === 'week' ? day - ((day+3)%7) : 0;
  const rows = book.recent.filter(x => x.game === game && x.relaxed === relaxed && x.day >= start && x.day <= day);
  const best = book.best[category({game,relaxed})];
  if (best && best.day >= start && best.day <= day && !rows.some(x=>x.day===best.day && x.score===best.score)) rows.push(best);
  return rows.sort((a,b) => b.score-a.score || b.day-a.day).slice(0,20);
}
