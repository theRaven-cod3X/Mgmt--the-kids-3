// Reports: the DSA's notice and action (Art. 16). Anyone can report a world in the gallery or a nickname shown to
// others; three different people hide it until the owner has looked; the owner keeps or removes it, and the decision
// is written down. No network address is ever stored. Both stores keep reports the same way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { createFirestoreStore } from '../server/storage/firestore.js';
import { createFirestoreClient } from '../server/firestore-rest.js';
import { memoryFirestore, startFakeFirestore } from './support/fake-firestore.js';
import { SHAPES, api } from '../public/api.js';
import { REPORT_REASONS, REPORT_NOTE_MAX, REPORTS_TO_HIDE, cleanWords, nameKey } from '../public/reports.js';

const TOKEN = 'owner-token-0123456789abcdef';
const block = '11000000' + '11000000' + '0'.repeat(48); // a 2 x 2 block
let clock = new Date('2026-12-26T10:00:00.000Z');

async function start(options = {}) {
  const store = createSqliteStore({ dbPath: ':memory:' });
  const server = createServer({ store, pipWriter: null, adminToken: TOKEN, trustProxy: true, now: () => clock, ...options });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://localhost:${server.address().port}/api`;
  const from = (ip) => ({ 'x-forwarded-for': ip });
  const json = async (res) => ({ status: res.status, body: res.status === 204 ? null : await res.json() });
  return {
    store, server, base,
    close: () => new Promise((resolve) => server.close(resolve)),
    share: async (extra = {}) => (await fetch(base + '/mosaics', { method: 'POST', body: JSON.stringify({ small: block, big: '0'.repeat(256), guess: 'dies', tag: 'a'.repeat(16), ...extra }) })).json(),
    report: async (body, ip = '203.0.113.5') => json(await fetch(base + '/reports', { method: 'POST', headers: from(ip), body: JSON.stringify({ reason: 'hateful', goodFaith: true, ...body }) })),
    get: async (p, headers = {}) => json(await fetch(base + p, { headers })),
    decide: async (body, token = TOKEN) => json(await fetch(base + '/reports/decisions', { method: 'POST', headers: { 'x-admin-token': token }, body: JSON.stringify(body) })),
  };
}
const approved = async (base, name) => (await (await fetch(base + '/nickname/check', { method: 'POST', body: JSON.stringify({ name }) })).json()).token;

test('a report must say what, why, at most 300 characters, and in good faith', async () => {
  const s = await start();
  try {
    const world = await s.share();
    for (const bad of [{ kind: 'world', id: world.id, reason: 'boring' }, { kind: 'planet', id: world.id }, { kind: 'world', id: world.id, note: 'x'.repeat(REPORT_NOTE_MAX + 1) },
      { kind: 'world', id: world.id, note: 42 }, { kind: 'world', id: world.id, goodFaith: 'yes' }, { kind: 'world', id: world.id, goodFaith: undefined }]) {
      assert.equal((await s.report(bad)).status, 400, JSON.stringify(bad).slice(0, 80));
    }
    assert.equal((await fetch(s.base + '/reports', { method: 'POST', body: '{nope' })).status, 400);
    // only what the game shows to others can be reported
    assert.equal((await s.report({ kind: 'world', id: 'L-NOPE22' })).status, 404);
    assert.equal((await s.report({ kind: 'world', id: '../accounts' })).status, 404);
    assert.equal((await s.report({ kind: 'name', id: world.id })).status, 404, 'this game shows no nickname');
    assert.equal((await s.report({ kind: 'name', handle: 'Nobody_0_000000' })).status, 404);
    // 300 characters of one's own words are fine, and are kept cleaned
    const ok = await s.report({ kind: 'world', id: world.id, reason: 'other', note: `  It says‮something\u0000 bad.  ${'.'.repeat(270)}` });
    assert.equal(ok.status, 201);
    assert.equal(SHAPES.report(ok.body), true, JSON.stringify(ok.body));
    assert.match(ok.body.ref, /^R-[A-Z2-9]{8}$/);
    assert.deepEqual([ok.body.status, ok.body.decidedAt], ['open', null]);
    const kept = await s.store.getReport(ok.body.ref);
    assert.equal(kept.note.startsWith('It says something bad.'), true, kept.note);
    assert.equal(kept.reason, 'other');
  } finally { await s.close(); }
});

