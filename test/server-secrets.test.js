// deploy/server-secrets.sh, run against a stand-in /etc/game in a temporary folder, and deploy/SECRETS.md beside it.
// Every value here is made up for the test. gpg and tar are real.
import { describe, test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { keyRing } from '../server/keys.js';

const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SCRIPT = path.join(REPO, 'deploy', 'server-secrets.sh');
const source = readFileSync(SCRIPT, 'utf8');
/** @param {string} tool */
const has = (tool) => process.platform === 'linux' && spawnSync('bash', ['-c', `command -v ${tool}`], { stdio: 'ignore' }).status === 0;
/** @param {string[]} tools */
const needs = (tools) => { const none = tools.filter((t) => !has(t)); return none.length ? `needs ${none.join(', ')}` : false; };

/** @type {string[]} */
const made = [];
after(() => { for (const dir of made) rmSync(dir, { recursive: true, force: true }); });

const VALUES = { ACCOUNT_SECRET: 'a1'.repeat(32), ADMIN_TOKEN: 'b2'.repeat(32), NICKNAME_SECRET: 'c3'.repeat(32) };
const GAME = `# Settings\nPORT=8080\n\n${Object.entries(VALUES).map(([k, v]) => `${k}=${v}`).join('\n')}\n# OPENAI_API_KEY=\n# OPENAI_MODEL=\n`;
const KEY = `sk-${'proj'}-${'x9'.repeat(20)}`;

function stand(game = GAME) {
  const root = mkdtempSync(path.join(tmpdir(), 'vn-secrets-'));
  made.push(root);
  mkdirSync(path.join(root, 'etc/game'), { recursive: true });
  /** @param {string} name @param {string} text @param {number} [mode] */
  const put = (name, text, mode = 0o600) => { const file = path.join(root, 'etc/game', name); writeFileSync(file, text, { mode }); chmodSync(file, mode); };
  if (game) put('game.env', game);
  /** @param {string[]} args @param {string | Buffer} [input] */
  const run = (args, input = '') => {
    const done = spawnSync('bash', [SCRIPT, ...args], { input, encoding: 'utf8', env: { PATH: process.env.PATH || '/usr/bin:/bin', HOME: root, LC_ALL: 'C', SERVER_SECRETS_ROOT: root } });
    return { code: done.status, out: done.stdout + done.stderr };
  };
  /** @param {string} [name] */
  const read = (name = 'game.env') => readFileSync(path.join(root, 'etc/game', name), 'utf8');
  return { root, put, run, read };
}

describe('server-secrets.sh', { skip: needs(['bash', 'awk', 'openssl']) }, () => {
  test('check shows names, never a value, and says what is wrong', () => {
    const s = stand();
    const fine = s.run(['check']);
    assert.equal(fine.code, 0, fine.out);
    assert.match(fine.out, /set {4}ACCOUNT_SECRET\n/);
    assert.match(fine.out, /off {4}OPENAI_API_KEY\n/);
    assert.match(fine.out, /Nothing is wrong/);

    s.put('game.env', `${GAME.replace(/NICKNAME_SECRET=.*\n/, '')}OPENAI_API_KEY=${KEY}\nTURNSTILE_SECRET_KEY=tooshort\nOPENAI_MODLE=x\nPORT=1\n${VALUES.ADMIN_TOKEN}\nOIDC_KEY_FILE=/etc/game/oidc-key.pem\n`, 0o644);
    const before = s.read();
    const no = s.run(['check']);
    assert.equal(no.code, 1);
    for (const why of [/chmod 600/, /NICKNAME_SECRET is missing/, /set: OPENAI_API_KEY\. Still missing: OPENAI_MODEL/, /TURNSTILE_SECRET_KEY is set, and does not look/,
      /OPENAI_MODLE .* typing mistake/, /PORT is in .* twice/, /line \d+ of .* is not NAME=value/, /OIDC_KEY_FILE names a file that is not there/]) assert.match(no.out, why);
    for (const value of [...Object.values(VALUES), KEY, 'tooshort']) assert.ok(!(fine.out + no.out).includes(value), 'a value was printed');
    assert.equal(s.read(), before);
  });

  test('set takes a value from the prompt only, and changes one line', () => {
    const s = stand();
    const done = s.run(['set', 'OPENAI_API_KEY'], `  ${KEY}\r\n`);
    assert.equal(done.code, 0, done.out);
    assert.ok(!done.out.includes(KEY));
    assert.equal(s.read(), GAME.replace('# OPENAI_API_KEY=', `OPENAI_API_KEY=${KEY}`));
    assert.equal(statSync(path.join(s.root, 'etc/game/game.env')).mode & 0o777, 0o600);
    assert.equal(s.run(['set', 'OPENAI_PRICES'], '{"m":{"in":0.1,"out":0.5}}\n').code, 0);
    assert.match(s.read(), /^OPENAI_PRICES='\{"m":\{"in":0\.1,"out":0\.5\}\}'$/m);
    assert.equal(s.run(['off', 'OPENAI_API_KEY']).code, 0);
    assert.ok(!s.read().includes(KEY));

    const before = s.read();
    /** @type {[string[], string, RegExp][]} */
    const refused = [
      [['set', 'OPENAI_API_KEY', KEY], '', /history/], [['set', `OPENAI_API_KEY=${KEY}`], '', /history/], [['set', 'OPENAI_API_KEY'], 'hello\n', /does not look like/],
      [['set', 'OPENAI_API_KEY'], '', /Nothing was typed/], [['set', 'ACCOUNT_SECRET'], 'x\n', /never typed/], [['set', 'NO_SUCH_NAME'], 'x\n', /not a setting/],
      [['set', 'OPENAI_MODEL'], `${'word '.repeat(12)}\n`, /recovery words/], [['set', 'OPENAI_MODEL'], "it's\n", /cannot go into/], [['set', 'SMTP_PASSWORD'], 'x\n', /There is no .*community\.env/],
      [['off', 'ACCOUNT_SECRET'], '', /needs ACCOUNT_SECRET/], [['renew', 'ACCOUNT_SECRET'], '', /does not read ACCOUNT_SECRET_OLD yet/], [['set', 'ACCOUNT_SECRET_OLD'], 'x\n', /never typed/], [['renew', 'OPENAI_API_KEY'], '', /not one this script/],
    ];
    for (const [args, input, why] of refused) {
      const no = s.run(args, input);
      assert.equal(no.code, 1, no.out);
      assert.match(no.out, why);
      assert.ok(!no.out.includes(KEY));
    }
    assert.equal(s.read(), before);
    assert.deepEqual(readdirSync(path.join(s.root, 'etc/game')), ['game.env'], 'no half-written file stays behind');
  });

  test('the forum password goes to the forum file as it was typed, and renew makes a new token', () => {
    const s = stand();
    s.put('community.env', 'SMTP_ADDRESS=\nSMTP_PASSWORD=\n');
    assert.equal(s.run(['set', 'SMTP_PASSWORD'], 'p\\1 &$x|\'"#\n').code, 0);
    assert.equal(s.read('community.env'), 'SMTP_ADDRESS=\nSMTP_PASSWORD=\'p\\1 &$x|\'"#\'\n');
    const done = s.run(['renew', 'ADMIN_TOKEN']);
    assert.equal(done.code, 0, done.out);
    const token = /^ADMIN_TOKEN=([0-9a-f]{64})$/m.exec(s.read())?.[1] || '';
    assert.ok(token && token !== VALUES.ADMIN_TOKEN && !done.out.includes(token));
  });
});

describe('a new ACCOUNT_SECRET', { skip: needs(['bash', 'awk', 'openssl']) }, () => {
  /** @param {string} text */
  const settings = (text) => Object.fromEntries([...text.matchAll(/^([A-Z_]+)=(.*)$/gm)].map((m) => [m[1], m[2].replace(/^'(.*)'$/, '$1')]));
  /** @param {string} text */
  const ring = (text) => { const e = settings(text); return keyRing({ current: e.ACCOUNT_SECRET, earlier: (e.ACCOUNT_SECRET_OLD || '').split(',').filter(Boolean), forum: e.FORUM_ID_SECRET, chamber: e.CHAMBER_SECRET }); };
  const ready = (game = GAME) => {
    const s = stand(game);
    mkdirSync(path.join(s.root, 'opt/game/current/server'), { recursive: true });
    writeFileSync(path.join(s.root, 'opt/game/current/server/server.js'), 'process.env.ACCOUNT_SECRET_OLD; process.env.FORUM_ID_SECRET; process.env.CHAMBER_SECRET;');
    return s;
  };

  test('the server reads what the script writes, and nobody is locked out', () => {
    const s = ready();
    const first = ring(GAME);
    for (const round of [1, 2]) {
      const before = ring(s.read());
      const done = s.run(['renew', 'ACCOUNT_SECRET']);
      assert.equal(done.code, 0, done.out);
      const text = s.read(), now = settings(text), after = ring(text);
      assert.match(now.ACCOUNT_SECRET, /^v2:[0-9a-f]{64}$/);
      assert.equal(now.ACCOUNT_SECRET_OLD.split(',').length, round);
      assert.ok(after.earlier('accounts').includes(before.key('accounts')), 'the key before is still tried');
      assert.ok(after.earlier('accounts').includes(first.key('accounts')), 'and so is the first one');
      for (const purpose of /** @type {const} */ (['forum', 'chamber'])) assert.equal(after.key(purpose), first.key(purpose));
      assert.deepEqual(after.unpinned, []);
      for (const value of Object.values(now).filter((v) => v.length > 20)) assert.ok(!done.out.includes(value), 'a value was printed');
      assert.equal(s.run(['check']).code, 0);
    }
    assert.deepEqual(readdirSync(path.join(s.root, 'etc/game')), ['game.env']);
    assert.equal(statSync(path.join(s.root, 'etc/game/game.env')).mode & 0o777, 0o600);

    const full = s.read();
    for (const name of ['FORUM_ID_SECRET', 'CHAMBER_SECRET']) assert.match(s.run(['off', name]).out, /for good/);
    assert.equal(s.run(['off', 'ACCOUNT_SECRET_OLD'], 'yes\n').code, 1);
    assert.equal(s.read(), full);
    assert.equal(s.run(['off', 'ACCOUNT_SECRET_OLD'], 'take it away\n').code, 0);
    const last = ring(s.read());
    assert.deepEqual(last.earlier('accounts'), []);
    for (const purpose of /** @type {const} */ (['forum', 'chamber'])) assert.equal(last.key(purpose), first.key(purpose));
  });

  test('it stops before it changes anything when the result could not work', () => {
    const v2 = `v2:${'d4'.repeat(32)}`;
    /** @param {string} value */
    const having = (value) => GAME.replace(/^ACCOUNT_SECRET=.*$/m, `ACCOUNT_SECRET=${value}`);
    /** @type {[string, RegExp][]} */
    const refused = [[having(v2), /cannot be made from/], [having('short'), /too short/], [having(`${'a1'.repeat(20)},b`), /comma/],
      [`${GAME}ACCOUNT_SECRET_OLD=${VALUES.ACCOUNT_SECRET}\n`, /already/]];
    for (const [game, why] of refused) {
      const s = ready(game);
      const no = s.run(['renew', 'ACCOUNT_SECRET']);
      assert.equal(no.code, 1, no.out);
      assert.match(no.out, why);
      assert.equal(s.read(), game);
      assert.deepEqual(readdirSync(path.join(s.root, 'etc/game')), ['game.env']);
    }
    const s = ready(`${GAME}ACCOUNT_SECRET_OLD=${'e5'.repeat(32)}\n`);
    assert.match(s.run(['check']).out, /FORUM_ID_SECRET is missing/);
    assert.match(s.run(['off', 'ACCOUNT_SECRET_OLD'], 'take it away\n').out, /stands in for it/);
  });
});

describe('a locked copy of the secrets', { skip: needs(['bash', 'awk', 'gpg', 'tar', 'openssl']) }, () => {
  /** @param {string} dir @param {string[]} args @param {Buffer} [input] */
  const gpg = (dir, args, input) => {
    const done = spawnSync('gpg', ['--homedir', dir, '--batch', '--quiet', '--no-tty', '--pinentry-mode', 'loopback', '--passphrase', '', ...args], { input });
    assert.equal(done.status, 0, String(done.stderr));
    return done.stdout;
  };
  test('save locks it, only the private key opens it, and restore puts it on an empty server', () => {
    const s = stand();
    s.put('oidc-key.pem', 'made up', 0o640);
    s.put('allowed_signers', 'public');
    mkdirSync(path.join(s.root, 'var/lib/dukat/config'), { recursive: true });
    writeFileSync(path.join(s.root, 'var/lib/dukat/config/priv_validator_key.json'), 'the signing key');
    const ring = path.join(s.root, 'ring');
    mkdirSync(ring, { mode: 0o700 });
    gpg(ring, ['--quick-gen-key', 'fixture', 'future-default', 'default', 'never']);
    const pub = path.join(s.root, 'backup-key.asc');
    writeFileSync(pub, gpg(ring, ['--armor', '--export', 'fixture']));
    const file = path.join(s.root, 'secrets.tar.gpg');
    const saved = s.run(['save', pub, file]);
    assert.equal(saved.code, 0, saved.out);
    assert.match(saved.out, /It holds: game\.env oidc-key\.pem\n/);
    assert.ok(!readFileSync(file).includes(VALUES.ACCOUNT_SECRET));
    assert.match(s.run(['save', pub, file]).out, /already there/);
    const priv = path.join(s.root, 'private.asc');
    writeFileSync(priv, gpg(ring, ['--armor', '--export-secret-keys', 'fixture']));
    assert.match(s.run(['save', priv, `${file}2`]).out, /PRIVATE key/);
    assert.ok(!existsSync(`${file}2`));

    const open = gpg(ring, ['-d', file]);
    spawnSync('gpgconf', ['--homedir', ring, '--kill', 'all']);
    const fresh = stand('');
    const back = fresh.run(['restore'], open);
    assert.equal(back.code, 0, back.out);
    assert.equal(fresh.read(), GAME);
    assert.deepEqual(readdirSync(path.join(fresh.root, 'etc/game')).sort(), ['game.env', 'oidc-key.pem']);
    assert.equal(statSync(path.join(fresh.root, 'etc/game/game.env')).mode & 0o777, 0o600);
    assert.match(fresh.run(['restore'], open).out, /already there/);
  });

  test('restore refuses anything that is not such a copy', () => {
    const s = stand('');
    const dir = path.join(s.root, 'bad');
    mkdirSync(dir);
    writeFileSync(path.join(dir, 'game.env'), GAME);
    writeFileSync(path.join(dir, 'other'), 'x');
    symlinkSync('/etc/passwd', path.join(dir, 'community.env'));
    /** @param {string[]} args */
    const tar = (...args) => spawnSync('tar', ['-C', dir, '-cf', '-', ...args]).stdout;
    /** @type {[string | Buffer, RegExp][]} */
    const refused = [['hello', /not an opened copy/], [tar('game.env', 'other'), /does not belong/], [tar('game.env', 'community.env'), /not an ordinary file/],
      [tar('./game.env'), /does not belong/], [tar('--transform=s,^,../,', '-P', 'game.env'), /does not belong/]];
    for (const [input, why] of refused) {
      const no = s.run(['restore'], input);
      assert.equal(no.code, 1, no.out);
      assert.match(no.out, why);
    }
    assert.deepEqual(readdirSync(path.join(s.root, 'etc/game')), []);
  });
});

describe('the list of secrets', () => {
  const guide = readFileSync(path.join(REPO, 'deploy', 'SECRETS.md'), 'utf8');
  /** @param {string} name */
  const list = (name) => (new RegExp(`^${name}=["']([^"']*)["']`, 'm').exec(source)?.[1] || '').trim();
  const secrets = list('SECRETS').split('\n').map((l) => l.split(' ')[0]);

  test('the guide names every secret the script knows', () => {
    assert.ok(secrets.length >= 16);
    for (const name of secrets) assert.ok(guide.includes(`\`${name}\``), `${name} is not in deploy/SECRETS.md`);
  });

  test('the script knows every setting the server reads', () => {
    const known = new Set([...list('ALSO').split(' '), ...['game', 'community'].flatMap((f) => [...readFileSync(path.join(REPO, 'deploy', `${f}.env.example`), 'utf8')
      .matchAll(/^(?:# ?)?([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1]))]);
    /** @param {string} dir @returns {string[]} */
    const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(dir, e.name)) : e.name.endsWith('.js') ? [path.join(dir, e.name)] : []);
    const used = new Set(walk(path.join(REPO, 'server')).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/\benv\.([A-Z][A-Z0-9_]{2,})\b/g)].map((m) => m[1])));
    assert.ok(used.size > 50);
    assert.deepEqual([...used].filter((name) => !known.has(name)), []);
    // a new secret must be added to the list, so that "check" and the guide know it
    const secret = [...known].filter((n) => /(_SECRET|_TOKEN|_API_KEY|_PASSWORD|_SECRET_KEY|_UPGRADE_KEY)$/.test(n) && n !== 'FIREBASE_AUTH_WEB_API_KEY');
    assert.deepEqual(secret.filter((n) => !secrets.includes(n)), []);
  });
});
