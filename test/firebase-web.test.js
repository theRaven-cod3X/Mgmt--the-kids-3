import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../scripts/firebase-web.mjs', import.meta.url));
const project = 'pip-the-bot-dbd88';

// Only our fake executable is on PATH. It models Firebase CLI 16's JSON envelopes and stdio MCP responses.
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'vn-register-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'adult.env'), trace = join(dir, 'calls');
  writeFileSync(join(dir, 'npx'), '#!' + process.execPath + '\n' + String.raw`
const fs = require('node:fs'), assert = require('node:assert/strict');
const { TEST, TRACE, PROJECT } = process.env;
const [yes, version, action, ...args] = process.argv.slice(2);
assert.equal(yes, '-y');
assert.equal(version, 'firebase-tools@latest');
assert.equal(fs.statSync('.').mode & 0o777, 0o700);
assert.equal(process.env.FIREBASE_DEBUG_PATH, process.cwd());
assert.equal(fs.readlinkSync('firebase-debug.log'), require('node:os').devNull);
assert.equal(process.env.FIREBASE_MCP_DEBUG_LOG, undefined);
assert.equal(JSON.parse(fs.readFileSync('.firebaserc')).projects.default, PROJECT);
const app = { displayName: 'VIOLET NIGHT', appId: '1:123:web:example', platform: 'WEB', projectId: PROJECT };
const stored = () => fs.readFileSync(TRACE, 'utf8').includes('firebase_create_app');
const trace = name => fs.appendFileSync(TRACE, name + '\n');
const reply = result => console.log(JSON.stringify({ status: 'success', result }));
trace(action);
console.error('PRIVATE-RESPONSE');
if (action === 'mcp') {
  assert.deepEqual(args, ['--dir', process.cwd(), '--tools', 'firebase_get_environment,firebase_create_app']);
  require('node:readline').createInterface({ input: process.stdin }).on('line', line => {
    const { method, params, id } = JSON.parse(line);
    if (method === 'notifications/initialized') return;
    let result = { protocolVersion: params.protocolVersion };
    if (method === 'tools/call') {
      trace(params.name);
      if (params.name === 'firebase_get_environment') {
        result = { content: [{ text: 'Active Project ID: ' + (TEST === 'other-project' ? 'other' : PROJECT) + ' (alias: default)\n' }] };
      } else {
        assert.deepEqual(params.arguments, { platform: 'web', display_name: app.displayName });
        result = TEST === 'lost' ? { isError: true } : { structuredContent: app };
      }
    }
    console.log(JSON.stringify({ jsonrpc: '2.0', id, result }));
  });
} else {
  assert.deepEqual(args.splice(-4), ['--project', PROJECT, '--json', '--non-interactive']);
  if (action === 'apps:list') {
    assert.deepEqual(args, ['WEB']);
    if (TEST === 'auth-failed') { console.log('PRIVATE-RESPONSE'); process.exit(1); }
    if (TEST === 'duplicate' || TEST === 'race' && stored()) reply([app,app]);
    else if (TEST === 'wrong-case') reply([{ ...app, displayName: 'Violet Night' }]);
    else if (TEST === 'wrong-project') reply([{ ...app, projectId: 'other' }]);
    else reply(['create','other-project','race','lost'].includes(TEST) && !stored() ? [] : [app]);
  } else {
    assert.equal(action, 'apps:sdkconfig');
    assert.deepEqual(args, ['WEB', app.appId]);
    const sdkConfig = { appId: app.appId, projectId: PROJECT, authDomain: PROJECT + '.firebaseapp.com', apiKey: 'fixture-only-'.repeat(2) };
    if (TEST === 'mismatch') sdkConfig.appId += 'x';
    if (TEST === 'injection') sdkConfig.apiKey += '\nBAD=1';
    if (TEST === 'wrong-domain') sdkConfig.authDomain += '.invalid';
    reply({ sdkConfig });
  }
}
`, { mode: 0o700 });
  const calls = () => existsSync(trace) ? readFileSync(trace, 'utf8').trim().split('\n') : [];
  const run = (TEST, args = ['--apply', '--output', file]) => {
    const r = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', timeout: 15000,
      env: { PATH: dir, FIREBASE_MCP_DEBUG_LOG: 'unsafe', TRACE: trace, TEST, PROJECT: project } });
    assert.ifError(r.error);
    assert.doesNotMatch(r.stdout + r.stderr, /PRIVATE-RESPONSE|fixture-only-|1:123:web:example/);
    assert.equal(existsSync(join(dir, '.violet-night-registration')), false);
    return r;
  };
  return { dir, file, run, calls };
}

test('the offline plan and invalid options never invoke Firebase', t => {
  const { file, run, calls } = fixture(t);
  const plan = run('', []);
  assert.equal(plan.status, 0);
  assert.ok(plan.stdout.includes(project));
  for (const args of [['--apply'], ['--output', file], ['--apply', '--output', 'relative.env'], ['--project', 'other']]) {
    assert.equal(run('', args).status, 1);
  }
  assert.deepEqual(calls(), []);
  assert.equal(existsSync(file), false);
});

test('registration reuses the app on retry and keeps the SDK settings private', t => {
  const { file, run, calls } = fixture(t);
  assert.equal(run('create').status, 0);
  assert.deepEqual(calls(), ['apps:list', 'mcp', 'firebase_get_environment', 'firebase_create_app', 'apps:list', 'apps:sdkconfig']);
  assert.equal(lstatSync(file).mode & 0o777, 0o600);
  const saved = readFileSync(file, 'utf8');
  assert.equal(saved, 'FIREBASE_AUTH_PROJECT_ID=' + project + '\nFIREBASE_AUTH_APP_ID=1:123:web:example\nFIREBASE_AUTH_WEB_API_KEY=' + 'fixture-only-'.repeat(2) + '\n');
  assert.equal(run('create').status, 1);
  assert.equal(readFileSync(file, 'utf8'), saved);
  assert.equal(run('create', ['--apply', '--output', file + '.next']).status, 0);
  assert.deepEqual(calls().slice(6), ['apps:list', 'apps:sdkconfig']);
});

test('ambiguity, project mismatches, bad responses and unsafe settings stop registration', t => {
  for (const key of ['duplicate', 'wrong-case', 'wrong-project', 'other-project', 'race', 'lost', 'mismatch', 'injection', 'wrong-domain', 'auth-failed']) {
    const { run, calls, file } = fixture(t);
    assert.equal(run(key).status, 1, key);
    assert.equal(existsSync(file), false, key);
    assert.equal(calls().includes('firebase_create_app'), ['race','lost'].includes(key), key);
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
    assert.equal(run('create', ['--apply', '--output', target]).status, 1);
  }
  assert.deepEqual(calls(), []);
  assert.equal(lstatSync(file).isSymbolicLink(), true);
});
