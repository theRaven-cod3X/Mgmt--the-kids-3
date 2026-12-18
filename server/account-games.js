// Private reads are always scoped by the signed-in account. A query position
// can only move through that history, never choose whose history it is.
import { pipeline } from 'node:stream/promises';
import { cursorFor, gamePages, older } from './game-pages.js';
import { worldHistory, nftHistory } from './world-preview.js';
import { measureWorld } from './world-measurements.js';

/** @typedef {import('./types.js').Store} Store */
/** @typedef {import('./types.js').Game} Game */
/** @typedef {import('./types.js').GameCursor} GameCursor */
/** @typedef {{store: Store, tag: string, wallet: string | null, stopped: () => boolean}} Owner */
const BATCH = 128;

/** @param {Owner} owner @param {GameCursor} [after] */
function accountPages({ store, tag, stopped }, after) {
  return gamePages(cursor => store.gamesOf(tag, BATCH, cursor), BATCH, stopped, after);
}

/** Invalid optional facts must neither enter the preview nor hide the original game.
 * @param {Game} g @param {ReturnType<typeof worldHistory> | null} history */
function inspect(g, history) {
  const metrics = g.worldFacts ? measureWorld(g) : null;
  history?.add(metrics ? g : { ...g, worldFacts: undefined });
  return metrics;
}

/** The export allowlist never includes a player tag, deletion hash or login data.
 * @param {Game} g @param {ReturnType<typeof measureWorld>} measurements */
function exported(g, measurements) {
  return { id: g.id, createdAt: g.createdAt, small: g.small, big: g.big, guess: g.guess, alive: g.alive, right: g.right,
    generations: g.generations, levels: g.levels, team: g.team, level: g.level, size: g.size, parent: g.parentId, ageGroup: g.ageGroup, value: g.value,
    wallet: g.wallet, public: g.isPublic, name: g.publicName, proof: g.proof,
    ...(measurements ? { worldFacts: g.worldFacts, measurements } : {}), ...(g.profileVersion ? { profileVersion: g.profileVersion } : {}) };
}

/** Keep one JSON file, even for long histories. Read the first batch before
 * sending headers. A later storage failure aborts the stream so an incomplete
 * download can never parse as a successful export. Pipeline handles slow readers.
 * @param {import('node:http').ServerResponse} res @param {Owner} owner
 * @param {Record<string, unknown>} header */
export async function exportGames(res, owner, header) {
  const history = owner.wallet ? worldHistory(owner.wallet) : null;
  const pages = accountPages(owner);
  let page = await pages.next();
  if (owner.stopped()) return;
  res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  await pipeline(async function* () {
    yield JSON.stringify(header).slice(0, -1) + ',"games":[';
    let separator = '';
    while (!page.done && !owner.stopped()) {
      for (const g of page.value) {
        if (g.tag !== owner.tag) continue;
        yield separator + JSON.stringify(exported(g, inspect(g, history)));
        separator = ',';
      }
      page = await pages.next();
    }
    if (!owner.stopped()) yield ']' + (history ? ',"worldPreview":' + JSON.stringify(history.preview()) : '') + '}';
  }, res);
}

// The installed player screen accepts at most 5,000 lightweight entries per response.
// Older clients ignore the optional continuation when another page exists.
const WORLD_LIMIT = 5000;

/** @param {Owner} owner @param {GameCursor} [after] */
export async function accountWorlds(owner, after) {
  const history = owner.wallet ? worldHistory(owner.wallet) : null;
  const entries = [];
  let next = '', last = '';
  // For a verified wallet, a root or a competing child can lie on another page.
  // Read the complete index even when only a slice of the facts is requested.
  for await (const batch of accountPages(owner, history ? undefined : after)) {
    for (const g of batch) {
      if (g.tag !== owner.tag) continue;
      const metrics = inspect(g, history);
      if (next || !metrics || !g.worldFacts || (after && !older(g, after))) continue;
      if (entries.length === WORLD_LIMIT) {
        next = last;
        if (!history) break;
        continue;
      }
      entries.push({ id: g.id, facts: g.worldFacts, proof: g.proof });
      if (entries.length === WORLD_LIMIT) last = cursorFor(g);
    }
    if (next && !history) break;
  }
  if (owner.stopped()) return { worlds: [] };
  const roots = new Map(history?.preview().worlds.flatMap(w => w.metadata.history.map(proof => [proof, w.id])));
  return { worlds: entries.map(({ id, facts, proof }) => ({ id, facts, root: roots.get(proof) ?? null })),
    ...(next ? { next } : {}) };
}

// Use a dedicated projection. Never send the account export as an NFT draft.
// Retain only the compact history as the owner's drawings pass through.
/** @param {Owner} owner */
export async function accountNftProfile(owner) {
  const history = nftHistory(owner.wallet, owner.tag);
  if (owner.wallet) {
    for await (const batch of accountPages(owner)) {
      for (const game of batch) if (game.tag === owner.tag) history.add(game);
    }
  }
  return history.preview();
}
