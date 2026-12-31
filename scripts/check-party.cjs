// Pip's birthday party, played for real: malign.io is served from this folder under its own address.
// Run: node scripts/check-party.cjs [folder for pictures]
// It needs Playwright with Chromium. Nothing goes to the network: every other address is refused.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

const root = path.join(__dirname, '..', 'crossroads'), pictures = process.argv[2];
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', avif: 'image/avif' };
const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self'; style-src-attr 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };

(async () => {
  const browser = await chromium.launch();
  const visit = async (address, day, options = PHONE) => {
    const context = await browser.newContext({ serviceWorkers: 'block', timezoneId: 'UTC', ...options }), page = await context.newPage(), errors = [], asked = [];
    page.setDefaultTimeout(8000);
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url()), file = path.join(root, url.pathname.endsWith('/') ? 'index.html' : url.pathname);
      asked.push(url.href);
      if (url.hostname !== 'malign.io') return route.abort();
      return fs.existsSync(file) ? route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file).slice(1)] || 'text/plain', headers: { 'Content-Security-Policy': CSP } }) : route.fulfill({ status: 404, body: '' });
    });
    page.on('pageerror', (error) => { if (!/ViewTransition/.test(error.message)) errors.push(error.message); });
    page.on('console', (line) => { if (/Content Security/.test(line.text())) errors.push(line.text()); });
    await page.clock.setFixedTime(new Date(day + 'T12:00:00Z'));
    await page.goto('https://malign.io/' + address);
    await page.waitForLoadState('load');
    return { context, page, errors, asked };
  };
  const shot = async (page, name) => { if (pictures) { await page.waitForTimeout(1600); await page.screenshot({ path: path.join(pictures, name + '.png') }); } };
  const blowAll = async (page) => { for (let i = 0; i < 7; i++) await page.locator('.candle').nth(i).click(); };
  const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

  await Promise.all([
    (async () => { // the day before, the day itself and the day after, on Mars and on the map
      for (const [day, invited, door] of [['2026-12-31', false, false], ['2027-01-01', true, true], ['2027-01-02', false, true]]) {
        const mars = await visit('', day), map = await visit('map.html', day);
        assert.equal(await mars.page.locator('#party-way').isVisible(), invited, day + ' on Mars');
        assert.equal(await map.page.locator('#party-stop').isVisible(), door, day + ' on the map');
        if (invited) {
          await shot(mars.page, 'mars-on-the-birthday');
          await mars.page.locator('#party-way').click();
          await mars.page.waitForURL(/party\.html/);
        }
        assert.deepEqual([...mars.errors, ...map.errors], []);
        await mars.context.close(); await map.context.close();
      }
    })(),
    (async () => { // the candles, by touch and by keyboard, and lit again
      const { context, page, errors, asked } = await visit('party.html', '2027-01-01');
      await shot(page, 'party-begins');
      const size = await page.locator('.candle').first().boundingBox();
      assert.ok(size.width >= 24 && size.height >= 44, 'a candle is big enough for a finger');
      for (let i = 0; i < 6; i++) await page.locator('.candle').nth(i).click();
      await page.locator('.candle').nth(0).click({ force: true }); // an extinguished one changes nothing
      assert.equal(await page.locator('#party-said').innerText(), 'Candles left: 1');
      await page.locator('.candle').nth(6).focus();
      await page.keyboard.press('Enter');
      assert.match(await page.locator('#party-said').innerText(), /^Happy birthday/);
      await shot(page, 'party-wish');
      await page.locator('#party-again').click();
      assert.equal(await page.locator('.candle.out').count(), 0);
      assert.equal(await page.evaluate(() => document.activeElement.className), 'candle');
      const alive = () => page.locator('.cake rect.on').count(), before = await alive();
      await page.locator('.cake > svg').click({ position: { x: 20, y: 200 } });
      assert.notEqual(await alive(), 0); assert.ok(before);
      assert.deepEqual(errors, []);
      assert.ok(asked.every((url) => url.startsWith('https://malign.io/')), 'nothing is asked of another site');
      await context.close();
    })(),
    (async () => { // sizes, a language read from the right, less motion
      for (const [name, options] of [['small', { viewport: { width: 320, height: 640 } }], ['sideways', { viewport: { width: 844, height: 390 } }], ['computer', { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 }],
        ['arabic', { ...PHONE, locale: 'ar' }], ['german', { viewport: { width: 320, height: 640 }, locale: 'de' }], ['still', { ...PHONE, reducedMotion: 'reduce' }]]) {
        const { context, page, errors } = await visit('party.html', '2027-01-01', options);
        assert.ok(await wide(page) <= 0, name + ' fits');
        await blowAll(page);
        assert.ok(await page.locator('#party-again').isVisible(), name);
        if (name === 'german') assert.match(await page.locator('#party-said').innerText(), /Alles Gute/);
        await shot(page, 'party-' + name);
        assert.deepEqual(errors, [], name);
        await context.close();
      }
    })(),
  ]);
  await browser.close();
  console.log('Pip’s birthday party: the day, the candles, the cake and six sizes and languages are fine.');
})().catch((error) => { console.error(error); process.exit(1); });
