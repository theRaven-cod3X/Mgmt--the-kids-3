// CHROMIUM_PATH=/path/to/chromium node scripts/check-harbour-sky.cjs pictures [390x844 for one size]
// Only the embedded page files and these fixed replies. Never contact a running wallet.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { once } = require('node:events');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '../tools/dukat-chain/cmd/dukat-wallet/page');
const sizes = [[320, 640], [390, 844], [568, 320], [1280, 800]];
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const policy = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const planets = ['Deucalion’s world', 'Ithaca', 'The garden of the Hesperides'].map((name, id) => ({ id, name, mine: false, world: id }));
const ships = ['Alcyone', 'The West Wind', 'Orion'].map((name, id) => ({ id, name, planet: id, voyages: 4 - id * 2, hits: 2 - id, longest: id === 2 ? 0 : 256 }));
const address = 'dukat1mock', chainId = 'practice-mock';

function voyage(state) {
  const bits = Buffer.alloc(64 * 256 / 8);
  const clouds = [[6, -23], [33, -17], [19, -12], [47, -9], [9, 5]];
  if (state === 'storm') clouds.push([30, -2], [21, -6], [36, 0], [42, -4]);
  const y = state === 'arrival' ? 4 : state === 'departure' ? 252 : 138;
  for (const [index, [left, dy]] of clouds.entries()) {
    for (const [b, row] of ['..oo..o', '.o..ooo', '.o.ooo.', 'ooo..o.', '..o..o.', '...oo..'].entries()) {
      for (let a = 0; a < row.length; a++) {
        const i = (y + dy + b) * 64 + left + (index % 2 ? 6 - a : a);
        if (row[a] === 'o' && i >= 320 && i < 232 * 64) bits[i >> 3] |= 1 << (i & 7);
      }
    }
  }
  if (state === 'storm') bits[y * 8 + 4] |= 1;
  return { ship: 0, name: ships[0].name, from: 0, to: 1, number: 5, wide: 64, length: 256,
    x: 32, y, planks: state === 'storm' ? 3 : 5, most: 5, tick: state === 'departure' ? 0 : 320, maxTicks: 2000,
    wind: 2, takes: [0, 2, 1, 2, 2, 3, 3, 3, 2], storms: bits.toString('base64'), said: [], arrived: false, over: false };
}

function replies(state) {
  let trip = ['mid-voyage', 'storm', 'arrival'].includes(state) ? voyage(state) : null;
  let handedIn = false;
  return (method, url, body) => {
    const door = method + ' ' + url.pathname;
    switch (door) {
      case 'GET /api/chain': return { chainId };
      case 'GET /api/ships': {
        const connected = url.searchParams.get('address');
        if (connected) assert.equal(connected, address);
        return { chainId, doors: 1, height: 473, cost: { wood: 200, fish: 40 }, planets,
          ships: connected && state !== 'empty' ? ships : [], voyage: connected && !handedIn ? trip : null };
      }
      case 'POST /api/ships/sail':
        assert.deepEqual(body, { address, ship: 0, to: 1 });
        trip = voyage('departure');
        return trip;
      case 'POST /api/ships/steer':
        assert.deepEqual(body, { address, way: body.way, times: 1 });
        assert.ok(Number.isInteger(body.way) && body.way >= 0 && body.way <= 8);
        assert.ok(trip && !trip.over);
        trip.tick++;
        if (state === 'mid-voyage' && body.way === 1) trip.y--;
        if (state === 'arrival' && body.way === 1) Object.assign(trip, { y: 3, arrived: true, over: true, said: ['arrived'] });
        if (state === 'storm') trip.said = trip.tick === 321 ? ['storm', 'hit'] : [];
        return trip;
      case 'POST /api/prepare':
        assert.deepEqual(body.intent, { do: 'sail' });
        return { chainId, body: '', authInfo: '', accountNumber: '0', fee: '0.01 DUKT' };
      case 'POST /api/send': return { hash: 'fixture' };
      case 'GET /api/result':
        handedIn = true;
        return { height: 474, first: true };
      default: throw new Error('Unexpected door ' + door);
    }
  };
}

