// Numbered database changes: each runs once and in order, older copies open with nothing lost, and a copy made as a
// backup opens as the database it was copied from.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { applyChanges, changesMade } from '../server/storage/changes.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { createOffice } from '../server/office.js';

const at = () => new Date('2026-12-23T10:00:00.000Z');
const folder = (t) => { const dir = mkdtempSync(path.join(tmpdir(), 'changes-')); t.after(() => rmSync(dir, { recursive: true, force: true })); return dir; };

test('each change runs once, in order, and a second start changes nothing', () => {
  const db = new DatabaseSync(':memory:');
  const ran = [];
  const one = { title: 'a table', run: (d) => { ran.push(1); d.exec('CREATE TABLE things (id TEXT PRIMARY KEY)'); } };
  const two = { title: 'a column', run: (d) => { ran.push(2); d.exec('ALTER TABLE things ADD COLUMN colour TEXT'); } };
  assert.deepEqual(applyChanges(db, 'test', [one], at), { from: 0, to: 1 });
  assert.deepEqual(applyChanges(db, 'test', [one, two], at), { from: 1, to: 2 });
  assert.deepEqual(applyChanges(db, 'test', [one, two], at), { from: 2, to: 2 });
  assert.deepEqual(ran, [1, 2], 'not again: a second CREATE TABLE would have thrown, too');
  assert.deepEqual(changesMade(db, 'test'), [{ number: 1, title: 'a table', appliedAt: '2026-12-23T10:00:00.000Z' }, { number: 2, title: 'a column', appliedAt: '2026-12-23T10:00:00.000Z' }]);
  // another part of the same file counts for itself
  assert.deepEqual(applyChanges(db, 'other', [{ title: 'its own table', run: (d) => d.exec('CREATE TABLE others (id TEXT)') }], at), { from: 0, to: 1 });
  assert.equal(changesMade(db, 'test').length, 2);
});

test('a change that fails leaves nothing behind, and the changes before it stay', () => {
  const db = new DatabaseSync(':memory:');
  const one = { title: 'a table', run: (d) => d.exec('CREATE TABLE things (id TEXT PRIMARY KEY)') };
  const broken = { title: 'half a change', run: (d) => { d.exec('ALTER TABLE things ADD COLUMN colour TEXT'); d.exec("INSERT INTO things (id) VALUES ('kept?')"); throw new Error('the disk is full'); } };
  assert.throws(() => applyChanges(db, 'test', [one, broken], at), /Change 2 of "test" \(half a change\) could not be made, and nothing of it was kept: the disk is full/);
  assert.deepEqual(changesMade(db, 'test').map((c) => c.number), [1]);
  assert.deepEqual(db.prepare('PRAGMA table_info(things)').all().map((c) => c.name), ['id'], 'the column went with the failed change');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM things').get().n, 0);
});

test('a database from a newer program is refused, not written into', () => {
  const db = new DatabaseSync(':memory:');
  const change = (n) => ({ title: `change ${n}`, run: () => {} });
  applyChanges(db, 'test', [change(1), change(2), change(3)], at);
  assert.throws(() => applyChanges(db, 'test', [change(1), change(2)], at), /holds change 3 of "test", and this program knows only 2/);
});

