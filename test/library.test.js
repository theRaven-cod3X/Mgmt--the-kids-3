import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, lstatSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
  assert.equal(new Set(Object.values(catalogue)).size, 33);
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
    const result = spawnSync('python3', ['-I', 'tools/library/test_library.py'], { cwd: root, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  });
