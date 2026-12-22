// The offline kit (tools/offline), the release checks (scripts/release-check.mjs), the account file for offline
// signing (scripts/neutron-account.mjs) and the one-time VACUUM (deploy/vacuum.sh). No network, no real key: the only
// words used are the published BIP-39 test vectors, and neutrond, sqlite3 and systemctl are small stand-ins.
import { describe, test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanHistory, bookFiles } from '../scripts/release-check.mjs';
import { accountOf, accountFile } from '../scripts/neutron-account.mjs';
import { loadWords, secretFileKind } from '../scripts/secret-patterns.mjs';
import { withPrefix } from '../public/bech32.js';
import { BOOKS } from '../public/config.js';
import { unsignedTx as mintTx } from '../scripts/book-mint.mjs';
import { unsignedTx as genesisTx } from '../scripts/dao-deploy.mjs';

const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OFFLINE = path.join(REPO, 'tools', 'offline');
const SCRIPTS = ['make-kit.sh', 'ceremony.sh', 'neutron-sign.sh'].map((f) => path.join(OFFLINE, f)).concat(path.join(REPO, 'deploy', 'vacuum.sh'));
const has = (/** @type {string} */ tool) => process.platform !== 'win32' && spawnSync('bash', ['-c', `command -v ${tool}`], { stdio: 'ignore' }).status === 0;
const noBash = has('bash') ? false : 'needs bash';
const PY = ['python3'].find((p) => spawnSync(p, ['-c', 'import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)'], { stdio: 'ignore' }).status === 0);
const kitSkip = noBash || (!has('git') || !has('sha256sum') ? 'needs git and sha256sum' : false);
const GIT_ENV = { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.invalid',
  GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.invalid' };
const dirs = [];
const sandbox = () => { const d = mkdtempSync(path.join(tmpdir(), 'vn-kit-')); dirs.push(d); return d; };
after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });
const bash = (/** @type {string[]} */ args, /** @type {Record<string, string>} */ env = {}, cwd = REPO) =>
  spawnSync('bash', args, { cwd, encoding: 'utf8', env: { ...process.env, ...env }, input: '' });

