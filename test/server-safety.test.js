// deploy/server-keys.sh, deploy/offsite-backup.sh and deploy/backup-watch.sh, run against a stand-in server in a temporary folder.
// Nothing here talks to a real server. ssh-keygen and gpg are real; sshd, systemd and sftp are stand-ins.
import { describe, test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const KEYS = path.join(REPO, 'deploy', 'server-keys.sh');
const OFFSITE = path.join(REPO, 'deploy', 'offsite-backup.sh');
const WATCH = path.join(REPO, 'deploy', 'backup-watch.sh');
/** @param {string} tool */
const has = (tool) => process.platform === 'linux' && spawnSync('bash', ['-c', `command -v ${tool}`], { stdio: 'ignore' }).status === 0;
/** @param {string[]} tools */
const needs = (tools) => { const none = tools.filter((t) => !has(t)); return none.length ? `needs ${none.join(', ')}` : false; };

/** @type {string[]} */
const made = [];
after(() => { for (const dir of made) rmSync(dir, { recursive: true, force: true }); });

function stand() {
  const root = mkdtempSync(path.join(tmpdir(), 'vn-safety-'));
  made.push(root);
  const bin = path.join(root, 'bin');
  mkdirSync(bin);
  /** @param {string} name @param {string} body */
  const tool = (name, body) => { writeFileSync(path.join(bin, name), `#!/bin/bash\n${body}\n`); chmodSync(path.join(bin, name), 0o755); };
  /** @param {string} file @param {string} text */
  const put = (file, text) => { mkdirSync(path.dirname(path.join(root, file)), { recursive: true, mode: 0o700 }); writeFileSync(path.join(root, file), text, { mode: 0o600 }); };
  /** @param {string} file @param {string[]} args @param {Record<string, string>} [extra] */
  const run = (file, args, extra = {}) => {
    const done = spawnSync('bash', [file, ...args], { encoding: 'utf8', env: { PATH: `${bin}:${process.env.PATH || '/usr/bin:/bin'}`, HOME: root, LC_ALL: 'C',
      R: root, SERVER_KEYS_ROOT: root, OFFSITE_ROOT: root, WATCH_ROOT: root, CHECK_TRUST: path.join(bin, 'game-deploy'), ...extra } });
    return { code: done.status, out: done.stdout + done.stderr };
  };
  /** @param {string} name */
  const key = (name) => {
    const file = path.join(root, name);
    assert.equal(spawnSync('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', 'fixture', '-f', file]).status, 0);
    return readFileSync(`${file}.pub`, 'utf8').trim();
  };
  return { root, tool, put, run, key };
}

