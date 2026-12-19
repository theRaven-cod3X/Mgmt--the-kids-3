// Optional local browser check. Run with node scripts/check-workshop-zoom.cjs and Playwright + Chromium.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');

async function swipe(page, box) {
  // A real scroll gesture must leave every cell and the generation untouched.
  const touch = await page.context().newCDPSession(page);
  const x = box.x + box.width / 2, y = box.y + box.height * .8;
  const move = (type, offset) => touch.send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: y - offset }],
  });
  await move('touchStart', 0);
  for (let i = 1; i <= 8; i++) await move('touchMove', i * 12);
  await move('touchEnd', 96);
  await touch.detach();
}

async function check(browser, width, height) {
  const mobile = width < 800;
  const page = await browser.newPage({
    viewport: { width, height }, hasTouch: mobile, isMobile: mobile, reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', message => { if (/content security policy/i.test(message.text())) errors.push(message.text()); });
  await page.route('**/*', route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin === 'https://malign.tech' && req.method() === 'GET' && /^\/(?:[\w.-]+\.(?:css|js|woff2|svg))?$/.test(url.pathname)) {
      const dir = url.pathname.startsWith('/arcade') ? 'public' : 'playground';
      const file = join(__dirname, '..', dir, url.pathname.slice(1) || 'teens.html');
      if (existsSync(file)) return route.fulfill({ path: file, headers: {
        'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'",
      } });
    }
    errors.push('Unexpected request: ' + url.pathname);
    return route.abort();
  });
  await page.goto('https://malign.tech/');
  await page.evaluate(() => document.fonts.ready);
  const board = page.getByRole('grid'), zoom = page.getByRole('button', { name: 'Zoom in' });
  const state = () => page.evaluate(() => [
    document.querySelector('#generation').textContent,
    ...Array.from(document.querySelectorAll('#board .on'), b => b.dataset.i),
  ]);
  const activate = locator => mobile ? locator.tap() : locator.press('Enter');
  const fit = await board.boundingBox();
  const hud = await page.locator('.vn-hud').boundingBox();
  for (const id of ['play', 'step', 'zoom', 'speed', 'clear']) {
    const rect = await page.locator('#' + id).boundingBox();
    assert.ok(rect.width >= 44 && rect.height >= 44 && rect.y + rect.height <= hud.y, id + ' at ' + width);
  }
  const start = await state();
  await activate(zoom);
  const all = page.getByRole('button', { name: 'Fit all' });
  assert.equal(await all.isVisible(), true);
  assert.deepEqual(await board.boundingBox(), fit);
  assert.equal(await board.getByRole('gridcell').count(), 256);
  assert.equal(await board.locator('.square').evaluateAll(cells => cells.every(c => c.offsetWidth >= 44 && c.offsetHeight >= 44)), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.equal(await page.locator('#board .square:focus').getAttribute('data-i'), '119');
  assert.deepEqual(await state(), start);

  const firstY = Number(await page.locator('#board-window').getAttribute('y'));
  // Chromium consumes the next tap to stop an inertial swipe until scrollend.
  await board.evaluate(b => b.addEventListener('scrollend', () => { window.panEnded = true; }, { once: true }));
  if (mobile) await swipe(page, fit);
  else {
    await board.hover();
    await page.mouse.wheel(0, 100);
  }
  await page.waitForFunction(y => window.panEnded && Number(document.querySelector('#board-window').getAttribute('y')) > y, firstY);
  assert.deepEqual(await state(), start);
  await activate(all);
  assert.deepEqual(await state(), start);
  assert.equal(await board.evaluate(b => b.scrollWidth === b.clientWidth && b.scrollHeight === b.clientHeight), true);

  await activate(zoom);
  const square = page.locator('#board [data-i="119"]');
  await activate(square);
  assert.equal((await state()).length, start.length + 1);
  // Walk around both edges with the original roving keyboard cursor.
  for (const key of ['ArrowLeft', 'ArrowUp']) for (let i = 0; i < 8; i++) await page.keyboard.press(key);
  const last = page.locator('#board .square:focus');
  assert.equal(await last.getAttribute('data-i'), '255');
  const cell = await last.boundingBox(), frame = await board.boundingBox();
  assert.ok(cell.x >= frame.x && cell.x + cell.width <= frame.x + frame.width);
  assert.ok(cell.y >= frame.y && cell.y + cell.height <= Math.min(hud.y, frame.y + frame.height));
  await page.keyboard.press('Space');
  await page.keyboard.press('Escape');
  assert.equal(await zoom.isVisible(), true);
  assert.equal(await last.getAttribute('aria-pressed'), 'true');
  await activate(zoom);
  assert.equal(await last.getAttribute('data-i'), '255');
  await activate(page.locator('#patterns summary'));
  await activate(page.locator('.shape').filter({ hasText: 'Glider' }));
  assert.deepEqual(await state(), start);
  assert.equal(await last.getAttribute('data-i'), '119');
  await activate(page.locator('#step'));
  await activate(all);
  assert.equal((await state())[0], '1');
  assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]), [0, 0, '']);
  assert.deepEqual(errors, []);
  await page.close();
  console.log('Workshop zoom, pan, editing and keyboard passed at ' + width + '×' + height);
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  try {
    for (const [width, height] of [[320,568], [568,320], [390,844], [1280,800]]) await check(browser, width, height);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
