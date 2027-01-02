// Runs deploy/game-deploy.sh for real, from the first fetch to the health check, in a throwaway directory.
// No root, no systemd, no network. A small git repository stands in for GitHub, a tiny fake game stands in
// for the server, and three short stand-in scripts take the place of commands that need root or may be missing:
//   systemctl   "restart game" stops the old fake game and starts the one that "current" points at
//   runuser     just runs the command (the real one would first switch to the user "nobody")
//   sqlite3     copies the file (only the one ".backup" call the scripts make)
// The fake repository has its own one-line test, so this never runs the project's own suite a second time.
//
// On the server this file runs as part of the test gate before every deploy. So it has to be patient rather
// than quick: every wait below has room for a slow, busy machine.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { GAME_PAGES, HOME_PAGES, shell } from '../scripts/passport-offline.mjs';

const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DEPLOY = path.join(REPO, 'deploy', 'game-deploy.sh');
const BACKUP = path.join(REPO, 'deploy', 'game-backup.sh');
const SETUP = path.join(REPO, 'deploy', 'vps-setup.sh');
const FETCH = path.join(REPO, 'deploy', 'fetch-backup.sh');

const has = (tool) => process.platform !== 'win32' && spawnSync('bash', ['-c', `command -v ${tool}`], { stdio: 'ignore' }).status === 0;
// The scripts are written for the bash on the server (5.x). An old bash, such as the 3.2 that macOS ships, lacks what they use.
const newBash = process.platform !== 'win32' && spawnSync('bash', ['-c', '(( BASH_VERSINFO[0] > 4 || (BASH_VERSINFO[0] == 4 && BASH_VERSINFO[1] >= 4) ))'], { stdio: 'ignore' }).status === 0;
const noBash = newBash ? false : 'needs bash 4.4 or newer';
const missing = ['git', 'flock', 'curl', 'tar', 'timeout', 'ssh-keygen'].filter((tool) => !has(tool));
const skip = noBash || (missing.length ? `needs ${missing.join(', ')}` : false);