describe('server-keys.sh', { skip: needs(['ssh-keygen']) }, () => {
  const setup = () => {
    const s = stand();
    // sshd reads the drop-in the way the real one does; systemctl and systemd-run only write down what they were told.
    s.tool('sshd', `[ "$1" = -t ] && exit "\${BAD_SSHD:-0}"
rules="$R/etc/ssh/sshd_config.d/00-game-hardening.conf"
if [ -e "$rules" ]; then printf 'passwordauthentication no\\nkbdinteractiveauthentication no\\npermitrootlogin without-password\\n'
else printf 'passwordauthentication yes\\nkbdinteractiveauthentication no\\npermitrootlogin yes\\n'; fi
printf 'pubkeyauthentication yes\\nauthenticationmethods any\\nauthorizedkeysfile .ssh/authorized_keys\\n'`);
    s.tool('systemctl', `echo "$*" >> "$R/systemctl"
case "$*" in "is-active --quiet game-login-undo.timer") [ -e "$R/planned" ] ;; "stop game-login-undo.timer") rm -f "$R/planned" ;; esac`);
    s.tool('systemd-run', 'printf "%s\\n" "${@: -1}" > "$R/planned"');
    s.tool('game-deploy', '[ "$1" = --check-trust ] && [ -z "${BAD_TRUST:-}" ]');
    return s;
  };
  const RULES = 'etc/ssh/sshd_config.d/00-game-hardening.conf';

  test('passwords go off only with a key of your own, come back by themselves, and stay off after keep', () => {
    const s = setup();
    const none = s.run(KEYS, ['keys-only']);
    assert.equal(none.code, 1);
    assert.match(none.out, /lock you out/);
    assert.ok(!existsSync(path.join(s.root, RULES)));

    s.put('root/.ssh/authorized_keys', s.key('login'));
    const done = s.run(KEYS, ['keys-only']);
    assert.equal(done.code, 0, done.out);
    assert.match(readFileSync(path.join(s.root, RULES), 'utf8'), /^PasswordAuthentication no$/m);
    assert.match(s.run(KEYS, ['check']).out, /come back by themselves/);
    // the planned way back really brings passwords back
    const back = readFileSync(path.join(s.root, 'planned'), 'utf8');
    assert.ok(back.includes(path.join(s.root, RULES)) && back.includes('systemctl reload ssh'));

    assert.equal(s.run(KEYS, ['keep']).code, 0);
    assert.ok(!existsSync(path.join(s.root, 'planned')));
    assert.match(s.run(KEYS, ['check']).out, /Login: {5}keys only\n/);
    assert.equal(s.run(KEYS, ['undo']).code, 0);
    assert.match(s.run(KEYS, ['check']).out, /PASSWORDS STILL WORK/);
  });

  test('settings that sshd refuses are taken out again', () => {
    const s = setup();
    s.put('root/.ssh/authorized_keys', s.key('login'));
    const bad = s.run(KEYS, ['keys-only'], { BAD_SSHD: '1' });
    assert.equal(bad.code, 1);
    assert.ok(!existsSync(path.join(s.root, RULES)));
    assert.ok(!existsSync(path.join(s.root, 'planned')));
  });

  test('the approver becomes one new key, never a private, login, signing or stand-in key', () => {
    const s = setup();
    const list = path.join(s.root, 'etc/game/dao_approvers');
    /** @param {string} pub */
    const line = (pub) => `x namespaces="git" ${pub}\n`;
    const [login, signer, spare, mine] = ['login', 'signer', 'spare', 'mine'].map(s.key);
    s.put('root/.ssh/authorized_keys', login);
    s.put('root/.ssh/pip_dao_approver', 'stand-in');
    s.put('root/.ssh/pip_dao_approver.pub', spare);
    s.put('etc/game/allowed_signers', line(signer));
    s.put('etc/game/dao_approvers', line(spare));
    assert.match(s.run(KEYS, ['check']).out, /THE STAND-IN KEY/);
    for (const [key, why] of [[['-----BEGIN OPENSSH', 'PRIVATE KEY-----'].join(' '), /private key/], ['ssh-ed25519 AAAAwrong', /not a complete/], ['hello', /starts with/],
      [login, /logs in/], [signer, /signs the code/], [spare, /stand-in key itself/]]) {
      const no = s.run(KEYS, ['approver', String(key)]);
      assert.equal(no.code, 1, no.out);
      assert.match(no.out, /** @type {RegExp} */ (why));
    }
    assert.equal(s.run(KEYS, ['approver', mine], { BAD_TRUST: '1' }).code, 1);
    assert.equal(readFileSync(list, 'utf8'), line(spare), 'a refused list is put back');
    assert.ok(existsSync(path.join(s.root, 'root/.ssh/pip_dao_approver')));

    const done = s.run(KEYS, ['approver', mine]);
    assert.equal(done.code, 0, done.out);
    assert.equal(readFileSync(list, 'utf8'), `assembly namespaces="git" ${mine.split(' ').slice(0, 2).join(' ')}\n`);
    assert.deepEqual(readdirSync(path.join(s.root, 'root/.ssh')), ['authorized_keys']);
    assert.deepEqual(readdirSync(path.join(s.root, 'etc/game')).sort(), ['allowed_signers', 'dao_approvers']);
  });
});