describe('the offline scripts', { skip: noBash }, () => {
  test('every script parses', () => {
    for (const f of SCRIPTS) assert.equal(bash(['-n', f]).status, 0, f);
  });

  test('the scripts for the offline machine make no network call', () => {
    for (const f of ['ceremony.sh', 'neutron-sign.sh']) {
      const code = readFileSync(path.join(OFFLINE, f), 'utf8').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
      for (const re of [/\bcurl\b/, /\bwget\b/, /\bnc\b/, /\bssh\b/, /\bscp\b/, /\brsync\b/, /https?:\/\//, /\btx broadcast\b/, /--node\b/, /\bgit (?:clone|fetch|pull|push)\b/, /\b(?:pip|apt(?:-get)?) install\b/]) {
        assert.doesNotMatch(code, re, `${f}: ${re}`);
      }
    }
    // every neutrond call that signs is offline
    const sign = readFileSync(path.join(OFFLINE, 'neutron-sign.sh'), 'utf8');
    for (const line of sign.split('\n').filter((l) => /"\$NEUTROND" tx sign/.test(l))) assert.match(line, /--offline/);
  });

  test('the ceremony never asks the wallet tool to print secrets into a pipe, a file, or skip its checks', () => {
    const code = readFileSync(path.join(OFFLINE, 'ceremony.sh'), 'utf8').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
    for (const flag of ['--allow-pipe', '--online-ok', '--secret-out', '--words-from-stdin']) assert.ok(!code.includes(flag), flag);
    assert.doesNotMatch(code, /(?:^|[|;&]\s*)(?:tee|script)\s/m);
  });
});

describe('making and checking a kit', { skip: kitSkip }, () => {
  // A small repository with only the tools, so the kit comes from a clean commit.
  const makeKit = () => {
    const repo = sandbox();
    cpSync(path.join(REPO, 'tools'), path.join(repo, 'tools'), { recursive: true, filter: (s) => !s.includes('__pycache__') });
    const git = (/** @type {string[]} */ a) => spawnSync('git', a, { cwd: repo, env: { ...process.env, ...GIT_ENV }, encoding: 'utf8' });
    git(['init', '-q']); git(['add', '.']); git(['commit', '-qm', 'tools']);
    const kit = path.join(sandbox(), 'kit');
    const r = bash([path.join(repo, 'tools/offline/make-kit.sh'), kit], GIT_ENV, repo);
    assert.equal(r.status, 0, r.stderr);
    const line = /KIT ([0-9a-f]{64})/.exec(r.stdout)?.[1];
    assert.ok(line, r.stdout);
    return { kit, line: /** @type {string} */ (line), out: r.stdout, repo };
  };

  test('the kit holds the tool, the scripts and a checksum for each file, and says the commit is unsigned', () => {
    const { kit, out } = makeKit();
    for (const f of ['ceremony.sh', 'README.md', 'KIT-INFO.txt', 'SHA256SUMS', 'wallets/wallets.py', 'wallets/bip39-english.txt']) assert.ok(existsSync(path.join(kit, f)), f);
    assert.ok(!existsSync(path.join(kit, 'neutron-sign.sh')), 'neutron-sign.sh comes only with --neutrond');
    assert.match(out, /Signed commit: NO/);
    assert.equal(spawnSync('sha256sum', ['--quiet', '-c', 'SHA256SUMS'], { cwd: kit }).status, 0);
  });

  test('the ceremony refuses a kit that is not the one written on paper, or that was changed', () => {
    const { kit, line } = makeKit();
    const ceremony = path.join(kit, 'ceremony.sh');
    const right = bash([ceremony, 'check', line]);
    assert.match(right.stdout, /every file on the kit matches SHA256SUMS/);
    assert.notEqual(right.status, 0, 'no terminal here, so it stops at the machine checks');
    const wrong = bash([ceremony, 'check', 'f'.repeat(64)]);
    assert.equal(wrong.status, 1);
    assert.match(wrong.stderr, /not the one you wrote down/);
    appendFileSync(path.join(kit, 'wallets', 'chains.py'), '\n# changed\n');
    const changed = bash([ceremony, 'check', line]);
    assert.match(changed.stderr, /differs from SHA256SUMS/);
  });

  test('the ceremony refuses a kit with a file nobody listed', () => {
    const { kit, line } = makeKit();
    writeFileSync(path.join(kit, 'wallets', 'json.py'), 'print("planted")\n');
    const r = bash([path.join(kit, 'ceremony.sh'), 'check', line]);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /does not list/);
  });

  test('the kit refuses a neutrond whose checksum is not the published one, and refuses a folder that is not empty', () => {
    const { repo } = makeKit();
    const fake = path.join(sandbox(), 'neutrond');
    writeFileSync(fake, '#!/bin/sh\n');
    const r = bash([path.join(repo, 'tools/offline/make-kit.sh'), path.join(sandbox(), 'k'), '--neutrond', fake, '--neutrond-sha256', '0'.repeat(64)], GIT_ENV, repo);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /checksum is/);
    const full = sandbox();
    writeFileSync(path.join(full, 'old.txt'), 'x');
    assert.match(bash([path.join(repo, 'tools/offline/make-kit.sh'), full], GIT_ENV, repo).stderr, /not empty/);
  });

  test('"addresses" lists the manifest\'s cosmos keys with the neutron prefix, from public data only', { skip: !PY ? 'needs Python 3.9 or newer' : existsSync('/etc/game') && 'the wallet tool refuses on the game server' }, () => {
    const { kit } = makeKit();
    const pub = sandbox();
    const words = `${'abandon '.repeat(23)}art\n${'zoo '.repeat(23)}vote\n`;
    const made = spawnSync(/** @type {string} */ (PY), ['-I', path.join(kit, 'wallets', 'wallets.py'), 'show-public', '--words-from-stdin', '--online-ok', '--date', '2026-12-16', '--out', path.join(pub, 'wallets-public.json')],
      { input: words, encoding: 'utf8' });
    assert.equal(made.status, 0, made.stderr);
    const r = bash([path.join(kit, 'ceremony.sh'), 'addresses', pub]);
    assert.equal(r.status, 0, r.stderr);
    const manifest = JSON.parse(readFileSync(path.join(pub, 'wallets-public.json'), 'utf8'));
    const cosmos = manifest.wallets.filter((/** @type {{ chain: string }} */ w) => w.chain === 'cosmos');
    assert.equal(cosmos.length, 3);
    for (const w of cosmos) assert.ok(r.stdout.includes(/** @type {string} */ (withPrefix(w.address, 'neutron'))), w.address);
    assert.doesNotMatch(r.stdout, /abandon|zoo/);
    // and the manifest is one the server accepts: cosmos1… only
    const check = spawnSync(process.execPath, [path.join(REPO, 'scripts/check-wallets.mjs'), path.join(pub, 'wallets-public.json')], { encoding: 'utf8' });
    assert.match(check.stdout, /^Checked 13 entries\. 9 proofs verified/, check.stderr);
  });
});

