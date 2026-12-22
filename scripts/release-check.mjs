// Before a public release: everything a machine can check, in one report. Runs on the owner's online computer, in a
// clone of the repository; it reads files and git only and sends nothing anywhere. docs/RELEASE.md is the whole list,
// with the steps only a person can do.
//
//   node scripts/release-check.mjs                       the working tree, tracked files, private books, wallet pin
//   node scripts/release-check.mjs --history             also every line ever added in git history, and
//                                                        scripts/publication-check.mjs --history and --branches
//   node scripts/release-check.mjs --signers ~/.ssh/allowed_signers [--since v1.0]
//                                                        also: are the commits signed by a key in that file?
//   node scripts/release-check.mjs --wallets wallets-public.json   also: is this the manifest that is pinned?
//   node scripts/release-check.mjs --full                also runs the tests, the type check and the translations
//
// It never prints a secret it finds: only the file (or commit) and what kind of thing it looks like.
// Exit code 0 when nothing failed; 1 otherwise. "OWNER" lines are steps no script can check.
import { parseArgs } from 'node:util';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { BINARY, WORDLIST, findSecrets, loadWords, secretFileKind } from './secret-patterns.mjs';
import { BOOKS, bookFingerprints, DAO_LIVE, WALLETS_SHA256 } from '../public/config.js';

const REPO = path.resolve(new URL('..', import.meta.url).pathname);

/** @typedef {'PASS' | 'FAIL' | 'WARN' | 'OWNER'} Level */
/** @typedef {{ level: Level, what: string, detail?: string[] }} Result */

/** @param {string[]} args @param {{ input?: string }} [opt] */
const git = (args, opt = {}) => execFileSync('git', args, { cwd: REPO, encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['pipe', 'pipe', 'pipe'], ...opt });

/**
 * Scans `git log -p` output: every added line, by commit and file. Never returns the line itself.
 * @param {string} log @param {Set<string>} words @returns {string[]}
 */
export function scanHistory(log, words) {
  /** @type {Map<string, string[]>} */
  const added = new Map();
  let commit = '', file = '';
  for (const line of log.split('\n')) {
    if (line.startsWith('commit ')) { commit = line.slice(7, 19); continue; }
    if (line.startsWith('+++ ')) { file = line.startsWith('+++ b/') ? line.slice(6) : ''; continue; }
    if (!file || !line.startsWith('+') || BINARY.test(file) || file === WORDLIST) continue;
    const key = `${commit} ${file}`;
    const lines = added.get(key) ?? [];
    lines.push(line.slice(1));
    added.set(key, lines);
  }
  const found = [];
  for (const [key, lines] of added) for (const what of findSecrets(lines.join('\n'), words)) found.push(`${key}: ${what}`);
  return found;
}

/** The private book drafts (shelf "p") and other books whose exact file is tracked. @param {Map<string, string>} sums file → sha256 */
export function bookFiles(sums) {
  /** @type {Map<string, { key: string, shelf: string }>} */
  const byHash = new Map(BOOKS.flatMap((b) => bookFingerprints(b).map((sum) => /** @type {const} */ ([sum, { key: b.key, shelf: b.shelf }]))));
  /** @type {string[]} */
  const priv = [];
  /** @type {string[]} */
  const other = [];
  for (const [file, sum] of sums) {
    const b = byHash.get(sum);
    if (b) (b.shelf === 'p' ? priv : other).push(`${file}: the file of "${b.key}" (shelf ${b.shelf})`);
  }
  return { priv, other };
}

