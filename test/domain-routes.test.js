// The same Caddy configuration the installer writes, served only on loopback. A redirect is
// successful only if it resolves to the intended page and that page really renders.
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
const run = (binary, args) => spawnSync(binary, args, { cwd: root, encoding: 'utf8', env: { PATH: process.env.PATH || '' } });
const available = ['bash', 'python3', 'caddy'].every(tool => run(tool, [tool === 'caddy' ? 'version' : '--version']).status === 0);
async function port(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}

test('age and shop links reach the right final page through real Caddy and Node', {
  skip: !available && 'needs Caddy, Python and Bash', timeout: 30000,
}, async t => {
  const temp = mkdtempSync(join(tmpdir(), 'pip-routes-'));
  const game = createServer({ dbPath: ':memory:', pipWriter: null });
  let proxy;
  t.after(async () => {
    if (proxy && proxy.exitCode === null && proxy.kill()) await once(proxy, 'close');
    game.close();
    rmSync(temp, { recursive: true, force: true });
  });
  const plan = run('python3', ['deploy/setup.py', '--dry-run', '--config', 'deploy/hosting.json']);
  assert.equal(plan.status, 0, plan.stdout + plan.stderr);
  const c = Object.fromEntries([...plan.stdout.matchAll(/([A-Z_]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
  const generated = run('bash', ['-c', 'source deploy/vps-setup.sh; render_caddyfile "$@"', 'render',
    c.DOMAINS, String(await port(game)), c.CROSSROADS, 'spare.example', c.KIDS, c.TEENS, c.SHOP,
    c.SHOP_KIDS, c.SHOP_TEENS, c.SHOP_ADULTS, c.AGE_LINKS]);
  assert.equal(generated.status, 0, generated.stderr);
  const probe = listener(), edge = await port(probe);
  await new Promise(resolve => probe.close(resolve));
  const config = generated.stdout.replace('\n{\n', '\n{\n\tadmin off\n\tauto_https off\n')
    .replace('import /etc/caddy/community.d/*.caddy', '').replaceAll('/opt/game/current', root)
    .replaceAll('/var/lib/game-library/published', temp)
    .replace(/^([a-z0-9., -]+) \{$/gm, (_, names) =>
      names.split(', ').map(name => 'http://' + name + ':' + edge).join(', ') + ' {\n\tbind 127.0.0.1');
  const file = join(temp, 'Caddyfile');
  writeFileSync(file, config);
  proxy = spawn('caddy', ['run', '--config', file], { cwd: temp, env: { PATH: process.env.PATH, HOME: temp }, stdio: 'ignore' });

  // Even the second hop uses the loopback socket. Never fetch a remote Location.
  const send = (url, method = 'GET') => new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: edge, method, path: url.pathname + url.search, headers: { Host: url.hostname } }, res => {
      res.resume();
      res.once('end', () => resolve(res));
    });
    req.on('error', reject);
    req.end();
  });
  const landing = new URL('https://malign.io/');
  for (let tries = 0; ; tries++) {
    try { await send(landing); break; }
    catch (error) { if (tries > 100 || proxy.exitCode !== null) throw error; await pause(40); }
  }
  let journeys = 0;
  async function check(host, page, expected, method = 'GET') {
    const start = 'https://' + host + '/' + page + '.html';
    let url = new URL(start + '?unused=discard&slow=0');
    for (let hops = 0; hops <= 2; hops++) {
      const res = await send(url, method);
      assert.equal(res.headers['set-cookie'], undefined);
      if (res.statusCode === 200) {
        assert.equal(url.href, expected, start);
        assert.match(res.headers['content-type'], /^text\/html/);
        journeys++;
        return;
      }
      assert.equal(res.statusCode, 302, url.href);
      assert.equal(res.headers['referrer-policy'], 'no-referrer');
      url = new URL(res.headers.location);
      assert.equal(url.protocol, 'https:');
      assert.ok(!url.search || url.search === '?slow=1', url.href);
    }
    assert.fail('Too many hops from ' + start);
  }
  for (const age of ['kids', 'teens', 'adults', 'seniors']) {
    const young = age === 'kids' || age === 'teens', slow = age === 'seniors' ? '?slow=1' : '';
    const home = age === 'kids' ? 'malign.me' : age === 'teens' ? 'malign.tech' : 'gameoflife.digital';
    for (const shop of [false, true]) {
      const alias = age + (shop ? '.malign.shop' : '.malign.io');
      const native = shop ? 'shop.' + home : home;
      for (const page of ['map', 'music', 'roadmap', 'heroes', 'muses']) {
        await check(alias, page, 'https://malign.io/' + page + '.html#' + (page === 'map' ? age : 'view-' + age));
      }
      await check(alias, 'community', 'https://' + (young ? native : home) + '/community.html' + slow);
      await check(alias, 'forum', 'https://' + home + '/' + (young ? age + '-talk.html' : 'forum.html' + slow));
      await check(alias, 'wiki', young ? 'https://malign.io/map.html#' + age : 'https://' + home + '/wiki.html' + slow);
      await check(alias, 'books', 'https://' + home + '/' + (young ? age === 'kids' ? 'pip-books.html' : '' : 'books.html' + slow));
      await check(alias, 'shop', 'https://shop.' + home + '/' + (shop ? 'shop.html' : '') + slow);
      const refused = await send(new URL('https://' + alias + '/community.html'), 'POST');
      assert.equal(refused.statusCode, 404);
      assert.equal(refused.headers.location, undefined);
    }
  }
  for (const entrance of ['malign.io', 'www.malign.io', 'malign.shop', 'www.malign.shop']) {
    await check(entrance, 'books', 'https://malign.io/#books');
    await check(entrance, 'forum', 'https://malign.io/community.html');
    await check(entrance, 'wiki', 'https://malign.io/map.html');
  }
  await check('seniors.gameoflife.digital', 'music', 'https://malign.io/music.html#view-seniors', 'HEAD');
  await check('www.malign.me', 'map', 'https://malign.io/map.html#kids');
  await check('www.malign.tech', 'music', 'https://malign.io/music.html#view-teens');
  await check('www.gameoflife.digital', 'shop', 'https://shop.gameoflife.digital/');
  await check('spare.example', 'music', 'https://malign.io/music.html');
  for (const host of ['kids.malign.io', 'seniors.malign.shop', 'spare.example']) {
    for (const encoded of ['%3F', '%23', '%253F', '%5C']) {
      const result = await send(new URL('https://' + host + '/music.html' + encoded + 'sample'));
      assert.equal(result.statusCode, 404, host + ' ' + encoded);
      assert.equal(result.headers.location, undefined);
    }
  }
  for (const host of ['malign.me', 'malign.tech', 'shop.malign.me', 'shop.malign.tech']) {
    for (const path of ['catalogue.html', 'wallet.html', 'api/pip/chat', 'api/postcards', 'missing.html']) {
      const result = await send(new URL('https://' + host + '/' + path + '?slow=1'));
      assert.equal(result.statusCode, 404, host + '/' + path);
      assert.equal(result.headers.location, undefined);
    }
  }
  t.diagnostic(journeys + ' navigation paths reached their intended final page');
});
