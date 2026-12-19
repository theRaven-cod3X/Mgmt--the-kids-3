// Test the installer’s preflight without root, a network connection or the VPS's own config.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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
    assert.equal(names.length, 9);
    const result = check(settings);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, names.join(' '));
    const raven = (env) => run('bash', ['-c', 'source deploy/vps-setup.sh; CONF=/dev/null; read_raven; echo "$RAVEN_NAMES"'], env);
    assert.equal(settings.RAVEN, '1');
    const printed = raven(settings);
    assert.equal(printed.status, 0, printed.stderr);
    assert.equal(printed.stdout.trim().split(' ').length, 6);
    assert.equal(raven({ ...settings, RAVEN:'0' }).stdout.trim(), '');
    assert.equal(raven({ ...settings, RAVEN:'2' }).status, 1);
    assert.equal(raven({ ...settings, SHOP_KIDS:settings.SHOP_ADULTS }).status, 1);
    assert.equal(raven({ ...settings, KIDS:settings.TEENS }).status, 1);
  });

  test('optional roles, configured secondary names and non-age redirects remain usable', () => {
    const absent = check({ DOMAINS: roles.DOMAINS });
    assert.equal(absent.status, 0, absent.stderr);
    assert.equal(absent.stdout, '');
    const gameOnly = check({ DOMAINS: roles.DOMAINS, AGE_LINKS: 'seniors.play.example>https://play.example/?slow=1' });
    assert.equal(gameOnly.status, 0, gameOnly.stderr);
    assert.equal(gameOnly.stdout, 'seniors.play.example');
    const result = check({ ...roles, AGE_LINKS: [
      'kids.map.example>https://www.garden.example',
      'teens.shop.example>https://shop.workshop.example',
      'seniors.play.example>https://play.example/?slow=1',
      'adults.custom.example>https://shop.play.example',
      'music.custom.example>https://map.example/music.html',
    ].join(' ') });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, 'kids.map.example teens.shop.example seniors.play.example adults.custom.example music.custom.example');
  });

  test('rejects misdirected age shortcuts before Caddy configuration', () => {
    const invalid = [
      'kids.custom.example>https://play.example', 'www.kids.map.example>https://workshop.example',
      'teens.shop.example>https://shop.play.example', 'teens.map.example>https://shop.workshop.example',
      'kids.shop.example>https://garden.example', 'adults.map.example>https://garden.example',
      'seniors.shop.example>https://shop.play.example', 'seniors.play.example>https://play.example/?slow=0',
      'kids.map.example>https://garden.example.invalid', 'kids.map.example>https://garden.example/?next=play.example',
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
