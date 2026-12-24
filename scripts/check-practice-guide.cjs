// Optional Playwright regression for the Practice guide and phone navigation.
// Fresh local browser, in-memory server, fictional adult fixture. No account or network service.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { chromium } = require('playwright');

const settle = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const hasFocus = control => control.evaluate(node => document.activeElement === node);

async function film(page) {
  const button = page.locator('.explainer-play'), scenes = page.locator('.explainer-dot');
  const current = () => page.locator('.explainer-number').innerText();
  await button.evaluate(node => node.scrollIntoView({ block: 'center' }));
  await settle(page);
  assert.equal(await current(), '1 / 8');
  assert.equal(await page.locator('.explainer-sound').getAttribute('aria-pressed'), 'false');
  assert.equal(await scenes.count(), 8);
  const y = (await button.boundingBox()).y;
  for (let i = 0; i < 8; i++) {
    const scene = scenes.nth(i);
    const box = await scene.boundingBox();
    assert.ok(box.width >= 44 && box.height >= 44, 'room to select a scene');
    await scene.press('Enter');
    await settle(page);
    assert.equal(await current(), (i + 1) + ' / 8');
    assert.equal(await scene.getAttribute('aria-current'), 'true');
    assert.ok(Math.abs((await button.boundingBox()).y - y) < 1, 'long captions keep controls in place');
  }
  await button.press('Enter');
  assert.equal(await current(), '1 / 8');
  await button.press('Enter');
  assert.equal(await current(), '2 / 8');
  await page.locator('.explainer-replay').press('Enter');
  assert.equal(await current(), '1 / 8');
}

async function phone(page) {
  const dock = page.locator('#dock .dock-item'), menu = dock.last(), games = dock.nth(2);
  assert.equal(await dock.count(), 5);
  assert.ok(await page.locator('.dock-label').evaluateAll(words => words.every(word => word.scrollWidth <= word.clientWidth + 1)));
  await menu.tap();
  await page.locator('#nav.open').waitFor();
  assert.equal(await menu.getAttribute('aria-expanded'), 'true');
  assert.equal(await page.locator('#nav a[href^="dao.html"]').count(), 0, 'no DAO link for guests');
  await page.keyboard.press('Escape');
  assert.ok(await hasFocus(menu));
  assert.equal(await menu.getAttribute('aria-expanded'), 'false');
  await menu.press('Enter');
  await page.locator('#nav.open .drawer-close').click();
  assert.ok(await hasFocus(menu));

  await games.press('Enter');
  const sheet = page.locator('.games-sheet[open]'), rows = sheet.locator('.gs-row');
  await sheet.waitFor();
  // The Game of Life, How to play, all fourteen games, the flight to Earth and the twelve stations.
  const total = 2 + 14 + 2;
  assert.equal(await rows.count(), total);
  await page.keyboard.press('Tab');
  assert.ok(await hasFocus(sheet.locator('.gs-close')));
  for (const step of [1, -1]) {
    for (let i = step === 1 ? 0 : total - 2; i >= 0 && i < total; i += step) {
      await page.keyboard.press(step === 1 ? 'Tab' : 'Shift+Tab');
      await settle(page);
      assert.ok(await hasFocus(rows.nth(i)));
      assert.ok(await rows.nth(i).evaluate(node => {
        const list = node.closest('.gs-list').getBoundingClientRect(), box = node.getBoundingClientRect();
        const seen = Math.min(list.bottom, box.bottom) - Math.max(list.top, box.top);
        return seen >= Math.min(box.height, list.height) - 2;
      }), 'the heading does not cover the selected row');
    }
  }
  await page.keyboard.press('Escape');
  await sheet.waitFor({ state: 'hidden' });
  assert.ok(await hasFocus(games));
}

