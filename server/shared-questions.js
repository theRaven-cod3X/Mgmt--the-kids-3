// Questions a grown-up chose to share from "Ask Pip together", waiting for the owner. Only a checked question and its
// checked answer can come in (the server signs both when it writes the answer), and only after a tap on Share.
// Nothing about who shared it is kept: no account, address, device or time of day.
//
// The words wait in the office database and are erased with a "no", or after WAIT_DAYS. The ledger keeps one line for
// each step for good: a fingerprint and a link to the line before, so a changed or missing line shows. The fingerprint
// is made with a random salt that goes with the words, so once they are erased it says nothing about them.
// Children never read this table. An approved question joins scripts/pip-kids.json in a pull request, and from there
// the children's page and the reviewed Firebase list (scripts/pip-shared.mjs, deploy/PIP.md).
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

export const WAIT_DAYS = 90;
export const WAITING_MAX = 2000;
const TICKET_MS = 60 * 60_000;
const DAY_MS = 86_400_000;

/** @typedef {{ question: string, answer: string, language: string, category: string, sub: string, tags: string[] }} SharedQuestion */
/** @typedef {{ id: number, day: string, status: string, question: string, answer: string, language: string, category: string, sub: string, tags: string[] }} WaitingQuestion */
/** @typedef {{ n: number, day: string, step: 'shared' | 'approved' | 'erased', fingerprint: string, before: string, hash: string }} LedgerLine */

/** @param {string} text */
const sha = text => createHash('sha256').update(text).digest('hex');
/** @param {SharedQuestion} q @returns {string} */
const canonical = q => JSON.stringify([q.question, q.answer, q.language, q.category, q.sub, q.tags]);
/** @param {string} salt @param {SharedQuestion} q */
export const fingerprintOf = (salt, q) => sha('pip-question/v1\n' + salt + '\n' + canonical(q));
/** @param {Omit<LedgerLine, 'hash'>} line */
export const lineHash = ({ n, day, step, fingerprint, before }) => sha(['pip-ledger/v1', n, day, step, fingerprint, before].join('\n'));

/** Each line follows from the one before. @param {LedgerLine[]} lines from the first line on */
export const ledgerHolds = lines => lines.every((line, i) => line.n === i + 1 &&
  line.before === (i ? lines[i - 1].hash : '') && line.hash === lineHash(line));

/** The server's word that this question and answer are the ones it checked. Good for an hour; nothing is stored.
 * @param {string} secret */
export function shareTickets(secret, earlier = /** @type {string[]} */ ([])) {
  /** @param {SharedQuestion} q @param {number} at @param {string} [key] */
  const mac = (q, at, key = secret) => createHmac('sha256', key).update('pip-share/v1\n' + at + '\n' + canonical(q)).digest('base64url');
  return {
    /** @param {SharedQuestion} q @param {number} at */
    seal: (q, at) => at + '.' + mac(q, at),
    /** @param {SharedQuestion} q @param {unknown} ticket @param {number} now */
    opens(q, ticket, now) {
      if (typeof ticket !== 'string' || ticket.length > 80) return false;
      const [at, code, extra] = ticket.split('.');
      if (extra !== undefined || !/^\d{13}$/.test(at) || !code || Number(at) > now || now - Number(at) > TICKET_MS) return false;
      const given = Buffer.from(code);
      // a ticket sealed with a secret that was replaced still opens until it runs out
      return [secret, ...earlier].some((key) => { const right = Buffer.from(mac(q, Number(at), key)); return right.length === given.length && timingSafeEqual(right, given); });
    },
  };
}

