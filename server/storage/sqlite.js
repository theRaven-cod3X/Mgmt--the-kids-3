// Storage in one SQLite file on the server (the Hostinger VPS). Built into Node 22.13 and newer: no dependencies.
// Every method is async, so this store and the Firestore store can be swapped without touching the server.
import { storedFacts } from '../world-measurements.js';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { randomInt } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { applyChanges } from './changes.js';
import { changeTotals, readTotals } from '../gaming-profile.js';
import { addressFromPublicKey, dayProof, gameProof } from '../dao.js';
import { isScoreGame, validScore } from '../../public/game-scores.js';
import { readDeviceSummary } from '../device-summary.js';
import { readPlanets } from '../../public/saved-planets.js';

/** @typedef {import('../types.js').Game} Game */
/** @typedef {import('../types.js').Profile} Profile */
/** @typedef {import('../types.js').Account} Account */
/** @typedef {import('../types.js').Anchor} Anchor */
/** @typedef {import('../types.js').Store} Store */
// Rows as SQLite gives them back, table by table.
/**
 * @typedef {{ id: string, small: string, big: string, guess: string, alive: number, right: number, generations: number, levels: string,
 *   age_group: string | null, wallet: string | null, delete_hash: string, created_at: string, player_tag: string | null, value: string | null,
 *   is_crypto: number, is_public: number, public_name: string | null, proof: string, parent_id: string | null, level: number | null,
 *   size: number | null, team: string | null, user_id: string | null, end_state: string | null, world_facts: string | null, profile_version: number | null }} GameRow
 */
/** @typedef {{ address: string, handle: string, name: string | null, public_key: string, joined_at: string }} ProfileRow */
/**
 * @typedef {{ id: string, sub_hash: string, tag: string, user_id: string | null, human: string, human_at: string | null, mfa: string,
 *   created_at: string, last_at: string, team?: string | null, wallet?: string | null, gaming_profile?: string | null, device_summary?: string | null, planets?: string | null }} AccountRow
 */
/** @typedef {{ day: string, root: string, games: number, chain_id: string, tx_hash: string, height: number | null, at: string }} AnchorRow */
/** @typedef {{ n: number }} CountRow */
/**
 * @typedef {{ id: string, kind: string, target: string, reason: string, note: string | null, reporter: string, day: string, created_at: string,
 *   status: string, decided_at: string | null }} ReportRow
 */
/** @typedef {{ kind: string, target: string, state: string, since: string, statement: string | null }} ModerationRow */
/** @typedef {import('../types.js').Report} Report */
/** @typedef {import('../types.js').Moderation} Moderation */

export const SERIES_SIZE = 500_000; // player numbers per series: 0_000000 to 0_999999 holds at most this many, then 1_…

/** @typedef {{ tag: string, user_id?: string | null, wallet?: string | null }} MemberAccount */
/** @typedef {{ player_tag?: string | null, user_id?: string | null, created_at: string, wallet?: string | null, is_crypto: boolean | number, profile_version?: number | null }} MemberGame */
/** @param {string} timestamp */
function serverTime(timestamp) {
  return typeof timestamp === 'string' && Number.isFinite(Date.parse(timestamp)) && new Date(timestamp).toISOString() === timestamp;
}

// Both stores use the signed join's retained key. The server verifies the
// challenge on join and stores neither it nor the signature. Recheck that the
// key still derives the canonical wallet before attributing play to a member.
/** @param {MemberAccount} owner @param {Profile | null} profile @param {number} at */
export function memberHistory(owner, profile, at) {
  if (!profile || typeof owner.tag !== 'string' || !owner.tag || profile.address !== owner.wallet ||
      typeof profile.handle !== 'string' || !profile.handle.trim() || typeof profile.publicKey !== 'string' ||
      profile.publicKey.length !== 44 || !serverTime(profile.joinedAt) ||
      !Number.isSafeInteger(at) || at > 8.64e15 || Date.parse(profile.joinedAt) > at) return null;
  const key = Buffer.from(profile.publicKey, 'base64');
  if (key.length !== 33 || ![2, 3].includes(key[0]) || addressFromPublicKey(key) !== owner.wallet) return null;
  const { address, handle, joinedAt } = profile;
  const through = new Date(at).toISOString();
  /** @type {Set<string>} */
  const days = new Set();
  return {
    joinedAt, through, days,
    /** @param {MemberGame} g */
    count(g) {
      if (days.size >= 7 || g.player_tag !== owner.tag || (g.user_id ?? null) !== (owner.user_id ?? null) ||
          !serverTime(g.created_at) || g.created_at <= joinedAt || g.created_at > through) return;
      // Older anonymous games allowed client-supplied tags and player numbers.
      // Count only server-marked adult shares or a matching verified wallet.
      const verified = g.wallet === address && (g.is_crypto === true || g.is_crypto === 1);
      if (!verified && (g.profile_version !== 1 || g.wallet != null || g.is_crypto)) return;
      days.add(g.created_at.slice(0, 10));
    },
    result() { return { address, handle, joinedAt, playDays: days.size }; },
  };
}

// Keep old rows and games with unreadable optional metadata available for replay and erasure.
/** @param {string | null} value @returns {Pick<Game, 'worldFacts'>} */
function readWorldFacts(value) {
  if (!value) return {};
  try {
    const facts = /** @type {Game['worldFacts']} */ (JSON.parse(value));
    if (storedFacts(facts)) return { worldFacts: facts };
  } catch { /* The game and its proof are independent of these facts. */ }
  return {};
}

