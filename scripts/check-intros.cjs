// Optional browser check: How to play has its film again, and each section introduces itself once.
// Usage: node scripts/check-intros.cjs [folder for pictures]. Fresh local browser, in-memory server, nothing sent.
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { chromium } = require('playwright');
const tellYear = require('./tell-year.cjs');

const SECTIONS = ['games', 'gallery', 'leaderboard', 'friends', 'stations'];
const shots = process.argv[2];

/** @param {import('playwright').Browser} browser @param {string} base @param {{ width: number, height: number, lang: string, slow?: boolean }} o */
async function visit(browser, base, { width, height, lang, slow = false }) {
  const name = `${width}x${height}-${lang}`;
  const context = await browser.newContext({ viewport: { width, height }, locale: 'en-GB', serviceWorkers: 'block', reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(10000);
  await page.addInitScript(language => {
    localStorage.setItem('gol.lang', JSON.stringify(language));
    localStorage.setItem('gol.credits', 'true');
  }, lang);
  const card = page.locator('.tour-card');
  /** @param {string} route */
  const open = async (route) => {
    await page.evaluate(r => { location.hash = r; }, route);
    // Home forgets the last visitor, so the next one says the birth year again.
    if (['gallery', 'leaderboard'].includes(route)) await tellYear(page);
    await page.locator('.view-' + route).waitFor();
  };

  // A link from outside opens the page itself.
  await page.goto(base + (slow ? '?slow=1' : '') + '#gallery');
  await tellYear(page);
  await page.locator('.view-gallery').waitFor();
  await page.waitForTimeout(200);
  assert.equal(await card.count(), 0, 'nothing over a page opened by its address');

  for (const route of SECTIONS) {
    await open('home');
    await open(route);
    await card.waitFor();
    const [, total] = (await page.locator('#tour-count').innerText()).split('/').map(Number);
    for (let i = 1; i <= total; i++) {
      const box = await card.boundingBox();
      assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, `${name} ${route} card ${i} on the screen`);
      // On a phone the introduction is a whole screen, edge to edge, with its land; a larger screen keeps its card.
      if (width <= 720 || height <= 480) {
        assert.deepEqual([box.x, box.y, box.width, box.height], [0, 0, width, height], `${name} ${route} ${i} fills the phone`);
        assert.ok(await page.locator('.tour-land').isVisible());
      } else assert.ok(box.width < 400 && !await page.locator('.tour-land').isVisible());
      const buttons = await page.locator('.tour-row').boundingBox();
      assert.ok(buttons.y + buttons.height <= height + 1, `${name} ${route} ${i} buttons in view`);
      for (const b of await page.locator('.tour-row .btn').all()) assert.ok((await b.boundingBox()).height >= 44);
      if (shots) await page.screenshot({ path: join(shots, `${name}-${route}-${i}.png`) });
      await page.locator('.tour-row .primary').press('Enter');
    }
    await card.waitFor({ state: 'detached' });
    await open('home');
    await open(route);
    await page.waitForTimeout(150);
    assert.equal(await card.count(), 0, route + ' introduces itself once');
  }
  // Help brings it back whenever it is wanted.
  await page.evaluate(() => /** @type {HTMLElement} */ (document.querySelector('.theme.help')).click());
  await card.waitFor();
  await page.keyboard.press('Escape');

  await open('home');
  await page.locator('.guides a[href="#learn"]').click();
  const scenes = page.locator('.view-learn .explainer-dot');
  await scenes.first().waitFor();
  assert.equal(await scenes.count(), 8);
  for (let i = 0; i < 8; i++) {
    await scenes.nth(i).press('Enter');
    assert.equal(await page.locator('.explainer-number').innerText(), `${i + 1} / 8`);
    if (shots && (i === 0 || i === 5)) await page.screenshot({ path: join(shots, `${name}-learn-${i + 1}.png`) });
  }
  assert.equal(await page.locator('.practice-host, .pp-gate, #year').count(), 0, 'no practice board');
  assert.ok(await page.locator('.view-learn h1 + .pl-land').isVisible(), 'the page has its title over its land');
  assert.ok(await page.locator('#view').evaluate(v => v.scrollWidth <= v.clientWidth + 1), name + ' no sideways scrolling');
  assert.deepEqual(errors, []);
  await context.close();
  console.log(name, 'five introductions, once each, and the film passed.');
}

async function run() {
  const { createServer } = await import('../server/server.js');
  const game = createServer({ dbPath: ':memory:', pipWriter: null, pipChat: null });
  await new Promise(resolve => game.listen(0, '127.0.0.1', () => resolve(undefined)));
  const address = game.address();
  assert.ok(address && typeof address === 'object');
  const base = `http://127.0.0.1:${address.port}/`;
  const browser = await chromium.launch(process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : {});
  try {
    await Promise.all([
      visit(browser, base, { width: 390, height: 844, lang: 'en' }),
      visit(browser, base, { width: 320, height: 568, lang: 'de', slow: true }),
      visit(browser, base, { width: 568, height: 320, lang: 'ar' }),
      visit(browser, base, { width: 1280, height: 800, lang: 'en' }),
    ]);
  } finally { await browser.close(); game.closeAllConnections(); game.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
