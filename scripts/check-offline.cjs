// Optional QA with Playwright and Chromium. Run with node scripts/check-offline.cjs.
// Use a loopback origin so a real service worker controls navigation and its cache.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { chromium } = require('playwright');

// The adults' pages ask for the birth year first (public/age-door.js).
async function openDoor(page) {
  await page.locator('[data-door="year"]').fill('1980');
  await page.locator('[data-door="next"]').click();
  await page.locator('body[data-year-told]').waitFor({ state: 'attached' });
}

async function run() {
  const { createServer } = await import('../server/server.js');
  const game = createServer({ dbPath: ':memory:', pipWriter: null });
  const errors = [], stalled = Promise.withResolvers();
  let block = '', old = false, disconnected = false;
  const [serve] = game.listeners('request');
  game.removeListener('request', serve);
  game.on('request', (req, res) => {
    if (disconnected) return req.socket.destroy();
    if (req.url === '/fixture') {
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end('<title>Local test</title>');
    }
    if (old && req.url === '/sw.js') {
      res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-cache' });
      return res.end("self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));");
    }
    if (req.url === '/words-ar.js' && block === 'wait') return stalled.promise.then(() => serve(req, res));
    if (req.url === '/words-ar.js' && block === 'error') {
      res.writeHead(503, { 'cache-control': 'no-store' });
      return res.end();
    }
    return serve(req, res);
  });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP localhost 127.0.0.1, MAP * ~NOTFOUND'],
  });
  try {
    await new Promise((resolve, reject) => game.once('error', reject).listen(0, '127.0.0.1', resolve));
    const base = 'http://localhost:' + game.address().port;
    async function check(options, task) {
      const context = await browser.newContext({
        locale: 'en', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
        reducedMotion: 'reduce', ...options,
      });
      context.on('request', request => { if (new URL(request.url()).origin !== base) errors.push('Off-site request'); });
      try {
        const page = await context.newPage();
        page.on('pageerror', error => errors.push(error.message));
        await task(page, context);
      } finally { await context.close(); }
    }
    await check({ javaScriptEnabled: false }, async page => {
      await page.goto(base);
      assert.equal(await page.locator('#boot').isVisible(), false);
      assert.ok(await page.locator('noscript main').isVisible());
    });
    await check({ serviceWorkers: 'block', locale: 'ar' }, async page => {
      block = 'wait';
      await page.goto(base + '/#credits', { waitUntil: 'commit' });
      await page.locator('#boot[lang=ar][dir=rtl]').waitFor();
      block = '';
      stalled.resolve();
      await page.locator('.view-credits .film').waitFor();
      assert.equal(await page.locator('#boot').count(), 0);
    });
    await check({ serviceWorkers: 'block', locale: 'ar' }, async page => {
      block = 'error';
      await page.goto(base + '/#credits');
      await page.locator('#boot[lang=ar] a:visible').waitFor();
      block = '';
      await page.locator('#boot a').press('Enter');
      await page.locator('.view-credits .film').waitFor();
      assert.equal(new URL(page.url()).hash, '#credits');
    });
    await check({}, async page => {
      await page.goto(base + '/#pip');
      await page.locator('.view-pip').waitFor();
      assert.equal(await page.locator('#nav a').count(), 0, 'no game menu on the youth fallback');
      assert.equal(await page.locator('.connection-note').count(), 0);
      assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
      assert.deepEqual(await page.evaluate(() => caches.keys()), []);
    });
    console.log('Loading, script-free help, youth fallback and right-to-left retry passed.');

    await check({}, async (page, context) => {
      await page.goto(base + '/#practice');
      await page.locator('.view-practice').waitFor();
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      // A language is kept for offline play once it has been used here.
      await page.evaluate(async () => (await fetch('/words-sk.js')).text());
      await page.locator('.gear').press('Enter');
      const drawer = page.locator('#nav.open');
      assert.equal(await drawer.getByRole('link', { name: 'Books', exact: true }).getAttribute('href'), 'books.html');
      assert.equal(await drawer.getByRole('link', { name: 'Map', exact: true }).getAttribute('href'), 'https://malign.io/map.html#adults');
      await page.keyboard.press('Escape');
      const urls = await page.evaluate(async () => {
        for (const url of ['/sso.html?state=sample', '/app-sign-in.html?state=sample', '/app/return?state=sample',
          '/api/config', '/api/pip/love-pool', '/index.html?invite=sample', '/?slow=1', '/forum.html?slow=1', '/wiki.html?slow=1&extra=sample']) {
          await (await fetch(url)).text();
        }
        const [key] = await caches.keys(), cache = await caches.open(key);
        return (await Promise.all((await cache.keys()).map(async entry => [entry.url, (await cache.match(entry)).url]))).flat();
      });
      assert.ok(urls.includes(base + '/app-bridge.js'));
      assert.ok(urls.includes(base + '/support.html'));
      assert.ok(urls.includes(base + '/forum.html?slow=1'));
      assert.ok(!urls.some(url => /sample|api\/|sso|app-sign-in|app\/return/.test(url)));
      // Disable both the page connection and the worker's server, including on Chromium
      // versions that emulate an offline tab without disconnecting a worker.
      disconnected = true;
      await context.setOffline(true);
      await page.locator('html.device-offline').waitFor({ state: 'attached' });
      await page.reload();
      await page.locator('.view-practice .pp-howto[open]').waitFor();
      assert.equal(await page.locator('.practice-board, #year').count(), 0);
      await page.locator('.pp-gate button').click();
      await page.locator('#year').fill('1990');
      await page.locator('.arrow.next').click();
      await page.locator('.practice-board').waitFor();
      assert.equal(await page.locator('.practice-cell').count(), 64);
      // The practice drawing and prediction live only for this visit to the board.
      const firstCell = page.locator('.practice-cell').first();
      await firstCell.click();
      await page.locator('.practice-choices button').first().click();
      const selected = await firstCell.getAttribute('aria-pressed');
      await page.locator('.top .user .lang-menu summary').click();
      await page.locator('.top .user .lang-menu[open] a[href="#language"], .language-overlay .lingo-browse').click();
      await page.locator('.language-overlay [data-group="Slavic"]').click();
      await page.locator('.language-overlay [data-language="sk"]').click();
      assert.equal(new URL(page.url()).hash, '#practice');
      assert.equal(await firstCell.getAttribute('aria-pressed'), selected);
      assert.equal(await page.locator('.practice-choices button').first().getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('html').getAttribute('lang'), 'sk');
      // One that was never fetched cannot be spoken now, so the page keeps its own and says so.
      await page.locator('.top .user .lang-menu summary').click();
      await page.locator('.top .user .lang-menu[open] a[href="#language"], .language-overlay .lingo-browse').click();
      await page.locator('.language-overlay [data-group="Slavic"]').click();
      await page.locator('.language-overlay [data-language="pl"]').click();
      await page.getByText('To nevyšlo. Skús to znova.', { exact: true }).waitFor();
      assert.equal(await page.locator('html').getAttribute('lang'), 'sk');
      await page.locator('.top .user .lang-menu summary').click();
      await page.locator('.top .user .lang-menu[open] button[lang="en"], .language-overlay [data-language="en"]').click();
      assert.equal(await page.locator('.practice-play').isEnabled(), true);
      await page.evaluate(() => localStorage.removeItem('gol.lang'));
      const refused = await page.evaluate(async () => {
        for (const url of ['/app/return', '/sso.html', '/app-sign-in.html', '/api/config', '/api/pip/love-pool',
          '/api/pip/openbank', '/api/dao/wallets', '/unknown']) {
          try { await fetch(url); return false; } catch { /* network-only */ }
        }
        return true;
      });
      assert.ok(refused);
      // The public support page can open offline. It must not replay old
      // availability, recipient information or the last visitor's age choice.
      await page.goto(base + '/support.html?lang=en&slow=1');
      await openDoor(page);
      await page.locator('html.slow .cup-room').waitFor();
      await page.locator('.pool-refresh').getByText('Try again').waitFor();
      assert.equal(await page.locator('.pool-status, .cup-methods code').count(), 0);
      await page.locator('.cup-pool .ask-title').click();
      assert.equal(await page.locator('.cup-pool .ask-read').count(), 13);
      await page.locator('.ask-read[data-topic=pool] summary').click();
      await page.locator('.ask-read[data-topic=pool] p:visible').waitFor();
      await page.reload();
      await page.locator('#age-door').waitFor();
      assert.equal(await page.locator('.cup-room').count(), 0);
      await page.goto(base + '/forum.html?slow=1#larger');
      await page.locator('html.slow.calm').waitFor({ state: 'attached' });
      await page.goto(base + '/?slow=1#home');
      await page.locator('.view-home').waitFor();
      await page.locator('html.slow.device-offline').waitFor({ state: 'attached' });
      await page.locator('.tour-row .quiet').click();
      await page.locator('.gear').press('Enter');
      assert.equal(await drawer.getByRole('link', { name: 'Map', exact: true }).getAttribute('href'), 'https://malign.io/map.html?slow=1#adults');
      await drawer.getByRole('link', { name: 'Books', exact: true }).press('Enter');
      await openDoor(page);
      await page.locator('html.slow .codes-links').waitFor();
      assert.equal(page.url(), base + '/books.html?slow=1');
      await page.locator('.view-row a[href="#print"]').click();
      await page.locator('#print a[href$="/codes.html?slow=1"]').click();
      await page.waitForURL('**/codes.html?slow=1');
      await openDoor(page);
      await page.locator('html.slow .codes-links').waitFor();
      assert.equal(page.url(), base + '/codes.html?slow=1');
      assert.equal(await page.locator('.codes-links').getByRole('link', { name: 'Roadmap', exact: true }).getAttribute('href'),
        'https://crypto.gameoflife.digital/roadmap.html');
      await page.goBack();
      await page.waitForURL('**/books.html?slow=1#print');
      await openDoor(page); // leaving a page closes its door again
      await page.locator('html.slow .codes-links').waitFor();
      await page.locator('.pip-menu-open').click();
      await page.locator('.pip-menu').getByRole('link', { name: 'Community', exact: true }).click();
      await page.waitForURL('**/community.html?slow=1');
      await openDoor(page);
      await page.locator('html.slow .codes-links').waitFor();
      assert.equal(page.url(), base + '/community.html?slow=1');
      await page.getByRole('link', { name: 'PIP the Bot LLM home' }).click();
      await page.locator('.view-home').waitFor();
      disconnected = false;
      await context.setOffline(false);
      await page.locator('.connection-note').filter({ hasText: 'Back online.' }).waitFor();
      assert.equal(await page.locator('.device-offline').count(), 0);
    });
    console.log('Private URL exclusion, offline practice, larger text and reconnect passed.');

    await check({}, async (page, context) => {
      old = true;
      await page.goto(base + '/fixture');
      await page.evaluate(async () => {
        await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
        await navigator.serviceWorker.ready;
        const previous = await caches.open('violet-night-v14');
        await previous.put('/obsolete.html', new Response('old'));
        await caches.open('another-app');
        await caches.open('violent-night-v10');
      });
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      old = false;
      await page.evaluate(async () => {
        const registration = await navigator.serviceWorker.ready;
        const changed = new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('Worker upgrade timed out')), 30000);
          navigator.serviceWorker.addEventListener('controllerchange', () => {
            const worker = navigator.serviceWorker.controller;
            const ready = () => {
              if (worker.state === 'activated') { clearTimeout(timer); resolve(); }
            };
            worker.addEventListener('statechange', ready);
            ready();
          }, { once: true });
        });
        await registration.update();
        await changed;
      });
      const names = await page.evaluate(() => caches.keys());
      assert.equal(names.length, 2);
      assert.ok(names.includes('another-app') && !names.includes('violet-night-v14') && !names.includes('violent-night-v10'));
      disconnected = true;
      await context.setOffline(true);
      await page.goto(base + '/#credits');
      await page.locator('.view-credits .film').waitFor();
    });
    assert.deepEqual(errors, []);
    console.log('Upgrade preserved unrelated caches and started offline.');
  } finally { await browser.close(); game.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
