// The author's letter that wakes up (raven/*/author.html), read for real: three squares open every next part, one button opens them
// all, a link still leads to its chapter, and the thank-you card at the end is only a picture.
// Run: node scripts/check-letter.cjs [folder for pictures]
// It needs Playwright with Chromium. Nothing goes to the network: every other address is refused.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

const root = path.join(__dirname, '..', 'raven'), folder = process.argv[2];
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', png: 'image/png' };
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const CHAPTERS = ['letter', 'listen', 'dedications', 'last-line'];

(async () => {
  const browser = await chromium.launch();
  const visit = async (edition, hash, options = {}) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...options }), page = await context.newPage(), errors = [];
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url()), name = path.basename(url.pathname);
      const file = [path.join(root, edition, name), path.join(root, 'common', name)].find((one) => fs.existsSync(one));
      if (url.hostname !== 'raven.test' || !file) return route.abort();
      return route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file).slice(1)] || 'text/plain', headers: { 'Content-Security-Policy': CSP } });
    });
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (line) => { if (/Content Security/.test(line.text())) errors.push(line.text()); });
    await page.goto('https://raven.test/author.html' + hash);
    const open = () => page.evaluate((all) => all.filter((id) => document.getElementById(id)?.checkVisibility()), CHAPTERS);
    const done = async () => { assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing sticks out'); assert.deepEqual(errors, []); await context.close(); };
    return { page, open, done };
  };
  const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
  await Promise.all([
    ...[['garden', 'phone', phone], ['crossroads', 'desktop', {}], ['seniors', 'small', { viewport: { width: 320, height: 568 }, reducedMotion: 'reduce' }]].map(async ([edition, name, options]) => {
      const { page, open, done } = await visit(edition, '', options), squares = page.locator('.waker-line button');
      for (let part = 0; part < 4; part++) {
        await page.locator('#' + CHAPTERS[part]).waitFor();
        assert.deepEqual(await open(), [CHAPTERS[part]]);
        assert.equal(await page.locator('.bookmark a.asleep').count(), 3 - part);
        if (part === 3) break;
        await page.locator('.bookmark a').nth(part + 1).click(); // a sleeping part shows the way to its squares
        assert.deepEqual(await open(), [CHAPTERS[part]]);
        assert.equal(await page.locator('.to-next').isVisible(), false);
        await squares.nth(0).click();
        await squares.nth(2).press('Enter');
        if (part === 0 && folder) { await page.waitForTimeout(300); await page.screenshot({ path: path.join(folder, `letter-${name}.png`) }); }
        await squares.nth(1).click();
      }
      assert.equal(await page.locator('.waker').isVisible(), false);
      const cards = page.locator('.thanks-row button');
      assert.equal(await cards.count(), 4);
      await cards.nth(3).click();
      assert.equal(await page.locator('.thanks-card p').innerText(), 'Thank you for leaving a light on.');
      if (folder) { await page.locator('.thanks').screenshot({ path: path.join(folder, `thanks-${name}.png`) }); }
      const [file] = await Promise.all([page.waitForEvent('download'), page.locator('.thanks-save').click()]);
      assert.equal(file.suggestedFilename(), 'thank-you.png');
      if (folder) await file.saveAs(path.join(folder, 'thank-you.png'));
      await page.goBack(); // an open part stays open on this visit
      await page.locator('#dedications').waitFor();
      assert.equal(await page.locator('.to-next').isVisible(), true);
      await done();
    }),
    (async () => { // all at once
      const { page, open, done } = await visit('adults', '');
      for (const n of [0, 1, 2]) await page.locator('.waker-line button').nth(n).click(); // the next part is on its way, and then it is the whole letter
      await page.locator('.waker-all').click();
      assert.equal(await page.locator('.bookmark a.asleep').count(), 0);
      await page.waitForTimeout(900);
      assert.deepEqual(await open(), ['letter'], 'nobody is thrown to the last line');
      await page.locator('.bookmark a').nth(2).click();
      await page.locator('#dedications').waitFor();
      assert.deepEqual(await open(), ['dedications']);
      await done();
    })(),
    (async () => { // a link to a chapter
      const { page, open, done } = await visit('workshop', '#dedications', phone);
      assert.deepEqual(await open(), ['dedications']);
      assert.equal(await page.locator('.bookmark a.asleep').count(), 1);
      await done();
    })(),
    (async () => { // without a script the whole letter is there, and nothing is asleep
      const { page, open, done } = await visit('ideas', '', { javaScriptEnabled: false });
      assert.equal(await page.locator('.prose p').count() > 6, true);
      assert.equal(await page.locator('.waker, .thanks').count(), 0);
      void open;
      await done();
    })(),
  ]);
  await browser.close();
  console.log('The letter wakes up part by part, opens whole on request, and ends with a thank-you card.');
})().catch((error) => { console.error(error); process.exit(1); });
