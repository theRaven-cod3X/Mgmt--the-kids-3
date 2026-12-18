// Browser checks with the real router, shared-game calculations and in-memory SQLite.
// Only the two deliberately interrupted responses are simulated.
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { existsSync } = require('node:fs');
const { chromium } = require('playwright');

async function publish(origin, name, team, guesses) {
  const signup = await fetch(origin + '/api/account/password', {
    method: 'POST', body: JSON.stringify({ name, password: randomBytes(24).toString('hex'), create: true }),
  });
  assert.equal(signup.status, 201);
  const { session } = await signup.json();
  for (const guess of guesses) {
    const saved = await fetch(origin + '/api/mosaics', {
      method: 'POST', headers: { authorization: 'Bearer ' + session },
      body: JSON.stringify({ team, small: '11000000'.repeat(2).padEnd(64, '0'), big: '0'.repeat(256), guess }),
    });
    assert.equal(saved.status, 201);
  }
}

async function check(browser, origin, width, seed) {
  const context = await browser.newContext({ viewport: { width, height: 840 }, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'en' });
  try {
    const errors = [], reads = [];
    let invalid = true, interrupted = true;
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', e => errors.push(e.message));
    await context.route('**/*', route => {
      const request = route.request(), url = new URL(request.url());
      if (url.origin !== origin) {
        errors.push('Unexpected off-site request');
        return route.abort();
      }
      if (url.pathname.startsWith('/api/')) {
        const headers = request.headers();
        if (headers.cookie || headers.authorization || request.method() !== 'GET') errors.push('Unexpected identity or write');
        reads.push(url.pathname);
      }
      if (url.pathname === '/api/world' && invalid) {
        invalid = false;
        return route.fulfill({ json: { games: 1, pipWins: 1, worldWins: 0, pip: {}, teams: {}, values: [] } });
      }
      if (url.pathname === '/api/leaderboard' && interrupted) {
        interrupted = false;
        return route.abort();
      }
      return route.continue();
    });
    await page.goto(origin);
    await page.locator('#intro .film-exit').click();
    await page.locator('.first-language .language-continue').click();
    await page.locator('#tour-title:focus').waitFor();
    await page.keyboard.press('Escape');
    const view = page.locator('#view');
    const button = name => view.getByRole('button', { name, exact: true });
    if (seed) {
      await page.locator('.guides a[href="#gallery"]').click();
      await page.locator('.gallery-more a[href="#practice"]').click();
      await page.locator('.view-practice').waitFor();
      await page.locator('a.brand').click();
      await publish(origin, 'Cloud.Fern', 'red', ['lives', 'lives']);
      await publish(origin, 'Silver.Dawn', 'green', ['lives', 'dies']);
      await publish(origin, 'Quiet.Owl', 'blue', ['dies']);
    }
    await page.locator('.guides a[href="#leaderboard"]').click();
    await button('Try again').waitFor();
    assert.equal(await view.locator('.team-row').count(), 0);
    await button('Try again').click();
    await view.locator('.team-row').first().waitFor();
    assert.deepEqual(await view.locator('.team-score').allTextContents(), ['Won 2, lost 0', 'Won 1, lost 1', 'Won 0, lost 1']);
    await button('The AI').click();
    await view.getByText('Beep has won 2 of 5 games.', { exact: true }).waitFor();
    await button('The game').click();
    assert.deepEqual(await view.locator('.tally span').allTextContents(), ['The world 3', 'Beep 2']);
    assert.equal(reads.filter(r => r === '/api/world').length, 2, 'successful response reused by related tabs');
    assert.equal(reads.includes('/api/leaderboard'), false, 'player handles load only on request');
    await page.evaluate(() => {
      dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
      dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    await view.locator('.tally').waitFor();
    await button('Humans').click();
    await button('Try again').click();
    const ranks = view.locator('tbody td:first-child');
    await ranks.first().waitFor();
    assert.deepEqual(await ranks.allTextContents(), ['1','2','3']);
    const rank = button('Rank');
    await rank.focus();
    await rank.press('Enter');
    assert.ok(await rank.evaluate(el => document.activeElement === el));
    assert.deepEqual(await ranks.allTextContents(), ['3','2','1']);
    await button('Wins').click();
    assert.deepEqual(await ranks.allTextContents(), ['1','2','3']);
    await button('Losses').click();
    assert.deepEqual(await ranks.allTextContents(), ['2','3','1']);
    assert.ok(await view.locator('.table-scroll').evaluate(el => el.scrollWidth <= el.clientWidth),
      'all five English columns fit without a horizontal swipe');
    const priorReads = reads.length;
    await button('This device').click();
    await button('Choose player').waitFor();
    assert.equal(await ranks.count(), 0);
    await view.locator('a[href="#gallery"]').click();
    await button('Choose player').waitFor();
    await view.locator('a[href="#leaderboard"]').click();
    await button('Choose player').waitFor();
    assert.equal(reads.length, priorReads, 'switching between local views is network-free');
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    console.log('Standings, sorting, retry, and private routes passed', width);
  } finally { await context.close(); }
}

async function main() {
  const { createServer } = await import('../server/server.js');
  const app = createServer({ dbPath: ':memory:', pipWriter: null, requireAccount: true, accountSecret: randomBytes(32).toString('hex') });
  const executablePath = process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  const browser = await chromium.launch({ executablePath, args: ['--disable-background-networking', '--no-proxy-server'] });
  try {
    await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
    const origin = 'http://127.0.0.1:' + app.address().port;
    await check(browser, origin, 1280, true);
    await check(browser, origin, 320, false);
  } finally {
    app.close();
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
