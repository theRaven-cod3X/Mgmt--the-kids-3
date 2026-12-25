// Plays the page of the puzzles that players make in a real browser: solving, drawing, sharing, wrong codes, two tabs and
// quick presses. Usage: CHROMIUM_PATH=... node scripts/check-puzzles.cjs pictures [390x844]
const assert = require('node:assert/strict'), fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const root = path.join(__dirname, '../tools/dukat-chain/cmd/dukat-wallet/page'), sizes = ['320x640', '390x844', '568x320', '1280x800'];
const csp = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
function serve(req, res) {
  const name = new URL(req.url, 'http://localhost').pathname.slice(1), type = mime[path.extname(name)];
  if (!type || !/^[\w-]+\.\w+$/.test(name) || !fs.existsSync(path.join(root, name))) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': type, 'Content-Security-Policy': csp });
  res.write(fs.readFileSync(path.join(root, name)));
  if (name === 'page.css') res.write('\n:root { font-size: 20px }');
  res.end();
}
async function check(browser, origin, folder, size) {
  const [width, height] = size.split('x').map(Number), context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
  const page = await context.newPage(), errors = [];
  let count = 0;
  const watch = (p) => { p.setDefaultTimeout(4000); p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (e) => { if (e.type() === 'error') errors.push(e.text()); }); p.on('request', (r) => { if (!r.url().startsWith(origin)) errors.push(r.url()); }); };
  watch(page);
  const click = (s) => page.locator(s).click(), text = (s) => page.locator(s).textContent();
  const square = (board, i) => page.locator(`#${board}-board button`).nth(i).click();
  const list = () => page.evaluate(() => JSON.parse(localStorage.getItem('dukat-puzzles') || '[]'));
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.goto(origin + '/puzzles.html');
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('dukat-city-to-try', 'my city'); });
    await page.reload(); await page.waitForSelector('#shelf li');
    const shot = async (name) => {
      await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250);
      const problems = await page.evaluate(() => {
        const wrong = [], open = document.querySelector('dialog[open]');
        if (document.querySelector('[style]:not([style=""]),script:not([src])')) wrong.push('inline style or script');
        for (const e of [document.documentElement, document.body, ...(open ? [open] : []), ...document.querySelectorAll('#shelf li')]) if (e.scrollWidth > e.clientWidth + 1) wrong.push('sideways ' + (e.id || e.tagName));
        for (const e of (open || document).querySelectorAll('button,a,input,textarea')) {
          const r = e.getBoundingClientRect(), square = e.closest('.board');
          if (!e.getClientRects().length) continue;
          if (Math.min(r.width, r.height) < (square ? 19 : 44)) wrong.push(`small ${e.id || e.textContent || e.ariaLabel} ${r.width} x ${r.height}`);
          if (r.left < -1 || r.right > innerWidth + 1) wrong.push('outside ' + (e.id || e.textContent));
        }
        return wrong;
      });
      assert.deepEqual(problems, [], `${size} ${name}`); assert.deepEqual(errors, []);
      await page.screenshot({ path: path.join(folder, `${size}-${colorScheme}-${name}.png`) }); count++;
    };
    await shot('shelf');
    // Solve one by keyboard and with help.
    const first = page.locator('#shelf li').first();
    await first.locator('button').first().focus(); await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'play-title');
    await click('#play-try'); assert.match(await text('#play-news'), /Press an empty square/);
    await page.locator('#play-board button').first().focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Space');
    assert.equal(await page.locator('#play-board .added').count(), 1); assert.match(await page.evaluate(() => document.activeElement.ariaLabel), /Row 2, column 2, yours/);
    await shot('play');
    await page.evaluate(() => { const b = document.getElementById('play-try'); b.click(); b.click(); b.click(); }); // quick presses play it once
    await page.waitForFunction(() => /Try other squares/.test(document.getElementById('play-news').textContent));
    await page.waitForFunction(() => document.querySelectorAll('#play-board .added').length === 1);
    await click('#play-help'); assert.match(await text('#play-news'), /One belongs in row/);
    await click('#play-try'); await page.waitForFunction(() => /Solved!/.test(document.getElementById('play-news').textContent)); await shot('solved');
    await click('#play-try'); await page.waitForFunction(() => document.activeElement.textContent === 'Play again');
    assert.match(await first.textContent(), /Solved\./);
    // Draw one.
    await click('#to-draw'); assert.match(await text('#draw-news'), /empty/); await shot('draw-empty');
    for (const i of [53, 64, 65, 66, 78, 41]) await square('draw', i);
    await shot('draw'); assert.doesNotMatch(await text('#draw-news'), /empty/);
    await click('#draw-clear'); for (const i of [52, 53, 64, 65]) await square('draw', i);
    assert.match(await text('#draw-news'), /take one, two or three/);
    await page.locator('[value=take]').check(); await square('draw', 0); assert.match(await text('#draw-news'), /Only a living/);
    await square('draw', 52); assert.match(await text('#draw-news'), /ends the same/); await click('#draw-make'); assert.ok(await page.isVisible('#draw'));
    await square('draw', 65); await page.waitForFunction(() => /ways? to solve it/.test(document.getElementById('draw-news').textContent)); await shot('taken');
    await page.evaluate(() => { const b = document.getElementById('draw-watch'); b.click(); b.click(); }); await page.waitForFunction(() => document.querySelectorAll('#draw-board .taken').length === 2);
    await page.fill('#draw-name', '<b>For Ján</b>');
    await page.evaluate(() => { const b = document.getElementById('draw-make'); b.click(); b.click(); });
    await page.waitForSelector('#give[open]'); const code = await page.inputValue('#give-code'); assert.match(code, /^dukat-puzzle-1\.[\w-]+\.$/); await shot('share');
    assert.equal((await list()).filter((o) => o.mine).length, 1, 'two quick presses make one puzzle');
    await click('#give [data-close]'); await page.waitForFunction(() => document.activeElement.id === 'to-draw');
    assert.equal(await page.locator('#shelf h2').nth(6).textContent(), '<b>For Ján</b>'); assert.equal(await page.locator('#shelf h2 b').count(), 0);
    await shot('shelf-mine');
    // A friend opens it. Wrong codes say why.
    await click('#to-open');
    for (const [bad, why] of [['', /Paste/], ['hello', /No whole code/], [code.replace('-1.', '-1.AAAA'), /damaged/], ['dukat-city-1.AAAA.', /city/]]) { await page.fill('#open-code', bad); await click('#open-go'); assert.match(await text('#open-word'), why); }
    await shot('wrong-code');
    await page.fill('#open-code', `Try this: ${code}`); await page.evaluate(() => { const b = document.getElementById('open-go'); b.click(); b.click(); });
    await page.waitForSelector('#play[open]'); assert.equal(await text('#play-title'), '<b>For Ján</b>'); await page.keyboard.press('Escape');
    assert.equal((await list()).filter((o) => o.code === code).length, 1);
    // A second tab takes it off and solves another. The first one shows that and writes nothing old over it.
    const tab = await context.newPage(); watch(tab); await tab.goto(origin + '/puzzles.html');
    await tab.locator('#shelf li').nth(6).getByRole('button', { name: /Take off/ }).click(); assert.equal(await tab.evaluate(() => document.activeElement.textContent), 'Put it back');
    await page.waitForFunction(() => document.querySelectorAll('#shelf li').length === 6);
    await page.locator('#shelf li').nth(1).locator('button').first().click(); await click('#play-help'); await click('#play-try'); await page.waitForFunction(() => /Solved!/.test(document.getElementById('play-news').textContent)); await page.keyboard.press('Escape');
    await tab.waitForFunction(() => document.querySelectorAll('#shelf .solved').length === 2);
    await tab.getByRole('button', { name: 'Put it back' }).click(); await page.waitForFunction(() => document.querySelectorAll('#shelf li').length === 7);
    assert.equal((await list()).length, 3); await tab.close();
    assert.deepEqual(await page.evaluate(() => [Object.keys(localStorage).sort(), localStorage.getItem('dukat-city-to-try')]), [['dukat-city-to-try', 'dukat-puzzles'], 'my city'], 'no other save is touched');
  }
  // With movement on, closing the box in the middle of a film stops it.
  await page.emulateMedia({ reducedMotion: 'no-preference' }); await page.reload();
  await page.locator('#shelf li').nth(3).locator('button').first().click(); await click('#play-help'); await click('#play-help'); await click('#play-try'); await page.waitForTimeout(300);
  await page.keyboard.press('Escape'); await page.locator('#shelf li').nth(2).locator('button').first().click(); await page.waitForTimeout(400);
  assert.match(await text('#play-news'), /left to put back/); await click('#play-help'); await click('#play-try'); await page.waitForFunction(() => /Solved!/.test(document.getElementById('play-news').textContent));
  assert.deepEqual(errors, []); console.log(`${size} · ${count} pictures · all right`);
  await context.close();
}
(async () => {
  const [folder, size] = process.argv.slice(2);
  assert.ok(folder && (!size || sizes.includes(size)), `check-puzzles.cjs pictures [${sizes.join('|')}]`);
  fs.mkdirSync(folder, { recursive: true });
  const server = http.createServer(serve); await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
  const browser = await require('playwright').chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try { await Promise.all((size ? [size] : sizes).map((s) => check(browser, `http://127.0.0.1:${server.address().port}`, folder, s))); } finally { await browser.close(); server.close(); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
