// Storage in Firebase Firestore. Same methods and same answers as the SQLite store (test/storage.test.js checks both).
//
// Collections (all written only by this server):
//   mosaics/{gameId}         one game: drawings, prophecy, outcome, mosaic, end state, and the private fields the API never returns
//   ledger/{gameId}          the game's fingerprint and day; kept when a game is erased, so a published day never changes
//   ledger_anchors/{day}     where a closed day's root was written on a chain
//   players/{tag}            one player's running totals, latest shared answer and player number, for the leaderboard
//   arcade_scores/{tag}      optional personal bests, one integer field per allowed mini-game
//   player_ids/{0_123456}    player numbers, created once (never overwritten) and tied to one tag
//   world/totals, world/values, world/stats, world/ids   counters
//   dao_profiles/{address}   wallet players who joined the DAO with a signature
//   dao_leavers/{address}    members who left, held only until the chain's member list no longer has them
//   accounts/{id}            registered players (Google sign-in): keyed hash of Google's account number, tag, number, human check
//   account_subs/{subHash}   one account per Google account, created once
//   sessions/{hash}          sign-in sessions, by the hash of the token
//   invites/{sender}         latest private invitation per account, code digest only
//   lantern_worlds/{W-id}    a finished lantern game an adult shared: what the server worked out, and how many like it
//   lantern_likes/{W-id_tag} one like of one account
//   reports/{R-ABCD2345}     reports of a world or a nickname (the DSA's notice and action); no network address, ever
//   moderation/{kind-hash}   what happened to a reported item: hidden by reports, or kept or removed by the owner
// Counters change with atomic increments inside the same commit as the game, so totals never need a full scan.
import { changeTotals, readTotals } from '../gaming-profile.js';
import { readDeviceSummary } from '../device-summary.js';
import { readPlanets } from '../../public/saved-planets.js';
import { storedFacts } from '../world-measurements.js';
import { setTimeout as sleep } from 'node:timers/promises';
import { createHash, randomInt } from 'node:crypto';
import { AGE_GROUPS, VALUES } from '../../public/config.js';
import { isScoreGame, validScore } from '../../public/game-scores.js';
import { isCosmosAddress } from '../../public/bech32.js';
import { memberHistory, SERIES_SIZE } from './sqlite.js';

/** @typedef {import('../types.js').Game} Game */
/** @typedef {import('../types.js').GameDoc} GameDoc */
/** @typedef {import('../types.js').ProfileDoc} ProfileDoc */
/** @typedef {import('../types.js').AnchorDoc} AnchorDoc */
/** @typedef {import('../types.js').Condition} Condition */
/** @typedef {import('../types.js').FirestoreWrite} FirestoreWrite */
/** @typedef {import('../types.js').StoreClient} StoreClient */
/** @typedef {import('../types.js').Store} Store */

// Counter names are plain field names: age_25_44, value_peace, value_none, team_red_wins.
/** @type {(prefix: string, v: unknown) => string} */
const key = (prefix, v) => `${prefix}_${v == null ? 'none' : String(v).replace(/[^a-zA-Z0-9]/g, '_')}`;
const TEAMS = ['red', 'green', 'blue'];
/** @type {(g: Game) => GameDoc} */
const toDoc = (g) => ({
  id: g.id, small: g.small, big: g.big, guess: g.guess, alive: g.alive, right: g.right, generations: g.generations, levels: g.levels,
  age_group: g.ageGroup, wallet: g.wallet, delete_hash: g.deleteHash, created_at: g.createdAt, day: g.createdAt.slice(0, 10),
  player_tag: g.tag, value: g.value, is_crypto: g.crypto, is_public: g.isPublic === true, public_name: g.isPublic === true ? g.publicName : null, proof: g.proof,
  parent_id: g.parentId ?? null, level: g.level ?? 0, size: g.size ?? 32, team: g.team ?? null, user_id: g.userId ?? null, end_state: g.end ?? null,
  ...(storedFacts(g.worldFacts) ? { world_facts: g.worldFacts } : {}), ...(g.profileVersion === 1 ? { profile_version: 1 } : {}),
});
/** @type {(d: import('../types.js').LanternDoc) => import('../types.js').LanternWorld} */
const toLantern = (d) => ({ id: d.id, tag: d.tag, name: d.name, adultName: d.adult_name, number: d.number, land: d.land, stars: d.stars, won: d.won, picture: d.picture, createdAt: d.created_at, likes: d.likes });
/** @type {(d: GameDoc) => Game} */
const toGame = (d) => d && ({
  id: d.id, small: d.small, big: d.big, guess: d.guess, alive: !!d.alive, right: !!d.right, generations: d.generations, levels: d.levels,
  ageGroup: d.age_group ?? null, wallet: d.wallet ?? null, deleteHash: d.delete_hash, createdAt: d.created_at, tag: d.player_tag ?? null, value: d.value ?? null,
  crypto: d.is_crypto === true, isPublic: d.is_public === true, publicName: d.is_public === true ? d.public_name ?? null : null, proof: d.proof,
  parentId: d.parent_id ?? null, level: d.level ?? 0, size: d.size ?? 32, team: d.team ?? null, userId: d.user_id ?? null, end: d.end_state ?? null,
  ...(d.profile_version === 1 ? { profileVersion: 1 } : {}),
  ...(storedFacts(d.world_facts) ? { worldFacts: d.world_facts } : {}),
});
/** @type {(d: ProfileDoc) => import('../types.js').Profile} */
const toProfile = (d) => d && ({ address: d.address, handle: d.handle, name: d.name ?? null, publicKey: d.public_key, joinedAt: d.joined_at });
/** @param {import('../types.js').Profile} p @returns {FirestoreWrite[]} */
const profileWrites = p => [
  { path: `dao_profiles/${p.address}`, set: { address: p.address, handle: p.handle, name: p.name, public_key: p.publicKey, joined_at: p.joinedAt } },
  { path: `dao_leavers/${p.address}`, delete: true },
];
/** @param {Game} g */
const latestDetails = g => ({ value: g.value, is_public: g.isPublic === true,
  public_name: g.isPublic === true ? g.publicName : null, last_at: g.createdAt });
