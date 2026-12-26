// Looks for a drawing that beats Pip nearly every time, and measures how a beginner does against him.
//   node scripts/try-pip.mjs [SECONDS] [SEED]
// The search uses every processor for so long (60 seconds unless you say otherwise): it plays many drawings, changes the
// best ones a little and goes on with whatever wins more. The winner then plays new matches, so luck does not count.
// Aim: nothing above 70%, and a beginner between 40 and 55%.
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { COUNTS, MOST, ending, lastSquares, pipAnswers, squarePoints, together } from '../public/duel.js';
import { population, step } from '../public/life.js';
import { dice } from '../public/world-rules.js';

/** @typedef {{ small: Uint8Array, big: Uint8Array }} Drawing */
/** @typedef {(n: number) => number} Pick a whole number from 0 to n - 1 */
/** What somebody can say: always the same, or what the bigger board showed when Pip's squares had joined it. */
export const ANSWERS = /** @type {const} */ ([...COUNTS, 'board']);

/** @param {number} seed @returns {Pick} */
export const picker = (seed) => { const roll = dice(seed); return (n) => Math.floor(roll() * n); };
const MENU = [['##', '##'], ['###'], ['.#.', '..#', '###'], ['.##', '##.', '.#.']]; // what a beginner taps
const MORE = [...MENU, ['###', '.#.'], ['###', '#..'], ['#.', '##'], ['.#.....', '...#...', '##..###'], ['.###', '###.'], ['#####'], ['##########']];

/** @param {Uint8Array} board @param {readonly string[]} rows @param {Pick} pick */
function put(board, rows, pick) {
  const n = Math.sqrt(board.length), left = pick(n), top = pick(n), turns = pick(4);
  for (let k = 0; k < turns; k++) { const was = rows; rows = [...was[0]].map((_, x) => was.map((r) => r[x]).reverse().join('')); }
  rows.forEach((row, dy) => [...row].forEach((c, dx) => { if (c === '#' && left + dx < n && top + dy < n) board[(top + dy) * n + left + dx] = 1; }));
}
/** @param {Drawing} d */
const fits = (d) => { const a = population(d.small), b = population(d.big); return a <= MOST.small && b <= MOST.big && a + b >= 3; };
/** @param {(d: Drawing) => void} draw @param {Drawing} [from] @returns {Drawing} */
function until(draw, from) {
  for (;;) {
    const d = { small: from ? from.small.slice() : new Uint8Array(64), big: from ? from.big.slice() : new Uint8Array(256) };
    draw(d);
    if (fits(d)) return d;
  }
}
/** A few shapes by chance on both boards, as a beginner taps them down. @param {Pick} pick */
export const beginner = (pick) => until((d) => {
  for (let k = 1 + pick(3); k; k--) put(d.small, MENU[pick(MENU.length)], pick);
  for (let k = 2 + pick(6); k; k--) put(d.big, MENU[pick(MENU.length)], pick);
});
/** @param {Pick} pick */
const anything = (pick) => until((d) => {
  const kind = pick(3), one = MORE[pick(MORE.length)];
  if (kind < 2) {
    for (let k = pick(4); k; k--) put(d.small, kind ? one : MORE[pick(MORE.length)], pick);
    for (let k = pick(7); k; k--) put(d.big, kind ? one : MORE[pick(MORE.length)], pick);
  } else for (const board of [d.small, d.big]) { const full = pick(45); for (let i = 0; i < board.length; i++) if (pick(100) < full) board[i] = 1; }
});
/** @param {Drawing} from @param {Pick} pick */
const changed = (from, pick) => until((d) => {
  for (let k = 1 + pick(4); k; k--) {
    const board = pick(3) ? d.big : d.small, way = pick(4);
    if (way < 2) board[pick(board.length)] ^= 1;
    else if (way === 2) put(board, MORE[pick(MORE.length)], pick);
    else { const by = 1 + pick(board.length - 1), was = board.slice(); for (let i = 0; i < board.length; i++) board[i] = was[(i + by) % board.length]; }
  }
}, from);

