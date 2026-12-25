// Optional browser check of the book reviews: written on the bookshelf, let through in the back office, read on the shelf.
// The game's own server runs on loopback with databases in memory and a wallet made for the run. Nothing leaves the machine.
//   node scripts/check-book-reviews.cjs [folder for pictures]
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const path = require('node:path');
const { chromium } = require('playwright');
const tellYear = require('./tell-year.cjs');
const pictures = process.argv[2];

async function run() {
  const { createServer } = await import('../server/server.js');
  const { createOffice } = await import('../server/office.js');
  const { createSqliteStore } = await import('../server/storage/sqlite.js');
  const { publicKeyFor, addressOf, personalHash, signHash } = await import('../server/eth.js');
  const key = randomBytes(32), address = addressOf(publicKeyFor(key));
  const office = createOffice({ dbPath: ':memory:' });
  const server = createServer({ store: createSqliteStore({ dbPath: ':memory:' }), pipWriter: null, pipChat: null, nicknames: undefined,
    officeDomain: 'gameoflife.digital', owners: [address], office, bookPasses: new Map() });
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const errors = [];
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(null)));
    const origin = 'http://127.0.0.1:' + server.address().port;
    /** @param {object} options */
    const open = async (options) => {
      const context = await browser.newContext({ locale: 'en-GB', serviceWorkers: 'block', reducedMotion: 'reduce', deviceScaleFactor: 2, ...options });
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.route('**/*', (route) => route.request().url().startsWith(origin) || route.request().url().startsWith('blob:') ? route.continue() : (errors.push('Left the machine'), route.abort()));
      return page;
    };
    const fits = (page) => page.evaluate(() => [document.documentElement, ...document.querySelectorAll('#review-write, #reviews, .book, .review-card')].every((n) => n.scrollWidth <= n.clientWidth + 1));
    const focus = (page) => page.evaluate(() => document.activeElement?.id || document.activeElement?.textContent);
    const shot = async (page, name, target) => {
      assert.ok(await fits(page), name + ' fits its screen');
      if (!pictures) return;
      if (target) await page.locator(target).evaluate((n) => n.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await page.screenshot({ path: path.join(pictures, name + '.png') });
    };
    const unlock = async (page) => {
      await page.locator('.reader-cover').first().click();
      await page.locator('#read-book').selectOption('pip-pets');
      await page.locator('.reader-signs button').first().click();
      await page.locator('#read-review').click();
      await page.locator('#review-write').waitFor();
    };

    for (const [name, viewport, lang, theme] of [['phone', { width: 390, height: 844 }, 'en', 'dark'], ['small-phone', { width: 320, height: 640 }, 'de', 'light'],
      ['phone-on-its-side', { width: 568, height: 320 }, 'sk', 'dark'], ['arabic', { width: 390, height: 844 }, 'ar', 'dark'], ['computer', { width: 1280, height: 860 }, 'en', 'light']]) {
      const page = await open({ viewport, colorScheme: theme });
      const slow = name === 'small-phone' ? '&slow=1' : '';
      await page.goto(`${origin}/books.html?lang=${lang}${slow}`);
      await tellYear(page);
      await unlock(page);
      assert.equal(await focus(page), 'review-book');
      const before = office.reviews.counts().waiting;
      const status = page.locator('#review-status');
      await page.locator('#review-send').click();
      await status.and(page.locator('.bad')).waitFor();
      assert.equal(office.reviews.counts().waiting, before, 'no stars, nothing sent');
      for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
      assert.equal(await page.locator('.review-pick label.lit').count(), 4, 'the arrow keys pick four stars');
      await page.locator('#review-send').click();
      assert.equal(await focus(page), 'review-words');
      await page.locator('#review-words').fill('More at www.example.org');
      await page.locator('#review-send').click();
      await page.waitForFunction(() => document.activeElement?.id === 'review-words' && document.querySelector('#review-status.bad'));
      assert.equal(await page.locator('#review-words').inputValue(), 'More at www.example.org', 'the words stay after a refusal');
      await page.locator('#review-words').fill('x'.repeat(601));
      assert.equal(await page.locator('#review-count.bad').count(), 1);
      await page.locator('#review-words').fill(`Our dog listened to every page of it (${name}).`);
      await shot(page, name + '-write', '#review-write');
      // A lost connection keeps the words and says so.
      await page.route('**/api/books/reviews', (route) => route.abort(), { times: 1 });
      await page.locator('#review-send').click();
      await status.and(page.locator('.bad')).waitFor();
      assert.match(await page.locator('#review-words').inputValue(), /every page/);
      await page.locator('#review-send').click();
      await page.locator('#review-thanks').waitFor();
      assert.equal(await focus(page), 'review-thanks');
      await shot(page, name + '-thanks', '#review-write');
      assert.equal(office.reviews.counts().waiting, before + 1);
      await page.locator('#review-back').click();
      assert.equal(await focus(page), 'reader-title');
      // Nobody reads a waiting review, and leaving the book forgets the form.
      // Another shelf is another screen, and the open book waits on its own.
      await page.locator('.view-row a[href="#book-list"]').click();
      await page.locator('[data-directory] a[href="#pip-pets"]').click();
      await page.locator('#pip-pets .reviews a[href="#reviews-pip-pets"]').click();
      await page.locator('#pip-pets .review-body [role=status]').waitFor();
      await page.locator('.view-row a[href="#book-counter"]').click();
      await page.locator('#read-review').click();
      await page.locator('#review-words').fill('Half a thought');
      await page.locator('#read-reset').click();
      assert.equal(await page.locator('#review-write').isVisible(), false);
      assert.equal(await page.locator('#review-words').count(), 0);
      assert.equal(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }).includes('thought')), false);
      await page.context().close();
    }
    const again = office.reviews.add({ book: 'tayo', language: 'sk', stars: 2, words: 'Príliš veľa čísel na jeden večer, ale strana 27 stojí za to.' });
    assert.ok(again);

    for (const [name, viewport, theme] of [['office-phone', { width: 390, height: 844 }, 'dark'], ['office-small', { width: 320, height: 640 }, 'light'], ['office-computer', { width: 1280, height: 860 }, 'dark']]) {
      const page = await open({ viewport, colorScheme: theme });
      await page.exposeFunction('testSign', (hex) => '0x' + signHash(personalHash(Buffer.from(hex.slice(2), 'hex').toString('utf8')), key).toString('hex'));
      await page.addInitScript((account) => { window.ethereum = { request: async ({ method, params }) => method === 'eth_requestAccounts' ? [account] : window.testSign(params[0]) }; }, address);
      await page.goto(origin + '/office.html');
      await tellYear(page);
      await page.locator('#metamask').click();
      const cards = page.locator('#reviews .review-cards').first().locator('.review-card'), shown = page.locator('#reviews details .review-card');
      await cards.first().waitFor();
      const waiting = office.reviews.counts().waiting, open0 = office.reviews.counts().shown;
      assert.equal(await cards.count(), waiting);
      await shot(page, name, '#reviews');
      await cards.first().getByRole('button', { name: /^Show this review/ }).click();
      await page.waitForFunction((n) => document.querySelector('#reviews .review-cards').querySelectorAll('.review-card').length === n, waiting - 1);
      assert.deepEqual(office.reviews.counts(), { waiting: waiting - 1, shown: open0 + 1 });
      assert.match(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), /^Show this review/, 'the keyboard goes on to the next one');
      if (name === 'office-computer') {
        await page.locator('#reviews details summary').click();
        await shown.first().getByRole('button', { name: /^Hide/ }).click();
        await page.waitForFunction((n) => document.querySelectorAll('#reviews details .review-card').length === n, open0);
        const erase = cards.first().getByRole('button', { name: /^Erase/ });
        await erase.click();
        assert.equal(await focus(page), 'Keep it');
        await page.keyboard.press('Enter');
        assert.equal(office.reviews.counts().waiting, waiting, 'nothing is erased by one press');
        await erase.click();
        await page.route('**/api/office/reviews/*', (route) => route.abort(), { times: 1 });
        await page.getByRole('button', { name: 'Erase for good' }).click();
        await page.getByRole('button', { name: 'Reload the reviews' }).click();
        await cards.first().waitFor();
        assert.equal(office.reviews.counts().waiting, waiting);
        await erase.click();
        await page.getByRole('button', { name: 'Erase for good' }).click();
        await page.waitForFunction((n) => document.querySelector('#reviews .review-cards').querySelectorAll('.review-card').length === n, waiting - 1);
        assert.equal(office.reviews.counts().waiting, waiting - 1);
      }
      await page.context().close();
    }
    for (const r of office.reviews.list('waiting')) office.reviews.decide(r.id, 'shown');

    for (const [name, viewport, lang] of [['shelf-phone', { width: 390, height: 844 }, 'en'], ['shelf-arabic', { width: 320, height: 640 }, 'ar'], ['shelf-computer', { width: 1280, height: 860 }, 'sk']]) {
      const page = await open({ viewport, colorScheme: name === 'shelf-computer' ? 'light' : 'dark' });
      await page.goto(`${origin}/books.html?lang=${lang}`);
      await tellYear(page);
      await page.route('**/api/books/reviews/pip-pets', (route) => route.fulfill({ status: 503, json: {} }), { times: 1 });
      const box = page.locator('#pip-pets .reviews');
      await page.locator('.view-row a[href="#book-list"]').press('Enter');
      // The page moves the keyboard to the new screen a frame after each turn. Wait for that, then go on.
      const settled = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 50)))));
      const book = page.locator('[data-directory] a[href="#pip-pets"]');
      await book.waitFor();
      await settled();
      await book.press('Enter');
      const readReviews = box.locator('a[href="#reviews-pip-pets"]');
      await readReviews.waitFor();
      await settled();
      await readReviews.focus();
      await page.keyboard.press('Enter');
      await box.locator('.bad').waitFor();
      await box.locator('button').click();
      await box.locator('.review-list li').first().waitFor();
      assert.equal(await box.locator('.review-list li').count(), office.reviews.shown('pip-pets').count);
      assert.ok(await box.locator('h3').evaluate((n) => n === document.activeElement), 'the keyboard is back on the heading');
      await shot(page, name, '#pip-pets');
      await page.context().close();
    }
    assert.deepEqual(errors, []);
    console.log('Reviews: written, refused, kept after a lost connection, shown, hidden, erased and read. Passed.');
  } finally { await browser.close(); await new Promise((resolve) => server.close(() => resolve(null))); }
}
run().catch((error) => { console.error(error); process.exitCode = 1; });
