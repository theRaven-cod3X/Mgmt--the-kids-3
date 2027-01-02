// Test the installer’s preflight without root, a network connection or the VPS's own config.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../', import.meta.url));
const run = (program, args, settings = {}) => spawnSync(program, args, {
  cwd, encoding: 'utf8', env: { PATH: process.env.PATH || '', ...settings },
});
const bash = process.platform !== 'win32' && run('bash', ['-c', '(( BASH_VERSINFO[0] >= 4 ))']).status === 0;
const roles = {
  DOMAINS: 'play.example www.play.example', CROSSROADS: 'map.example', SHOP: 'shop.example',
  KIDS: 'garden.example www.garden.example', TEENS: 'workshop.example',
  SHOP_KIDS: 'shop.garden.example', SHOP_TEENS: 'shop.workshop.example', SHOP_ADULTS: 'shop.play.example',
};
const check = (settings, file = '/dev/null') => run('bash', ['-c', `
  source deploy/vps-setup.sh
  CONF="$1"
  read_age_links
  printf '%s' "$AGE_LINK_NAMES"
`, 'helper', file], settings);

describe('VPS age shortcuts', { skip: !bash && 'needs bash 4 or newer' }, () => {
  test('the CLI plan supplies a valid destination for every age shortcut', {
    skip: run('python3', ['--version']).status !== 0 && 'needs python3',
  }, () => {
    const plan = run('python3', ['deploy/setup.py', '--dry-run', '--config', 'deploy/hosting.json']);
    assert.equal(plan.status, 0, plan.stdout + plan.stderr);
    const settings = Object.fromEntries([...plan.stdout.matchAll(/([A-Z_]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
    const names = settings.AGE_LINKS.split(' ').map(item => item.split('>')[0]);
    assert.equal(names.length, 14);
    for (const site of ['malign.io', 'malign.me', 'malign.tech', 'malign.shop', 'gameoflife.digital'])
      assert.ok(settings.AGE_LINKS.split(' ').includes(`passport.${site}>https://malign.me/makers/passport.html?from=mars`), site);
    const result = check(settings);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, names.join(' '));
    const raven = (env) => run('bash', ['-c', 'source deploy/vps-setup.sh; CONF=/dev/null; read_raven; echo "$RAVEN_NAMES"'], env);
    assert.equal(settings.RAVEN, '1');
    const printed = raven(settings);
    assert.equal(printed.status, 0, printed.stderr);
    assert.equal(printed.stdout.trim().split(' ').length, 6);
    assert.ok(printed.stdout.trim().split(' ').includes('crypto.gameoflife.digital'));
    assert.match(plan.stdout, /^ +crypto\.gameoflife\.digital$/m);
    assert.equal(raven({ ...settings, RAVEN:'0' }).stdout.trim(), '');
    assert.equal(raven({ ...settings, RAVEN:'2' }).status, 1);
    assert.equal(raven({ ...settings, SHOP_KIDS:settings.SHOP_ADULTS }).status, 1);
    assert.equal(raven({ ...settings, KIDS:settings.TEENS }).status, 1);
  });

  test('the adult DAO shortcut is optional, tied to the game and has one role', {
    skip: run('python3', ['--version']).status !== 0 && 'needs python3',
  }, t => {
    const list = (...args) => run('python3', ['deploy/setup.py', '--list-hosts', '--domains', 'gameoflife.digital', ...args]);
    assert.equal(list().stdout.trim(), 'gameoflife.digital');
    assert.equal(list('--dao-alias').stdout.trim(), 'gameoflife.digital\ndao.gameoflife.digital');
    assert.equal(list('--dao-alias', '--forum', 'dao.gameoflife.digital').status, 1);
    assert.equal(list('--dao-alias', '--domains', 'play.example').status, 1);

    const dir = mkdtempSync(join(tmpdir(), 'pip-dao-route-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const saved = join(dir, 'deploy.conf'), config = join(dir, 'sites.json');
    writeFileSync(saved, 'DAO_ALIAS=1\n');
    const readAlias = (settings) => run('bash', ['-c',
      'source deploy/vps-setup.sh; CONF="$1"; read_dao_alias; printf "%s" "$DAO_ALIAS_NAME"', 'read', saved],
    { DOMAINS: 'gameoflife.digital', ...settings });
    assert.equal(readAlias({}).stdout, 'dao.gameoflife.digital');
    assert.equal(readAlias({ DOMAINS: 'play.example' }).status, 1);
    assert.equal(readAlias({ DAO_ALIAS: '2' }).status, 1);
    assert.equal(readAlias({ DAO_ALIAS: '0' }).stdout, '');
    writeFileSync(config, JSON.stringify({ domains: 'gameoflife.digital', dao_alias: false }));
    const plan = run('python3', ['deploy/setup.py', '--dry-run', '--config', config]);
    assert.equal(plan.status, 0, plan.stdout + plan.stderr);
    assert.match(plan.stdout, /DAO_ALIAS="0"/);
    writeFileSync(config, JSON.stringify({ dao_alias: 'false' }));
    assert.equal(list('--config', config).status, 1);
  });

  test('optional roles, configured secondary names and non-age redirects remain usable', () => {
    const absent = check({ DOMAINS: roles.DOMAINS });
    assert.equal(absent.status, 0, absent.stderr);
    assert.equal(absent.stdout, '');
    // The old seniors names lead to the adults' site. A server set up before December 2026 remembers them with ?slow=1.
    for (const to of ['https://play.example', 'https://play.example/?slow=1']) {
      const gameOnly = check({ DOMAINS: roles.DOMAINS, AGE_LINKS: 'seniors.play.example>' + to });
      assert.equal(gameOnly.status, 0, gameOnly.stderr);
      assert.equal(gameOnly.stdout, 'seniors.play.example');
    }
    const result = check({ ...roles, AGE_LINKS: [
      'kids.map.example>https://www.garden.example',
      'teens.shop.example>https://shop.workshop.example',
      'seniors.play.example>https://play.example/?slow=1',
      'adults.custom.example>https://shop.play.example',
      'music.custom.example>https://map.example/music.html',
      'passport.map.example>https://garden.example/makers/passport.html?from=mars',
    ].join(' ') });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, 'kids.map.example teens.shop.example seniors.play.example adults.custom.example music.custom.example passport.map.example');
  });

  test('rejects misdirected age shortcuts before Caddy configuration', () => {
    const invalid = [
      'kids.custom.example>https://play.example', 'www.kids.map.example>https://workshop.example',
      'teens.shop.example>https://shop.play.example', 'teens.map.example>https://shop.workshop.example',
      'kids.shop.example>https://garden.example', 'adults.map.example>https://garden.example',
      'seniors.shop.example>https://garden.example', 'seniors.play.example>https://play.example/?slow=0', 'adults.map.example>https://play.example/?slow=1',
      'kids.map.example>https://garden.example.invalid', 'kids.map.example>https://garden.example/?next=play.example',
      'passport.map.example>https://play.example/makers/passport.html?from=mars', 'passport.map.example>https://garden.example',
      'teens.map.example>https://workshop.example/community.html', 'kids.map.example>http://garden.example',
    ];
    for (const link of invalid) {
      const result = check({ ...roles, AGE_LINKS: link });
      assert.equal(result.status, 1, link);
      assert.match(result.stderr, /Invalid AGE_LINKS/);
    }
    const missing = check({ ...roles, KIDS: '', AGE_LINKS: 'kids.map.example>https://garden.example' });
    assert.equal(missing.status, 1);
  });

  test('rejects stale remembered routes and allows their explicit replacement', t => {
    const dir = mkdtempSync(join(tmpdir(), 'vn-routes-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const file = join(dir, 'deploy.conf');
    writeFileSync(file, 'AGE_LINKS="kids.map.example>https://play.example"\n');
    const stale = check(roles, file);
    assert.equal(stale.status, 1);
    assert.match(stale.stderr, /Invalid AGE_LINKS/);
    const replaced = check({ ...roles, AGE_LINKS: 'kids.map.example>https://garden.example' }, file);
    assert.equal(replaced.status, 0, replaced.stderr);
    assert.equal(replaced.stdout, 'kids.map.example');
  });
});

test('the hand release in HOSTINGER.md names the same sites as deploy/hosting.json', {
  skip: run('python3', ['--version']).status !== 0 && 'needs python3',
}, () => {
  const plan = run('python3', ['deploy/setup.py', '--dry-run', '--config', 'deploy/hosting.json']);
  assert.equal(plan.status, 0, plan.stdout + plan.stderr);
  const planned = Object.fromEntries([...plan.stdout.matchAll(/([A-Z_]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
  const guide = readFileSync(join(cwd, 'deploy', 'HOSTINGER.md'), 'utf8');
  const section = guide.slice(guide.indexOf('### Releasing a new main by hand'), guide.indexOf('### When a commit does not go live'));
  const line = section.split('\n').find(l => l.startsWith('cd /root/game-setup && RUN_TESTS=0 '));
  assert.ok(line, 'the setup step is in the guide');
  const used = Object.fromEntries([...line.matchAll(/([A-Z_]+)=(?:"([^"]*)"|(\S+))/g)].map(([, k, q, b]) => [k, q ?? b]));
  for (const key of ['DOMAINS', 'CROSSROADS', 'KIDS', 'TEENS', 'SHOP', 'SHOP_KIDS', 'SHOP_TEENS', 'SHOP_ADULTS', 'AGE_LINKS', 'RAVEN', 'DAO_ALIAS']) {
    assert.equal(used[key], planned[key], key);
  }
  assert.equal(used.AUTO_DEPLOY, '0');
  assert.equal(used.HARDEN_SSH, '0');
  assert.ok(!('FORUM' in used) && !('WIKI' in used), 'the forum and wiki stay a separate step');
});
