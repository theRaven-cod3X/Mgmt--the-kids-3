// Three places after the landing, and the map that lights up: malign.io is served from this folder under its own address.
// Run: node scripts/check-places.cjs [folder for pictures]
// It needs Playwright with Chromium. Nothing goes to the network: every other address is refused.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

const root = path.join(__dirname, '..', 'crossroads'), pictures = process.argv[2];
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', avif: 'image/avif', jpg: 'image/jpeg' };
// As the server sends it (deploy/vps-setup.sh): the picture must be made without blob: images.
const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self'; style-src-attr 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const PASSPORT = { v: 1, lang: 'en', age: 'kids', animal: 4, element: 'water', name: [4, 7], look: 'night', cover: 'purple', mark: 'ffff000000000000', met: [4], stamps: ['builder', 'animal', 'pilot'] };
const pilot = (/** @type {object} */ over, /** @type {string} */ salt) => ({ passport: { ...PASSPORT, ...over }, salt: salt.repeat(32), lock: 'b'.repeat(64) });

(async () => {
  const browser = await chromium.launch();
  /** Land on Earth on a device of its own. */
  const land = async (kept, options = {}, hour = 14) => {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, timezoneId: 'UTC', ...options }), page = await context.newPage(), errors = [], asked = [];
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url()), file = path.join(root, url.pathname === '/' ? 'index.html' : url.pathname);
      asked.push(url.href);
      if (url.hostname !== 'malign.io') return route.abort();
      if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file).slice(1)] || 'text/plain', headers: { 'Content-Security-Policy': CSP } });
    });
    page.on('pageerror', (error) => { if (!/ViewTransition/.test(error.message)) errors.push(error.message); }); // a page change cut short by the next one
    page.on('console', (line) => { if (/Content Security/.test(line.text())) errors.push(line.text()); });
    await page.clock.install({ time: new Date(Date.UTC(2026, 11, 31, hour)) });
    await page.goto('https://malign.io/heroes.html');
    await page.evaluate((all) => { localStorage.clear(); for (const [k, v] of Object.entries(all)) localStorage.setItem(k, v); }, kept);
    await page.goto('https://malign.io/#kids');
    await page.locator('#paths [data-key=kids]').click();
    const quiz = page.locator('#skip-check'), skip = page.locator('#skip');
    await quiz.or(skip).first().waitFor();
    if (await quiz.isVisible()) await quiz.click();
    if (!await page.locator('#arcade').isVisible()) await skip.click({ timeout: 2000 }).catch(() => {}); // with less motion the flight is open already
    await page.clock.runFor(500);
    if (await page.locator('#open-stop').isVisible()) await page.locator('#open-stop').click();
    for (let i = 0; i < 6 && !await page.locator('#tour-end').isVisible(); i++) { if (await page.locator('#home-skip').isVisible()) await page.locator('#home-skip').click(); await page.clock.runFor(300); }
    return { context, page, errors, asked };
  };
  const shot = async (page, name) => { if (pictures) { await page.clock.runFor(4000); await page.screenshot({ path: path.join(pictures, name + '.png') }); } };

  { // a pilot with a passport: choose three places, play in two, and find them lit on the map
    const { context, page, errors } = await land({ 'pip.age': 'kids', 'pip.passport': JSON.stringify({ pilots: [pilot({}, 'a')], flying: 0 }) }, { viewport: { width: 390, height: 844 } });
    const tiles = page.locator('.tour-tile'), go = page.locator('.tour-choose .go'), screens = () => page.locator('.tour-screen').evaluateAll((all) => all.map((one) => one.id));
    assert.deepEqual(await screens(), ['tour-choose', 'tour-end'], 'nothing else comes one after another');
    await page.locator('#onward').click();
    assert.equal(await go.isDisabled(), true);
    for (const n of [3, 0, 9]) await tiles.nth(n).click();
    await tiles.nth(5).click();
    assert.equal(await page.locator('.tour-tile[aria-pressed=true]').count(), 3, 'a fourth place waits');
    await tiles.nth(9).click();
    await tiles.nth(5).click();
    await shot(page, 'choose');
    await go.click();
    assert.deepEqual(await screens(), ['tour-family', 'tour-life', 'tour-journey', 'tour-end'], 'in the order they were chosen');
    assert.equal(await page.locator('#tour-family .tour-down').textContent(), 'Game of Life');
    await page.locator('#tour-family .tour-toy button').first().click();
    await page.locator('#tour-life canvas').first().click();
    assert.equal(await page.locator('.tour-count span').textContent(), '2/3');
    // another place is still one tap away
    await page.locator('#tour-end .tour-index button', { hasText: 'Music' }).click();
    assert.deepEqual(await screens(), ['tour-family', 'tour-life', 'tour-journey', 'tour-music', 'tour-end']);
    const way = await page.locator('#tour-end a', { hasText: 'Pip’s map' }).first().getAttribute('href');
    assert.equal(way, 'map.html#view-kids');
    const before = await page.evaluate(() => JSON.stringify(localStorage));
    await page.goto('https://malign.io/' + way);
    await page.locator('#m-play').waitFor();
    assert.deepEqual(await page.locator('.m-island.lit li.lit b').allTextContents(), ['Pip’s garden', 'Balanced Family']);
    assert.equal(await page.locator('.m-tally').textContent(), '2/10');
    await shot(page, 'map');
    await page.goto('https://malign.io/map.html');
    assert.equal(await page.locator('.m-island.lit').getAttribute('id'), 'kids', 'the map opens where its pilot lives');
    await page.locator('.m-pick [href="#everyone"]').click();
    await page.locator('#everyone.m-island.lit').waitFor();
    assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), before, 'the map keeps nothing');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    await context.close();
  }
  { // without a passport, small, with less motion and with the keyboard: Pip chooses, and the map offers a passport
    const { context, page, errors } = await land({ 'pip.age': 'teens' }, { viewport: { width: 320, height: 568 }, reducedMotion: 'reduce' });
    await page.locator('.tour-choose').getByRole('button', { name: 'Let Pip choose' }).press('Enter');
    assert.equal(await page.locator('.tour-tile[aria-pressed=true]').count(), 3);
    await page.locator('.tour-choose .go').press('Enter');
    assert.equal(await page.locator('.tour-screen').count(), 4);
    assert.ok(await page.evaluate(() => /^tour-.*-title$/.test(document.activeElement?.id || '')), 'the reader is at the first place');
    await page.goto('https://malign.io/map.html');
    assert.equal(await page.locator('.m-island.lit li.lit').count(), 0);
    assert.equal(await page.locator('#m-pass a').isVisible(), true);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await shot(page, 'map-small');
    assert.deepEqual(errors, []);
    await context.close();
  }
  { // the birthday cake wakes up with the keyboard too
    const { context, page, errors } = await land({ 'pip.age': 'kids' });
    await page.goto('https://malign.io/party.html');
    const cake = page.getByRole('button', { name: 'Tap the cake and its squares wake up.' }), lit = () => cake.locator('rect.on').evaluateAll((all) => all.map((one) => one.getAttribute('x') + one.getAttribute('y')).join());
    await cake.focus();
    const was = await lit();
    for (let i = 0; i < 5; i++) await page.keyboard.press('Enter');
    assert.notEqual(await lit(), was);
    assert.deepEqual(errors, []);
    await context.close();
  }
  await browser.close();
  console.log('Three places and the lit map work.');
})().catch((error) => { console.error(error); process.exit(1); });
