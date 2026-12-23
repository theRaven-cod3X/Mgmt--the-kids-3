// Private account endpoints only. The caller verifies current DAO membership. A game fingerprint
// covers the world, not ownership, so check the stored wallet and adult Share marker separately.
import { isCosmosAddress } from '../public/bech32.js';
import { boardMetadata, growBoard, newBoard } from '../public/governance.js';
import { MAX_LEVEL, replayCap, sizes } from '../public/life.js';
import { TAG } from '../public/handle.js';
import { measureWorld } from './world-measurements.js';
import { isAdult } from '../public/gate.js';
import { validGameProof } from './dao.js';

/** @typedef {import('./types.js').Game} Game */
const gameId = /^L-[A-Z2-9]{6}$/;

/** @param {Game} g @param {string} wallet */
function eligible(g, wallet) {
  if (g.worldFacts?.schema !== 1 || g.wallet !== wallet || g.crypto !== true ||
      (g.ageGroup !== null && !isAdult({ gate: 'ok', ageGroup: g.ageGroup }))) return false;
  if (typeof g.id !== 'string' || !gameId.test(g.id) || !Number.isInteger(g.level) || g.level < 0 || g.level > MAX_LEVEL ||
      (g.level === 0 ? g.parentId !== null : typeof g.parentId !== 'string' || !gameId.test(g.parentId))) return false;
  if (typeof g.createdAt !== 'string' || !Number.isInteger(g.generations)) return false;
  const { board, small, big } = sizes(g.level);
  const cap = replayCap(g.level, g.generations);
  const at = Date.parse(g.createdAt);
  return g.size === board && Number.isFinite(at) && new Date(at).toISOString() === g.createdAt &&
    g.generations >= 0 && g.generations <= cap &&
    typeof g.alive === 'boolean' && (g.guess === 'lives' || g.guess === 'dies') &&
    typeof g.small === 'string' && g.small.length === small * small && !/[^01]/.test(g.small) &&
    typeof g.big === 'string' && g.big.length === big * big && !/[^01]/.test(g.big) &&
    validGameProof(g);
}

/** @typedef {Pick<Game, 'id' | 'level' | 'generations' | 'proof'> & { at: number }} Step */

/** Charter VIII. Keep enough to resolve forks across batches, without retaining
 * drawings, mosaics or wallet addresses from every game in a download.
 * The private projection for each step may also reject an untrusted row.
 * @template {object} T
 * @param {string | null} wallet
 * @param {(game: Game) => T | null} project */
function history(wallet, project) {
  /** @typedef {Step & { extra: T }} Revision */
  const valid = wallet && isCosmosAddress(wallet) ? wallet : null;
  /** @type {Map<string, Revision | null>} */
  const records = new Map();
  /** @type {Map<string, Revision | null>} */
  const children = new Map();

  /** @param {Game} g */
  function add(g) {
    if (!valid) return;
    const { id, parentId, level, createdAt, generations, proof } = g;
    const extra = eligible(g, valid) ? project(g) : null;
    const step = extra ? { id, level, at: Date.parse(createdAt), generations, proof, extra } : null;
    // Ineligible rows still count towards duplicate IDs and competing children.
    records.set(id, records.has(id) ? null : step);
    if (parentId !== null) children.set(parentId, children.has(parentId) ? null : step);
  }

  function worldsForAccount() {
    /** @type {({ id: string, metadata: ReturnType<typeof boardMetadata> } & T)[]} */
    const worlds = [];
    const roots = [...records.values()].filter(g => g !== null).filter(g => g.level === 0);
    roots.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    for (const root of roots) {
      let g = root;
      let board = newBoard({ id: g.id, proof: g.proof, generations: g.generations, at: g.at });
      while (g.level < MAX_LEVEL) {
        const next = children.get(g.id);
        if (!next || records.get(next.id) !== next || next.level !== g.level + 1 ||
            next.generations <= g.generations || next.at < g.at) break;
        board = growBoard(board, { prev: g.proof, proof: next.proof, generations: next.generations, at: next.at });
        g = next;
      }
      worlds.push({ id: root.id, metadata: boardMetadata(board), ...g.extra });
    }
    return worlds;
  }
  return { add, worldsForAccount };
}

/** Keep the historic account export byte-compatible. Its eligibility marker predates
 * the gaming profile, so an older adult Share may still appear in this preview.
 * @param {string | null} wallet */
export function worldHistory(wallet) {
  const { add, worldsForAccount } = history(wallet, () => ({}));
  return { add, preview: () => ({ format: 'violet-night-world-preview/v1', network: 'off-chain', minted: false, worlds: worldsForAccount() }) };
}

/** The account download's streaming form of worldHistory. @param {string | null} wallet */
export function previewIndex(wallet) {
  const { add, preview } = worldHistory(wallet);
  return { add, finish: preview };
}

/** @param {readonly Game[]} games @param {string | null} wallet */
export function worldPreview(games, wallet) {
  const history = worldHistory(wallet);
  for (const game of games) history.add(game);
  return history.preview();
}

/** Only this account's counted, measured Shares can enter its private NFT draft.
 * Numeric observations and badges describe the latest eligible revision. Keep them
 * outside the metadata attributes, which require separate governance approval.
 * @param {string | null} wallet @param {string} tag */
export function nftHistory(wallet, tag) {
  const owner = typeof tag === 'string' && TAG.test(tag);
  const { add, worldsForAccount } = history(owner ? wallet : null, g => {
    const f = g.worldFacts;
    if (g.tag !== tag || g.profileVersion !== 1 || !f || !measureWorld(g)) return null;
    const { ending, startCells, peakCells, endCells, territory, badges } = f;
    return { measurements: { size: g.size, ending, startCells, peakCells, endCells, territory, badges: [...badges] } };
  });
  return { add, preview: () => ({ format: 'violet-night-nft-profile/v1', network: 'off-chain', minted: false, worlds: worldsForAccount() }) };
}

/** @param {readonly Game[]} games @param {string | null} wallet @param {string} tag */
export function nftProfile(games, wallet, tag) {
  const history = nftHistory(wallet, tag);
  for (const game of games) history.add(game);
  return history.preview();
}
