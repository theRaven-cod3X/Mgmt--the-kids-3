// Run with Playwright and Chromium. Synthetic boards, local assets, no live data.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { delimiter, join, resolve, sep } = require('node:path');
const { chromium } = require('playwright');

const origin = 'https://gallery.example.invalid';
const assets = resolve(__dirname, '../public');
const cursor = '2026-01-02T03:04:05.000Z~L-BBBBBB';
const game = letter => ({
  id: 'L-' + letter.repeat(6), name: 'CloudAtlas', small: '10'.padEnd(64, '0'), big: '10'.padEnd(256, '0'),
  guess: 'dies', alive: false, right: true, generations: 1, levels: '0'.repeat(1024), parent: null,
  createdAt: cursor.split('~')[0], proof: 'a'.repeat(64), crypto: true, level: 0, size: 32, team: 'blue',
});
const [first, second, third] = ['A', 'B', 'C'].map(game);

async function check(browser, width) {
  const context = await browser.newContext({
    serviceWorkers: 'block', offline: true, reducedMotion: 'reduce', locale: 'en', viewport: { width, height: 840 },
  });
  const errors = [], queries = [], pause = Promise.withResolvers(), delayed = Promise.withResolvers();
  let attempts = 0, secondViews = 0;
  try {
    await context.route('**/*', async route => {
      const url = new URL(route.request().url()), path = url.pathname;
      if (url.origin === origin && route.request().method() === 'GET') {
        if (path === '/api/mosaics') {
          queries.push(url.search);
          if (!url.searchParams.has('before')) return route.fulfill({ json: { mosaics: [first, second], next: cursor } });
          if (++attempts === 1) { await pause.promise; return route.abort(); }
          return route.fulfill({ json: { mosaics: [second, third], next: null } });
        }
        if (path === '/api/mosaics/' + first.id) {
          await delayed.promise;
          return route.fulfill({ json: first });
        }
        if (path === '/api/mosaics/' + second.id) {
          if (++secondViews === 1) return route.abort();
          if (secondViews === 2) return route.fulfill({ json: { ...second, name: null, crypto: false } });
          return route.fulfill({ status: 451, json: {} });
        }
        if (path === '/api/mosaics/' + third.id) return route.fulfill({ status: 404, json: {} });
        const file = resolve(assets, '.' + (path === '/' ? '/index.html' : path));
        if (file.startsWith(assets + sep) && existsSync(file)) return route.fulfill({ path: file });
      }
      errors.push('Unexpected request ' + path);
      return route.abort();
    });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(7500);
    const view = page.locator('#view');
    const button = name => view.getByRole('button', { name, exact: true });
    const tiles = view.locator('.tile-open'), tile = row => tiles.filter({ hasText: row.id });
    const detail = view.locator('.detail');
    await page.goto(origin + '/#gallery');
    await tile(first).waitFor();
    await button('Crypto profile').press('Enter');
    await tile(second).waitFor();
    assert.equal(await button('Crypto profile').evaluate(el => el === document.activeElement), true);
    const more = button('Show more');
    await more.click();
    assert.equal(await more.isDisabled(), true);
    pause.resolve();
    await button('Try again').waitFor();
    assert.ok(await button('Try again').evaluate(el => el === document.activeElement));
    assert.equal(await tiles.count(), 2);
    await button('Try again').click();
    await tile(third).waitFor();
    assert.equal(await tiles.count(), 3);
    const params = new URLSearchParams(queries.at(-1));
    assert.equal(params.get('before'), cursor);
    assert.equal(params.get('kinds'), 'crypto');
    assert.equal(queries.at(-1), queries.at(-2));
    assert.equal(queries.length, 4);
    assert.ok(await tile(third).evaluate(el => el === document.activeElement));
    const requested = page.waitForRequest(origin + '/api/mosaics/' + first.id);
    await tile(first).click();
    await requested;
    await tile(second).click();
    await detail.getByRole('button', { name: 'Try again' }).click();
    await detail.locator('.stats').waitFor();
    const response = page.waitForResponse(origin + '/api/mosaics/' + first.id);
    delayed.resolve();
    await (await response).finished();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.ok((await detail.innerText()).includes(second.id));
    assert.ok(!(await detail.innerHTML()).includes(second.name));
    assert.ok(!(await tile(second).evaluate(el => el.outerHTML)).includes(second.name));
    assert.equal(await view.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
    await button('Close').press('Enter');
    assert.equal(await tile(second).evaluate(el => el === document.activeElement), true);
    for (const row of [second, third]) {
      await tile(row).click();
      await tile(row).waitFor({ state: 'detached' });
      assert.equal(await detail.isVisible(), false);
    }
    await button('This device').click();
    await button('Choose player').waitFor();
    assert.equal(await tiles.count(), 0);
    assert.equal(queries.length, 4);
    assert.deepEqual(errors, []);
    console.log('Passed gallery source isolation, cursor retry, stale detail and withdrawals at', width);
  } finally { pause.resolve(); delayed.resolve(); await context.close(); }
}

async function main() {
  const executablePath = process.env.CHROMIUM_PATH || (process.env.PATH || '').split(delimiter).map(dir => join(dir, 'chromium')).find(existsSync);
  const browser = await chromium.launch({ executablePath, args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'] });
  try { for (const width of [320, 390, 1280]) await check(browser, width); } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