/** @type {(d: AnchorDoc) => import('../types.js').Anchor} */
const toAnchor = (d) => d && ({ day: d.day, root: d.root, games: d.games, chainId: d.chain_id, txHash: d.tx_hash, height: d.height ?? null, at: d.at });
/** @typedef {import('../types.js').Report} Report */
/** @typedef {import('../types.js').Moderation} Moderation */
/** @type {(d: import('../types.js').ReportDoc) => Report} */
const toReport = (d) => ({ id: d.id, kind: /** @type {Report['kind']} */ (d.kind), target: d.target, reason: d.reason, note: d.note ?? null, reporter: d.reporter, day: d.day,
  createdAt: d.created_at, status: /** @type {Report['status']} */ (d.status), decidedAt: d.decided_at ?? null });
/** @type {(a: Report, b: Report) => number} oldest first */
const byAge = (a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
// A nickname may hold any letter, so a moderation document is named by a hash of what it is about.
/** @type {(kind: string, target: string) => string} */
const moderationPath = (kind, target) => `moderation/${kind}-${createHash('sha256').update(target).digest('hex').slice(0, 40)}`;

// How the per-value player counts move when a player's latest answer changes from one value to another.
/** @param {string | null} from @param {string | null} to @returns {Record<string, number> | null} */
function valueShift(from, to) {
  if (from === to) return null;
  /** @type {Record<string, number>} */
  const shift = {};
  if (from) shift[key('value', from)] = -1;
  if (to) shift[key('value', to)] = (shift[key('value', to)] || 0) + 1;
  return shift;
}
/** @type {(path: string, increment: Record<string, number>) => FirestoreWrite} */
const counters = (path, increment) => ({ path, set: {}, merge: true, increment });
/** @type {(g: Game, sign: number) => { stats: Record<string, number>, totals: Record<string, number> }} */
const gameCounters = (g, sign) => ({
  stats: { games: sign, [key('age', g.ageGroup)]: sign, [key('value', g.value)]: sign },
  totals: { games: sign, wins: g.right ? sign : 0, [`${g.guess}_games`]: sign, [`${g.guess}_lost`]: g.right ? sign : 0,
    ...(g.team ? { [`team_${g.team}_games`]: sign, [`team_${g.team}_wins`]: g.right ? sign : 0 } : {}) },
});

/** @param {{ client: StoreClient }} options @returns {Store} */
export function createFirestoreStore({ client }) {
  /** @param {string} sender */
  const invitePath = sender => {
    if (!/^[\w-]+$/.test(sender)) throw new Error('Invalid invite reference.');
    return /** @type {const} */ (`invites/${sender}`);
  };
  // Read, then write in one commit. Firestore aborts a transaction when another one touched the same documents; it is tried again.
  /** @template T @param {(tx: string, writes: FirestoreWrite[]) => Promise<T>} work @returns {Promise<T>} */
  async function transaction(work) {
    for (let attempt = 1; ; attempt++) {
      const tx = await client.begin();
      /** @type {FirestoreWrite[]} */
      const writes = [];
      try {
        const result = await work(tx, writes);
        if (writes.length) await client.commit(writes, { tx }); else await client.rollback(tx);
        return result;
      } catch (error) {
        await client.rollback(tx).catch(() => {});
        if (/** @type {{ code?: string }} */ (error).code === 'ABORTED' && attempt < 5) { await sleep(attempt * 40); continue; }
        throw error;
      }
    }
  }

  // Resolve the private tag again on every retry. A concurrent account deletion
  // invalidates the read, so a delayed score cannot recreate an erased record.
  /** @param {string} accountId @param {string} tx */
  async function readArcade(accountId, tx) {
    if (typeof accountId !== 'string' || !/^[\w-]{1,128}$/.test(accountId)) return null;
    const account = await client.get(`accounts/${accountId}`, { tx });
    if (!account || account.data.id !== accountId || typeof account.data.tag !== 'string' || !/^[\w-]{1,128}$/.test(account.data.tag)) return null;
    const path = /** @type {const} */ (`arcade_scores/${account.data.tag}`);
    const doc = await client.get(path, { tx });
    return { path, scores: doc?.data ?? {} };
  }

  // One owner per transaction. Read the current counters again on a Firestore retry.
  // Account tags are server-assigned. Only a marked adult Share can change this map.
  /** @param {string} tx @param {FirestoreWrite[]} out @param {Game[]} games @param {1 | -1} sign @param {string} [accountId] */
  async function countGames(tx, out, games, sign, accountId) {
    const counted = games.filter(g => g.profileVersion === 1);
    if (!counted.length && !accountId) return;
    const { tag, wallet, team } = games[0];
    const owners = accountId ? [await client.get(`accounts/${accountId}`, { tx })]
      : tag ? await client.query({ collection: 'accounts', where: [['tag', '==', tag]], limit: 2, tx }) : [];
    const owner = owners.length === 1 && owners[0];
    const owned = sign > 0 ? games : counted;
    if (!owner || owned.some(g => g.tag !== owner.data.tag || g.userId !== (owner.data.user_id ?? null))) {
      if (sign < 0) return;
      throw new Error('The sharing account is unavailable.');
    }
    if (sign > 0 && wallet && (owner.data.wallet !== wallet ||
        !(await client.get(`dao_profiles/${wallet}`, { tx })))) throw new Error('Wallet link changed during Share.');
    if (sign > 0 && owner.data.team && owner.data.team !== team) throw new Error('The team changed during Share.');
    /** @type {import('../types.js').DocData} */
    const set = {};
    if (sign > 0 && team && !owner.data.team) set.team = team;
    if (counted.length) {
      let totals = readTotals(owner.data.gaming_profile);
      for (const g of counted) totals = changeTotals(totals, g, sign);
      set.gaming_profile = totals;
    }
    if (Object.keys(set).length) out.push({ path: `accounts/${owner.id}`, set, exists: true, merge: true });
  }

  /** @param {Condition[]} where @param {number} limit @param {import('../types.js').GameCursor} [after] */
  async function gamePage(where, limit, after) {
    const docs = await client.query({ collection: 'mosaics', where, orderBy: [['created_at', 'desc'], ['__name__', 'desc']],
      startAfter: after && [after.createdAt, after.id], limit });
    return docs.map(doc => {
      // Reusing a mismatched stored ID as the next cursor would skip or repeat rows.
      if (!doc.id || doc.id !== doc.data.id) throw new Error('Invalid Firestore game ID.');
      return toGame(doc.data);
    });
  }

  /** One indexed equality query also catches pre-migration duplicate links.
   * @param {string} accountId @param {string} address @param {string} [tx] */
  async function otherOwner(accountId, address, tx) {
    const linked = await client.query({ collection: 'accounts', where: [['wallet', '==', address]], limit: 2, tx });
    return linked.some(d => d.id !== accountId);
  }

  /** A partially restored tag must never allow cross-account reads or erasure.
   * @param {string} accountId @param {string} tag @param {string} [tx] */
  async function uniqueOwner(accountId, tag, tx) {
    if (typeof tag !== 'string' || !/^[\w-]+$/.test(tag)) throw new Error('Invalid player reference.');
    const owners = await client.query({ collection: 'accounts', where: [['tag', '==', tag]], limit: 2, tx });
    if (owners.length !== 1 || owners[0].id !== accountId || owners[0].data.id !== accountId || owners[0].data.tag !== tag) {
      throw new Error('The sharing account is unavailable.');
    }
    return owners[0].data;
  }

  return {
    kind: 'firestore',
    async saveGame(g, accountId) {
      const { stats, totals } = gameCounters(g, 1);
      /** @type {FirestoreWrite[]} */
      const writes = [
        { path: `mosaics/${g.id}`, set: toDoc(g), exists: false },
        { path: `ledger/${g.id}`, set: { day: g.createdAt.slice(0, 10), proof: g.proof }, exists: false },
        counters('world/stats', stats),
      ];
      if (g.profileVersion && !accountId) throw new Error('A private Share requires an account.');
      if (!g.tag && !accountId) return client.commit(writes);
      await transaction(async (tx, out) => {
        await countGames(tx, out, [g], 1, accountId);
        const player = await client.get(`players/${g.tag}`, { tx });
        // A slow Share can commit after a newer game. Match the gallery's stable tie-break.
        let latest = g;
        if (player && (!player.data.last_at || player.data.last_at >= g.createdAt)) {
          const [prior] = await client.query({ collection: 'mosaics', where: [['player_tag', '==', g.tag]],
            orderBy: [['created_at', 'desc'], ['__name__', 'desc']], limit: 1, tx });
          if (prior && (prior.data.created_at > g.createdAt || (prior.data.created_at === g.createdAt && prior.id > g.id))) {
            latest = toGame(prior.data);
          }
        }
        out.push(...writes, counters('world/totals', totals),
          { path: `players/${g.tag}`, set: { ...latestDetails(latest), ...(g.userId ? { user_id: g.userId } : {}) }, merge: true, increment: { games: 1, wins: g.right ? 1 : 0 } });
        const shift = valueShift(player ? player.data.value ?? null : null, latest.value);
        if (shift) out.push(counters('world/values', shift));
      });
    },

    async getGame(id) { const d = await client.get(`mosaics/${id}`); return d ? toGame(d.data) : null; },

    async listGames({ before = '9999', after, limit = 24, kinds = [] } = {}) {
      /** @type {Condition[]} */
      const where = [['created_at', '<', before]];
      if (kinds.length === 1) where.push([kinds[0] === 'crypto' ? 'is_crypto' : 'is_public', '==', true]);
      if (kinds.length === 2) where.push({ or: [['is_crypto', '==', true], ['is_public', '==', true]] });
      return gamePage(where, limit, after);
    },

    async gamesOf(tag, limit = 5000, after) {
      return gamePage([['player_tag', '==', tag]], limit, after);
    },

    async deleteGame(id) {
      return transaction(async (tx, out) => {
        const found = await client.get(`mosaics/${id}`, { tx });
        if (!found) return false;
        const g = toGame(found.data), { stats, totals } = gameCounters(g, -1);
        out.push({ path: `mosaics/${id}`, delete: true }, counters('world/stats', stats));
        if (!g.tag) return true;
        await countGames(tx, out, [g], -1);
        // The player's latest answer and name come from their latest game that is left.
        const player = await client.get(`players/${g.tag}`, { tx });
        const recent = await client.query({ collection: 'mosaics', where: [['player_tag', '==', g.tag]], orderBy: [['created_at', 'desc'], ['__name__', 'desc']], limit: 2, tx });
        const latest = recent.map((d) => toGame(d.data)).find((x) => x.id !== id) || null;
        const was = player ? player.data.value ?? null : null;
        out.push(counters('world/totals', totals));
        if (!latest) out.push({ path: `players/${g.tag}`, delete: true });
        else out.push({ path: `players/${g.tag}`, set: latestDetails(latest), merge: true, increment: { games: -1, wins: g.right ? -1 : 0 } });
        const shift = valueShift(was, latest ? latest.value : null);
        if (shift) out.push(counters('world/values', shift));
        return true;
      });
    },

    // Each batch removes its public and private contributions in the same commit.
    // Keep the tag-only scan so even a restored game missing created_at can be erased.
    async erasePlayer(tag, { keepNumber = false, keepArcade = false } = {}) {
      if (!keepArcade) {
        for (const id of await this.lanternLikesOf(tag)) await this.likeLantern(id, tag, false);
        for (const w of await this.lanternsOf(tag)) await this.deleteLantern(w.id, tag);
      }
      const batch = 100;
      let erased = 0;
      for (;;) {
        const { count, more } = await transaction(async (tx, out) => {
          const found = await client.query({ collection: 'mosaics', where: [['player_tag', '==', tag]], limit: batch + 1, tx });
          const docs = found.slice(0, batch);
          const games = docs.map(d => toGame(d.data));
          /** @type {Record<string, number>} */
          const stats = {}, totals = /** @type {Record<string, number>} */ ({});
          /** @type {(into: Record<string, number>, from: Record<string, number>) => void} */
          const add = (into, from) => { for (const [k, n] of Object.entries(from)) into[k] = (into[k] || 0) + n; };
          for (const game of games) { const c = gameCounters(game, -1); add(stats, c.stats); add(totals, c.totals); }
          if (docs.length) out.push(...docs.map(d => ({ path: `mosaics/${d.id}`, delete: true })), counters('world/stats', stats), counters('world/totals', totals));

          const player = await client.get(`players/${tag}`, { tx });
          let more = found.length > batch;
          if (player) {
            // Among the newest batch + 1 games at least one must survive a partial sweep.
            const removed = new Set(docs.map(d => d.id));
            const recent = more ? await client.query({ collection: 'mosaics', where: [['player_tag', '==', tag]],
              orderBy: [['created_at', 'desc'], ['__name__', 'desc']], limit: batch + 1, tx }) : [];
            const latest = recent.find(d => !removed.has(d.id))?.data;
            const shift = valueShift(player.data.value ?? null, latest?.value ?? null);
            if (shift) out.push(counters('world/values', shift));
            if (!latest) out.push({ path: `players/${tag}`, delete: true });
            else out.push({ path: `players/${tag}`, merge: true, exists: true,
              set: latestDetails(toGame(latest)),
              increment: { games: totals.games, wins: totals.wins } });
          }
          if (more) await countGames(tx, out, games, -1);
          else {
            // Clear orphaned totals and player numbers even after a partial restore.
            // Bound these writes too, in case the tag has duplicate bindings.
            const owners = (await client.query({ collection: 'accounts', where: [['tag', '==', tag]], tx }))
              .filter(d => d.data.gaming_profile != null || d.data.device_summary != null || d.data.planets != null);
            const numbers = keepNumber ? [] : await client.query({ collection: 'player_ids', where: [['tag', '==', tag]], limit: batch + 1, tx });
            for (const owner of owners.slice(0, batch)) {
              out.push({ path: `accounts/${owner.id}`, set: { gaming_profile: null, device_summary: null, planets: null }, merge: true, exists: true });
            }
            for (const number of numbers.slice(0, batch)) out.push({ path: `player_ids/${number.id}`, delete: true });
            if (!keepArcade && await client.get(`arcade_scores/${tag}`, { tx })) out.push({ path: `arcade_scores/${tag}`, delete: true });
            more = owners.length > batch || numbers.length > batch;
          }
          return { count: docs.length, more };
        });
        erased += count;
        if (!more) return erased;
      }
    },

    // ---------- shared lantern worlds ----------
    async saveLantern(w) {
      return transaction(async (tx, out) => {
        const path = /** @type {const} */ (`lantern_worlds/${w.id}`);
        if (await client.get(path, { tx })) return false;
        out.push({ path, exists: false, set: { id: w.id, tag: w.tag, name: w.name, adult_name: w.adultName, number: w.number, land: w.land, stars: w.stars, won: w.won, picture: w.picture, created_at: w.createdAt, likes: 0 } });
        return true;
      });
    },
    async getLantern(id) { const d = await client.get(`lantern_worlds/${id}`); return d ? toLantern(d.data) : null; },
    async listLanterns(order, limit) {
      return (await client.query({ collection: 'lantern_worlds', orderBy: order === 'likes' ? [['likes', 'desc'], ['created_at', 'desc'], ['__name__', 'desc']] : [['created_at', 'desc'], ['__name__', 'desc']], limit })).map((d) => toLantern(d.data));
    },
    async lanternsOf(tag) {
      return (await client.query({ collection: 'lantern_worlds', where: [['tag', '==', tag]] })).map((d) => toLantern(d.data))
        .sort((a, b) => (a.createdAt + a.id < b.createdAt + b.id ? 1 : -1));
    },
    async nameLantern(id, tag, name, adultName) {
      return transaction(async (tx, out) => {
        const path = /** @type {const} */ (`lantern_worlds/${id}`), world = await client.get(path, { tx });
        if (world?.data.tag !== tag) return null;
        out.push({ path, set: { name, adult_name: adultName }, merge: true, exists: true });
        return { ...toLantern(world.data), name, adultName };
      });
    },
    // Its likes go first, in batches. The last batch and the world go together, so no like stays behind without its world.
    async deleteLantern(id, tag) {
      for (;;) {
        const done = await transaction(async (tx, out) => {
          const path = /** @type {const} */ (`lantern_worlds/${id}`), world = await client.get(path, { tx });
          if (world?.data.tag !== tag) return 'none';
          const likes = await client.query({ collection: 'lantern_likes', where: [['world_id', '==', id]], limit: 400, tx });
          for (const like of likes) out.push({ path: `lantern_likes/${like.id}`, delete: true });
          if (likes.length === 400) { out.push({ path, set: {}, merge: true, increment: { likes: -400 } }); return 'more'; }
          out.push({ path, delete: true, exists: true });
          return 'gone';
        });
        if (done !== 'more') return done === 'gone';
      }
    },
    async likeLantern(id, tag, on) {
      return transaction(async (tx, out) => {
        const path = /** @type {const} */ (`lantern_worlds/${id}`), mine = /** @type {const} */ (`lantern_likes/${id}_${tag}`);
        const world = await client.get(path, { tx }), before = await client.get(mine, { tx });
        if (!world) return null;
        if (!!before === on) return world.data.likes;
        out.push(on ? { path: mine, set: { world_id: id, tag }, exists: false } : { path: mine, delete: true }, { path, set: {}, merge: true, increment: { likes: on ? 1 : -1 } });
        return world.data.likes + (on ? 1 : -1);
      });
    },
    async lanternLikesOf(tag) { return (await client.query({ collection: 'lantern_likes', where: [['tag', '==', tag]] })).map((d) => d.data.world_id).sort(); },

    async issueInvite(owner, playerNumber, invite) {
      await transaction(async (tx, out) => {
        await uniqueOwner(owner.id, owner.tag, tx);
        const targets = await client.query({ collection: 'accounts', where: [['user_id', '==', playerNumber]], limit: 2, tx });
        const match = targets.length === 1 ? targets[0] : null;
        // A missing number gets the same response and sender export, but nobody can redeem it.
        const recipient = match && match.id === match.data.id && match.id !== owner.id ? match.id : null;
        out.push({ path: invitePath(owner.id), set: { ...invite, recipient } });
      });
    },
    async revokeInvite(owner, digest) {
      const path = invitePath(owner.id);
      await transaction(async (tx, out) => {
        const doc = await client.get(path, { tx });
        if (doc && (digest === undefined || digest === doc.data.digest)) out.push({ path, delete: true });
      });
    },
    async acceptInvite(owner, digest, now) {
      return transaction(async (tx, out) => {
        const found = await client.query({ collection: 'invites', where: [['digest', '==', digest]], limit: 2, tx });
        if (found.length !== 1) return null;
        const { id, data } = found[0];
        if (id === owner.id || data.recipient !== owner.id || !(Date.parse(data.expiresAt) > now().getTime())) return null;
        out.push({ path: invitePath(id), delete: true, exists: true });
        return { game: data.game, seed: data.seed, expiresAt: data.expiresAt };
      });
    },
    async outgoingInvite(owner) {
      const doc = await client.get(invitePath(owner.id));
      if (!doc) return null;
      const { game, seed, expiresAt } = doc.data;
      return { game, seed, expiresAt };
    },
    async pruneInvites(before) {
      // Recheck the expiry on each retry so a concurrent replacement survives.
      for (;;) {
        const count = await transaction(async (tx, out) => {
          const expired = await client.query({ collection: 'invites', where: [['expiresAt', '<=', before]], limit: 200, tx });
          for (const doc of expired) out.push({ path: invitePath(doc.id), delete: true });
          return expired.length;
        });
        if (count < 200) break;
      }
    },
    async saveDeviceSummary(accountId, tag, summary) {
      const clean = readDeviceSummary(summary);
      if (summary !== null && !clean) throw new Error('Invalid device summary.');
      await transaction(async (tx, out) => {
        const owner = await client.get(`accounts/${accountId}`, { tx });
        if (!owner || owner.data.tag !== tag) throw new Error('The sharing account is unavailable.');
        out.push({ path: `accounts/${accountId}`, set: { device_summary: clean }, merge: true, exists: true });
      });
    },
    async savePlanets(accountId, tag, planets) {
      const clean = readPlanets(planets);
      if (clean.length !== planets.length) throw new Error('Invalid planets.');
      await transaction(async (tx, out) => {
        const owner = await client.get(`accounts/${accountId}`, { tx });
        if (!owner || owner.data.tag !== tag) throw new Error('The game account is unavailable.');
        out.push({ path: `accounts/${accountId}`, set: { planets: clean.length ? clean : null }, merge: true, exists: true });
      });
    },

    // The API holds the account's change lock for this whole operation. Recheck
    // ownership inside every batch. Each commit changes the corresponding totals
    // exactly once, so an interrupted request can safely restart at the beginning.
    async withdrawGameDetails(accountId, tag) {
      const batch = 100;
      let changed = 0;
      /** @type {string | null} */
      let after = null;
      for (;;) {
        const page = await transaction(async (tx, out) => {
          const owner = await uniqueOwner(accountId, tag, tx);
          // A document ID cursor includes older rows that predate timestamp ordering.
          const found = await client.query({ collection: 'mosaics', where: [['player_tag', '==', tag]],
            orderBy: [['__name__', 'asc']], startAfter: after ? [after] : undefined, limit: batch + 1, tx });
          const player = await client.get(`players/${tag}`, { tx });
          /** @type {Record<string, number>} */
          const stats = {};
          let links = 0, count = 0;
          for (const { id, data: g } of found.slice(0, batch)) {
            if (!g.is_public && g.public_name == null && g.age_group == null && g.value == null &&
                !g.is_crypto && g.wallet == null && g.gender == null && g.country == null) continue;
            out.push({ path: `mosaics/${id}`, exists: true, merge: true,
              set: { public_name: null, is_public: false, value: null, age_group: null, wallet: null, is_crypto: false,
                ...(g.gender != null ? { gender: null } : {}), ...(g.country != null ? { country: null } : {}) } });
            count++;
            if (g.profile_version === 1 && g.is_crypto && g.wallet) links++;
            for (const [field, value] of [['age', g.age_group], ['value', g.value]]) {
              if (!field || value == null) continue;
              const from = key(field, value), to = key(field, null);
              stats[from] = (stats[from] || 0) - 1;
              stats[to] = (stats[to] || 0) + 1;
            }
          }
          if (Object.keys(stats).length) out.push(counters('world/stats', stats));
          if (player && (player.data.public_name != null || player.data.is_public || player.data.value != null)) {
            const shift = valueShift(player.data.value ?? null, null);
            if (shift) out.push(counters('world/values', shift));
            out.push({ path: `players/${tag}`, merge: true, exists: true,
              set: { public_name: null, is_public: false, value: null } });
          }
          const totals = readTotals(owner.gaming_profile);
          const next = found.length > batch ? found[batch - 1].id : null;
          if (totals?.linkedGames && (links || !next)) {
            const linkedGames = next ? Math.max(0, totals.linkedGames - links) : 0;
            out.push({ path: `accounts/${accountId}`, exists: true, merge: true, set: { gaming_profile: { ...totals, linkedGames } } });
          }
          return { count, next };
        });
        changed += page.count;
        if (!page.next) return changed;
        after = page.next;
      }
    },

    // Player numbers: random within the current series; a number is created only if nobody has it (exists: false).
    async reserveUserId(at) {
      const ids = await client.get('world/ids');
      let series = Math.floor(((ids && ids.data.count) || 0) / SERIES_SIZE);
      for (let tries = 0; ; tries++) {
        const id = `${series}_${String(randomInt(0, 1_000_000)).padStart(6, '0')}`;
        try {
          await client.commit([{ path: `player_ids/${id}`, set: { series, created_at: at, tag: null }, exists: false }, counters('world/ids', { count: 1 })]);
          return id;
        } catch (error) {
          if (/** @type {{ code?: string }} */ (error).code !== 'ALREADY_EXISTS') throw error;
          if (tries % 32 === 31) series++;
        }
      }
    },
    async bindUserId(id, tag) {
      return transaction(async (tx, out) => {
        const number = await client.get(`player_ids/${id}`, { tx });
        if (!number) return false;
        if (number.data.tag) return number.data.tag === tag;
        if ((await client.query({ collection: 'player_ids', where: [['tag', '==', tag]], limit: 1, tx })).length) return false;
        out.push({ path: `player_ids/${id}`, set: { tag }, merge: true });
        return true;
      });
    },

    async leaderboard(limit = 20) {
      const docs = await client.query({ collection: 'players', orderBy: [['wins', 'desc'], ['games', 'asc'], ['__name__', 'asc']], limit });
      return docs.map((d) => ({ tag: d.id, wins: d.data.wins || 0, games: d.data.games || 0,
        publicName: d.data.is_public === true ? d.data.public_name || null : null, userId: d.data.user_id || null }));
    },

    async saveArcadeScore(accountId, game, score) {
      if (!validScore(game, score)) return false;
      return transaction(async (tx, out) => {
        const current = await readArcade(accountId, tx);
        if (!current || (current.scores[game] ?? 0) >= score) return false;
        out.push({ path: current.path, set: { [game]: score }, merge: true });
        return true;
      });
    },
    async arcadeLeaders(game, limit = 20) {
      if (!isScoreGame(game) || !Number.isSafeInteger(limit) || limit < 1) return [];
      // orderBy omits absent fields. The automatic descending index already
      // orders equal scores by document name (the private tag), descending.
      const docs = await client.query({ collection: 'arcade_scores', orderBy: [[game, 'desc']], limit: Math.min(20, limit) });
      return docs.filter(d => validScore(game, d.data[game])).map(d => ({ tag: d.id, score: d.data[game] }));
    },
    async arcadeScoresOf(accountId) {
      return transaction(async tx => {
        const current = await readArcade(accountId, tx);
        return Object.fromEntries(Object.entries(current?.scores ?? {}).filter(([game, score]) => validScore(game, score)));
      });
    },
    async removeArcadeScore(accountId, game) {
      if (!isScoreGame(game)) return;
      await transaction(async (tx, out) => {
        const current = await readArcade(accountId, tx);
        if (!current || !Object.hasOwn(current.scores, game)) return;
        const scores = { ...current.scores };
        delete scores[game];
        out.push(Object.keys(scores).length ? { path: current.path, set: scores } : { path: current.path, delete: true });
      });
    },

    async world() {
      const [totals, values] = await Promise.all([client.get('world/totals'), client.get('world/values')]);
      const t = (totals && totals.data) || {}, v = (values && values.data) || {};
      return {
        games: t.games || 0, wins: t.wins || 0,
        sides: { lives: { games: t.lives_games || 0, lost: t.lives_lost || 0 }, dies: { games: t.dies_games || 0, lost: t.dies_lost || 0 } },
        values: VALUES.map((value) => ({ value, players: v[key('value', value)] || 0 })).filter((x) => x.players > 0),
        teams: Object.fromEntries(TEAMS.map((team) => [team, { games: t[`team_${team}_games`] || 0, wins: t[`team_${team}_wins`] || 0 }])),
      };
    },

    async officeCounts() {
      // The game counter is already maintained with each write. Count profiles in Firestore
      // itself, without listing private rows or borrowing the directory's page limit.
      const [stats, members] = await Promise.all([client.get('world/stats'), client.countProfiles()]);
      const games = stats?.data.games ?? 0;
      if (!Number.isSafeInteger(games) || games < 0) throw Error('Invalid game count.');
      return { games, members };
    },

    async stats() {
      const s = ((await client.get('world/stats')) || { data: /** @type {Record<string, number>} */ ({}) }).data;
      return {
        games: s.games || 0,
        // Games shared before December 2026 were counted under two older bands, 45-64 and 65+.
        ageGroup: [...AGE_GROUPS, null].map((value) => ({ value, games: (s[key('age', value)] || 0) + (value === '45+' ? (s[key('age', '45-64')] || 0) + (s[key('age', '65+')] || 0) : 0) })),
        value: [...VALUES, null].map((value) => ({ value, games: s[key('value', value)] || 0 })),
      };
    },

    async ledgerDay(day) { return (await client.query({ collection: 'ledger', where: [['day', '==', day]] })).map((d) => ({ id: d.id, proof: d.data.proof })); },
    async ledgerEntry(id) { const d = await client.get(`ledger/${id}`); return d ? { id, day: d.data.day, proof: d.data.proof } : null; },
    async saveAnchor(a) {
      await client.commit([{ path: `ledger_anchors/${a.day}`, set: { day: a.day, root: a.root, games: a.games, chain_id: a.chainId, tx_hash: a.txHash, height: a.height ?? null, at: a.at } }]);
    },
    async getAnchor(day) { const d = await client.get(`ledger_anchors/${day}`); return d ? toAnchor(d.data) : null; },
    async listAnchors(limit = 30) { return (await client.query({ collection: 'ledger_anchors', orderBy: [['day', 'desc']], limit })).map((d) => toAnchor(d.data)); },

    async memberStanding(accountId, at = Date.now()) {
      if (typeof accountId !== 'string' || !/^[\w-]{1,128}$/.test(accountId)) return null;
      return transaction(async tx => {
        const owner = await client.get(`accounts/${accountId}`, { tx });
        const address = owner?.data.wallet;
        if (!owner || owner.data.id !== accountId || !address || !isCosmosAddress(address)) return null;
        // A wallet shared by two login providers cannot vote through either.
        // Read membership, uniqueness and proof from one transaction snapshot.
        const links = await client.query({ collection: 'accounts', where: [['wallet', '==', address]], limit: 2, tx });
        if (links.length !== 1 || links[0].id !== accountId) return null;
        const profile = await client.get(`dao_profiles/${address}`, { tx });
        const history = memberHistory(owner.data, profile && toProfile(profile.data), at);
        if (!history) return null;
        // Reuse the player_tag/created_at index. Skip a whole day once proved,
        // even if it has thousands of results. Bound reads on untrusted history.
        let before = history.through;
        for (let page = 0; page < 14; page++) {
          const batch = await client.query({ collection: 'mosaics', tx,
            where: [['player_tag', '==', owner.data.tag], ['created_at', '>', history.joinedAt], ['created_at', page ? '<' : '<=', before]],
            orderBy: [['created_at', 'desc']], limit: 7 });
          for (const { data } of batch) history.count(data);
          if (batch.length < 7 || history.days.size === 7) return history.result();
          const last = batch[batch.length - 1].data.created_at;
          const day = last.slice(0, 10);
          before = history.days.has(day) ? day : last;
          if (before <= history.joinedAt) return history.result();
        }
        return null; // too many unverified rows to establish standing safely
      });
    },
    async saveProfile(p) { await client.commit(profileWrites(p)); },
    async hasOtherWalletOwner(accountId, address) { return otherOwner(accountId, address); },
    async saveLinkedProfile(accountId, p) {
      return transaction(async (tx, out) => {
        const owner = await client.get(`accounts/${accountId}`, { tx });
        if (!owner || (owner.data.wallet != null && owner.data.wallet !== p.address)) return false;
        // Reading the public row also serializes two first joins with the same wallet.
        const existing = await client.get(`dao_profiles/${p.address}`, { tx });
        if (await otherOwner(accountId, p.address, tx)) return false;
        out.push(...profileWrites({ ...p, joinedAt: existing?.data.joined_at ?? p.joinedAt }),
          { path: `accounts/${accountId}`, set: { wallet: p.address }, exists: true, merge: true });
        return true;
      });
    },
    async getProfile(address) { const d = await client.get(`dao_profiles/${address}`); return d ? toProfile(d.data) : null; },
    async deleteProfile(address, { at = new Date().toISOString(), remember = false } = {}) {
      if (!(await client.get(`dao_profiles/${address}`))) return false;
      await client.commit([{ path: `dao_profiles/${address}`, delete: true }, ...(remember ? [{ path: `dao_leavers/${address}`, set: { address, left_at: at } }] : [])]);
      return true;
    },
    async countProfiles() { return client.countProfiles(); },
    async listProfiles() {
      return (await client.query({ collection: 'dao_profiles', orderBy: [['joined_at', 'asc'], ['__name__', 'asc']], limit: 10_000 })).map((d) => toProfile(d.data));
    },
    async listLeavers() {
      return (await client.query({ collection: 'dao_leavers', orderBy: [['left_at', 'asc']], limit: 10_000 })).map((d) => ({ address: d.data.address, leftAt: d.data.left_at }));
    },
    async clearLeaver(address) { await client.commit([{ path: `dao_leavers/${address}`, delete: true }]); },
    // ---------- registered players and their sessions ----------
    async saveAccount(a, update) {
      if (update) {
        const set = update === 'login' ? { last_at: a.lastAt, human: a.human, human_at: a.humanAt } : { wallet: a.wallet ?? null };
        return client.commit([{ path: `accounts/${a.id}`, set, merge: true, exists: true }]);
      }
      const doc = { id: a.id, sub_hash: a.subHash, tag: a.tag, user_id: a.userId ?? null, human: a.human, human_at: a.humanAt ?? null, mfa: a.mfa, created_at: a.createdAt, last_at: a.lastAt, team: a.team ?? null, wallet: a.wallet ?? null };
      // Match SQLite's unique player tag and immutable sign-in binding. Distinct
      // accounts must never share the key used for history, erasure and export.
      await transaction(async (tx, out) => {
        const existing = await client.get(`accounts/${a.id}`, { tx });
        if (existing) {
          if (existing.data.sub_hash !== a.subHash || existing.data.tag !== a.tag) throw new Error('Account identity changed.');
          out.push({ path: `accounts/${a.id}`, set: doc, merge: true, exists: true });
          return;
        }
        const assigned = await client.query({ collection: 'accounts', where: [['tag', '==', a.tag]], limit: 1, tx });
        if (assigned.length) throw new Error('Player already registered.');
        out.push({ path: `account_subs/${a.subHash}`, set: { account_id: a.id }, exists: false },
          { path: `accounts/${a.id}`, set: doc, exists: false });
      });
    },
    async rekeyAccount(id, from, to) {
      // The account, its old binding and its new one change together, or not at all.
      return transaction(async (tx, out) => {
        const [account, link] = [await client.get(`accounts/${id}`, { tx }), await client.get(`account_subs/${from}`, { tx })];
        if (!account || account.data.sub_hash !== from || link?.data.account_id !== id) return false;
        out.push({ path: `account_subs/${to}`, set: { account_id: id }, exists: false }, { path: `accounts/${id}`, set: { sub_hash: to }, merge: true, exists: true },
          { path: `account_subs/${from}`, delete: true });
        return true;
      });
    },
    async accountBySub(subHash) {
      const link = await client.get(`account_subs/${subHash}`);
      if (!link) return null;
      const owner = await this.getAccount(link.data.account_id);
      if (!owner || owner.subHash !== subHash) throw new Error('Inconsistent account binding.');
      return owner;
    },
    async getAccount(id) {
      if (typeof id !== 'string' || !/^[\w-]+$/.test(id)) throw new Error('Invalid account reference.');
      const d = await client.get(`accounts/${id}`);
      if (!d) return null;
      if (d.id !== id || d.data.id !== id) throw new Error('Inconsistent account reference.');
      const owner = await uniqueOwner(id, d.data.tag);
      const totals = readTotals(owner.gaming_profile);
      const deviceSummary = readDeviceSummary(owner.device_summary), planets = readPlanets(owner.planets);
      return { ...(totals ? { gamingTotals: totals } : {}), ...(deviceSummary ? { deviceSummary } : {}), ...(planets.length ? { planets } : {}),
        id: owner.id, subHash: owner.sub_hash, tag: owner.tag, userId: owner.user_id ?? null, human: owner.human,
        humanAt: owner.human_at ?? null, mfa: owner.mfa, createdAt: owner.created_at, lastAt: owner.last_at,
        team: owner.team ?? null, wallet: owner.wallet ?? null };
    },
    async deleteAccount(id) {
      const a = await this.getAccount(id);
      if (!a) return false;
      // Every session first, in batches (an account may have more than one commit can hold), then the account.
      await this.deleteSessionsOf(id, null);
      // The final batch and account removal commit together. Issuance checks the
      // recipient account in its transaction, so deleting it cannot strand a link.
      for (;;) {
        const done = await transaction(async (tx, out) => {
          const incoming = await client.query({ collection: 'invites', where: [['recipient', '==', id]], limit: 200, tx });
          for (const doc of incoming) if (doc.id !== id) out.push({ path: invitePath(doc.id), delete: true });
          if (incoming.length === 200) return false;
          const link = await client.get(`account_subs/${a.subHash}`, { tx });
          if (link?.data.account_id === id) out.push({ path: `account_subs/${a.subHash}`, delete: true });
          out.push({ path: invitePath(id), delete: true }, { path: `accounts/${id}`, delete: true }, { path: `arcade_scores/${a.tag}`, delete: true });
          return true;
        });
        if (done) return true;
      }
    },
    async saveSession(x) { await client.commit([{ path: `sessions/${x.hash}`, set: { account_id: x.accountId, expires_at: x.expiresAt }, exists: false }]); },
    async getSession(hash) { const d = await client.get(`sessions/${hash}`); return d ? { hash, accountId: d.data.account_id, expiresAt: d.data.expires_at } : null; },
    async deleteSession(hash) { await client.commit([{ path: `sessions/${hash}`, delete: true }]); },
    async forgetWallet(address) {
      for (const collection of /** @type {const} */ (['mosaics', 'accounts'])) {
        for (;;) {
          // A concurrent erase or wallet change must never be undone by this cleanup.
          const count = await transaction(async (tx, out) => {
            const docs = await client.query({ collection, where: [['wallet', '==', address]], limit: 200, tx });
            for (const d of docs) {
              const totals = 'gaming_profile' in d.data && readTotals(d.data.gaming_profile);
              out.push({ path: `${collection}/${d.id}`, exists: true, merge: true,
                set: collection === 'mosaics' ? { wallet: null, is_crypto: false } :
                  { wallet: null, gaming_profile: totals ? { ...totals, linkedGames: 0 } : null } });
            }
            return docs.length;
          });
          if (count < 200) break;
        }
      }
    },
    async deleteSessionsOf(accountId, keep) {
      for (;;) {
        const found = await client.query({ collection: 'sessions', where: [['account_id', '==', accountId]], limit: 500 });
        const gone = found.filter((d) => d.id !== keep);
        if (gone.length) await client.commit(gone.map((d) => ({ path: `sessions/${d.id}`, delete: true })));
        if (found.length < 500 || !gone.length) return;
      }
    },
    // Sessions that ran out, in batches (Firestore allows 500 writes per commit).
    async pruneSessions(before) {
      let erased = 0;
      for (;;) {
        const old = await client.query({ collection: 'sessions', where: [['expires_at', '<', before]], limit: 400 });
        if (!old.length) return erased;
        await client.commit(old.map((d) => ({ path: `sessions/${d.id}`, delete: true })));
        erased += old.length;
      }
    },
    // ---------- reports and what was decided about them ----------
    async saveReport(r) {
      await client.commit([{ path: `reports/${r.id}`, exists: false, set: { id: r.id, kind: r.kind, target: r.target, reason: r.reason, note: r.note ?? null, reporter: r.reporter,
        day: r.day, created_at: r.createdAt, status: r.status, decided_at: r.decidedAt ?? null } }]);
    },
    async getReport(id) { const d = await client.get(`reports/${id}`); return d ? toReport(d.data) : null; },
    async itemReports(kind, target, status = 'open') {
      const docs = await client.query({ collection: 'reports', where: [['kind', '==', kind], ['target', '==', target], ['status', '==', status]], limit: 1000 });
      return docs.map((d) => toReport(d.data)).sort(byAge);
    },
    async listReports({ status = 'open', limit = 500 } = {}) {
      return (await client.query({ collection: 'reports', where: [['status', '==', status]], orderBy: [['created_at', 'desc'], ['__name__', 'desc']], limit })).map((d) => toReport(d.data));
    },
    // In batches, as Firestore allows 500 writes per commit.
    async decideReports(kind, target, status, at) {
      let decided = 0;
      for (;;) {
        const open = await client.query({ collection: 'reports', where: [['kind', '==', kind], ['target', '==', target], ['status', '==', 'open']], limit: 400 });
        if (!open.length) return decided;
        await client.commit(open.map((d) => ({ path: `reports/${d.id}`, set: { status, decided_at: at }, merge: true })));
        decided += open.length;
      }
    },
    // Only decided reports carry a decision time, so a range on it finds them without another index.
    async pruneReports(before) {
      let erased = 0;
      for (;;) {
        const old = (await client.query({ collection: 'reports', where: [['decided_at', '<', before]], limit: 400 })).filter((d) => d.data.status !== 'open');
        if (!old.length) return erased;
        await client.commit(old.map((d) => ({ path: `reports/${d.id}`, delete: true })));
        erased += old.length;
      }
    },
    async saveModeration(m) {
      await client.commit([{ path: moderationPath(m.kind, m.target), set: { kind: m.kind, target: m.target, state: m.state, since: m.since, statement: m.statement ?? null } }]);
    },
    async listModeration() {
      return (await client.query({ collection: 'moderation', limit: 10_000 })).map((d) => ({ kind: /** @type {Moderation['kind']} */ (d.data.kind), target: d.data.target,
        state: /** @type {Moderation['state']} */ (d.data.state), since: d.data.since, statement: d.data.statement ?? null }))
        .sort((a, b) => (a.since < b.since ? -1 : a.since > b.since ? 1 : a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : a.target < b.target ? -1 : a.target > b.target ? 1 : 0));
    },
    async close() {},
  };
}
