// Optional QA with Playwright and Chromium. Serve the real page from disk and keep every request local.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');

async function check(page, width, height) {
  await page.setViewportSize({ width, height });
  await page.goto('https://malign.io/roadmap.html');
  const links = page.locator('#map').getByRole('link');
  assert.equal(await links.count(), 12);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no page overflow');
  const sizes = await links.evaluateAll(nodes => nodes.map(link => {
    const target = link.querySelector('circle.station-hit').getBoundingClientRect();
    const art = link.querySelector('.ring').getBoundingClientRect();
    return { size: Math.min(target.width, target.height), centred:
      Math.hypot(target.x + target.width / 2 - art.x - art.width / 2, target.y + target.height / 2 - art.y - art.height / 2) < 0.1 };
  }));
  for (const { size, centred } of sizes) assert.ok(centred && size >= 44, '44px hit circle centred on its animal');
  for (let n = 0; n < 12; n++) {
    const link = links.nth(n), id = String(n + 1).padStart(2, '0');
    assert.match(await link.getAttribute('aria-label'), new RegExp('^' + id + ' .+'));
    const hit = link.locator('circle.station-hit');
    await hit.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.locator('.pip-help-ship').first().waitFor({ state: 'hidden' });
    // Sample all around the outside of the visible mark. Adjacent links and decorations must not steal taps.
    const point = await hit.evaluate(node => {
      const box = node.getBoundingClientRect(), x = box.x + box.width / 2, y = box.y + box.height / 2;
      for (let i = 0; i < 32; i++) {
        const a = i * Math.PI / 16;
        const el = document.elementFromPoint(x + 21.9 * Math.cos(a), y + 21.9 * Math.sin(a));
        if (el?.closest('a') !== node.parentElement) return null;
      }
      return { x: x + 21, y };
    });
    assert.ok(point, 'unobstructed station ' + id + ' at ' + width);
    await page.touchscreen.tap(point.x, point.y);
    await page.waitForURL('**/roadmap.html#stage-' + id);
    assert.equal(new URL(page.url()).hash, '#stage-' + id);
    assert.ok(await page.locator('#stage-' + id + ' details').evaluate(el => el.open));
  }
  await links.first().focus();
  for (let n = 1; n < 12; n++) {
    await page.keyboard.press('Tab');
    assert.ok(await links.nth(n).evaluate(el => el === document.activeElement), 'one tab stop per station');
  }
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await page.waitForURL('**/roadmap.html#stage-11');
  console.log(width + '×' + height + '  12 links, touch and keyboard passed. Minimum ' +
    Math.min(...sizes.map(s => s.size)).toFixed(1) + 'px.');
}

async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  try {
    const page = await browser.newPage({ hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce' });
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === 'https://malign.io' && /^\/[\w.-]+\.(?:html|css|js|woff2|svg)$/.test(url.pathname)) {
        const file = join(__dirname, '..', 'crossroads', url.pathname);
        if (existsSync(file)) return route.fulfill({ path: file });
      }
      return route.abort();
    });
    for (const [w, h] of [[320, 568], [390, 844], [844, 390], [960, 450], [1280, 720], [1440, 1024]]) await check(page, w, h);
    await page.goto('https://malign.io/roadmap.html#zodiac');
    await page.locator('#zodiac .z-card').click();
    assert.match(await page.locator('.z-intro').textContent(), /flight date/);
    await page.locator('.z-random').click();
    assert.match(await page.locator('.z-year').inputValue(), /^\d{4}$/);
    await page.locator('.z-find').click();
    await page.locator('.z-choice').last().click();
    await page.locator('.z-wear').click();
    await page.locator('.z-done').click();
    await page.locator('#zodiac .z-mark').waitFor();
    assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
    await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
    assert.equal(await page.locator('#zodiac .z-mark').count(), 0, 'history clears the shared journey badge');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
