// One account, one UTC day, one shared counter. Only keyed, day-specific digests and
// short-lived random reservations go into SQLite. A verified grant raises the ceiling.
import { randomBytes } from 'node:crypto';

export const ANSWERS_PER_GRANT = 5;
const FIREBASE_MAX = 3;
const REGISTERED_MAX = 1;

/** Operators may lower either allowance, including to zero. A typo cannot raise it.
 * @param {string | undefined} value @param {number} ceiling */
function limit(value, ceiling) {
  if (value === undefined) return ceiling;
  return /^[0-9]$/.test(value) ? Math.min(Number(value), ceiling) : 0;
}

/** @param {Record<string, string | undefined>} [env] */
export function dailyAnswers(env = {}) {
  const firebase = limit(env.PIP_FIREBASE_DAILY_ANSWERS, FIREBASE_MAX);
  const registered = limit(env.PIP_REGISTERED_DAILY_ANSWERS, REGISTERED_MAX);
  return (/** @type {string | undefined} */ method) => method === 'firebase' ? firebase : registered;
}

/** @param {number} base */
const bounded = base => Number.isInteger(base) && base >= 0 && base <= FIREBASE_MAX ? base : 0;

/** @param {import('node:sqlite').DatabaseSync} db @param {() => Date} now */
export function createPipCredits(db, now) {
  db.exec(`CREATE TABLE IF NOT EXISTS pip_credits (
    day TEXT NOT NULL, owner TEXT, wallet TEXT NOT NULL, receipt TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0, pending TEXT, expires INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, wallet), UNIQUE (day, owner), UNIQUE (day, receipt)
  )`);
  const clean = db.prepare('DELETE FROM pip_credits WHERE day < ?');
  const current = () => {
    const day = now().toISOString().slice(0, 10);
    clean.run(day);
    return day;
  };
  current();

  // Existing grant rows have two different domain-separated digests. Until a grant is
  // verified, reuse the daily owner digest in both required columns. No permanent
  // identifier, schema rewrite or extra account table. A balance check creates no row.
  const status = db.prepare('SELECT used, wallet<>receipt AS granted FROM pip_credits WHERE day=? AND owner=?');
  const insert = db.prepare('INSERT OR IGNORE INTO pip_credits(day,owner,wallet,receipt) VALUES(?,?,?,?)');
  const upgrade = db.prepare(`UPDATE OR IGNORE pip_credits SET wallet=?,receipt=?
    WHERE day=? AND owner=? AND wallet=receipt`);
  const reserve = db.prepare(`UPDATE pip_credits SET pending=?,expires=?
    WHERE day=? AND owner=? AND used < CASE WHEN wallet=receipt THEN ? ELSE ? END AND expires<=?`);
  const finish = db.prepare(`UPDATE pip_credits SET used=used+?,pending=NULL,expires=0
    WHERE day=? AND owner=? AND pending=? AND expires>? RETURNING used, wallet<>receipt AS granted`);
  const remove = db.prepare('DELETE FROM pip_credits WHERE owner=? AND wallet=receipt');
  const detach = db.prepare('UPDATE pip_credits SET owner=NULL, pending=NULL, expires=0, used=0 WHERE owner=? AND wallet<>receipt');
  return {
    prune: current,
    /** @param {string} owner @param {number} [base] */
    balance(owner, base = 0) {
      const day = current();
      const row = status.get(day, owner);
      const granted = row?.granted === 1;
      const limit = granted ? ANSWERS_PER_GRANT : bounded(base);
      return { day, active: limit > 0, granted, limit, remaining: Math.max(0, limit - Number(row?.used ?? 0)) };
    },
    // The upgrade is conditional on both unique indices. Never refill a partially
    // used allowance or release a pending answer, even across two server processes.
    /** @param {string} day @param {string} owner @param {string} wallet @param {string} receipt */
    claim(day, owner, wallet, receipt) {
      if (day !== current() || wallet === receipt) return false;
      return insert.run(day, owner, wallet, receipt).changes === 1 ||
        upgrade.run(wallet, receipt, day, owner).changes === 1;
    },
    /** @param {string} owner @param {number} [base] @param {string} [expectedDay] */
    reserve(owner, base = 0, expectedDay) {
      const day = current(), at = now().getTime(), id = randomBytes(16).toString('hex');
      if (expectedDay !== undefined && expectedDay !== day) return null;
      const allowance = bounded(base);
      if (allowance) insert.run(day, owner, owner, owner);
      if (!reserve.run(id, at + 120000, day, owner, allowance, ANSWERS_PER_GRANT, at).changes) return null;
      // Expiry, deletion and a new UTC day invalidate this reservation.
      /** @param {boolean} answered */
      return answered => {
        if (day !== current()) return null;
        const row = finish.get(answered ? 1 : 0, day, owner, id, now().getTime());
        return row ? Math.max(0, (row.granted ? ANSWERS_PER_GRANT : allowance) - Number(row.used)) : null;
      };
    },
    // Keep only verified receipt and wallet hashes until midnight to prevent replay.
    /** @param {string} owner */
    erase(owner) {
      current();
      remove.run(owner);
      detach.run(owner);
    },
  };
}
