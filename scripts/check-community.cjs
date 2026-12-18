// Run with Playwright and Chromium. The real game server uses a disposable in-memory store.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { existsSync } = require('node:fs');
const { delimiter, join } = require('node:path');

async function check(browser, origin, width, slow) {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width, height: 800 }, reducedMotion: 'reduce' });
  const errors = [], requests = [];
  try {
    const page = await context.newPage();
    page.on('pageerror', err => errors.push(err.message));
    await context.route('**/*', route => {
      const request = route.request(), url = new URL(request.url());
      if (url.origin !== origin) {
        errors.push('Unexpected external request');
        return route.abort();
      }
      if (url.pathname.startsWith('/api/')) {
        requests.push(request.method() + ' ' + url.pathname + url.search);
        const headers = request.headers();
        if (headers.authorization || headers.cookie || headers.referer || request.postData()) errors.push('Unexpected identity data');
      }
      return route.continue();
    });
    const suffix = slow ? '?slow=1' : '';
    await page.goto(origin + '/community.html' + suffix);
    const button = page.locator('#community-refresh'), output = page.locator('#community-totals');
    assert.deepEqual(requests, [], 'visiting the page does not load any scores');
    assert.equal(await page.locator('.codes-links a:visible').count(), 4);
    for (const route of ['gallery', 'leaderboard']) {
      const href = await page.locator('.community-welcome a[href$="#' + route + '"]').getAttribute('href');
      assert.equal(new URL(href, origin).href, origin + '/' + suffix + '#' + route);
    }
    await button.focus();
    await button.press('Enter');
    if (!slow) {
      await output.getByText('No shared scores yet.').waitFor();
      for (const guess of ['lives', 'dies', 'lives']) {
        const response = await fetch(origin + '/api/mosaics', {
          method: 'POST', body: JSON.stringify({ small: '11000000'.repeat(2) + '0'.repeat(48), big: '0'.repeat(256), tag: 'a'.repeat(16), guess }),
        });
        assert.equal(response.status, 201);
      }
      await button.click();
    }
    await output.locator('dl').waitFor();
    assert.deepEqual(await output.locator('dd').allTextContents(), ['3', '2', '1']);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    await context.setOffline(true);
    await button.click();
    await page.getByRole('button', { name: 'Try again' }).waitFor();
    assert.equal(await output.locator('dl').count(), 0, 'old scores disappear offline');
    await context.setOffline(false);
    await button.click();
    await output.locator('dl').waitFor();
    assert.ok(requests.every(path => path === 'GET /api/world'));
    assert.deepEqual(errors, []);
    console.log('Community passed', width, slow ? 'senior' : 'regular');
  } finally { await context.close(); }
}

async function main() {
  const { createServer } = await import('../server/server.js');
  const app = createServer({ dbPath: ':memory:', pipWriter: null, requireAccount: false, adminToken: '' });
  const executablePath = process.env.CHROMIUM_PATH || (process.env.PATH || '').split(delimiter).map(dir => join(dir, 'chromium')).find(existsSync);
  const browser = await chromium.launch({ executablePath, args: ['--disable-background-networking', '--no-proxy-server'] });
  try {
    await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
    const origin = 'http://127.0.0.1:' + app.address().port;
    await check(browser, origin, 1280, false);
    await check(browser, origin, 320, true);
  } finally {
    app.close();
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
