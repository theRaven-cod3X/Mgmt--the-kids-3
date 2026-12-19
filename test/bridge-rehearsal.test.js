import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { compareExample, exampleCards } from '../scripts/bridge-rehearsal.mjs';

const file = new URL('../bridge/example.json', import.meta.url);
const example = () => JSON.parse(readFileSync(file, 'utf8'));

test('a repeated card is caught even if every aggregate still balances', () => {
  const snapshot = example();
  const cards = exampleCards();
  assert.equal(compareExample(snapshot, cards).due, '10000000');
  const copy = structuredClone(cards);
  // B and C both represent 250,000. Reusing B in C’s place leaves every amount unchanged.
  copy[2].id = copy[1].id;
  assert.throws(() => compareExample(snapshot, copy), /once/);
  copy[2].chain = 'bnb';
  assert.throws(() => compareExample(snapshot, copy), /once/);
  assert.throws(() => compareExample(snapshot, cards.slice(1)), /Missing/);
  for (const edit of [{ chain: 'bnb' }, { state: 'outside' }, { state: 'unknown' }, { id: 'Z' }]) {
    const changed = structuredClone(cards);
    Object.assign(changed[2], edit);
    assert.throws(() => compareExample(snapshot, changed));
  }
  assert.deepEqual(cards, exampleCards());
});

test('one finalized mint moves C between states without changing the amount owed', () => {
  const snapshot = example(), cards = exampleCards();
  snapshot.routes.reverse();
  const eth = snapshot.routes.find(r => r.chain === 'ethereum');
  eth.outside = '5250000';
  eth.pendingMint = '0';
  assert.throws(() => compareExample(snapshot, cards), /Route or state/);
  cards.find(c => c.id === 'C').state = 'outside';
  const after = compareExample(snapshot, cards.reverse());
  assert.equal(after.result, 'RECONCILED');
  assert.equal(after.due, '10000000');
  assert.equal(after.pendingMint, '0');
});

test('the card lesson only accepts the corresponding four heights and cutoff', () => {
  for (const edit of [x => x.cutoff = '2026-12-19T13:00:01Z', x => x.home.height = '102',
    ...[0, 1, 2].map(i => x => x.routes[i].height = '555')]) {
    const next = example();
    edit(next);
    assert.throws(() => compareExample(next, exampleCards()), /Different snapshot/);
  }
});

test('the local exercise demonstrates both holds without changing the source or reading operator files', () => {
  const before = readFileSync(file);
  const cli = fileURLToPath(new URL('../scripts/bridge-rehearsal.mjs', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
  const result = run();
  assert.equal(result.status, 0);
  assert.match(result.stdout, /RECONCILED .*10000000 udukat due/);
  assert.match(result.stdout, /paused .*HOLD .*10000000 udukat still due/);
  assert.match(result.stdout, /short .*HOLD .*difference -1 udukat/);
  const unexpected = run('operator-file');
  assert.equal(unexpected.status, 2);
  assert.doesNotMatch(unexpected.stdout + unexpected.stderr, /operator-file/);
  assert.deepEqual(readFileSync(file), before);
});