function memories(points, state) {
  const day = '2026-12-24', planet = planets[1].name;
  if (state === 'empty') return {};
  const sky = {};
  points.forEach(({ shapes }, i) => {
    if (state === 'full' || i % 3 !== 2) sky[shapes.at(-1)] = { day, planet: planets[i % 2].name };
  });
  for (const shape of ['....ooo//ooo', 'oo...oo/oo...oo', 'o.o/.o//.o/o.o']) sky[shape] = { day, planet };
  const story = [
    { day: '2026-12-22', planet, key: 'task,1', text: 'You did a task for Pip. You gathered wood and came home.' },
    { day, planet: planets[0].name, key: 'riddle,2', text: 'You solved the second riddle of the Oracle. “Two footsteps in the wet sand, then four.”' },
    { day, planet, key: 'hind,3', text: 'You stood beside the golden hind near the temple of Artemis. She looked at you and did not run.' },
  ];
  const vases = [['Owl', 'Bee'], ['Raven'], ['Hare', 'Seal', 'Ant']].map((animals, id) => ({
    id, day, planet: planets[id].name, animals, home: id !== 1, hind: id === 2, beaten: id, foes: id ? ['hydra'] : [], camps: 1, won: false,
  }));
  return { 'dukat-sky': sky, 'dukat-story': story, 'dukat-vases': vases };
}

async function audit(page) {
  const problems = await page.evaluate(async () => {
    await document.fonts.ready;
    for (const animation of document.getAnimations()) if (animation.effect?.getTiming().iterations !== Infinity) animation.finish();
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const issues = [];
    for (const e of document.querySelectorAll('html,body,main,dialog[open]')) {
      if (e.scrollWidth > e.clientWidth) issues.push(e.tagName + ' scrolls sideways by ' + (e.scrollWidth - e.clientWidth));
    }
    for (const e of document.querySelectorAll('a[href],button,select,input,summary,[role="button"],[tabindex="0"]')) {
      if (!e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') continue;
      const { width, height, left, right } = e.getBoundingClientRect();
      if (width < 44 || height < 44 || left < -.5 || right > innerWidth + .5) {
        issues.push((e.id || e.textContent.trim().slice(0, 40)) + ' at ' + left + ' is ' + width + ' × ' + height);
      }
    }
    for (const c of document.querySelectorAll('canvas')) {
      if (!c.getClientRects().length) continue;
      if (!c.width || !c.height || c.getBoundingClientRect().right > innerWidth + .5) issues.push('Canvas outside view ' + c.id);
    }
    if (document.querySelector('#trouble:not([hidden]),.wrong:not([hidden])')) issues.push('Unexpected error shown');
    return issues;
  });
  return problems;
}

async function visit(browser, origin, folder, options, room, state, points, errors) {
  const { viewport, colorScheme, reducedMotion } = options;
  const tag = [room, state, viewport.width + 'x' + viewport.height, colorScheme, reducedMotion].join('-');
  const page = await browser.newPage(options);
  page.setDefaultTimeout(5000);
  const fail = reason => errors.push(tag + ' ' + reason);
  page.on('pageerror', e => fail(e.stack || e.message));
  page.on('response', r => { if (!r.ok()) fail(r.status() + ' ' + r.url()); });
  page.on('console', m => { if (m.type() === 'error') fail(m.text()); });
  const check = async () => { for (const issue of await audit(page)) fail(issue); };
  const shot = async (label = '', includePage = false) => {
    await check();
    const prefix = path.join(folder, tag + label);
    await page.screenshot({ path: prefix + '.png', animations: 'disabled' });
    if (includePage) await page.screenshot({ path: prefix + '-page.png', fullPage: true, animations: 'disabled' });
  };
  try {
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === origin && !(room === 'sky' && url.pathname.startsWith('/api/'))) return route.continue();
      fail('Unexpected request ' + url.pathname);
      return route.abort();
    });
    await page.addInitScript(({ connected, records, address }) => {
      for (const [key, values] of Object.entries(records)) localStorage.setItem(key, JSON.stringify(values));
      if (!connected) return;
      localStorage.setItem('dukat-practice-connected', '1');
      window.keplr = {
        experimentalSuggestChain: async () => {}, enable: async () => {},
        getKey: async () => ({ bech32Address: address, pubKey: new Uint8Array(), name: 'practice' }),
        signDirect: async (_chain, _who, signed) => ({ signed, signature: { signature: '' } }),
      };
    }, { connected: room === 'sail' && state !== 'no-wallet', records: room === 'sky' ? memories(points, state) : {}, address });
    await page.goto(origin + '/' + room + '.html');
    if (reducedMotion === 'reduce') {
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize), '20px');
    }
    if (room === 'sky') {
      await page.locator('#skies .night').last().waitFor();
      assert.equal(await page.locator('#skies .night').count(), 4);
      await shot('', true);
      if (state === 'full') {
        assert.equal(await page.locator('.lit').count(), points.length);
        const first = page.locator('#vases li').first();
        const [download] = await Promise.all([page.waitForEvent('download'), first.locator('button').first().press('Enter')]);
        assert.equal(download.suggestedFilename(), 'vase-2026-12-24.png');
        const remove = first.locator('button').last();
        await remove.press('Enter');
        assert.equal(await page.locator('#vases li').count(), 3);
        await check();
        await remove.press('Enter');
        assert.equal(await page.locator('#vases li').count(), 2);
      }
      return;
    }
    await page.locator('#beat.on').waitFor();
    if (state === 'no-wallet') {
      await page.locator('#connect').press('Enter');
      await page.locator('#missing').waitFor();
    } else if (state === 'empty' || state === 'full') {
      await page.locator('#ships li').first().waitFor();
      assert.equal(await page.locator('#ships canvas').count(), state === 'full' ? 3 : 0);
    } else {
      await page.locator('#paused').waitFor();
      if (state !== 'mid-voyage') {
        if (state === 'arrival') await page.keyboard.down('ArrowUp');
        await page.keyboard.press('p');
        if (state === 'arrival') {
          await page.locator('#end[open]').waitFor();
          await page.keyboard.up('ArrowUp');
        } else await page.locator('#news').filter({ hasText: 'A storm broke a plank.' }).waitFor();
      }
    }
    if (['mid-voyage', 'storm'].includes(state)) {
      await page.locator('#stage').evaluate(e => e.scrollIntoView({ behavior: 'instant', block: 'start' }));
    }
    await shot('', state === 'full' || state === 'empty');
    if (state === 'mid-voyage') {
      const was = await page.locator('#far').textContent();
      await page.keyboard.down('ArrowUp');
      await page.keyboard.press('p');
      await page.waitForFunction(old => document.getElementById('far').textContent !== old, was);
      await page.keyboard.up('ArrowUp');
      await page.keyboard.press('p');
      await page.locator('#paused').waitFor();
    }
    if (state === 'arrival') {
      await page.locator('#end .go').press('Enter');
      await page.locator('#told-close').waitFor();
      await check();
    }
    if (state === 'full') {
      await page.locator('#ships button').first().press('Enter');
      await page.locator('#give[open]').waitFor();
      await check();
      await page.keyboard.press('Escape');
      await page.locator('#begin .go').press('Enter');
      await page.locator('#map').waitFor();
      await page.keyboard.press('p');
      await page.locator('#paused').waitFor();
      await page.locator('#stage').evaluate(e => e.scrollIntoView({ behavior: 'instant', block: 'start' }));
      await shot('-departure');
      await page.locator('#turn').press('Enter');
      await page.locator('#begin').waitFor();
    }
  } catch (e) { fail(e.message); } finally { await page.close(); }
}

