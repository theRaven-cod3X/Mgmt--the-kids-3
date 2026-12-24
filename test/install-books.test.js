import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CURRENT_BOOKS } from '../public/config.js';

const script = fileURLToPath(new URL('../deploy/install-books.sh', import.meta.url));
const python = spawnSync('python3', ['-I', '-c', 'import sys; sys.exit(sys.version_info < (3, 9))']);

// Five small stand-in books, a list of their fingerprints, and zips that are right or wrong in one way each.
const MAKE = `
import hashlib, json, sys, zipfile
books = {name + '.pdf': ('%PDF ' + name).encode() for name in
  ('Pip-and-the-Not-So-Scary-AI-EN', 'Pip-for-Cats-and-Dogs-EN', 'Two')}
adult = {'Pip-for-Grown-ups-EN.pdf': b'%PDF for grown-ups', 'The-Little-Book-of-Pip-EN.pdf': b'%PDF little'}
pins = lambda files: {n: hashlib.sha256(b).hexdigest() for n, b in files.items()}
json.dump(pins(books), open('tools/library/published.json', 'w'))
json.dump(pins(adult), open('server/adult-books.json', 'w'))
opened = books
books = {**books, **adult}
def pack(name, files):
    with zipfile.ZipFile(name, 'w') as z:
        for n, b in files.items(): z.writestr(n, b)
pack('good.zip', books)
pack('changed.zip', {**books, 'Two.pdf': b'other'})
pack('extra.zip', {**books, '../outside.pdf': b'x'})
pack('no-adult.zip', opened)
pack('missing.zip', {n: b for n, b in books.items() if n != 'Pip-for-Cats-and-Dogs-EN.pdf'})
`;

test('the book installer changes nothing unless every file is the approved one, and keeps the books from before',
  { skip: python.status !== 0 && 'needs Python 3.9+' }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'install-books-'));
    try {
      const library = join(dir, 'library');
      const live = join(library, 'published/books');
      mkdirSync(join(dir, 'tools/library'), { recursive: true });
      mkdirSync(join(dir, 'server'));
      mkdirSync(live, { recursive: true });
      writeFileSync(join(live, 'Before.pdf'), 'before');
      const readers = join(dir, 'readers');
      assert.equal(spawnSync('python3', ['-I', '-c', MAKE], { cwd: dir }).status, 0);
      const install = (/** @type {string} */ zip) => spawnSync('bash', [script, zip],
        { cwd: dir, encoding: 'utf8', env: { PATH: process.env.PATH, LIBRARY_DIR: library, BOOKS_DIR: readers } });

      assert.notEqual(install('good.zip').status, 0, 'the game has no folder for its copies yet');
      assert.deepEqual(readdirSync(live), ['Before.pdf']);
      mkdirSync(readers);
      writeFileSync(join(readers, 'pip-little.pdf'), 'earlier');
      writeFileSync(join(readers, 'pip-little.sk.pdf'), 'earlier in Slovak');
      writeFileSync(join(readers, 'pip-pets.pdf'), 'pets before');
      writeFileSync(join(readers, 'maya.pdf'), 'private');

      for (const zip of ['changed.zip', 'extra.zip', 'missing.zip', 'no-adult.zip', 'not-there.zip']) {
        assert.notEqual(install(zip).status, 0, zip);
        assert.deepEqual(readdirSync(live), ['Before.pdf'], zip);
        assert.deepEqual(readdirSync(library), ['published'], zip);
        assert.deepEqual(readdirSync(readers).sort(), ['maya.pdf', 'pip-little.pdf', 'pip-little.sk.pdf', 'pip-pets.pdf'], zip);
        assert.equal(readFileSync(join(readers, 'pip-little.pdf'), 'utf8'), 'earlier', zip);
      }

      const both = join(dir, 'server/adult-books.json'), right = readFileSync(both);
      writeFileSync(both, readFileSync(join(dir, 'tools/library/published.json')));
      assert.match(install('good.zip').stderr, /also on the open list/, 'an 18+ book is never an open one too');
      assert.deepEqual(readdirSync(live), ['Before.pdf']);
      writeFileSync(both, right);

      const good = install('good.zip');
      assert.equal(good.status, 0, good.stderr);
      assert.match(good.stdout, /Books installed: 3/);
      assert.deepEqual(readdirSync(live).sort(), ['Pip-and-the-Not-So-Scary-AI-EN.pdf', 'Pip-for-Cats-and-Dogs-EN.pdf', 'Two.pdf']);
      const kept = readdirSync(library).filter((name) => name.startsWith('books-before-'));
      assert.equal(kept.length, 1);
      assert.equal(readFileSync(join(library, kept[0], 'Before.pdf'), 'utf8'), 'before');

      assert.deepEqual(readdirSync(readers).sort(), ['adult', 'maya.pdf', 'pip-christmas.pdf', 'pip-pets.pdf']);
      assert.deepEqual(readdirSync(join(readers, 'adult')).sort(), ['Pip-for-Grown-ups-EN.pdf', 'The-Little-Book-of-Pip-EN.pdf'], 'the 18+ book is with the game, not in the downloads');
      assert.equal(statSync(join(readers, 'adult')).mode & 0o777, 0o750);
      assert.equal(statSync(join(readers, 'adult/Pip-for-Grown-ups-EN.pdf')).mode & 0o777, 0o640);
      assert.equal(readFileSync(join(readers, 'pip-pets.pdf'), 'utf8'), '%PDF Pip-for-Cats-and-Dogs-EN');
      assert.equal(readFileSync(join(readers, 'maya.pdf'), 'utf8'), 'private');
      assert.equal(statSync(join(readers, 'pip-pets.pdf')).mode & 0o777, 0o640);
      const earlier = readdirSync(library).filter((name) => name.startsWith('readers-before-'));
      assert.equal(earlier.length, 1);
      assert.deepEqual(readdirSync(join(library, earlier[0])).sort(), ['pip-little.pdf', 'pip-little.sk.pdf', 'pip-pets.pdf'], 'what the riddle opened before is out of its reach');
      assert.equal(readFileSync(join(library, earlier[0], 'pip-little.pdf'), 'utf8'), 'earlier');

      assert.equal(install('good.zip').status, 0, 'a second run replaces the 18+ folder too');
      assert.deepEqual(readdirSync(join(readers, 'adult')).sort(), ['Pip-for-Grown-ups-EN.pdf', 'The-Little-Book-of-Pip-EN.pdf']);
      assert.deepEqual(readdirSync(readers).sort(), ['adult', 'maya.pdf', 'pip-christmas.pdf', 'pip-pets.pdf']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

test('the copies for the riddle and the codes are the very editions the game accepts', () => {
  const published = JSON.parse(readFileSync(new URL('../tools/library/published.json', import.meta.url), 'utf8'));
  const copies = [...readFileSync(script, 'utf8').matchAll(/^ {2}(pip-[a-z]+):(\S+\.pdf)$/gm)];
  // Every one of Pip's books that has a published English PDF, and no other.
  const wanted = CURRENT_BOOKS.filter((b) => b.sha256 && Object.values(published).includes(b.sha256)).map((b) => b.key);
  assert.deepEqual(copies.map(([, key]) => key).sort(), wanted.sort());
  for (const [, key, file] of copies) assert.equal(published[file], CURRENT_BOOKS.find((b) => b.key === key)?.sha256, key);
});
