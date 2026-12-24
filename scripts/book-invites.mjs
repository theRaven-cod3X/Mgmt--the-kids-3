// Run offline on the owner's machine. One invitation serves one title and
// one NFT request. Reading does not consume that request. Only the append
// file belongs on a server. Never print codes, hashes, paths or exceptions.
import { closeSync, fstatSync, fsyncSync, lstatSync, mkdirSync, openSync, realpathSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { BOOKS } from '../public/config.js';
import { PIP_PUZZLE, readerAnswer } from '../server/book-shelf.js';
import { newPass, passHash } from '../server/book-nfts.js';

const readerTitles = ['maya', 'maya-2', 'tayo'];
const titles = [...readerTitles, 'pip-christmas'];
const usage = 'node scripts/book-invites.mjs --books maya,maya-2,tayo,pip-christmas [--count 1] [--pip-puzzle N] [--reader-quiz N] --out /absolute/path/to/new-directory';
const help = [
  usage,
  'Choose one or more listed titles, once each. Count is 1 to 1000 per title. Default 1.',
  'Optional --pip-puzzle N adds the public riddle for pip-christmas only.',
  'Optional --reader-quiz N adds a public quiz for each selected maya, maya-2 or tayo.',
  'Public downloads require separate clearance for each reader PDF and --quiz in tools/library/editions.py.',
  'Choose N from 1 to 1000 for NFT uses per title. This does not limit downloads.',
  'Leave both options off for private invitations. Install each public answer at most once.',
  'Use a new directory in a trusted, private location outside Git. No path shortcuts or links.',
  'Keep invitations.tsv offline. Each row has a book key and a private code.',
  'Only book_passes.append contains the hash lines for BOOK_PASSES_FILE. Nothing is installed.',
].join('\n');

/** @param {string[] | undefined} values */
function amount(values) {
  if (!values) return 0;
  if (values.length !== 1 || !/^(?:[1-9][0-9]{0,2}|1000)$/.test(values[0])) throw new Error();
  return Number(values[0]);
}

/** @param {string[]} args */
function options(args) {
  const option = /** @type {const} */ ({ type: 'string', multiple: true });
  const { values } = parseArgs({ args, options: {
    books: option, count: option, out: option, 'pip-puzzle': option, 'reader-quiz': option,
  } });
  if (args.includes('--') || values.books?.length !== 1 || values.out?.length !== 1 || !values.out[0]) throw new Error();
  const books = values.books[0].split(',');
  const puzzle = amount(values['pip-puzzle']);
  const quiz = amount(values['reader-quiz']);
  if ((puzzle && !books.includes('pip-christmas')) || (quiz && !books.some(key => readerTitles.includes(key)))) throw new Error();
  if (new Set(books).size !== books.length ||
      books.some(key => !titles.includes(key) || !BOOKS.some(b => b.key === key))) throw new Error();
  return { books, count: amount(values.count) || 1, puzzle, quiz, out: values.out[0] };
}

/** Refuse traversal, symlinks, Git worktrees and the game release itself,
 * even when a release has no .git. The existing parent must be controlled
 * by this operator. Shared sticky ancestors such as /tmp are allowed.
 * @param {string} out */
function createPrivateDirectory(out) {
  const uid = process.geteuid?.();
  const parent = dirname(out);
  const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
  if (uid === undefined || !isAbsolute(out) || resolve(out) !== out || basename(out) === '.git' ||
      /[\\\x00-\x1f]/.test(out) || realpathSync(parent) !== parent) throw new Error();
  for (let path = parent; ; path = dirname(path)) {
    const s = lstatSync(path);
    if (!s.isDirectory() || (s.uid !== uid && (path === parent || s.uid !== 0)) ||
        ((s.mode & 0o022) && (path === parent || !(s.mode & 0o1000))) ||
        path === root || lstatSync(join(path, '.git'), { throwIfNoEntry: false })) throw new Error();
    if (path === dirname(path)) break;
  }
  mkdirSync(out, { mode: 0o700 });
}

/** @param {ReturnType<typeof options>} batch */
function generate({ out, books, count, puzzle, quiz }) {
  createPrivateDirectory(out);
  /** @type {string[]} */
  const created = [];
  /** @param {string} name @param {string} contents */
  function save(name, contents) {
    const file = join(out, name);
    const fd = openSync(file, 'wx', 0o600);
    created.push(file);
    try {
      const info = fstatSync(fd);
      if (!info.isFile() || info.uid !== process.geteuid?.() || info.nlink !== 1 || (info.mode & 0o777) !== 0o600) throw new Error();
      writeFileSync(fd, contents);
      fsyncSync(fd);
    } finally { closeSync(fd); }
  }
  try {
    const dir = lstatSync(out);
    if (!dir.isDirectory() || (dir.mode & 0o777) !== 0o700 || dir.uid !== process.geteuid?.()) throw new Error();
    const invitations = [], lines = [];
    /** @type {Set<string>} */
    const seen = new Set();
    for (const book of books) {
      for (let i = 0; i < count; i++) {
        const code = newPass(), hash = passHash(code);
        if (seen.has(hash)) throw new Error();
        seen.add(hash);
        invitations.push(book + '\t' + code);
        lines.push(hash + ' 1 ' + book);
      }
    }
    // Reserve every public answer, even when omitted. Never save a batch
    // where two titles or a private invitation share an answer.
    for (const book of titles) {
      const pip = book === 'pip-christmas';
      const answer = pip ? PIP_PUZZLE : readerAnswer(book);
      const hash = passHash(answer);
      if (!answer || seen.has(hash)) throw new Error();
      seen.add(hash);
      const uses = pip ? puzzle : quiz;
      if (uses && books.includes(book)) lines.push(hash + ' ' + uses + ' ' + book);
    }
    save('invitations.tsv', invitations.join('\n') + '\n');
    // Keep an existing final line intact, even if it has no line ending.
    save('book_passes.append', '\n' + lines.join('\n') + '\n');
  } catch {
    // Remove only files opened exclusively by this attempt. Never recurse.
    for (const file of created) { try { unlinkSync(file); } catch { /* leave private */ } }
    try { rmdirSync(out); } catch { /* leave private */ }
    throw new Error();
  }
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') return console.log(help);
  let batch;
  try { batch = options(args); }
  catch {
    console.error('Choose valid titles from the installed catalogue and use each option once.\n' + usage);
    process.exitCode = 2;
    return;
  }
  try {
    process.umask(0o077);
    generate(batch);
    console.log('Private invitations ready. Keep invitations.tsv offline. Only book_passes.append goes to the operator.');
  } catch {
    console.error('Batch failed. Check the private parent and choose a new absolute directory outside Git. Discard any partial output.');
    process.exitCode = 1;
  }
}

main();
