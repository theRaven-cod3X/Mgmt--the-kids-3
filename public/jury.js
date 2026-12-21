// A private exercise in Charter VIII. No identity, wallet, network, persistent
// state or prize. The story is fiction. Its boards obey the same Life rules.
import { createWorld, place, placeContinued, mosaic, shrinkLevels, sizes, replayCap, MAX_LEVEL, N } from './life.js';
import { RULES, juryThreshold, STARTING_TRAITS, newBoard, growBoard, addTrait, verdictOf, rankOf, boardMetadata } from './governance.js';

/** @typedef {import('./governance.js').Verdict} Verdict */
/** @typedef {import('./governance.js').Board} Board */
/** @typedef {import('./store.js').GameRecord} GameRecord */
/** @typedef {{ readonly levels: string, readonly generations: number }} Frame */
/** @typedef {{ true: number, false: number, between: number }} Count */

// Three stories about a single world. This vocabulary exists only in the exercise.
const myths = Object.freeze(['House', 'Heart', 'Rocket']);

/** @returns {readonly Frame[]} */
export function exampleFrames() {
  const shapes = [['11', '11'], ['111'], ['010','001','111']];
  const frames = [];
  /** @type {Uint8Array | undefined} */
  let end;
  for (const [level, shape] of shapes.entries()) {
    const { board, small, big, cap } = sizes(level);
    const cells = new Uint8Array(small ** 2), empty = new Uint8Array(big ** 2);
    shape.forEach((row, i) => cells.set([...row].map(Number), i * small));
    const start = end ? placeContinued(end, cells, empty, level, 1) : place(cells, empty);
    const run = createWorld(start, board, cap).finish();
    frames.push(Object.freeze({ levels: shrinkLevels(mosaic(run), board), generations: run.gen }));
    end = run.board;
  }
  return Object.freeze(frames);
}

/** Copy one explicitly selected mosaic. An offline thumbnail is enough to
 * study a story, never evidence of a shared history. No ancestor lookups.
 * @param {readonly GameRecord[]} games @param {GameRecord} record @returns {readonly Frame[] | null} */
export function practiceFrames(games, record) {
  if (!games.includes(record) || record.versus || !Number.isInteger(record.level) ||
      record.level < 0 || record.level > MAX_LEVEL || record.size !== sizes(record.level).board ||
      !Number.isInteger(record.generations) || record.generations < 0 || record.generations > replayCap(record.level, record.generations) ||
      typeof record.levels !== 'string' || record.levels.length !== N * N || /[^0-4]/.test(record.levels)) return null;
  return Object.freeze([Object.freeze({ generations: record.generations, levels: record.levels })]);
}

/** One close decision each way and a contested case, in a different order each game.
 * These are fictional counts, never a draw of real members.
 * @param {() => number} [random] @returns {readonly Readonly<Count>[]} */