async function main() {
  const { values: o } = parseArgs({ options: {
    history: { type: 'boolean', default: false }, full: { type: 'boolean', default: false },
    signers: { type: 'string' }, since: { type: 'string' }, wallets: { type: 'string' }, help: { type: 'boolean', default: false },
  } });
  if (o.help) { console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(0, 16).join('\n')); return 0; }
  /** @type {Result[]} */
  const out = [];
  const add = (/** @type {Level} */ level, /** @type {string} */ what, /** @type {string[]} */ detail = []) => out.push({ level, what, detail });

  try { git(['rev-parse', '--git-dir']); } catch { console.error('Run this in a git clone of the repository.'); return 1; }
  const words = loadWords();

  // 1. The working tree
  const dirty = git(['status', '--porcelain']).split('\n').filter(Boolean);
  add(dirty.length ? 'FAIL' : 'PASS', dirty.length ? `${dirty.length} uncommitted change(s): a release is one clean commit` : 'The working tree is clean', dirty.slice(0, 20));
  const head = git(['rev-parse', 'HEAD']).trim();
  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']).trim();
  add(branch === 'main' ? 'PASS' : 'WARN', `HEAD is ${head.slice(0, 12)} on ${branch}${branch === 'main' ? '' : ' (not main)'}`);

  // 2. Tracked files: secrets in the text, files that are secret by their nature
  const files = git(['ls-files', '-z']).split('\0').filter(Boolean);
  const found = [], kinds = [];
  /** @type {Map<string, string>} */
  const sums = new Map();
  for (const file of files) {
    const kind = secretFileKind(file);
    if (kind) kinds.push(`${file}: ${kind}`);
    let bytes;
    try { bytes = readFileSync(path.join(REPO, file)); } catch { continue; }
    sums.set(file, createHash('sha256').update(bytes).digest('hex'));
    if (BINARY.test(file) || file === WORDLIST || bytes.includes(0)) continue;
    for (const what of findSecrets(bytes.toString('utf8'), words)) found.push(`${file}: ${what}`);
  }
  add(found.length ? 'FAIL' : 'PASS', found.length ? 'Something that looks secret is in a tracked file' : `No secret, wallet words or personal e-mail in ${files.length} tracked files`, found);
  add(kinds.length ? 'FAIL' : 'PASS', kinds.length ? 'Files that hold secrets by their nature are tracked' : 'No key, wallet-word, database or signing-batch file is tracked', kinds);

  // 3. Books: the private drafts never go public (only their title, SHA-256 and pages are in public/config.js)
  const { priv, other } = bookFiles(sums);
  add(priv.length ? 'FAIL' : 'PASS', priv.length ? 'A private book draft is in the repository' : 'No private book draft (shelf "p") is in the repository', priv);
  if (other.length) add('WARN', 'A book\'s own file is in the repository: is it meant to be public?', other);

  // 4. History: what was ever committed stays readable in a public repository
  if (o.history) {
    const log = git(['log', '--all', '-p', '--no-color', '--no-ext-diff', '--format=commit %H']);
    const old = scanHistory(log, words);
    add(old.length ? 'FAIL' : 'PASS', old.length ? 'Something that looks secret was committed in the past (deleting the file does not remove it from history; rotate it, and decide whether to rewrite history)' : 'No secret in any line ever added to the history', old);
    const names = git(['log', '--all', '--diff-filter=A', '--name-only', '--format=commit %h']).split('\n');
    const oldKinds = [];
    let c = '';
    for (const n of names) { if (n.startsWith('commit ')) c = n.slice(7); else if (n && secretFileKind(n)) oldKinds.push(`${c} ${n}: ${secretFileKind(n)}`); }
    add(oldKinds.length ? 'FAIL' : 'PASS', oldKinds.length ? 'A secret kind of file was committed in the past' : 'No secret kind of file was ever committed', oldKinds);
    // Identities, UTC dates, attribution and referral links, and every branch tip: scripts/publication-check.mjs,
    // which reports counts only. Its own words are shown as they are.
    for (const mode of ['--history', '--branches']) {
      const r = spawnSync(process.execPath, [path.join(REPO, 'scripts/publication-check.mjs'), mode], { cwd: REPO, encoding: 'utf8' });
      add(r.status === 0 ? 'PASS' : 'FAIL', `publication-check ${mode}: ${r.status === 0 ? 'clean' : 'needs review'}`, `${r.stdout}${r.stderr}`.trim().split('\n').filter(Boolean));
    }
  } else add('WARN', 'History not scanned: run again with --history before the release');

  // 5. Signed commits: the server deploys only signed commits once /etc/game/allowed_signers exists
  const range = o.since ? `${o.since}..HEAD` : 'HEAD~50..HEAD';
  let commits = [];
  try { commits = git(['rev-list', range]).split('\n').filter(Boolean); } catch { commits = git(['rev-list', 'HEAD']).split('\n').filter(Boolean).slice(0, 50); }
  if (o.signers) {
    const signers = path.resolve(o.signers);
    if (!existsSync(signers)) add('FAIL', `No allowed_signers file at ${signers}`);
    else {
      const status = (/** @type {string} */ c) => git(['-c', `gpg.ssh.allowedSignersFile=${signers}`, 'log', '-1', '--format=%G?', c]).trim();
      const headOk = status('HEAD') === 'G';
      add(headOk ? 'PASS' : 'FAIL', headOk ? 'HEAD is signed by a key in allowed_signers: the server will deploy it' : 'HEAD is not signed by a key in allowed_signers: the server will refuse it');
      const bad = commits.filter((c) => status(c) !== 'G').map((c) => c.slice(0, 12));
      add(bad.length ? 'WARN' : 'PASS', bad.length ? `${bad.length} of ${commits.length} commits in ${range} are not signed by a key in allowed_signers` : `All ${commits.length} commits in ${range} are signed by a listed key`, bad.slice(0, 20));
    }
  } else {
    const signed = (/** @type {string} */ c) => /^gpgsig/m.test(git(['cat-file', 'commit', c]));
    add(signed('HEAD') ? 'WARN' : 'FAIL', signed('HEAD') ? 'HEAD carries a signature, not checked: give --signers <allowed_signers> to check it' : 'HEAD carries no signature: the server deploys only signed commits once allowed_signers exists');
  }

  // 6. The wallets: the manifest's fingerprint is pinned in public/config.js
  // Until the DAO goes live (DAO_LIVE in public/config.js) an empty pin is expected, so it warns instead of failing.
  if (!WALLETS_SHA256) add(DAO_LIVE ? 'FAIL' : 'WARN', DAO_LIVE
    ? 'WALLETS_SHA256 in public/config.js is empty: the DAO\'s wallets are not published until it is pinned'
    : 'WALLETS_SHA256 is empty, as expected until the DAO goes live (DAO_LIVE is false): no wallets are published');
  else if (!/^[0-9a-f]{64}$/.test(WALLETS_SHA256)) add('FAIL', 'WALLETS_SHA256 in public/config.js is not 64 hex characters');
  else add('PASS', `WALLETS_SHA256 is pinned: ${WALLETS_SHA256}`);
  if (o.wallets) {
    const r = spawnSync(process.execPath, [path.join(REPO, 'scripts/check-wallets.mjs'), o.wallets, '--require-pin'], { encoding: 'utf8' });
    const pinned = /The repository pin matches\./.test(r.stdout);
    add(r.status === 0 && pinned ? 'PASS' : 'FAIL', r.status === 0 && pinned ? `${o.wallets} checks out and is the pinned file` : `${o.wallets}: ${(r.stderr || r.stdout).trim().split('\n').pop()}`);
  }

  // 7. Tests, types, translations
  if (o.full) {
    for (const [what, cmd, args] of /** @type {[string, string, string[]][]} */ ([
      ['node --test', process.execPath, ['--test']], ['tsc', 'npx', ['--no-install', 'tsc', '-p', '.']], ['translations', process.execPath, ['scripts/untranslated.mjs']]])) {
      const r = spawnSync(cmd, args, { cwd: REPO, encoding: 'utf8', maxBuffer: 1 << 28 });
      const tail = `${r.stdout}${r.stderr}`.trim().split('\n').slice(-3);
      add(r.status === 0 ? 'PASS' : 'FAIL', `${what}: ${r.status === 0 ? 'passes' : 'FAILS'}`, r.status === 0 ? [] : tail);
    }
  } else add('WARN', 'Tests, type check and translations not run here: add --full');

  // 8. What no script can check
  const audit = ['contracts/book-nft', 'contracts/dao-*, dukat-*'].map((c) => `${c}: no outside audit yet (docs/NEUTRON.md, docs/TESTNET.md). Testnet only until one is done.`);
  add('OWNER', 'Outside audit of the contracts', audit);
  add('OWNER', 'VACUUM each database once on the server (sudo bash deploy/vacuum.sh): rows erased before secure_delete stay in free pages until then; old backups age out within 14 days');
  add('OWNER', 'allowed_signers on the server (/etc/game/allowed_signers) holds your SSH signing key (deploy/HOSTINGER.md)');
  add('OWNER', 'Private stays private: the book drafts, the wallet words and shares, mint batches and dao-deploy/, /etc/game/*.env, Lovable\'s own repository');
  add('OWNER', 'Your commit e-mail is hidden on GitHub (Settings > Emails > Keep my email addresses private); after the history rewrite, GitHub Support has purged the old pull-request refs (docs: ai/HANDOVER-2026-12-19-RENAME-AND-PRIVACY.md)');
  add('OWNER', 'GitHub discussions: node scripts/publication-check.mjs --github <owner>/<repo> (reads the GitHub API, so it is the one check here that goes online)');
  add('OWNER', 'Legal: MiCA and the Charter\'s promise 9 before anything has value (docs/TOKENOMICS.md)');

  const mark = { PASS: 'ok   ', FAIL: 'FAIL ', WARN: 'warn ', OWNER: 'OWNER' };
  for (const r of out) {
    console.log(`${mark[r.level]} ${r.what}`);
    for (const d of r.detail ?? []) console.log(`        ${d}`);
  }
  const fails = out.filter((r) => r.level === 'FAIL').length;
  console.log(`\n${fails ? `${fails} check(s) FAILED.` : 'Nothing failed.'} ${out.filter((r) => r.level === 'WARN').length} warning(s), ${out.filter((r) => r.level === 'OWNER').length} step(s) for the owner. See docs/RELEASE.md.`);
  return fails ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`) main().then((code) => process.exit(code), (e) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
