// The checks on GitHub run what the papers say they run: every contract is built, the Rust packages are scanned,
// and the database rules are tried on a real emulator that may not be skipped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const read = (/** @type {string} */ file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
// On the server the tests run in a release: the committed files with no .git, so what is there is what was committed.
const tracked = existsSync(new URL('../.git', import.meta.url))
  ? execFileSync('git', ['ls-files', '-z'], { cwd: new URL('..', import.meta.url), encoding: 'utf8' }).split('\0')
  : readdirSync(new URL('..', import.meta.url), { recursive: true, encoding: 'utf8' });
const contracts = read('.github/workflows/contracts.yml');
const tests = read('.github/workflows/test.yml');

test('the contracts build names every contract that becomes a wasm file', () => {
  const deployable = tracked.filter((file) => /^contracts\/[^/]+\/Cargo\.toml$/.test(file) && /crate-type\s*=\s*\[[^\]]*"cdylib"/.test(read(file)))
    .map((file) => file.split('/')[1]).sort();
  assert.ok(deployable.length >= 8);
  const built = /for p in ([a-z0-9 -]+); do/.exec(contracts)?.[1].split(' ').sort();
  assert.deepEqual(built, deployable);
});

test('every Rust lock file in the repository is scanned for known flaws', () => {
  const locks = tracked.filter((file) => /(^|\/)Cargo\.lock$/.test(file));
  assert.deepEqual(locks, ['contracts/Cargo.lock'], 'a new lock file needs its own scan step');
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