describe('signing for Neutron offline', { skip: noBash || (!PY && 'needs Python 3.9 or newer') }, () => {
  const tx = { body: { messages: [{ '@type': '/cosmwasm.wasm.v1.MsgInstantiateContract2', sender: 'neutron1founder', code_id: '101', label: 'dao-timelock', admin: 'neutron1timelock',
    msg: { assembly: 'neutron1assembly' }, funds: [{ denom: 'untrn', amount: '1000000' }] }], memo: '' }, auth_info: { fee: { amount: [{ denom: 'untrn', amount: '5000' }], gas_limit: '2000000' } } };

  test('"show" says what a transaction does, in plain words, without a key', () => {
    const f = path.join(sandbox(), 'genesis-tx.json');
    writeFileSync(f, JSON.stringify(tx));
    const r = bash([path.join(OFFLINE, 'neutron-sign.sh'), 'show', f]);
    assert.equal(r.status, 0, r.stderr);
    for (const s of ['MsgInstantiateContract2 from neutron1founder', 'code_id: 101', 'admin: neutron1timelock', 'sends: 1000000 untrn', 'does:  assembly', '5000untrn']) assert.ok(r.stdout.includes(s), s);
  });

  const show = (/** @type {unknown} */ t) => {
    const f = path.join(sandbox(), 'tx.json');
    writeFileSync(f, typeof t === 'string' ? t : JSON.stringify(t));
    return bash([path.join(OFFLINE, 'neutron-sign.sh'), 'show', f]);
  };
  const withMessages = (/** @type {unknown[]} */ messages, extra = {}) => ({ ...tx, body: { messages, memo: '', ...extra } });
  const send = { '@type': '/cosmos.bank.v1beta1.MsgSend', from_address: 'neutron1me', to_address: 'neutron1you', amount: [{ denom: 'untrn', amount: '7' }] };

  test('"show" refuses what it cannot explain, instead of showing less', () => {
    const grant = { '@type': '/cosmos.authz.v1beta1.MsgGrant', granter: 'neutron1me', grantee: 'neutron1other', grant: {} };
    const cases = /** @type {[string, unknown, RegExp][]} */ ([
      ['a permission to spend', withMessages([grant]), /cannot explain.*MsgGrant/],
      ['a message inside a message', withMessages([{ '@type': '/cosmos.authz.v1beta1.MsgExec', grantee: 'neutron1me', msgs: [send] }]), /cannot explain/],
      ['a second message of another kind', withMessages([send, grant]), /message 2 is of a kind/],
      ['an unknown field', withMessages([{ ...send, extra: 1 }]), /does not know: "extra"/],
      ['an unknown field in the body', withMessages([send], { unordered: true }), /does not know: "unordered"/],
      ['extension options', withMessages([send], { extension_options: [{}] }), /extension options/],
      ['a contract call with a hidden text', withMessages([{ '@type': '/cosmwasm.wasm.v1.MsgExecuteContract', sender: 'neutron1me', contract: 'neutron1c', msg: 'e30=', funds: [] }]), /hides what it tells/],
      ['one name twice', JSON.stringify(withMessages([send])).replace('"to_address"', '"to_address":"neutron1shown","to_address"'), /appears twice/],
      ['no messages', withMessages([]), /no messages/],
      ['no transaction', 'x', /not a readable transaction/],
    ]);
    for (const [name, t, why] of cases) {
      const r = show(t);
      assert.notEqual(r.status, 0, name);
      assert.match(r.stderr, why, name);
    }
  });

  test('"show" leaves nothing out and nothing in the file can change the screen', () => {
    const long = 'x'.repeat(2000);
    const r = show(withMessages([send, { '@type': '/cosmwasm.wasm.v1.MsgExecuteContract', sender: 'neutron1me', contract: 'neutron1c', msg: { note: `${long}end\u001b[2J` }, funds: [] }]));
    assert.equal(r.status, 0, r.stderr);
    for (const s of ['MsgSend from neutron1me', 'to_address: neutron1you', 'sends: 7 untrn', `${long}end`]) assert.ok(r.stdout.includes(s), s.slice(0, 40));
    assert.ok(!r.stdout.includes('\u001b'));
  });

  test('the files the project makes for signing are all explained', () => {
    const minted = mintTx({ minter: 'neutron1me', contract: 'neutron1c', msgs: [{ mint: { token_id: '1' } }], gas: 1000, fee: '5', denom: 'untrn' });
    const r = show(minted);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /does: {2}mint/);
    const made = show(genesisTx([{ '@type': '/cosmwasm.wasm.v1.MsgInstantiateContract2', sender: 'neutron1me', admin: 'neutron1t', code_id: '1', label: 'l', msg: {}, funds: [], salt: 'AA==', fix_msg: false }], { gas: 1000, fee: '5', denom: 'untrn' }));
    assert.equal(made.status, 0, made.stderr);
  });

  test('"sign" refuses on a machine with a network up, before neutrond is ever called', { skip: !readdirSync('/sys/class/net').some((n) => n !== 'lo' && /up|unknown/.test(readFileSync(`/sys/class/net/${n}/operstate`, 'utf8'))) && 'no network up here' }, () => {
    const dir = sandbox();
    const log = path.join(dir, 'calls');
    const stub = path.join(dir, 'neutrond');
    writeFileSync(stub, `#!/bin/sh\necho "$*" >> ${log}\n`); chmodSync(stub, 0o755);
    writeFileSync(path.join(dir, 'account.json'), JSON.stringify(accountFile('pion-1', 'neutron1founder', { account_number: '7', sequence: '3' })));
    writeFileSync(path.join(dir, 'tx.json'), JSON.stringify(tx));
    const r = bash([path.join(OFFLINE, 'neutron-sign.sh'), 'sign', 'founder', path.join(dir, 'account.json'), dir, path.join(dir, 'tx.json')], { NEUTROND: stub });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /network connection is up/);
    assert.ok(!existsSync(log), 'neutrond was not called');
  });

  test('the account file reads every answer shape the chain gives', () => {
    assert.deepEqual(accountOf({ info: { address: 'neutron1x', account_number: '12', sequence: '4' } }), { account_number: '12', sequence: '4' });
    assert.deepEqual(accountOf({ account: { '@type': '/cosmos.auth.v1beta1.BaseAccount', account_number: '5', sequence: '0' } }), { account_number: '5', sequence: '0' });
    assert.deepEqual(accountOf({ account: { base_vesting_account: { base_account: { account_number: '9', sequence: '2' } } } }), { account_number: '9', sequence: '2' });
    assert.equal(accountOf({ code: 5, message: 'not found' }), null);
    assert.equal(accountOf({ info: { account_number: 'x' } }), null);
    assert.deepEqual(accountFile('pion-1', 'neutron1a', { account_number: '1', sequence: '2' }), { chain_id: 'pion-1', address: 'neutron1a', account_number: '1', sequence: '2' });
  });
});

