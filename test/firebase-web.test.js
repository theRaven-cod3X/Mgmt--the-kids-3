import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../scripts/firebase-web.mjs', import.meta.url));
const project = 'pip-the-bot-dbd88';

// Only our fake executable is on PATH. It models Firebase CLI 16's JSON responses.
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'vn-apps-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'adult.env'), trace = join(dir, 'calls');
  writeFileSync(join(dir, 'npx'), '#!' + process.execPath + '\n' + String.raw`
const fs = require('node:fs'), assert = require('node:assert/strict');
const { TEST, TRACE, PROJECT } = process.env;
const [yes, version, action, ...args] = process.argv.slice(2);
fs.appendFileSync(TRACE, action + '\n');
assert.equal(yes, '-y');
assert.equal(version, 'firebase-tools@latest');
assert.equal(fs.statSync('.').mode & 0o777, 0o700);
assert.equal(process.env.FIREBASE_DEBUG_PATH, process.cwd());
assert.equal(fs.readlinkSync('firebase-debug.log'), require('node:os').devNull);
assert.equal(JSON.parse(fs.readFileSync('.firebaserc')).projects.default, PROJECT);
assert.deepEqual(args.splice(-4), ['--project', PROJECT, '--json', '--non-interactive']);
const game = { displayName: 'VIOLET NIGHT', appId: '1:123:web:game', platform: 'WEB', projectId: PROJECT, state: 'ACTIVE' };
const pip = { ...game, displayName: 'PIP-THE-BOT', appId: '1:123:web:pip' };
const reply = result => console.log(JSON.stringify({ status: 'success', result }));
console.error('PRIVATE-RESPONSE');
if (action === 'apps:list') {
  assert.deepEqual(args, ['WEB']);
  if (TEST === 'auth-failed') { console.log('PRIVATE-RESPONSE'); process.exit(1); }
  const apps = [pip, { ...game, displayName: 'Other app', appId: '1:123:web:other' }, game];
  switch (TEST) {
    case 'empty': apps.length = 0; break;
    case 'missing-game': apps.pop(); break;
    case 'missing-pip': apps.shift(); break;
    case 'pip-spaces': pip.displayName = 'Pip the Bot'; break;
    case 'duplicate': apps.push({ ...game }); break;
    case 'lookalike-game': apps.push({ ...game, displayName: ' Violet-Night ' }); break;
    case 'lookalike-pip': apps.push({ ...pip, displayName: 'PiP   the_Bot' }); break;
    case 'duplicate-pip': apps.push({ ...pip, displayName: 'Pip the Bot' }); break;
    case 'wrong-case': game.displayName = game.displayName.toLowerCase(); break;
    case 'public-title': game.displayName = 'PIP the Bot LLM'; break;
    case 'wrong-project': game.projectId = 'other'; break;
    case 'foreign-pip': pip.projectId = 'other'; break;
    case 'deleted': game.state = 'DELETED'; break;
    case 'inactive': delete pip.state; break;
    case 'native': pip.platform = 'ANDROID'; break;
    case 'bad-id': game.appId = '1:123:ios:game'; break;
    case 'same-id': pip.appId = game.appId; break;
    case 'mixed': pip.appId = '1:999:web:pip'; break;
    case 'unsafe': pip.appId += '\nBAD=1'; break;
  }
  reply(apps);
} else {
  assert.equal(action, 'apps:sdkconfig');
  assert.deepEqual(args, ['WEB', game.appId]);
  const sdkConfig = { appId: game.appId, projectId: PROJECT, authDomain: PROJECT + '.firebaseapp.com',
    messagingSenderId: '123', apiKey: 'fixture-only-'.repeat(2) };
  if (TEST === 'mismatch') sdkConfig.appId = pip.appId;
  if (TEST === 'sender') sdkConfig.messagingSenderId = '456';
  if (TEST === 'injection') sdkConfig.apiKey += '\nBAD=1';
  if (TEST === 'wrong-domain') sdkConfig.authDomain += '.invalid';
  reply({ sdkConfig });
}
`, { mode: 0o700 });
  const calls = () => existsSync(trace) ? readFileSync(trace, 'utf8').trim().split('\n') : [];
  const run = (TEST, args = ['--apply', '--output', file]) => {
    const r = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', timeout: 15000,
      env: { PATH: dir, TMPDIR: dir, TRACE: trace, TEST, PROJECT: project } });
    assert.ifError(r.error);
    assert.doesNotMatch(r.stdout + r.stderr, /PRIVATE-RESPONSE|fixture-only-|1:\d+:web:|FIREBASE_AUTH_/);
    assert.ok(!readdirSync(dir).some(f => f.startsWith('.violet-night-')));
    return r;
  };
  return { dir, file, run, calls };
}

