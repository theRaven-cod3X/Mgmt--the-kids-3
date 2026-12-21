// A legacy receipt still proves ledger inclusion. Its private time prevents a full browser check.
import { place, createWorld, placeContinued, sizes, replayCap, MAX_LEVEL, colorOf, fromDigits, endState } from './life.js';
import { api } from './api.js';
/** @typedef {import('./app.js').Mosaic} Mosaic */
/** @param {Uint8Array} bytes */
const hex = (bytes) => [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('');
/** @param {string} h */
const fromHex = (h) => Uint8Array.from(/** @type {RegExpMatchArray} */ (h.match(/../g)), (x) => parseInt(x, 16));
/** @param {Uint8Array<ArrayBuffer>} bytes */
const sha256 = async (bytes) => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
/** Preserve both original field orders. A match checks these game fields
 * only. Ledger inclusion and ownership are separate questions.
 * @param {Pick<Mosaic, 'id'|'parent'|'level'|'small'|'big'|'guess'|'alive'|'generations'|'createdAt'|'proof'>} m */
export async function matchesGameProof(m) {
  if (!m.small || !m.big || !m.createdAt || !m.proof) return false;
  const lines = m.level ? ['violent-night/game/v2', m.id, m.parent, m.level, m.small, m.big, m.guess, m.alive ? 1 : 0, m.generations, m.createdAt]
    : ['violent-night/game/v1', m.id, m.small, m.big, m.guess, m.alive ? 1 : 0, m.generations, m.createdAt];
  return hex(await sha256(new TextEncoder().encode(lines.join('\n')))) === m.proof;
}
// Replays a game exactly as it was played, following a continued world back to the first one.
// An older parent also limits verification of a continued game.
/** @param {Mosaic} m @param {number} [depth] @returns {Promise<{run: ReturnType<typeof createWorld>, limited: boolean} | null>} */
async function replayChecked(m, depth = 0) {
  if (!m.createdAt || !m.proof || !m.small || !m.big || depth > MAX_LEVEL) return null;
  let limited = m.legacyProof === true;
  if (!limited && !await matchesGameProof(m)) return null;
  let start;
  if (m.level) {
    const parent = await api.getMosaic(/** @type {string} */ (m.parent)), checked = await replayChecked(parent, depth + 1);
    if (!checked || parent.id !== m.parent || parent.level !== m.level - 1 || endState(checked.run) !== parent.end) return null;
    limited ||= checked.limited;
    start = placeContinued(checked.run.board, fromDigits(/** @type {string} */ (m.small)), fromDigits(/** @type {string} */ (m.big)), m.level, colorOf(m.team));
  } else start = place(fromDigits(/** @type {string} */ (m.small)), fromDigits(/** @type {string} */ (m.big)), colorOf(m.team));
  const level = m.level || 0, size = sizes(level).board, cap = replayCap(level, m.generations);
  const run = createWorld(start, size, cap).finish();
  return run.alive === m.alive && run.gen === m.generations && ((m.guess === 'lives') === run.alive) === m.right ? { run, limited } : null;
}
/** @param {Mosaic} m @returns {Promise<(import('./api.js').LedgerProof & { limited: boolean }) | false>} */
export async function checkGame(m) {
  const checked = await replayChecked(m);
  if (!checked || !m.createdAt || !m.proof) return false;
  const entry = await api.ledgerProof(m.id);
  if (entry.id !== m.id || entry.proof !== m.proof || entry.day !== m.createdAt.slice(0, 10)) return false;
  let node = await sha256(Uint8Array.from([0, ...fromHex(/** @type {string} */ (m.proof))]));
  for (const step_ of entry.path) node = await sha256(Uint8Array.from([1, ...(step_.side === 'left' ? [...fromHex(step_.hash), ...node] : [...node, ...fromHex(step_.hash)])]));
  return hex(node) === entry.root ? { ...entry, limited: checked.limited } : false;
}
