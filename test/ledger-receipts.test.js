import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { merkleRoot, verifyMerklePath } from '../server/dao.js';

const day = '2026-12-11';
const entries = [{ id: 'L-AAAAAA', proof: 'a'.repeat(64) }, { id: 'L-BBBBBB', proof: 'b'.repeat(64) }];
const root = merkleRoot(entries.map(row => row.proof));
const anchor = { day, root, games: entries.length, chainId: 'test-1', txHash: 'A'.repeat(64), height: 7 };
const entry = { ...entries[0], day };

async function fixture(t) {
  const store = createSqliteStore({ dbPath: ':memory:' });
  const result = { entries, entry, anchor };
  store.ledgerDay = async () => result.entries;
  store.ledgerEntry = async () => result.entry;
  store.getAnchor = async () => result.anchor;
  const server = createServer({ store, now: () => new Date('2026-12-12T12:00Z'), pipWriter: null, pipChat: null });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  result.get = path => fetch('http://127.0.0.1:' + server.address().port + '/api/ledger/' + path);
  return result;
}

test('return receipts only for the exact entry and verified ledger path', async t => {
  const f = await fixture(t);
  const proof = () => f.get('proof/' + entry.id);
  const ok = await (await proof()).json();
  assert.ok(verifyMerklePath(entry.proof, ok.path, root));
  assert.equal(ok.anchor.txHash, anchor.txHash);
  for (const change of [{ id: entries[1].id }, { day: '2026-02-31' }, { proof: entries[1].proof }]) {
    f.entry = { ...entry, ...change };
    const res = await proof();
    assert.equal(res.status, 503);
    assert.deepEqual(Object.keys(await res.json()), ['error']);
  }
  f.entry = entry;
  for (const rows of [[entries[1]], entries.concat(entries[0]), [{ ...entry, proof: 'bad' }]]) {
    f.entries = rows;
    assert.equal((await proof()).status, 503);
  }
  f.entries = entries;
  assert.equal((await proof()).status, 200);
});

test('withhold wrong-day, stale, open-day or malformed chain references', async t => {
  const f = await fixture(t);
  assert.equal((await f.get('2026-02-31')).status, 404);
  for (const change of [{ day: '2026-12-10' }, { games: 3 }, { root: '0'.repeat(64) }, { txHash: 'bad' }, { height: -2 }]) {
    f.anchor = { ...anchor, ...change };
    assert.equal((await f.get(day)).status, 503);
    assert.equal((await f.get('proof/' + entry.id)).status, 503);
  }
  f.anchor = { ...anchor, day: '2026-12-12' };
  assert.equal((await f.get(f.anchor.day)).status, 503);
  f.anchor = null;
  assert.equal((await (await f.get(day)).json()).anchor, null);
});
