import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../deploy/install-books.sh', import.meta.url));
const python = spawnSync('python3', ['-I', '-c', 'import sys; sys.exit(sys.version_info < (3, 9))']);

// Three small stand-in books, a list of their fingerprints, and zips that are right or wrong in one way each.
const MAKE = `
import hashlib, json, sys, zipfile
books = {name + '.pdf': ('%PDF ' + name).encode() for name in ('One', 'Two', 'Three')}
json.dump({n: hashlib.sha256(b).hexdigest() for n, b in books.items()}, open('tools/library/published.json', 'w'))
def pack(name, files):
    with zipfile.ZipFile(name, 'w') as z:
        for n, b in files.items(): z.writestr(n, b)
pack('good.zip', books)
pack('changed.zip', {**books, 'Two.pdf': b'other'})
pack('extra.zip', {**books, '../outside.pdf': b'x'})
pack('missing.zip', {n: b for n, b in books.items() if n != 'One.pdf'})
`;

test('the book installer changes nothing unless every file is the approved one, and keeps the books from before',
  { skip: python.status !== 0 && 'needs Python 3.9+' }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'install-books-'));
    try {
      const library = join(dir, 'library');
      const live = join(library, 'published/books');
      mkdirSync(join(dir, 'tools/library'), { recursive: true });
      mkdirSync(live, { recursive: true });
      writeFileSync(join(live, 'Before.pdf'), 'before');
      assert.equal(spawnSync('python3', ['-I', '-c', MAKE], { cwd: dir }).status, 0);
      const install = (/** @type {string} */ zip) => spawnSync('bash', [script, zip],
        { cwd: dir, encoding: 'utf8', env: { PATH: process.env.PATH, LIBRARY_DIR: library } });

      for (const zip of ['changed.zip', 'extra.zip', 'missing.zip', 'not-there.zip']) {
        assert.notEqual(install(zip).status, 0, zip);
        assert.deepEqual(readdirSync(live), ['Before.pdf'], zip);
        assert.deepEqual(readdirSync(library), ['published'], zip);
      }

      const good = install('good.zip');
      assert.equal(good.status, 0, good.stderr);
      assert.match(good.stdout, /Books installed: 3/);
      assert.deepEqual(readdirSync(live).sort(), ['One.pdf', 'Three.pdf', 'Two.pdf']);
      const kept = readdirSync(library).filter((name) => name.startsWith('books-before-'));
      assert.equal(kept.length, 1);
      assert.equal(readFileSync(join(library, kept[0], 'Before.pdf'), 'utf8'), 'before');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
