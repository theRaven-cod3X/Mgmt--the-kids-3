// Only the authenticated account routes call these functions. Preserve the v1
// JSON shape while limiting both database reads and buffered response data.
import { pipeline } from 'node:stream/promises';
import { gamePages } from './game-pages.js';
import { nftHistory, previewIndex } from './world-preview.js';
import { measureWorld } from './world-measurements.js';
import { dayProof } from './dao.js';

/** @typedef {import('./types.js').Store} Store */
/** @typedef {import('./types.js').Game} Game */

/** Invalid optional data cannot enter a preview or hide the original game.
 * @param {Game} game @param {ReturnType<typeof previewIndex> | null} preview */
function inspect(game, preview) {
  const metrics = game.worldFacts ? measureWorld(game) : null;
  preview?.add(game.worldFacts && !metrics ? { ...game, worldFacts: undefined } : game);
  return metrics;
}

/** A bounded badge list for the player screen, without private answers.
 * @param {Store} store @param {string} tag @param {string | null} wallet @param {boolean} [receipts] */
export async function accountWorlds(store, tag, wallet, receipts = false) {
  // An older row outside the display window could change the history. Leave
  // ancestry to the paginated export in that case, while still showing badges.
  const limit = 5000;
  const games = await store.gamesOf(tag, wallet ? limit + 1 : limit);
  const preview = wallet && games.length <= limit ? previewIndex(wallet) : null;
  const rows = games.slice(0, limit).filter(g => g.tag === tag && inspect(g, preview));
  const roots = new Map(preview?.finish().worlds.flatMap(w => w.metadata.history.map(proof => [proof, w.id])));
  return { worlds: rows.map(g => {
    const root = roots.get(g.proof) ?? null;
    const row = { id: g.id, facts: g.worldFacts, root };
    // Older fingerprints include a private time. Never return it or replace
    // their historic proof with a newly computed one.
    if (!receipts || !root || g.proof !== dayProof(g)) return row;
    return { ...row, receipt: { day: g.createdAt.slice(0, 10), proof: g.proof } };
  }) };
}

/** @param {import('node:http').ServerResponse} res @param {Store} store
 * @param {string} tag @param {string | null} wallet @param {Record<string, unknown>} account */
export async function downloadAccount(res, store, tag, wallet, account) {
  const size = 128;
  const preview = wallet ? previewIndex(wallet) : null;
  async function* json() {
    const pages = gamePages(after => store.gamesOf(tag, size, after), size, () => res.destroyed);
    let first = true;
    yield JSON.stringify(account).slice(0, -1) + ',"games":[';
    for await (const batch of pages) {
      for (const g of batch) {
        if (g.tag !== tag) continue;
        const measurements = inspect(g, preview);
        yield (first ? '' : ',') + JSON.stringify({
          id: g.id, createdAt: g.createdAt, small: g.small, big: g.big, guess: g.guess, alive: g.alive, right: g.right,
          generations: g.generations, levels: g.levels, team: g.team, level: g.level, size: g.size, parent: g.parentId,
          ageGroup: g.ageGroup, value: g.value, wallet: g.wallet, public: g.isPublic, name: g.publicName, proof: g.proof,
          ...(measurements ? { worldFacts: g.worldFacts, measurements } : {}),
          ...(g.profileVersion ? { profileVersion: g.profileVersion } : {}),
        });
        first = false;
      }
    }
    yield preview ? '],"worldPreview":' + JSON.stringify(preview.finish()) + '}' : ']}';
  }
  res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  // Backpressure and cancellation propagate to the reader. A failed page
  // aborts the response rather than returning valid but incomplete JSON.
  await pipeline(json(), res);
}

// A dedicated projection: only this account's counted, measured Shares, never the
// drawings themselves. Retain only the compact history as each page passes through.
/** @param {Store} store @param {string} tag @param {string | null} wallet @param {() => boolean} stopped */
export async function accountNftProfile(store, tag, wallet, stopped) {
  const size = 128;
  const history = nftHistory(wallet, tag);
  if (wallet) {
    for await (const batch of gamePages(after => store.gamesOf(tag, size, after), size, stopped)) {
      for (const game of batch) if (game.tag === tag) history.add(game);
    }
  }
  return history.preview();
}