async function main(folder, only) {
  assert.ok(folder && process.env.CHROMIUM_PATH, 'Set CHROMIUM_PATH and pass a picture directory');
  const { chromium } = require('playwright');
  const { STARS } = await import(pathToFileURL(path.join(root, 'sky-book.js')));
  fs.mkdirSync(folder, { recursive: true });
  const errors = [];
  let reply, large, browser, total = 0;
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname.startsWith('/api/')) {
        let body = '';
        for await (const chunk of req) body += chunk;
        res.setHeader('content-type', 'application/json');
        return res.end(JSON.stringify(reply(req.method, url, body ? JSON.parse(body) : undefined)));
      }
      const file = path.basename(url.pathname);
      const mime = types[path.extname(file)];
      assert.ok(mime && url.pathname === '/' + file);
      const bytes = fs.readFileSync(path.join(root, file));
      res.setHeader('content-security-policy', policy);
      res.setHeader('content-type', mime);
      res.write(bytes);
      res.end(large && file === 'page.css' ? '\nhtml{font-size:20px}' : '');
    } catch (e) {
      errors.push(e.message);
      res.writeHead(500).end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const origin = 'http://127.0.0.1:' + server.address().port;
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
    for (const [width, height] of sizes.filter((size) => !only || size.join('x') === only)) for (const colorScheme of ['light', 'dark']) for (const reducedMotion of ['no-preference', 'reduce']) {
      large = reducedMotion === 'reduce';
      const options = { viewport: { width, height }, colorScheme, reducedMotion };
      for (const [room, states] of [['sail', ['no-wallet', 'empty', 'full', 'mid-voyage', 'storm', 'arrival']], ['sky', ['empty', 'partial', 'full']]]) {
        for (const state of states) {
          reply = replies(state);
          await visit(browser, origin, folder, options, room, state, STARS, errors);
          total++;
        }
      }
      console.log(width, height, colorScheme, reducedMotion, errors.length, 'issues so far');
    }
    assert.equal(errors.length, 0, errors.join('\n'));
    assert.ok(total, 'No such size: ' + only);
    console.log(total + ' page checks passed');
  } finally {
    await browser?.close();
    server.close();
  }
}

module.exports = { replies, memories };
if (require.main === module) main(process.argv[2], process.argv[3]).catch(e => { console.error(e); process.exitCode = 1; });
