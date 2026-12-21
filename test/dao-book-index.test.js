// Public reading must never silently select the first remaining historical PDF.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bookEditions } from '../public/dao-book.js';

const manifest = JSON.parse(readFileSync(new URL('../public/dao/editions.json', import.meta.url), 'utf8'));
const [current, previous] = manifest.editions;

test('the game and shelf can present the whole published DAO book history in order', () => {
  const snapshot = structuredClone(manifest);
  const rows = bookEditions(snapshot);
  assert.deepEqual(rows, manifest.editions);
  assert.equal(rows[0].edition, manifest.latest);
  assert.deepEqual(snapshot, manifest);
});

test('missing, displaced and ambiguous current editions leave the permanent link in use', () => {
  for (const list of [null, false, {}, [], { editions: [current] }, { latest: manifest.latest, editions: [] },
    { latest: manifest.latest, editions: [previous] }, { latest: manifest.latest, editions: [previous, current] },
    { ...manifest, editions: [current, current] }, { ...manifest, editions: [current, null] },
    { ...manifest, editions: [current, { ...previous, date: '2099-12-31' }] }]) {
    assert.deepEqual(bookEditions(list), []);
  }
});

test('edition number, download name and displayed facts must agree', () => {
  for (const changes of [{ edition: 'draft' }, { file: previous.file }, { file: 'the-dao-book.pdf' },
    { date: '2027-02-29' }, { date: null }, { date: '2026-1-2' }, { pages: 0 }, { pages: 1.5 },
    { pages: '24' }, { changes: '  ' }, { changes: false }]) {
    const row = { ...current, ...changes };
    assert.deepEqual(bookEditions({ latest: row.edition, editions: [row] }), []);
  }
});
