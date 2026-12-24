import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  realpathSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PIP_PUZZLE, readerAnswer } from '../server/book-shelf.js';
import { loadBookPasses, newPass, passHash } from '../server/book-nfts.js';

const cli = fileURLToPath(new URL('../scripts/book-invites.mjs', import.meta.url));
const titles = ['maya', 'maya-2', 'tayo', 'pip-christmas'];
const readers = ['maya', 'maya-2', 'tayo'];
const posix = { skip: !process.geteuid && 'The offline tool requires POSIX file permissions.' };
const code = /^[0-9A-HJKMNP-TV-Z]{5}(-[0-9A-HJKMNP-TV-Z]{5}){3}$/;

function fixture(t) {
  const parent = mkdtempSync(join(realpathSync(tmpdir()), 'invites-'));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const out = join(parent, 'batch'), installed = join(parent, 'installed');
  const previous = passHash(newPass()) + ' 1 tayo';
  writeFileSync(installed, previous, { mode: 0o600 });
  function run(args, script = cli) {
    // Use only disposable data and an empty PATH even on a developer machine.
    const { status, stdout, stderr } = spawnSync(process.execPath, ['--no-warnings', script, ...args], {
      env: { PATH: '', BOOK_PASSES_FILE: installed }, cwd: parent, encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const output = stdout + stderr;
    // Keep comparisons boolean so failures cannot dump invitation material.
    assert.ok(!/[0-9a-f]{64}|[0-9a-z]{5}(?:-[0-9a-z]{5}){3}/i.test(output), 'Private output');
    assert.ok(!output.includes(PIP_PUZZLE) && !output.includes(parent) && !output.includes('private-marker'), 'Operator input in output');
    if (args.includes('--reader-quiz') && status === 0) {
      assert.ok(readers.every(book => !output.includes(readerAnswer(book))), 'Quiz answer in output');
    }
    assert.ok(readFileSync(installed, 'utf8') === previous, 'The installed file changed');
    return status;
  }
  return { parent, out, run, previous };
}

test('book invitations use private, exclusive files and load with the existing pass reader', posix, t => {
  const { parent, out, run, previous } = fixture(t);
  const args = ['--books', titles.join(','), '--count', '2', '--out', out];
  assert.equal(run(args), 0);
  assert.equal(lstatSync(out).mode & 0o777, 0o700);
  assert.deepEqual(readdirSync(out).sort(), ['book_passes.append', 'invitations.tsv']);
  const plain = join(out, 'invitations.tsv'), hashes = join(out, 'book_passes.append');
  for (const file of [plain, hashes]) {
    const stat = lstatSync(file);
    assert.ok(stat.isFile() && stat.uid === process.geteuid());
    assert.equal(stat.mode & 0o777, 0o600);
  }
  const lines = readFileSync(plain, 'utf8'), appendix = readFileSync(hashes, 'utf8');
  const rows = lines.trimEnd().split('\n'), entries = appendix.trim().split('\n');
  assert.equal(rows.length, 8);
  assert.equal(entries.length, 8);
  const combined = join(parent, 'combined');
  writeFileSync(combined, previous + appendix, { mode: 0o600 });
  const passes = loadBookPasses(combined);
  assert.equal(passes.size, 9);
  assert.ok(!passes.has(passHash(PIP_PUZZLE)));
  assert.ok(readers.every(book => !passes.has(passHash(readerAnswer(book)))));
  for (const [i, row] of rows.entries()) {
    const [book, secret, ...rest] = row.split('\t');
    assert.ok(book === titles[Math.floor(i / 2)] && code.test(secret) && !rest.length);
    const digest = passHash(secret);
    assert.ok(entries[i] === digest + ' 1 ' + book);
    const pass = passes.get(digest);
    assert.ok(pass?.uses === 1 && pass.book === book);
  }
  assert.equal(run(args), 1);
  assert.ok(lines === readFileSync(plain, 'utf8') && appendix === readFileSync(hashes, 'utf8'));
});

test('one title defaults to one new invitation and no printed codes', posix, t => {
  const { out, run } = fixture(t);
  assert.equal(run(['--help']), 0);
  assert.equal(existsSync(out), false);
  assert.equal(run(['--books', 'tayo', '--out', out]), 0);
  const passes = loadBookPasses(join(out, 'book_passes.append'));
  assert.equal(passes.size, 1);
  const [book, secret] = readFileSync(join(out, 'invitations.tsv'), 'utf8').trimEnd().split('\t');
  assert.ok(book === 'tayo' && code.test(secret) && passes.get(passHash(secret))?.book === book);
});

test('the optional public puzzle adds one bounded entry for pip-christmas without entering the private list', posix, t => {
  const { out, run } = fixture(t);
  const scope = ['--books', 'tayo,pip-christmas', '--out', out];
  for (const flags of [['--pip-puzzle', '0'], ['--pip-puzzle', '1001'], ['--pip-puzzle', '1', '--pip-puzzle', '2']]) {
    assert.equal(run([...scope, ...flags]), 2);
    assert.equal(existsSync(out), false);
  }
  assert.equal(run(['--books', 'tayo', '--out', out, '--pip-puzzle', '1']), 2);
  assert.equal(run([...scope, '--pip-puzzle', '1000']), 0);
  const list = readFileSync(join(out, 'invitations.tsv'), 'utf8');
  assert.equal(list.trimEnd().split('\n').length, 2);
  assert.ok(!list.includes(PIP_PUZZLE));
  const file = join(out, 'book_passes.append');
  const passes = loadBookPasses(file);
  const publicPass = passes.get(passHash(PIP_PUZZLE));
  assert.equal(passes.size, 3);
  assert.ok(publicPass?.book === 'pip-christmas' && publicPass.uses === 1000);
  const entries = readFileSync(file, 'utf8');
  assert.equal(entries.trim().split('\n').length, 3);
  assert.ok(!entries.includes(PIP_PUZZLE));
});

test('reader quizzes need a selected reader title and a single bounded count', posix, t => {
  const { out, run } = fixture(t);
  for (const flags of [
    ['--books', 'pip-christmas', '--pip-puzzle', '1', '--reader-quiz', '1'],
    ['--books', 'maya', '--reader-quiz', '1', '--reader-quiz', '1'],
    ['--books', 'maya,maya', '--reader-quiz', '1'],
    ...['', '0', '-1', '1.5', '1001', '1e2'].map(n => ['--books', 'maya-2', '--reader-quiz', n]),
  ]) {
    assert.equal(run([...flags, '--out', out]), 2);
    assert.equal(existsSync(out), false);
  }
});

test('reader hashes are scoped to selected titles, independently of Pip and private invitations', posix, t => {
  const { out, run } = fixture(t);
  const selected = ['tayo', 'pip-christmas', 'maya-2'];
  assert.equal(run(['--books', selected.join(','), '--count', '2', '--reader-quiz', '1000', '--out', out]), 0);
  const file = join(out, 'book_passes.append');
  const passes = loadBookPasses(file);
  assert.equal(passes.size, 8);
  assert.ok(!passes.has(passHash(PIP_PUZZLE)) && !passes.has(passHash(readerAnswer('maya'))));
  for (const book of ['tayo', 'maya-2']) {
    const pass = passes.get(passHash(readerAnswer(book)));
    assert.ok(pass?.book === book && pass.uses === 1000);
  }
  const rows = readFileSync(join(out, 'invitations.tsv'), 'utf8').trimEnd().split('\n');
  assert.equal(rows.length, 6);
  for (const [i, row] of rows.entries()) {
    const [book, secret, ...rest] = row.split('\t');
    const pass = passes.get(passHash(secret));
    assert.ok(!rest.length && code.test(secret) && book === selected[Math.floor(i / 2)]);
    assert.ok(pass?.book === book && pass.uses === 1);
  }
  assert.ok(readFileSync(file, 'utf8').trim().split('\n').every(line => /^[a-f0-9]{64} (1|1000) [a-z0-9-]+$/.test(line)));
});

test('one quiz entry per reader and an independent Pip limit can coexist in one batch', posix, t => {
  const { out, run } = fixture(t);
  assert.equal(run(['--books', titles.join(','), '--reader-quiz', '1', '--pip-puzzle', '7', '--out', out]), 0);
  const passes = loadBookPasses(join(out, 'book_passes.append'));
  assert.equal(passes.size, 8);
  for (const book of readers) {
    const pass = passes.get(passHash(readerAnswer(book)));
    assert.ok(pass?.book === book && pass.uses === 1);
  }
  const pip = passes.get(passHash(PIP_PUZZLE));
  assert.ok(pip?.book === 'pip-christmas' && pip.uses === 7);
});

test('empty, duplicate, unknown or unbounded choices never create a batch', posix, t => {
  const { out, run } = fixture(t);
  for (const args of [
    [], ['--books', 'tayo,'], ['--books', 'tayo,tayo'], ['--books', 'dao'], ['--books', 'tayo,private-marker'],
    ['--books', 'tayo', '--books', 'tayo'], ['--books', 'tayo', '--uses', '0'], ['--books', 'tayo', '--own'],
    ...['0', '-1', '1.5', '1e2', '1001'].map(n => ['--books', 'tayo', '--count', n]),
  ]) {
    assert.equal(run([...args, '--out', out]), 2);
    assert.equal(existsSync(out), false);
  }
});

test('output rejects traversal, symbolic links, shared parents and Git trees', posix, t => {
  const { parent, out, run } = fixture(t);
  const existing = join(parent, 'existing'), shared = join(parent, 'shared');
  mkdirSync(existing);
  mkdirSync(shared);
  chmodSync(shared, 0o777);
  const checkout = join(parent, 'checkout');
  mkdirSync(checkout);
  writeFileSync(join(checkout, '.git'), 'gitdir: elsewhere');
  const alias = join(parent, 'alias'), dangling = join(parent, 'dangling');
  symlinkSync(parent, alias);
  symlinkSync(out, dangling);
  for (const dest of ['relative', existing, dangling, join(alias, 'batch'), existing + '/../batch',
    join(shared, 'batch'), join(checkout, 'batch'), join(parent, 'missing', 'batch')]) {
    assert.equal(run(['--books', 'tayo', '--out', dest]), 1);
    assert.equal(existsSync(out), false);
  }
  assert.ok(lstatSync(dangling).isSymbolicLink());
  assert.deepEqual(readdirSync(shared), []);
  assert.deepEqual(readdirSync(checkout), ['.git']);
});

test('a release with no Git metadata also rejects output inside the game', posix, t => {
  const { parent, run } = fixture(t);
  const release = join(parent, 'release'), script = join(release, 'scripts', 'book-invites.mjs');
  mkdirSync(join(release, 'scripts'), { recursive: true });
  copyFileSync(cli, script);
  for (const dir of ['public', 'server']) symlinkSync(fileURLToPath(new URL('../' + dir, import.meta.url)), join(release, dir));
  const dest = join(release, 'scripts', 'private-marker');
  assert.equal(run(['--books', 'tayo', '--out', dest], script), 1);
  assert.equal(existsSync(dest), false);
});
