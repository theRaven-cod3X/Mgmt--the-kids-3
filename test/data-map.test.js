// The map of what is stored about people (server/data-map.js) against the databases as a new server makes them:
// a table or column that is not on the map fails here, and so does a map entry for something that is gone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createOffice } from '../server/office.js';
import { createSharedQuestions } from '../server/shared-questions.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { DATA_MAP, NO_LIMIT, dataFields } from '../server/data-map.js';

/** Every table and column of both files, opened the way server/server.js opens them. */
async function databases() {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'data-map-'));
  try {
    const store = await createSqliteStore({ dbPath: path.join(dir, 'life.db') });
    await store.close();
    const office = createOffice({ dbPath: path.join(dir, 'office.db') });
    office.openChamber({ secret: 'k'.repeat(40), genesis: Date.UTC(2026, 0, 1), rehearsal: false, author: null });
    office.close();
    createSharedQuestions({ dbPath: path.join(dir, 'office.db') }).close();
    /** @type {Record<string, Record<string, string[]>>} */
    const found = {};
    for (const name of ['life', 'office']) {
      const db = new DatabaseSync(path.join(dir, name + '.db'));
      found[name] = {};
      for (const t of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all()) {
        found[name][String(t.name)] = db.prepare(`PRAGMA table_info("${t.name}")`).all().map((c) => String(c.name));
      }
      db.close();
    }
    return found;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('every table and column of life.db and office.db is on the map, and the map names nothing that is gone', async () => {
  const found = await databases();
  for (const name of /** @type {const} */ (['life', 'office'])) {
    assert.deepEqual(Object.keys(DATA_MAP[name]).sort(), Object.keys(found[name]).sort(),
      `${name}.db: a new table needs its purpose, time limit and erase path in server/data-map.js, and a removed one comes off the map`);
    for (const [table, columns] of Object.entries(found[name])) {
      assert.deepEqual(Object.keys(DATA_MAP[name][table].fields).sort(), [...columns].sort(),
        `${name}.${table}: a new column needs its entry in server/data-map.js, and a removed one comes off the map`);
    }
  }
  for (const table of ['civic_motion', 'chamber_ballots', 'pip_credits', 'shared_questions', 'book_nft_data']) assert.ok(found.office[table], table + ' was opened too');
});

test('each field has a purpose, a time limit and an erase path, in words', () => {
  const fields = dataFields();
  assert.ok(fields.length > 150);
  for (const f of fields) {
    const where = `${f.database}.${f.table}.${f.field}`;
    assert.ok(['person', 'link', 'none'].includes(f.kind), where + ' has a kind');
    for (const part of /** @type {const} */ (['what', 'purpose', 'keptFor', 'erase'])) {
      assert.ok(typeof f[part] === 'string' && f[part].trim().length >= (part === 'what' ? 3 : 8), `${where} says its ${part}`);
    }
  }
  // Nothing personal is stored in a table that is described as naming nobody.
  for (const f of fields) if (f.kind !== 'none') assert.doesNotMatch(f.erase, /^Nothing to erase/, `${f.database}.${f.table}.${f.field} is about a person, so it has an erase path`);
});

test('the tables that keep something about a person without a time limit are exactly the listed ones', () => {
  const open = new Set();
  for (const f of dataFields()) if (f.kind !== 'none' && /no limit set/i.test(f.keptFor)) open.add(`${f.database}.${f.table}`);
  assert.deepEqual([...open].sort(), [...NO_LIMIT].sort(), 'a new table without a time limit is a decision: add it to NO_LIMIT on purpose, or give it a limit');
});
