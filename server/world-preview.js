// Private account export only. The caller verifies current DAO membership. A game fingerprint
// covers the world, not ownership, so check the stored wallet and adult Share marker separately.
import { isCosmosAddress } from '../public/bech32.js';
import { boardMetadata, growBoard, newBoard } from '../public/governance.js';
import { MAX_LEVEL, sizes, replayCap } from '../public/life.js';
import { validGameProof } from './dao.js';

/** @typedef {import('./types.js').Game} Game */
const gameId = /^L-[A-Z2-9]{6}$/;

/** @param {Game} g @param {string} wallet */
function eligible(g, wallet) {
  if (g.worldFacts?.schema !== 1 || g.wallet !== wallet || g.crypto !== true ||
      (g.ageGroup !== null && !['18-24', '25-44', '45-64', '65+'].includes(g.ageGroup))) return false;
  if (typeof g.id !== 'string' || !gameId.test(g.id) || !Number.isInteger(g.level) || g.level < 0 || g.level > MAX_LEVEL ||
      (g.level === 0 ? g.parentId !== null : typeof g.parentId !== 'string' || !gameId.test(g.parentId))) return false;
  const { board, small, big } = sizes(g.level);
  const cap = replayCap(g.level, g.generations);
  const at = Date.parse(g.createdAt);
  return g.size === board && Number.isFinite(at) && new Date(at).toISOString() === g.createdAt &&
    Number.isInteger(g.generations) && g.generations >= 0 && g.generations <= cap &&
    typeof g.alive === 'boolean' && (g.guess === 'lives' || g.guess === 'dies') &&
    typeof g.small === 'string' && g.small.length === small * small && !/[^01]/.test(g.small) &&
    typeof g.big === 'string' && g.big.length === big * big && !/[^01]/.test(g.big) &&
    validGameProof(g);
}

/** Charter VIII. Keep one board per root and only the unambiguous prefix of its history.
 * An account download can span thousands of large mosaics. Keep only the fields
 * needed for continuity after verifying a row, never its drawings or private answers.
 * @param {string | null} wallet */
export function previewIndex(wallet) {
  /** @typedef {Pick<Game, 'id' | 'level' | 'proof' | 'generations' | 'createdAt'>} Revision */
  /** @type {Map<string, Revision | null>} */
  const records = new Map();
  /** @type {Map<string, Revision | null>} */
  const children = new Map();
  const address = wallet && isCosmosAddress(wallet) ? wallet : null;
  /** @param {Game} g */
  function add(g) {
    if (!address) return;
    // A duplicate ID or second child makes the next step ambiguous, even
    // when one game is ineligible or arrives on another page.
    const revision = eligible(g, address)
      ? { id: g.id, level: g.level, proof: g.proof, generations: g.generations, createdAt: g.createdAt } : null;
    records.set(g.id, records.has(g.id) ? null : revision);
    if (g.parentId !== null) children.set(g.parentId, children.has(g.parentId) ? null : revision);
  }

  function finish() {
    /** @type {{ id: string, metadata: ReturnType<typeof boardMetadata> }[]} */
    const worlds = [];
    const roots = [...records.values()].filter(g => g !== null).filter(g => g.level === 0);
    roots.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    for (const root of roots) {
      let g = root;
      let board = newBoard({ id: g.id, proof: g.proof, generations: g.generations, at: Date.parse(g.createdAt) });
      while (g.level < MAX_LEVEL) {
        const next = children.get(g.id);
        if (!next || records.get(next.id) !== next || next.level !== g.level + 1 ||
            next.generations <= g.generations || next.createdAt < g.createdAt) break;
        board = growBoard(board, { prev: g.proof, proof: next.proof, generations: next.generations, at: Date.parse(next.createdAt) });
        g = next;
      }
      worlds.push({ id: root.id, metadata: boardMetadata(board) });
    }
    return { format: 'violet-night-world-preview/v1', network: 'off-chain', minted: false, worlds };
  }
  return { add, finish };
}

/** @param {readonly Game[]} games @param {string | null} wallet */
export function worldPreview(games, wallet) {
  const index = previewIndex(wallet);
  for (const g of games) index.add(g);
  return index.finish();
}
