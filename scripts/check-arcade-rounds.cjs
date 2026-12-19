// Optional QA: node scripts/check-arcade-rounds.cjs with Playwright and Chromium.
// Exercise the real arcade and translator with a disposable in-memory book. No service calls.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');

async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  const errors = [];
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 }, locale: 'en', serviceWorkers: 'block', reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(5000);
    page.on('pageerror', e => errors.push(e.message));
    const origin = 'https://arcade.invalid';
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === origin && url.pathname === '/') {
        return route.fulfill({ contentType: 'text/html', body: '<!doctype html><link rel="stylesheet" href="arcade.css"><link rel="stylesheet" href="arcade-comet.css"><body></body>' });
      }
      if (url.origin === origin && /^\/[\w-]+\.(?:css|js)$/.test(url.pathname)) {
        return route.fulfill({ path: join(__dirname, '..', 'public', url.pathname.slice(1)) });
      }
      errors.push('Unexpected request');
      return route.abort();
    });
    await page.goto(origin);
    await page.evaluate(async () => {
      const { createArcade } = await import('./arcade.js');
      const { readBook } = await import('./arcade-progress.js');
      const { t } = await import('./i18n.js');
      const comet = (seed, actions) => ({version:1, game:'comet', relaxed:false, seed, actions});
      const completed = comet(1234, [0,0,0,0,0]);
      const book = readBook({
        version: 1,
        pending: {comet: {round:comet(42, [17920]), seconds:12, mode:'solo'}},
        last: {comet: {round:completed, seconds:35, mode:'solo'}},
      });
      const erased = [];
      const account = { id: '1_555555', restore: async () => completed, erase: async game => { erased.push(game); } };
      const arcade = createArcade({t, book, account});
      window.fixture = { book, arcade, erased };
      arcade.open();
    });
    const dialog = page.locator('.pa-dialog[open]');
    const click = name => dialog.getByRole('button', { name, exact: true }).click();
    const pending = () => page.evaluate(() => window.fixture.book.pending.comet.round);
    const original = await pending();
    assert.deepEqual(original.actions, [17920]);
    await dialog.locator('[data-game="comet"]').click();
    await dialog.getByText('Your last game').click();
    await click('Play again');
    assert.deepEqual(await pending(), original, 'opening a replay must not discard a paused round');
    await click('Cancel');
    assert.deepEqual(await pending(), original);

    // A completed account restore can also lead to Play again.
    await click('Close');
    await page.evaluate(() => window.fixture.arcade.open());
    await dialog.locator('[data-game="comet"]').click();
    await dialog.locator('.pa-options summary').click();
    await click('Restore');
    await click('Play again');
    assert.deepEqual(await pending(), original);
    await click('Continue');
    assert.deepEqual(await pending(), { ...original, seed: 1234, actions: [] });
    await click('Pause');
    await click('Games');
    await click('Leaderboard');

    // Classic games have no arcade setup page. Both outcomes return to their board.
    const picker = dialog.getByRole('combobox');
    await picker.selectOption('stars');
    await click('Erase');
    await click('Cancel');
    assert.deepEqual(errors, []);
    assert.deepEqual(await page.evaluate(() => window.fixture.erased), []);
    assert.equal(await picker.inputValue(), 'stars');
    await click('Erase');
    await click('Continue');
    assert.equal(await picker.inputValue(), 'stars');
    assert.deepEqual(await page.evaluate(() => window.fixture.erased), ['stars']);

    // Play against a rival, then verify both a device reload and the on-screen replay.
    await picker.selectOption('comet');
    await click('Play');
    await dialog.locator('[data-mode="beep"]').click();
    await click('Continue');
    const target = await page.evaluate(() => window.fixture.book.pending.comet.target);
    assert.ok(Number.isInteger(target) && target > 0);
    for (let shot = 0; shot < 5; shot++) await click('Launch');
    await dialog.locator('.pa-result').waitFor();
    assert.equal(await page.evaluate(async () => {
      const { readBook } = await import('./arcade-progress.js');
      return readBook(JSON.parse(JSON.stringify(window.fixture.book))).last.comet.target;
    }), target);
    await click('Games');
    await dialog.locator('[data-game="comet"]').click();
    await dialog.getByText('Your last game').click();
    assert.equal(await dialog.locator('.pa-result .pa-stat').filter({ hasText:'Beep' }).locator('strong').innerText(), String(target));
    await click('Play again');
    assert.ok((await dialog.locator('.pa-play-info').innerText()).includes('Beep · ' + target));
    assert.deepEqual(errors, []);
    console.log('Paused rounds, replay replacement, completed restore, classic erase and rival score checks passed.');
  } finally { await browser.close(); }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