test('three different people hide a world; one person reporting three times does not', async () => {
  const s = await start();
  try {
    const world = await s.share(), other = await s.share();
    const first = await s.report({ kind: 'world', id: world.id });
    const again = await s.report({ kind: 'world', id: world.id, reason: 'spam' });
    assert.equal(first.status, 201);
    assert.equal(again.status, 200, 'the same person, the same world, the same day: the same receipt');
    assert.equal(again.body.ref, first.body.ref);
    await s.report({ kind: 'world', id: world.id }, '198.51.100.7');
    let gallery = (await s.get('/mosaics')).body.mosaics.map((m) => m.id);
    assert.ok(gallery.includes(world.id), 'two reporters: still shown');
    // an IPv6 visitor counts once for the whole /64 network
    await s.report({ kind: 'world', id: world.id }, '2001:db8:1:2::5');
    await s.report({ kind: 'world', id: world.id }, '2001:db8:1:2::77');
    gallery = (await s.get('/mosaics')).body.mosaics.map((m) => m.id);
    assert.deepEqual(gallery, [other.id], 'the third reporter hides it from the gallery');
    const one = await s.get('/mosaics/' + world.id);
    assert.equal(one.status, 451);
    assert.match(one.body.error, /hidden while reports/);
    assert.equal((await s.get('/mosaics/' + world.id, { 'x-admin-token': TOKEN })).status, 200, 'the owner can still look at it');
    assert.equal((await fetch(s.base + '/mosaics', { method: 'POST', body: JSON.stringify({ parent: world.id, small: '1'.repeat(256), big: '0'.repeat(1024), guess: 'lives' }) })).status, 404, 'a hidden world does not grow');
    // the maker can still erase it
    assert.equal((await fetch(`${s.base}/mosaics/${world.id}`, { method: 'DELETE', headers: { 'x-delete-token': world.deleteToken } })).status, 204);
  } finally { await s.close(); }
});

test('no network address is kept, and a reporter’s code changes every day', async () => {
  clock = new Date('2026-12-26T10:00:00.000Z');
  const s = await start();
  try {
    const world = await s.share();
    const a = await s.report({ kind: 'world', id: world.id }, '203.0.113.99');
    clock = new Date('2026-12-27T10:00:00.000Z');
    const b = await s.report({ kind: 'world', id: world.id }, '203.0.113.99');
    assert.equal(b.status, 201, 'the next day, the same address makes a new report');
    assert.notEqual(a.body.ref, b.body.ref);
    const rows = await s.store.itemReports('world', world.id);
    assert.equal(rows.length, 2);
    assert.notEqual(rows[0].reporter, rows[1].reporter, 'the codes of one sender on two days do not match');
    for (const r of rows) assert.match(r.reporter, /^[0-9a-f]{64}$/);
    assert.doesNotMatch(JSON.stringify(rows), /203\.0\.113/);
    assert.deepEqual(rows.map((r) => r.day), ['2026-12-26', '2026-12-27']);
  } finally { clock = new Date('2026-12-26T10:00:00.000Z'); await s.close(); }
});

test('a nickname is reported where it is shown: with a game in the gallery, or on the leaderboard', async () => {
  const s = await start();
  try {
    const nameToken = await approved(s.base, 'Moon Badger');
    const world = await s.share({ public: true, name: 'Moon Badger', nameToken, userId: undefined });
    assert.equal(world.name, 'Moon Badger');
    const board = (await s.get('/leaderboard')).body.players;
    assert.deepEqual(board.map((p) => [p.handle, p.named]), [['Moon Badger', true]]);
    assert.equal((await s.report({ kind: 'name', id: world.id, reason: 'personal-data' })).status, 201);
    assert.equal((await s.report({ kind: 'name', handle: 'Moon Badger' }, '198.51.100.7')).status, 201);
    assert.equal((await s.report({ kind: 'name', handle: 'Moon Badger' }, '192.0.2.1')).status, 201);
    // hidden everywhere it was shown, the world itself stays
    const game = (await s.get('/mosaics/' + world.id)).body;
    assert.equal(game.name, null);
    const row = (await s.get('/leaderboard')).body.players[0];
    assert.equal(row.named, false);
    assert.notEqual(row.handle, 'Moon Badger');
    assert.equal((await s.get('/mosaics')).body.mosaics[0].name, null);
    // and while it is hidden, the nickname check does not approve it again (written differently or not)
    for (const name of ['Moon Badger', 'moon  badger']) {
      const check = (await (await fetch(s.base + '/nickname/check', { method: 'POST', body: JSON.stringify({ name }) })).json());
      assert.equal(check.ok, false, name);
      assert.equal(check.reason, 'reported');
      assert.equal(SHAPES.nickname(check), true);
    }
    assert.equal(nameKey(' Moon   BADGER '), 'moon badger');
  } finally { await s.close(); }
});