/** @param {{ dbPath: string, now?: () => Date }} options the office database's own file, or ':memory:' */
export function createSharedQuestions({ dbPath, now = () => new Date() }) {
  const db = new DatabaseSync(dbPath);
  if (dbPath !== ':memory:') db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
  db.exec(`PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS shared_questions (id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL UNIQUE, day TEXT NOT NULL,
      status TEXT NOT NULL, salt TEXT NOT NULL, fingerprint TEXT NOT NULL, question TEXT NOT NULL, answer TEXT NOT NULL,
      language TEXT NOT NULL, category TEXT NOT NULL, sub TEXT NOT NULL, tags TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS question_ledger (n INTEGER PRIMARY KEY, day TEXT NOT NULL, step TEXT NOT NULL,
      fingerprint TEXT NOT NULL, before TEXT NOT NULL, hash TEXT NOT NULL);`);
  const day = () => now().toISOString().slice(0, 10);
  /** @template T @param {() => T} work */
  const tx = work => {
    db.exec('BEGIN IMMEDIATE');
    try { const result = work(); db.exec('COMMIT'); return result; } catch (error) { db.exec('ROLLBACK'); throw error; }
  };
  /** @param {LedgerLine['step']} step @param {string} fingerprint */
  function write(step, fingerprint) {
    const last = /** @type {{ n: number, hash: string } | undefined} */ (db.prepare('SELECT n, hash FROM question_ledger ORDER BY n DESC LIMIT 1').get());
    const line = { n: (last?.n ?? 0) + 1, day: day(), step, fingerprint, before: last?.hash ?? '' };
    db.prepare('INSERT INTO question_ledger (n, day, step, fingerprint, before, hash) VALUES (?, ?, ?, ?, ?, ?)')
      .run(line.n, line.day, line.step, line.fingerprint, line.before, lineHash(line));
  }
  /** @param {number} id */
  const erase = id => tx(() => {
    const row = /** @type {{ fingerprint: string } | undefined} */ (db.prepare('SELECT fingerprint FROM shared_questions WHERE id = ?').get(id));
    if (!row) return false;
    db.prepare('DELETE FROM shared_questions WHERE id = ?').run(id);
    write('erased', row.fingerprint);
    return true;
  });
  return {
    /** Keeps a shared question once. @param {SharedQuestion} q @returns {'kept' | 'known' | 'full'} */
    add: q => tx(() => {
      const key = sha(q.language + '\n' + q.question.toLowerCase().trim());
      if (db.prepare('SELECT 1 FROM shared_questions WHERE key = ?').get(key)) return 'known';
      const { n } = /** @type {{ n: number }} */ (db.prepare("SELECT COUNT(*) AS n FROM shared_questions WHERE status = 'waiting'").get());
      if (n >= WAITING_MAX) return 'full';
      const salt = randomBytes(16).toString('hex'), fingerprint = fingerprintOf(salt, q);
      db.prepare(`INSERT INTO shared_questions (key, day, status, salt, fingerprint, question, answer, language, category, sub, tags)
        VALUES (?, ?, 'waiting', ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(key, day(), salt, fingerprint, q.question, q.answer, q.language, q.category, q.sub, JSON.stringify(q.tags));
      write('shared', fingerprint);
      return 'kept';
    }),
    /** @returns {WaitingQuestion[]} */
    list: () => db.prepare('SELECT id, day, status, question, answer, language, category, sub, tags FROM shared_questions ORDER BY id').all()
      .map(row => /** @type {WaitingQuestion} */ ({ ...row, tags: JSON.parse(String(row.tags)) })),
    /** @param {number} id */
    approve: id => tx(() => {
      const row = /** @type {{ fingerprint: string } | undefined} */ (db.prepare("SELECT fingerprint FROM shared_questions WHERE id = ? AND status = 'waiting'").get(id));
      if (!row) return false;
      db.prepare("UPDATE shared_questions SET status = 'approved' WHERE id = ?").run(id);
      write('approved', row.fingerprint);
      return true;
    }),
    erase,
    /** Nobody answered for WAIT_DAYS: the words go. */
    sweep() {
      const before = new Date(now().getTime() - WAIT_DAYS * DAY_MS).toISOString().slice(0, 10);
      for (const { id } of db.prepare("SELECT id FROM shared_questions WHERE status = 'waiting' AND day < ?").all(before)) erase(Number(id));
    },
    /** @returns {LedgerLine[]} */
    ledger: () => db.prepare('SELECT n, day, step, fingerprint, before, hash FROM question_ledger ORDER BY n').all()
      .map(row => /** @type {LedgerLine} */ (/** @type {unknown} */ ({ ...row }))),
    close: () => db.close(),
  };
}