// Git must not pick up this machine's own settings (a signing key, a different default branch).
const GIT_ENV = { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.invalid',
  GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.invalid' };
// Settings from outside that would change what the scripts do.
const cleanEnv = () => {
  const env = { ...process.env };
  for (const name of ['REPO_URL', 'BRANCH', 'KEEP_RELEASES', 'RUN_TESTS', 'HEALTH_URL', 'RUN_AS_TEST_USER', 'GAME_DEPLOY_LOCKED', 'SERVICE', 'TIMER', 'PIP_REQUIRE_DATABASES', 'PIP_FETCH_STORAGE', 'KEEP_BACKUPS', 'MAX_AGE_DAYS']) delete env[name];
  return env;
};

const sandboxes = [];
const newSandbox = (name) => { const dir = mkdtempSync(path.join(tmpdir(), `vn-${name}-`)); sandboxes.push(dir); return dir; };
const script = (file, text) => { writeFileSync(file, text); chmodSync(file, 0o755); };
// The stand-in for sqlite3. It refuses anything but the exact call the scripts make, so a changed call is noticed.
const FAKE_SQLITE = `#!/bin/bash
[ "$1" = "-readonly" ] && [ "$3" = ".timeout 10000" ] && [ $# -eq 4 ] || { echo "fake sqlite3: unexpected call: $*" >&2; exit 1; }
quote="'"
out="\${4#.backup $quote}"
[ "$out" != "$4" ] || { echo "fake sqlite3: expected .backup 'FILE', got: $4" >&2; exit 1; }
cp -- "$2" "\${out%$quote}"
`;
// The stand-in for npm. It "builds" what the commit's own apps/web/pages.txt says, or fails the way npm does.
const FAKE_NPM = `#!/bin/bash
[ "$HOME" = "\${PWD%/apps/web}/.home" ] && [ -z "\${LEAK_CHECK:-}" ] || { echo "fake npm: wrong environment" >&2; exit 1; }
mood="$(cat mood.txt)"
case "$*" in
  --version) echo 10.9.9 ;;
  "ci --ignore-scripts --no-audit --no-fund")
    [ "$mood" != offline ] || { echo "npm error code ENOTFOUND" >&2; exit 1; }
    [ "$mood" != badlock ] || { echo "npm error code EUSAGE" >&2; exit 1; } ;;
  "run build")
    mkdir -p build/_app/immutable
    echo "door" > build/index.html
    echo "start" > build/_app/immutable/start.js
    [ "$mood" != oversized ] || printf '%65536s' '' > build/large.txt
    while read -r page; do mkdir -p "build$page"; echo "new $page" > "build\${page}index.html"; done < pages.txt
    [ "$mood" != link ] || ln -s index.html build/en/games/copy.html ;;
  "run build:check")
    case "$mood" in
      broken) exit 1 ;;
      full) echo "Error: ENOSPC: no space left on device, write" >&2; exit 1 ;;
      killed) kill -9 $$ ;;
      slow) echo $$ > "\${PWD%/files/*}/files/.home/slow"; sleep 60 ;;
    esac ;;
  *) echo "fake npm: unexpected call: $*" >&2; exit 1 ;;
esac
`;
const days = (n) => new Date(Date.now() - n * 86_400_000);

describe('game-deploy.sh, in a sandbox', { skip }, () => {
  let dir, origin, root, state, data, envFile, bin, run, port, env;
  const commits = {};
  let signer, approver, signers, approvers, fixture;
  const T = 1_800_000_000;
  const keyOf = (name) => {
    const file = path.join(dir, name);
    const made = spawnSync('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', name, '-f', file], { encoding: 'utf8' });
    assert.equal(made.status, 0, made.stderr);
    return file;
  };
  const entry = (key) => `test namespaces="git" ${readFileSync(`${key}.pub`, 'utf8').trim()}\n`;

  const git = (...args) => {
    const done = spawnSync('git', ['-C', origin, ...args], { env: { ...process.env, ...GIT_ENV }, encoding: 'utf8' });
    assert.equal(done.status, 0, `git ${args.join(' ')}: ${done.stderr}`);
    return done.stdout.trim();
  };
  const approve = (tag, sha, key, { proposal = tag.slice(4), kind = 'ordinary', counted = '2026-12-01T12:00:00Z', result = 'adopted' } = {}) =>
    git('-c', 'gpg.format=ssh', '-c', `user.signingkey=${key}`, 'tag', '-s', tag, sha, '-m',
      `violent-night/approval/v1\n\nProposal: ${proposal}\nKind: ${kind}\nCounted: ${counted}\nResult: ${result}`);
  // One commit in the fake repository. mood: how its server behaves. tests: whether its own test passes.
  // key: an SSH private key file that signs the commit.
  const commit = (name, { mood = 'well', tests = 'pass', key = signer, approved = true } = {}) => {
    writeFileSync(path.join(origin, 'mood.txt'), mood + '\n');
    writeFileSync(path.join(origin, 'tests-should.txt'), tests + '\n');
    writeFileSync(path.join(origin, 'version.txt'), name + '\n');
    git('add', '-A');
    if (key) git('-c', 'gpg.format=ssh', '-c', `user.signingkey=${key}`, 'commit', '--quiet', '-S', '-m', name);
    else git('commit', '--quiet', '-m', name);
    const sha = git('rev-parse', 'HEAD');
    if (approved) {
      // Ordinary fixtures already waited three days. The voting test below exercises the whole clock.
      approve(`dao/${name}`, sha, approver);
      const tag = git('rev-parse', `refs/tags/dao/${name}`);
      mkdirSync(path.join(state, 'approvals'), { recursive: true });
      writeFileSync(path.join(state, 'approvals', `${name}.${tag}`), String(T - 3 * 86400));
    }
    return (commits[name] = sha);
  };
  const deploy = (args = [], extra = {}) => {
    const done = spawnSync('bash', [fixture, ...args], { env: { ...env, ...extra }, encoding: 'utf8', timeout: 180_000 });
    return { code: done.status, out: `${done.stdout}${done.stderr}`, said: done.stdout };
  };
  const linkOf = (name) => { try { return path.basename(readlinkSync(path.join(root, name))); } catch { return null; } };
  const releases = () => readdirSync(path.join(root, 'releases')).sort();
  // The commits the timer will not try again: one line each in the file "failed".
  const held = () => { try { return readFileSync(path.join(state, 'failed'), 'utf8').split('\n').filter(Boolean).map((line) => line.split(' ')[0]); } catch { return []; } };
  const lines = (file) => { try { return readFileSync(path.join(run, file), 'utf8').split('\n').filter(Boolean); } catch { return []; } };
  // Which release answers on the port right now, asked over HTTP like a browser would.
  const serving = async () => {
    for (let attempt = 0; ; attempt++) {
      try { return (await (await fetch(`http://127.0.0.1:${port}/api/config`, { signal: AbortSignal.timeout(5000) })).json()).release; }
      catch (error) { if (attempt >= 25) throw error; await new Promise((resolve) => setTimeout(resolve, 200)); }
    }
  };
  const stopFakeGame = () => { try { process.kill(Number(readFileSync(path.join(run, 'game.pid'), 'utf8')), 'SIGKILL'); } catch { /* it is not running */ } };

  before(async () => {
    dir = newSandbox('deploy');
    origin = path.join(dir, 'origin'); root = path.join(dir, 'opt-game'); state = path.join(dir, 'state'); data = path.join(dir, 'data');
    bin = path.join(dir, 'bin'); run = path.join(dir, 'run'); envFile = path.join(dir, 'game.env');
    for (const made of [origin, root, data, bin, run, path.join(origin, 'server'), path.join(origin, 'test')]) mkdirSync(made, { recursive: true });
    port = await new Promise((resolve, reject) => {
      const probe = net.createServer().on('error', reject).listen(0, '127.0.0.1', () => { const found = probe.address().port; probe.close(() => resolve(found)); });
    });
    // The settings files, with the things a real one has: a comment, quotes, and a secret that must not leak.
    writeFileSync(envFile, `# the fake game's settings\nPORT=${port}\nSTORAGE="sqlite"\nADMIN_TOKEN=not-for-the-tests\n`);
    writeFileSync(path.join(dir, 'deploy.conf'), `# what to deploy\nREPO_URL=${origin}\nBRANCH=main\nKEEP_RELEASES=3\nRUN_TESTS=1\nDOMAINS=example.invalid\n`);

    script(path.join(bin, 'systemctl'), `#!/bin/bash
# Stand-in for systemctl. The fake game's output goes to a file, so it never holds on to the test's own pipes.
echo "$*" >> "$FAKE_RUN/systemctl.log"
# A process that has stopped but was not collected yet (a "zombie") still has a number. It counts as gone.
gone() { ! kill -0 "$1" 2>/dev/null || grep -q '^State:[[:space:]]*Z' "/proc/$1/status" 2>/dev/null; }
alive() { [ -f "$FAKE_RUN/game.pid" ] && ! gone "$(cat "$FAKE_RUN/game.pid")"; }
case "$1 \${2:-}" in
  "restart game")
    if alive; then
      old="$(cat "$FAKE_RUN/game.pid")"
      kill "$old" 2>/dev/null
      for _ in $(seq 200); do gone "$old" && break; sleep 0.05; done
      gone "$old" || kill -9 "$old" 2>/dev/null
    fi
    cd "$GAME_ROOT/current" || exit 1
    "$FAKE_NODE" server/server.js >> "$FAKE_RUN/game.log" 2>&1 < /dev/null &
    echo $! > "$FAKE_RUN/game.pid"
    ;;
  "is-active game") alive ;;
  is-active\\ * | is-enabled\\ *) exit 1 ;;
esac
`);
    script(path.join(bin, 'runuser'), `#!/bin/bash
# Stand-in for runuser: drops "-u nobody --" and runs the rest as whoever runs the tests.
echo "$*" >> "$FAKE_RUN/runuser.log"
while [ $# -gt 0 ]; do case "$1" in -u) shift 2 ;; --) shift; break ;; *) break ;; esac; done
exec "$@"
`);
    script(path.join(bin, 'fake-sqlite3'), FAKE_SQLITE);
    script(path.join(bin, 'fake-npm'), FAKE_NPM);

    // The fake game: the smallest thing that can be deployed, tested, started and asked if it is well.
    writeFileSync(path.join(origin, 'package.json'), '{ "private": true, "type": "module" }\n');
    writeFileSync(path.join(origin, 'server', 'server.js'), `import http from 'node:http';
import { readFileSync } from 'node:fs';
const port = Number(/^PORT=(\\d+)$/m.exec(readFileSync(process.env.FAKE_ENV, 'utf8'))[1]);
const release = readFileSync('.release', 'utf8').trim();
if (readFileSync('mood.txt', 'utf8').trim() === 'crash') process.exit(1);
http.createServer((req, res) => {
  if (req.url !== '/api/config') { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ release }));
}).listen(port, '127.0.0.1');
setTimeout(() => process.exit(0), 180_000); // never outlive the tests by much, whatever happens to them
`);
    writeFileSync(path.join(origin, 'test', 'app.test.js'), `import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('the fake game is fine', () => {
  assert.equal(readFileSync('tests-should.txt', 'utf8').trim(), 'pass');
  // The test gate hands the tests an empty environment: nothing of root's, and no secrets.
  assert.equal(process.env.HOME, '/nonexistent');
  assert.equal(process.env.PATH, '/usr/bin:/bin');
  assert.equal(process.env.LEAK_CHECK, undefined);
});
`);
    const init = spawnSync('git', ['init', '--quiet', '--initial-branch=main', origin], { env: { ...process.env, ...GIT_ENV }, encoding: 'utf8' });
    assert.equal(init.status, 0, init.stderr);

    // Relocate the two fixed trust roots (files and clock) only in this throwaway installation.
    // The production tool has no environment switch for either.
    fixture = path.join(bin, 'game-deploy');
    script(fixture, readFileSync(DEPLOY, 'utf8').replace('readonly TRUST_DIR=/etc/game', 'readonly TRUST_DIR="$FIXTURE_TRUST"')
      .replace('epoch_now() { /usr/bin/date -u +%s; }', 'epoch_now() { echo "$FIXTURE_CLOCK"; }')
      // Exercise the real archive limit with a small fixture instead of writing 256 MiB in every test run.
      .replace('limit=$((256 * 1024 * 1024))', 'limit=32768'));
    signer = keyOf('commit-key');
    approver = keyOf('approval-key');
    signers = path.join(dir, 'allowed_signers');
    approvers = path.join(dir, 'dao_approvers');
    writeFileSync(signers, entry(signer));
    writeFileSync(approvers, entry(approver));
    env = { ...cleanEnv(), ...GIT_ENV, PATH: `${bin}${path.delimiter}${process.env.PATH}`,
      GAME_ROOT: root, STATE_DIR: state, DATA_DIR: data, ENV_FILE: envFile, CONF_FILE: path.join(dir, 'deploy.conf'),
      NODE_BIN: process.execPath, SQLITE3: path.join(bin, 'fake-sqlite3'), NPM_BIN: path.join(bin, 'fake-npm'),
      HEALTH_SECONDS: '30', HEALTH_PAUSE: '0.1', TEST_TIMEOUT: '120', LOCK_WAIT: '60',
      FAKE_RUN: run, FAKE_NODE: process.execPath, FAKE_ENV: envFile, LEAK_CHECK: 'this must not reach the tests',
      FIXTURE_TRUST: dir, FIXTURE_CLOCK: String(T) };
  });
  after(stopFakeGame);

  test('--help explains itself, and an unknown option is refused', () => {
    const help = deploy(['--help']);
    assert.equal(help.code, 0);
    assert.match(help.out, /--rollback/);
    assert.equal(deploy(['--nonsense']).code, 2);
    assert.equal(existsSync(path.join(root, 'releases')), false); // neither of them deployed anything
  });

  test('both trust lists are mandatory and protected, including for --force and rollback', () => {
    const spoof = { ALLOW_UNSIGNED: '1', SIGNERS_FILE: approvers, APPROVERS_FILE: signers, GIT: '/bin/true', SSH_KEYGEN: '/bin/true' };
    const blocked = () => {
      for (const arg of ['--force', '--rollback', '--check-trust']) {
        const denied = deploy(arg === '--force' ? [arg, '--expect=' + 'a'.repeat(40)] : [arg], spoof);
        assert.equal(denied.code, 1, denied.out);
        assert.match(denied.out, /Deployment blocked/);
      }
    };
    for (const file of [signers, approvers]) {
      const original = readFileSync(file, 'utf8');
      rmSync(file);
      blocked();
      assert.match(deploy(['--status']).out, /BLOCKED/);
      writeFileSync(file, '');
      blocked();
      writeFileSync(file, '  \n # no keys\n');
      blocked();
      writeFileSync(file, 'fixture namespaces="git" ssh-ed25519 AAAAinvalid\n');
      blocked();
      writeFileSync(file, original);
      chmodSync(file, 0o666);
      blocked();
      rmSync(file);
      const target = file + '.link-target';
      writeFileSync(target, original);
      symlinkSync(target, file);
      blocked();
      rmSync(file);
      writeFileSync(file, original, { mode: 0o600 });
    }
    writeFileSync(approvers, entry(signer));
    blocked();
    writeFileSync(approvers, entry(approver));
    assert.equal(deploy(['--check-trust']).code, 0);
    assert.equal(existsSync(path.join(root, 'repo.git')), false);
  });

  test('the first deploy goes live and is healthy', async () => {
    const one = commit('one');
    const done = deploy();
    assert.equal(done.code, 0, done.out);
    assert.match(done.out, /The tests passed/);
    assert.equal(linkOf('current'), one);
    assert.equal(linkOf('previous'), null);
    assert.equal(readFileSync(path.join(root, 'current', '.release'), 'utf8').trim(), one);
    assert.equal(await serving(), one);
    assert.match(readFileSync(path.join(state, 'last'), 'utf8'), new RegExp(`^${one} \\S+ ok\\n$`));
    // The tests ran through runuser, as "nobody", with an empty environment.
    assert.match(lines('runuser.log').at(-1), /^-u nobody -- setsid --wait env -i PATH=\/usr\/bin:\/bin HOME=\/nonexistent GAME_DEPLOY_TEST_RUN=\S+ .+ --test$/);
    // The mirror is a bare repository, and nothing half-made is left behind.
    assert.equal(existsSync(path.join(root, 'repo.git', 'HEAD')), true);
    assert.deepEqual(releases(), [one]);
  });

  test('nothing new: a second run changes nothing and says nothing', async () => {
    const restarts = lines('systemctl.log').filter((line) => line === 'restart game').length;
    const done = deploy();
    assert.equal(done.code, 0, done.out);
    assert.equal(done.said, ''); // the timer runs this every 5 minutes: no noise
    assert.equal(lines('systemctl.log').filter((line) => line === 'restart game').length, restarts);
    assert.equal(await serving(), commits.one);
  });

  test('a second commit goes live, the release before it is kept, and both databases are copied first', async () => {
    writeFileSync(path.join(data, 'life.db'), 'pretend this is the database');
    writeFileSync(path.join(data, 'office.db'), 'pretend this is the back office');
    const two = commit('two');
    const done = deploy();
    assert.equal(done.code, 0, done.out);
    assert.equal(linkOf('current'), two);
    assert.equal(linkOf('previous'), commits.one);
    assert.equal(await serving(), two);
    assert.deepEqual(releases(), [commits.one, two].sort());
    const copies = readdirSync(state).filter((name) => name.startsWith('pre-deploy-'));
    assert.equal(copies.length, 1);
    assert.match(copies[0], new RegExp(`^pre-deploy-\\d{8}T\\d{6}Z-${two.slice(0, 8)}\\.db$`));
    assert.equal(readFileSync(path.join(state, copies[0]), 'utf8'), 'pretend this is the database');
    const office = readdirSync(state).filter((name) => name.startsWith('office-pre-deploy-'));
    assert.equal(office.length, 1);
    assert.equal(readFileSync(path.join(state, office[0]), 'utf8'), 'pretend this is the back office');
  });

  test('a commit whose test fails is refused, and the live release stays', async () => {
    const three = commit('three', { tests: 'fail' });
    const done = deploy();
    assert.equal(done.code, 1, done.out);
    assert.match(done.out, /tests of \w{8} failed/);
    assert.match(done.out, /NOT made live/);
    assert.equal(linkOf('current'), commits.two);
    assert.equal(await serving(), commits.two);
    assert.deepEqual(held(), [three]);
    assert.deepEqual(releases(), [commits.one, commits.two].sort()); // no release, and no half-built one either
  });

  test('the same failed commit is not tried again, until --force', async () => {
    const testRuns = lines('runuser.log').length;
    const done = deploy();
    assert.equal(done.code, 0, done.out);
    assert.match(done.out, /on hold/);
    assert.equal(done.out.trim().split('\n').length, 1); // one line, every 5 minutes, is enough
    assert.equal(lines('runuser.log').length, testRuns); // the tests did not run again
    const unpinned = deploy(['--force']);
    assert.equal(unpinned.code, 1);
    assert.match(unpinned.out, /requires --expect/);
    assert.equal(lines('runuser.log').length, testRuns);
    const forced = deploy(['--force', '--expect=' + commits.three]);
    assert.equal(forced.code, 1, forced.out); // it is tried again, and still fails
    assert.ok(lines('runuser.log').length > testRuns);
    assert.deepEqual(held(), [commits.three]); // still one line for it, not two
    assert.equal(await serving(), commits.two);
  });

  test('a commit whose server never becomes healthy is rolled back to the release before', async () => {
    const four = commit('four', { mood: 'crash' });
    // 5 seconds for the new one to answer (it never will), and the script gives the old one twice as long.
    const done = deploy([], { HEALTH_SECONDS: '5' });
    assert.equal(done.code, 1, done.out);
    assert.match(done.out, /The tests passed/);
    assert.match(done.out, /Going back to/);
    assert.match(done.out, /is on hold/);
    assert.equal(linkOf('current'), commits.two);
    assert.equal(linkOf('previous'), commits.one); // as it was before this deploy
    assert.equal(await serving(), commits.two);
    assert.deepEqual(held(), [commits.three, four]); // both stay on hold: neither is tried again
    assert.equal(releases().includes(four), false);
    assert.match(readFileSync(path.join(state, 'last'), 'utf8'), /did not answer, went back to/);
  });

  test('a fix goes live by itself, and takes the hold away', async () => {
    const five = commit('five');
    const done = deploy();
    assert.equal(done.code, 0, done.out);
    assert.equal(await serving(), five);
    assert.equal(linkOf('previous'), commits.two);
    assert.deepEqual(held(), []);
  });

  test('--rollback goes back to the release before, and the timer does not undo it', async () => {
    const done = deploy(['--rollback']);
    assert.equal(done.code, 0, done.out);
    assert.equal(linkOf('current'), commits.two);
    assert.equal(linkOf('previous'), commits.five);
    assert.equal(await serving(), commits.two);
    assert.deepEqual(held(), [commits.five]);
    const timer = deploy(); // what the timer would do five minutes later
    assert.equal(timer.code, 0, timer.out);
    assert.match(timer.out, /on hold/);
    assert.equal(await serving(), commits.two);
  });

  test('--status prints the live commit, the one before, and what is on hold', () => {
    const done = deploy(['--status']);
    assert.equal(done.code, 0, done.out);
    assert.match(done.out, new RegExp(`Live: +${commits.two}`));
    assert.match(done.out, new RegExp(`Before it: +${commits.five}`));
    assert.match(done.out, new RegExp(`On hold: +${commits.five.slice(0, 8)}`));
    assert.match(done.out, /commit of \d{4}-\d{2}-\d{2} {2}two/);
    assert.match(done.out, /Auto-deploy: off/);
    assert.match(done.out, /The game: +running/);
    assert.match(done.out, /It answers: +yes/);
    assert.doesNotMatch(done.out, /not-for-the-tests/); // nothing from the secrets file is ever printed
  });

  test('a new commit after a rollback goes live, and old releases are deleted', async () => {
    const six = commit('six');
    const done = deploy();
    assert.equal(done.code, 0, done.out);
    assert.equal(await serving(), six);
    assert.equal(linkOf('previous'), commits.two);
    assert.deepEqual(held(), []);
    // KEEP_RELEASES=3: the newest three stay (six, five, two). "one" is the oldest and goes.
    assert.deepEqual(releases(), [commits.two, commits.five, six].sort());
  });

  test('a rewritten history requires explicit acceptance, the same reviewed tip and the full DAO wait', async () => {
    git('reset', '--quiet', '--hard', commits.five);
    const seven = commit('seven', { approved: false }); // comes after five and does not contain six
    const done = deploy();
    assert.equal(done.code, 1, done.out);
    assert.match(done.out, /history on GitHub was rewritten/);
    assert.equal(linkOf('current'), commits.six);
    assert.equal(await serving(), commits.six);
    assert.deepEqual(held(), [seven]);
    const again = deploy(); // the timer does not keep failing on it
    assert.equal(again.code, 0, again.out);
    assert.match(again.out, /on hold/);
    const args = ['--force', '--expect=' + seven];
    for (const invalid of ['--expect=', '--expect=' + seven.slice(0, 7), '--expect=' + commits.six]) {
      assert.equal(deploy(['--force', invalid]).code, 1);
    }
    assert.equal(deploy([...args, '--expect=' + seven]).code, 1);
    assert.equal(deploy(['--rollback', '--expect=' + seven]).code, 1);
    const before = { FIXTURE_CLOCK: String(T - 3 * 86400) };
    assert.match(deploy(args, before).out, /waits for a DAO approval/);
    approve('dao/seven', seven, approver);
    assert.match(deploy(args, before).out, /after the Charter's wait/);
    assert.equal(deploy(args, { FIXTURE_CLOCK: String(T - 1) }).code, 0);
    assert.match(deploy(['--status']).out, /after the Charter's wait/);
    assert.match(deploy().out, /on hold/);
    assert.equal(await serving(), commits.six);
    const forced = deploy(args);
    assert.equal(forced.code, 0, forced.out);
    assert.equal(await serving(), seven);
    assert.equal(linkOf('previous'), commits.six);
    assert.deepEqual(held(), []);
  });

  test('two runs never overlap: the second one waits for the lock, then gives up', async () => {
    // Something else holds the lock, the way a deploy that is still running would.
    const holder = spawn('bash', ['-c', 'exec 9> "$0" && flock 9 && exec sleep 60', path.join(state, 'lock')], { stdio: 'ignore' });
    try {
      for (let waited = 0; spawnSync('flock', ['--nonblock', path.join(state, 'lock'), 'true']).status === 0; waited++) {
        assert.ok(waited < 100, 'the lock was never taken');
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      commit('eight', { key: '' });
      const done = deploy([], { LOCK_WAIT: '1' });
      assert.equal(done.code, 1, done.out);
      assert.match(done.out, /Another deploy is running/);
      assert.equal(await serving(), commits.seven); // nothing was deployed meanwhile
    } finally {
      holder.kill('SIGKILL');
    }
  });

  test('only a commit signed by a listed key goes live, even with --force', async () => {
    const stranger = keyOf('stranger-key');
    const signed = { ALLOW_UNSIGNED: '1', SSH_KEYGEN: '/bin/true', GIT: '/bin/true' };
    // "eight" (from the test before) is not signed at all.
    const unsigned = deploy([], signed);
    assert.equal(unsigned.code, 1, unsigned.out);
    assert.match(unsigned.out, /not signed by a key in/);
    assert.equal(await serving(), commits.seven);
    assert.deepEqual(held(), [commits.eight]);
    const forced = deploy(['--force', '--expect=' + commits.eight], signed);
    assert.equal(forced.code, 1, forced.out);
    assert.equal(await serving(), commits.seven, '--force does not skip the signature');
    // Signed, but by a key that is not on the list.
    const nine = commit('nine', { key: stranger });
    const strangers = deploy([], signed);
    assert.equal(strangers.code, 1, strangers.out);
    assert.equal(await serving(), commits.seven);
    assert.ok(held().includes(nine));
    // Signed by the owner's key: live.
    const ten = commit('ten');
    const good = deploy([], signed);
    assert.equal(good.code, 0, good.out);
    assert.match(good.out, /signed by an allowed key/);
    assert.equal(await serving(), ten);
    assert.match(deploy(['--status'], signed).out, /Signatures:\s+required/);
    assert.doesNotMatch(deploy(['--status']).out, /NOT checked|BLOCKED/);
  });

  test('a commit goes live only with a signed DAO approval, after the Charter’s wait', async () => {
    const dao = approver, other = keyOf('other-key');
    const at = (seconds) => ({ FIXTURE_CLOCK: String(seconds), NOW_EPOCH: String(T + 500 * 86400) });
    const live = await serving();
    const eleven = commit('eleven', { approved: false });
    // No approval yet: the game is untouched, nothing goes on hold, and the run is not a failure.
    const none = deploy([], at(T));
    assert.equal(none.code, 0, none.out);
    assert.match(none.out, /waits for a DAO approval/);
    assert.equal(await serving(), live);
    assert.ok(!held().includes(eleven));
    assert.equal(deploy([], at(T)).said, '', 'the timer says it once, not every five minutes');
    assert.equal(deploy(['--force', '--expect=' + eleven], at(T)).code, 0);
    assert.equal(await serving(), live, '--force does not skip the vote');
    // Approvals that do not count: signed by another key, a name that is not its proposal, a kind that cannot change code.
    approve('dao/P-1', eleven, other);
    approve('dao/P-2', eleven, dao, { proposal: 'P-9' });
    approve('dao/P-3', eleven, dao, { kind: 'recall' });
    approve('dao/P-4', eleven, dao, { counted: '' });
    approve('dao/P-7', eleven, dao, { result: 'rejected' });
    approve('dao/P-8', eleven, dao, { result: 'adopted\nResult: rejected' });
    approve('dao/P-9', eleven, signer);
    assert.equal(deploy([], at(T)).code, 0);
    assert.match(deploy(['--status'], at(T)).out, /waits for a DAO approval/);
    assert.equal(await serving(), live);
    // A good approval, dated back a year: the three days still count from when the server first saw it.
    approve('dao/P-5', eleven, dao, { counted: '2026-05-01T12:00:00Z', result: 'adopted, 41 yes, 3 no' });
    const early = deploy([], at(T));
    assert.equal(early.code, 0, early.out);
    assert.match(early.out, /approved by dao\/P-5 \(ordinary\)\. It goes live after the Charter's wait/);
    assert.equal(await serving(), live);
    assert.match(deploy(['--status'], at(T)).out, /DAO votes:\s+required/);
    assert.equal(deploy([], at(T + 3 * 86400 - 60)).code, 0);
    assert.equal(await serving(), live, 'a minute before the wait is over');
    const ready = deploy([], at(T + 3 * 86400));
    assert.equal(ready.code, 0, ready.out);
    assert.match(ready.out, /approved by dao\/P-5 \(ordinary\), and the wait after the vote is over/);
    assert.equal(await serving(), eleven);
    // A change to the Charter waits fourteen days.
    const twelve = commit('twelve', { approved: false });
    approve('dao/P-6', twelve, dao, { kind: 'charter' });
    deploy([], at(T + 10 * 86400));
    assert.equal(deploy([], at(T + 23 * 86400)).code, 0);
    assert.equal(await serving(), eleven, 'ten days after it was first seen, a charter change still waits');
    assert.equal(deploy([], at(T + 24 * 86400)).code, 0);
    assert.equal(await serving(), twelve);
    assert.doesNotMatch(deploy(['--status']).out, /NOT checked|BLOCKED/);
    // A previous release may predate the gate or its approval may have been withdrawn.
    git('tag', '-d', 'dao/P-5');
    assert.equal(deploy([], at(T + 25 * 86400)).code, 0);
    const rollback = deploy(['--rollback'], at(T + 25 * 86400));
    assert.equal(rollback.code, 1, rollback.out);
    assert.match(rollback.out, /Rollback blocked/);
    assert.equal(await serving(), twelve);
  });

  test('before the DAO is live, the owner may release without a vote, only when the server and the commit both say so', async () => {
    const conf = path.join(dir, 'deploy.conf');
    const kept = readFileSync(conf, 'utf8');
    const config = path.join(origin, 'public', 'config.js');
    mkdirSync(path.dirname(config), { recursive: true });
    const live = await serving();
    try {
      // The commit says DAO_LIVE is false, but the server has not opted in: the vote is still needed.
      // Much text follows that line: whoever reads the file must not stop at the line and break off git's writing.
      writeFileSync(config, 'export const DAO_LIVE = false;\n' + '// more settings\n'.repeat(20_000));
      const quiet = commit('owner-off', { approved: false });
      assert.match(deploy([]).out, /waits for a DAO approval/);
      assert.equal(await serving(), live);
      // The administrator opts in. The environment cannot do it for them.
      assert.match(deploy([], { OWNER_RELEASES: '1' }).out, /waits for a DAO approval|^$/);
      assert.equal(await serving(), live, 'OWNER_RELEASES from the environment is ignored');
      writeFileSync(conf, kept + 'OWNER_RELEASES=1\n');
      assert.match(deploy(['--status']).out, /DAO votes:\s+not required while a commit says DAO_LIVE = false/);
      const went = deploy([]);
      assert.equal(went.code, 0, went.out);
      assert.match(went.out, /is an owner release/);
      assert.equal(await serving(), quiet);
      // An unsigned commit is refused all the same.
      const unsigned = commit('owner-unsigned', { approved: false, key: null });
      assert.equal(deploy([]).code, 1);
      assert.equal(await serving(), quiet);
      assert.ok(held().includes(unsigned));
      // The commit that turns the DAO on needs a vote and the wait again, with no change on the server.
      writeFileSync(config, 'export const DAO_LIVE = true;\n');
      commit('dao-on', { approved: false });
      const waits = deploy(['--force', '--expect=' + commits['dao-on']]);
      assert.equal(waits.code, 0, waits.out);
      assert.match(waits.out, /waits for a DAO approval/);
      assert.equal(await serving(), quiet);
    } finally {
      writeFileSync(conf, kept);
    }
  });

  // The new screens (apps/web). The work directory is named after the commit, so nothing of it may stay behind.
  const web = (name, { screens = '', mood = 'well', serverMood = 'well', ...rest } = {}) => {
    mkdirSync(path.join(origin, 'apps', 'web'), { recursive: true });
    for (const folder of ['packages', 'public', 'deploy']) mkdirSync(path.join(origin, folder), { recursive: true });
    writeFileSync(path.join(origin, 'packages', 'rules.js'), '');
    writeFileSync(path.join(origin, 'public', 'page.js'), '');
    writeFileSync(path.join(origin, 'apps', 'web', 'mood.txt'), mood + '\n');
    // A picture folder in the build is not a language: the word lists say which languages there are.
    const words = path.join(origin, 'apps', 'web', 'src', 'locales');
    mkdirSync(words, { recursive: true });
    for (const lang of ['en', 'cs']) writeFileSync(path.join(words, lang + '.po'), '');
    writeFileSync(path.join(origin, 'apps', 'web', 'package-lock.json'), '{}');
    writeFileSync(path.join(origin, 'apps', 'web', 'pages.txt'), '/icons/\n/en/\n/cs/\n/en/games/\n/cs/games/\n/en/games/stars/\n/cs/games/stars/\n/en/half/\n');
    writeFileSync(path.join(origin, 'deploy', 'web-screens.txt'), '# the list\n' + screens);
    return commit(name, { mood: serverMood, ...rest });
  };
  const served = (sha) => readdirSync(path.join(root, 'releases', sha, '.web'), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile()).map((entry) => path.relative(path.join(root, 'releases', sha, '.web'), path.join(entry.parentPath, entry.name))).sort();
  const leftovers = () => readdirSync(path.join(root, 'releases')).filter((name) => name.startsWith('.'));

  test('new screens: with none on the list nothing is built, and a ".web" in the commit is thrown away', async () => {
    mkdirSync(path.join(origin, '.web', 'en'), { recursive: true });
    writeFileSync(path.join(origin, '.web', 'en', 'index.html'), 'smuggled');
    const none = web('web-none', { mood: 'offline' });
    const done = deploy();
    assert.equal(done.code, 0, done.out);
    assert.equal(await serving(), none);
    assert.doesNotMatch(done.out, /Building/);
    assert.equal(existsSync(path.join(root, 'current', '.web')), false);
    assert.match(deploy(['--status']).out, /New screens: none/);
    rmSync(path.join(origin, '.web'), { recursive: true });
  });

  test('new screens: only the listed ones are kept, in every language, and a rollback takes them away', async () => {
    const before = await serving();
    const one = web('web-one', { screens: '/games/   # finished\n' });
    const done = deploy();
    assert.equal(done.code, 0, done.out);
    assert.equal(await serving(), one);
    // Not the door, not the front page, and not the screen below the listed one.
    assert.deepEqual(served(one), ['_app/immutable/start.js', 'cs/games/index.html', 'en/games/index.html']);
    assert.match(deploy(['--status']).out, /New screens: \/games\//);
    assert.deepEqual(leftovers(), []);
    assert.ok(lines('runuser.log').some((line) => /^-u nobody -- setsid --wait env -i PATH=.* ci --ignore-scripts/.test(line)));
    assert.equal(deploy(['--rollback']).code, 0);
    assert.equal(await serving(), before);
    assert.equal(existsSync(path.join(root, 'current', '.web')), false);
    const two = web('web-two', { screens: '/\n/games/stars/' });
    assert.equal(deploy().code, 0);
    assert.deepEqual(served(two), ['_app/immutable/start.js', 'cs/games/stars/index.html', 'cs/index.html', 'en/games/stars/index.html', 'en/index.html']);
  });

  test('new screens: a list or a build that is wrong holds the commit, and the live release stays', async () => {
    const live = await serving();
    for (const [name, options, why] of [
      ['web-list', { screens: '/../../etc/\n' }, /not an address/],
      ['web-word', { screens: 'games\n' }, /not an address/],
      ['web-broken', { screens: '/games/\n', mood: 'broken' }, /build:check failed/],
      ['web-lock', { screens: '/games/\n', mood: 'badlock' }, /package-lock\.json does not fit/],
      ['web-link', { screens: '/games/\n', mood: 'link' }, /something other than plain files/],
      ['web-oversized', { screens: '/games/\n', mood: 'oversized' }, /archive exceeds|build could not be copied/],
      ['web-half', { screens: '/half/\n' }, /\/half\/ was not built in 'cs'/],
    ]) {
      const bad = web(name, options);
      const done = deploy();
      assert.equal(done.code, 1, name + done.out);
      assert.match(done.out, why, name);
      assert.ok(held().includes(bad), name);
      assert.equal(await serving(), live, name);
      assert.equal(existsSync(path.join(root, 'releases', bad)), false, name);
      assert.deepEqual(leftovers(), [], name);
    }
  });

  test('new screens: when npm or its registry is out of reach the commit is not held, and the next run tries again', async () => {
    const live = await serving();
    const away = web('web-offline', { screens: '/games/\n', mood: 'offline' });
    const done = deploy();
    assert.equal(done.code, 1, done.out);
    assert.match(done.out, /could not be downloaded.*The next run tries again/);
    const bare = deploy([], { NPM_BIN: path.join(bin, 'no-npm-here') });
    assert.equal(bare.code, 1, bare.out);
    assert.match(bare.out, /npm .* does not run on this server/);
    assert.equal(held().includes(away), false);
    assert.equal(await serving(), live);
    // Nor is it held when this server ran out of space, or stopped the build itself (no memory left).
    for (const [mood, why] of [['full', /ran out of disk space/], ['killed', /stopped from outside/]]) {
      const sha = web('web-' + mood, { screens: '/games/\n', mood });
      const stopped = deploy();
      assert.equal(stopped.code, 1, stopped.out);
      assert.match(stopped.out, why);
      assert.equal(held().includes(sha), false, mood);
      assert.equal(await serving(), live);
      assert.deepEqual(leftovers(), []);
    }
    const back = web('web-back', { screens: '/games/\n' });
    assert.equal(deploy().code, 0);
    assert.equal(await serving(), back);
  });

  test('new screens: a build that is cut off leaves nothing behind, and one that never ends is held', async () => {
    const live = await serving();
    const slow = web('web-slow', { screens: '/games/\n', mood: 'slow' });
    const run = spawn('bash', [fixture], { env, stdio: 'ignore', detached: true });
    const ended = new Promise((resolve) => run.on('close', resolve));
    const mark = path.join(root, 'releases', '.build-web-' + slow, 'files', '.home', 'slow');
    for (let i = 0; !existsSync(mark) && i < 600; i++) await new Promise((resolve) => setTimeout(resolve, 100));
    const builder = Number(readFileSync(mark, 'utf8'));
    process.kill(-run.pid, 'SIGTERM');
    await ended;
    // The outer script ends at once. The one that holds the lock cleans up: wait for it.
    for (let i = 0; leftovers().length && i < 200; i++) await new Promise((resolve) => setTimeout(resolve, 100));
    assert.deepEqual(leftovers(), []);
    assert.throws(() => process.kill(builder, 0), 'the build was stopped too');
    assert.equal(held().includes(slow), false);
    assert.equal(await serving(), live);
    const late = deploy([], { WEB_TIMEOUT: '3' });
    assert.equal(late.code, 1, late.out);
    assert.match(late.out, /did not finish in 3 seconds/);
    assert.ok(held().includes(slow));
    assert.equal(await serving(), live);
    assert.deepEqual(leftovers(), []);
  });

  test('new screens: a release that does not answer takes its screens away again', async () => {
    const live = await serving();
    const before = served(live);
    const crash = web('web-crash', { screens: '/\n/games/\n', serverMood: 'crash' });
    const done = deploy([], { HEALTH_SECONDS: '5' });
    assert.equal(done.code, 1, done.out);
    assert.match(done.out, /The new screens are built[^]*Back on/);
    assert.equal(await serving(), live);
    assert.deepEqual(served(live), before);
    assert.equal(existsSync(path.join(root, 'releases', crash)), false);
    assert.ok(held().includes(crash));
  });
});

describe('game-backup.sh', { skip: noBash }, () => {
  const setup = () => {
    const dir = newSandbox('backup');
    const paths = { dir, data: path.join(dir, 'data'), backups: path.join(dir, 'backups'), state: path.join(dir, 'state'), envFile: path.join(dir, 'game.env') };
    for (const made of [paths.data, paths.backups, paths.state]) mkdirSync(made);
    script(path.join(dir, 'fake-sqlite3'), FAKE_SQLITE);
    paths.backup = (extra = {}) => {
      const done = spawnSync('bash', [BACKUP], { encoding: 'utf8', timeout: 60_000,
        env: { ...cleanEnv(), ENV_FILE: paths.envFile, DATA_DIR: paths.data, BACKUP_DIR: paths.backups, STATE_DIR: paths.state, SQLITE3: path.join(dir, 'fake-sqlite3'), DAY, ...extra } });
      return { code: done.status, out: `${done.stdout}${done.stderr}` };
    };
    return paths;
  };
  const DAY = '2026-12-13'; // a fixed day for the file name, so midnight can never fall between two steps of a test
  const today = () => `life-${DAY}.db.gz`;

  test('makes today\'s copy, keeps the newest 14, and deletes what is older than two weeks', () => {
    const { data, backups, state, backup } = setup();
    writeFileSync(path.join(data, 'life.db'), 'pretend this is the database'); // no settings file: sqlite is the default
    for (let day = 1; day <= 20; day++) writeFileSync(path.join(backups, `life-2001-01-${String(day).padStart(2, '0')}.db.gz`), 'an older copy');
    // Two of the newer ones are in fact too old, and so is one of the copies game-deploy made.
    for (const name of ['life-2001-01-19.db.gz', 'life-2001-01-20.db.gz']) utimesSync(path.join(backups, name), days(20), days(20));
    writeFileSync(path.join(state, 'pre-deploy-20010101T000000Z-aaaaaaaa.db'), 'old');
    utimesSync(path.join(state, 'pre-deploy-20010101T000000Z-aaaaaaaa.db'), days(20), days(20));
    writeFileSync(path.join(state, 'pre-deploy-20010102T000000Z-bbbbbbbb.db'), 'fresh');
    writeFileSync(path.join(state, 'last'), 'not a copy: must stay');

    const first = backup();
    assert.equal(first.code, 0, first.out);
    assert.equal(first.out.trim().split('\n').length, 1);
    assert.match(first.out, /^Backup saved: .*\.db\.gz/);
    assert.equal(gunzipSync(readFileSync(path.join(backups, today()))).toString(), 'pretend this is the database');
    // 21 files: the newest 14 by name stay (days 08 to 20, and today), then the two that are too old go as well.
    const kept = readdirSync(backups).sort();
    assert.deepEqual(kept, [...Array.from({ length: 11 }, (_, i) => `life-2001-01-${String(i + 8).padStart(2, '0')}.db.gz`), today()]);
    assert.deepEqual(readdirSync(state).sort(), ['last', 'pre-deploy-20010102T000000Z-bbbbbbbb.db']);

    writeFileSync(path.join(data, 'life.db'), 'the database, later the same day');
    assert.equal(backup().code, 0);
    assert.equal(gunzipSync(readFileSync(path.join(backups, today()))).toString(), 'the database, later the same day');
    assert.equal(readdirSync(backups).length, 12); // the same day's copy was replaced, not added
  });

  test('production refuses a missing or misidentified database and unknown storage', () => {
    const { data, backups, envFile, backup } = setup();
    const env = { PIP_REQUIRE_DATABASES: '1' };
    writeFileSync(envFile, 'STORAGE=sqlite\n');
    writeFileSync(path.join(data, 'life.db'), 'fixture');
    assert.match(backup({ PIP_REQUIRE_DATABASES: 'bad' }).out, /Invalid PIP_REQUIRE_DATABASES/);
    const missing = backup(env);
    assert.equal(missing.code, 1);
    assert.match(missing.out, /Required office database/);
    writeFileSync(envFile, 'OFFICE_DB_PATH=' + path.join(data, 'life.db') + '\n');
    assert.match(backup(env).out, /Required games database/);
    writeFileSync(path.join(data, 'office.db'), 'fixture');
    writeFileSync(envFile, 'STORAGE=typo\n');
    assert.match(backup(env).out, /Unknown storage/);
    writeFileSync(envFile, 'STORAGE=firestore\n');
    assert.equal(backup(env).code, 1); // The fake CLI cannot prove integrity.
    assert.deepEqual(readdirSync(backups), []);
  });

  test('retention and interrupted staging cleanup still run without the next database', {
    skip: !has('flock') && 'needs flock',
  }, () => {
    const { data, backups, envFile, state, backup } = setup();
    chmodSync(backups, 0o700);
    writeFileSync(envFile, 'STORAGE=sqlite\n');
    const stage = path.join(backups, '.pair.ABcd1234'), other = path.join(backups, '.pair.unmarked');
    for (const dir of [stage, other, data]) {
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      chmodSync(dir, 0o700);
      writeFileSync(path.join(dir, 'office.db'), 'fixture');
      if (dir !== other) writeFileSync(path.join(dir, 'in-progress'), 'pip-sqlite-stage-v1\n');
    }
    writeFileSync(path.join(stage, 'life.db.gz'), 'unfinished');
    writeFileSync(path.join(stage, 'office.db-wal'), 'partial');
    const link = path.join(backups, '.pair.abcdefgh');
    symlinkSync(data, link);
    const expired = [path.join(backups, 'office-2001-01-03.db.gz'), path.join(backups, 'pair-2001-01-03.sha256'),
      path.join(state, 'pre-deploy-20010103T000000Z-aaa.db')];
    for (const f of expired) { writeFileSync(f, 'expired'); utimesSync(f, days(20), days(20)); }
    const good = path.join(backups, 'office-2001-01-04.db.gz');
    writeFileSync(good, 'previous');
    const run = backup({ PIP_REQUIRE_DATABASES: '1' });
    assert.equal(run.code, 1, run.out);
    assert.match(run.out, /Required games database/);
    assert.ok(!existsSync(stage));
    assert.ok(expired.every(f => !existsSync(f)));
    assert.equal(readFileSync(good, 'utf8'), 'previous');
    assert.equal(readFileSync(path.join(other, 'office.db'), 'utf8'), 'fixture');
    assert.equal(readFileSync(path.join(data, 'office.db'), 'utf8'), 'fixture');
    assert.equal(readlinkSync(link), data);
  });

  test('production validates the entire pair before publishing and retains good archives on a bad input', {
    skip: !['sqlite3', 'gzip', 'cmp', 'flock', 'sha256sum'].every(has) && 'needs sqlite3, gzip, cmp and flock',
  }, () => {
    const { data, backups, envFile, backup } = setup();
    writeFileSync(envFile, 'STORAGE=sqlite\n');
    const sql = (name, query) => {
      const result = spawnSync('sqlite3', [path.join(data, name + '.db'), query], { encoding: 'utf8' });
      assert.equal(result.status, 0, result.stderr);
    };
    sql('office', 'CREATE TABLE ai_calls(n); INSERT INTO ai_calls VALUES(7);');
    sql('life', 'CREATE TABLE mosaics(n); INSERT INTO mosaics VALUES(3);');
    const strict = { PIP_REQUIRE_DATABASES: '1', SQLITE3: 'sqlite3' };
    chmodSync(backups, 0o770);
    assert.match(backup(strict).out, /writable by other users/);
    chmodSync(backups, 0o700);
    const made = backup(strict);
    assert.equal(made.code, 0, made.out);
    assert.match(made.out, /Verified archives.*office life/);
    const all = readdirSync(backups).sort();
    const names = all.filter(t => t.endsWith('.db.gz'));
    assert.equal(names.length, 2);
    const marker = path.join(backups, 'pair-' + DAY + '.sha256');
    const before = readFileSync(marker, 'utf8');
    assert.equal(before, names.slice().reverse().map(name => createHash('sha256').update(readFileSync(path.join(backups, name))).digest('hex') + '  ' + name + '\n').join(''));
    const saved = () => names.map(name => gunzipSync(readFileSync(path.join(backups, name))));
    const original = saved();
    sql('office', 'INSERT INTO ai_calls VALUES(8);');
    sql('life', 'DROP TABLE mosaics;');
    assert.equal(backup(strict).code, 1);
    assert.deepEqual(readdirSync(backups).sort(), all);
    assert.equal(readFileSync(marker, 'utf8'), before);
    assert.deepEqual(saved(), original);
    writeFileSync(envFile, 'STORAGE=firestore\n');
    assert.match(backup(strict).out, /Verified archives.*office\./);
    assert.deepEqual(saved()[0], original[0]);
    assert.notDeepEqual(saved()[1], original[1]);
    assert.ok(!readFileSync(marker, 'utf8').includes('life-'));
  });

  test('does nothing when there is no database, or when games are kept in Firestore', () => {
    const { data, backups, envFile, backup } = setup();
    const none = backup();
    assert.equal(none.code, 0, none.out);
    assert.match(none.out, /nothing to copy/);
    writeFileSync(path.join(data, 'life.db'), 'a leftover file');
    writeFileSync(envFile, 'STORAGE=firestore\n');
    const firestore = backup();
    assert.equal(firestore.code, 0, firestore.out);
    assert.match(firestore.out, /not sqlite/);
    assert.deepEqual(readdirSync(backups), []);
  });

  test('copies the back office too, whatever STORAGE says, and keeps its copies apart', () => {
    const { data, backups, state, envFile, backup } = setup();
    writeFileSync(path.join(data, 'life.db'), 'the games');
    writeFileSync(path.join(data, 'office.db'), 'the sign-ins');
    for (let day = 1; day <= 16; day++) writeFileSync(path.join(backups, `office-2001-01-${String(day).padStart(2, '0')}.db.gz`), 'an older copy');
    writeFileSync(path.join(state, 'office-pre-deploy-20010101T000000Z-aaaaaaaa.db'), 'old');
    utimesSync(path.join(state, 'office-pre-deploy-20010101T000000Z-aaaaaaaa.db'), days(20), days(20));
    const both = backup();
    assert.equal(both.code, 0, both.out);
    assert.equal(both.out.trim().split('\n').length, 2);
    assert.equal(gunzipSync(readFileSync(path.join(backups, `office-${DAY}.db.gz`))).toString(), 'the sign-ins');
    assert.equal(gunzipSync(readFileSync(path.join(backups, today()))).toString(), 'the games');
    // 14 office copies are kept (days 04 to 16, and today); the games' own count is not touched by them.
    assert.equal(readdirSync(backups).filter((n) => n.startsWith('office-')).length, 14);
    assert.deepEqual(readdirSync(state), []);

    // With the games in Firestore, the back office is still a file here and is still copied.
    writeFileSync(path.join(data, 'office.db'), 'the sign-ins, later');
    writeFileSync(envFile, `STORAGE=firestore\nOFFICE_DB_PATH=${path.join(data, 'office.db')}\n`);
    const firestore = backup();
    assert.equal(firestore.code, 0, firestore.out);
    assert.match(firestore.out, /only the back office was copied/);
    assert.equal(gunzipSync(readFileSync(path.join(backups, `office-${DAY}.db.gz`))).toString(), 'the sign-ins, later');
  });

  test('says so, and fails, when the copy cannot be made', () => {
    const { data, backups, backup } = setup();
    writeFileSync(path.join(data, 'life.db'), 'x');
    const done = backup({ SQLITE3: 'false' });
    assert.equal(done.code, 1, done.out);
    assert.match(done.out, /No backup was made today/);
    assert.deepEqual(readdirSync(backups), []); // no half-written file is left behind
    const absent = backup({ SQLITE3: 'no-such-sqlite3-anywhere' });
    assert.equal(absent.code, 1, absent.out);
    assert.match(absent.out, /sqlite3 is not installed/);
  });

  test('with the real sqlite3: the copy is a database that opens and holds the data', { skip: has('sqlite3') ? false : 'needs sqlite3' }, async () => {
    const { DatabaseSync } = await import('node:sqlite');
    const { dir, data, backups, envFile, backup } = setup();
    const dbPath = path.join(data, 'custom.db');
    writeFileSync(envFile, `STORAGE=sqlite\nSQLITE_PATH=${dbPath}\n`);
    const db = new DatabaseSync(dbPath);
    db.exec("CREATE TABLE games (id TEXT PRIMARY KEY); INSERT INTO games VALUES ('L-ABC234')");
    const done = backup({ SQLITE3: 'sqlite3' }); // while the database is still open, as on the server
    db.close();
    assert.equal(done.code, 0, done.out);
    const restored = path.join(dir, 'restored.db');
    writeFileSync(restored, gunzipSync(readFileSync(path.join(backups, today()))));
    const copy = new DatabaseSync(restored);
    assert.deepEqual(copy.prepare('SELECT id FROM games').all().map((row) => row.id), ['L-ABC234']);
    copy.close();
    assert.deepEqual(readdirSync(data).sort(), ['custom.db']); // the copy left nothing behind next to the live file
  });
});

describe('the deploy scripts themselves', { skip: noBash }, () => {
  // Reads vps-setup.sh in without running it, then calls one of its small helpers.
  // "$0" is deliberately not the script: the script runs its main part only when $0 is the script itself.
  const helper = (call) => spawnSync('bash', ['-c', `source "$1" && ${call}`, 'helper', SETUP], { encoding: 'utf8', env: cleanEnv() });
  const meaningful = (text) => text.split('\n').filter((line) => line.trim() && !line.trim().startsWith('#'));

  test('every script is valid bash', () => {
    for (const file of [DEPLOY, BACKUP, SETUP, FETCH]) {
      const done = spawnSync('bash', ['-n', file], { encoding: 'utf8' });
      assert.equal(done.status, 0, `${file}: ${done.stderr}`);
    }
  });

  test('fail2ban watches every SSH port and changes no SSH setting', () => {
    const done = helper('render_fail2ban 22,2222');
    assert.equal(done.status, 0, done.stderr);
    assert.match(done.stdout, /^\[sshd\]\nenabled = true\nbackend = systemd\nport = 22,2222\nmaxretry = 5$/m);
    assert.doesNotMatch(done.stdout, /PasswordAuthentication|PermitRootLogin|bantime = -1/);
  });

  test('vps-setup writes the same Caddy configuration as the example in deploy/Caddyfile', () => {
    const done = helper('render_caddyfile "gameoflife.digital www.gameoflife.digital" 8080');
    assert.equal(done.status, 0, done.stderr);
    assert.deepEqual(meaningful(done.stdout), meaningful(readFileSync(path.join(REPO, 'deploy', 'Caddyfile'), 'utf8')));
    // No access log, ever: the part for the site has no "log" line, so no visitor's address is written down.
    const site = done.stdout.slice(done.stdout.indexOf('gameoflife.digital, www.gameoflife.digital {'));
    assert.match(site, /^gameoflife\.digital, www\.gameoflife\.digital \{\n\tencode zstd gzip$/m);
    assert.doesNotMatch(site, /^\s*log\b/m);
    assert.match(done.stdout, /exclude http\.log\.error/); // and failed requests are not written down either
    const other = helper('render_caddyfile "play.example" 9000');
    assert.match(other.stdout, /^play\.example \{$/m);
    assert.match(other.stdout, /reverse_proxy 127\.0\.0\.1:9000 \{/);
  });

  test('vps-setup can serve the crossroads (malign.io) from the same server, files only', () => {
    const both = helper('render_caddyfile "gameoflife.digital www.gameoflife.digital" 8080 "malign.io www.malign.io"');
    assert.equal(both.status, 0, both.stderr);
    assert.match(both.stdout, /^malign\.io, www\.malign\.io \{$/m);
    assert.match(both.stdout, /root \* \/opt\/game\/current\/crossroads/);
    assert.match(both.stdout, /frame-ancestors 'none'/);
    // the crossroads block has no proxy to the game and no log
    const block = both.stdout.slice(both.stdout.indexOf('malign.io, www.malign.io {'));
    // Style attributes move the drawings; inline style sheets and inline scripts stay refused.
    assert.match(block, /style-src 'self'; style-src-attr 'unsafe-inline';/);
    assert.equal(block.match(/unsafe-inline/g)?.length, 1);
    // Every page may send nothing. Only the worker of the passport's offline copy may ask, and only its own site.
    assert.match(block, /@page not path \/sw\.js\n\s*@worker path \/sw\.js\n/);
    assert.match(block, /header @page Content-Security-Policy "default-src 'self';[^"]*connect-src 'none'/);
    assert.match(block, /header @worker Content-Security-Policy "default-src 'none'; connect-src 'self'"/);
    assert.equal(block.match(/connect-src 'self'/g)?.length, 1);
    assert.match(block, /Permissions-Policy "camera=\(\), microphone=\(\), geolocation=\(\), payment=\(\)"/);
    assert.doesNotMatch(block, /reverse_proxy|^\s*log\b/m);
    const fwd = helper('render_caddyfile "gameoflife.digital" 8080 "malign.io www.malign.io" "malign.me malign.shop malign.tech"');
    assert.match(fwd.stdout, /^malign\.me, malign\.shop, malign\.tech \{$/m);
    assert.match(fwd.stdout, /redir @visit https:\/\/malign\.io\{path\} 302/);
    // the kids' page and the teenagers' page: the same folder of plain files, each name opening its own page
    const all = helper('render_caddyfile "gameoflife.digital" 8080 "malign.io" "spare.example" "malign.me www.malign.me" "malign.tech www.malign.tech" "malign.shop www.malign.shop"');
    assert.equal(all.status, 0, all.stderr);
    assert.match(all.stdout, /^malign\.me, www\.malign\.me \{$/m);
    assert.match(all.stdout, /^malign\.tech, www\.malign\.tech \{$/m);
    const kids = all.stdout.slice(all.stdout.indexOf('malign.me, www.malign.me {'), all.stdout.indexOf('malign.tech, www.malign.tech {'));
    assert.match(kids, /root \* \/opt\/game\/current\/playground/);
    assert.match(kids, /rewrite @home \/garden-moved\.html/); // the garden's old front door
    // without the teenagers' domain the garden stays on its own
    assert.match(helper('render_caddyfile "gameoflife.digital" 8080 "malign.io" "" "malign.me"').stdout, /rewrite @home \/kids\.html/);
    assert.match(kids, /connect-src 'none'/); // the browser is told to allow no sending at all
    assert.match(kids, /style-src 'self';/);
    assert.equal(kids.match(/unsafe-inline/g)?.length, 1, 'only the makers’ folder times its drawings with style attributes');
    assert.doesNotMatch(kids, /reverse_proxy|^\s*log\b/m);
    assert.match(all.stdout.slice(all.stdout.indexOf('malign.tech, www.malign.tech {')), /rewrite @home \/teens\.html/);
    assert.match(all.stdout, /^spare\.example \{$/m);
    assert.match(all.stdout.slice(all.stdout.indexOf('malign.shop, www.malign.shop {')), /rewrite @home \/shop\.html/);
    assert.match(all.stdout.slice(all.stdout.indexOf('malign.io {')), /connect-src 'none'/);
    // without CROSSROADS only the game's own new screens and its page for a lost visitor are plain files
    assert.deepEqual(helper('render_caddyfile "play.example" 9000').stdout.match(/^\s*root \* .*/gm).map((line) => line.trim()),
      ['root * {vars.web_root}', 'root * /opt/game/current/not-found', 'root * /opt/game/current/not-found']);
  });

  test('each playground host serves only its own pages and assets, including direct requests', () => {
    const rendered = helper('render_caddyfile "gameoflife.digital" 8080 "malign.io" "" "malign.me www.malign.me" "malign.tech www.malign.tech" "malign.shop www.malign.shop" "shop.malign.me" "shop.malign.tech" "shop.gameoflife.digital" "kids.malign.io>https://malign.me seniors.gameoflife.digital>https://gameoflife.digital/?slow=1"');
    assert.equal(rendered.status, 0, rendered.stderr);
    const blocks = new Map([...rendered.stdout.matchAll(/^([\w., -]+) \{\n([\s\S]*?)^\}$/gm)].map(([, host, block]) => [host, block]));
    for (const entrance of ['malign.io', 'malign.shop, www.malign.shop']) {
      assert.match(blocks.get(entrance), /redir @go_books "https:\/\/malign\.io\/#books" 302/);
    }
    const shared = ['playground.css', 'night.css', 'christmas.css', 'shell.js', 'install.js', 'shell.css', 'navigation.js', 'flags.js', 'pip-help.js', 'pip-help.css', 'screens.js', 'ring.svg', 'wolf.svg', 'flight.svg', 'season.js', 'life-toy.js', 'read-aloud.js', 'site-words.js', 'fredoka.woff2', 'nunito.woff2', 'berkshire.woff2', 'book-covers.webp', 'words-*.js'];
    const hosts = {
      'malign.me, www.malign.me': ['garden-moved', 'og-kids.jpg', 'garden.webmanifest', 'app-garden-192.png', 'app-garden-512.png', 'our-world.js', 'board-tools.js', 'board-tools.css', 'shared-world.js', 'shared-world.css', 'world-rules.js', 'world-seed.js', 'planet-map.js', 'planet-atlas.js', 'planet-cube.js', 'planet-room.js', 'saved-planets.js', 'nickname.js', 'handle.js', 'life.js', 'duel.js', 'kids-talk.html', 'pip-books.html', 'my-book.js', 'my-book.css', 'pip-riddle.js', 'pip-riddle.css', 'animals.js', 'world.js', 'garden-board.js', 'garden-saves.js', 'welcome.js', 'youth-arcade.js', 'youth-arcade.css', 'hunt.js', 'qr.js'],
      'malign.tech, www.malign.tech': ['teens', 'og-teens.jpg', 'workshop.webmanifest', 'app-workshop-192.png', 'app-workshop-512.png', 'our-world.js', 'board-tools.js', 'board-tools.css', 'shared-world.js', 'shared-world.css', 'world-rules.js', 'world-seed.js', 'planet-map.js', 'planet-atlas.js', 'planet-cube.js', 'planet-room.js', 'saved-planets.js', 'nickname.js', 'handle.js', 'life.js', 'duel.js', 'teens-talk.html', 'garden-saves.js', 'stations.js', 'welcome.js', 'youth-arcade.js', 'youth-arcade.css', 'friend-puzzle.js'],
      'malign.shop, www.malign.shop': ['shop', 'og-shop.jpg'],
      'shop.malign.me': ['ideas', 'animals.js'],
      'shop.malign.tech': ['ideas', 'animals.js'],
      'shop.gameoflife.digital': ['catalogue'],
    };
    for (const [host, [page, ...assets]] of Object.entries(hosts)) {
      let block = blocks.get(host);
      assert.ok(block, host);
      if (page === 'garden-moved') {
        // The makers' pages, for every age, have their own folder and the crossroads' own policy. Nothing else of the
        // crossroads is reachable there, and the rest of the site keeps the stricter one.
        const makers = block.match(/\t@makers path (.+)\n\thandle @makers \{\n[\s\S]*?\n\t\}\n/);
        assert.ok(makers, 'the makers’ folder');
        assert.ok(makers[1].split(' ').every((file) => /^\/makers\/(?:muses\.html|muse-\*\.html|(?:passport|music|artists|heroes|hero-\*|bazi|passport-trip)\.html|bazi-\*\.js|words-\*\.js|[a-z-]+\.(?:css|js|svg|woff2|webmanifest)|app-passport-(?:192|512)\.png)$/.test(file)), makers[1]);
        assert.doesNotMatch(makers[1], /age-answer|crossroads|rooftop|sw\.js/);
        const served = makers[1].split(' ').map((file) => new RegExp('^' + file.replace(/\./g, '\\.').replace('*', '[\\w-]+') + '$'));
        assert.deepEqual(shell(HOME_PAGES).filter((file) => !served.some((one) => one.test('/makers/' + file))), [], 'one file missing here and the worker keeps nothing');
        assert.match(makers[0], /connect-src 'none';.*form-action 'none'/);
        block = block.replace(makers[0], '');
        const worker = block.match(/\t@makers_worker path \/makers\/sw\.js\n\thandle @makers_worker \{\n[\s\S]*?\n\t\}\n/);
        assert.match(worker[0], /default-src 'none'; connect-src 'self'/);
        block = block.replace(worker[0], '');
      }
      if (page === 'teens') {
        // The garden's folder: its page, the files that page loads, and games 8 to 12. None of the pages that stay on malign.me.
        const garden = block.match(/\t@garden_bare \{[\s\S]*?\t@garden_files path (.+)\n[\s\S]*?\t@garden_arcade path (.+)\n[\s\S]*?\n\t\}\n/);
        assert.ok(garden, 'the garden’s folder');
        assert.ok(garden[1].split(' ').every((file) => /^\/garden\/(?:words-\*\.js|[a-z0-9-]+\.(?:css|js|svg|woff2|webp|jpg|webmanifest)|app-garden-(?:192|512)\.png)$/.test(file)), garden[1]);
        assert.equal(garden[2].split(' ').length, 10);
        assert.equal((garden[0].match(/\bfile_server\b/g) || []).length, 3);
        block = block.replace(garden[0], '');
        // The full games' folder: files of the crossroads under the crossroads' own policy, and every file its worker keeps.
        const games = block.match(/\t@games_bare \{[\s\S]*?\t@games path (.+)\n[\s\S]*?\t@games_worker path \/games\/sw\.js\n\thandle @games_worker \{\n[\s\S]*?\n\t\}\n/);
        assert.ok(games, 'the games’ folder');
        assert.deepEqual(games[1].split(' ').sort(), [...shell(GAME_PAGES).filter((file) => file !== 'games.html'), 'words-*.js'].map((file) => '/games/' + file).sort(), 'one file missing here and the worker keeps nothing');
        assert.equal((games[0].match(/connect-src 'none';.*form-action 'none'/g) || []).length, 2);
        assert.match(games[0], /default-src 'none'; connect-src 'self'/);
        assert.equal((games[0].match(/\bfile_server\b/g) || []).length, 3);
        block = block.replace(games[0], '');
      }
      assert.match(block, /connect-src 'none';.*form-action 'none'/, host);
      assert.doesNotMatch(block, /reverse_proxy|unsafe-inline|^\s*log\b/m, host);
      assert.ok(block.includes(`rewrite @home /${page}.html`), host);
      assert.ok(block.includes(`@home path / /index.html${host.startsWith('shop.') ? ' /shop.html' : page === 'garden-moved' ? ' /kids.html' : ''}\n`), host);
      assert.match(block, /handle @permitted \{\s+root \* \/opt\/game\/current\/playground\s+file_server\s+\}/);
      assert.match(block, /handle \{\s+respond 404\s+\}/, host);
      const allowed = block.match(/@permitted path (.+)/)[1].split(' ');
      const pages = page === 'catalogue' ? ['shop.js'] : [page + '.html', page + '.js', 'community.html', 'community.js', 'community-page.js'];
      const served = page === 'catalogue' ? shared.filter((name) => name !== 'words-*.js') : shared;
      assert.deepEqual(allowed.sort(), [...pages, ...served, ...assets].map((s) => '/' + s).sort(), host);
      if (host.includes('malign.me') || host.includes('malign.tech')) {
        const age = host.includes('malign.me') ? 'kids' : 'teens';
        const home = age === 'kids' ? 'malign.me' : 'malign.tech';
        assert.ok(block.includes(`redir @go_forum "https://${home}/${age}-talk.html" 302`));
        assert.ok(block.includes(`redir @go_music "https://malign.io/music.html#view-${age}" 302`));
        assert.ok(block.includes(`redir @go_wiki "https://malign.io/map.html#${age}" 302`));
        assert.doesNotMatch(block, /gameoflife\.digital|#(?:view-)?(?:adults|seniors)|\{(?:uri|query)\}/);
      }
      if (page === 'catalogue') {
        assert.match(block, /@catalogue path \/catalogue\.html \/catalogue\.js \/dao-cover\.jpg \/words-\*\.js\s+handle @catalogue \{\s+root \* \/opt\/game\/current\/shop-adults\s+file_server\s+\}/);
      } else assert.doesNotMatch(block, /catalogue|shop-adults/);
      if (page === 'garden-moved') {
        assert.match(block, /handle @library \{\s+root \* \/var\/lib\/game-library\/published\s+file_server/);
        const books = Object.keys(JSON.parse(readFileSync(path.join(REPO, 'tools/library/published.json'), 'utf8'))).sort();
        const pattern = block.match(/@library path_regexp library (.+)/)[1];
        for (const book of books) assert.match(book, /^[A-Za-z0-9_-]+\.pdf$/);
        assert.equal(pattern, `^/books/(${books.map((book) => book.slice(0, -4)).join('|')})[.]pdf$`);
        const pdf = new RegExp(pattern);
        for (const book of books) assert.match('/books/' + book, pdf);
        for (const bad of [
          '/books/', '/books/unpublished.pdf', '/books/.private.pdf', '/books/sub/book.pdf',
          '/books/import.zip', '/books/catalogue.json', '/private/title.pdf',
          '/books/The-Little-Book-of-Pip-en.pdf', '/books/The-Little-Book-of-Pip-EN-draft.pdf',
          '/books/The-Little-Book-of-Pip-EN.pdf.bak', '/books/The-Little-Book-of-Pip-ENxpdf',
        ]) assert.doesNotMatch(bad, pdf);
      } else assert.doesNotMatch(block, /@library|game-library/);
      // The garden and the workshop also serve games 8 to 12: exactly ten plain files from the game's public folder.
      if (page === 'garden-moved' || page === 'teens') {
        const games = ['falling', 'beat', 'mail', 'comet', 'seed'].flatMap((id) => ['/arcade-' + id + '.js', '/arcade-' + id + '.css']);
        assert.deepEqual(block.match(/@arcade path (.+)/)[1].split(' ').sort(), games.sort(), host);
        assert.match(block, /handle @arcade \{\s+root \* \/opt\/game\/current\/public\s+file_server\s+\}/);
        for (const file of games) assert.ok(existsSync(path.join(REPO, 'public', file)), file);
      } else assert.doesNotMatch(block, /@arcade/);
      // Two more for the page behind an address that leads nowhere: its style and script, and the page itself.
      assert.equal((block.match(/root \* \/opt\/game\/current\/not-found\n/g) || []).length, 2, host);
      assert.match(block, /@lost_files path \/not-found\.css \/not-found\.js\n/, host);
      const servers = 2 + (page === 'garden-moved' || page === 'catalogue' ? 2 : 1) + (page === 'garden-moved' || page === 'teens' ? 1 : 0);
      assert.equal((block.match(/\bfile_server\b/g) || []).length, servers, 'no unrestricted file server');
      if (page === 'garden-moved' || page === 'teens') assert.ok(block.includes(`redir @go_shop "https://shop.${host.split(',')[0]}" 302`));
    }
    for (const alias of ['kids.malign.io', 'seniors.gameoflife.digital']) {
      const block = blocks.get(alias);
      assert.ok(block.includes('method GET HEAD') && block.includes('path_regexp ^/[A-Za-z0-9._/-]*$'));
    }
    assert.match(blocks.get('kids.malign.io'), /redir @visit https:\/\/malign\.me\{path\} 302/);
    assert.match(blocks.get('seniors.gameoflife.digital'), /redir @visit https:\/\/gameoflife\.digital\{path\} 302/, 'also when the server remembers ?slow=1');
  });

  test('every file a playground page loads is served on its host', () => {
    // A page whose script imports a file the host does not list loads with an empty board (21 Dec 2026: welcome.js).
    const rendered = helper('render_caddyfile "gameoflife.digital" 8080 "malign.io" "" "malign.me www.malign.me" "malign.tech www.malign.tech" "malign.shop www.malign.shop" "shop.malign.me" "shop.malign.tech" "shop.gameoflife.digital"');
    assert.equal(rendered.status, 0, rendered.stderr);
    const blocks = new Map([...rendered.stdout.matchAll(/^([\w., -]+) \{\n([\s\S]*?)^\}$/gm)].map(([, host, block]) => [host, block]));
    const pages = { 'malign.me, www.malign.me': 'garden-moved', 'malign.tech, www.malign.tech': 'teens', 'malign.shop, www.malign.shop': 'shop', 'shop.malign.me': 'ideas', 'shop.malign.tech': 'ideas', 'shop.gameoflife.digital': 'catalogue' };
    const loads = (file) => {
      // Type comments such as import('./arcade-types.js') load nothing, so comments are left out.
      const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
      const found = file.endsWith('.html')
        ? [...text.matchAll(/<(?:script|img|source)\b[^>]*\bsrc="([^"]+)"|<link\b[^>]*\bhref="([^"]+)"/g)].map((m) => m[1] || m[2])
        : file.endsWith('.css') ? [...text.matchAll(/url\(\s*['"]?([^'")]+)/g)].map((m) => m[1])
        : [...text.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => m[1]);
      return found.filter((ref) => !/^(?:[a-z]+:|\/\/|#|\/$)/.test(ref)).map((ref) => '/' + path.posix.normalize(ref.replace(/^\.\//, '').replace(/^\//, '')).split(/[?#]/)[0]);
    };
    for (const [host, page] of Object.entries(pages)) {
      const block = blocks.get(host);
      const served = new Map();
      for (const [, list, root] of block.matchAll(/@\w+ path ([^\n]+)\n\thandle @\w+ \{\s+root \* \/opt\/game\/current\/([\w-]+)/g)) {
        for (const file of list.split(' ')) served.set(file, root);
      }
      const start = '/' + page + '.html';
      const queue = [start], seen = new Set();
      while (queue.length) {
        const file = queue.shift();
        if (seen.has(file)) continue;
        seen.add(file);
        assert.ok(served.has(file), `${host} loads ${file} but does not serve it`);
        const local = path.join(REPO, served.get(file), file);
        assert.ok(existsSync(local), local);
        if (/\.(?:html|js|css)$/.test(file)) queue.push(...loads(local));
      }
      assert.ok(seen.size > 3, host);
    }
    // The garden loads the same way from its folder.
    const garden = new Set(blocks.get('malign.tech, www.malign.tech').match(/@garden_(?:files|arcade) path [^\n]+/g).flatMap((line) => line.split(' ').slice(2)));
    const queue = loads(path.join(REPO, 'playground/kids.html')), seen = new Set();
    while (queue.length) {
      const file = queue.shift();
      if (seen.has(file)) continue;
      seen.add(file);
      assert.ok(garden.has('/garden' + file), `the garden loads ${file} but its folder does not serve it`);
      if (/\.(?:js|css)$/.test(file)) queue.push(...loads(path.join(REPO, file.startsWith('/arcade-') ? 'public' : 'playground', file)));
    }
    assert.ok(seen.size > 20);
  });

  test('the handover lists every configured host once and rejects conflicting roles', { skip: !has('python3') && 'needs python3' }, () => {
    const check = spawnSync('bash', ['deploy/handover.sh', 'names'], { cwd: REPO, encoding: 'utf8' });
    assert.equal(check.status, 0, check.stderr);
    const sites = ['malign.me', 'malign.tech', 'malign.io', 'malign.shop', 'gameoflife.digital'];
    const hosts = [...sites, ...sites.map(site => 'www.' + site), ...sites.map(site => 'raven.' + site), ...sites.map(site => 'passport.' + site),
      'crypto.gameoflife.digital', 'forum.gameoflife.digital', 'wiki.gameoflife.digital', 'shop.gameoflife.digital',
      'shop.malign.me', 'shop.malign.tech', 'seniors.gameoflife.digital', 'dao.gameoflife.digital',
      ...['kids', 'teens', 'adults', 'seniors'].flatMap((a) => [a + '.malign.io', a + '.malign.shop'])];
    assert.deepEqual(check.stdout.trim().split('\n').sort(), hosts.sort());
    const conflict = spawnSync('python3', ['deploy/setup.py', '--list-hosts', '--domains', 'gameoflife.digital', '--kids', 'malign.me', '--forum', 'malign.me'], { cwd: REPO, encoding: 'utf8' });
    assert.equal(conflict.status, 1);
    assert.match(conflict.stdout, /more than one role/);
  });

  test('vps-setup tells a good Node version and a good site name from a bad one', () => {
    const yes = (call) => assert.equal(helper(call).status, 0, call);
    const no = (call) => assert.notEqual(helper(call).status, 0, call);
    yes('version_ge v22.13.0 22.13.0'); yes('version_ge 22.22.0+dfsg-1ubuntu1 22.13.0'); yes('version_ge v24.1.0 22.13.0');
    no('version_ge v22.12.9 22.13.0'); no('version_ge 18.19.1+dfsg-6ubuntu5 22.13.0'); no('version_ge "(none)" 22.13.0'); no('version_ge "" 22.13.0');
    yes('valid_domain gameoflife.digital'); yes('valid_domain www.gameoflife.digital');
    no('valid_domain https://gameoflife.digital'); no('valid_domain "gameoflife.digital {"'); no('valid_domain localhost'); no('valid_domain 1.2.3.4');
  });

  test('SSH hardening defaults on only with a valid, unrestricted personal key', { skip: !has('ssh-keygen') }, () => {
    const dir = newSandbox('keys');
    const file = path.join(dir, 'authorized_keys');
    const setting = () => helper(`ssh_default "${file}"`).stdout.trim();
    assert.equal(setting(), '0');
    const key = path.join(dir, 'login');
    const made = spawnSync('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', 'fixture', '-f', key]);
    assert.equal(made.status, 0);
    const pub = readFileSync(key + '.pub', 'utf8').trim();
    writeFileSync(file, `# comment\n${pub} #hostinger-managed-key\ncommand="false" ${pub}\nssh-ed25519 AAAAinvalid\n`);
    assert.equal(setting(), '0');
    writeFileSync(file, pub); // valid even without a final newline
    assert.equal(setting(), '1');
    assert.equal(helper(`HARDEN_SSH=0; echo "\${HARDEN_SSH:-$(ssh_default "${file}")}"`).stdout.trim(), '0');
    chmodSync(file, 0o666);
    assert.equal(setting(), '0');
    chmodSync(file, 0o600);
    chmodSync(dir, 0o770);
    assert.equal(setting(), '0');
  });

  test('SSH hardening preserves recovery paths when OpenSSH cannot use the root key by itself', () => {
    const config = 'permitrootlogin without-password\npubkeyauthentication yes\nauthenticationmethods any\nauthorizedkeysfile .ssh/authorized_keys .ssh/authorized_keys2';
    const allowed = value => helper(`root_key_login_enabled '${value}'`).status === 0;
    assert.ok(allowed(config));
    assert.ok(allowed(config.replace('without-password', 'yes').replace('any', 'publickey')));
    assert.ok(!allowed(config.replace('without-password', 'no')));
    assert.ok(!allowed(config.replace('yes', 'no')));
    assert.ok(!allowed(config.replace('any', 'publickey,password')));
    assert.ok(!allowed(config.replace('.ssh/authorized_keys ', '')));
  });

  test('setup verifies the exact signed checkout, independent of Git index flags and ignores', { skip }, () => {
    const dir = newSandbox('setup-trust');
    const repo = path.join(dir, 'repo');
    const git = (...args) => {
      const result = spawnSync('git', args, { cwd: repo, env: { ...process.env, ...GIT_ENV }, encoding: 'utf8' });
      assert.equal(result.status, 0, result.stderr);
    };
    mkdirSync(repo);
    git('init', '--quiet', '--initial-branch=main');
    const signer = path.join(dir, 'signer');
    const allowed = path.join(dir, 'allowed_signers');
    const dao = path.join(dir, 'dao_approvers');
    for (const [key, file] of [[signer, allowed], [path.join(dir, 'approver'), dao]]) {
      const made = spawnSync('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', 'fixture', '-f', key]);
      assert.equal(made.status, 0);
      writeFileSync(file, `fixture namespaces="git" ${readFileSync(`${key}.pub`, 'utf8')}`);
    }
    const check = (status) => {
      const result = helper(`verify_setup_checkout "${repo}" "${dir}"`);
      assert.equal(result.status, status, result.stderr);
      if (status === 0) assert.match(result.stdout, /^[a-f0-9]{40}\n$/);
    };
    const tool = path.join(repo, 'game-deploy.sh');
    writeFileSync(tool, 'echo safe\n');
    writeFileSync(path.join(repo, '.gitignore'), 'extra\n');
    git('add', '-A');
    git('commit', '--quiet', '-m', 'unsigned');
    check(1);
    git('-c', 'gpg.format=ssh', '-c', `user.signingkey=${signer}`, 'commit', '--quiet', '-S', '--allow-empty', '-m', 'verified');
    check(0);
    chmodSync(allowed, 0o666);
    check(1);
    chmodSync(allowed, 0o600);
    writeFileSync(tool, 'echo edit\n');
    check(1);
    git('add', '-A');
    check(1);
    git('reset', '--quiet', '--hard');
    git('update-index', '--assume-unchanged', 'game-deploy.sh');
    writeFileSync(tool, 'echo edit\n');
    check(1);
    writeFileSync(tool, 'echo safe\n');
    check(0);
    const extra = path.join(repo, 'extra');
    writeFileSync(extra, 'ignored extra');
    check(1);
    rmSync(extra);
    chmodSync(tool, 0o755);
    check(1);
    rmSync(tool);
    symlinkSync(dao, tool);
    check(1);
    rmSync(tool);
    writeFileSync(tool, 'echo safe\n');
    check(0);
    writeFileSync(allowed, readFileSync(dao));
    check(1);
  });
});

// A last safety net: whatever happened above, leave no directory behind.
process.on('exit', () => { for (const dir of sandboxes) rmSync(dir, { recursive: true, force: true }); });

describe('fetch-backup.sh, with stand-ins for ssh and gpg', { skip: noBash || (['tar', 'gzip', 'flock', 'sha256sum'].every(has) ? false : 'needs tar and gzip') }, () => {
  const setup = () => {
    const dir = newSandbox('fetch');
    const server = path.join(dir, 'server');
    const bin = path.join(dir, 'bin');
    const dest = path.join(dir, 'dest');
    for (const made of [server, bin]) mkdirSync(made);
    // "ssh" runs the same remote command against a local directory.
    script(path.join(bin, 'ssh'), '#!/bin/bash\ncd "$FAKE_SERVER" && exec bash -c "${@: -1:1}"\n');
    // "gpg" copies; the last two arguments are the output and the input.
    script(path.join(bin, 'gpg'), '#!/bin/bash\n[[ " $* " == *" --symmetric "* ]] || exit 1\ncp -- "${@: -1:1}" "${@: -2:1}"\n');
    const fetchIt = (extra = {}) => {
      const body = readFileSync(FETCH, 'utf8').replace('cd /var/backups/game\n', 'cd "$FAKE_SERVER"\n');
      const copy = path.join(dir, 'fetch.sh');
      writeFileSync(copy, body);
      const done = spawnSync('bash', [copy, 'root@server.example'], { encoding: 'utf8',
        env: { ...cleanEnv(), PATH: `${bin}:${process.env.PATH || '/usr/bin:/bin'}`, FAKE_SERVER: server, DEST: dest, XDG_RUNTIME_DIR: dir, KNOWN_HOSTS: '', ...extra } });
      return { code: done.status, out: done.stdout + done.stderr };
    };
    const put = (name) => writeFileSync(path.join(server, name), gzipSync(name));
    const complete = (stamp, names = ['office', 'life']) => {
      const inventory = names.map(name => {
        const f = name + '-' + stamp + '.db.gz';
        return createHash('sha256').update(readFileSync(path.join(server, f))).digest('hex') + '  ' + f + '\n';
      }).join('');
      writeFileSync(path.join(server, 'pair-' + stamp + '.sha256'), inventory);
    };
    return { dir, dest, fetchIt, put, complete };
  };
  const day = (n) => days(n).toISOString().slice(0, 10);

  test('saves one encrypted file with the newest copy of each database, and forgets copies older than two weeks', () => {
    const { dir, dest, fetchIt, put, complete } = setup();
    for (const n of [0, 1]) { put(`life-${day(n)}.db.gz`); put(`office-${day(n)}.db.gz`); }
    complete(day(0));
    mkdirSync(dest);
    const old = path.join(dest, 'game-2020-01-01.tar.gpg');
    writeFileSync(old, 'old');
    utimesSync(old, days(20), days(20));
    const done = fetchIt();
    assert.equal(done.code, 0, done.out);
    assert.deepEqual(readdirSync(dest), [`game-${day(0)}.tar.gpg`]);
    assert.match(done.out, new RegExp(`life-${day(0)}.*office-${day(0)}`));
    assert.deepEqual(readdirSync(dir).filter((name) => name.startsWith('game-backup.')), []); // no open copy stays behind
  });

  test('fetch requires one current pair unless the operator chose Firestore explicitly', () => {
    const { dest, fetchIt, put } = setup();
    put(`life-${day(0)}.db.gz`);
    assert.match(fetchIt().out, /Required office backup/);
    put(`office-${day(1)}.db.gz`);
    assert.match(fetchIt().out, /dates differ/);
    assert.deepEqual(readdirSync(dest), []);
    const office = setup();
    office.put(`office-${day(0)}.db.gz`);
    assert.match(office.fetchIt().out, /Required games backup/);
    office.complete(day(0), ['office']);
    assert.equal(office.fetchIt({ PIP_FETCH_STORAGE: 'firestore' }).code, 0);
    const future = setup();
    future.put(`life-${day(-2)}.db.gz`);
    assert.match(future.fetchIt().out, /Invalid backup date/);
  });

  test('transfer rejects an interrupted same-day replacement and a missing manifest', () => {
    const { dir, dest, fetchIt, put, complete } = setup();
    const office = 'office-' + day(0) + '.db.gz';
    put(office);
    put('life-' + day(0) + '.db.gz');
    assert.match(fetchIt().out, /Missing completed backup manifest/);
    complete(day(0));
    writeFileSync(path.join(dir, 'server', office), gzipSync('same date, different run'));
    assert.match(fetchIt().out, /manifest mismatch/);
    assert.deepEqual(readdirSync(dest), []);
  });

  test('fails when the nightly backup has stopped, is damaged or is missing', () => {
    const stopped = setup();
    stopped.put(`life-${day(5)}.db.gz`);
    const late = stopped.fetchIt();
    assert.equal(late.code, 1, late.out);
    assert.match(late.out, /nightly backup has stopped/);
    const broken = setup();
    writeFileSync(path.join(broken.dir, 'server', `life-${day(0)}.db.gz`), 'not gzip');
    assert.match(broken.fetchIt().out, /is damaged/);
    const none = setup().fetchIt();
    assert.equal(none.code, 1, none.out);
    assert.match(none.out, /There is no backup on the server/);
  });
});