test('the owner reviews: a list by item without the reporters’ codes, and a decision that is written down', async () => {
  const s = await start();
  try {
    const world = await s.share();
    const refs = [];
    for (const ip of ['203.0.113.1', '203.0.113.2', '203.0.113.3']) refs.push((await s.report({ kind: 'world', id: world.id, reason: 'sexual', note: 'not for here' }, ip)).body.ref);
    assert.equal((await s.get('/reports')).status, 403);
    assert.equal((await s.get('/reports', { 'x-admin-token': 'wrong' })).status, 403);
    assert.equal((await s.decide({ kind: 'world', target: world.id, decision: 'keep' }, 'wrong')).status, 403);
    const list = await s.get('/reports', { 'x-admin-token': TOKEN });
    assert.equal(list.status, 200);
    assert.equal(list.body.items.length, 1);
    const item = list.body.items[0];
    assert.deepEqual([item.kind, item.target, item.state, item.reporters, item.reports.length], ['world', world.id, 'hidden', REPORTS_TO_HIDE, 3]);
    assert.deepEqual(item.reports.map((r) => r.reason), ['sexual', 'sexual', 'sexual']);
    assert.doesNotMatch(JSON.stringify(list.body), /[0-9a-f]{64}|reporter"|203\.0\.113/, 'no reporter codes and no addresses in the list');
    // bad decisions are refused
    for (const bad of [{ kind: 'world', target: world.id, decision: 'maybe' }, { kind: 'world', target: 'nope', decision: 'keep' }, { kind: 'world', target: world.id, decision: 'keep', statement: 'x'.repeat(501) }]) {
      assert.equal((await s.decide(bad)).status, 400, JSON.stringify(bad).slice(0, 60));
    }
    // keep: shown again, every open report closed with the decision, which its sender can see by number
    const kept = await s.decide({ kind: 'world', target: world.id, decision: 'keep', statement: 'A drawing of a cat. Nothing against the rules.' });
    assert.deepEqual([kept.status, kept.body.state, kept.body.reports], [200, 'kept', 3]);
    assert.ok((await s.get('/mosaics')).body.mosaics.some((m) => m.id === world.id));
    const status = await s.get('/reports/' + refs[0]);
    assert.deepEqual([status.status, status.body.status, status.body.decidedAt], [200, 'kept', kept.body.decidedAt]);
    assert.equal(SHAPES.report(status.body), true);
    assert.equal((await s.get('/reports/R-AAAAAAAA')).status, 404);
    assert.equal((await s.get('/reports/whatever')).status, 404);
    const record = (await s.get('/reports?status=kept', { 'x-admin-token': TOKEN })).body.items[0];
    assert.deepEqual([record.state, record.statement, record.reports.every((r) => r.decidedAt === kept.body.decidedAt)], ['kept', 'A drawing of a cat. Nothing against the rules.', true]);
    // after a keep, reports count again from the decision on
    for (const ip of ['192.0.2.10', '192.0.2.11']) await s.report({ kind: 'world', id: world.id }, ip);
    assert.ok((await s.get('/mosaics')).body.mosaics.some((m) => m.id === world.id), 'two new reports do not hide it');
    await s.report({ kind: 'world', id: world.id }, '192.0.2.12');
    assert.ok(!(await s.get('/mosaics')).body.mosaics.some((m) => m.id === world.id), 'three new ones do');
    // remove: hidden for good, said so, and the decision outlives a restart of the server
    const removed = await s.decide({ kind: 'world', target: world.id, decision: 'remove', statement: 'Breaks the rules.' });
    assert.equal(removed.body.state, 'removed');
    assert.match((await s.get('/mosaics/' + world.id)).body.error, /removed after reports/);
    const again = createServer({ store: { ...s.store, close: async () => {} }, pipWriter: null }); // the same storage, read afresh
    await new Promise((resolve) => again.listen(0, resolve));
    try {
      const res = await fetch(`http://localhost:${again.address().port}/api/mosaics/${world.id}`);
      assert.equal(res.status, 451);
    } finally { await new Promise((resolve) => again.close(resolve)); }
    assert.equal((await s.get('/reports?status=nonsense', { 'x-admin-token': TOKEN })).status, 400);
  } finally { await s.close(); }
});

test('reports have a daily allowance per visitor and for the whole server', async () => {
  const s = await start({ reportVisitorCap: 2, reportDailyCap: 3 });
  try {
    const worlds = [await s.share(), await s.share(), await s.share(), await s.share()];
    assert.equal((await s.report({ kind: 'world', id: worlds[0].id }, '203.0.113.1')).status, 201);
    assert.equal((await s.report({ kind: 'world', id: worlds[1].id }, '203.0.113.1')).status, 201);
    const third = await s.report({ kind: 'world', id: worlds[2].id }, '203.0.113.1');
    assert.equal(third.status, 429);
    assert.match(third.body.error, /privacy@gameoflife\.digital/);
    assert.equal((await s.report({ kind: 'world', id: worlds[2].id }, '203.0.113.2')).status, 201);
    assert.equal((await s.report({ kind: 'world', id: worlds[3].id }, '203.0.113.3')).status, 429, 'the server’s own allowance for the day is used up');
  } finally { await s.close(); }
});

test('the browser checks a receipt, and the game’s own api sends and asks about a report', async () => {
  const good = { ref: 'R-ABCD2345', status: 'open', receivedAt: '2026-12-26T10:00:00.000Z', decidedAt: null };
  assert.equal(SHAPES.report(good), true);
  for (const bad of [{ ...good, ref: 'R-abcd2345' }, { ...good, ref: 'R-ABCD234' }, { ...good, status: 'deleted' }, { ...good, decidedAt: '2026-12-27T10:00:00.000Z' },
    { ...good, status: 'kept' }, { ...good, receivedAt: 'yesterday' }, null, 'R-ABCD2345']) assert.equal(SHAPES.report(bad), false, JSON.stringify(bad));
  const s = await start();
  const realFetch = globalThis.fetch;
  globalThis.fetch = (url, init) => realFetch(String(url).startsWith('http') ? url : s.base + String(url).replace(/^\/api/, ''), init);
  try {
    const world = await api.saveGame({ small: block, big: '0'.repeat(256), guess: 'lives', tag: 'b'.repeat(16) });
    const receipt = await api.report({ kind: 'world', id: world.id, reason: REPORT_REASONS[0], note: 'Looks like a threat.', goodFaith: true });
    assert.equal(receipt.status, 'open');
    assert.deepEqual(await api.reportStatus(receipt.ref), receipt);
    await assert.rejects(api.report({ kind: 'world', id: world.id, reason: 'nope', goodFaith: true }), (error) => error.status === 400);
    globalThis.fetch = async () => new Response(JSON.stringify({ ...receipt, ref: '<img src=x>' }), { status: 200 });
    await assert.rejects(api.reportStatus(receipt.ref), (error) => error.status === 502);
  } finally { globalThis.fetch = realFetch; await s.close(); }
});

test('cleanWords: control and direction characters go, the length is checked, not cut', () => {
  assert.equal(cleanWords(undefined), '');
  assert.equal(cleanWords(''), '');
  assert.equal(cleanWords('  a\n\tb  '), 'a b');
  assert.equal(cleanWords('x‮y⁦z'), 'x y z');
  assert.equal(cleanWords('👍🏽'.repeat(150)), '👍🏽'.repeat(150), 'emoji count as the characters they are');
  assert.equal(cleanWords('x'.repeat(301)), null);
  assert.equal(cleanWords({ text: 'hi' }), null);
  assert.equal(cleanWords('x'.repeat(501), 500), null);
});

// ---------- both stores ----------
async function reportScenario(store) {
  const r = (id, extra = {}) => ({ id, kind: 'world', target: 'L-AAAAAA', reason: 'spam', note: null, reporter: id.toLowerCase().padEnd(64, '0'), day: '2026-12-26',
    createdAt: `2026-12-26T10:0${id.at(-1)}:00.000Z`, status: 'open', decidedAt: null, ...extra });
  await store.saveReport(r('R-AAAAAAA1'));
  await store.saveReport(r('R-AAAAAAA2', { note: 'words' }));
  await store.saveReport(r('R-AAAAAAA3', { kind: 'name', target: 'Moon Badger' }));
  await assert.rejects(store.saveReport(r('R-AAAAAAA1')), 'a receipt number is never used twice');
  assert.deepEqual(await store.getReport('R-AAAAAAA2'), r('R-AAAAAAA2', { note: 'words' }));
  assert.equal(await store.getReport('R-NOPENOPE'), null);
  assert.deepEqual((await store.itemReports('world', 'L-AAAAAA')).map((x) => x.id), ['R-AAAAAAA1', 'R-AAAAAAA2']);
  assert.deepEqual((await store.listReports({ status: 'open' })).map((x) => x.id), ['R-AAAAAAA3', 'R-AAAAAAA2', 'R-AAAAAAA1']);
  assert.deepEqual((await store.listReports({ status: 'open', limit: 1 })).map((x) => x.id), ['R-AAAAAAA3']);
  assert.equal(await store.decideReports('world', 'L-AAAAAA', 'removed', '2026-12-27T09:00:00.000Z'), 2);
  assert.equal(await store.decideReports('world', 'L-AAAAAA', 'kept', '2026-12-27T09:00:00.000Z'), 0, 'only open reports are decided');
  assert.deepEqual((await store.itemReports('world', 'L-AAAAAA', 'removed')).map((x) => [x.id, x.decidedAt]), [['R-AAAAAAA1', '2026-12-27T09:00:00.000Z'], ['R-AAAAAAA2', '2026-12-27T09:00:00.000Z']]);
  assert.deepEqual((await store.listReports({ status: 'open' })).map((x) => x.id), ['R-AAAAAAA3']);
  await store.saveModeration({ kind: 'world', target: 'L-AAAAAA', state: 'hidden', since: '2026-12-26T10:02:00.000Z', statement: null });
  await store.saveModeration({ kind: 'name', target: 'Moon Badger', state: 'hidden', since: '2026-12-26T10:03:00.000Z', statement: null });
  await store.saveModeration({ kind: 'world', target: 'L-AAAAAA', state: 'removed', since: '2026-12-27T09:00:00.000Z', statement: 'Spam.' });
  assert.deepEqual(await store.listModeration(), [
    { kind: 'name', target: 'Moon Badger', state: 'hidden', since: '2026-12-26T10:03:00.000Z', statement: null },
    { kind: 'world', target: 'L-AAAAAA', state: 'removed', since: '2026-12-27T09:00:00.000Z', statement: 'Spam.' }]);
  // six months after a decision the report goes; the open one and the decision stay
  assert.equal(await store.pruneReports('2026-12-27T08:00:00.000Z'), 0);
  assert.equal(await store.pruneReports('2027-06-26T09:00:00.000Z'), 2);
  assert.deepEqual((await store.listReports({ status: 'removed' })).length, 0);
  assert.equal((await store.listReports({ status: 'open' })).length, 1);
  assert.equal((await store.listModeration()).length, 2);
}

test('reports in the SQLite store', async () => { const store = createSqliteStore({ dbPath: ':memory:' }); await reportScenario(store); await store.close(); });
test('reports in the Firestore store', async () => { await reportScenario(createFirestoreStore({ client: memoryFirestore() })); });
test('reports in the Firestore store, over the REST API', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const memory = memoryFirestore();
  const fake = await startFakeFirestore(memory, { projectId: 'demo', publicKey: publicKey.export({ type: 'spki', format: 'pem' }) });
  const credentials = { client_email: 'game@demo.iam.gserviceaccount.com', private_key: /** @type {string} */ (privateKey.export({ type: 'pkcs8', format: 'pem' })), token_uri: `${fake.url}/token`, project_id: 'demo' };
  try {
    await reportScenario(createFirestoreStore({ client: createFirestoreClient({ projectId: 'demo', credentials, baseUrl: `${fake.url}/v1` }) }));
    // a nickname of any letters becomes a plain document name
    assert.ok([...memory.docs.keys()].some((k) => /^moderation\/name-[0-9a-f]{40}$/.test(k)));
    assert.equal(fake.seen.requests.some((r) => /203\.0\.113/.test(r.body)), false);
  } finally { await fake.close(); }
});

test('an older SQLite database gets the report tables when it is opened', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'vn-reports-'));
  const file = path.join(dir, 'life.db');
  try {
    const old = new DatabaseSync(file); // the very first version: one table
    old.exec('CREATE TABLE mosaics (id TEXT PRIMARY KEY, small TEXT NOT NULL, big TEXT NOT NULL, guess TEXT NOT NULL, alive INTEGER NOT NULL, right INTEGER NOT NULL, generations INTEGER NOT NULL, levels TEXT NOT NULL, age_group TEXT, gender TEXT, country TEXT, wallet TEXT, delete_hash TEXT NOT NULL, created_at TEXT NOT NULL)');
    old.close();
    const store = createSqliteStore({ dbPath: file });
    await reportScenario(store);
    await store.close();
    const tables = new DatabaseSync(file).prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((t) => t.name);
    assert.ok(tables.includes('reports') && tables.includes('moderation'), tables.join());
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
