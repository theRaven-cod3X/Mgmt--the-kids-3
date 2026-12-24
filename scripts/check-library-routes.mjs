// Local release check. Supply PIP_DOWNLOADS as described in tools/library/README.md.
// Only a disposable directory and loopback HTTP listeners are used.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as listener, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from '../server/server.js';

const root = fileURLToPath(new URL('../', import.meta.url)).replace(/\/$/, '');
/** @param {string} binary @param {string[]} args */
const run = (binary, args) => spawnSync(binary, args, { cwd: root, encoding: 'utf8', env: { PATH: process.env.PATH || '' } });
const available = ['bash', 'python3', 'caddy'].every(tool => run(tool, [tool === 'caddy' ? 'version' : '--version']).status === 0);
/** @param {import('node:net').Server} server */
async function port(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  return address.port;
}

test('only the two garden hosts directly serve the 204 open PDFs, and no host serves a book for 18 and over', {
  timeout: 75000,
}, async t => {
  assert.ok(available, 'Install Caddy, Python and Bash for the local test');
  const cache = process.env.PIP_DOWNLOADS;
  assert.ok(cache, 'Set PIP_DOWNLOADS to the directory of approved PDFs');
  const temp = mkdtempSync(join(tmpdir(), 'pip-routes-'));
  const game = createServer({ dbPath: ':memory:', pipWriter: null });
  /** @type {import('node:child_process').ChildProcess | undefined} */
  let proxy;
  t.after(async () => {
    if (proxy && proxy.exitCode === null && proxy.kill()) await once(proxy, 'close');
    game.close();
    rmSync(temp, { recursive: true, force: true });
  });
  const { createHash } = await import('node:crypto');
  const { readFileSync, mkdirSync, readdirSync, lstatSync } = await import('node:fs');
  const manifest = Object.entries(JSON.parse(readFileSync(join(root, 'tools/library/published.json'), 'utf8')));
  assert.equal(manifest.length, 204);
  const adult = Object.keys(JSON.parse(readFileSync(join(root, 'server/adult-books.json'), 'utf8')));
  assert.ok(adult.length > 0);
  assert.deepEqual(readdirSync(cache).sort(), manifest.map(([file]) => file).sort());
  mkdirSync(join(temp, 'books'), { mode: 0o700 });
  for (const [file, digest] of manifest) {
    assert.match(file, /^[a-zA-Z0-9_-]+\.pdf$/);
    const path = join(cache, file);
    assert.ok(lstatSync(path).isFile());
    const bytes = readFileSync(path);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), digest, file);
    writeFileSync(join(temp, 'books', file), bytes, { mode: 0o600 });
  }
  // Even a copy left in the public folder by mistake must not be served.
  for (const file of adult) writeFileSync(join(temp, 'books', file), '%PDF-for adults only', { mode: 0o600 });
  const plan = run('python3', ['deploy/setup.py', '--dry-run', '--config', 'deploy/hosting.json']);
  assert.equal(plan.status, 0, plan.stdout + plan.stderr);
  const c = Object.fromEntries([...plan.stdout.matchAll(/([A-Z_]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
  const generated = run('bash', ['-c', 'source deploy/vps-setup.sh; render_caddyfile "$@"', 'render',
    c.DOMAINS, String(await port(game)), c.CROSSROADS, 'spare.example', c.KIDS, c.TEENS, c.SHOP,
    c.SHOP_KIDS, c.SHOP_TEENS, c.SHOP_ADULTS, c.AGE_LINKS, '1', '1']); // Raven editions and the DAO shortcut on, so every planned host is served
  assert.equal(generated.status, 0, generated.stderr);
  const probe = listener(), edge = await port(probe);
  await new Promise(resolve => probe.close(resolve));
  const config = generated.stdout.replace('\n{\n', '\n{\n\tadmin off\n\tauto_https off\n')
    .replace('import /etc/caddy/community.d/*.caddy', '').replaceAll('/opt/game/current', root)
    .replaceAll('/var/lib/game-library/published', temp)
    .replace(/^([a-z0-9., -]+) \{$/gm, (_, /** @type {string} */ names) =>
      names.split(', ').map(name => 'http://' + name + ':' + edge).join(', ') + ' {\n\tbind 127.0.0.1');
  const file = join(temp, 'Caddyfile');
  writeFileSync(file, config);
  proxy = spawn('caddy', ['run', '--config', file], { cwd: temp, env: { PATH: process.env.PATH, HOME: temp }, stdio: 'ignore' });

  // Wait for the loopback server without following any redirect.
  const waitForLanding = () => new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: edge, path: '/', headers: { Host: 'malign.io' } }, res => {
      res.resume();
      res.once('end', () => resolve(res));
    });
    req.on('error', reject);
    req.end();
  });
  for (let tries = 0; ; tries++) {
    try { await waitForLanding(); break; }
    catch (error) { if (tries > 100 || proxy.exitCode !== null) throw error; await pause(40); }
  }

  const list = run('bash', ['deploy/handover.sh', 'names']);
  assert.equal(list.status, 0);
  const hosts = list.stdout.trim().split(/\s+/);
  // The host plan grows (deploy/HOSTINGER.md): check its shape rather than a fixed count.
  assert.equal(new Set(hosts).size, hosts.length, 'no host listed twice');
  assert.ok(hosts.includes('malign.me') && hosts.includes('www.malign.me'), 'both garden hosts are planned');
  const others = hosts.filter(h => !['forum.gameoflife.digital', 'wiki.gameoflife.digital', 'malign.me', 'www.malign.me'].includes(h));
  let good = 0, missing = 0, redirects = 0;
  // Community services need separate configuration and are outside this fixture.
  for (const host of hosts.filter(h => !['forum.gameoflife.digital', 'wiki.gameoflife.digital'].includes(h))) {
    const books = host === 'malign.me' || host === 'www.malign.me';
    for (const [file, expected] of manifest) {
      const result = await new Promise((resolve, reject) => {
        const req = request({
          host: '127.0.0.1', port: edge, method: 'GET',
          path: '/books/' + encodeURIComponent(file), headers: { Host: host }
        }, res => {
          const hash = createHash('sha256');
          res.on('data', data => hash.update(data));
          res.on('error', reject);
          res.on('end', () => resolve({ code: res.statusCode, sum: hash.digest('hex') }));
        });
        req.on('error', reject);
        req.end();
      });
      if (books) {
        assert.equal(result.code, 200, host);
        assert.equal(result.sum, expected, file);
        good++;
      } else {
        assert.notEqual(result.sum, expected, host);
        assert.ok(result.code === 404 || result.code === 302, host + ' returned ' + result.code);
        if (result.code === 404) missing++;
        else redirects++;
      }
    }
  }
  for (const host of [...others, 'malign.me', 'www.malign.me']) {
    for (const file of adult) {
      const answer = await new Promise((resolve, reject) => {
        request({ host: '127.0.0.1', port: edge, path: '/books/' + file, headers: { Host: host } }, res => {
          let text = '';
          res.on('data', data => { text += data; }).on('error', reject).on('end', () => resolve({ code: res.statusCode, text }));
        }).on('error', reject).end();
      });
      assert.ok(answer.code === 404 || answer.code === 302, `${host} answered ${answer.code} for ${file}`);
      assert.ok(!answer.text.includes('adults only'), host + ' ' + file);
    }
  }
  assert.equal(good, 2 * manifest.length);
  assert.equal(missing + redirects, others.length * manifest.length);
  t.diagnostic(good + ' matching files, ' + missing + ' missing paths, ' + redirects + ' redirects. No redirects followed.');
});
