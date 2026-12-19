// Exercise the generated Caddy routes on loopback. No DNS, TLS issuance or remote requests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const run = (binary, args, settings = {}) => spawnSync(binary, args, {
  cwd: root, encoding: 'utf8', env: { PATH: process.env.PATH || '', ...settings },
});
const bash = run('bash', ['-c', '(( BASH_VERSINFO[0] >= 4 ))']).status === 0;
const caddy = run('caddy', ['version']).status === 0;
const game = 'gameoflife.digital';
const hosts = ['dao', 'community', 'senate'].flatMap(label => [label + '.' + game, 'www.' + label + '.' + game]);
const rooms = ['desk', 'motions', 'senate', 'assembly', 'imperator', 'account'];
const render = (backend, names) => run('bash', ['-c', 'source deploy/vps-setup.sh; render_caddyfile "$@"',
  'test', game + ' www.' + game, String(backend), 'malign.io', '', 'malign.me', 'malign.tech', '', '', '', '',
  'seniors.gameoflife.digital>https://gameoflife.digital/?slow=1', names]);

test('the example links only named adult desk routes and leaves the book files alone', () => {
  const example = readFileSync(join(root, 'deploy/Caddyfile'), 'utf8');
  assert.match(example, /host gameoflife\.digital www\.gameoflife\.digital/);
  for (const room of rooms) assert.ok(example.includes('/dao/' + room + '/'));
  assert.doesNotMatch(example, /path .*\/dao\/\*|dao\.gameoflife\.digital/);
});

