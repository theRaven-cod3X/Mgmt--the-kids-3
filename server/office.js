// The back office's own database (one SQLite file, data/office.db by default): what ChatGPT costs, the monthly money
// for Pip's voice and for the guardian, the wallets with roles and tags, the back office's sessions, and the kids'
// pictures and films waiting for the owner. It holds no player's words, no picture before the guardian said yes, and
// no network address.
//
// The money never runs over. Before every call to OpenAI the worst it could cost is set aside: every byte of the
// request counted as a token (a token is never shorter than a byte), every picture as IMAGE_TOKENS, and the whole
// answer as long as max_completion_tokens allows. Only when that still fits under the month's money and the day's
// share is the call made. Afterwards the real cost from OpenAI's answer replaces what was set aside. A call that never
// answered (a timeout, a lost connection) keeps its worst case as spent.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { applyChanges } from './storage/changes.js';
import { newReviewId, SHOWN_MOST, WAITING_DAYS, WAITING_MOST } from './book-reviews.js';
import { createPipCredits } from './pip-credits.js';
import { createChamber } from './chamber.js';

/** @typedef {'voice' | 'guardian' | 'chart'} Purse */
/** One book NFT as the office keeps it. @typedef {{ token: string, book: string, edition: string, parent: string | null, address: string, kind: string, askedAt: string, status: string, tx: string | null, mintedAt: string | null, metadataSha256?: string | null }} BookMint */
/** A book NFT's data as it was fixed: the exact texts that are served from then on. @typedef {{ metadata: string, image: string, metadataSha256: string, imageSha256: string, fixedAt: string }} FixedBookData */
export const PURSES = /** @type {const} */ (['voice', 'guardian', 'chart']);
// What each purse pays for. Money is counted in nano-dollars (a billionth of a US dollar), so every sum is exact.
export const NANO = 1_000_000_000;
// Provider limits are in USD. At up to €1.25 per USD including fees, these are
// at most €25 for voice and €50 overall. Review rates and model prices separately.
export const VOICE_CAP_USD = 20;
export const MONTHLY_CAP_USD = 40;
// The AI's explanations of a birth chart (server/pip-chart.js): at most this much, as the owner chose on 1 January 2027.
export const CHART_CAP_USD = 10;
export const DEFAULT_CAPS = Object.freeze({ voice: VOICE_CAP_USD, guardian: 10, chart: CHART_CAP_USD });
// An NFT request the owner's chain has not minted within a year is erased: the wallet asks again if it still wants one.
export const MINT_KEEP_DAYS = 365;
// A branch of a branch of a branch…: at most this many generations from an original book NFT, the game's own 33.
export const BRANCH_DEPTH = 33;
/** A book NFT's token: 128 random bits as 32 hex digits, the NFT's id on the chain. */
export const newToken = () => randomBytes(16).toString('hex');
export const PACE = 3; // a day may spend at most three days' even share of the month, so Pip is not silent for weeks after one busy day
export const IMAGE_TOKENS = 2000; // set aside for each picture sent to a model (a 512-pixel picture costs far less)
export const ROOM_TOKENS = 200; // set aside on top of the bytes, for each request's own wrapping

// OpenAI's standard prices in US dollars per million tokens, as checked on 15 December 2026 at
// https://developers.openai.com/api/docs/pricing. OPENAI_PRICES in game.env can add or replace models:
// {"gpt-6-luna": {"in": 0.10, "out": 0.50}}. A model with no price is never called: its cost could not be capped.
export const PRICES_CHECKED = '2026-12-15';
/** @typedef {{ in: number, out: number }} Price US dollars per million input and output tokens */
/** @type {Readonly<Record<string, Price>>} */
export const PRICES = Object.freeze({
  'gpt-6-luna': { in: 0.10, out: 0.50 },
  'gpt-6.2-sol': { in: 2, out: 10 }, // checked on 22 December 2026
  'gpt-5.6-luna': { in: 0.20, out: 1.20 },
  'gpt-5.4-mini': { in: 0.75, out: 4.50 },
  'gpt-5.4-nano': { in: 0.20, out: 1.25 },
  'gpt-4.1-mini': { in: 0.40, out: 1.60 },
  'gpt-4o-mini': { in: 0.15, out: 0.60 },
});

/** Round up to nano-dollars per token. A small positive price must never become free. @param {number} usdPerMillion */
const perToken = (usdPerMillion) => Math.ceil(usdPerMillion * 1000);
/** @param {unknown} n @returns {n is number} */
const countable = (n) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
/** @param {unknown} value @returns {value is Price} */
function validPrice(value) {
  const price = /** @type {Partial<Price> | null} */ (value);
  return !!price && [price.in, price.out].every((n) => typeof n === 'number' && n > 0 && countable(perToken(n)));
}
/** A model's price: its own name, or its name with a date (gpt-4o-mini-2024-07-18). @param {string} model @param {Record<string, Price>} prices @returns {Price | null} */
export function priceOf(model, prices = PRICES) {
  const key = Object.hasOwn(prices, model) ? model : model.replace(/-\d{4}-\d{2}-\d{2}$/, '');
  return Object.hasOwn(prices, key) && validPrice(prices[key]) ? prices[key] : null;
}
/** A broken override could mean the built-in rate is too low. Disable calls until the price file is fixed.
 * @param {string | undefined} text @returns {Record<string, Price>} */
export function pricesFrom(text) {
  if (!text) return { ...PRICES };
  try {
    const given = /** @type {unknown} */ (JSON.parse(text));
    if (!given || typeof given !== 'object' || Array.isArray(given)) return {};
    for (const [model, price] of Object.entries(given)) {
      if (!/^[a-zA-Z0-9][a-zA-Z0-9:_.-]*$/.test(model) || !validPrice(price)) return {};
    }
    return { ...PRICES, ...given };
  } catch { return {}; }
}
/** The most a call could cost, in nano-dollars. @param {Price} price @param {{ bodyBytes: number, images?: number, maxOutput: number }} call */
export const worstCase = (price, { bodyBytes, images = 0, maxOutput }) =>
  (bodyBytes + ROOM_TOKENS + images * IMAGE_TOKENS) * perToken(price.in) + maxOutput * perToken(price.out);
/** What a call did cost, from the token counts in OpenAI's answer. @param {Price} price @param {number} input @param {number} output */
export const costOf = (price, input, output) => input * perToken(price.in) + output * perToken(price.out);

