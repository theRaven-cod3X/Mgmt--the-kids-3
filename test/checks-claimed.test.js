// The checks on GitHub run what the papers say they run: every contract is built, the Rust packages are scanned,
// and the database rules are tried on a real emulator that may not be skipped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (/** @type {string} */ file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
// The tracked files. On the server a release is a plain copy of one commit (git archive) with no .git, and the tests
// run there before it goes live, so every file of the copy is tracked and is found by walking it.
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SKIP = new Set(['.git', 'node_modules', 'data', 'target', 'gen']);
/** @param {string} dir @returns {string[]} */
const walk = (dir) => readdirSync(ROOT + dir, { withFileTypes: true }).flatMap((e) => SKIP.has(e.name) ? [] : e.isDirectory() ? walk(`${dir}${e.name}/`) : [`${dir}${e.name}`]);
const tracked = existsSync(ROOT + '.git')
  ? execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\0').filter(Boolean)
  : walk('');
const contracts = read('.github/workflows/contracts.yml');
const desktop = read('.github/workflows/desktop-app.yml');
const tests = read('.github/workflows/test.yml');

test('the contracts build names every contract that becomes a wasm file', () => {
  const deployable = tracked.filter((file) => /^contracts\/[^/]+\/Cargo\.toml$/.test(file) && /crate-type\s*=\s*\[[^\]]*"cdylib"/.test(read(file)))
    .map((file) => file.split('/')[1]).sort();
  assert.ok(deployable.length >= 8);
  const built = /for p in ([a-z0-9 -]+); do/.exec(contracts)?.[1].split(' ').sort();
  assert.deepEqual(built, deployable);
});

test('the desktop tests provide every generated resource in the Tauri bundle', () => {
  const { resources } = JSON.parse(read('apps/dukat/src-tauri/tauri.conf.json')).bundle;
  const files = /^\s*touch (.+)$/m.exec(desktop)?.[1].split(' ') ?? [];
  for (const part of Object.keys(resources).filter((path) => path.startsWith('parts/'))) {
    const path = 'src-tauri/' + part;
    assert.ok(part.endsWith('/') ? files.some((file) => file.startsWith(path)) : files.includes(path), path);
  }
});

test('every Rust lock file in the repository is scanned for known flaws', () => {
  const locks = tracked.filter((file) => /(^|\/)Cargo\.lock$/.test(file));
  assert.deepEqual(locks, ['apps/dukat/src-tauri/Cargo.lock', 'contracts/Cargo.lock'], 'a new lock file needs its own scan step');
  assert.match(desktop, /working-directory: apps\/dukat\n/);
  assert.match(desktop, /run: cargo \+stable install cargo-audit --version \d+\.\d+\.\d+ --locked && cargo \+stable audit --file src-tauri\/Cargo\.lock\n/);
  assert.doesNotMatch(desktop, /cargo[^\n]*audit[^\n]*(--ignore|\|\| true)|continue-on-error/);
  assert.match(contracts, /working-directory: contracts/);
  assert.match(contracts, /run: cargo \+stable install cargo-audit --version \d+\.\d+\.\d+ --locked && cargo \+stable audit --file Cargo\.lock\n/);
  assert.doesNotMatch(contracts, /cargo[^\n]*audit[^\n]*(--ignore|\|\| true)|continue-on-error/);
});

test('the database rules run on the emulator, pinned, and cannot be skipped', () => {
  const job = tests.slice(tests.indexOf('\n  rules:\n'), tests.indexOf('\n  types:\n'));
  assert.match(job, /working-directory: firebase\n/);
  assert.match(job, /npx -y firebase-tools@\d+\.\d+\.\d+ emulators:exec --only firestore --project demo-[a-z-]+ \\\n\s+"cd \.\. && EMULATOR_REQUIRED=1 node --test test\/firestore-rules\.test\.js test\/storage\.test\.js"/);
  assert.doesNotMatch(job, /continue-on-error|\|\| true|secrets\./);
  assert.equal(JSON.parse(read('firebase/firebase.json')).firestore.rules, 'firestore.rules');
  const rulesTest = read('test/firestore-rules.test.js');
  assert.match(rulesTest, /const skip = ready \|\| required \? false :/);
  assert.match(rulesTest, /assert\.ok\(ready,/);
});

test('no workflow starts by itself: GitHub runs a check only when a person asks for it', () => {
  const workflows = tracked.filter((file) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(file));
  assert.ok(workflows.length >= 5);
  for (const file of workflows) {
    const on = /^on:[^\n]*\n((?:[ #][^\n]*\n|\n)*)/m.exec(read(file));
    assert.ok(on, file);
    assert.match(on[0], /^on:\n/, file);
    assert.deepEqual([...on[1].matchAll(/^ {2}([\w-]+):/gm)].map((m) => m[1]), ['workflow_dispatch'], file);
  }
});