test('the offline plan and invalid options never invoke Firebase', t => {
  const { file, run, calls } = fixture(t);
  const plan = run('', []);
  assert.equal(plan.status, 0);
  assert.ok(plan.stdout.includes(project));
  for (const args of [['--apply'], ['--output', file], ['--apply', '--output', 'relative.env'], ['--project', 'other'],
    ['--check', '--output', file], ['--check', '--apply', '--output', file]]) {
    assert.equal(run('', args).status, 1);
  }
  assert.deepEqual(calls(), []);
  assert.equal(existsSync(file), false);
});

test('read-only check confirms both roles without fetching either SDK configuration', t => {
  const { file, run, calls } = fixture(t);
  assert.equal(run('', ['--check']).status, 0);
  assert.equal(run('pip-spaces', ['--check']).status, 0);
  assert.equal(run('missing-pip', ['--check']).status, 1);
  assert.deepEqual(calls(), ['apps:list', 'apps:list', 'apps:list']);
  assert.equal(existsSync(file), false);
});

test('export uses the adult SDK settings and the separate Pip ID without overwriting', t => {
  const { file, run, calls } = fixture(t);
  assert.equal(run('').status, 0);
  assert.deepEqual(calls(), ['apps:list', 'apps:sdkconfig']);
  assert.equal(lstatSync(file).mode & 0o777, 0o600);
  const saved = readFileSync(file, 'utf8');
  assert.equal(saved, 'FIREBASE_AUTH_PROJECT_ID=' + project + '\nFIREBASE_AUTH_APP_ID=1:123:web:game\nFIREBASE_AUTH_WEB_API_KEY=' +
    'fixture-only-'.repeat(2) + '\nPIP_FIREBASE_APP_ID=1:123:web:pip\n');
  assert.equal(run('').status, 1);
  assert.equal(readFileSync(file, 'utf8'), saved);
  assert.equal(run('pip-spaces', ['--apply', '--output', file + '.next']).status, 0);
  assert.equal(readFileSync(file + '.next', 'utf8'), saved);
  assert.deepEqual(calls().slice(2), ['apps:list', 'apps:sdkconfig']);
});

test('neither missing nor ambiguous apps ever cause registration or configuration retrieval', t => {
  for (const key of ['empty', 'missing-game', 'missing-pip', 'duplicate', 'duplicate-pip', 'lookalike-game', 'lookalike-pip',
    'wrong-case', 'public-title', 'wrong-project', 'foreign-pip', 'inactive', 'deleted', 'native', 'bad-id', 'same-id', 'mixed', 'unsafe', 'auth-failed']) {
    const { run, calls, file } = fixture(t);
    assert.equal(run(key).status, 1, key);
    assert.equal(existsSync(file), false, key);
    assert.deepEqual(calls(), ['apps:list'], key);
  }
});

test('mismatched and unsafe SDK configuration stays out of the private file', t => {
  for (const key of ['mismatch', 'sender', 'injection', 'wrong-domain']) {
    const { run, calls, file } = fixture(t);
    assert.equal(run(key).status, 1, key);
    assert.equal(existsSync(file), false, key);
    assert.deepEqual(calls(), ['apps:list', 'apps:sdkconfig'], key);
  }
});

test('Git worktrees and links are refused before contacting Firebase', t => {
  const { dir, file, run, calls } = fixture(t);
  const repo = join(dir, 'checkout');
  mkdirSync(repo);
  writeFileSync(join(repo, '.git'), 'gitdir: elsewhere');
  symlinkSync(join(dir, 'missing.env'), file);
  symlinkSync(repo, join(dir, 'alias'));
  for (const target of [file, join(repo, 'out.env'), join(dir, 'alias', 'out.env')]) {
    assert.equal(run('', ['--apply', '--output', target]).status, 1);
  }
  assert.deepEqual(calls(), []);
  assert.equal(lstatSync(file).isSymbolicLink(), true);
});
