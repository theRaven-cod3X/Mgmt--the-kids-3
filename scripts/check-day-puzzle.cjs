// Plays the puzzle of the day in a real browser, with a small stand-in for the chain, the wallet program and Keplr.
// Usage: CHROMIUM_PATH=... node scripts/check-day-puzzle.cjs pictures [390x844]
const assert = require('node:assert/strict'), fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const root = path.join(__dirname, '../tools/dukat-chain/cmd/dukat-wallet/page'), sizes = ['320x640', '390x844', '568x320', '1280x800'];
const csp = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
// A true one: the program found it from the seed "a day".
const GIVEN = [26, 28, 32, 43, 55, 64, 69, 76, 77, 86, 92, 93, 101, 103, 111, 114], END = [89, 101, 102, 103, 116, 127, 128], ANSWER = [78, 87];

function stand() {
  const chain = { open: null, wanted: true, done: false, count: 0, asked: 0, fails: false };
  return { chain, answer(at, body) {
    if (at === 'puzzle') return { chainId: 'check', height: 9, fee: '0.01 DUKT', open: chain.open, wanted: chain.wanted, done: chain.done, count: chain.count, older: false };
    if (at === 'puzzle/prove') { assert.deepEqual([...body.squares].sort((a, b) => a - b), ANSWER); return chain.fails ? { error: 'the node does not answer' } : { making: ++chain.asked < 3 }; }
    if (at === 'chain') return { chainId: 'check' };
    return {};
  } };
}

async function check(browser, folder, size) {
  const s = stand(), server = http.createServer(async (req, res) => {
    const name = new URL(req.url, 'http://localhost').pathname.slice(1), type = mime[path.extname(name)];
    if (name.startsWith('api/')) { let text = ''; for await (const d of req) text += d; const out = s.answer(name.slice(4), text && JSON.parse(text)); res.writeHead(out.error ? 400 : 200, { 'Content-Type': 'application/json' }).end(JSON.stringify(out)); return; }
    if (!type || !/^[\w-]+\.\w+$/.test(name) || !fs.existsSync(path.join(root, name))) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': type, 'Content-Security-Policy': csp }); res.write(fs.readFileSync(path.join(root, name)));
    if (name === 'page.css') res.write('\n:root { font-size: 20px }');
    res.end();
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const origin = `http://127.0.0.1:${server.address().port}`, [width, height] = size.split('x').map(Number), errors = [];
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: size === '1280x800' ? 'no-preference' : 'reduce', colorScheme: size === '390x844' ? 'dark' : 'light' }), page = await context.newPage();
  page.setDefaultTimeout(9000); page.on('pageerror', (e) => errors.push(e.message)); page.on('request', (r) => { if (!r.url().startsWith(origin)) errors.push(r.url()); });
  page.on('console', (e) => { if (e.type() === 'error' && !/400/.test(e.text())) errors.push(e.text()); });
  const text = (q) => page.locator(q).textContent(), square = (i) => page.locator('#board button').nth(i).click(), news = (re) => page.waitForFunction((r) => new RegExp(r).test(document.getElementById('news').textContent), re.source);
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(200);
    const problems = await page.evaluate(() => {
      const wrong = [], open = document.querySelector('dialog[open]');
      if (document.querySelector('[style]:not([style=""]),script:not([src])')) wrong.push('inline style or script');
      if (document.documentElement.scrollWidth > innerWidth + 1) wrong.push('sideways');
      for (const e of (open || document).querySelectorAll('button,a')) { const r = e.getBoundingClientRect(); if (!e.getClientRects().length || e.closest('footer,p.quiet')) continue; if (Math.min(r.width, r.height) < (e.closest('.board') ? 19 : 44)) wrong.push(`small ${e.id || e.textContent} ${r.width} x ${r.height}`); if (r.left < -1 || r.right > innerWidth + 1) wrong.push('outside ' + (e.id || e.textContent)); }
      return wrong;
    });
    assert.deepEqual(problems, [], `${size} ${name}`); assert.deepEqual(errors, []);
    await page.screenshot({ path: path.join(folder, `${size}-${name}.png`), fullPage: true });
  };
  await page.goto(origin + '/day-puzzle.html'); await page.waitForFunction(() => /No puzzle is found yet/.test(document.getElementById('lead').textContent)); assert.ok(await page.isHidden('#table')); await shot('none');
  Object.assign(s.chain, { open: { day: 5, given: GIVEN, end: END, solved: 3, mine: false }, wanted: false });
  await page.reload(); await page.waitForSelector('#table:not([hidden])'); assert.match(await text('#goal'), /3 players have solved it/); await shot('begin');
  await square(0); assert.match(await text('#news'), /inside the frame/);
  await square(26); assert.match(await text('#news'), /inside the frame/); // a living square does nothing
  await page.click('#try'); assert.match(await text('#news'), /two empty squares/);
  await square(ANSWER[0]); await square(40); await page.evaluate(() => { const b = document.getElementById('try'); b.click(); b.click(); });
  await news(/another way/); await page.waitForFunction(() => document.querySelectorAll('#board .added').length === 2); assert.ok(await page.isHidden('#prove'));
  await square(40); await square(ANSWER[1]); assert.match(await text('#news'), /Both are there/); await shot('ready');
  await page.click('#try'); await news(/Solved!/); assert.ok(await page.isVisible('#prove')); assert.ok(await page.isVisible('#connect')); assert.ok(await page.isHidden('#send')); await shot('solved');
  await page.click('#connect'); await page.waitForSelector('#missing:not([hidden])');
  // With a wallet: an error stands beside its button, and the solved board stays.
  await page.evaluate(() => { window.keplr = { enable: async () => {}, experimentalSuggestChain: async () => {}, getKey: async () => ({ bech32Address: 'dukat1check', pubKey: new Uint8Array(33), name: 'Check' }) }; });
  await page.click('#connect'); await page.waitForSelector('#send:not([hidden])');
  s.chain.fails = true; await page.click('#send'); await page.waitForSelector('#wrong:not([hidden])'); assert.match(await text('#wrong'), /The node does not answer\./); assert.equal(await page.evaluate(() => document.activeElement.id), 'send'); await shot('error');
  assert.match(await text('#news'), /Solved!/);
  // Another wallet found or solved it.
  Object.assign(s.chain, { done: true, count: 2 }); await page.waitForFunction(() => /So far you have solved 2/.test(document.getElementById('count').textContent)); assert.ok(await page.isHidden('#prove')); await shot('done');
  Object.assign(s.chain, { open: { day: 6, given: GIVEN, end: END, solved: 0, mine: true }, done: false }); await page.waitForFunction(() => /found the puzzle/.test(document.getElementById('count').textContent)); assert.equal(await page.locator('#board .added').count(), 0, 'a new puzzle begins empty');
  assert.deepEqual(errors, []); console.log(size, 'is fine'); await context.close(); server.close();
}
(async () => {
  const [folder = 'pictures', only] = process.argv.slice(2); fs.mkdirSync(folder, { recursive: true });
  const browser = await require('playwright').chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  try { await Promise.all((only ? [only] : sizes).map((size) => check(browser, folder, size))); } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