/** The bigger board after its own 12 generations, as the page shows it before anybody foretells. @param {Drawing} d @param {Uint8Array} his */
function shown(d, his) {
  let board = together(d.big, his, 1);
  const start = population(board);
  for (let g = 0; g < 12; g++) board = step(board, 16);
  return ending(start, population(board));
}
/** Plays matches with one drawing and counts for each answer how often it wins. @param {Drawing} d @param {number} matches @param {Pick} pick @param {number[]} won */
export function play(d, matches, pick, won = ANSWERS.map(() => 0)) {
  const drawn = population(d.small) + population(d.big);
  for (let k = 0; k < matches; k++) {
    const pip = pipAnswers(d.small, d.big, pick(2 ** 32)), his = population(pip.big), end = lastSquares(d.small, d.big, pip.big);
    const truth = ending(drawn + his, end.mine + end.his), s = squarePoints(end.mine, end.his, drawn, his);
    const lead = s.you.share + s.you.bonus - s.pip.share - s.pip.bonus - (pip.guess === truth ? 10 : 0), board = shown(d, pip.big);
    ANSWERS.forEach((answer, i) => { if (lead + ((answer === 'board' ? board : answer) === truth ? 10 : 0) > 0) won[i]++; });
  }
  return won;
}

/** @typedef {Drawing & { won: number[], played: number }} Tried */
const best = (/** @type {Tried} */ t) => Math.max(...t.won) / t.played;
/** Looks for the drawing that wins most. @param {number} seed @param {() => boolean} enough @returns {Tried} */
export function search(seed, enough) {
  const pick = picker(seed);
  /** @param {Drawing} d @param {number} n @returns {Tried} */
  const fresh = (d, n) => ({ ...d, won: play(d, n, pick), played: n });
  let pool = Array.from({ length: 40 }, () => fresh(anything(pick), 12));
  const sort = () => { pool.sort((a, b) => best(b) - best(a)); };
  while (!enough()) {
    sort(); pool = pool.slice(0, 16);
    for (const t of pool) if (t.played < 400 && !enough()) { const n = 12 + (t.played >> 2); play(t, n, pick, t.won); t.played += n; }
    sort(); pool = pool.slice(0, 10);
    for (let k = 0; k < 24 && !enough(); k++) pool.push(fresh(k % 4 ? changed(pool[pick(10)], pick) : anything(pick), 12));
  }
  sort();
  return pool.slice(0, 6).map((t) => fresh(t, 100)).sort((a, b) => best(b) - best(a))[0];
}
/** How often a beginner wins, in percent. @param {number} matches @param {number} seed */
export function beginnerWins(matches, seed) {
  const pick = picker(seed), won = ANSWERS.map(() => 0);
  for (let k = 0; k < matches; k++) play(beginner(pick), 1, pick, won);
  return won[ANSWERS.indexOf('board')] / matches * 100;
}

if (!isMainThread && workerData?.pip) {
  const { seed, seconds } = workerData.pip, end = Date.now() + seconds * 1000, found = search(seed, () => Date.now() > end);
  const pick = picker(seed + 1);
  parentPort?.postMessage({ small: found.small, big: found.big, won: play(found, 600, pick), played: 600, beginner: beginnerWins(600, seed + 2) });
} else if (import.meta.url === `file://${process.argv[1]}`) {
  const seconds = Number(process.argv[2] ?? 60), seed = Number(process.argv[3] ?? 1);
  const all = await Promise.all(Array.from({ length: availableParallelism() }, (_, i) => new Promise((done, fail) => {
    new Worker(new URL(import.meta.url), { workerData: { pip: { seed: seed * 1000 + i * 10, seconds } } }).once('message', done).once('error', fail);
  })));
  const top = all.sort((a, b) => best(b) - best(a))[0];
  console.log(`A beginner wins ${(all.reduce((sum, a) => sum + a.beginner, 0) / all.length).toFixed(0)}% of ${600 * all.length} matches.`);
  console.log(`The best drawing found in ${seconds} seconds on ${all.length} processors wins ${(best(top) * 100).toFixed(0)}% of ${top.played} new matches, saying "${ANSWERS[top.won.indexOf(Math.max(...top.won))]}":`);
  for (const board of [top.small, top.big]) { const n = Math.sqrt(board.length); console.log(Array.from({ length: n }, (_, y) => [...board.slice(y * n, y * n + n)].map((v) => (v ? '#' : '.')).join('')).join('\n') + '\n'); }
}
