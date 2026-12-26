// Optional local check of the names on the map of all planets. node scripts/check-map-names.cjs pictures [390x844]
// The chain and the wallet are stand-ins. The real chain is tried by tools/dukat-chain/rehearse/first_test.go.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../tools/dukat-chain/cmd/dukat-wallet/page');
const [folder = '/tmp/map-names', ...sizes] = process.argv.slice(2);
const mime = { js: 'text/javascript', css: 'text/css', html: 'text/html', woff2: 'font/woff2', png: 'image/png', svg: 'image/svg+xml' };
const csp = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** A chain where this wallet's world lies east of Slovjacko and has no name yet, and a neighbour's has one for adults. */
function pretend(ready) {
  const chain = { adult: false, name: '', marked: false, asked: null, fails: 0 };
  chain.answer = (name, body) => {
    if (name === 'chain') return { chainId: 'pretend', height: 7 };
    if (name === 'names') { if (body) { if (chain.fails-- > 0) throw new Error('the program is away'); chain.adult = body.adult; } return { adult: chain.adult }; }
    if (name === 'prepare') { chain.asked = body.intent; return { body: '', authInfo: '', chainId: 'pretend', accountNumber: '0', fee: '0.002 DUKT' }; }
    if (name === 'send') { chain.name = chain.asked.name; chain.marked = Boolean(chain.asked.adult); return { hash: 'taken' }; }
    if (name === 'result') return { height: 9, code: 0 };
    if (name !== 'map') return {};
    const spot = (e, s, planet, world, own, adult, mine) => ({ e, s, planet, kind: planet ? 'player' : 'first', seed: 'seed ' + planet, block: 5, world, name: !own || (adult && !chain.adult) ? ready(world) : own, adult, mine });
    return { chainId: 'pretend', height: 7, of: 3, base: { e: 1, s: 0 }, seen: [], own: [{ e: 1, s: 0 }], around: [], joining: [], ready: [], ships: [],
      spots: [{ ...spot(0, 0, 0, 'first', 'Slovjacko'), mine: false }, spot(1, 0, 1, 'mine', chain.name, chain.marked, true), spot(2, 0, 2, 'theirs', 'Naked Hill', true, false)] };
  };
  return chain;
}

async function run(browser, size) {
  const { readyName } = await import(path.join(root, 'rules/planet-atlas.js'));
  const chain = pretend(readyName), [width, height] = size.split('x').map(Number);
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x'); let body = '';
    req.on('data', (d) => { body += d; }).on('end', () => {
      if (url.pathname.startsWith('/api/')) { try { res.end(JSON.stringify(chain.answer(url.pathname.slice(5), body && JSON.parse(body)))); } catch (e) { res.statusCode = 400; res.end(JSON.stringify({ error: e.message })); } return; }
      const file = path.join(root, path.normalize(url.pathname)); if (!fs.existsSync(file)) { res.statusCode = 404; res.end(); return; }
      res.writeHead(200, { 'content-type': mime[file.split('.').pop()] || '', 'content-security-policy': csp }); res.end(Buffer.concat([fs.readFileSync(file), Buffer.from(file.endsWith('map.css') ? '\n:root{font-size:20px}' : '')]));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', colorScheme: size === '568x320' ? 'dark' : 'light' }), page = await context.newPage(), errors = [];
  page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(e.stack));
  await context.addInitScript(() => {
    window.keplr = { experimentalSuggestChain: async () => {}, enable: async () => {}, getKey: async () => ({ bech32Address: 'dukat1me', pubKey: new Uint8Array(33), name: 'me' }),
      signDirect: async (id, who, d) => ({ signed: { bodyBytes: d.bodyBytes, authInfoBytes: d.authInfoBytes }, signature: { signature: '' } }) };
  });
  const shot = async (name) => { await page.waitForTimeout(300); assert.ok(!await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), `${size} ${name} is too wide`); await page.screenshot({ path: `${folder}/${size}-${name}.png`, fullPage: true }); };
  await page.goto(`http://127.0.0.1:${server.address().port}/map.html`);

  // The practice map: a rude name ticks the box by itself, and cannot go out without it.
  await page.fill('#name', 'Porn Hill'); assert.ok(await page.isChecked('#adult'));
  await page.uncheck('#adult'); await page.click('#give'); assert.match(await page.textContent('#wrong'), /for adults/); assert.equal(await page.evaluate(() => document.activeElement.id), 'adult'); await shot('refused');

  // The real one: the owner marks a name that no list of words knows.
  await page.click('#connect'); await page.click('#bases button:has-text("Name ")'); await page.waitForSelector('#naming');
  assert.ok(!await page.isChecked('#adult')); assert.equal(await page.textContent('#instead'), readyName('mine'));
  await page.fill('#name', 'Ostrov rozkoše'); await page.focus('#adult'); await page.keyboard.press('Space'); await shot('naming');
  await page.click('#give'); await page.waitForFunction(() => document.getElementById('naming').hidden);
  assert.deepEqual(chain.asked, { do: 'join_map', world: 'mine', name: 'Ostrov rozkoše', adult: true });
  await page.keyboard.press('Escape'); await page.evaluate(() => document.getElementById('told').close());
  const words = () => page.evaluate(() => document.body.innerText);
  await page.waitForTimeout(400); assert.ok(!/rozkoše|Naked/.test(await words())); assert.ok(!/^Name /m.test(await words()), 'it has its name');

  // 18+ names on: a failure leaves the switch as it was and says so.
  chain.fails = 1; await page.click('#adults'); await page.waitForFunction(() => !document.getElementById('adults').checked); assert.match(await page.textContent('#news'), /away/);
  await page.click('#adults'); await page.waitForFunction(() => /Naked Hill/.test(document.body.innerText)); await shot('shown');
  await page.reload(); await page.waitForFunction(() => document.getElementById('adults').checked);
  assert.deepEqual(errors, []); console.log(size, 'fine'); await context.close(); server.close();
}

(async () => {
  fs.mkdirSync(folder, { recursive: true });
  const browser = await chromium.launch();
  try { for (const size of sizes.length ? sizes : ['320x640', '568x320', '390x844', '1280x800']) await run(browser, size); } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