describe('offsite-backup.sh', { skip: needs(['ssh-keygen', 'gpg', 'tar']) }, () => {
  /** @param {number} n */
  const day = (n) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
  const TO = 'sftp://pip@storage.example:23/copies';
  const setup = () => {
    const s = stand();
    const store = path.join(s.root, 'storage');
    mkdirSync(path.join(store, 'copies'), { recursive: true });
    const host = s.key('host').split(' ').slice(0, 2).join(' ');
    s.tool('ssh-keyscan', `echo "[storage.example]:23 ${host}"`);
    s.tool('systemctl', 'echo "$*" >> "$R/systemctl"');
    // understands the few commands the script sends
    s.tool('sftp', `[ -z "\${NO_STORAGE:-}" ] || exit 255
cd "$R/storage" || exit 1
while IFS= read -r line; do
  soft=0; case "$line" in -*) soft=1; line="\${line#-}" ;; esac
  eval "set -- $line"
  case "$1" in cd) cd "$2" 2> /dev/null ;; mkdir) mkdir "$2" 2> /dev/null ;; put) cp "$2" "$3" ;; rm) rm "$2" 2> /dev/null ;; rename) mv "$2" "$3" ;; ls) ls -1 ;; *) false ;; esac || [ "$soft" = 1 ] || exit 1
done`);
    const home = path.join(s.root, 'owner');
    mkdirSync(home, { mode: 0o700 });
    /** @param {string[]} args @param {Buffer} [input] */
    const owner = (args, input) => spawnSync('gpg', ['--homedir', home, '--batch', '--quiet', '--no-tty', '--pinentry-mode', 'loopback', '--passphrase', '', ...args], { input });
    assert.equal(owner(['--quick-gen-key', 'pip-backup', 'future-default', 'default', 'never']).status, 0);
    s.put('backup-key.asc', owner(['--armor', '--export']).stdout.toString());
    s.put('private.asc', owner(['--armor', '--export-secret-keys']).stdout.toString());
    /** @param {string} text */
    const print = (text) => spawnSync('ssh-keygen', ['-lf', '-'], { input: text, encoding: 'utf8' }).stdout.split(' ')[1];
    /** @param {string} name @param {number} [age] */
    const copy = (name, age = 0) => { s.put(name, `data of ${path.basename(name)}`); const at = new Date(Date.now() - age * 86_400_000); utimesSync(path.join(s.root, name), at, at); };
    mkdirSync(path.join(s.root, 'etc/systemd/system'), { recursive: true });
    mkdirSync(path.join(s.root, 'usr/local/sbin'), { recursive: true });
    const start = (hostKey = print(host), key = 'backup-key.asc', extra = {}) => s.run(OFFSITE, ['setup', path.join(s.root, key), TO], { HOST_KEY: hostKey, ...extra });
    return { ...s, store: path.join(store, 'copies'), owner, copy, start };
  };

  test('asks to compare the storage key first, then sends one copy that only the owner can open', () => {
    const s = setup();
    s.copy(`var/backups/game/life-${day(1)}.db.gz`, 1);
    s.copy(`var/backups/game/life-${day(0)}.db.gz`);
    s.copy(`var/backups/game/office-${day(0)}.db.gz`);
    s.copy(`var/backups/community/wiki-${day(0)}.sqlite.gz`);
    const first = s.start('');
    assert.equal(first.code, 0, first.out);
    assert.match(first.out, /Nothing is sent yet/);
    assert.deepEqual(readdirSync(s.store), []);
    assert.match(s.start('SHA256:other').out, /does not show the key/);

    for (const n of [20, 14, 13]) writeFileSync(path.join(s.store, `game-${day(n)}.tar.gpg`), 'old');
    writeFileSync(path.join(s.store, 'something-else'), 'not ours');
    const done = s.start();
    assert.equal(done.code, 0, done.out);
    assert.deepEqual(readdirSync(s.store).sort(), [`game-${day(13)}.tar.gpg`, `game-${day(0)}.tar.gpg`, 'something-else']);
    const sent = readFileSync(path.join(s.store, `game-${day(0)}.tar.gpg`));
    assert.ok(!sent.includes('data of'));
    const open = s.owner(['--decrypt'], sent);
    assert.equal(open.status, 0, open.stderr.toString());
    const names = spawnSync('tar', ['-tf', '-'], { input: open.stdout, encoding: 'utf8' }).stdout.trim().split('\n').map((n) => path.basename(n)).sort();
    assert.deepEqual(names, [`life-${day(0)}.db.gz`, `office-${day(0)}.db.gz`, `wiki-${day(0)}.sqlite.gz`]);
    assert.match(readFileSync(path.join(s.root, 'systemctl'), 'utf8'), /enable --quiet --now game-offsite\.timer/);
    assert.deepEqual(readdirSync(path.join(s.root, 'var/lib/game-offsite')), ['last']);

    // a second run on the same day replaces the first
    assert.equal(s.run(OFFSITE, ['now']).code, 0);
    assert.equal(readdirSync(s.store).length, 3);
    assert.match(s.run(OFFSITE, ['status']).out, /storage\.example, folder copies/);
  });

  test('refuses a private key, says when a backup has stopped, and fails when the storage does not answer', () => {
    const s = setup();
    assert.match(s.start(undefined, 'private.asc').out, /PRIVATE key/);
    assert.match(s.start().out, /no fresh backup/);
    s.copy(`var/backups/game/office-${day(0)}.db.gz`);
    s.copy(`var/backups/game/life-${day(5)}.db.gz`, 5);
    const late = s.run(OFFSITE, ['now']);
    assert.equal(late.code, 1);
    assert.match(late.out, /life-\*\.db\.gz is more than two days old, so it was not sent/);
    assert.match(late.out, /office-/);
    const away = s.run(OFFSITE, ['now'], { NO_STORAGE: '1' });
    assert.equal(away.code, 1);
    assert.match(away.out, /did not arrive/);
  });
});

