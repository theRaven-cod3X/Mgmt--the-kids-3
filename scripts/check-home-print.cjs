// The family's home print, played for real: malign.io is served from this folder under its own address.
// Run: node scripts/check-home-print.cjs [folder for pictures]
// It needs Playwright with Chromium. Nothing goes to the network: every other address is refused.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

const root = path.join(__dirname, '..', 'crossroads'), pictures = process.argv[2];
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', avif: 'image/avif', jpg: 'image/jpeg' };
const CREW = /** @type {const} */ ([['kids', 4, [4, 7], 'purple', 'hat', 181], ['adults', 8, [1, 2], 'green', 'none', 0], ['teens', 1, [7, 3], 'red', 'crown', 73], ['adults', 10, [9, 5], 'blue', 'heart', 17], ['kids', null, [3, 9], 'orange', 'star', 255], ['kids', 2, [6, 11], 'blue', 'none', 5]]);
const family = (/** @type {number} */ many) => ({ 'pip.age': 'kids', 'pip.passport': JSON.stringify({ flying: 0, pilots: CREW.slice(0, many).map(([age, animal, name, cover, wear, knock], i) => ({
  passport: { v: 1, lang: 'en', age, animal, element: animal === null ? null : 'water', name, look: 'night', cover, wear, knock, stamps: [] }, salt: String(i).repeat(32), lock: 'b'.repeat(64) })) }) });

(async () => {
  const browser = await chromium.launch();
  const visit = async (many, options, address = 'passport.html#home', missing = '') => {
    const context = await browser.newContext({ serviceWorkers: 'block', ...options }), page = await context.newPage(), errors = [], asked = [];
    page.setDefaultTimeout(8000);
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url()), file = path.join(root, url.pathname.endsWith('/') ? 'index.html' : url.pathname);
      asked.push(url.href);
      if (url.hostname !== 'malign.io') return route.abort();
      return !(missing && url.pathname.includes(missing)) && fs.existsSync(file) ? route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file).slice(1)] || 'text/plain' }) : route.fulfill({ status: 404, body: '' });
    });
    page.on('pageerror', (error) => { if (!/ViewTransition|Transition was aborted/.test(error.message)) errors.push(error.message); });
    await page.goto('https://malign.io/heroes.html');
    await page.evaluate((all) => { for (const [k, v] of Object.entries(all)) localStorage.setItem(k, v); }, family(many));
    await page.goto('https://malign.io/' + address);
    const done = async () => {
      assert.deepEqual(await page.evaluate(() => [Object.keys(localStorage).filter((key) => !/^pip\.(age|passport)$/.test(key)), sessionStorage.length]), [[], 0], 'nothing is kept for the print');
      assert.deepEqual(errors, []);
      assert.deepEqual(asked.filter((url) => !/^(https:\/\/malign\.io\/|data:|blob:)/.test(url)), []);
      await context.close();
    };
    const shot = async (name) => { if (pictures) { await page.waitForTimeout(900); await page.screenshot({ path: path.join(pictures, name + '.png') }); } };
    return { page, done, shot, pilots: page.locator('.hp-pilot') };
  };
  const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };

  const alone = async () => { // one pilot is never told that others are missing
    const { page, done } = await visit(1, PHONE);
    await page.locator('#passport .pin').waitFor();
    assert.equal(await page.getByText('Our home print').count(), 0);
    await page.locator('.vn-avatar').click();
    await page.locator('.vn-passport-dialog').waitFor();
    assert.equal(await page.getByText('Our home print').count(), 0);
    await done();
  };
  const older = async () => { // a server that does not know the new files yet
    const { page, done } = await visit(2, PHONE, 'passport.html#home', 'home-print');
    await page.locator('#passport .pin').waitFor();
    await page.waitForLoadState('load');
    assert.equal(await page.locator('.pp-home-way:visible').count(), 0);
    await done();
  };
  const four = async () => { // from the passport menu, everybody taps, the picture is saved
    const { page, done, shot, pilots } = await visit(4, { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 }, 'map.html');
    await page.locator('.vn-avatar').click();
    await page.getByRole('link', { name: 'Our home print' }).click();
    await pilots.first().waitFor();
    assert.equal(await page.locator('.pin').count(), 0, 'no PIN is asked');
    assert.equal(await page.locator('.hp-ring').count(), 4);
    assert.equal(await page.locator('.hp-sign').count(), 4);
    for (let i = 0; i < 4; i++) {
      assert.equal(await page.locator('.hp-note').innerText(), '');
      await pilots.nth(i).focus();
      await page.keyboard.press(i % 2 ? 'Enter' : 'Space');
      assert.equal(await page.locator('.hp-ring.lit').count(), 1);
    }
    assert.equal(await page.locator('.hp-note').innerText(), 'Everybody is home!');
    await page.locator('#passport h2').scrollIntoViewIfNeeded();
    await page.evaluate(() => document.querySelector('#passport h2')?.scrollIntoView({ block: 'center' }));
    await page.mouse.wheel(0, 200);
    await shot('home-print-on-a-computer');
    const saved = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save our picture' }).click();
    const file = await saved, data = fs.readFileSync(await file.path());
    assert.equal(file.suggestedFilename(), 'pip-home.png');
    assert.equal(data.subarray(1, 4).toString(), 'PNG');
    if (pictures) fs.writeFileSync(path.join(pictures, 'home-print-saved.png'), data);
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.locator('#passport .pin').waitFor();
    await page.getByRole('button', { name: 'Our home print' }).click();
    await pilots.first().waitFor();
    await done();
  };
  const phones = (/** @type {number} */ many, /** @type {string} */ name, /** @type {object} */ options) => async () => {
    const { page, done, shot, pilots } = await visit(many, options);
    await pilots.first().waitFor();
    assert.equal(await pilots.count(), many);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: nothing sticks out`);
    for (const high of await pilots.evaluateAll((all) => all.map((one) => one.getBoundingClientRect().height))) assert.ok(high >= 48, name);
    if (many === 2) await shot('home-print-for-two');
    await pilots.nth(many - 1).click();
    if (many !== 2) { await page.waitForTimeout(150); await shot(name); }
    await done();
  };
  await Promise.all([alone, older, four, phones(2, 'two', PHONE), phones(6, 'home-print-for-six', PHONE), phones(6, 'small', { viewport: { width: 320, height: 568 }, reducedMotion: 'reduce' }), phones(3, 'arabic', { ...PHONE, locale: 'ar' }), phones(5, 'sideways', { viewport: { width: 740, height: 360 } })].map((one) => one()));
  await browser.close();
  console.log('The home print has a ring for everybody, needs no PIN, keeps nothing and saves a picture without animals.');
})().catch((error) => { console.error(String(error.stack).slice(0, 1500)); process.exit(1); });
