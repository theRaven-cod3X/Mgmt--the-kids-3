import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, lstatSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isAdultBookFile } from '../server/adult-books.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (file) => readFileSync(join(root, file), 'utf8');
const catalogue = JSON.parse(read('tools/library/published.json'));

test('library uses a dedicated storage target and denies all browser and app requests', () => {
  const config = JSON.parse(read('firebase/firebase.json'));
  assert.deepEqual(config.storage, [{ target: 'library', rules: 'storage.rules' }]);
  assert.equal(config.firestore.rules, 'firestore.rules');
  assert.equal(read('firebase/storage.rules').replace(/\s+/g, ' ').trim(),
    "rules_version = '2'; service firebase.storage { match /b/{bucket}/o { match /{object=**} { allow read, write: if false; } } }");
  for (const [file, hash] of Object.entries(catalogue)) {
    assert.match(file, /^[a-zA-Z0-9_-]+\.pdf$/);
    assert.match(hash, /^[a-f0-9]{64}$/);
  }
  assert.equal(new Set(Object.values(catalogue)).size, 204);
  for (const file of Object.keys(catalogue)) assert.equal(isAdultBookFile(file), false, file + ' is for readers of 18 and over, never an open download');
});

test('release includes no source archives, little books or private import data', () => {
  // On CI this checks the actual checkout. On the VPS it checks the extracted release.
  const walk = (path) => {
    for (const entry of readdirSync(join(root, path), { withFileTypes: true })) {
      if (['.git', 'node_modules', 'target', 'gen', 'data'].includes(entry.name)) continue;
      const file = path + entry.name;
      assert.doesNotMatch(file, /(?:^|\/)(?:PRIVATE-|0-READ-ME\.txt|library-inventory.*\.json)|\.zip$/i);
      if (/\.pdf$/i.test(file)) assert.match(file, /^public\/dao\/the-dao-book(?:-[a-f0-9]{12})?\.pdf$/);
      if (entry.isDirectory()) walk(file + '/');
    }
  };
  walk('');
});

test('the published cache has exactly the approved books and their original fingerprints',
  { skip: !process.env.PIP_DOWNLOADS && 'only during deployment or a local cache check' }, () => {
    const dir = process.env.PIP_DOWNLOADS;
    assert.deepEqual(readdirSync(dir).sort(), Object.keys(catalogue).sort());
    for (const [file, expected] of Object.entries(catalogue)) {
      const path = join(dir, file);
      assert.ok(lstatSync(path).isFile());
      assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'), expected, file);
    }
  });

const python = spawnSync('python3', ['-I', '-c', 'import sys; sys.exit(sys.version_info < (3, 9))']);
test('private library staging and Storage access checks work offline',
  { skip: python.status !== 0 && 'needs Python 3.9+' }, () => {
    for (const file of ['test_library.py', 'test_editions.py']) {
      const result = spawnSync('python3', ['-I', '-B', 'tools/library/' + file], { cwd: root, encoding: 'utf8' });
      assert.equal(result.status, 0, result.stderr);
    }
  });