describe('backup-watch.sh', { skip: needs(['gzip', 'curl']) }, () => {
  const ADDRESS = 'https://watch.example/ping/abc-123';
  const setup = () => {
    const s = stand();
    // curl writes down the address it was told to open; systemctl what it was told to do.
    s.tool('curl', 'case "$*" in *://*) exit 9 ;; esac\ncat >> "$R/opened"; exit "${CURL_CODE:-0}"');
    s.tool('systemctl', 'echo "$*" >> "$R/systemctl"');
    /** @param {string} file @param {number} [days] @param {string | Buffer} [data] */
    const backup = (file, days = 0, data = gzipSync('data')) => {
      s.put(file, '');
      writeFileSync(path.join(s.root, file), data);
      const at = Date.now() / 1000 - days * 86400;
      utimesSync(path.join(s.root, file), at, at);
    };
    const opened = () => (existsSync(path.join(s.root, 'opened')) ? readFileSync(path.join(s.root, 'opened'), 'utf8') : '');
    for (const dir of ['etc/systemd/system', 'etc/update-motd.d', 'usr/local/sbin']) mkdirSync(path.join(s.root, dir), { recursive: true });
    s.put('etc/game/game.env', 'STORAGE=sqlite\nSECRET=not-for-anyone\n');
    s.put('var/lib/game/life.db', 'x');
    s.put('var/lib/game/office.db', 'x');
    backup('var/backups/game/life-2026-12-21.db.gz');
    backup('var/backups/game/office-2026-12-21.db.gz');
    return { ...s, backup, opened };
  };

  test('good backups: a quiet login, and the check-in address is opened and nothing else is sent', () => {
    const s = setup();
    const first = s.run(WATCH, ['setup', ADDRESS]);
    assert.equal(first.code, 0, first.out);
    assert.match(first.out, /Every backup is there, fresh and whole/);
    assert.equal(s.opened(), `url = "${ADDRESS}"\n`);
    assert.match(readFileSync(path.join(s.root, 'systemctl'), 'utf8'), /enable --quiet --now backup-watch\.timer/);
    assert.equal(s.run(WATCH, ['login']).out, '');
    assert.doesNotMatch(s.run(WATCH, ['status']).out, /abc-123/, 'the address stays private');
    const gone = s.run(WATCH, ['off']);
    assert.equal(gone.code, 0, gone.out);
    for (const file of ['etc/game/backup-watch', 'etc/update-motd.d/99-backup-watch', 'etc/systemd/system/backup-watch.timer', 'usr/local/sbin/backup-watch'])
      assert.equal(existsSync(path.join(s.root, file)), false, file);
  });

  test('a missing, old or damaged backup fails the check, shows at login and is told without a reason', () => {
    for (const [spoil, words] of /** @type {const} */ ([
      [(s) => rmSync(path.join(s.root, 'var/backups/game/office-2026-12-21.db.gz')), /Back office: there is no backup at all/],
      [(s) => s.backup('var/backups/game/life-2026-12-21.db.gz', 3), /Games: the newest backup is from .* has stopped/],
      [(s) => s.backup('var/backups/game/life-2026-12-21.db.gz', 0, 'half a file'), /Games: the newest backup, life-2026-12-21\.db\.gz, is damaged/],
      [(s) => s.backup('var/backups/game/life-2026-12-21.db.gz', 0, ''), /Games: .* is damaged/],
      [(s) => s.put('var/lib/wiki/data/wiki.sqlite', 'x'), /Wiki: there is no backup at all/],
      [(s) => mkdirSync(path.join(s.root, 'var/discourse/shared/standalone'), { recursive: true }), /Forum: there is no backup at all/],
      [(s) => s.put('etc/game/offsite/target', 'x'), /Copy outside the server: the last one arrived never/],
      [(s) => { s.put('etc/game/offsite/target', 'x'); s.put('var/lib/game-offsite/last', '2026-01-02T04:40Z 99\n'); }, /arrived 2026-01-02T04:40Z/],
      [(s) => rmSync(path.join(s.root, 'var/lib/game/life.db')), /Games: the database is not where/],
    ])) {
      const s = setup();
      spoil(s);
      s.put('etc/game/backup-watch', ADDRESS);
      const found = s.run(WATCH, ['now']);
      assert.equal(found.code, 1, found.out);
      assert.match(found.out, words);
      assert.equal(s.opened(), `url = "${ADDRESS}/fail"\n`);
      const seen = s.run(WATCH, ['login']).out;
      assert.match(seen, /BACKUP PROBLEM/);
      assert.match(seen, words);
      assert.doesNotMatch(found.out + seen, /not-for-anyone/);
    }
  });

  test('a problem that is over goes away; games kept elsewhere need no copy here; a silent check is a problem too', () => {
    const s = setup();
    s.backup('var/backups/game/life-2026-12-21.db.gz', 3);
    assert.equal(s.run(WATCH, ['now']).code, 1);
    s.backup('var/backups/game/life-2026-12-22.db.gz');
    assert.equal(s.run(WATCH, ['now']).code, 0);
    assert.equal(s.run(WATCH, ['login']).out, '');
    assert.equal(s.opened(), '', 'without an address nothing is opened');
    const old = Date.now() / 1000 - 3 * 86400;
    utimesSync(path.join(s.root, 'var/lib/game-backup-watch/last'), old, old);
    assert.match(s.run(WATCH, ['login']).out, /morning check itself has stopped/);
    s.put('etc/game/game.env', 'STORAGE="firestore"\n');
    rmSync(path.join(s.root, 'var/lib/game/life.db'));
    assert.equal(s.run(WATCH, ['now']).code, 0);
  });

  test('a check-in address that does not answer is itself a problem, and odd addresses are refused', () => {
    const s = setup();
    s.put('etc/game/backup-watch', ADDRESS);
    assert.equal(s.run(WATCH, ['now'], { CURL_CODE: '22' }).code, 1);
    assert.match(s.run(WATCH, ['login']).out, /did not answer/);
    for (const bad of ['http://watch.example/a', 'https://watch.example', 'https://watch.example/a?b=c', 'https://watch.example/a"\nurl = "x', 'ftp://x/y'])
      assert.match(s.run(WATCH, ['setup', bad]).out, /The address looks like/, bad);
  });
});