describe('the release checks', () => {
  const words = loadWords();
  // A made-up key header, built here so this file itself never holds one.
  const pem = ['-----BEGIN', 'PRIVATE KEY-----'].join(' ');

  test('a secret added in any commit is found and named by commit and file, never shown', () => {
    const log = ['commit 0123456789abcdef', 'diff --git a/x.txt b/x.txt', '+++ b/x.txt', `+${pem}`, '+MIIabc', 'commit fedcba9876543210', '+++ b/ok.md', '+hello', '+++ b/pic.png', `+${pem}`].join('\n');
    const found = scanHistory(log, words);
    assert.deepEqual(found, ['0123456789ab x.txt: a PEM private key']);
    assert.ok(!found.join('').includes('MIIabc'));
  });

  test('a removed line is not a finding (only what was added)', () => {
    assert.deepEqual(scanHistory(['commit 0123456789abcdef', '+++ b/x.txt', `-${pem}`].join('\n'), words), []);
  });

  test('a private book draft is found by its SHA-256, whatever the file is called', () => {
    const p = BOOKS.find((b) => b.shelf === 'p' && b.sha256);
    const kid = BOOKS.find((b) => b.shelf !== 'p' && b.sha256);
    assert.ok(p && kid);
    const r = bookFiles(new Map([['public/harmless.pdf', /** @type {string} */ (p.sha256)], ['playground/x.pdf', /** @type {string} */ (kid.sha256)], ['a.txt', '0'.repeat(64)]]));
    assert.equal(r.priv.length, 1);
    assert.match(/** @type {string} */ (r.priv[0]), /public\/harmless\.pdf/);
    assert.equal(r.other.length, 1);
  });

  test('files that are secret by their nature are recognised by name', () => {
    for (const f of ['.env', 'deploy/.env.production', 'founder-words.txt', 'community-share-1-of-3.txt', 'data/life.db', 'office.db-wal', 'sign-key.pem', 'mint-batches/mint-001.json', 'dao-deploy/genesis-tx.json', 'x/id_ed25519', 'keyring-file/founder.info']) assert.ok(secretFileKind(f), f);
    for (const f of ['deploy/game.env.example', 'deploy/community.env.example', 'docs/WALLETS.md', 'tools/wallets/wallets.py', 'public/config.js']) assert.equal(secretFileKind(f), null, f);
  });
});