test('desk aliases are explicit, remembered, removable and restricted to the adult game', {
  skip: !bash && 'needs Bash',
}, t => {
  const dir = mkdtempSync(join(tmpdir(), 'dao-settings-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'settings');
  const read = settings => run('bash', ['-c',
    'source deploy/vps-setup.sh; CONF="$1"; read_dao_domains; printf "%s" "$DAO_DOMAINS"', 'helper', file],
  { DOMAINS: game, ...settings });
  assert.equal(read({}).stdout, '');
  writeFileSync(file, 'DAO_DOMAINS=' + hosts[0] + '\n');
  assert.equal(read({}).stdout, hosts[0]);
  assert.equal(read({ DAO_DOMAINS: '' }).stdout, '');
  assert.equal(read({ DAO_DOMAINS: hosts.join(', ') }).stdout, hosts.join(' '));
  assert.notEqual(read({ DOMAINS: 'play.example' }).status, 0);
  for (const name of ['malign.me', 'dao.malign.tech', 'dao.gameoflife.digital.example', 'forum.' + game,
    'kids.' + game, '*' + game, 'https://' + hosts[0], hosts[0] + '\nmalign.io']) {
    assert.notEqual(read({ DAO_DOMAINS: name }).status, 0, name);
  }
  assert.doesNotMatch(render(8080, '').stdout, /dao\.gameoflife\.digital/);
  const other = run('bash', ['-c', 'source deploy/vps-setup.sh; render_caddyfile play.example 8080']);
  assert.equal(other.status, 0);
  assert.doesNotMatch(other.stdout, /dao\.html|gameoflife\.digital/);
});

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}

test('Caddy routes DAO visits to fixed sections, denies writes and never proxies an alias', {
  skip: !(bash && caddy) && 'needs Caddy and Bash', timeout: 30000,
}, async t => {
  const temp = mkdtempSync(join(tmpdir(), 'dao-caddy-'));
  const forwarded = [];
  const backend = createServer((req, res) => { forwarded.push(req.url); res.writeHead(204); res.end(); });
  let proxy;
  t.after(async () => {
    if (proxy && proxy.exitCode === null && proxy.kill()) await once(proxy, 'close');
    backend.close();
    rmSync(temp, { recursive: true, force: true });
  });
  const result = render(await listen(backend), hosts.join(' '));
  assert.equal(result.status, 0, result.stderr);
  const config = result.stdout.replace('import /etc/caddy/community.d/*.caddy', '');
  const file = join(temp, 'Caddyfile');
  writeFileSync(file, config);
  const adapted = run('caddy', ['adapt', '--config', file], { HOME: temp });
  assert.equal(adapted.status, 0, adapted.stderr);
  const servers = Object.values(JSON.parse(adapted.stdout).apps.http.servers);
  for (const port of [':80', ':443']) {
    const listeners = servers.filter(server => server.listen.includes(port));
    for (const name of hosts) assert.ok(listeners.some(server => server.routes.some(r => r.match?.some(m => m.host?.includes(name)))), name + port);
  }

  const probe = createServer(), edge = await listen(probe);
  await new Promise(resolve => probe.close(resolve));
  writeFileSync(file, config.replace('\n{\n', '\n{\n\tadmin off\n\tauto_https off\n')
    .replaceAll('/opt/game/current', root).replaceAll('/var/lib/game-library/published', temp)
    .replace(/^http:\/\/([a-z.]+), \1 \{$/gm, '$1 {')
    .replace(/^([a-z0-9., -]+) \{$/gm, (_, names) =>
      names.split(', ').map(name => 'http://' + name + ':' + edge).join(', ') + ' {\n\tbind 127.0.0.1'));
  proxy = spawn('caddy', ['run', '--config', file], { cwd: temp, env: { HOME: temp, PATH: process.env.PATH }, stdio: 'ignore' });
  const send = (host, path, method = 'GET') => new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: edge, method, path, headers: { Host: host, Cookie: 'probe=discard' } }, res => {
      res.resume();
      res.once('end', () => resolve(res));
    });
    req.on('error', reject);
    req.end(method === 'POST' ? 'discard' : undefined);
  });
  for (let tries = 0; ; tries++) {
    try { await send(hosts[0], '/'); break; }
    catch (error) { if (tries > 100 || proxy.exitCode !== null) throw error; await pause(40); }
  }
  async function check(host, path, room, slow = false) {
    const res = await send(host, path + '?next=https://elsewhere.invalid/&probe=discard&slow=' + Number(slow), slow ? 'HEAD' : 'GET');
    assert.equal(res.statusCode, 302, host + path);
    assert.equal(res.headers.location, 'https://' + game + '/dao.html' + (slow ? '?slow=1' : '') + '#' + room, host + path);
    assert.equal(res.headers['referrer-policy'], 'no-referrer');
    assert.equal(res.headers['cache-control'], 'no-store');
    assert.equal(res.headers['set-cookie'], undefined);
  }
  for (const name of hosts) {
    await check(name, '/', name.startsWith('senate.') || name.startsWith('www.senate.') ? 'senate' : 'desk');
    await check(name, '/dao.html', 'desk', true);
    for (const room of rooms) {
      await check(name, '/' + room, room);
      await check(name, '/dao/' + room + '/', room, true);
    }
    for (const path of ['/api/dao', '/dao/private', '/office.html', '/auth', '/dao/the-dao-book.pdf']) {
      const res = await send(name, path);
      assert.equal(res.statusCode, 404);
      assert.equal(res.headers.location, undefined);
    }
  }
  for (const name of [game, 'www.' + game]) {
    await check(name, '/dao', 'desk');
    for (const room of rooms) await check(name, '/dao/' + room, room, true);
  }
  for (const name of [...hosts, game, 'www.' + game]) {
    for (const method of ['POST', 'PUT', 'OPTIONS']) {
      const res = await send(name, '/dao/senate?slow=1', method);
      assert.equal(res.statusCode, 404);
      assert.equal(res.headers.location, undefined);
    }
  }
  for (const age of ['malign.me', 'malign.tech']) {
    assert.equal((await send(age, '/dao/motions')).statusCode, 404);
  }
  const senior = await send('seniors.' + game, '/dao/assembly?probe=discard');
  assert.equal(senior.headers.location, 'https://' + game + '/dao/assembly?slow=1');
  assert.deepEqual(forwarded, []);
  for (const path of ['/dao.html', '/dao/editions.json', '/dao/the-dao-book.pdf']) assert.equal((await send(game, path)).statusCode, 204);
  assert.deepEqual(forwarded, ['/dao.html', '/dao/editions.json', '/dao/the-dao-book.pdf']);
});
