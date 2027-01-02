// malign.me's front page (people.html), looked at for real: the author, the muses, and Pip's passport beside the pilot's own.
// Run: node scripts/check-people.cjs [folder for pictures]
// It needs Playwright with Chromium. Nothing goes to the network: every other address is refused.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

const root = path.join(__dirname, '..', 'crossroads'), pictures = process.argv[2];
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' };
const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self'; style-src-attr 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const today = new Date().toISOString().slice(0, 10);
const passport = (/** @type {string} */ age) => ({ 'pip.age': age, 'pip.passport': JSON.stringify({ pilots: [{ passport: { v: 1, lang: 'en', age, animal: 4, element: 'water', name: [4, 7], look: 'night', stamps: ['builder'] }, salt: 'a'.repeat(32), lock: 'b'.repeat(64) }], flying: 0 }) });
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };

(async () => {
  const browser = await chromium.launch();
  /** @param {string} name @param {object} options @param {Record<string, string>} kept @param {(page: import('playwright').Page) => Promise<void>} look */
  const visit = async (name, options, kept, look) => {
    const context = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'reduce', ...options }), page = await context.newPage(), errors = [];
    await context.addInitScript((all) => { for (const [k, v] of Object.entries(all)) localStorage.setItem(k, v); }, { 'pip.trip.day': today, ...kept });
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url()), file = path.join(root, url.pathname.replace('/makers/', '/'));
      if (url.hostname !== 'malign.me' || !fs.existsSync(file)) return route.abort();
      return route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file).slice(1)] || 'text/plain', headers: { 'Content-Security-Policy': CSP } });
    });
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (line) => { if (/Content Security/.test(line.text())) errors.push(line.text()); });
    await page.goto('https://malign.me/makers/people.html');
    await page.locator('#profiles .pass-booklet').first().waitFor();
    await look(page);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ': nothing sticks out');
    assert.equal(await page.locator('.h-card').count(), 8);
    assert.deepEqual(errors, [], name);
    if (pictures) await page.screenshot({ path: path.join(pictures, name + '.png'), fullPage: true });
    await context.close();
  };
  const way = (/** @type {import('playwright').Page} */ page) => page.locator('#profile-way').innerText();
  await visit('people-phone-new', phone, {}, async (page) => {
    assert.equal(await way(page), 'Make a passport');
    assert.equal(await page.locator('#profile-note').isVisible(), false);
  });
  await visit('people-phone-child', phone, passport('kids'), async (page) => {
    assert.match(await page.locator('#profiles').innerText(), /Starry Squirrel\s+Dragon/);
    assert.doesNotMatch(await page.locator('#profiles').innerText(), /water/i, 'the element would tell the birth year');
    assert.equal(await way(page), 'Open my passport');
    assert.equal(await page.locator('.h-board').isVisible(), false, 'a child hears nothing of the board');
  });
  await visit('people-computer-adult', { viewport: { width: 1280, height: 900 } }, passport('adults'), async (page) => assert.ok(await page.locator('.h-board').isVisible(), 'a grown-up hears of the board'));
  await visit('people-computer-day', { viewport: { width: 1280, height: 900 } }, { ...passport('adults'), 'pip.theme': 'cream' }, async () => {});
  for (const locale of ['de', 'fi', 'ar']) await visit('people-small-' + locale, { viewport: { width: 320, height: 568 }, locale }, passport('adults'), async (page) => {
    await page.waitForFunction(() => document.documentElement.lang !== 'en');
    await page.waitForTimeout(300);
    assert.deepEqual(await page.evaluate(() => [.../** @type {any} */ (globalThis).pipWordsMissing || []].filter((word) => word !== 'Raven')), [], locale); // the menu's own heading is a name
  });
  await browser.close();
  console.log('ok');
})().catch((error) => { console.error(error); process.exit(1); });