// ---------- tags: what the DAO and the NFTs may know about a wallet ----------
// given: 'settings' (game.env only), 'owner' (granted in the back office), 'auto' (worked out from the game's own records).
// None of them weighs in a vote: one member, one vote (the Charter, Part I). On the chain they are badges, never money.
/** @typedef {'founder' | 'funder' | 'pip-patron' | 'founding-member' | 'member' | 'active' | 'asleep' | 'community' | 'validator' | 'senator'} Tag */
/** @type {Readonly<Record<Tag, { label: string, given: 'settings' | 'owner' | 'auto', means: string }>>} */
export const TAGS = Object.freeze({
  founder: { label: 'The first stone', given: 'settings', means: 'The Founder, who started the game. There is one.' },
  funder: { label: 'Funder', given: 'owner', means: 'May open the back office to see what Pip and the guardian spend.' },
  'pip-patron': { label: 'Pip’s patron', given: 'owner', means: 'Paid towards Pip’s voice.' },
  'founding-member': { label: 'Founding member', given: 'auto', means: 'Joined the DAO before the founding term ends (25 April 2030).' },
  member: { label: 'Member', given: 'auto', means: 'Joined the DAO with this wallet.' },
  active: { label: 'Active', given: 'auto', means: 'Shared a game in the last 30 days.' },
  asleep: { label: 'Asleep', given: 'auto', means: 'A member who has not played for a year (the Charter, Part II). Every right stays.' },
  community: { label: 'Community', given: 'owner', means: 'Takes part in the forum or the wiki.' },
  validator: { label: 'The watch', given: 'owner', means: 'Keeps the chain as a validator, by the Assembly’s licence.' },
  senator: { label: 'The seat', given: 'owner', means: 'Holds a seat in the Senate.' },
});
export const TAG_NAMES = /** @type {Tag[]} */ (Object.keys(TAGS));
export const HANDOVER = '2030-04-25'; // the end of the founding term (crossroads/roadmap.js)
const DAY_MS = 86_400_000;

// A wallet address as kept here: an Ethereum address in lower case, or a cosmos1… address.
export const WALLET = /^(0x[0-9a-f]{40}|cosmos1[02-9ac-hj-np-z]{38,58})$/;

/**
 * @typedef {object} OfficeOptions
 * @property {string} dbPath ':memory:' for tests
 * @property {Partial<Record<Purse, number>>} [caps] US dollars a month
 * @property {Record<string, Price>} [prices]
 * @property {() => Date} [now]
 */
/** @typedef {{ ok: false, why: 'month' | 'day' | 'price', until: string | null }} Refusal */
/** @typedef {{ ok: true, id: number, purse: Purse, reserved: number, price: Price, month: string, day: string } | Refusal} Ticket */
/** @typedef {{ prompt_tokens?: unknown, completion_tokens?: unknown, input_tokens?: unknown, output_tokens?: unknown }} Usage */

