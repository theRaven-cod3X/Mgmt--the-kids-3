// deploy/setup.py, the one step from a fresh VPS: a dry run shows every step, and a wallet file or a settings file
// with anything secret in it stops it before anything happens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const hasPython = spawnSync('python3', ['--version']).status === 0;
const dir = mkdtempSync(path.join(os.tmpdir(), 'setup-'));
const write = (name, value) => { const f = path.join(dir, name); writeFileSync(f, JSON.stringify(value)); return f; };
const setup = (...args) => spawnSync('python3', ['deploy/setup.py', ...args], { encoding: 'utf8' });
const PUBLIC = { format: 'violent-night-wallets/v1', made: '2026-12-15', statement: 's', wallets: [{ vault: 'founder', role: 'fundraiser', chain: 'bitcoin', address: 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu', path: "m/84'/0'/0'/0/0", publicKey: 'A'.repeat(44), proof: null }] };

test('a dry run shows the five steps and changes nothing', { skip: !hasPython && 'needs python3' }, () => {
  const r = setup('--dry-run', '--domains', 'gameoflife.digital www.gameoflife.digital', '--kids', 'malign.me', '--forum', 'forum.gameoflife.digital', '--wiki', 'wiki.gameoflife.digital',
    '--wallets', write('public.json', PUBLIC));
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /OFFICE_OWNER_WALLETS/);
  assert.match(r.stdout, /python3 -I -B tools\/wallets\/wallets\.py verify/);
  for (const must of ['DRY RUN', '1. The wallet file', '1 public wallets, nothing secret', 'DOMAINS="gameoflife.digital www.gameoflife.digital"', 'KIDS="malign.me"', 'bash deploy/vps-setup.sh',
    'node scripts/check-wallets.mjs', '/etc/game/wallets.json', 'FORUM="forum.gameoflife.digital"', 'bash deploy/community-setup.sh', 'Done.']) assert.ok(r.stdout.includes(must), must);
});

test('secrets, wrong names and wrong wallets stop it at once', { skip: !hasPython && 'needs python3' }, () => {
  const words = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
  for (const bad of [{ ...PUBLIC, mnemonic: words }, { ...PUBLIC, wallets: [{ ...PUBLIC.wallets[0], note: 'ab'.repeat(32) }] }, { ...PUBLIC, wallets: [{ ...PUBLIC.wallets[0], privateKey: 'x' }] }]) {
    const r = setup('--dry-run', '--domains', 'gameoflife.digital', '--wallets', write('bad.json', bad));
    assert.equal(r.status, 1);
    assert.match(r.stdout, /Only the public file goes onto the server/);
    assert.doesNotMatch(r.stdout, /vps-setup/, 'stopped before anything ran');
  }
  assert.equal(setup('--dry-run', '--domains', 'https://gameoflife.digital/').status, 1);
  assert.equal(setup('--dry-run', '--domains', 'gameoflife.digital', '--owner-wallets', 'not-a-wallet').status, 1);
  assert.equal(setup('--dry-run').status, 1);
  const config = setup('--dry-run', '--config', write('setup.json', { domains: 'gameoflife.digital', seed: words }));
  assert.equal(config.status, 1);
  assert.match(config.stdout, /No secret belongs in the setup file/);
  const ok = setup('--dry-run', '--config', write('setup.json', { domains: 'gameoflife.digital', kids: 'malign.me' }));
  assert.equal(ok.status, 0);
  assert.ok(ok.stdout.includes('KIDS="malign.me"'));
});

test('each age gets its own subdomains, and no kid or teenager is sent to the adults\' site', { skip: !hasPython && 'needs python3' }, () => {
  const r = setup('--dry-run', '--age-subdomains', '--domains', 'gameoflife.digital www.gameoflife.digital', '--crossroads', 'malign.io www.malign.io',
    '--kids', 'malign.me www.malign.me', '--teens', 'malign.tech www.malign.tech', '--shop', 'malign.shop www.malign.shop');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  for (const must of ['SHOP_KIDS="shop.malign.me"', 'SHOP_TEENS="shop.malign.tech"', 'SHOP_ADULTS="shop.gameoflife.digital"', 'kids.malign.io>https://malign.me',
    'teens.malign.shop>https://shop.malign.tech', 'seniors.gameoflife.digital>https://gameoflife.digital']) assert.ok(r.stdout.includes(must), must);
  const links = (r.stdout.match(/AGE_LINKS="([^"]*)"/) || [])[1].split(' ');
  assert.ok(links.includes('seniors.malign.shop>https://shop.gameoflife.digital'));
  assert.doesNotMatch(r.stdout, /slow=1/, 'the old seniors names open the adults’ site at its usual size and speed');
  assert.ok(links.includes('adults.malign.shop>https://shop.gameoflife.digital'));
  for (const link of links.filter((l) => /^(kids|teens)\./.test(l))) assert.doesNotMatch(link, /gameoflife\.digital/, link);
  const sh = spawnSync('bash', ['-n', 'deploy/vps-setup.sh']);
  assert.equal(sh.status, 0, 'vps-setup.sh still parses');
});

test('the hand-over plan reads deploy/hosting.json and changes nothing', { skip: !hasPython && 'needs python3' }, () => {
  const r = spawnSync('bash', ['deploy/handover.sh', 'plan'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  for (const must of ['DRY RUN', 'SHOP_KIDS="shop.malign.me"', 'FORUM="forum.gameoflife.digital"']) assert.ok(r.stdout.includes(must), must);
});

test('Raven is opt-in and requires its real destinations', { skip: !hasPython && 'needs python3' }, () => {
  const ordinary = setup('--list-hosts', '--domains', 'play.example');
  assert.equal(ordinary.status,0);
  assert.equal(ordinary.stdout.trim(),'play.example');
  const other = setup('--raven', '--list-hosts', '--domains', 'play.example');
  assert.equal(other.status,1);
  assert.match(other.stdout,/Raven needs/);
  const flag = setup('--list-hosts', '--config', write('raven.json', {domains:'play.example', raven:'false'}));
  assert.equal(flag.status,1);
  assert.match(flag.stdout,/true or false/);
  const disabled = setup('--dry-run','--config',write('raven-off.json', {domains:'play.example',raven:false}));
  assert.equal(disabled.status,0);
  assert.match(disabled.stdout,/RAVEN="0"/);
  const duplicate = setup('--list-hosts', '--config', 'deploy/hosting.json', '--redirects', 'raven.malign.me');
  assert.equal(duplicate.status,1);
  assert.match(duplicate.stdout,/more than one role/);
});
