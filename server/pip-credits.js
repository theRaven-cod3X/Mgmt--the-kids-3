// A confirmed grant unlocks one UTC day's five answers. This table never contains
// an address, transaction, account ID, sign-in token, question or answer.
import { randomBytes } from 'node:crypto';

export const ANSWERS_PER_GRANT = 5;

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
  const status = db.prepare('SELECT used FROM pip_credits WHERE day=? AND owner=?');
  const claim = db.prepare('INSERT OR IGNORE INTO pip_credits(day,owner,wallet,receipt) VALUES(?,?,?,?)');
  const reserve = db.prepare(`UPDATE pip_credits SET pending=?,expires=?
    WHERE day=? AND owner=? AND used < ? AND expires<=?`);
  const finish = db.prepare(`UPDATE pip_credits SET used=used+?,pending=NULL,expires=0
    WHERE day=? AND owner=? AND pending=? AND expires>? RETURNING used`);
  const erase = db.prepare('UPDATE pip_credits SET owner=NULL, pending=NULL, expires=0, used=0 WHERE owner=?');
  return {
    prune: current,
    /** @param {string} owner */
    balance(owner) {
      const day = current();
      const row = status.get(day, owner);
      return { day, active: !!row, remaining: row ? ANSWERS_PER_GRANT - Number(row.used) : 0 };
    },
    /** @param {string} day @param {string} owner @param {string} wallet @param {string} receipt */
    claim(day, owner, wallet, receipt) {
      return day === current() && claim.run(day, owner, wallet, receipt).changes === 1;
    },
    // Reserve exactly one turn. Concurrent tabs cannot consume the same answer.
    // A crashed request times out without charge. Its late completion cannot charge the replacement.
    /** @param {string} owner */
    reserve(owner) {
      const day = current(), at = now().getTime(), id = randomBytes(16).toString('hex');
      if (!reserve.run(id, at + 120000, day, owner, ANSWERS_PER_GRANT, at).changes) return null;
      /** @param {boolean} answered */
      return answered => {
        if (day !== current()) return null;
        const row = finish.get(answered ? 1 : 0, day, owner, id, now().getTime());
        return row ? ANSWERS_PER_GRANT - Number(row.used) : null;
      };
    },
    // Keep only the spent receipt and wallet hashes until the day rolls over to prevent replay.
    /** @param {string} owner */
    erase(owner) { erase.run(owner); },
  };
}