/** @param {OfficeOptions} options */
export function createOffice({ dbPath, caps = {}, prices = PRICES, now = () => new Date() }) {
  if (dbPath !== ':memory:') mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  // WAL and a busy timeout: the nightly backup reads while the game writes, and a write waits a moment for the lock
  // instead of failing. secure_delete: an erased sign-in, session or NFT request is overwritten in the file, not only
  // marked free, so it is not still readable in the file and its backups (GDPR Art. 17).
  if (dbPath !== ':memory:') db.exec('PRAGMA busy_timeout = 5000;');
  db.exec('PRAGMA journal_mode = WAL; PRAGMA secure_delete = ON;');
  // The tables, as numbered changes (see storage/changes.js). Change 1 is everything this file made at start until
  // 23 Dec 2026: it only adds what is missing, so a database of any earlier day comes out the same. New changes go
  // after it. The chamber and Pip's credits keep their own tables in this file and are not numbered yet.
  applyChanges(db, 'office', [{ title: 'the tables and columns as they stood on 23 December 2026', run: () => {
  db.exec(`
    -- One row for every call to OpenAI: when, for what, which model, and what it cost. Never what was said.
    CREATE TABLE IF NOT EXISTS ai_calls (
      id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, month TEXT NOT NULL, day TEXT NOT NULL,
      purse TEXT NOT NULL, purpose TEXT NOT NULL, model TEXT NOT NULL, audience TEXT,
      reserved INTEGER NOT NULL, cost INTEGER, input_tokens INTEGER, output_tokens INTEGER,
      outcome TEXT NOT NULL -- running, ok, error (not charged), timeout or lost (charged as reserved), refused (no money left), free
    );
    CREATE INDEX IF NOT EXISTS ai_calls_month ON ai_calls (month, purse);
    CREATE INDEX IF NOT EXISTS ai_calls_overrun ON ai_calls (month) WHERE cost > reserved;
    -- Running totals by month and by day keep checks independent of the number of calls.
    CREATE TABLE IF NOT EXISTS purse_months (month TEXT, purse TEXT, spent INTEGER NOT NULL DEFAULT 0, held INTEGER NOT NULL DEFAULT 0,
      calls INTEGER NOT NULL DEFAULT 0, refused INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (month, purse));
    CREATE TABLE IF NOT EXISTS purse_days (day TEXT, purse TEXT, spent INTEGER NOT NULL DEFAULT 0, held INTEGER NOT NULL DEFAULT 0,
      calls INTEGER NOT NULL DEFAULT 0, refused INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, purse));
    -- Wallets the back office knows: an owner's grant, a DAO member's last game, a member's choice to show badges on the chain.
    CREATE TABLE IF NOT EXISTS wallets (address TEXT PRIMARY KEY, linked TEXT, added_at TEXT NOT NULL, last_seen TEXT,
      badges_public INTEGER NOT NULL DEFAULT 0, badges_public_at TEXT);
    CREATE TABLE IF NOT EXISTS wallet_tags (address TEXT NOT NULL, tag TEXT NOT NULL, since TEXT NOT NULL, by_whom TEXT NOT NULL, note TEXT,
      PRIMARY KEY (address, tag));
    CREATE TABLE IF NOT EXISTS tag_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, address TEXT NOT NULL, tag TEXT NOT NULL,
      action TEXT NOT NULL, by_whom TEXT NOT NULL, note TEXT);
    CREATE TABLE IF NOT EXISTS office_sessions (hash TEXT PRIMARY KEY, address TEXT NOT NULL, role TEXT NOT NULL, expires_at TEXT NOT NULL);
    -- Name-and-password players: the keyed hash of the name (as the account knows it), and scrypt hashes of the password
    -- and of the recovery code. No e-mail is ever asked, so the recovery code is the only way back.
    CREATE TABLE IF NOT EXISTS credentials (sub_hash TEXT PRIMARY KEY, password TEXT NOT NULL, recovery TEXT NOT NULL, created_at TEXT NOT NULL, changed_at TEXT NOT NULL);
    -- Kids' pictures and films the guardian let through, until the owner has seen them (erased after erase_after at the latest).
    CREATE TABLE IF NOT EXISTS postcards (id TEXT PRIMARY KEY, at TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL, reason TEXT,
      file TEXT, bytes INTEGER, seen_at TEXT, erase_after TEXT);
    -- The DAO book's NFTs: one per wallet and edition, asked for with that wallet's signature. The wallet's public
    -- address is kept, because that is where the NFT goes; nothing else about the person.
    CREATE TABLE IF NOT EXISTS book_mints (edition TEXT NOT NULL, address TEXT NOT NULL, kind TEXT NOT NULL, asked_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'waiting', tx TEXT, minted_at TEXT, PRIMARY KEY (edition, address));
    -- Forum accounts still to be anonymised after their game account was erased, when the forum did not answer. Only
    -- the forum's own number for the player (server/oidc.js), which the game cannot work out again once the account
    -- is gone; tried again every hour, dropped when done or after FORUM_ERASE_DAYS.
    CREATE TABLE IF NOT EXISTS forum_erasures (subject TEXT PRIMARY KEY, since TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0);`);
  // The book NFTs (server/book-nfts.js) live in the same table: every book of the catalogue, not only the DAO's. Each
  // one has a token (a random number, the NFT's id on the chain, which its QR code points to), the book's key, and
  // the token of the NFT it branches from, if any. One generation per wallet: a wallet that has any row gets no other.
  // book_pass_uses counts how often each pass code was used, by the code's SHA-256 only: never which wallet used it.
  {
    const have = db.prepare('PRAGMA table_info(book_mints)').all().map((c) => String(/** @type {{ name: unknown }} */ (c).name));
    if (!have.includes('token')) db.exec('ALTER TABLE book_mints ADD COLUMN token TEXT');
    if (!have.includes('book')) db.exec("ALTER TABLE book_mints ADD COLUMN book TEXT NOT NULL DEFAULT 'dao'");
    if (!have.includes('parent')) db.exec('ALTER TABLE book_mints ADD COLUMN parent TEXT');
    db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS book_mints_token ON book_mints (token);
      CREATE INDEX IF NOT EXISTS book_mints_address ON book_mints (address);
      CREATE INDEX IF NOT EXISTS book_mints_parent ON book_mints (parent);
      CREATE TABLE IF NOT EXISTS book_pass_uses (hash TEXT PRIMARY KEY, used INTEGER NOT NULL DEFAULT 0);`);
    // Requests made before tokens existed get one now, so every NFT can carry its QR code.
    const bare = db.prepare('SELECT rowid FROM book_mints WHERE token IS NULL').all();
    const give = db.prepare('UPDATE book_mints SET token = ? WHERE rowid = ?');
    for (const r of bare) give.run(newToken(), Number(/** @type {{ rowid: unknown }} */ (r).rowid));
  }
  } }, { title: 'the fixed data of each book NFT: its metadata and picture, kept word for word', run: () => {
    db.exec(`CREATE TABLE book_nft_data (token TEXT PRIMARY KEY, metadata TEXT NOT NULL, image TEXT NOT NULL,
      metadata_sha256 TEXT NOT NULL, image_sha256 TEXT NOT NULL, fixed_at TEXT NOT NULL) WITHOUT ROWID`);
  } }, { title: 'reviews of the books, shown once the owner lets them through', run: () => {
    // No writer: no name, wallet, visitor or code. status: waiting or shown. server/book-reviews.js.
    db.exec(`CREATE TABLE book_reviews (id TEXT PRIMARY KEY, at TEXT NOT NULL, book TEXT NOT NULL, language TEXT NOT NULL, stars INTEGER NOT NULL,
      words TEXT NOT NULL, status TEXT NOT NULL, decided_at TEXT) WITHOUT ROWID;
      CREATE INDEX book_reviews_book ON book_reviews (book, status, at)`);
  } }], now);
  const capOf = /** @param {Purse} p */ (p) => {
    const usd = caps[p] === undefined ? DEFAULT_CAPS[p] : caps[p];
    return Number.isFinite(usd) && usd > 0 ? Math.floor(Math.min(usd, p === 'voice' ? VOICE_CAP_USD : p === 'chart' ? CHART_CAP_USD : MONTHLY_CAP_USD) * NANO) : 0;
  };
  const iso = () => now().toISOString();
  /** @param {string} month YYYY-MM */
  const daysIn = (month) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  /** @param {Purse} p @param {string} month */
  const dayCapOf = (p, month) => Math.ceil(capOf(p) * PACE / daysIn(month));
  /** @param {string} month */
  const nextMonth = (month) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1)).toISOString().slice(0, 10);
  /** @param {string} day */
  const nextDay = (day) => new Date(Date.parse(day) + DAY_MS).toISOString().slice(0, 10);

  const tx = /** @template T @param {() => T} work */ (work) => {
    db.exec('BEGIN IMMEDIATE');
    try { const result = work(); db.exec('COMMIT'); return result; } catch (error) { db.exec('ROLLBACK'); throw error; }
  };
  const ensure = db.prepare('INSERT OR IGNORE INTO purse_months (month, purse) VALUES (?, ?)');
  const ensureDay = db.prepare('INSERT OR IGNORE INTO purse_days (day, purse) VALUES (?, ?)');
  const monthRow = db.prepare('SELECT spent, held, calls, refused FROM purse_months WHERE month = ? AND purse = ?');
  const dayRow = db.prepare('SELECT spent, held, calls, refused FROM purse_days WHERE day = ? AND purse = ?');
  const addMonth = db.prepare('UPDATE purse_months SET spent = spent + ?, held = held + ?, calls = calls + ?, refused = refused + ? WHERE month = ? AND purse = ?');
  const addDay = db.prepare('UPDATE purse_days SET spent = spent + ?, held = held + ?, calls = calls + ?, refused = refused + ? WHERE day = ? AND purse = ?');
  const insertCall = db.prepare(`INSERT INTO ai_calls (at, month, day, purse, purpose, model, audience, reserved, cost, outcome)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  /** @param {string} month @param {string} day @param {Purse} p @param {number} spent @param {number} held @param {number} calls @param {number} refused */
  const count = (month, day, p, spent, held, calls, refused) => {
    ensure.run(month, p); ensureDay.run(day, p);
    addMonth.run(spent, held, calls, refused, month, p);
    addDay.run(spent, held, calls, refused, day, p);
  };
  /** @typedef {{ spent: number, held: number, calls: number, refused: number }} Totals */
  /** @param {unknown} row @returns {Totals} */
  const totals = (row) => {
    const r = /** @type {Totals | undefined} */ (row);
    if (!r) return { spent: 0, held: 0, calls: 0, refused: 0 };
    if (![r.spent, r.held, r.calls, r.refused].every(countable)) throw new Error('Invalid OpenAI purse totals');
    return r;
  };
  // An actual cost above the reservation invalidates the estimate for further calls this month.
  const overrun = db.prepare('SELECT 1 FROM ai_calls WHERE month = ? AND cost > reserved LIMIT 1');
  /** @param {string} month @param {Totals[]} rows */
  const combined = (month, rows) => {
    const cap = MONTHLY_CAP_USD * NANO;
    const spent = rows.reduce((sum, r) => sum + r.spent, 0), held = rows.reduce((sum, r) => sum + r.held, 0);
    if (!countable(spent + held)) throw new Error('Invalid OpenAI purse totals');
    return { cap, spent, held, left: overrun.get(month) ? 0 : Math.max(0, cap - spent - held) };
  };
  /** @param {Purse} p @param {string} month @param {string} day */
  const statusAt = (p, month, day) => {
    const rows = PURSES.map((key) => totals(monthRow.get(month, key)));
    const m = rows[PURSES.indexOf(p)], d = totals(dayRow.get(day, p)), cap = capOf(p), dayCap = dayCapOf(p, month);
    if (!m || m.spent < d.spent || m.held < d.held) throw new Error('Invalid OpenAI purse totals');
    const left = Math.max(0, Math.min(cap - m.spent - m.held, combined(month, rows).left));
    return { purse: p, month, cap, ...m, left, day, dayCap, daySpent: d.spent, dayLeft: Math.max(0, Math.min(dayCap - d.spent - d.held, left)) };
  };
  // Compare both ledgers before admitting a call. At most 31 days per purse, regardless of traffic.
  const recorded = db.prepare(`SELECT COALESCE(SUM(spent), 0) AS spent, COALESCE(SUM(held), 0) AS held
    FROM purse_days WHERE day BETWEEN ? AND ? AND purse = ?`);
  // Always inside the same BEGIN IMMEDIATE as the reservation, including for different VPS processes.
  /** @param {Purse} p @param {string} month @param {string} day @param {number} required @returns {Refusal | null} */
  const check = (p, month, day, required) => {
    if (!countable(required) || !required) return { ok: false, why: 'price', until: null };
    for (const key of PURSES) {
      const m = totals(monthRow.get(month, key));
      const days = recorded.get(month + '-01', month + '-31', key);
      if (days?.spent !== m.spent || days.held !== m.held) throw new Error('Invalid OpenAI purse totals');
    }
    const { left, dayLeft } = statusAt(p, month, day);
    if (required > left) return { ok: false, why: 'month', until: nextMonth(month) };
    if (required > dayLeft) return { ok: false, why: 'day', until: nextDay(day) };
    return null;
  };

  // A call that was running when the server stopped is counted as spent, at its worst case.
  tx(() => {
    for (const r of /** @type {{ id: number, month: string, day: string, purse: Purse, reserved: number }[]} */ (/** @type {unknown} */ (db.prepare("SELECT id, month, day, purse, reserved FROM ai_calls WHERE outcome = 'running'").all()))) {
      db.prepare("UPDATE ai_calls SET outcome = 'lost', cost = reserved WHERE id = ?").run(r.id);
      count(r.month, r.day, r.purse, r.reserved, -r.reserved, 0, 0);
    }
  });

  const purse = {
    /**
     * Sets aside the most a call could cost, or says why it cannot be made.
     * @param {Purse} p @param {{ model: string, bodyBytes: number, images?: number, maxOutput: number, purpose: string, audience?: string | null }} call
     * @returns {Ticket}
     */
    open(p, call) {
      return tx(() => {
        const at = iso(), month = at.slice(0, 7), day = at.slice(0, 10), price = priceOf(call.model, prices);
        const worst = price && countable(call.bodyBytes) && countable(call.images ?? 0) && countable(call.maxOutput) && call.maxOutput > 0
          ? worstCase(price, call) : 0;
        const refused = check(p, month, day, worst);
        if (refused || !price) {
          insertCall.run(at, month, day, p, call.purpose, call.model, call.audience ?? null, 0, 0, 'refused');
          count(month, day, p, 0, 0, 0, 1);
          return refused ?? { ok: false, why: 'price', until: null };
        }
        const id = Number(insertCall.run(at, month, day, p, call.purpose, call.model, call.audience ?? null, worst, null, 'running').lastInsertRowid);
        count(month, day, p, 0, worst, 1, 0);
        return { ok: true, id, purse: p, reserved: worst, price: { ...price }, month, day };
      });
    },
    /**
     * Puts the real cost in place of what was set aside. usage from OpenAI's answer; without it, 'error' (OpenAI
     * answered with an error, which it does not charge) costs nothing, and anything else costs the worst case.
     * @param {Ticket} ticket @param {{ outcome: 'ok' | 'error' | 'timeout' | 'lost', usage?: Usage | null }} result
     */
    close(ticket, { outcome, usage = null }) {
      if (!ticket.ok) return;
      const input = usage?.prompt_tokens ?? usage?.input_tokens, output = usage?.completion_tokens ?? usage?.output_tokens;
      const known = outcome === 'ok' && countable(input) && input > 0 && countable(output) && countable(costOf(ticket.price, input, output));
      const cost = known ? costOf(ticket.price, input, output) : outcome === 'error' ? 0 : ticket.reserved;
      tx(() => {
        // A retry or late answer after restart must never release the same reservation twice.
        const result = db.prepare(`UPDATE ai_calls SET cost = ?, input_tokens = ?, output_tokens = ?, outcome = ?
          WHERE id = ? AND outcome = 'running' AND purse = ? AND month = ? AND day = ? AND reserved = ?`)
          .run(cost, known ? input : null, known ? output : null, outcome, ticket.id, ticket.purse, ticket.month, ticket.day, ticket.reserved);
        if (result.changes) count(ticket.month, ticket.day, ticket.purse, cost, -ticket.reserved, 0, 0);
      });
    },
    /** A call that costs nothing (OpenAI's moderation check), counted for the record. @param {Purse} p @param {string} purpose @param {string} model @param {string | null} [audience] */
    free(p, purpose, model, audience = null) {
      return tx(() => {
        const at = iso(), month = at.slice(0, 7), day = at.slice(0, 10);
        // Free moderation still requires positive headroom, and only the known free model is permitted.
        const free = model === 'omni-moderation-latest' && !Object.hasOwn(prices, model) && Object.values(prices).some(validPrice);
        const refused = check(p, month, day, free ? 1 : 0);
        insertCall.run(at, month, day, p, purpose, model, audience, 0, 0, refused ? 'refused' : 'free');
        if (refused) count(month, day, p, 0, 0, 0, 1);
        return refused;
      });
    },
    /** Where a purse stands now. @param {Purse} p */
    status(p) {
      const at = iso();
      return statusAt(p, at.slice(0, 7), at.slice(0, 10));
    },
  };

  // ---------- usage: the meta-database read back ----------
  const usage = {
    /** One month at a glance. @param {string} [month] YYYY-MM */
    summary(month = iso().slice(0, 7)) {
      const purses = PURSES.map((p) => { const t = totals(monthRow.get(month, p)); return { purse: p, cap: capOf(p), dayCap: dayCapOf(p, month), ...t }; });
      const group = /** @param {string} column */ (column) => /** @type {{ key: string | null, purse: string, calls: number, cost: number }[]} */ (/** @type {unknown} */ (
        db.prepare(`SELECT ${column} AS key, purse, COUNT(*) AS calls, COALESCE(SUM(cost), 0) AS cost FROM ai_calls WHERE month = ? GROUP BY ${column}, purse ORDER BY cost DESC`).all(month)));
      const days = /** @type {{ day: string, purse: string, spent: number, calls: number, refused: number }[]} */ (/** @type {unknown} */ (
        db.prepare('SELECT day, purse, spent, calls, refused FROM purse_days WHERE day LIKE ? ORDER BY day').all(`${month}-%`)));
      const months = /** @type {{ month: string, purse: string, spent: number, calls: number, refused: number }[]} */ (/** @type {unknown} */ (
        db.prepare('SELECT month, purse, spent, calls, refused FROM purse_months ORDER BY month DESC LIMIT 24').all()));
      const outcomes = /** @type {{ key: string, calls: number }[]} */ (/** @type {unknown} */ (
        db.prepare('SELECT outcome AS key, COUNT(*) AS calls FROM ai_calls WHERE month = ? GROUP BY outcome').all(month)));
      return { month, nano: NANO, pricesChecked: PRICES_CHECKED, purses, combined: combined(month, purses), byPurpose: group('purpose'), byModel: group('model'), byAudience: group('audience'), outcomes, days, months };
    },
    /** The month's calls, newest first. @param {{ month?: string, limit?: number }} [q] */
    calls({ month = iso().slice(0, 7), limit = 200 } = {}) {
      return /** @type {object[]} */ (db.prepare(`SELECT id, at, purse, purpose, model, audience, reserved, cost, input_tokens AS inputTokens,
        output_tokens AS outputTokens, outcome FROM ai_calls WHERE month = ? ORDER BY id DESC LIMIT ?`).all(month, Math.min(Math.max(1, limit), 1000)));
    },
  };

  // ---------- wallets and their tags ----------
  /** How the tag log names a wallet that was forgotten. @param {string} address */
  const forgottenWallet = (address) => `forgotten:${createHash('sha256').update(address).digest('hex')}`;
  /** @param {string} address */
  const ensureWallet = (address) => db.prepare('INSERT OR IGNORE INTO wallets (address, added_at) VALUES (?, ?)').run(address, iso());
  /** @param {string} address @param {boolean} leaving */
  function clearActivity(address, leaving) {
    tx(() => {
      db.prepare('UPDATE wallets SET last_seen = NULL WHERE address = ?').run(address);
      if (leaving) {
        // A linked wallet also showed badges derived from this membership. Require
        // a fresh sign-in and consent, preserving independent admin links and tags.
        db.prepare(`DELETE FROM office_sessions WHERE address = ? OR
          address IN (SELECT address FROM wallets WHERE linked = ?)`).run(address, address);
        db.prepare('UPDATE wallets SET badges_public = 0, badges_public_at = NULL WHERE address = ? OR linked = ?').run(address, address);
      }
      db.prepare('DELETE FROM wallets WHERE address = ? AND linked IS NULL AND badges_public = 0 AND NOT EXISTS (SELECT 1 FROM wallet_tags WHERE wallet_tags.address = wallets.address)').run(address);
      // A wallet with no place left in the back office leaves only a hash in the tag log.
      if (!db.prepare('SELECT 1 FROM wallets WHERE address = ?').get(address)) {
        db.prepare('UPDATE tag_log SET address = ? WHERE address = ?').run(forgottenWallet(address), address);
      }
    });
  }
  const wallets = {
    /** A game was shared with this wallet: the last time is all that is kept. @param {string} address */
    seen(address) { if (!WALLET.test(address)) return; ensureWallet(address); db.prepare('UPDATE wallets SET last_seen = ? WHERE address = ?').run(iso(), address); },
    /** Withdrawing game details keeps independently chosen DAO badges. @param {string} address */
    forgetActivity(address) { clearActivity(address, false); },
    /** Erasing the player or leaving the DAO withdraws public badges too. @param {string} address */
    forget(address) { clearActivity(address, true); },
    /** @param {string} address @param {Tag} tag @param {string} by @param {string | null} [note] */
    grant(address, tag, by, note = null) {
      tx(() => {
        ensureWallet(address);
        db.prepare('INSERT OR REPLACE INTO wallet_tags (address, tag, since, by_whom, note) VALUES (?, ?, ?, ?, ?)').run(address, tag, iso(), by, note);
        db.prepare('INSERT INTO tag_log (at, address, tag, action, by_whom, note) VALUES (?, ?, ?, ?, ?, ?)').run(iso(), address, tag, 'grant', by, note);
      });
    },
    /** @param {string} address @param {Tag} tag @param {string} by @param {string | null} [note] @returns {boolean} */
    revoke(address, tag, by, note = null) {
      let gone = false;
      tx(() => {
        gone = Number(db.prepare('DELETE FROM wallet_tags WHERE address = ? AND tag = ?').run(address, tag).changes) > 0;
        if (gone) db.prepare('INSERT INTO tag_log (at, address, tag, action, by_whom, note) VALUES (?, ?, ?, ?, ?, ?)').run(iso(), address, tag, 'revoke', by, note);
      });
      return gone;
    },
    /** The Cosmos member address an Ethereum wallet belongs to, as the owner recorded it. @param {string} address @param {string | null} linked */
    link(address, linked) { ensureWallet(address); db.prepare('UPDATE wallets SET linked = ? WHERE address = ?').run(linked, address); },
    /** The member's own choice to show their badges on the chain. @param {string} address @param {boolean} on */
    showBadges(address, on) { ensureWallet(address); db.prepare('UPDATE wallets SET badges_public = ?, badges_public_at = ? WHERE address = ?').run(on === true ? 1 : 0, on === true ? iso() : null, address); },
    /** @param {string} address */
    get(address) {
      const w = /** @type {{ address: string, linked: string | null, added_at: string, last_seen: string | null, badges_public: number, badges_public_at: string | null } | undefined} */ (
        /** @type {unknown} */ (db.prepare('SELECT * FROM wallets WHERE address = ?').get(address)));
      const tags = /** @type {{ tag: Tag, since: string, by_whom: string, note: string | null }[]} */ (/** @type {unknown} */ (
        db.prepare('SELECT tag, since, by_whom, note FROM wallet_tags WHERE address = ? ORDER BY since').all(address)));
      return { address, linked: w ? w.linked : null, addedAt: w ? w.added_at : null, lastSeen: w ? w.last_seen : null, badgesPublic: w?.badges_public === 1 && !!w.badges_public_at,
        tags: tags.map((t) => ({ tag: t.tag, since: t.since, by: t.by_whom, note: t.note })) };
    },
    list() {
      const rows = /** @type {{ address: string }[]} */ (/** @type {unknown} */ (db.prepare('SELECT address FROM wallets ORDER BY added_at').all()));
      return rows.map((r) => wallets.get(r.address));
    },
    log(limit = 200) {
      return /** @type {object[]} */ (db.prepare('SELECT at, address, tag, action, by_whom AS by, note FROM tag_log ORDER BY id DESC LIMIT ?').all(limit));
    },
  };

  /**
   * Every tag of a wallet: the ones granted here, and the ones worked out from the game's own records.
   * @param {string} address @param {{ owners: string[], member: { joinedAt: string } | null }} facts
   * @returns {Tag[]}
   */
  const tagsOf = (address, { owners, member }) => {
    const w = wallets.get(address), out = new Set(w.tags.map((t) => t.tag));
    if (owners.includes(address)) out.add('founder');
    const at = now().getTime(), seen = w.lastSeen ? Date.parse(w.lastSeen) : null;
    if (member) {
      out.add('member');
      if (member.joinedAt < HANDOVER) out.add('founding-member');
      const since = seen ?? Date.parse(member.joinedAt);
      if (at - since > 365 * DAY_MS) out.add('asleep');
    }
    if (seen !== null && at - seen <= 30 * DAY_MS) out.add('active');
    return TAG_NAMES.filter((t) => out.has(t));
  };

  // ---------- the back office's sessions ----------
  /** @type {(token: string) => string} */
  const hashOf = (token) => createHash('sha256').update(token).digest('hex');
  const sessions = {
    /** @param {string} address @param {string} role @param {number} ms @returns {{ token: string, expiresAt: string }} */
    start(address, role, ms) {
      const token = randomBytes(32).toString('base64url'), expiresAt = new Date(now().getTime() + ms).toISOString();
      db.prepare('DELETE FROM office_sessions WHERE expires_at < ?').run(iso());
      db.prepare('INSERT INTO office_sessions (hash, address, role, expires_at) VALUES (?, ?, ?, ?)').run(hashOf(token), address, role, expiresAt);
      return { token, expiresAt };
    },
    /** @param {string} token @returns {{ address: string, role: string, expiresAt: string } | null} */
    get(token) {
      const r = /** @type {{ address: string, role: string, expires_at: string } | undefined} */ (/** @type {unknown} */ (db.prepare('SELECT address, role, expires_at FROM office_sessions WHERE hash = ?').get(hashOf(token))));
      return r && r.expires_at > iso() ? { address: r.address, role: r.role, expiresAt: r.expires_at } : null;
    },
    /** @param {string} token */
    end(token) { db.prepare('DELETE FROM office_sessions WHERE hash = ?').run(hashOf(token)); },
  };

  // ---------- kids' postcards ----------
  /** @typedef {{ id: string, at: string, kind: string, status: string, reason: string | null, file: string | null, bytes: number | null, seenAt: string | null, eraseAfter: string | null }} Postcard */
  /** @param {unknown} row @returns {Postcard} */
  const toPostcard = (row) => { const r = /** @type {Record<string, string | number | null>} */ (row); return { id: String(r.id), at: String(r.at), kind: String(r.kind), status: String(r.status),
    reason: r.reason === null ? null : String(r.reason), file: r.file === null ? null : String(r.file), bytes: r.bytes === null ? null : Number(r.bytes),
    seenAt: r.seen_at === null ? null : String(r.seen_at), eraseAfter: r.erase_after === null ? null : String(r.erase_after) }; };
  const postcards = {
    /** @param {Postcard} p */
    add(p) { db.prepare('INSERT INTO postcards (id, at, kind, status, reason, file, bytes, seen_at, erase_after) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(p.id, p.at, p.kind, p.status, p.reason, p.file, p.bytes, p.seenAt, p.eraseAfter); },
    /** @param {string} id @returns {Postcard | null} */
    get(id) { const r = db.prepare('SELECT * FROM postcards WHERE id = ?').get(id); return r ? toPostcard(r) : null; },
    /** Waiting and seen ones (with a file); refused ones are only counted. @param {string} [status] */
    list(status) { return (status ? db.prepare('SELECT * FROM postcards WHERE status = ? ORDER BY at DESC LIMIT 500').all(status) : db.prepare("SELECT * FROM postcards WHERE status IN ('new', 'seen') ORDER BY at DESC LIMIT 500").all()).map(toPostcard); },
    counts() { return /** @type {{ status: string, reason: string | null, n: number }[]} */ (/** @type {unknown} */ (db.prepare('SELECT status, reason, COUNT(*) AS n FROM postcards GROUP BY status, reason').all())); },
    /** @param {string} id */
    seen(id) { db.prepare("UPDATE postcards SET status = 'seen', seen_at = ? WHERE id = ? AND status = 'new'").run(iso(), id); },
    /** The file is gone; the row stays as a count, with no file. @param {string} id @param {string} [why] */
    erased(id, why = 'erased') { db.prepare("UPDATE postcards SET status = ?, file = NULL WHERE id = ?").run(why, id); },
    /** Postcards whose time is up. @returns {Postcard[]} */
    due() { return db.prepare("SELECT * FROM postcards WHERE status IN ('new', 'seen') AND erase_after < ?").all(iso()).map(toPostcard); },
  };

  // ---------- reviews of the books ----------
  /** @typedef {{ id: string, at: string, book: string, language: string, stars: number, words: string, status: 'waiting' | 'shown', decidedAt: string | null }} Review */
  /** @param {unknown} row @returns {Review} */
  const toReview = (row) => { const r = /** @type {Record<string, string | number | null>} */ (row); return { id: String(r.id), at: String(r.at), book: String(r.book), language: String(r.language),
    stars: Number(r.stars), words: String(r.words), status: r.status === 'shown' ? 'shown' : 'waiting', decidedAt: r.decided_at === null ? null : String(r.decided_at) }; };
  // A review nobody looked at in WAITING_DAYS is erased, so the list never holds old words unseen. One the owner hid
  // waits that long again from the day he hid it.
  const dropOldReviews = () => db.prepare("DELETE FROM book_reviews WHERE status = 'waiting' AND COALESCE(decided_at, at) < ?").run(new Date(now().getTime() - WAITING_DAYS * 86_400_000).toISOString());
  const reviews = {
    /** A new review waits for the owner. false: too many wait already. @param {{ book: string, language: string, stars: number, words: string }} r @returns {Review | false} */
    add(r) {
      dropOldReviews();
      if (Number(/** @type {{ n: unknown }} */ (db.prepare("SELECT COUNT(*) AS n FROM book_reviews WHERE status = 'waiting'").get()).n) >= WAITING_MOST) return false;
      const id = newReviewId();
      db.prepare("INSERT INTO book_reviews (id, at, book, language, stars, words, status, decided_at) VALUES (?, ?, ?, ?, ?, ?, 'waiting', NULL)").run(id, iso(), r.book, r.language, r.stars, r.words);
      return /** @type {Review} */ (reviews.get(id));
    },
    /** @param {string} id @returns {Review | null} */
    get(id) { const r = db.prepare('SELECT * FROM book_reviews WHERE id = ?').get(id); return r ? toReview(r) : null; },
    /** What everyone may read of one book: the shown reviews, newest first, and the stars of all that are shown. @param {string} book */
    shown(book) {
      const sum = /** @type {{ n: unknown, stars: unknown }} */ (db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(stars), 0) AS stars FROM book_reviews WHERE book = ? AND status = 'shown'").get(book));
      const count = Number(sum.n);
      return { count, average: count ? Math.round(Number(sum.stars) / count * 10) / 10 : null,
        reviews: db.prepare("SELECT * FROM book_reviews WHERE book = ? AND status = 'shown' ORDER BY at DESC, id LIMIT ?").all(book, SHOWN_MOST).map(toReview) };
    },
    /** For the owner: the waiting ones, oldest first, or the shown ones, newest first. @param {'waiting' | 'shown'} status @returns {Review[]} */
    list(status) {
      dropOldReviews();
      return db.prepare(`SELECT * FROM book_reviews WHERE status = ? ORDER BY at ${status === 'waiting' ? 'ASC' : 'DESC'}, id LIMIT 500`).all(status).map(toReview);
    },
    /** @returns {{ waiting: number, shown: number }} */
    counts() {
      const out = { waiting: 0, shown: 0 };
      for (const r of db.prepare('SELECT status, COUNT(*) AS n FROM book_reviews GROUP BY status').all()) if (r.status === 'waiting' || r.status === 'shown') out[r.status] = Number(r.n);
      return out;
    },
    /** The owner shows a review, or takes it back to the waiting ones. @param {string} id @param {'waiting' | 'shown'} status */
    decide(id, status) { db.prepare('UPDATE book_reviews SET status = ?, decided_at = ? WHERE id = ?').run(status, iso(), id); },
    /** Gone for good, words and all. @param {string} id */
    erase(id) { db.prepare('DELETE FROM book_reviews WHERE id = ?').run(id); },
  };

  // ---------- name-and-password players ----------
  const credentials = {
    /** @param {string} subHash @returns {{ password: string, recovery: string } | null} */
    get(subHash) { const r = /** @type {{ password: string, recovery: string } | undefined} */ (/** @type {unknown} */ (db.prepare('SELECT password, recovery FROM credentials WHERE sub_hash = ?').get(subHash))); return r ? { password: r.password, recovery: r.recovery } : null; },
    /** Makes them; false when the name is taken. @param {string} subHash @param {string} password @param {string} recovery */
    add(subHash, password, recovery) { try { db.prepare('INSERT INTO credentials (sub_hash, password, recovery, created_at, changed_at) VALUES (?, ?, ?, ?, ?)').run(subHash, password, recovery, iso(), iso()); return true; } catch { return false; } },
    /** @param {string} subHash @param {string} password @param {string} recovery */
    change(subHash, password, recovery) { db.prepare('UPDATE credentials SET password = ?, recovery = ?, changed_at = ? WHERE sub_hash = ?').run(password, recovery, iso(), subHash); },
    /** The same password, hashed again with today's settings: only while the hash it was checked against still stands,
     * and it is not a change of password. @param {string} subHash @param {string} from @param {string} to */
    upgrade(subHash, from, to) { db.prepare('UPDATE credentials SET password = ? WHERE sub_hash = ? AND password = ?').run(to, subHash, from); },
    /** The same sign-in under the hash a newer secret makes of its name; false when that hash is taken or the old one is gone. @param {string} from @param {string} to */
    rekey(from, to) { try { return Number(db.prepare('UPDATE credentials SET sub_hash = ? WHERE sub_hash = ?').run(to, from).changes) > 0; } catch { return false; } },
    /** @param {string} subHash */
    remove(subHash) { db.prepare('DELETE FROM credentials WHERE sub_hash = ?').run(subHash); },
  };

  // ---------- forum accounts waiting to be anonymised ----------
  const forumErasures = {
    /** @param {string} subject */
    add(subject) { db.prepare('INSERT OR IGNORE INTO forum_erasures (subject, since) VALUES (?, ?)').run(subject, iso()); },
    /** @returns {{ subject: string, since: string, tries: number }[]} */
    list() { return /** @type {{ subject: string, since: string, tries: number }[]} */ (/** @type {unknown} */ (db.prepare('SELECT subject, since, tries FROM forum_erasures ORDER BY since').all())); },
    /** @param {string} subject */
    tried(subject) { db.prepare('UPDATE forum_erasures SET tries = tries + 1 WHERE subject = ?').run(subject); },
    /** @param {string} subject */
    remove(subject) { db.prepare('DELETE FROM forum_erasures WHERE subject = ?').run(subject); },
  };

  // ---------- the book NFTs (the DAO book and every other book of the catalogue) ----------
  /** @param {any} r @returns {BookMint} */
  const toMint = (r) => ({ token: r.token, book: r.book, edition: r.edition, parent: r.parent ?? null, address: r.address, kind: r.kind, askedAt: r.asked_at, status: r.status, tx: r.tx ?? null, mintedAt: r.minted_at ?? null, metadataSha256: r.metadata_sha256 ?? null });
  const byToken = db.prepare('SELECT *, (SELECT metadata_sha256 FROM book_nft_data d WHERE d.token = book_mints.token) AS metadata_sha256 FROM book_mints WHERE token = ?');
  const fixedOf = db.prepare('SELECT * FROM book_nft_data WHERE token = ?');
  const ofWallet = db.prepare('SELECT * FROM book_mints WHERE address = ? ORDER BY asked_at LIMIT 1');
  const mints = {
    /** The DAO book's old request: one per wallet and edition, asking again changes nothing. Kept for the records made before
     * the pass code; new NFTs come through generate(). @param {string} edition @param {string} address @param {string} kind @returns {{ mint: BookMint, created: boolean }} */
    ask(edition, address, kind) {
      const r = db.prepare("INSERT OR IGNORE INTO book_mints (edition, address, kind, asked_at, token, book) VALUES (?, ?, ?, ?, ?, 'dao')").run(edition, address, kind, iso(), newToken());
      return { mint: toMint(db.prepare('SELECT * FROM book_mints WHERE edition = ? AND address = ?').get(edition, address)), created: Number(r.changes) > 0 };
    },
    /**
     * A wallet's one NFT generation: a book (and its edition), optionally branched from an NFT that exists. In one
     * transaction: the wallet has no NFT yet, the access code still has a use left (and loses it; 0 uses means no limit), the parent exists
     * and is not too deep. A wallet that already has its NFT gets that one back, and no pass code is used.
     * @param {{ book: string, edition: string, address: string, kind: string, parent?: string | null, pass: { hash: string, uses: number } }} o
     * @returns {{ mint: BookMint, created: true } | { mint: BookMint, created: false } | { error: 'pass' | 'parent' | 'deep' }}
     */
    generate({ book, edition, address, kind, parent = null, pass }) {
      /** @type {{ mint: BookMint, created: boolean } | { error: 'pass' | 'parent' | 'deep' } | null} */
      let out = null;
      tx(() => {
        const had = ofWallet.get(address);
        if (had) { out = { mint: toMint(had), created: false }; return; }
        if (parent) {
          if (!byToken.get(parent)) { out = { error: 'parent' }; return; }
          if (mints.lineage(parent).length + 1 >= BRANCH_DEPTH) { out = { error: 'deep' }; return; }
        }
        db.prepare('INSERT OR IGNORE INTO book_pass_uses (hash) VALUES (?)').run(pass.hash);
        // uses 0: a code with no limit (one access code for a whole book); its uses are still counted.
        if (Number(db.prepare('UPDATE book_pass_uses SET used = used + 1 WHERE hash = ? AND (? = 0 OR used < ?)').run(pass.hash, pass.uses, pass.uses).changes) === 0) { out = { error: 'pass' }; return; }
        const token = newToken();
        db.prepare('INSERT INTO book_mints (edition, address, kind, asked_at, token, book, parent) VALUES (?, ?, ?, ?, ?, ?, ?)').run(edition, address, kind, iso(), token, book, parent);
        out = { mint: toMint(byToken.get(token)), created: true };
      });
      return /** @type {any} */ (out);
    },
    /** How many uses a pass code has had. @param {string} hash */
    passUsed(hash) { const r = db.prepare('SELECT used FROM book_pass_uses WHERE hash = ?').get(hash); return r ? Number(/** @type {{ used: unknown }} */ (r).used) : 0; },
    /** @param {string} edition @param {string} address @returns {BookMint | null} */
    get(edition, address) { const r = db.prepare('SELECT * FROM book_mints WHERE edition = ? AND address = ?').get(edition, address); return r ? toMint(r) : null; },
    /** @param {string} token @returns {BookMint | null} */
    byToken(token) { const r = byToken.get(token); return r ? toMint(r) : null; },
    /** The wallet's NFT (its first, for the few that asked for two DAO editions before one generation per wallet). @param {string} address @returns {BookMint | null} */
    ofWallet(address) { const r = ofWallet.get(address); return r ? toMint(r) : null; },
    /** The tokens above one, its parent first, up to the original. @param {string} token @returns {string[]} */
    lineage(token) {
      /** @type {string[]} */
      const up = [];
      let at = /** @type {any} */ (byToken.get(token));
      while (at && at.parent && up.length < BRANCH_DEPTH && !up.includes(at.parent)) { up.push(at.parent); at = byToken.get(at.parent); }
      return up;
    },
    /** Every NFT below one, with how many generations below it is (1: a direct branch). @param {string} token @returns {{ token: string, depth: number }[]} */
    below(token) {
      return db.prepare(`WITH RECURSIVE tree(token, depth) AS (SELECT token, 1 FROM book_mints WHERE parent = ?
        UNION ALL SELECT b.token, tree.depth + 1 FROM book_mints b JOIN tree ON b.parent = tree.token WHERE tree.depth < ${BRANCH_DEPTH})
        SELECT token, depth FROM tree LIMIT 100000`).all(token).map((r) => ({ token: String(/** @type {any} */ (r).token), depth: Number(/** @type {any} */ (r).depth) }));
    },
    /** @param {string} [status] @returns {BookMint[]} */
    list(status) { return (status ? db.prepare('SELECT *, (SELECT metadata_sha256 FROM book_nft_data d WHERE d.token = book_mints.token) AS metadata_sha256 FROM book_mints WHERE status = ? ORDER BY asked_at LIMIT 5000').all(status) : db.prepare('SELECT *, (SELECT metadata_sha256 FROM book_nft_data d WHERE d.token = book_mints.token) AS metadata_sha256 FROM book_mints ORDER BY asked_at LIMIT 5000').all()).map(toMint); },
    /** The owner's chain minted it. @param {string} edition @param {string} address @param {string} tx */
    minted(edition, address, tx) { return Number(db.prepare("UPDATE book_mints SET status = 'minted', tx = ?, minted_at = ? WHERE edition = ? AND address = ?").run(tx, iso(), edition, address).changes) > 0; },
    /** The same, by the NFT's token. @param {string} token @param {string} tx */
    mintedToken(token, tx) { return Number(db.prepare("UPDATE book_mints SET status = 'minted', tx = ?, minted_at = ? WHERE token = ?").run(tx, iso(), token).changes) > 0; },
    /** Requests the chain has not minted within MINT_KEEP_DAYS are erased, unless another NFT branches from them. @param {string} before ISO time @returns {number} how many */
    prune(before) {
      const n = Number(db.prepare("DELETE FROM book_mints WHERE status = 'waiting' AND asked_at < ? AND token NOT IN (SELECT parent FROM book_mints WHERE parent IS NOT NULL)").run(before).changes);
      if (n) db.exec('DELETE FROM book_nft_data WHERE token NOT IN (SELECT token FROM book_mints)');
      return n;
    },
    /** The NFT's fixed data, or null when nothing was fixed yet. @param {string} token @returns {FixedBookData | null} */
    fixed(token) {
      const r = /** @type {any} */ (fixedOf.get(token));
      return r ? { metadata: r.metadata, image: r.image, metadataSha256: r.metadata_sha256, imageSha256: r.image_sha256, fixedAt: r.fixed_at } : null;
    },
    /**
     * Fixes the NFT's data, once: a second call changes nothing and answers what was kept the first time.
     * @param {string} token @param {{ metadata: string, image: string, metadataSha256: string, imageSha256: string }} data @returns {FixedBookData | null}
     */
    fix(token, data) {
      if (!byToken.get(token)) return null;
      db.prepare('INSERT OR IGNORE INTO book_nft_data (token, metadata, image, metadata_sha256, image_sha256, fixed_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(token, data.metadata, data.image, data.metadataSha256, data.imageSha256, iso());
      return mints.fixed(token);
    },
    /** @param {string} edition */
    count(edition) { return Number(/** @type {{ n: number }} */ (/** @type {unknown} */ (db.prepare("SELECT COUNT(*) AS n FROM book_mints WHERE edition = ? AND book = 'dao'").get(edition))).n); },
    /** NFTs per book. @returns {Record<string, number>} */
    perBook() { return Object.fromEntries(db.prepare('SELECT book, COUNT(*) AS n FROM book_mints GROUP BY book').all().map((r) => [String(/** @type {any} */ (r).book), Number(/** @type {any} */ (r).n)])); },
  };

  /** @param {import('./chamber.js').Options} options */
  const openChamber = options => {
    try { return createChamber(db, options); }
    catch (error) {
      if (error instanceof Error && error.message === 'Election configuration changed.') return null;
      throw error;
    }
  };
  return { openChamber, pipCredits: createPipCredits(db, now), purse, usage, wallets, tagsOf, sessions, postcards, reviews, credentials, forumErasures, mints, capOf, close: () => db.close() };
}
/** @typedef {ReturnType<typeof createOffice>} Office */