// life.db as its very first version made it: one table, none of the later columns, no ledger.
function firstLifeDb(file) {
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE mosaics (id TEXT PRIMARY KEY, small TEXT NOT NULL, big TEXT NOT NULL, guess TEXT NOT NULL, alive INTEGER NOT NULL, right INTEGER NOT NULL,
    generations INTEGER NOT NULL, levels TEXT NOT NULL, age_group TEXT, gender TEXT, country TEXT, wallet TEXT, delete_hash TEXT NOT NULL, created_at TEXT NOT NULL)`);
  db.prepare('INSERT INTO mosaics VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run('L-OLD001', '1'.repeat(4) + '0'.repeat(60), '0'.repeat(256), 'lives', 1, 1, 7, '0'.repeat(1024),
    '25-34', 'an-old-answer', 'XQ-old-country', null, 'h'.repeat(64), '2026-12-10T09:00:00.000Z');
  db.close();
}

test('a copy of the first life.db opens with its game, gets every later table and column, and is changed once', async (t) => {
  const file = path.join(folder(t), 'life.db');
  firstLifeDb(file);
  let store = createSqliteStore({ dbPath: file });
  const game = await store.getGame('L-OLD001');
  assert.deepEqual([game.guess, game.right, game.generations, game.ageGroup, game.createdAt, game.level, game.size], ['lives', true, 7, '25-34', '2026-12-10T09:00:00.000Z', 0, 32]);
  assert.match(game.proof, /^[0-9a-f]{64}$/, 'the old game got its fingerprint');
  assert.deepEqual(await store.ledgerDay('2026-12-10'), [{ id: 'L-OLD001', proof: game.proof }], 'and its place in the ledger');
  await store.saveAnchor({ day: '2026-12-10', root: 'ab'.repeat(32), games: 1, chainId: 'provider', txHash: 'F'.repeat(64), height: null, at: '2026-12-11T00:05:00.000Z' });
  await store.close();

  let db = new DatabaseSync(file);
  const first = changesMade(db, 'life');
  assert.deepEqual(first.map((c) => c.number), [1, 2]);
  // Change 2: the answers that are no longer asked are gone, with their columns, and not left readable in the file.
  const columns = db.prepare('PRAGMA table_info(mosaics)').all().map((c) => c.name);
  assert.ok(!columns.includes('gender') && !columns.includes('country') && columns.includes('age_group'));
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  db.close();
  for (const name of readdirSync(path.dirname(file))) {
    const bytes = readFileSync(path.join(path.dirname(file), name)).toString('latin1');
    assert.ok(!bytes.includes('an-old-answer') && !bytes.includes('XQ-old-country'), name + ' holds no old answer');
  }
  store = createSqliteStore({ dbPath: file }); // a second start
  assert.equal((await store.getGame('L-OLD001')).proof, game.proof);
  assert.equal((await store.getAnchor('2026-12-10')).height, null);
  await store.close();
  db = new DatabaseSync(file);
  assert.deepEqual(changesMade(db, 'life'), first, 'the same note, with the same time: nothing ran again');
  db.close();
});

test('a copy of an older office.db opens with its sign-ins and NFT requests, and is changed once', (t) => {
  const file = path.join(folder(t), 'office.db');
  const old = new DatabaseSync(file);
  // as before the book NFTs: requests without token, book or parent
  old.exec(`CREATE TABLE credentials (sub_hash TEXT PRIMARY KEY, password TEXT NOT NULL, recovery TEXT NOT NULL, created_at TEXT NOT NULL, changed_at TEXT NOT NULL);
    CREATE TABLE book_mints (edition TEXT NOT NULL, address TEXT NOT NULL, kind TEXT NOT NULL, asked_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', tx TEXT, minted_at TEXT, PRIMARY KEY (edition, address));
    INSERT INTO credentials VALUES ('${'c'.repeat(64)}', 'scrypt$16384$8$1$salt$key', 'scrypt$16384$8$1$salt$code', '2026-12-15T10:00:00.000Z', '2026-12-15T10:00:00.000Z');
    INSERT INTO book_mints (edition, address, kind, asked_at) VALUES ('2026-12', 'cosmos1h806c7khnvmjlywdrkdgk2vrayy2mmvf9rxk2r', 'reader', '2026-12-16T10:00:00.000Z');`);
  old.close();
  let office = createOffice({ dbPath: file, now: at });
  assert.deepEqual(office.credentials.get('c'.repeat(64)), { password: 'scrypt$16384$8$1$salt$key', recovery: 'scrypt$16384$8$1$salt$code' });
  office.close();
  let db = new DatabaseSync(file);
  const mint = db.prepare('SELECT * FROM book_mints').get();
  assert.deepEqual([mint.edition, mint.kind, mint.asked_at, mint.status, mint.book, mint.parent], ['2026-12', 'reader', '2026-12-16T10:00:00.000Z', 'waiting', 'dao', null]);
  assert.ok(mint.token, 'the old request got its token');
  assert.deepEqual(changesMade(db, 'office').map((c) => [c.number, c.appliedAt]), [[1, '2026-12-23T10:00:00.000Z'], [2, '2026-12-23T10:00:00.000Z'], [3, '2026-12-23T10:00:00.000Z']]);
  db.close();
  office = createOffice({ dbPath: file, now: () => new Date('2026-12-24T10:00:00.000Z') }); // the next day's start
  office.close();
  db = new DatabaseSync(file);
  assert.equal(db.prepare('SELECT token FROM book_mints').get().token, mint.token);
  assert.deepEqual(changesMade(db, 'office').map((c) => [c.number, c.appliedAt]), [[1, '2026-12-23T10:00:00.000Z'], [2, '2026-12-23T10:00:00.000Z'], [3, '2026-12-23T10:00:00.000Z']], 'not run again');
  db.close();
});

test('a restore, rehearsed: a backup copy opens as the database it was taken from, and the lost file is not needed', async (t) => {
  const dir = folder(t), file = path.join(dir, 'life.db'), backup = path.join(dir, 'life-backup.db'), officeFile = path.join(dir, 'office.db'), officeBackup = path.join(dir, 'office-backup.db');
  firstLifeDb(file);
  let store = createSqliteStore({ dbPath: file });
  await store.saveAnchor({ day: '2026-12-10', root: 'ab'.repeat(32), games: 1, chainId: 'provider', txHash: 'F'.repeat(64), height: 12, at: '2026-12-11T00:05:00.000Z' });
  const before = { game: await store.getGame('L-OLD001'), ledger: await store.ledgerDay('2026-12-10'), anchors: await store.listAnchors() };
  await store.close();
  let office = createOffice({ dbPath: officeFile, now: at });
  office.credentials.add('c'.repeat(64), 'password hash', 'recovery hash');
  office.close();
  // the copies, made while nobody writes: a whole, consistent file each (the nightly backup makes its own the same way)
  for (const [from, to] of [[file, backup], [officeFile, officeBackup]]) { const db = new DatabaseSync(from); db.exec(`VACUUM INTO '${to}'`); db.close(); }
  // the server is lost: both databases and their side files are gone
  for (const lost of [file, officeFile]) for (const end of ['', '-wal', '-shm']) rmSync(lost + end, { force: true });

  store = createSqliteStore({ dbPath: backup });
  assert.deepEqual({ game: await store.getGame('L-OLD001'), ledger: await store.ledgerDay('2026-12-10'), anchors: await store.listAnchors() }, before);
  await store.close();
  office = createOffice({ dbPath: officeBackup, now: () => new Date('2026-12-30T10:00:00.000Z') });
  assert.deepEqual(office.credentials.get('c'.repeat(64)), { password: 'password hash', recovery: 'recovery hash' });
  office.close();
  for (const [copy, part] of [[backup, 'life'], [officeBackup, 'office']]) {
    const db = new DatabaseSync(copy);
    assert.deepEqual(changesMade(db, part).map((c) => c.number), part === 'office' ? [1, 2, 3] : [1, 2], `${part}: the copy knows what it already has`);
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    db.close();
  }
});