/** @type {(r: GameRow | undefined) => Game | null} */
const toGame = (r) => (!r ? null : {
  id: r.id, small: r.small, big: r.big, guess: r.guess, alive: !!r.alive, right: !!r.right, generations: r.generations, levels: r.levels,
  ageGroup: r.age_group, wallet: r.wallet, deleteHash: r.delete_hash, createdAt: r.created_at, tag: r.player_tag, value: r.value,
  crypto: r.is_crypto === 1, isPublic: r.is_public === 1, publicName: r.is_public === 1 ? r.public_name : null, proof: r.proof,
  parentId: r.parent_id ?? null, level: r.level ?? 0, size: r.size ?? 32, team: r.team ?? null, userId: r.user_id ?? null, end: r.end_state ?? null,
  ...readWorldFacts(r.world_facts), ...(r.profile_version === 1 ? { profileVersion: 1 } : {}),
});
/** @type {(r: ProfileRow | undefined) => Profile | null} */
const toProfile = (r) => (r ? { address: r.address, handle: r.handle, name: r.name, publicKey: r.public_key, joinedAt: r.joined_at } : null);
/** @type {(r: AccountRow | undefined) => Account | null} */
const toAccount = (r) => {
  if (!r) return null;
  const totals = readTotals(r.gaming_profile);
  let deviceSummary = null;
  if (r.device_summary) {
    try { deviceSummary = readDeviceSummary(JSON.parse(r.device_summary)); }
    catch { /* A damaged optional snapshot must not block account recovery or erasure. */ }
  }
  /** @type {import('../../public/saved-planets.js').SavedPlanet[]} */
  let planets = [];
  if (r.planets) try { planets = readPlanets(JSON.parse(r.planets)); } catch { /* as above */ }
  return { id: r.id, subHash: r.sub_hash, tag: r.tag, userId: r.user_id, human: r.human, humanAt: r.human_at, mfa: r.mfa, createdAt: r.created_at, lastAt: r.last_at, team: r.team ?? null, wallet: r.wallet ?? null,
    ...(totals ? { gamingTotals: totals } : {}), ...(deviceSummary ? { deviceSummary } : {}), ...(planets.length ? { planets } : {}) };
};
/** @type {(r: AnchorRow | undefined) => Anchor | null} */
const toAnchor = (r) => (r ? { day: r.day, root: r.root, games: r.games, chainId: r.chain_id, txHash: r.tx_hash, height: r.height, at: r.at } : null);
/** @type {(r: ReportRow) => Report} */
const toReport = (r) => ({ id: r.id, kind: /** @type {Report['kind']} */ (r.kind), target: r.target, reason: r.reason, note: r.note ?? null, reporter: r.reporter, day: r.day,
  createdAt: r.created_at, status: /** @type {Report['status']} */ (r.status), decidedAt: r.decided_at ?? null });
/** @type {(r: ModerationRow) => Moderation} */
const toModeration = (r) => ({ kind: /** @type {Moderation['kind']} */ (r.kind), target: r.target, state: /** @type {Moderation['state']} */ (r.state), since: r.since, statement: r.statement ?? null });

