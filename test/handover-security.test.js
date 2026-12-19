// Exercise only an isolated dry run. Test copies never inspect the VPS settings or query real DNS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const hasTools = ['bash', 'python3'].every(command => spawnSync(command, ['--version']).status === 0);
const needsTools = { skip: !hasTools && 'needs bash and python3' };
const address = '0x' + '1'.repeat(40);
const install = ['plan', '--install-owner-wallets'];

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'handover-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = name => join(dir, name);
  mkdirSync(file('deploy'));
  // Stand in for the root-owned config directory even in the unprivileged release test.
  const owner = file('owner-wallets');
  const setup = readFileSync('deploy/setup.py', 'utf8');
  assert.match(setup, /OWNER_FILE = '\/etc\/game\/owner-wallets'/);
  assert.match(setup, /ROOT_UID = 0\n/);
  writeFileSync(file('deploy/setup.py'), setup
    .replace("'/etc/game/owner-wallets'", JSON.stringify(owner))
    .replace('ROOT_UID = 0', 'ROOT_UID = os.geteuid()'));
  writeFileSync(file('deploy/handover.sh'), readFileSync('deploy/handover.sh', 'utf8')
    .replaceAll('/etc/game/game.env', file('game.env')));
  copyFileSync('deploy/hosting.json', file('deploy/hosting.json'));
  for (const name of ['deploy/vps-setup.sh', 'deploy/community-setup.sh', 'scripts/check-wallets.mjs', 'tools/wallets/wallets.py', 'server/server.js']) {
    mkdirSync(file(name.slice(0, name.lastIndexOf('/'))), { recursive: true });
    writeFileSync(file(name), '');
  }
  const run = (command, args, env = {}) => {
    const r = spawnSync(command, args, {
      cwd: dir, encoding: 'utf8', timeout: 10000,
      env: { PATH: dir + ':' + process.env.PATH, ...env },
    });
    assert.ifError(r.error);
    const output = r.stdout + r.stderr;
    assert.ok(!output.includes(address), 'never report a supplied address');
    return { status: r.status, output };
  };
  return {
    owner, file,
    handover: (args, env) => run('bash', ['deploy/handover.sh', ...args], env),
    setup: (args, env) => run('python3', ['deploy/setup.py', '--dry-run', ...args], env),
  };
}

test('back-office setup uses a private file only on explicit request and never passes the addresses to a child', needsTools, t => {
  const { owner, file, handover } = fixture(t);
  const missing = handover(install);
  assert.equal(missing.status, 1);
  assert.doesNotMatch(missing.output, /vps-setup/);
  writeFileSync(owner, address + ', cosmos1' + 'q'.repeat(38) + '\n', { mode: 0o600 });
  const normal = handover(['plan']);
  assert.equal(normal.status, 0, normal.output);
  assert.doesNotMatch(normal.output, /OFFICE_OWNER_WALLETS/);
  const python = spawnSync('bash', ['-c', 'command -v python3'], { encoding: 'utf8' }).stdout.trim();
  writeFileSync(file('python3'), '#!/bin/sh\nprintf "%s\\n" "$@" > argv\nexec "' + python + '" "$@"\n', { mode: 0o700 });
  const requested = handover(install);
  assert.equal(requested.status, 0, requested.output);
  assert.match(requested.output, /OFFICE_OWNER_WALLETS in \/etc\/game\/game.env/);
  assert.equal(readFileSync(file('argv'), 'utf8'), 'deploy/setup.py\n--dry-run\n--config\ndeploy/hosting.json\n--install-owner-wallets\n');
});

test('rejects legacy address arguments, inherited settings and JSON overrides without echoing them', needsTools, t => {
  const { file, handover, setup } = fixture(t);
  for (const key of ['OWNER_WALLETS', 'OFFICE_OWNER_WALLETS']) {
    assert.equal(handover(['plan'], { [key]: address }).status, 1);
    assert.equal(setup([], { [key]: address }).status, 1);
  }
  for (const args of [['--owner-wallets', address], ['--owner-wallets=' + address], ['--install-owner-wallets', address]]) {
    assert.equal(handover(['plan', ...args]).status, 1);
    assert.equal(setup(['--domains', 'gameoflife.digital', ...args]).status, 1);
  }
  for (const key of ['owner_wallets', 'owner-wallets', 'OFFICE_OWNER_WALLETS', 'install_owner_wallets']) {
    writeFileSync(file('bad.json'), JSON.stringify({ domains: 'gameoflife.digital', [key]: address }));
    assert.equal(setup(['--config', 'bad.json']).status, 1);
  }
});

test('unsafe owner file or malformed content stops setup before any install step', needsTools, t => {
  const { owner, file, handover } = fixture(t);
  function rejected() {
    const { status, output } = handover(install);
    assert.equal(status, 1);
    assert.doesNotMatch(output, /vps-setup|Traceback/);
  }
  for (const bad of ['', address + ',', address + '\n' + address, address + '\n\n', address + ',bad', ' '.repeat(4096) + address]) {
    writeFileSync(owner, bad, { mode: 0o600 });
    rejected();
  }
  writeFileSync(owner, address);
  chmodSync(file('.'), 0o770);
  rejected();
  chmodSync(file('.'), 0o700);
  chmodSync(owner, 0o640);
  rejected();
  chmodSync(owner, 0o600);
  linkSync(owner, file('copy'));
  rejected();
  rmSync(owner);
  symlinkSync(file('copy'), owner);
  rejected();
  rmSync(owner);
  mkdirSync(owner);
  rejected();
});

test('DNS diagnostic uses the local route or interface, never a public IP lookup or an empty match', needsTools, t => {
  const { file, handover } = fixture(t);
  const stub = (name, body) => writeFileSync(file(name), '#!/bin/sh\necho "' + name + ' $*" >> calls\n' + body + '\n', { mode: 0o700 });
  stub('curl', 'exit 1');
  stub('wget', 'exit 1');
  stub('ip', 'echo "route via gateway dev eth0 src 192.0.2.3"');
  stub('hostname', 'echo "::1 192.0.2.4"');
  stub('getent', 'echo "192.0.2.3 STREAM $2"');
  writeFileSync(file('game.env'), 'OFFICE_OWNER_WALLETS=' + address);
  const check = () => {
    const result = handover(['check']);
    assert.equal(result.status, 0, result.output);
    assert.doesNotMatch(result.output, /192\.0\.2\./);
    return result.output;
  };
  assert.match(check(), /ok +malign\.me/);
  const first = readFileSync(file('calls'), 'utf8');
  assert.doesNotMatch(first, /hostname/);
  const expected = handover(['names']).output.trim().split('\n');
  assert.deepEqual(first.split('\n').filter(line => line.startsWith('getent ')),
    expected.map(name => 'getent ahostsv4 ' + name));
  stub('ip', 'exit 1');
  stub('getent', 'echo "192.0.2.4 STREAM $2"');
  assert.match(check(), /ok +malign\.me/);
  stub('hostname', 'exit 1');
  stub('getent', 'exit 1');
  assert.match(check(), /CHECK malign\.me/);
  const calls = readFileSync(file('calls'), 'utf8');
  assert.match(calls, /ip -4 route get /);
  assert.match(calls, /hostname -I/);
  assert.doesNotMatch(calls, /curl|wget/);
});