async function practice(page) {
  const storage = () => page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
  const before = await storage();
  await page.evaluate(() => { location.hash = '#rules'; });
  await page.locator('.pp-feature[data-game="ai"] button').press('Enter');
  const game = page.locator('dialog.scene-game[open]');
  for (let i = 0; i < 3; i++) {
    await game.locator('.sq-answer').first().click();
    if (i < 2) await game.locator('.sq-next').click();
  }
  await game.locator('.scene-back').click();
  await game.waitFor({ state: 'hidden' });
  const marks = await page.locator('.pp [data-game="ai"] .pp-number').allTextContents();
  assert.equal(marks.length, 2);
  assert.ok(marks[0].includes('✓') && marks[0] === marks[1], 'both copies show the result');
  assert.ok(await storage() === before, 'practice did not save answers');
  assert.equal(await page.locator('.practice-board, #year').count(), 0);
  await page.locator('.view-row a[href="#practice"]').press('Enter');
  const attempt = page.locator('.pp-gate button');
  await attempt.press('Enter');
  await page.locator('#year').waitFor();
  assert.equal(await page.locator('.practice-board').count(), 0);
  await page.locator('.arrow.prev').press('Enter');
  await attempt.waitFor();
  assert.ok(await hasFocus(attempt));
  await attempt.press('Enter');
  await page.locator('#year').fill('1990');
  await page.locator('.arrow.next').press('Enter');
  await page.locator('.practice-board').waitFor();
  assert.equal(await page.locator('.practice-cell').count(), 64);
  assert.ok(await page.locator('.practice-host').evaluate(area => area.contains(document.activeElement)));
  assert.equal(await page.evaluate(() => localStorage.getItem('gol.profiles')), null);
  await page.locator('.brand').click();
  await page.locator('.view-home').waitFor();
  await page.goBack();
  await attempt.waitFor();
  assert.equal(await page.locator('.practice-board, #year').count(), 0, 'leaving the board resets the gate');
}

async function run() {
  const { createServer } = await import('../server/server.js');
  const game = createServer({ dbPath: ':memory:', pipWriter: null, pipChat: null });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP localhost 127.0.0.1, MAP * ~NOTFOUND'],
  });
  try {
    await new Promise((resolve, reject) => game.once('error', reject).listen(0, '127.0.0.1', resolve));
    const base = 'http://localhost:' + game.address().port;
    for (const [width, height, lang] of [[320, 640, 'nl'], [390, 844, 'en'], [360, 690, 'ar'], [1440, 960, 'en']]) {
      const issues = [], small = width < 721;
      const page = await browser.newPage({ serviceWorkers: 'block', reducedMotion: 'reduce', hasTouch: small,
        locale: lang, colorScheme: lang === 'ar' ? 'dark' : 'light', viewport: { width, height } });
      page.setDefaultTimeout(12000);
      page.on('pageerror', error => issues.push(error.name));
      await page.route('**/*', route => {
        const req = route.request(), url = new URL(req.url());
        if (url.origin === base && !url.pathname.startsWith('/api/') && req.method() === 'GET') return route.continue();
        issues.push('Unexpected request');
        return route.abort();
      });
      await page.addInitScript(language => {
        localStorage.setItem('gol.lang', JSON.stringify(language));
        localStorage.setItem('gol.toured', '1'); localStorage.setItem('gol.introduced', '["games","gallery","leaderboard","friends","stations"]');
        localStorage.setItem('gol.credits', 'true');
      }, lang);
      await page.goto(base + (width === 320 ? '/?slow=1' : '/') + '#learn');
      await page.locator('.pp-howto[open]').waitFor();
      assert.equal(await page.locator('html').getAttribute('lang'), lang);
      assert.ok(await page.locator('#view').evaluate(view => view.scrollWidth <= view.clientWidth + 1));
      await film(page);
      if (small) await phone(page);
      await practice(page);
      assert.deepEqual(issues, []);
      await page.close();
      console.log(width, lang, 'Practice film, navigation, progress, keyboard and gate passed.');
    }
  } finally { await browser.close(); game.closeAllConnections(); game.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
