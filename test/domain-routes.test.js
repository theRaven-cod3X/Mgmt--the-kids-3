// The same Caddy configuration the installer writes, served only on loopback. A redirect is
// successful only if it resolves to the intended page and that page really renders.
import { GAME_PAGES, HOME_PAGES, shell } from '../scripts/passport-offline.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as listener, request } from 'node:http';
import { createServer as socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from '../server/server.js';
import { VOICE_CAP_USD } from '../server/office.js';

import { sites } from '../scripts/raven/places.mjs';
import { verifyRaven, publicAssets } from '../scripts/check-raven.mjs';

const root = fileURLToPath(new URL('../', import.meta.url)).replace(/\/$/, '');
const run = (binary, args) => spawnSync(binary, args, { cwd: root, encoding: 'utf8', env: { PATH: process.env.PATH || '' } });
const available = ['bash', 'python3', 'caddy'].every(tool => run(tool, [tool === 'caddy' ? 'version' : '--version']).status === 0);
async function port(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}

// Stands in for PHP: it speaks just enough FastCGI to answer every request with the script Caddy chose and the
// address the visitor asked for. So the wiki's rules are tried whole, with no PHP and no MediaWiki installed.
const php = () => socket((stream) => {
  let kept = Buffer.alloc(0), params = Buffer.alloc(0);
  const record = (/** @type {number} */ type, /** @type {Buffer} */ id, /** @type {Buffer} */ body) =>
    Buffer.concat([Buffer.from([1, type, id[0], id[1], body.length >> 8, body.length & 255, 0, 0]), body]);
  stream.on('error', () => {});
  stream.on('data', (chunk) => {
    kept = Buffer.concat([kept, chunk]);
    while (kept.length >= 8) {
      const [size, padding] = [kept.readUInt16BE(4), kept[6]];
      if (kept.length < 8 + size + padding) return;
      const type = kept[1], id = kept.subarray(2, 4), body = kept.subarray(8, 8 + size);
      kept = kept.subarray(8 + size + padding);
      if (type === 4) params = Buffer.concat([params, body]);
      if (type !== 5 || size) continue;
      /** @type {Record<string, string>} */
      const env = {};
      for (let at = 0; at < params.length;) {
        const [name, value] = [0, 0].map(() => params[at] < 128 ? params[at++] : (at += 4, params.readUInt32BE(at - 4) & 0x7fffffff));
        env[params.toString('utf8', at, at + name)] = params.toString('utf8', at + name, at + name + value);
        at += name + value;
      }
      stream.end(Buffer.concat([record(6, id, Buffer.from('Content-Type: text/html\r\n\r\nPHP ' + env.SCRIPT_NAME + ' for ' + env.REQUEST_URI)),
        record(6, id, Buffer.alloc(0)), record(3, id, Buffer.alloc(8))]));
    }
  });
});

test('age and shop links reach the right final page through real Caddy and Node', {
  skip: !available && 'needs Caddy, Python and Bash', timeout: 30000,
}, async t => {
  const temp = mkdtempSync(join(tmpdir(), 'pip-routes-'));
  const game = createServer({ dbPath: ':memory:', pipWriter: null });
  let proxy;
  const wiki = php();
  wiki.listen(join(temp, 'php.sock'));
  await once(wiki, 'listening');
  t.after(async () => {
    if (proxy && proxy.exitCode === null && proxy.kill()) await once(proxy, 'close');
    game.close();
    wiki.close();
    rmSync(temp, { recursive: true, force: true });
  });
  const plan = run('python3', ['deploy/setup.py', '--dry-run', '--config', 'deploy/hosting.json']);
  assert.equal(plan.status, 0, plan.stdout + plan.stderr);
  const c = Object.fromEntries([...plan.stdout.matchAll(/([A-Z_]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
  assert.equal(c.RAVEN, '1');
  assert.equal(c.DAO_ALIAS, '1');
  const generated = run('bash', ['-c', 'source deploy/vps-setup.sh; render_caddyfile "$@"', 'render',
    c.DOMAINS, String(await port(game)), c.CROSSROADS, 'spare.example', c.KIDS, c.TEENS, c.SHOP,
    c.SHOP_KIDS, c.SHOP_TEENS, c.SHOP_ADULTS, c.AGE_LINKS, c.RAVEN, c.DAO_ALIAS]);
  assert.equal(generated.status, 0, generated.stderr);
  const dao = run('bash', ['deploy/handover.sh', 'dao']);
  assert.equal(dao.status, 0, dao.stderr);
  assert.ok(dao.stdout.startsWith('\ndao.gameoflife.digital {'));
  assert.ok(generated.stdout.includes(dao.stdout));
  const snippet = run('bash', ['deploy/handover.sh','raven']);
  assert.equal(snippet.status, 0, snippet.stderr);
  assert.ok(snippet.stdout.startsWith('\n# Raven'));
  assert.ok(generated.stdout.includes(snippet.stdout));
  let edge;
  // Only test the stock community redirects. No installation, PHP, Docker or live service.
  mkdirSync(join(temp,'current'));
  for (const file of ['index.php', 'load.php', 'other.php', 'LocalSettings.php', 'logo.svg']) writeFileSync(join(temp, 'current', file), 'source of ' + file);
  // Two released screens of the new build. The front page (/en/) is not released, so it stays the plain one.
  const web = { 'en/trial/index.html': '<title>New</title>', 'de/trial/index.html': '<title>Neu</title>', 'cat/trial/index.html': '<title>Meow</title>',
    '_app/immutable/start.js': 'export {};', '_app/version.json': '{}' };
  for (const [name, body] of Object.entries(web)) {
    mkdirSync(join(temp, 'web', name, '..'), { recursive: true });
    writeFileSync(join(temp, 'web', name), body);
  }
  for (const [name, body] of [['_app/immutable/old.js', 'old'], ['_app/immutable/start.js', 'not this one'], ['en/gone/index.html', 'old page']]) {
    mkdirSync(join(temp, 'web-before', name, '..'), { recursive: true });
    writeFileSync(join(temp, 'web-before', name), body);
  }
  const community = run('bash', ['-c', [
    'source deploy/community-setup.sh',
    'render_forum_caddy forum.gameoflife.digital "$1" 1',
    'render_wiki_caddy wiki.gameoflife.digital "$2" "$2/php.sock" 1'
  ].join('; '), 'community', String(game.address().port), temp]);
  assert.equal(community.status,0,community.stderr);
  const config = () => generated.stdout.replace('\n{\n', '\n{\n\tadmin off\n\tauto_https off\n')
    .replace('import /etc/caddy/community.d/*.caddy', community.stdout).replaceAll('/opt/game/current/.web', join(temp, 'web')).replaceAll('/opt/game/previous/.web', join(temp, 'web-before')).replaceAll('/opt/game/current', root)
    .replaceAll('/var/lib/game-library/published', temp)
    .replace(/^([a-z0-9., -]+) \{$/gm, (_, names) =>
      names.split(', ').map(name => 'http://' + name + ':' + edge).join(', ') + ' {\n\tbind 127.0.0.1');
  const file = join(temp, 'Caddyfile');

  // Even the second hop uses the loopback socket. Never fetch a remote Location.
  const send = (url, method = 'GET') => new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: edge, method, path: url.pathname + url.search, headers: { Host: url.hostname } }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.once('end', () => resolve({ statusCode: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.end();
  });
  const landing = new URL('https://malign.io/');
  // Other test workers start servers too. Reserve our port until the config
  // is complete. Retry only an explicit port collision in the handoff to Caddy.
  ready: for (let attempt = 0; ; attempt++) {
    const probe = listener();
    edge = await port(probe);
    try { writeFileSync(file, config()); }
    finally { await new Promise(resolve => probe.close(resolve)); }
    proxy = spawn('caddy', ['run', '--config', file], {
      cwd: temp, env: { PATH: process.env.PATH, HOME: temp }, stdio: ['ignore', 'ignore', 'pipe'],
    });
    let busy = false;
    proxy.stderr.setEncoding('utf8').on('data', chunk => { if (chunk.includes('address already in use')) busy = true; });
    for (let tries = 0; ; tries++) {
      if (proxy.exitCode !== null) {
        if (busy && attempt < 2) continue ready;
        assert.fail('Caddy stopped before the local routing check, exit code ' + proxy.exitCode);
      }
      try {
        const response = await send(landing);
        if (response.statusCode === 200 && response.body.equals(readFileSync(join(root, 'crossroads', 'index.html')))) break ready;
        assert.fail('Unexpected landing page on the local Caddy port.');
      } catch (error) {
        if (tries > 100 || error.code !== 'ECONNREFUSED') throw error;
        await pause(40);
      }
    }
  }
  // Supply an approved local cache to verify byte delivery through the actual generated Caddy rules.
  if (process.env.PIP_DOWNLOADS) {
    const books = JSON.parse(readFileSync(join(root, 'tools/library/published.json'), 'utf8'));
    const dir = join(temp, 'books');
    mkdirSync(dir);
    for (const [file, digest] of Object.entries(books)) {
      assert.match(file, /^[A-Za-z0-9_-]+\.pdf$/);
      const source = join(process.env.PIP_DOWNLOADS, file);
      assert.equal(createHash('sha256').update(readFileSync(source)).digest('hex'), digest);
      copyFileSync(source, join(dir, file));
      for (const host of ['malign.me', 'www.malign.me']) {
        const response = await send(new URL('https://' + host + '/books/' + file));
        assert.equal(response.statusCode, 200, host + ' ' + file);
        assert.equal(response.headers['content-type'], 'application/pdf');
        assert.equal(createHash('sha256').update(response.body).digest('hex'), digest);
      }
      for (const host of ['malign.io', 'malign.tech', 'shop.malign.me', 'shop.malign.tech', 'shop.gameoflife.digital']) {
        assert.equal((await send(new URL('https://' + host + '/books/' + file))).statusCode, 404, host + ' ' + file);
      }
    }
    writeFileSync(join(dir, 'unlisted.pdf'), 'test only');
    for (const host of ['malign.me', 'www.malign.me']) {
      assert.equal((await send(new URL('https://' + host + '/books/unlisted.pdf'))).statusCode, 404);
    }
    t.diagnostic('Matched both copies of each of ' + Object.keys(books).length + ' approved PDFs, five negative hosts per PDF and two unlisted requests');
  }
  for (const [file, status] of [['catalogue.html', 200], ['catalogue.js', 200], ['ideas.html', 404]]) {
    assert.equal((await send(new URL('https://shop.gameoflife.digital/' + file))).statusCode, status, file);
  }
  for (const host of ['malign.me', 'malign.tech', 'malign.io', 'shop.malign.me', 'shop.malign.tech']) {
    for (const file of ['catalogue.html', 'catalogue.js']) {
      assert.equal((await send(new URL('https://' + host + '/' + file))).statusCode, 404, host + ' ' + file);
    }
  }
  let journeys = 0;
  async function check(host, page, expected, method = 'GET') {
    const start = 'https://' + host + '/' + page + '.html';
    let url = new URL(start + '?unused=discard&slow=0');
    for (let hops = 0; hops <= 3; hops++) {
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
      const { hash } = url;
      url = new URL(res.headers.location);
      if (!url.hash) url.hash = hash; // as a browser does
      assert.equal(url.protocol, 'https:');
      assert.ok(!url.search || url.search === '?slow=1' || /^https:\/\/malign\.me\/makers\/[\w-]+\.html\?from=mars$/.test(url.origin + url.pathname + url.search), url.href);
    }
    assert.fail('Too many hops from ' + start);
  }
  const daoHost = 'https://dao.gameoflife.digital';
  const daoPage = 'https://gameoflife.digital/dao.html';
  const daoBytes = readFileSync(join(root, 'public', 'dao.html'));
  for (const [path, method, suffix] of [
    ['/', 'GET', ''], ['/index.html?discard=1', 'HEAD', ''], ['/dao.html?slow=0', 'GET', ''],
    ['/?discard=1&slow=1', 'GET', '?slow=1'], ['/dao.html?slow=1&unused=1', 'HEAD', '?slow=1'],
  ]) {
    const redirect = await send(new URL(daoHost + path), method);
    assert.equal(redirect.statusCode, 302, method + ' ' + path);
    assert.equal(redirect.headers.location, daoPage + suffix);
    assert.equal(redirect.headers['referrer-policy'], 'no-referrer');
    assert.equal(redirect.headers['set-cookie'], undefined);
    const page = await send(new URL(redirect.headers.location), method);
    assert.equal(page.statusCode, 200, method + ' ' + path);
    assert.match(page.headers['content-type'], /^text\/html/);
    assert.equal(page.headers['set-cookie'], undefined);
    assert.ok(method === 'HEAD' ? !page.body.length : page.body.equals(daoBytes), method + ' ' + path);
    journeys++;
  }
  for (const [path, method] of [['/', 'POST'], ['/dao.html?slow=1', 'POST'], ['/api/config', 'GET'], ['/books.html', 'HEAD']]) {
    const refused = await send(new URL(daoHost + path), method);
    assert.equal(refused.statusCode, 404, method + ' ' + path);
    assert.equal(refused.headers.location, undefined);
  }
  for (const age of ['kids', 'teens', 'adults', 'seniors']) {
    const young = age === 'kids' || age === 'teens', view = age === 'seniors' ? 'adults' : age;
    const home = age === 'kids' ? 'malign.me' : age === 'teens' ? 'malign.tech' : 'gameoflife.digital';
    for (const shop of [false, true]) {
      const alias = age + (shop ? '.malign.shop' : '.malign.io');
      const native = shop ? 'shop.' + home : home;
      for (const page of ['map', 'music', 'roadmap', 'heroes', 'muses']) {
        await check(alias, page, (['map', 'roadmap'].includes(page) ? 'https://malign.io/' : 'https://malign.me/makers/') + page + (['music', 'heroes'].includes(page) ? '.html?from=mars#' : '.html#') + (page === 'map' ? view : 'view-' + view));
      }
      const raven = 'raven.' + home;
      await check(alias, 'raven', 'https://' + raven + '/' + (young && shop ? '#ideas' : ''));
      await check(alias, 'community', 'https://' + (young ? native : home) + '/community.html');
      await check(alias, 'forum', 'https://' + home + '/' + (young ? age + '-talk.html' : 'forum.html'));
      await check(alias, 'wiki', young ? 'https://malign.io/map.html#' + age : 'https://' + home + '/wiki.html');
      await check(alias, 'books', 'https://' + home + '/' + (young ? age === 'kids' ? 'pip-books.html' : '' : 'books.html'));
      await check(alias, 'shop', 'https://shop.' + home + '/' + (shop ? 'shop.html' : ''));
      const refused = await send(new URL('https://' + alias + '/community.html'), 'POST');
      assert.equal(refused.statusCode, 404);
      assert.equal(refused.headers.location, undefined);
    }
  }
  // The muses moved to malign.me/makers/. Their old addresses on malign.io forward, and carry nothing but the larger print.
  for (const page of ['muses', 'muse-gaia', 'muse-odin']) {
    for (const host of ['malign.io', 'www.malign.io']) await check(host, page, `https://malign.me/makers/${page}.html`);
    await check('malign.me', 'makers/' + page, `https://malign.me/makers/${page}.html?unused=discard&slow=0`);
    const larger = await send(new URL(`https://malign.io/${page}.html?slow=1&unused=1`));
    assert.equal(larger.headers.location, `https://malign.me/makers/${page}.html?slow=1`);
    assert.equal((await send(new URL(`https://malign.io/de/${page}.html`))).headers.location, `https://malign.me/makers/${page}.html`);
  }
  for (const file of ['words-de.js', 'christmas.css', 'shell.js', 'journey.css']) {
    const served = await send(new URL('https://malign.me/makers/' + file));
    assert.ok(served.body.equals(readFileSync(join(root, 'crossroads', file))), file + ' is the crossroads’ own');
  }
  assert.ok((await send(new URL('https://malign.me/words-de.js'))).body.equals(readFileSync(join(root, 'playground', 'words-de.js'))), 'the garden keeps its own words');
  // The passport, the music, the artists and the heroes moved there too, and are told that the visitor comes from Mars.
  for (const page of ['passport', 'music', 'artists', 'heroes', 'hero-cz']) {
    for (const host of ['malign.io', 'www.malign.io']) await check(host, page, `https://malign.me/makers/${page}.html?from=mars`);
    assert.equal((await send(new URL(`https://malign.io/${page}.html?slow=1&unused=1`))).headers.location, `https://malign.me/makers/${page}.html?slow=1&from=mars`);
    assert.equal((await send(new URL(`https://malign.me/de/makers/${page}.html`))).statusCode, 200);
  }
  // The full games live on malign.tech/games/, with a page that names them all. Nothing else of the crossroads is there.
  for (const page of ['family', 'game-night', 'party']) {
    for (const host of ['malign.io', 'www.malign.io']) await check(host, page, `https://malign.tech/games/${page}.html`);
    assert.equal((await send(new URL(`https://malign.io/cs/${page}.html?slow=1&unused=1`))).headers.location, `https://malign.tech/games/${page}.html?slow=1`);
    assert.equal((await send(new URL(`https://malign.tech/de/games/${page}.html`))).statusCode, 200);
  }
  assert.equal((await send(new URL('https://malign.io/games.html'))).headers.location, 'https://malign.tech/games/');
  for (const path of ['/games', '/games/games.html', '/games/index.html']) assert.equal((await send(new URL('https://malign.tech' + path))).headers.location, '/games/', path);
  for (const path of ['/games/', '/de/games/']) {
    const front = await send(new URL('https://malign.tech' + path));
    assert.ok(front.body.equals(readFileSync(join(root, 'crossroads/games.html'))), path);
    assert.match(String(front.headers['content-security-policy']), /style-src-attr 'unsafe-inline'; connect-src 'none'/);
  }
  const gamesWorker = await send(new URL('https://malign.tech/games/sw.js'));
  assert.equal(gamesWorker.headers['content-security-policy'], "default-src 'none'; connect-src 'self'");
  assert.equal(gamesWorker.headers['service-worker-allowed'], '/');
  for (const file of shell(GAME_PAGES)) if (file !== 'games.html') assert.ok((await send(new URL('https://malign.tech/games/' + file))).body.equals(readFileSync(join(root, 'crossroads', file))), file);
  for (const file of ['passport.html', 'age-answer.html', 'crossroads.js', 'rooftop.html', 'teens.html', 'app.js']) assert.equal((await send(new URL('https://malign.tech/games/' + file))).statusCode, 404, file);
  for (const page of ['index', 'family', 'map', 'roadmap']) assert.equal((await send(new URL(`https://malign.me/makers/${page}.html`))).headers.location, `https://malign.io/${page}.html`);
  // Both stops of the passport's trip answer in place, and every file of the offline copy is there.
  for (const at of ['https://malign.io/', 'https://malign.me/makers/']) assert.equal((await send(new URL(at + 'passport-trip.html'))).statusCode, 200, at);
  const homeWorker = await send(new URL('https://malign.me/makers/sw.js'));
  assert.equal(homeWorker.headers['content-security-policy'], "default-src 'none'; connect-src 'self'");
  assert.equal(homeWorker.headers['service-worker-allowed'], '/');
  for (const file of shell(HOME_PAGES)) assert.equal((await send(new URL('https://malign.me/makers/' + file))).statusCode, 200, file);
  // Every file a muse's page asks for is there, and nothing else of the crossroads is.
  for (const page of ['muses.html', 'muse-gaia.html', 'passport.html', 'hero-cz.html']) {
    const shown = await send(new URL('https://malign.me/makers/' + page));
    assert.match(String(shown.headers['content-security-policy']), /style-src-attr 'unsafe-inline'; connect-src 'none'/);
    for (const [, file] of shown.body.toString().matchAll(/(?:src|href)="([\w.-]+\.(?:js|css|svg|html))"/g)) {
      assert.equal((await send(new URL('https://malign.me/makers/' + file))).statusCode, 200, file);
    }
  }
  assert.doesNotMatch(String((await send(new URL('https://malign.me/'))).headers['content-security-policy']), /unsafe-inline/);
  for (const file of ['age-answer.html', 'age-answer.js', 'rooftop.css', 'crossroads.js', 'tour.js', 'nothing.html']) {
    assert.equal((await send(new URL('https://malign.me/makers/' + file))).statusCode, 404, file);
  }
  // The garden lives in a folder of the domain that holds every game. malign.me's front door carries kept worlds there.
  const page = (/** @type {string} */ name) => readFileSync(join(root, 'playground', name));
  for (const host of ['malign.tech', 'www.malign.tech']) for (const path of ['/garden/', '/de/garden/'])
    assert.ok((await send(new URL('https://' + host + path))).body.equals(page('kids.html')), host + path);
  for (const path of ['/garden', '/garden/kids.html', '/garden/index.html']) assert.equal((await send(new URL('https://malign.tech' + path))).headers.location, '/garden/', path);
  for (const path of ['/', '/index.html', '/kids.html']) assert.ok((await send(new URL('https://malign.me' + path))).body.equals(page('garden-moved.html')), path);
  assert.ok((await send(new URL('https://malign.tech/'))).body.equals(page('teens.html')), 'the workshop keeps its address');
  for (const file of ['kids.js', 'garden-move.js', 'shell.js', 'words-de.js', 'night.css']) assert.ok((await send(new URL('https://malign.tech/garden/' + file))).body.equals(page(file)), file);
  assert.ok((await send(new URL('https://malign.tech/garden/arcade-mail.js'))).body.equals(readFileSync(join(root, 'public/arcade-mail.js'))));
  for (const file of ['teens.html', 'teens.js', 'kids-talk.html', 'community.html', 'shop.html', 'app.js']) assert.equal((await send(new URL('https://malign.tech/garden/' + file))).statusCode, 404, file);
  for (const path of ['/makers', '/makers/', '/muses']) {
    assert.equal((await send(new URL('https://malign.me' + path))).headers.location, '/makers/muses.html');
  }
  for (const path of ['/author', '/author/', '/author.html', '/de/author']) {
    assert.equal((await send(new URL('https://malign.me' + path))).headers.location, 'https://raven.malign.me/author.html');
  }
  assert.equal((await send(new URL('https://malign.tech/makers/muses.html'))).statusCode, 404);
  for (const entrance of ['malign.io', 'www.malign.io', 'malign.shop', 'www.malign.shop']) {
    await check(entrance, 'books', 'https://malign.io/#books');
    await check(entrance, 'forum', 'https://malign.io/community.html');
    await check(entrance, 'wiki', 'https://malign.io/map.html');
  }
  await check('seniors.gameoflife.digital', 'music', 'https://malign.me/makers/music.html?from=mars#view-adults', 'HEAD');
  await check('www.malign.me', 'map', 'https://malign.io/map.html#kids');
  await check('www.malign.tech', 'music', 'https://malign.me/makers/music.html?from=mars#view-teens');
  await check('www.gameoflife.digital', 'shop', 'https://shop.gameoflife.digital/');
  // Every site's passport name opens the one passport page, whatever follows the name.
  for (const site of ['malign.io', 'malign.me', 'malign.tech', 'malign.shop', 'gameoflife.digital']) for (const path of ['/', '/de/', '/passport.html']) {
    const sent = await send(new URL('https://passport.' + site + path + '?x=1'));
    assert.deepEqual([sent.statusCode, sent.headers.location], [302, 'https://malign.me/makers/passport.html?from=mars'], site + path);
    assert.equal((await send(new URL(sent.headers.location))).statusCode, 200);
  }
  await check('spare.example', 'music', 'https://malign.me/makers/music.html?from=mars');
  for (const host of ['kids.malign.io', 'seniors.malign.shop', 'spare.example']) {
    for (const encoded of ['%3F', '%23', '%253F', '%5C']) {
      const result = await send(new URL('https://' + host + '/music.html' + encoded + 'sample'));
      assert.equal(result.statusCode, 404, host + ' ' + encoded);
      assert.equal(result.headers.location, undefined);
    }
  }
  for (const host of ['malign.me', 'www.malign.me', 'malign.tech', 'www.malign.tech', 'shop.malign.me', 'shop.malign.tech']) {
    for (const path of ['catalogue.html', 'dao.html', 'project-guides.html', 'project-guides.js', 'wallet.html',
      'api/pip/chat', 'api/pip/love-pool', 'api/pip/openbank', 'api/dao/wallets', 'api/config', 'support.html',
      'support.js', 'support-gifts.js', 'firebase-access.html', 'api/postcards', 'missing.html']) {
      const result = await send(new URL('https://' + host + '/' + path + '?slow=1'));
      assert.equal(result.statusCode, 404, host + '/' + path);
      assert.equal(result.headers.location, undefined);
    }
  }
  for (const host of ['gameoflife.digital', 'www.gameoflife.digital']) {
    const page = await send(new URL('https://' + host + '/support.html'));
    assert.equal(page.statusCode, 200);
    assert.deepEqual(page.body, readFileSync(join(root, 'public', 'support.html')));
    const status = await send(new URL('https://' + host + '/api/pip/love-pool'));
    assert.equal(status.statusCode, 200);
    assert.equal(status.headers['cache-control'], 'no-store');
    assert.equal(JSON.parse(status.body).maxVoiceUsd, VOICE_CAP_USD);
  }
  for (const host of ['malign.me', 'malign.tech', 'malign.io', 'malign.shop', 'gameoflife.digital']) {
    await check(host, 'raven', 'https://raven.' + host + '/');
    await check('www.' + host, 'raven', 'https://raven.' + host + '/', 'HEAD');
  }
  await check('seniors.gameoflife.digital', 'raven', 'https://raven.gameoflife.digital/');
  await check('seniors.gameoflife.digital', 'dao', daoPage);
  const senior = await send(new URL('https://seniors.gameoflife.digital/?discard=1'));
  assert.equal(senior.statusCode, 302);
  assert.equal(senior.headers.location, 'https://gameoflife.digital/');
  // Bigger and slower, chosen in the game, goes along to the shared pages, the shop and the large-print map.
  for (const [page, to] of [['map', 'https://malign.io/map.html?slow=1#adults'], ['music', 'https://malign.io/music.html?slow=1#view-adults'],
    ['shop', 'https://shop.gameoflife.digital/?slow=1'], ['raven', 'https://crypto.gameoflife.digital/']]) {
    const larger = await send(new URL('https://gameoflife.digital/' + page + '.html?slow=1'));
    assert.equal(larger.statusCode, 302, page);
    assert.equal(larger.headers.location, to);
    const shown = await send(new URL(to));
    if (page === 'music') assert.equal(shown.headers.location, 'https://malign.me/makers/music.html?slow=1&from=mars');
    else assert.equal(shown.statusCode, 200, to);
  }
  // An address may start with a language. It is the same file, the short links still work and nothing else opens up.
  for (const [host, folder, home] of [['malign.io', 'crossroads', 'index'], ['malign.me', 'playground', 'garden-moved'], ['malign.tech', 'playground', 'teens'],
    ['malign.shop', 'playground', 'shop'], ['shop.malign.me', 'playground', 'ideas'], ['shop.gameoflife.digital', 'playground', 'catalogue'],
    ['gameoflife.digital', 'public', 'index']]) {
    const base = 'https://' + host;
    for (const file of ['/', '/wolf.svg']) {
      const plain = await send(new URL(base + file)), german = await send(new URL(base + '/de' + file + '?slow=1'));
      assert.equal(german.statusCode, 200, host + file);
      assert.deepEqual(german.body, plain.body, host + file);
      assert.equal(german.headers['content-security-policy'], plain.headers['content-security-policy']);
    }
    if (folder !== 'playground' || home !== 'catalogue') {
      assert.deepEqual((await send(new URL(base + '/en/'))).body, readFileSync(join(root, folder, home + '.html')), host);
    }
    const bare = await send(new URL(base + '/sk'));
    assert.equal(bare.statusCode, 302);
    assert.equal(bare.headers.location, '/sk/');
    for (const path of ['/xx/', '/dede/', '/de/de/', '/de/missing.html', '/de//example.org']) {
      const refused = await send(new URL(base + path));
      assert.equal(refused.statusCode, 404, base + path);
      assert.equal(refused.headers.location, undefined, base + path);
    }
  }
  // The passport's offline copy: its worker may ask this site for files, and every page of malign.io still may send nothing.
  const worker = await send(new URL('https://malign.io/sw.js'));
  assert.equal(worker.statusCode, 200);
  assert.equal(worker.headers['content-security-policy'], "default-src 'none'; connect-src 'self'");
  assert.equal(worker.headers['cache-control'], 'no-cache');
  for (const path of ['/', '/family.html', '/de/family.html', '/offline.js']) {
    assert.match((await send(new URL('https://malign.io' + path))).headers['content-security-policy'], /^default-src 'self';.* connect-src 'none';/, path);
  }
  assert.equal((await send(new URL('https://malign.me/sw.js'))).statusCode, 404);
  assert.equal((await send(new URL('https://malign.me/de/dao.html'))).statusCode, 404);
  // An address that leads nowhere: every site answers with its own page and status 404. Files and API answers stay plain.
  for (const [host, page] of [['malign.io', 'crossroads'], ['malign.me', 'kids'], ['malign.tech', 'teens'], ['malign.shop', 'shop'], ['shop.malign.me', 'shop-kids'],
    ['shop.malign.tech', 'shop-teens'], ['shop.gameoflife.digital', 'shop-adults'], ['gameoflife.digital', 'game'], ['raven.malign.io', 'raven-crossroads'],
    ['raven.malign.me', 'raven-garden'], ['raven.malign.tech', 'raven-workshop'], ['raven.malign.shop', 'raven-ideas'], ['raven.gameoflife.digital', 'raven-adults'],
    ['crypto.gameoflife.digital', 'raven-seniors']]) {
    const base = 'https://' + host, lost = readFileSync(join(root, 'not-found', page + '.html'));
    for (const path of ['/nope', '/nope/', '/nope.html', '/a/b/c?x=1', '/de/nope.html', '/not-found.html']) {
      const res = await send(new URL(base + path));
      assert.equal(res.statusCode, 404, base + path);
      assert.match(res.headers['content-type'], /^text\/html/, base + path);
      assert.ok(res.body.equals(lost), base + path);
      assert.equal(res.headers['cache-control'], 'no-cache', base + path);
      assert.equal(res.headers['x-content-type-options'], 'nosniff', base + path);
      assert.match(res.headers['content-security-policy'], /^default-src '(?:self|none)'; .*frame-ancestors 'none'$/, base + path);
    }
    const head = await send(new URL(base + '/nope'), 'HEAD');
    assert.equal(head.statusCode, 404);
    assert.equal(head.body.length, 0);
    for (const [path, method] of [['/nope.js', 'GET'], ['/nope.webp', 'GET'], ['/a/nope.css', 'GET'], ['/_app/nope', 'GET'], ['/api/nope', 'GET'], ['/nope', 'POST']]) {
      const res = await send(new URL(base + path), method);
      assert.equal(res.statusCode, 404, method + ' ' + base + path);
      assert.doesNotMatch(res.headers['content-type'] || '', /html/, method + ' ' + base + path);
      assert.ok(res.body.length < 40, method + ' ' + base + path);
    }
    // Everything the page asks for is there, on the same host.
    const css = readFileSync(join(root, 'not-found', 'not-found.css'), 'utf8');
    const wanted = [...lost.toString().matchAll(/<(?:link|script) [^>]*(?:href|src)="([^"]+)"/g), ...css.matchAll(/url\((\/[^)]+)\)/g)].map(m => m[1]);
    if (!page.startsWith('raven')) wanted.push('/christmas.css');
    assert.ok(wanted.length >= 6);
    for (const file of wanted) assert.equal((await send(new URL(base + file))).statusCode, 200, base + file);
  }
  // The new screens stand beside the plain pages, on the game's own addresses only.
  for (const host of ['gameoflife.digital', 'www.gameoflife.digital']) {
    const plain = await send(new URL('https://' + host + '/en/'));
    for (const [name, body] of Object.entries(web)) {
      const file = await send(new URL('https://' + host + '/' + name.replace('index.html', '') + '?slow=1'));
      assert.equal(file.statusCode, 200, name);
      assert.equal(file.body.toString(), body, name);
      assert.equal(file.headers['cache-control'], name.includes('immutable') ? 'public, max-age=31536000, immutable' : 'no-cache', name);
      for (const rule of ['x-content-type-options', 'referrer-policy', 'x-frame-options', 'cross-origin-opener-policy', 'cross-origin-resource-policy', 'permissions-policy']) {
        assert.equal(file.headers[rule], plain.headers[rule].split(', no-')[0], rule);
      }
      assert.match(file.headers['content-security-policy'], /^default-src 'self'; .*object-src 'none'; .*frame-ancestors 'none'$/);
    }
    // A script of the release before is still there for pages that are open. Its pages are not.
    const old = await send(new URL('https://' + host + '/_app/immutable/old.js'));
    assert.equal(old.body.toString(), 'old');
    assert.equal(old.headers['cache-control'], 'public, max-age=31536000, immutable');
    assert.equal((await send(new URL('https://' + host + '/en/gone/'))).statusCode, 404);
    for (const bare of ['/en/trial', '/cat/trial']) {
      const slash = await send(new URL('https://' + host + bare));
      assert.equal(slash.statusCode, 302, bare);
      assert.equal(slash.headers.location, bare + '/', bare);
    }
    for (const path of ['/trial/', '/fr/trial/', '/de/en/trial/', '/en/_app/version.json', '/_app/', '/_app/missing.js', '/cat/', '/web/en/trial/', '/.web/en/trial/']) {
      const refused = await send(new URL('https://' + host + path));
      assert.equal(refused.statusCode, 404, host + path);
      assert.equal(refused.headers.location, undefined, host + path);
    }
  }
  for (const host of ['malign.io', 'malign.me', 'malign.tech', 'malign.shop', 'shop.gameoflife.digital']) {
    for (const path of ['/en/trial/', '/_app/version.json']) assert.equal((await send(new URL('https://' + host + path))).statusCode, 404, host + path);
  }
  assert.equal((await send(new URL('https://gameoflife.digital/de/api/pip/love-pool'))).statusCode, 200);
  await check('malign.me', 'de/map', 'https://malign.io/map.html#kids');
  await check('gameoflife.digital', 'sk/shop', 'https://shop.gameoflife.digital/');
  await check('shop.malign.me', 'raven', 'https://raven.malign.me/#ideas');
  await check('shop.malign.tech', 'raven', 'https://raven.malign.tech/#ideas');
  await check('shop.gameoflife.digital', 'raven', 'https://raven.gameoflife.digital/');
  for (const [host,section] of [['forum.gameoflife.digital','community'], ['wiki.gameoflife.digital','guide']]) {
    await check(host,'raven','https://raven.gameoflife.digital/#' + section);
    const res = await send(new URL('https://' + host + '/raven.html?slow=1&discard=1'),'HEAD');
    assert.equal(res.statusCode,302);
    assert.equal(res.headers.location,'https://crypto.gameoflife.digital/#' + section);
    assert.equal(res.headers['referrer-policy'],'no-referrer');
    const other = await send(new URL('https://' + host + '/'));
    assert.equal(other.statusCode,200,host);
    assert.equal(other.headers['referrer-policy'],'strict-origin-when-cross-origin',host);
    assert.equal(res.headers['set-cookie'],undefined);
  }
  // The wiki: MediaWiki's own entry points go to PHP, every page through index.php, and nothing private is shown.
  for (const [path, script] of [['', '/index.php'], ['index.php?title=Main_Page', '/index.php'], ['wiki/Main_Page', '/index.php'], ['load.php?modules=site', '/load.php']]) {
    const page = await send(new URL('https://wiki.gameoflife.digital/' + path));
    assert.equal(page.statusCode, 200, path);
    assert.equal(page.body.toString(), 'PHP ' + script + ' for /' + path, path);
  }
  assert.equal((await send(new URL('https://wiki.gameoflife.digital/logo.svg'))).body.toString(), 'source of logo.svg');
  for (const path of ['LocalSettings.php', 'other.php', 'data/life.sqlite', 'cache/x', 'includes/x.php', '.env', 'mw-config/index.php']) {
    const refused = await send(new URL('https://wiki.gameoflife.digital/' + path));
    assert.equal(refused.statusCode, 404, path);
    assert.equal(refused.body.length, 0, path);
  }
  let files = 0;
  for (const {key, host} of sites) {
    const base = 'https://' + host + '/';
    const common = publicAssets;
    for (const file of ['', 'author.html', 'roadmap.html', ...common]) {
      const url = new URL(base + file + '?use=unused#view-adults');
      const disk = readFileSync(join(root, 'raven', common.includes(file) ? 'common' : key, file || 'index.html'));
      for (const method of ['GET','HEAD']) {
        const {statusCode,headers,body} = await send(url, method);
        assert.equal(statusCode, 200, method + ' ' + url);
        assert.equal(headers['set-cookie'], undefined);
        assert.equal(headers['referrer-policy'], 'no-referrer');
        assert.equal(headers['x-content-type-options'], 'nosniff');
        assert.equal(headers['content-security-policy'], "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
        assert.ok(method === 'HEAD' ? !body.length : body.equals(disk), url.href);
        files++;
      }
    }
    for (const [from,to] of Object.entries({about:'author.html','about/':'author.html',author:'author.html','about.html':'author.html',
        'about-the-author':'author.html',roadmap:'roadmap.html','roadmap/':'roadmap.html',map:'','project-map':''})) {
      const r = await send(new URL(base + from + '?discard=1'));
      assert.equal(r.statusCode,302);
      assert.equal(r.headers.location, '/' + to);
      if (key === 'adults') {
        const large = await send(new URL(base + from + '?slow=1&discard=1'));
        assert.equal(large.statusCode,302);
        assert.equal(large.headers.location,'https://crypto.gameoflife.digital/' + from);
      }
    }
    for (const path of ['api/config', 'api/pip/chat', 'api/postcards', 'api/dao/meta', 'adults/index.html', 'garden/index.html', 'common/pip.svg',
      'dao.html', 'project-guides.html', 'project-guides.js', 'kids.html', 'teens.html', 'pip-books.html',
      'wallet.html', 'catalogue.html', 'Raven.html', 'Local-sources.md', 'Raven.canvas', 'Map/01-Wallets.md', 'unknown']) {
      const r = await send(new URL(base + path + '?slow=1'));
      assert.equal(r.statusCode, 404, base + path);
      assert.equal(r.headers.location, undefined);
    }
    for (const path of ['', 'about', 'roadmap.html', 'raven.js']) {
      assert.equal((await send(new URL(base + path), 'POST')).statusCode,404);
    }
    for (const path of ['', 'author.html', 'roadmap.html']) {
      const r = await send(new URL(base + path + '?slow=1&discard=1'));
      if (key === 'adults') {
        assert.equal(r.statusCode,302);
        assert.equal(r.headers.location, 'https://crypto.gameoflife.digital/' + path);
      } else {
        assert.equal(r.statusCode,200);
        assert.ok(r.body.includes('data-edition="' + key + '"'));
      }
    }
  }
  // The candidate large-print home: the seniors edition and its art under raven.gameoflife.digital/large/.
  // Nothing links here yet, and crypto.gameoflife.digital keeps serving the same files (checked above).
  const large = 'https://raven.gameoflife.digital/large/';
  for (const file of ['', 'index.html', 'author.html', 'roadmap.html', ...publicAssets.filter(name => !/^land-(?!temple)/.test(name))]) {
    const disk = readFileSync(join(root, 'raven', publicAssets.includes(file) ? 'common' : 'seniors', file || 'index.html'));
    for (const method of ['GET', 'HEAD']) {
      const { statusCode, headers, body } = await send(new URL(large + file + '?use=unused'), method);
      assert.equal(statusCode, 200, method + ' ' + large + file);
      assert.equal(headers['content-security-policy'], "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
      assert.equal(headers['set-cookie'], undefined);
      assert.ok(method === 'HEAD' ? !body.length : body.equals(disk), large + file);
      if (method === 'GET' && !publicAssets.includes(file)) assert.ok(body.includes('data-edition="seniors"'));
    }
  }
  for (const [from, to] of Object.entries({ '': '/large/', about: '/large/author.html', 'about/': '/large/author.html', author: '/large/author.html',
      'about-the-author': '/large/author.html', roadmap: '/large/roadmap.html', 'roadmap/': '/large/roadmap.html', map: '/large/', 'project-map': '/large/' })) {
    const r = await send(new URL('https://raven.gameoflife.digital/large' + (from ? '/' + from : '') + '?discard=1'));
    assert.equal(r.statusCode, 302, from);
    assert.equal(r.headers.location, to, from);
  }
  for (const path of ['unknown', 'common/pip.svg', 'seniors/index.html', 'adults/index.html', 'dao.html', 'wallet.html', 'large/index.html']) {
    const r = await send(new URL(large + path));
    assert.equal(r.statusCode, 404, large + path);
    assert.equal(r.headers.location, undefined);
  }
  assert.equal((await send(new URL(large), 'POST')).statusCode, 404);
  // Exercise the post-deploy checker on real Caddy responses without leaving loopback.
  const smoke = await verifyRaven(async (url, init) => {
    assert.equal(init.redirect, 'manual');
    assert.equal(init.credentials, 'omit');
    const { statusCode, headers, body } = await send(new URL(url));
    return new Response(body, { status:statusCode, headers });
  });
  assert.equal(smoke.length,114);
  assert.deepEqual(smoke.filter(r => r.result !== 'ok'),[]);
  t.diagnostic(files + ' Raven file responses verified against the release');
  t.diagnostic(journeys + ' navigation paths reached their intended final page');
});