/** @param {{ dbPath: string }} options @returns {Store} */
export function createSqliteStore({ dbPath }) {
  if (dbPath !== ':memory:') mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  // WAL lets the nightly backup (sqlite3 .backup) read while games are saved, and the busy timeout makes a save wait
  // a moment for a lock instead of failing at once with "database is locked".
  if (dbPath !== ':memory:') db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  // What is erased (a game, an account, a session) is overwritten with zeros in the file, not only marked free: else it
  // stays readable in the file and in every nightly copy of it, after the player was told it was gone (GDPR Art. 17).
  db.exec('PRAGMA secure_delete = ON;');
  // The tables, as numbered changes (see changes.js). Change 1 is everything this file made at start until 23 Dec 2026:
  // it only adds what is missing, so a database of any earlier day comes out the same. New changes go after it.
  applyChanges(db, 'life', [{ title: 'the tables and columns as they stood on 23 December 2026', run: () => {
  db.exec(`CREATE TABLE IF NOT EXISTS mosaics (
    id TEXT PRIMARY KEY,
    small TEXT NOT NULL, big TEXT NOT NULL,          -- the two drawings
    guess TEXT NOT NULL, alive INTEGER NOT NULL, right INTEGER NOT NULL,
    generations INTEGER NOT NULL, levels TEXT NOT NULL, -- the mosaic
    age_group TEXT, gender TEXT, country TEXT,        -- optional answers, adults only, never shown publicly (gender and country are no longer asked)
    wallet TEXT,                                      -- optional, never shown publicly
    delete_hash TEXT NOT NULL,                        -- lets the player who made it erase it
    created_at TEXT NOT NULL
  )`);
  // Columns added after the first version. Older databases get them on start.
  const columns = () => db.prepare('PRAGMA table_info(mosaics)').all().map((c) => c.name);
  for (const [name, type] of [['player_tag', 'TEXT'], ['value', 'TEXT'], ['is_crypto', 'INTEGER NOT NULL DEFAULT 0'], ['is_public', 'INTEGER NOT NULL DEFAULT 0'], ['public_name', 'TEXT'], ['proof', 'TEXT'],
    ['parent_id', 'TEXT'], ['level', 'INTEGER NOT NULL DEFAULT 0'], ['size', 'INTEGER NOT NULL DEFAULT 32'], ['team', 'TEXT'], ['user_id', 'TEXT'], ['end_state', 'TEXT'],
    ['world_facts', 'TEXT'], ['profile_version', 'INTEGER']]) {
    if (!columns().includes(name)) db.exec(`ALTER TABLE mosaics ADD COLUMN ${name} ${type}`);
  }
  db.exec(`CREATE INDEX IF NOT EXISTS mosaics_created ON mosaics (created_at DESC);
    CREATE INDEX IF NOT EXISTS mosaics_tag ON mosaics (player_tag, created_at DESC);
    -- One fingerprint per game, kept even when the game is erased, so a published day never changes.
    CREATE TABLE IF NOT EXISTS ledger (id TEXT PRIMARY KEY, day TEXT NOT NULL, proof TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS ledger_day ON ledger (day);
    -- Where each closed day's ledger root was written on a chain.
    CREATE TABLE IF NOT EXISTS ledger_anchors (day TEXT PRIMARY KEY, root TEXT NOT NULL, games INTEGER NOT NULL, chain_id TEXT NOT NULL, tx_hash TEXT NOT NULL, height INTEGER, at TEXT NOT NULL);
    -- Players who chose to join the DAO with a wallet signature. Only public facts.
    CREATE TABLE IF NOT EXISTS dao_profiles (address TEXT PRIMARY KEY, handle TEXT NOT NULL, name TEXT, public_key TEXT NOT NULL, joined_at TEXT NOT NULL);
    -- Members who left while the DAO is kept on a chain: held only until the chain's list no longer has them.
    CREATE TABLE IF NOT EXISTS dao_leavers (address TEXT PRIMARY KEY, left_at TEXT NOT NULL);
    -- Player numbers (0_123456): handed out before a player is created, tied to their random tag with their first shared game.
    CREATE TABLE IF NOT EXISTS player_ids (id TEXT PRIMARY KEY, series INTEGER NOT NULL, created_at TEXT NOT NULL, tag TEXT);
    CREATE UNIQUE INDEX IF NOT EXISTS player_ids_tag ON player_ids (tag) WHERE tag IS NOT NULL;
    -- Registered players: the only people whose games are kept. Signed in with Google (two-step verification is Google's).
    -- sub_hash is a keyed hash of Google's account number; no email, name or photo is ever kept.
    CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, sub_hash TEXT NOT NULL UNIQUE, tag TEXT NOT NULL UNIQUE, user_id TEXT,
      human TEXT NOT NULL, human_at TEXT, mfa TEXT NOT NULL, created_at TEXT NOT NULL, last_at TEXT NOT NULL);
    -- One opt-in best per player and mini-game. No history, timestamps or session details.
    CREATE TABLE IF NOT EXISTS arcade_scores (
      tag TEXT NOT NULL REFERENCES accounts(tag) ON DELETE CASCADE,
      game TEXT NOT NULL, score INTEGER NOT NULL CHECK(score >= 0), PRIMARY KEY(tag, game));
    CREATE INDEX IF NOT EXISTS arcade_leaders ON arcade_scores (game, score DESC, tag DESC);
    CREATE INDEX IF NOT EXISTS accounts_number ON accounts (user_id);
    CREATE TABLE IF NOT EXISTS invites (
      sender TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
      recipient TEXT REFERENCES accounts(id) ON DELETE CASCADE, digest TEXT NOT NULL UNIQUE,
      game TEXT NOT NULL, seed INTEGER NOT NULL, expires_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS invites_recipient ON invites (recipient);
    CREATE INDEX IF NOT EXISTS invites_expiry ON invites (expires_at);
    -- Sign-in sessions: only a hash of each session token, with its expiry.
    CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, account_id TEXT NOT NULL, expires_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS sessions_account ON sessions (account_id);
    CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions (expires_at);
    -- Reports (the DSA's notice and action), added on 15 Dec 2026; an older database gets the two tables on start.
    -- No network address is ever written: reporter is a one-way code made with a key that is thrown away at midnight.
    CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, kind TEXT NOT NULL, target TEXT NOT NULL, reason TEXT NOT NULL, note TEXT,
      reporter TEXT NOT NULL, day TEXT NOT NULL, created_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', decided_at TEXT);
    CREATE INDEX IF NOT EXISTS reports_item ON reports (kind, target, status);
    CREATE INDEX IF NOT EXISTS reports_status ON reports (status, created_at);
    -- What happened to a reported world or nickname: hidden by reports, then kept or removed by the owner's decision.
    CREATE TABLE IF NOT EXISTS moderation (kind TEXT NOT NULL, target TEXT NOT NULL, state TEXT NOT NULL, since TEXT NOT NULL, statement TEXT,
      PRIMARY KEY (kind, target));`);
  // An account's team and proven wallet came later too.
  const accountColumns = db.prepare('PRAGMA table_info(accounts)').all().map((c) => c.name);
  for (const name of ['team', 'wallet', 'gaming_profile', 'device_summary', 'planets']) if (!accountColumns.includes(name)) db.exec(`ALTER TABLE accounts ADD COLUMN ${name} TEXT`);
  db.exec('CREATE INDEX IF NOT EXISTS accounts_wallet ON accounts (wallet) WHERE wallet IS NOT NULL');
  // Games saved before fingerprints existed get theirs now, once.
  for (const r of /** @type {GameRow[]} */ (db.prepare('SELECT * FROM mosaics WHERE proof IS NULL').all())) {
    const game = /** @type {Game} */ (toGame(r));
    // A restore might already include the original receipt in the ledger.
    const entry = db.prepare('SELECT proof FROM ledger WHERE id = ?').get(r.id);
    const proof = entry && entry.proof === gameProof(game) ? entry.proof : dayProof(game);
    db.prepare('UPDATE mosaics SET proof = ? WHERE id = ?').run(proof, r.id);
    db.prepare('INSERT OR IGNORE INTO ledger (id, day, proof) VALUES (?, ?, ?)').run(r.id, r.created_at.slice(0, 10), proof);
  }
  } }, { title: 'the gender and country answers, no longer asked, are erased and their columns removed', run: () => {
    // The owner's decision of 23 Dec 2026. Nothing read or wrote these columns any more. secure_delete is on, so the
    // old answers are overwritten in the file, not only unlinked.
    const have = db.prepare('PRAGMA table_info(mosaics)').all().map((c) => c.name);
    for (const name of ['gender', 'country']) if (have.includes(name)) db.exec(`ALTER TABLE mosaics DROP COLUMN ${name}`);
  } }, { title: 'lantern worlds that signed-in adults share, and who likes them', run: () => {
    db.exec(`CREATE TABLE IF NOT EXISTS lantern_worlds (id TEXT PRIMARY KEY, tag TEXT NOT NULL, name TEXT, adult_name INTEGER NOT NULL DEFAULT 0, number INTEGER NOT NULL, land INTEGER NOT NULL, stars INTEGER NOT NULL, won INTEGER NOT NULL,
        picture TEXT NOT NULL, created_at TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS lantern_worlds_tag ON lantern_worlds (tag, created_at DESC);
      CREATE INDEX IF NOT EXISTS lantern_worlds_created ON lantern_worlds (created_at DESC);
      CREATE TABLE IF NOT EXISTS lantern_likes (world_id TEXT NOT NULL REFERENCES lantern_worlds(id) ON DELETE CASCADE, tag TEXT NOT NULL, PRIMARY KEY (world_id, tag));
      CREATE INDEX IF NOT EXISTS lantern_likes_tag ON lantern_likes (tag);`);
  } }]);

  const insert = db.prepare(`INSERT INTO mosaics (id, small, big, guess, alive, right, generations, levels, age_group, wallet, delete_hash, created_at,
    player_tag, value, is_crypto, is_public, public_name, proof, parent_id, level, size, team, user_id, end_state, world_facts, profile_version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  /** @type {(kinds?: string[]) => string} */
  const kindFilter = (kinds = []) => {
    const parts = [kinds.includes('crypto') ? 'is_crypto = 1' : null, kinds.includes('public') ? 'is_public = 1' : null].filter(Boolean);
    return parts.length ? ` AND (${parts.join(' OR ')})` : '';
  };
  /** @type {<T>(work: () => T) => T} */
  const tx = (work) => { db.exec('BEGIN'); try { const out = work(); db.exec('COMMIT'); return out; } catch (error) { db.exec('ROLLBACK'); throw error; } };

  /** @param {string} rest what follows FROM @param {(string | number)[]} values @returns {import('../types.js').LanternWorld[]} */
  const lanterns = (rest, ...values) => /** @type {any[]} */ (db.prepare(`SELECT id, tag, name, adult_name AS adultName, number, land, stars, won, picture, created_at AS createdAt,
    (SELECT COUNT(*) FROM lantern_likes WHERE world_id = lantern_worlds.id) AS likes FROM lantern_worlds ${rest}`).all(...values).map((r) => ({ ...r, adultName: r.adultName === 1 })));

  // Only game transactions own these counters. A concurrent login cannot overwrite them.
  /** @param {Game} g @param {1 | -1} sign @param {string} [accountId] */
  function countGame(g, sign, accountId) {
    if (g.profileVersion !== 1 && !accountId) return;
    const owner = toAccount(/** @type {AccountRow | undefined} */ (db.prepare('SELECT * FROM accounts WHERE tag = ?').get(g.tag)));
    if (!owner || owner.userId !== g.userId || (sign > 0 && owner.id !== accountId)) {
      if (sign < 0) return;
      throw new Error('The sharing account is unavailable.');
    }
    if (sign > 0 && g.wallet && (owner.wallet !== g.wallet ||
        !db.prepare('SELECT 1 FROM dao_profiles WHERE address = ?').get(g.wallet))) {
      throw new Error('Wallet link changed during Share.');
    }
    if (sign > 0 && owner.team && owner.team !== g.team) throw new Error('The team changed during Share.');
    if (sign > 0 && g.team && !owner.team) db.prepare('UPDATE accounts SET team = ? WHERE id = ?').run(g.team, owner.id);
    if (g.profileVersion !== 1) return;
    const next = changeTotals(owner.gamingTotals, g, sign);
    db.prepare('UPDATE accounts SET gaming_profile = ? WHERE id = ?').run(next ? JSON.stringify(next) : null, owner.id);
  }

  /** @param {string} accountId @param {string} address */
  const otherOwner = (accountId, address) => !!db.prepare('SELECT 1 FROM accounts WHERE wallet = ? AND id <> ?').get(address, accountId);

  /** @param {Profile} p */
  function writeProfile(p) {
    db.prepare(`INSERT INTO dao_profiles (address, handle, name, public_key, joined_at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (address) DO UPDATE SET handle = excluded.handle, name = excluded.name, public_key = excluded.public_key`).run(p.address, p.handle, p.name, p.publicKey, p.joinedAt);
    db.prepare('DELETE FROM dao_leavers WHERE address = ?').run(p.address);
  }

  return {
    kind: 'sqlite',
    async saveGame(g, accountId) {
      tx(() => {
        insert.run(g.id, g.small, g.big, g.guess, g.alive ? 1 : 0, g.right ? 1 : 0, g.generations, g.levels, g.ageGroup, g.wallet, g.deleteHash, g.createdAt,
          g.tag, g.value, g.crypto ? 1 : 0, g.isPublic === true ? 1 : 0, g.isPublic === true ? g.publicName : null, g.proof, g.parentId ?? null, g.level ?? 0, g.size ?? 32, g.team ?? null, g.userId ?? null, g.end ?? null,
          storedFacts(g.worldFacts) ? JSON.stringify(g.worldFacts) : null, g.profileVersion ?? null);
        countGame(g, 1, accountId);
        db.prepare('INSERT INTO ledger (id, day, proof) VALUES (?, ?, ?)').run(g.id, g.createdAt.slice(0, 10), g.proof);
      });
    },
    async getGame(id) { return toGame(/** @type {GameRow | undefined} */ (db.prepare('SELECT * FROM mosaics WHERE id = ?').get(id))); },
    async listGames({ before = '9999', after, limit = 24, kinds = [] } = {}) {
      const cursor = after ? '(created_at, id) < (?, ?) AND ' : '';
      const rows = /** @type {GameRow[]} */ (db.prepare(`SELECT * FROM mosaics WHERE ${cursor}created_at < ?${kindFilter(kinds)} ORDER BY created_at DESC, id DESC LIMIT ?`)
        .all(...(after ? [after.createdAt, after.id] : []), before, limit));
      return /** @type {Game[]} */ (rows.map(toGame));
    },
    async gamesOf(tag, limit = 5000, after) {
      const cursor = after ? ' AND (created_at, id) < (?, ?)' : '';
      const rows = /** @type {GameRow[]} */ (db.prepare(`SELECT * FROM mosaics WHERE player_tag = ?${cursor} ORDER BY created_at DESC, id DESC LIMIT ?`)
        .all(tag, ...(after ? [after.createdAt, after.id] : []), limit));
      return /** @type {Game[]} */ (rows.map(toGame));
    },
    async deleteGame(id) {
      return tx(() => {
        const g = toGame(/** @type {GameRow | undefined} */ (db.prepare('DELETE FROM mosaics WHERE id = ? RETURNING *').get(id)));
        if (!g) return false;
        countGame(g, -1);
        return true;
      });
    },
    // A player's games, their place on the board, and their player number all go. Erasing results alone
    // keeps a registered account's reserved player number; the legacy tag-only request keeps its arcade scores.
    async erasePlayer(tag, { keepNumber = false, keepArcade = false } = {}) {
      return tx(() => {
        const erased = Number(db.prepare('DELETE FROM mosaics WHERE player_tag = ?').run(tag).changes);
        if (!keepArcade) {
          db.prepare('DELETE FROM arcade_scores WHERE tag = ?').run(tag);
          db.prepare('DELETE FROM lantern_likes WHERE tag = ? OR world_id IN (SELECT id FROM lantern_worlds WHERE tag = ?)').run(tag, tag);
          db.prepare('DELETE FROM lantern_worlds WHERE tag = ?').run(tag);
        }
        if (!keepNumber) db.prepare('DELETE FROM player_ids WHERE tag = ?').run(tag);
        db.prepare('UPDATE accounts SET gaming_profile = NULL, device_summary = NULL, planets = NULL WHERE tag = ?').run(tag);
        return erased;
      });
    },

    // ---------- shared lantern worlds ----------
    async saveLantern(w) {
      return Number(db.prepare('INSERT OR IGNORE INTO lantern_worlds (id, tag, name, adult_name, number, land, stars, won, picture, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(w.id, w.tag, w.name, w.adultName ? 1 : 0, w.number, w.land, w.stars, w.won, w.picture, w.createdAt).changes) > 0;
    },
    async getLantern(id) { return lanterns('WHERE id = ?', id)[0] ?? null; },
    async listLanterns(order, limit) { return lanterns(`ORDER BY ${order === 'likes' ? 'likes DESC, ' : ''}created_at DESC, id DESC LIMIT ?`, limit); },
    async lanternsOf(tag) { return lanterns('WHERE tag = ? ORDER BY created_at DESC, id DESC', tag); },
    async nameLantern(id, tag, name, adultName) {
      const { changes } = db.prepare('UPDATE lantern_worlds SET name = ?, adult_name = ? WHERE id = ? AND tag = ?').run(name, adultName ? 1 : 0, id, tag);
      return changes ? lanterns('WHERE id = ?', id)[0] ?? null : null;
    },
    async deleteLantern(id, tag) {
      return tx(() => {
        if (!db.prepare('SELECT 1 FROM lantern_worlds WHERE id = ? AND tag = ?').get(id, tag)) return false;
        db.prepare('DELETE FROM lantern_likes WHERE world_id = ?').run(id);
        db.prepare('DELETE FROM lantern_worlds WHERE id = ?').run(id);
        return true;
      });
    },
    async likeLantern(id, tag, on) {
      return tx(() => {
        if (!on) db.prepare('DELETE FROM lantern_likes WHERE world_id = ? AND tag = ?').run(id, tag);
        else db.prepare('INSERT OR IGNORE INTO lantern_likes (world_id, tag) SELECT id, ? FROM lantern_worlds WHERE id = ?').run(tag, id);
        return lanterns('WHERE id = ?', id)[0]?.likes ?? null;
      });
    },
    async lanternLikesOf(tag) { return db.prepare('SELECT world_id FROM lantern_likes WHERE tag = ? ORDER BY world_id').all(tag).map((r) => String(r.world_id)); },

    async issueInvite(owner, playerNumber, invite) {
      // Unknown or ambiguous numbers produce an unredeemable board. The sender
      // cannot use the response or their export as a directory of accounts.
      tx(() => {
        const targets = db.prepare('SELECT id FROM accounts WHERE user_id = ? LIMIT 2').all(playerNumber);
        const recipient = targets.length === 1 && targets[0].id !== owner.id ? targets[0].id : null;
        db.prepare(`INSERT INTO invites(sender, recipient, digest, game, seed, expires_at) VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(sender) DO UPDATE SET recipient = excluded.recipient, digest = excluded.digest,
          game = excluded.game, seed = excluded.seed, expires_at = excluded.expires_at`)
          .run(owner.id, recipient, invite.digest, invite.game, invite.seed, invite.expiresAt);
      });
    },
    async revokeInvite(owner, digest) {
      if (digest === undefined) db.prepare('DELETE FROM invites WHERE sender = ?').run(owner.id);
      else db.prepare('DELETE FROM invites WHERE sender = ? AND digest = ?').run(owner.id, digest);
    },
    async acceptInvite(owner, digest, now) {
      const row = db.prepare(`DELETE FROM invites WHERE recipient = ? AND digest = ? AND expires_at > ?
        RETURNING game, seed, expires_at AS expiresAt`).get(owner.id, digest, now().toISOString());
      return /** @type {import('../types.js').Invite | undefined} */ (row) ?? null;
    },
    async outgoingInvite(owner) {
      const row = db.prepare('SELECT game, seed, expires_at AS expiresAt FROM invites WHERE sender = ?').get(owner.id);
      return /** @type {import('../types.js').Invite | undefined} */ (row) ?? null;
    },
    async pruneInvites(before) {
      db.prepare('DELETE FROM invites WHERE expires_at <= ?').run(before);
    },
    async saveDeviceSummary(accountId, tag, summary) {
      const clean = readDeviceSummary(summary);
      if (summary !== null && !clean) throw new Error('Invalid device summary.');
      const result = db.prepare('UPDATE accounts SET device_summary = ? WHERE id = ? AND tag = ?')
        .run(clean ? JSON.stringify(clean) : null, accountId, tag);
      if (!result.changes) throw new Error('The sharing account is unavailable.');
    },
    async savePlanets(accountId, tag, planets) {
      const clean = readPlanets(planets);
      if (clean.length !== planets.length) throw new Error('Invalid planets.');
      const result = db.prepare('UPDATE accounts SET planets = ? WHERE id = ? AND tag = ?').run(clean.length ? JSON.stringify(clean) : null, accountId, tag);
      if (!result.changes) throw new Error('The game account is unavailable.');
    },
    async withdrawGameDetails(accountId, tag) {
      return tx(() => {
        const owner = toAccount(/** @type {AccountRow | undefined} */ (db.prepare('SELECT * FROM accounts WHERE id = ? AND tag = ?').get(accountId, tag)));
        if (!owner) throw new Error('The sharing account is unavailable.');
        // The leaderboard and survey totals are computed from these rows. Leave the ledger intact.
        const changed = db.prepare(`UPDATE mosaics SET public_name = NULL, is_public = 0, age_group = NULL,
            value = NULL, wallet = NULL, is_crypto = 0
          WHERE player_tag = ? AND (public_name IS NOT NULL OR is_public <> 0 OR age_group IS NOT NULL
            OR value IS NOT NULL OR wallet IS NOT NULL OR is_crypto <> 0)`).run(tag);
        if (owner.gamingTotals?.linkedGames) db.prepare('UPDATE accounts SET gaming_profile = ? WHERE id = ?')
          .run(JSON.stringify({ ...owner.gamingTotals, linkedGames: 0 }), accountId);
        return Number(changed.changes);
      });
    },

    // Player numbers: random within the current series, never the same twice (the table's key guarantees it).
    async reserveUserId(at) {
      let series = Math.floor(/** @type {CountRow} */ (db.prepare('SELECT COUNT(*) AS n FROM player_ids').get()).n / SERIES_SIZE);
      for (let tries = 0; ; tries++) {
        const id = `${series}_${String(randomInt(0, 1_000_000)).padStart(6, '0')}`;
        if (Number(db.prepare('INSERT OR IGNORE INTO player_ids (id, series, created_at) VALUES (?, ?, ?)').run(id, series, at).changes)) return id;
        if (tries % 32 === 31) series++; // a crowded series: move on
      }
    },
    // A number belongs to the first player tag that uses it; a tag keeps one number.
    async bindUserId(id, tag) {
      return tx(() => {
        const row = /** @type {{ tag: string | null } | undefined} */ (db.prepare('SELECT tag FROM player_ids WHERE id = ?').get(id));
        if (!row) return false;
        if (row.tag) return row.tag === tag;
        if (db.prepare('SELECT 1 FROM player_ids WHERE tag = ?').get(tag)) return false;
        db.prepare('UPDATE player_ids SET tag = ? WHERE id = ?').run(tag, id);
        return true;
      });
    },

    // Most wins first, then fewest games. A player's public name is the one on their latest game, if that game was public.
    async leaderboard(limit = 20) {
      const rows = /** @type {{ tag: string, wins: number, games: number, publicName: string | null, userId: string | null }[]} */ (db.prepare(`SELECT player_tag AS tag, SUM(right) AS wins, COUNT(*) AS games,
          (SELECT CASE WHEN x.is_public = 1 THEN x.public_name END FROM mosaics x WHERE x.player_tag = m.player_tag ORDER BY created_at DESC, id DESC LIMIT 1) AS publicName,
          (SELECT id FROM player_ids p WHERE p.tag = m.player_tag) AS userId
        FROM mosaics m WHERE player_tag IS NOT NULL GROUP BY player_tag ORDER BY wins DESC, games ASC, player_tag ASC LIMIT ?`).all(limit));
      return rows.map((r) => ({ tag: r.tag, wins: r.wins, games: r.games, publicName: r.publicName || null, userId: r.userId || null }));
    },
    async saveArcadeScore(accountId, game, score) {
      if (!validScore(game, score)) return false;
      // One statement checks ownership and compares the previous best at write time.
      const saved = db.prepare(`INSERT INTO arcade_scores (tag, game, score)
        SELECT tag, ?, ? FROM accounts WHERE id = ?
        ON CONFLICT(tag, game) DO UPDATE SET score = excluded.score WHERE excluded.score > arcade_scores.score`)
        .run(game, score, accountId);
      return Number(saved.changes) > 0;
    },
    async arcadeLeaders(game, limit = 20) {
      if (!isScoreGame(game) || !Number.isSafeInteger(limit) || limit < 1) return [];
      const rows = /** @type {{ tag: string, score: number }[]} */ (db.prepare(
        'SELECT tag, score FROM arcade_scores WHERE game = ? ORDER BY score DESC, tag DESC LIMIT ?').all(game, Math.min(20, limit)));
      return rows.filter(r => validScore(game, r.score)).map(({ tag, score }) => ({ tag, score }));
    },
    async arcadeScoresOf(accountId) {
      const rows = /** @type {{ game: string, score: number }[]} */ (db.prepare(
        'SELECT game, score FROM arcade_scores WHERE tag = (SELECT tag FROM accounts WHERE id = ?)').all(accountId));
      return Object.fromEntries(rows.filter(r => validScore(r.game, r.score)).map(r => [r.game, r.score]));
    },
    async removeArcadeScore(accountId, game) {
      if (!isScoreGame(game)) return;
      db.prepare('DELETE FROM arcade_scores WHERE tag = (SELECT tag FROM accounts WHERE id = ?) AND game = ?').run(accountId, game);
    },
    // Only games that carry a player tag count, the same games as the leaderboard. Each player's answer counts once, by their latest game.
    async world() {
      const total = /** @type {{ games: number, wins: number }} */ (db.prepare('SELECT COUNT(*) AS games, COALESCE(SUM(right), 0) AS wins FROM mosaics WHERE player_tag IS NOT NULL').get());
      /** @type {Record<string, import('../types.js').Side>} */
      const sides = { lives: { games: 0, lost: 0 }, dies: { games: 0, lost: 0 } };
      for (const s of /** @type {{ guess: string, games: number, lost: number }[]} */ (db.prepare('SELECT guess, COUNT(*) AS games, COALESCE(SUM(right), 0) AS lost FROM mosaics WHERE player_tag IS NOT NULL GROUP BY guess').all())) sides[s.guess] = { games: s.games, lost: s.lost };
      const values = /** @type {{ value: string, players: number }[]} */ (db.prepare(`SELECT value, COUNT(*) AS players FROM mosaics m
        WHERE player_tag IS NOT NULL AND value IS NOT NULL
          AND m.rowid = (SELECT rowid FROM mosaics WHERE player_tag = m.player_tag ORDER BY created_at DESC, id DESC LIMIT 1)
        GROUP BY value`).all()).map((r) => ({ value: r.value, players: r.players }));
      /** @type {Record<string, import('../types.js').TeamTally>} */
      const teams = { red: { games: 0, wins: 0 }, green: { games: 0, wins: 0 }, blue: { games: 0, wins: 0 } };
      for (const t of /** @type {{ team: string, games: number, wins: number }[]} */ (db.prepare('SELECT team, COUNT(*) AS games, COALESCE(SUM(right), 0) AS wins FROM mosaics WHERE player_tag IS NOT NULL AND team IS NOT NULL GROUP BY team').all())) teams[t.team] = { games: t.games, wins: t.wins };
      return { games: total.games, wins: total.wins, sides, values, teams };
    },
    async officeCounts() {
      const row = /** @type {{games: number, members: number}} */ (db.prepare(
        'SELECT (SELECT COUNT(*) FROM mosaics) AS games, (SELECT COUNT(*) FROM dao_profiles) AS members'
      ).get());
      return { games: row.games, members: row.members };
    },

    async stats() {
      /** @type {(column: string) => import('../types.js').Count[]} */
      const group = (column) => /** @type {{ value: string | null, games: number }[]} */ (db.prepare(`SELECT ${column} AS value, COUNT(*) AS games FROM mosaics GROUP BY ${column}`).all()).map((r) => ({ value: r.value, games: r.games }));
      return { games: /** @type {CountRow} */ (db.prepare('SELECT COUNT(*) AS n FROM mosaics').get()).n, ageGroup: group("CASE WHEN age_group IN ('45-64', '65+') THEN '45+' ELSE age_group END"), value: group('value') };
    },

    async ledgerDay(day) { return /** @type {{ id: string, proof: string }[]} */ (db.prepare('SELECT id, proof FROM ledger WHERE day = ?').all(day)).map((r) => ({ id: r.id, proof: r.proof })); },
    async ledgerEntry(id) { const r = /** @type {{ id: string, day: string, proof: string } | undefined} */ (db.prepare('SELECT * FROM ledger WHERE id = ?').get(id)); return r ? { id: r.id, day: r.day, proof: r.proof } : null; },
    async saveAnchor(a) {
      db.prepare(`INSERT INTO ledger_anchors (day, root, games, chain_id, tx_hash, height, at) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (day) DO UPDATE SET root = excluded.root, games = excluded.games, chain_id = excluded.chain_id, tx_hash = excluded.tx_hash, height = excluded.height, at = excluded.at`)
        .run(a.day, a.root, a.games, a.chainId, a.txHash, a.height ?? null, a.at);
    },
    async getAnchor(day) { return toAnchor(/** @type {AnchorRow | undefined} */ (db.prepare('SELECT * FROM ledger_anchors WHERE day = ?').get(day))); },
    async listAnchors(limit = 30) { return /** @type {Anchor[]} */ ((/** @type {AnchorRow[]} */ (db.prepare('SELECT * FROM ledger_anchors ORDER BY day DESC LIMIT ?').all(limit))).map(toAnchor)); },

    async memberStanding(accountId, at = Date.now()) {
      return tx(() => {
        const owner = /** @type {MemberAccount | undefined} */ (db.prepare(
          'SELECT tag, user_id, wallet FROM accounts WHERE id = ?').get(accountId));
        if (!owner?.wallet || db.prepare('SELECT 1 FROM accounts WHERE wallet = ? AND id <> ? LIMIT 1').get(owner.wallet, accountId)) return null;
        const profile = toProfile(/** @type {ProfileRow | undefined} */ (db.prepare('SELECT * FROM dao_profiles WHERE address = ?').get(owner.wallet)));
        const history = memberHistory(owner, profile, at);
        if (!history) return null;
        const rows = db.prepare(`SELECT player_tag, user_id, created_at, wallet, is_crypto, profile_version
          FROM mosaics WHERE player_tag = ? AND created_at > ? AND created_at <= ? ORDER BY created_at DESC`)
          .iterate(owner.tag, history.joinedAt, history.through);
        for (const row of rows) {
          history.count(/** @type {MemberGame} */ (row));
          if (history.days.size === 7) break;
        }
        return history.result();
      });
    },
    async saveProfile(p) { tx(() => writeProfile(p)); },
    async hasOtherWalletOwner(accountId, address) { return otherOwner(accountId, address); },
    async saveLinkedProfile(accountId, p) {
      return tx(() => {
        if (otherOwner(accountId, p.address)) return false;
        const bound = db.prepare('UPDATE accounts SET wallet = ? WHERE id = ? AND (wallet IS NULL OR wallet = ?)')
          .run(p.address, accountId, p.address);
        if (!bound.changes) return false;
        writeProfile(p);
        return true;
      });
    },
    async getProfile(address) { return toProfile(/** @type {ProfileRow | undefined} */ (db.prepare('SELECT * FROM dao_profiles WHERE address = ?').get(address))); },
    // remember: keep the address as a leaver until the chain's member list no longer has it (only when the DAO is kept on a chain).
    async deleteProfile(address, { at = new Date().toISOString(), remember = false } = {}) {
      return tx(() => {
        const gone = Number(db.prepare('DELETE FROM dao_profiles WHERE address = ?').run(address).changes) > 0;
        if (gone && remember) db.prepare('INSERT OR REPLACE INTO dao_leavers (address, left_at) VALUES (?, ?)').run(address, at);
        return gone;
      });
    },
    async countProfiles() { return Number(/** @type {CountRow} */ (db.prepare('SELECT COUNT(*) AS n FROM dao_profiles').get()).n); },
    async listProfiles() { return /** @type {Profile[]} */ ((/** @type {ProfileRow[]} */ (db.prepare('SELECT * FROM dao_profiles ORDER BY joined_at ASC, address ASC').all())).map(toProfile)); },
    async listLeavers() { return /** @type {{ address: string, left_at: string }[]} */ (db.prepare('SELECT address, left_at FROM dao_leavers ORDER BY left_at ASC').all()).map((r) => ({ address: r.address, leftAt: r.left_at })); },
    async clearLeaver(address) { db.prepare('DELETE FROM dao_leavers WHERE address = ?').run(address); },
    // ---------- registered players and their sessions ----------
    async saveAccount(a, update) {
      if (update) {
        const result = update === 'login'
          ? db.prepare('UPDATE accounts SET last_at = ?, human = ?, human_at = ? WHERE id = ?').run(a.lastAt, a.human, a.humanAt, a.id)
          : db.prepare('UPDATE accounts SET wallet = ? WHERE id = ?').run(a.wallet ?? null, a.id);
        if (!result.changes) throw new Error('Account no longer exists.');
        return;
      }
      const saved = db.prepare(`INSERT INTO accounts (id, sub_hash, tag, user_id, human, human_at, mfa, created_at, last_at, team, wallet) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET user_id = excluded.user_id, human = excluded.human, human_at = excluded.human_at, last_at = excluded.last_at, team = excluded.team, wallet = excluded.wallet
        WHERE accounts.sub_hash = excluded.sub_hash AND accounts.tag = excluded.tag`)
        .run(a.id, a.subHash, a.tag, a.userId ?? null, a.human, a.humanAt ?? null, a.mfa, a.createdAt, a.lastAt, a.team ?? null, a.wallet ?? null);
      if (!saved.changes) throw new Error('Account identity changed.');
    },
    async rekeyAccount(id, from, to) { return Number(db.prepare('UPDATE accounts SET sub_hash = ? WHERE id = ? AND sub_hash = ?').run(to, id, from).changes) > 0; },
    async accountBySub(subHash) { return toAccount(/** @type {AccountRow | undefined} */ (db.prepare('SELECT * FROM accounts WHERE sub_hash = ?').get(subHash))); },
    async getAccount(id) { return toAccount(/** @type {AccountRow | undefined} */ (db.prepare('SELECT * FROM accounts WHERE id = ?').get(id))); },
    async deleteAccount(id) {
      return tx(() => { db.prepare('DELETE FROM sessions WHERE account_id = ?').run(id); db.prepare('DELETE FROM invites WHERE sender = ? OR recipient = ?').run(id, id); return Number(db.prepare('DELETE FROM accounts WHERE id = ?').run(id).changes) > 0; });
    },
    async saveSession(s) { db.prepare('INSERT INTO sessions (hash, account_id, expires_at) VALUES (?, ?, ?)').run(s.hash, s.accountId, s.expiresAt); },
    async getSession(hash) { const r = /** @type {{ hash: string, account_id: string, expires_at: string } | undefined} */ (db.prepare('SELECT * FROM sessions WHERE hash = ?').get(hash)); return r ? { hash: r.hash, accountId: r.account_id, expiresAt: r.expires_at } : null; },
    async deleteSession(hash) { db.prepare('DELETE FROM sessions WHERE hash = ?').run(hash); },
    async forgetWallet(address) {
      tx(() => {
        db.prepare('UPDATE mosaics SET wallet = NULL, is_crypto = 0 WHERE wallet = ?').run(address);
        db.prepare(`UPDATE accounts SET wallet = NULL, gaming_profile = CASE WHEN json_valid(gaming_profile)
          THEN json_set(gaming_profile, '$.linkedGames', 0) ELSE NULL END WHERE wallet = ?`).run(address);
      });
    },
    async deleteSessionsOf(accountId, keep) { db.prepare('DELETE FROM sessions WHERE account_id = ? AND hash IS NOT ?').run(accountId, keep); },
    async pruneSessions(before) { return Number(db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(before).changes); },
    // ---------- reports and what was decided about them ----------
    async saveReport(r) {
      db.prepare(`INSERT INTO reports (id, kind, target, reason, note, reporter, day, created_at, status, decided_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(r.id, r.kind, r.target, r.reason, r.note ?? null, r.reporter, r.day, r.createdAt, r.status, r.decidedAt ?? null);
    },
    async getReport(id) { const r = /** @type {ReportRow | undefined} */ (db.prepare('SELECT * FROM reports WHERE id = ?').get(id)); return r ? toReport(r) : null; },
    async itemReports(kind, target, status = 'open') {
      return (/** @type {ReportRow[]} */ (db.prepare('SELECT * FROM reports WHERE kind = ? AND target = ? AND status = ? ORDER BY created_at ASC, id ASC').all(kind, target, status))).map(toReport);
    },
    async listReports({ status = 'open', limit = 500 } = {}) {
      return (/** @type {ReportRow[]} */ (db.prepare('SELECT * FROM reports WHERE status = ? ORDER BY created_at DESC, id DESC LIMIT ?').all(status, limit))).map(toReport);
    },
    async decideReports(kind, target, status, at) {
      return Number(db.prepare("UPDATE reports SET status = ?, decided_at = ? WHERE kind = ? AND target = ? AND status = 'open'").run(status, at, kind, target).changes);
    },
    async pruneReports(before) { return Number(db.prepare("DELETE FROM reports WHERE status != 'open' AND decided_at IS NOT NULL AND decided_at < ?").run(before).changes); },
    async saveModeration(m) {
      db.prepare(`INSERT INTO moderation (kind, target, state, since, statement) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (kind, target) DO UPDATE SET state = excluded.state, since = excluded.since, statement = excluded.statement`).run(m.kind, m.target, m.state, m.since, m.statement ?? null);
    },
    async listModeration() { return (/** @type {ModerationRow[]} */ (db.prepare('SELECT * FROM moderation ORDER BY since ASC, kind ASC, target ASC').all())).map(toModeration); },
    async close() { db.close(); },
  };
}
