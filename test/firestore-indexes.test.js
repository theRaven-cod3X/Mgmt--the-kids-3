import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('Firestore keeps private account summaries out of indexes', () => {
  const config = new URL('../firebase/firebase.json', import.meta.url);
  const { firestore } = JSON.parse(readFileSync(config, 'utf8'));
  const { fieldOverrides = [] } = JSON.parse(readFileSync(new URL(firestore.indexes, config), 'utf8'));
  for (const path of ['device_summary', 'gaming_profile']) {
    assert.deepEqual(fieldOverrides.find(f => f.collectionGroup === 'accounts' && f.fieldPath === path)?.indexes, []);
  }
  for (const path of ['round', 'result']) {
    assert.deepEqual(fieldOverrides.find(f => f.collectionGroup === 'arcade' && f.fieldPath === path)?.indexes, []);
  }
  for (const path of ['game', 'seed']) {
    assert.deepEqual(fieldOverrides.find(f => f.collectionGroup === 'invites' && f.fieldPath === path)?.indexes, []);
  }
  for (const [collection, path] of [['accounts','user_id'], ['invites','recipient'], ['invites','digest'], ['invites','expiresAt']]) {
    assert.ok(!fieldOverrides.some(f => f.collectionGroup === collection && [path, '*'].includes(f.fieldPath)),
      'Keep the default single-field indexes for invitations');
  }
  for (const path of ['tag', 'rank']) {
    assert.ok(!fieldOverrides.some(f => f.collectionGroup === 'arcade' && [path, '*'].includes(f.fieldPath)),
      'Keep the default single-field indexes for arcade erasure and ranking');
  }
});

test('Firestore can find every account and game by wallet when a DAO member leaves', () => {
  // The fake store tests erasure but cannot detect missing production indexes.
  const config = new URL('../firebase/firebase.json', import.meta.url);
  const { firestore } = JSON.parse(readFileSync(config, 'utf8'));
  const { fieldOverrides = [] } = JSON.parse(readFileSync(new URL(firestore.indexes, config), 'utf8'));
  for (const collection of ['accounts', 'mosaics']) {
    const fields = fieldOverrides.filter(f => f.collectionGroup === collection);
    const override = fields.find(f => f.fieldPath === 'wallet') ?? fields.find(f => f.fieldPath === '*');
    if (!override?.indexes) continue; // Firestore's default single-field indexes support equality.
    assert.ok(override.indexes.some(i => i.queryScope === 'COLLECTION' && ['ASCENDING', 'DESCENDING'].includes(i.order)),
      `${collection}.wallet must support the equality query in forgetWallet`);
  }
});
