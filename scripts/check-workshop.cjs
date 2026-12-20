// Optional QA: node scripts/check-workshop.cjs with Playwright and Chromium. Local files only.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');

async function check(browser, width, height) {
  const phone = width < 860, errors = [];
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: phone, isMobile: phone,
    locale: 'en', reducedMotion: 'reduce', serviceWorkers: 'block' });
  page.setDefaultTimeout(5000);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin === 'https://malign.tech' && request.method() === 'GET' && /^\/(?:[\w.-]+\.(?:html|css|js|woff2|svg))?$/.test(url.pathname)) {
      const file = join(__dirname, '..', 'playground', url.pathname.slice(1) || 'teens.html');
      if (existsSync(file)) return route.fulfill({ path: file });
    }
    errors.push('Unexpected request to ' + url.origin + url.pathname);
    return route.abort();
  });
  await page.goto('https://malign.tech/');
  const frame = page.locator('#board-window'), zoom = page.locator('#board-zoom');
  const map = page.locator('#board-map');
  const squares = page.getByRole('gridcell');
  const state = () => page.evaluate(() => [document.querySelector('#generation').textContent,
    ...Array.from(document.querySelectorAll('.square.on'), cell => cell.dataset.i)]);
  const fits = () => frame.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight);
  const scroll = () => frame.evaluate(el => [el.scrollLeft, el.scrollTop]);
  // The marker follows the viewport, including after a keyboard jump or a touch pan.
  const markerMatches = () => page.waitForFunction(() => {
    const el = document.getElementById('board-window'), mark = document.getElementById('board-area').style;
    const near = (value, fraction) => Math.abs(parseFloat(value) / 100 - fraction) < 0.001;
    return near(mark.left, el.scrollLeft / el.scrollWidth) && near(mark.top, el.scrollTop / el.scrollHeight)
      && near(mark.width, el.clientWidth / el.scrollWidth) && near(mark.height, el.clientHeight / el.scrollHeight);
  });
  const visible = cell => cell.evaluate(el => {
    const box = el.closest('#board-window').getBoundingClientRect(), rect = el.getBoundingClientRect();
    return rect.left >= box.left && rect.right <= box.right && rect.top >= box.top && rect.bottom <= box.bottom;
  });
  await page.locator('.shape').filter({ hasText: 'Glider' }).click();
  await page.locator('#step').click();
  const before = await state();
  assert.equal(before[0], '1');
  assert.equal(await squares.count(), 256);
  assert.ok(await fits());
  assert.ok(await map.isHidden());
  await zoom.evaluate(el => el.scrollIntoView());
  if (phone) await zoom.tap(); else await zoom.press('Enter');
  assert.ok(await page.getByRole('button', { name: 'Fit board' }).isVisible());
  assert.ok(await squares.evaluateAll(cells => cells.every(cell => cell.clientWidth >= 44 && cell.clientHeight >= 44)));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.ok((await scroll()).every(n => n > 0), 'first zoom shows the centre');
  assert.ok(await map.isVisible());
  await markerMatches();
  if (phone) {
    // Use real browser touch scrolling. Swiping across cells must not draw on them.
    const cdp = await page.context().newCDPSession(page);
    const box = await frame.boundingBox(), [x, y] = await scroll();
    for (let i = 0; i <= 8; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart',
        touchPoints: [{ x: box.x + box.width / 2 + 40 - 10 * i, y: box.y + box.height / 2 + 40 - 10 * i }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForFunction(([x, y]) => {
      const el = document.querySelector('#board-window');
      return el.scrollLeft > x && el.scrollTop > y;
    }, [x, y]);
  }
  assert.deepEqual(await state(), before);
  await zoom.focus();
  for (const key of ['Tab', 'ArrowLeft', 'ArrowUp']) await page.keyboard.press(key);
  const corner = squares.last();
  assert.ok(await corner.evaluate(cell => cell === document.activeElement));
  assert.ok(await visible(corner), 'keyboard reveals the wrapped corner');
  await markerMatches();
  await page.keyboard.press('Space');
  assert.match(await corner.getAttribute('aria-label'), /Row 16, square 16: alive/);
  const after = await state();
  await zoom.press('Enter');
  assert.ok(await fits());
  assert.ok(await map.isHidden());
  assert.deepEqual(await state(), after);
  await zoom.press('Enter');
  assert.ok(await visible(corner), 'return to the same part of the board');
  if (phone) await corner.tap(); else await corner.click();
  assert.match(await corner.getAttribute('aria-label'), /square 16: empty/);
  assert.deepEqual(await page.context().storageState(), { cookies: [], origins: [] });
  assert.equal(await page.evaluate(() => sessionStorage.length), 0);
  assert.deepEqual(errors, []);
  await page.close();
}

async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  try {
    for (const [width, height] of [[320, 568], [390, 844], [728, 390], [1200, 900]]) await check(browser, width, height);
    console.log('Workshop passed at four sizes, including touch pan and keyboard wrap.');
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