export function practiceJuries(random = Math.random) {
  const count = (/** @type {number} */ n) => Math.floor(random() * n);
  const seats = RULES.jurySize, threshold = juryThreshold();
  const decisive = () => threshold + count(Math.min(4, seats - threshold + 1));
  const a = decisive(), b = decisive();
  const c = threshold - 1 - count(4), d = Math.min(seats-c, threshold-1, Math.floor(seats/3) + count(4));
  const pair = (/** @type {number} */ yes, /** @type {number} */ no) =>
    Object.freeze({ true: yes, false: no, between: RULES.jurySize - yes - no });
  const result = [pair(a, count(seats - a + 1)), pair(count(seats - b + 1), b), count(2) ? pair(c, d) : pair(d, c)];
  for (let i = result.length - 1; i > 0; i--) {
    const j = count(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return Object.freeze(result);
}

// The version distinguishes a rehearsal from any account, wallet, ledger or
// chain receipt. Only the displayed 32×32 thumbnail and its generation count
// enter the links, never a player ID, answer, timestamp or real game proof.
/** @param {Frame} frame @param {number} index @param {string | null} previous */
async function fingerprint(frame, index, previous) {
  const bytes = new TextEncoder().encode(JSON.stringify(['pip/world-jury/v1', index, previous, frame.generations, frame.levels]));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('');
}

/** @param {readonly Frame[]} frames @returns {Promise<readonly string[]>} */
export async function makeLinks(frames) {
  /** @type {string[]} */
  const links = [];
  for (const [i, frame] of frames.entries()) links.push(await fingerprint(frame, i, links[i - 1] ?? null));
  return Object.freeze(links);
}

/** Recompute the entire displayed history. This verifies consistency only.
 * @param {readonly Frame[]} frames @param {Board} board */
export async function checkLinks(frames, board) {
  if (!frames.length || board.revisions.length !== frames.length) return false;
  const expected = await makeLinks(frames);
  return board.revisions.every(({ prev, proof, generations }, i) =>
    proof === expected[i] && prev === (expected[i - 1] ?? null) && generations === frames[i].generations);
}

/** @param {readonly Frame[]} frames @param {readonly Readonly<Count>[]} juries
 * @param {number} round Current zero-based round. @param {boolean} revealed
 * @param {readonly string[] | null} links */
export function preview(frames, juries, round, revealed, links) {
  if ((frames.length !== 1 && frames.length !== myths.length) || juries.length !== myths.length ||
      !Number.isInteger(round) || round < 0 || round >= myths.length ||
      (links && links.length !== frames.length)) throw new Error('Invalid exercise.');
  // The number of the scene is the clock. Temporary labels let a player see
  // the board without Web Crypto. They are never presented as fingerprints.
  const proof = (/** @type {number} */ i) => links?.[i] ?? 'scene-' + (i + 1);
  let board = newBoard({ id: 'practice', proof: proof(0), generations: frames[0].generations, at: 0 });
  for (let i = 0; i <= round; i++) {
    if (i > 0 && i < frames.length) {
      board = growBoard(board, { proof: proof(i), prev: proof(i - 1), generations: frames[i].generations, at: i * 2 });
    }
    if (i === round && !revealed) break;
    board = addTrait(board, { type: 'Myth', value: myths[i], verdict: verdictOf(juries[i]), decidedAt: i * 2 + 1 }, STARTING_TRAITS);
  }
  const generations = board.revisions[board.revisions.length - 1].generations;
  const rank = rankOf(board);
  return { board, generations, rank, stories: rank - generations * RULES.rank.perGeneration, metadata: boardMetadata(board) };
}

// Choosing a verdict never advances the game. A reveal counts only once even
// if the player goes back, revisits a question or changes the screen language.
/** @param {readonly Frame[] | null} [study] */
export function juryGame(study = null) {
  const frames = study ?? exampleFrames();
  const links = makeLinks(frames).catch(() => null);
  const juries = practiceJuries();
  const total = juries.length;
  /** @type {(Verdict | null)[]} */
  const choices = Array(total).fill(null);
  let page = 0;
  function read() {
    const complete = page === total * 2;
    const round = Math.min(Math.floor(page / 2), total - 1);
    const revealed = complete || page % 2 !== 0;
    const decided = round + Number(revealed);
    const results = juries.slice(0, decided).map((jury, i) => ({ choice: choices[i], verdict: verdictOf(jury) }));
    const score = results.filter(r => r.choice === r.verdict).length;
    return { page, complete, round, total, revealed, choice: choices[round], count: juries[round], results, score,
      frames, example: !study, levels: frames[Math.min(round, frames.length - 1)].levels,
      world: preview(frames, juries, round, revealed, null) };
  }
  /** @param {Verdict} verdict */
  function choose(verdict) {
    if (page % 2 || page >= total * 2 || !['true', 'contested', 'false'].includes(verdict)) return false;
    choices[page / 2] = verdict;
    return true;
  }
  /** @param {number} from @param {1 | -1} direction */
  function move(from, direction) {
    if (from !== page || (direction !== 1 && direction !== -1)) return false;
    if (direction === -1 ? page === 0 : (page >= total * 2 || !(page % 2) && !choices[page / 2])) return false;
    page += direction;
    return true;
  }
  async function history() {
    const proofs = await links;
    if (!proofs || page !== total * 2) return null;
    return preview(frames, juries, total - 1, true, proofs).board;
  }
  return { read, choose, move, history, get page() { return page; } };
}