describe('the one-time VACUUM (deploy/vacuum.sh)', { skip: noBash }, () => {
  const setup = () => {
    const dir = sandbox();
    const data = path.join(dir, 'data'); mkdirSync(data);
    writeFileSync(path.join(data, 'office.db'), 'x'); writeFileSync(path.join(data, 'life.db'), 'y');
    const log = path.join(dir, 'calls');
    const sqlite = path.join(dir, 'sqlite3'), systemctl = path.join(dir, 'systemctl');
    // integrity_check answers ok, freelist_count 0; every call is written down
    writeFileSync(sqlite, `#!/bin/bash\necho "sqlite3 $*" >> ${log}\ncase "$*" in *integrity_check*) echo ok ;; *freelist_count*) echo 0 ;; esac\n`);
    writeFileSync(systemctl, `#!/bin/bash\necho "systemctl $*" >> ${log}\n`);
    chmodSync(sqlite, 0o755); chmodSync(systemctl, 0o755);
    const env = { ENV_FILE: path.join(dir, 'none.env'), DATA_DIR: data, SQLITE3: sqlite, SYSTEMCTL: systemctl, BACKUP: path.join(dir, 'no-backup'), VACUUM_TEST: '1' };
    return { env, log };
  };

  test('--check only looks', () => {
    const { env, log } = setup();
    const r = bash([path.join(REPO, 'deploy/vacuum.sh'), '--check'], env);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /office\.db: .* 0 free page/);
    assert.doesNotMatch(readFileSync(log, 'utf8'), /VACUUM|systemctl/);
  });

  test('stops the game, VACUUMs both files with secure_delete, checks them, starts the game', () => {
    const { env, log } = setup();
    const r = bash([path.join(REPO, 'deploy/vacuum.sh')], env);
    assert.equal(r.status, 0, r.stderr);
    const calls = readFileSync(log, 'utf8').split('\n').filter(Boolean);
    const at = (/** @type {RegExp} */ re) => calls.findIndex((c) => re.test(c));
    assert.ok(at(/systemctl stop game/) < at(/office\.db .*secure_delete = ON.*VACUUM/));
    assert.ok(at(/life\.db .*VACUUM/) > 0);
    assert.ok(at(/systemctl start game/) > at(/life\.db -readonly .*integrity_check|-readonly .*life\.db .*integrity_check/));
  });
});
