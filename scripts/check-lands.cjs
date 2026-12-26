// Optional local check of the city on a land of the chain. node scripts/check-lands.cjs pictures [390x844]
// The chain is a stand-in that plays each log again with the page's own rules, and the wallet is a stand-in that signs
// everything. The real chain is tried by tools/dukat-chain/rehearse/city_test.go.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../tools/dukat-chain/cmd/dukat-wallet/page');
const load = (name) => import(pathToFileURL(path.join(root, name)));
const [folder = '/tmp/lands', ...sizes] = process.argv.slice(2);
const mime = { js: 'text/javascript', css: 'text/css', html: 'text/html', woff2: 'font/woff2', png: 'image/png', svg: 'image/svg+xml' };
const csp = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** A chain with two lands. `next` says what happens to the next transaction: null, refuse, lose (taken in, but nobody hears of it) or away. */
async function pretend() {
  const { settleOn, landFrom, tread } = await load('city-rules.js'), { found, revive, bare } = await load('chain-city.js'), { replay } = await load('moves.js');
  const { grounds } = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../tools/dukat-chain/realm/city/testdata/logs.json'), 'utf8'));
  const lands = [0, 1].map((n) => ({ planet: 0, place: 'Kocúrkovo', land: 70 + n, name: `Land 6 · ${n + 1}`, saves: 0, seed: 137 + n, kinds: grounds[n][0], heights: grounds[n][1] }));
  const chain = { lands, next: null, intents: [], address: 'dukat1me', away: false };
  chain.answer = (name, query, body) => {
    if (chain.away) throw new Error('the node is away');
    if (name === 'chain') return { chainId: 'pretend' };
    if (name === 'spirit') return { fee: '0.01 DUKT' };
    if (name === 'cities') return { fee: '0.01 DUKT', days: 10, lands: lands.filter((l) => !query.get('land') || l.land === Number(query.get('land'))) };
    if (name === 'prepare') { chain.intents.push(body.intent); return { body: '', authInfo: '', chainId: 'pretend', accountNumber: '0', fee: '0.002 DUKT' }; }
    if (name === 'send') {
      const now = chain.next; chain.next = null; if (now === 'refuse') return { hash: 'refused' };
      const i = chain.intents.at(-1), l = lands.find((o) => o.land === i.land); assert.equal(i.number, l.saves, 'the save follows the last one');
      settleOn(landFrom(l.kinds, l.heights)); const c = l.city ? revive({ planet: 0, land: l.land }, l.city) : found({ planet: 0, land: l.land }, l.seed); tread(c); replay(c, Buffer.from(i.log, 'base64'));
      l.saves++; c.polis.seed = 1000 + l.saves; l.city = JSON.parse(JSON.stringify(c)); delete l.city.chain; chain.bare = bare(c);
      if (now === 'lose') { chain.away = true; throw new Error('the node is away'); }
      return { hash: 'taken' };
    }
    if (name === 'result') return query.get('hash') === 'refused' ? { height: 8, code: 5, error: 'not enough coins' } : { height: 9, code: 0 };
    return {};
  };
  return chain;
}

