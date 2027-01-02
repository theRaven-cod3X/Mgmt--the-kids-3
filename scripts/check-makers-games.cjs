// The small games of the music and the makers' pages, played for real: who left this light, the hearts, bedtime, the pilot's own melody.
// Run: node scripts/check-makers-games.cjs [folder for pictures]
// It needs Playwright with Chromium. Nothing goes to the network: every other address is refused.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

const root = path.join(__dirname, '..', 'crossroads'), pictures = process.argv[2];
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', avif: 'image/avif', jpg: 'image/jpeg' };
const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self'; style-src-attr 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const PASSPORT = { v: 1, lang: 'en', age: 'kids', animal: 4, element: 'water', name: [4, 7], look: 'night', stamps: ['builder'] };

(async () => {
  const browser = await chromium.launch();
  const { pbkdf2Sync } = require('node:crypto'), salt = 'a'.repeat(32), lock = pbkdf2Sync('1234', Buffer.from(salt, 'hex'), 100000, 32, 'sha256').toString('hex');
  const visit = async (address, options = {}, kept = {}) => {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, ...options }), page = await context.newPage(), errors = [];
    await context.addInitScript((all) => {
      if (!localStorage.getItem('pip.age')) for (const [k, v] of Object.entries(all)) localStorage.setItem(k, v);
      // Every note that would sound is written down.
      const start = OscillatorNode.prototype.start;
      Object.assign(window, { notes: [] });
      OscillatorNode.prototype.start = function (...when) { /** @type {any} */ (window).notes.push(Math.round(this.frequency.value)); return start.apply(this, when); };
    }, { 'pip.age': 'kids', ...kept });
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url()), file = path.join(root, url.pathname === '/' ? 'index.html' : url.pathname.replace('/makers/', '/'));
      if (!/^malign\.(io|me)$/.test(url.hostname) || !fs.existsSync(file)) return route.abort();
      return route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file).slice(1)] || 'text/plain', headers: { 'Content-Security-Policy': CSP } });
    });
    page.on('pageerror', (error) => { if (!/ViewTransition/.test(error.message)) errors.push(error.message); });
    page.on('console', (line) => { if (/Content Security/.test(line.text())) errors.push(line.text()); });
    await page.goto(address);
    return { page, async done() { assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${address}: nothing sticks out`); assert.deepEqual(errors, []); await context.close(); } };
  };
  const shot = async (page, name, part) => { if (pictures) { await page.waitForTimeout(700); await (part ? page.locator(part) : page).screenshot({ path: path.join(pictures, name + '.png') }); } };
  const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, small = { viewport: { width: 320, height: 568 }, reducedMotion: 'reduce' };
  const passport = { 'pip.passport': JSON.stringify({ pilots: [{ passport: PASSPORT, salt, lock }], flying: 0 }) };

  await Promise.all(Object.entries({ desktop: {}, phone, small }).map(async ([name, options]) => {
    { // who left this light?
      const { page, done } = await visit('https://malign.me/makers/muses.html', options), game = page.locator('#light');
      await game.waitFor();
      const dark = () => game.locator('rect.dark').count(), before = await dark();
      await game.getByRole('button', { name: 'More light' }).click();
      assert.ok(await dark() < before, 'more light');
      await game.getByRole('button', { name: 'Give me a clue' }).click();
      const clue = await game.locator('.h-clue').innerText();
      const who = await page.locator('.h-grid .h-card').evaluateAll((all, text) => { const one = all.find((card) => card.querySelector('small')?.textContent === text); return { name: one?.querySelector('b')?.textContent, href: /** @type {HTMLAnchorElement} */ (one).href }; }, clue);
      assert.equal(await game.locator('.h-names button').count(), 4);
      const wrong = game.locator('.h-names button').filter({ hasNotText: who.name }).first();
      await wrong.click();
      assert.match(await game.locator('.h-said').innerText(), /Not this one/);
      await shot(page, `light-${name}`, '#light');
      await game.locator('.h-names button', { hasText: who.name }).click();
      assert.equal(await dark(), 0);
      assert.equal(await game.locator('a.go').getAttribute('href'), who.href);
      await shot(page, `light-${name}-found`, '#light');
      await game.getByRole('button', { name: 'Another light' }).click();
      assert.ok(await dark() > 0);
      await done();
    }
    { // the hearts
      const { page, done } = await visit('https://malign.io/heroes.html', options, passport), game = page.locator('#post'), count = await page.locator('.h-count').innerText();
      await game.waitFor();
      const stops = game.locator('.h-stop');
      assert.equal(await stops.count(), 7);
      for (let i = 0; i < 7; i++) { await stops.nth(i).click(); if (i === 2) await shot(page, `hearts-${name}`, '#post'); }
      assert.match(await game.locator('.h-said').innerText(), /real hearts are still on their way/);
      assert.equal(await page.locator('.h-count').innerText(), count, 'the real count never changes');
      assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('pip.passport') || '').pilots[0].passport.stamps.includes('heroes')));
      await game.getByRole('button', { name: 'Start again' }).click();
      assert.equal(await game.locator('.h-stop[aria-pressed=true]').count(), 0);
      await done();
    }
    { // bedtime ends by itself
      const { page, done } = await visit('https://malign.io/music.html', options);
      await page.clock.install();
      await page.locator('#bedtime').scrollIntoViewIfNeeded();
      await shot(page, `bedtime-${name}-way`);
      await page.locator('#bedtime').click();
      const room = page.locator('.m-bed'), lights = () => room.locator('i.on').count();
      await page.clock.runFor(9000);
      const early = await lights();
      await shot(page, `bedtime-${name}`);
      await page.clock.runFor(200000);
      assert.ok(await room.evaluate((one) => one.classList.contains('rests')));
      assert.ok(await lights() < early);
      const sung = await page.evaluate(() => /** @type {any} */ (window).notes.length);
      await page.clock.runFor(60000);
      assert.equal(await page.evaluate(() => /** @type {any} */ (window).notes.length), sung, 'nothing sounds after the end');
      assert.equal(await room.count(), 1, 'and no bright page comes back');
      await shot(page, `bedtime-${name}-rests`);
      await page.keyboard.press('Escape');
      await room.waitFor({ state: 'detached' });
      await done();
    }
    { // the melody: drawn in the passport, sung at the lift-off
      const { page, done } = await visit('https://malign.me/makers/passport.html', options, passport);
      await page.locator('input.pin').fill('1234');
      await page.getByRole('button', { name: 'Open my passport' }).click();
      await page.locator('.pp-tabs [data-page="mine"]').click();
      const board = page.locator('.pp-tune');
      await board.waitFor();
      for (const cell of ['1 · 1', '2 · 3', '3 · 5', '9 · 2']) await board.getByRole('button', { name: cell, exact: true }).click();
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pip.passport') || '').pilots[0].passport.tune), '1350000020000000');
      await board.scrollIntoViewIfNeeded();
      await shot(page, `melody-${name}`);
      const before = await page.evaluate(() => /** @type {any} */ (window).notes.length);
      await page.getByRole('button', { name: 'Play', exact: true }).click();
      await page.waitForTimeout(1000);
      await page.getByRole('button', { name: 'Stop', exact: true }).click();
      assert.equal(await page.evaluate((n) => /** @type {any} */ (window).notes.length - n, before), 3);
      await done();
    }
  }));
  { // Mars: the pilot's own tap starts the flight and the melody, and a skipped flight stops it
    const kept = { 'pip.passport': passport['pip.passport'].replace('"stamps"', '"tune":"1111111111111111","stamps"') };
    const { page, done } = await visit('https://malign.io/', {}, kept), notes = () => page.evaluate(() => /** @type {any} */ (window).notes.length);
    await page.locator('#welcome-fly').waitFor();
    assert.equal(await notes(), 0, 'nothing sounds before the tap');
    await page.locator('#welcome-fly').click();
    await page.waitForTimeout(1300);
    const sung = await notes();
    assert.ok(sung >= 3 && sung <= 6, `notes: ${sung}`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
    assert.ok(await notes() <= sung + 1, 'Escape stops it');
    await done();
  }
  await browser.close();
  console.log('The light, the hearts, bedtime and the melody play as they should.');
})().catch((error) => { console.error(error); process.exit(1); });
