// Optional local QA with Playwright and a recent Chromium supporting the PWA domain.
// Only use a fresh, temporary browser profile. No connection to a live site is needed.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { chromium } = require('playwright');

async function run() {
  const { createServer } = await import('../server/server.js');
  const game = createServer({ dbPath: ':memory:', pipWriter: null });
  const [serve] = game.listeners('request');
  let disconnected = false;
  game.removeListener('request', serve);
  game.on('request', (req, res) => {
    if (disconnected) return req.socket.destroy();
    serve(req, res);
  });
  const context = await chromium.launchPersistentContext('', {
    executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    locale: 'en', viewport: null, reducedMotion: 'reduce',
    args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP localhost 127.0.0.1, MAP * ~NOTFOUND'],
  });
  // The introductions have their own check (check-intros.cjs). Here they would lie over the games.
  await context.addInitScript(() => localStorage.setItem('gol.introduced', '["games","gallery","leaderboard","friends","stations"]'));
  try {
    await new Promise((resolve, reject) => game.once('error', reject).listen(0, '127.0.0.1', resolve));
    const manifestId = 'http://localhost:' + game.address().port + '/';
    const page = context.pages()[0], browser = await context.browser().newBrowserCDPSession();
    const inspector = await context.newCDPSession(page);
    await page.goto(manifestId);
    // The game comes first: Home with its short guide, no film or language screen.
    await page.locator('#tour-title:focus').waitFor();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    assert.deepEqual((await inspector.send('Page.getAppManifest')).errors, []);
    assert.deepEqual((await inspector.send('Page.getInstallabilityErrors')).installabilityErrors, []);
    await page.keyboard.press('Escape');
    await page.locator('.view-home').waitFor();
    await browser.send('PWA.install', { manifestId, installUrlOrBundleUrl: manifestId });
    // Chromium's automation API can install in browser mode. Choose a separate app window explicitly.
    await browser.send('PWA.changeAppUserSettings', { manifestId, displayMode: 'standalone' });
    async function launch() {
      const [app] = await Promise.all([context.waitForEvent('page'), browser.send('PWA.launch', { manifestId })]);
      await app.locator('.home-again').waitFor();
      await app.waitForFunction(() => matchMedia('(display-mode: standalone)').matches && !!navigator.serviceWorker.controller);
      return app;
    }
    const first = await launch();
    await page.close();
    await first.close();
    disconnected = true;
    const offline = await launch();
    await offline.locator('.guides a[href="#games"]').click();
    for (const [game, choice] of [['ai', '.sq-answer'], ['family', '.sq-companion']]) {
      await offline.locator('.scene-card[data-game="' + game + '"]').click();
      await offline.locator(choice).first().click();
      await offline.locator('.scene-back').click();
    }
    await offline.locator('.brand').click();
    await offline.locator('.guides a[href="#credits"]').click();
    await offline.locator('.film-game').click();
    await offline.locator('.lm-star').first().click();
    await offline.locator('.scene-back').click();
    await offline.locator('.film-heroes').click();
    await offline.locator('.hero-row').first().click();
    await offline.locator('.hero-reader[open] .hero-symbol').waitFor();
    await offline.locator('.hero-all').click();
    await offline.locator('.brand').click();
    await offline.evaluate(() => { location.hash = '#practice'; });
    await offline.locator('.view-practice').waitFor();
    await offline.reload();
    await offline.locator('.view-practice .pp-gate button').waitFor();
    assert.equal(await offline.locator('.practice-board, #year').count(), 0);
    await offline.locator('.pp-gate button').click();
    await offline.locator('#year').fill('1990');
    await offline.locator('.arrow.next').click();
    await offline.locator('.practice-board').waitFor();
    assert.equal(await offline.locator('.practice-cell').count(), 64);
    await offline.locator('.ask-title').click();
    assert.equal(await offline.locator('.ask-read').count(), 13);
    await offline.locator('.ask-read[data-topic=practice] summary').click();
    await offline.locator('.ask-read[data-topic=practice] p:visible').waitFor();
    assert.equal(await offline.locator('.ask-index a, .practice-host .chat-form').count(), 0);
    assert.equal(await offline.evaluate(() => localStorage.getItem('gol.profiles')), null);
    await browser.send('PWA.uninstall', { manifestId });
    console.log('Install, standalone launch, disconnected relaunch, practice, reload and uninstall passed.');
  } finally {
    await context.close();
    game.closeAllConnections();
    game.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