async function run(browser, size) {
  const chain = await pretend(), [width, height] = size.split('x').map(Number);
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x'); let body = '';
    req.on('data', (d) => { body += d; }).on('end', () => {
      if (url.pathname.startsWith('/api/')) {
        try { res.end(JSON.stringify(chain.answer(url.pathname.slice(5), url.searchParams, body && JSON.parse(body)))); } catch (e) { if (e.code === 'ERR_ASSERTION') console.log(e.message); res.statusCode = 400; res.end(JSON.stringify({ error: e.message })); }
        return;
      }
      const file = path.join(root, path.normalize(url.pathname)); if (!fs.existsSync(file)) { res.statusCode = 404; res.end(); return; }
      res.writeHead(200, { 'content-type': mime[file.split('.').pop()] || '', 'content-security-policy': csp }); res.end(Buffer.concat([fs.readFileSync(file), Buffer.from(file.endsWith('city.css') ? '\n:root{font-size:20px}' : '')]));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', colorScheme: size === '568x320' ? 'dark' : 'light' }), page = await context.newPage(), errors = [];
  page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(e.message));
  await context.addInitScript(() => {
    if (location.protocol === 'about:') return;
    localStorage.setItem('dukat-soul', '{"animal":null,"plays":false}'); localStorage.setItem('dukat-world-story', 'told');
    window.keplr = { experimentalSuggestChain: async () => {}, enable: async () => {}, getKey: async () => ({ bech32Address: 'dukat1me', pubKey: new Uint8Array(33), name: 'me' }),
      signDirect: async (id, who, d) => { if (window.refuse) throw new Error('Request rejected'); await new Promise((r) => setTimeout(r, 250)); return { signed: { bodyBytes: d.bodyBytes, authInfoBytes: d.authInfoBytes }, signature: { signature: '' } }; } };
  });
  const shot = async (name) => { await page.waitForTimeout(250); const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('dialog[open]')].some((d) => d.scrollWidth > d.clientWidth + 1)); assert.ok(!wide, `${size} ${name} is too wide`); await page.screenshot({ path: `${folder}/${size}-${name}.png` }); };
  const word = (id) => page.textContent(`#${id}`), until = (id, text) => page.waitForFunction(([i, t]) => new RegExp(t).test(document.getElementById(i).textContent), [id, text]);
  const kept = (n) => page.evaluate((k) => JSON.parse(localStorage.getItem(`dukat-land-pretend-dukat1me-0-${k}`)), 70 + n);
  const lands = async () => { await page.click('#menu'); await page.click('#menu-box [data-open="city-box"]'); await page.click('#land-show'); await page.waitForSelector('#lands li'); };
  const place = async (kind, x, y) => { // as the player does it: the building, the place by the arrow keys, Enter
    await page.click(`#dock button:nth-child(${{ road: 2, farm: 3, camp: 4 }[kind]})`); if (kind !== 'road') await page.click('#tray button'); await page.focus('#stage');
    await page.keyboard.press('ArrowLeft'); const now = async () => (await page.getAttribute('#stage', 'aria-label')).match(/row (\d+), column (\d+)/).slice(1).map((n) => n - 1);
    for (let k = 0; k < 90; k++) { const [v, u] = await now(); if (u === x && v === y) break; await page.keyboard.press(u < x ? 'ArrowRight' : u > x ? 'ArrowLeft' : v < y ? 'ArrowDown' : 'ArrowUp'); }
    assert.deepEqual(await now(), [y, x]);
  };
  await page.goto(`http://127.0.0.1:${server.address().port}/city.html`); await page.waitForTimeout(600);
  assert.ok(await page.isHidden('#saving'), 'a practice city has nothing to save');
  await lands(); await shot('lands'); assert.equal(await page.locator('#lands button').count(), 2);
  await page.locator('#lands button').first().click(); await until('saving', 'Saved'); assert.ok(await page.isHidden('#out')); await shot('camp');

  await place('farm', 45, 60); assert.match(await word('do'), /1 groš/); await shot('place'); const minutes = (await kept(0)).city.minutes;
  await page.keyboard.press('Enter'); await until('saving', 'In a block'); await page.keyboard.press('Enter'); await assert.match(await word('here'), /A block is taking it in/); await shot('waiting'); await until('told', 'In block');
  assert.equal(chain.intents.length, 1); assert.equal(chain.lands[0].saves, 1); assert.ok(chain.lands[0].city.items.some((i) => i.kind === 'farm')); assert.ok(chain.lands[0].city.minutes >= minutes);

  // The wallet says no, and the building can be taken back. Nothing else can be done until then.
  await page.evaluate(() => { window.refuse = true; }); await page.keyboard.press('Escape'); await place('farm', 45, 68); await page.keyboard.press('Enter'); await page.waitForSelector('#save-box[open]');
  assert.match(await word('save-no'), /rejected/); assert.equal(await page.evaluate(() => document.activeElement.id), 'save-again'); await shot('refused');
  assert.equal((await kept(0)).city.items.filter((i) => i.kind === 'farm').length, 1, 'only what a block has is kept');
  await page.click('#save-undo'); await until('told', 'Taken back'); await page.evaluate(() => { window.refuse = false; });
  // The chain refuses it, and the second try works.
  chain.next = 'refuse'; await place('farm', 45, 68); await page.keyboard.press('Enter'); await page.waitForSelector('#save-box[open]'); assert.match(await word('save-no'), /enough coins/);
  await page.dblclick('#save-again'); await until('told', 'In block'); assert.equal(chain.lands[0].saves, 2); await page.click('#save-box [data-close]');
  // The block has it, but the answer was lost. Trying again finds it and pays nothing twice.
  chain.next = 'lose'; await page.keyboard.press('Escape'); await place('farm', 45, 76); await page.keyboard.press('Enter'); await page.waitForSelector('#save-box[open]'); assert.match(await word('save-no'), /not clear/); assert.ok(await page.isHidden('#save-undo')); await shot('unclear');
  const asked = chain.intents.length; chain.away = false; await page.click('#save-again'); await until('told', 'In block'); assert.equal(chain.intents.length, asked); assert.equal(chain.lands[0].saves, 3); await page.click('#save-box [data-close]');

  // Time goes by. After ten days it waits for a save.
  await page.keyboard.press('Escape'); for (let k = 0; k < 2; k++) await page.click('#pace'); await until('saving', 'Save to go on').catch(async () => { await page.waitForFunction(() => /go on/.test(document.getElementById('saving').textContent), null, { timeout: 90000 }); });
  await page.click('#saving'); assert.match(await word('save-word'), /10 days/); await shot('full'); await page.click('#save-now'); await until('told', 'Saved on the chain'); assert.equal(chain.lands[0].saves, 4); await page.click('#save-box [data-close]');
  // Another land, a practice city, and back: each waits where it was left.
  await page.waitForTimeout(700); await page.click('#pace'); await page.click('#pace'); const left = await page.evaluate(() => document.getElementById('date').textContent);
  await lands(); await shot('lands-played'); await page.locator('#lands button').first().click(); await until('stage-name', '6 · 2');
  await lands(); await page.locator('#lands button').first().click(); await until('stage-name', '6 · 1'); assert.ok(left);
  await page.click('#saving'); assert.match(await word('save-word'), /Saved 4 times.*Not saved yet/); await page.click('#save-back'); await shot('sure'); await page.click('#save-back'); await until('save-word', 'Everything is saved');
  await page.click('#save-box [data-close]'); await page.reload(); await page.waitForTimeout(500); assert.ok(await page.isHidden('#saving')); await page.click('#menu'); await page.click('#menu-box [data-open="city-box"]'); assert.equal(await page.locator('#cities li').count(), 4);
  const address = page.url(); await page.goto('about:blank'); await page.goto(`${address}#land=0-71`); await until('stage-name', '6 · 2'); await page.waitForSelector('#city-box', { state: 'hidden' }); // the way from the Block Worlds
  await page.goto('about:blank'); await page.goto(`${address}#land=0-99`); await until('land-word', 'not in your wallet');
  chain.away = true; await page.click('#land-show'); await until('land-no', 'away'); assert.ok(await page.isEnabled('#land-show')); await shot('away');
  assert.deepEqual(errors, []); await context.close(); server.close(); console.log(size, 'fine,', chain.intents.length, 'transactions');
}
(async () => {
  fs.mkdirSync(folder, { recursive: true }); const browser = await chromium.launch();
  try { for (const size of sizes.length ? sizes : ['320x640', '390x844', '568x320', '1280x800']) await run(browser, size); } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
