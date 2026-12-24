// Optional browser check: node scripts/check-adult-books.cjs [folder for pictures], with Playwright and Chromium.
// Pip's books for 18 and over, from the closed shelf on the garden's page to a download by a signed-in adult.
// The real server with the real English book from ADULT_BOOKS_DIR and a made-up account, on this computer only.
const assert = require('node:assert/strict');
const { createHash, randomBytes } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..'), pictures = process.argv[2];
const sha = (value) => createHash('sha256').update(value).digest('hex');
const SIZES = [[320, 640], [568, 320], [1280, 800]];

async function garden(browser, origin) {
  for (const [width, height] of SIZES) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(origin + '/pip-books.html#age-65');
    const get = page.locator('.book-actions a').first();
    for (const book of ['heart', 'grown', 'roof', 'little']) {
      await page.locator(`.book-trio [data-book="${book}"]`).click();
      assert.equal(await get.getAttribute('href'), 'https://malign.io/#adults-books', book);
      assert.match(await get.textContent(), /through Mars/);
      assert.match(await page.locator('#book-size').textContent(), /18 and over/);
      assert.equal(await page.locator('#book-language').isVisible(), false);
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'horizontal overflow at ' + width);
    if (pictures) await page.screenshot({ path: path.join(pictures, `garden-${width}.png`), fullPage: true });
    await page.locator('.book-trio [data-book="still"]').click();
    assert.match(await get.getAttribute('href'), /books\/Still-Dreaming-13-to-17-EN\.pdf$/, 'an open book opens again');
    assert.equal(await get.textContent(), 'Get PDF');
    assert.equal(await page.locator('#book-language').isVisible(), true);
    assert.equal(await page.locator('a[href*="Grown-ups-"], a[href*="Kids-at-Heart-"], a[href*="Rooftop-"], a[href*="Little-Book-of-Pip-EN"]').count(), 0);
    assert.deepEqual(errors, []);
    await page.close();
  }
}

async function game(browser, origin, tokens) {
  for (const [width, height] of SIZES) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, serviceWorkers: 'block', acceptDownloads: true });
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => errors.push(e.message));
    const button = (name) => page.getByRole('button', { name, exact: true });
    const door = async () => {
      const year = page.locator('[data-door="year"]');
      if (await year.isVisible()) { await year.fill('1980'); await page.locator('[data-door="next"]').click(); }
    };
    // The card belongs to its own screen, and shows on no other.
    await page.goto(origin + '/books.html');
    await door();
    assert.equal(await page.locator('#pip-18').isVisible(), false);
    const enter = async () => {
      await page.goto('about:blank');
      await page.goto(origin + '/books.html#pip-18');
      await door();
      await button('Choose your player').click();
    };
    await enter();
    await button('Sign in to the game').waitFor();
    if (pictures) await page.locator('#pip-18').screenshot({ path: path.join(pictures, `sign-in-${width}.png`) });
    await page.evaluate(async (players) => {
      const { store } = await import('./store.js'), { makePin } = await import('./security.js');
      for (const [name, session] of players) Object.assign(store.create(name, 'ok', 'human', '25-44'), { session, pin: await makePin('4826') });
      store.save();
    }, Object.entries(tokens));
    const open = async (name) => {
      await enter();
      await button(name).click();
      await page.getByLabel('PIN').fill('4826');
      await button('Show the books').click();
      assert.equal(await page.locator('#adult-book').count(), 0, 'nothing opens without the statement');
      await page.locator('#pip-18').getByLabel('I am 18 or older').check();
      await button('Show the books').click();
      await page.locator('#adult-book').waitFor();
    };
    await open('Password');
    await button('Download the book (PDF)').click();
    await page.getByText('Sign in with Google or with your e-mail to read this book.').waitFor();
    await open('Google');
    const [file] = await Promise.all([page.waitForEvent('download'), button('Download the book (PDF)').click()]);
    assert.equal(file.suggestedFilename(), 'Pip-for-Grown-ups-EN.pdf');
    assert.equal(sha(fs.readFileSync(await file.path())), tokens.fingerprint);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'horizontal overflow at ' + width);
    if (pictures) await page.locator('#pip-18').screenshot({ path: path.join(pictures, `books-${width}.png`) });
    await page.reload();
    await door();
    await button('Choose your player').waitFor();
    assert.equal(await page.locator('#adult-book').count(), 0, 'a reload asks again');
    assert.deepEqual(errors, []);
    await context.close();
  }
}

(async () => {
  const { createServer } = await import('../server/server.js'), { createSqliteStore } = await import('../server/storage/sqlite.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adult-books-'));
  const listen = (server) => new Promise((done) => server.listen(0, '127.0.0.1', () => done('http://127.0.0.1:' + server.address().port)));
  const closing = [];
  let browser;
  try {
    // The real file when ADULT_BOOKS_DIR names its folder: the server sends nothing but the pinned bytes.
    const books = process.env.ADULT_BOOKS_DIR;
    assert.ok(books, 'Set ADULT_BOOKS_DIR to the folder with Pip-for-Grown-ups-EN.pdf');
    fs.mkdirSync(path.join(dir, 'adult'));
    fs.copyFileSync(path.join(books, 'Pip-for-Grown-ups-EN.pdf'), path.join(dir, 'adult/Pip-for-Grown-ups-EN.pdf'));
    const store = createSqliteStore({ dbPath: ':memory:' }), at = new Date().toISOString(), tokens = {};
    for (const [name, mfa] of [['Google', 'google'], ['Password', 'password']]) {
      const id = 'acc-' + mfa, token = randomBytes(32).toString('base64url');
      await store.saveAccount({ id, subHash: 'sub-' + mfa, tag: sha(mfa).slice(0, 16), userId: null, human: 'unchecked', humanAt: null, mfa, createdAt: at, lastAt: at, team: null, wallet: null });
      await store.saveSession({ hash: sha(token), accountId: id, expiresAt: new Date(Date.now() + 3600000).toISOString() });
      tokens[name] = token;
    }
    Object.defineProperty(tokens, 'fingerprint', { value: sha(fs.readFileSync(path.join(dir, 'adult/Pip-for-Grown-ups-EN.pdf'))) });
    const server = createServer({ store, pipWriter: null, pipChat: null, nicknames: undefined, booksDir: dir });
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' };
    const plain = require('node:http').createServer((req, res) => {
      const file = path.join(root, 'playground', path.basename(new URL(req.url, 'http://x').pathname));
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
      res.end(fs.readFileSync(file));
    });
    closing.push(server, plain);
    if (pictures) fs.mkdirSync(pictures, { recursive: true });
    const [gameSite, gardenSite] = [await listen(server), await listen(plain)];
    browser = await chromium.launch();
    await garden(browser, gardenSite);
    await game(browser, gameSite, tokens);
    console.log('ok: closed in the garden, open to a signed-in adult who says so, at ' + SIZES.map((s) => s.join(' × ')).join(', '));
  } finally {
    await browser?.close();
    for (const server of closing) server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
