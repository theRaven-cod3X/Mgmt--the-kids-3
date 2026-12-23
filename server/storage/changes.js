// Numbered changes to a SQLite database (life.db and office.db). Each change has a number, runs once, in order, in
// one transaction with the note that it ran: a change that fails leaves the database as it was, and the server does
// not start on a half-changed file. The notes live in the database itself (schema_changes), so a copy or a restore
// carries its own state, and an older copy is brought up to date when it is opened.
//
// Rules for whoever adds a change:
// - Add it at the end of the list. Never edit, reorder or remove a change that has run anywhere.
// - A change only adds (a table, a column, an index) or fills in. Taking something away needs the owner's yes and a
//   backup first, because the nightly copies are the only way back.
// - A database that holds a higher number than this program knows is refused: an older program must not write into
//   a newer shape. Start the newer program, or restore the copy made before the update.

/** @typedef {import('node:sqlite').DatabaseSync} DatabaseSync */
/** @typedef {{ title: string, run: (db: DatabaseSync) => void }} Change */

/**
 * Brings one part of a database up to the last change in the list.
 * @param {DatabaseSync} db
 * @param {string} part whose changes these are; several parts can share one file
 * @param {Change[]} changes change 1 first
 * @param {() => Date} [now]
 * @returns {{ from: number, to: number }} the number before and after
 */
export function applyChanges(db, part, changes, now = () => new Date()) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_changes (part TEXT NOT NULL, number INTEGER NOT NULL, title TEXT NOT NULL, applied_at TEXT NOT NULL, PRIMARY KEY (part, number))');
  const last = () => Number(/** @type {{ n: unknown }} */ (db.prepare('SELECT COALESCE(MAX(number), 0) AS n FROM schema_changes WHERE part = ?').get(part)).n);
  const from = last();
  if (from > changes.length) throw new Error(`This database holds change ${from} of "${part}", and this program knows only ${changes.length}. Start the newer program, or restore the copy made before the update.`);
  for (let number = from + 1; number <= changes.length; number++) {
    db.exec('BEGIN IMMEDIATE');
    try {
      // Looked at again inside the transaction: if another program got here first, there is nothing left to do.
      if (last() < number) {
        changes[number - 1].run(db);
        db.prepare('INSERT INTO schema_changes (part, number, title, applied_at) VALUES (?, ?, ?, ?)').run(part, number, changes[number - 1].title, now().toISOString());
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw new Error(`Change ${number} of "${part}" (${changes[number - 1].title}) could not be made, and nothing of it was kept: ${/** @type {Error} */ (error).message}`);
    }
  }
  return { from, to: changes.length };
}

/** The changes a database has had, oldest first. @param {DatabaseSync} db @param {string} part @returns {{ number: number, title: string, appliedAt: string }[]} */
export function changesMade(db, part) {
  return db.prepare('SELECT number, title, applied_at FROM schema_changes WHERE part = ? ORDER BY number').all(part)
    .map((r) => ({ number: Number(r.number), title: String(r.title), appliedAt: String(r.applied_at) }));
}
