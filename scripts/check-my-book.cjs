// Make a little book, played for real on Pip's books page: every choice changes the story, and it prints on one folding sheet.
// Run: node scripts/check-my-book.cjs [folder for pictures and the PDF]
// It needs Playwright with Chromium. Nothing goes to the network: every other address is refused.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

const root = path.join(__dirname, '..', 'playground'), folder = process.argv[2];
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', webp: 'image/webp' };
const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const PAGE = 'https://malign.me/pip-books.html#my-book';

(async () => {
  const browser = await chromium.launch();
  const visit = async (options = {}, kept = {}, without = '') => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...options }), page = await context.newPage(), errors = [];
    await context.addInitScript((all) => {
      for (const [k, v] of Object.entries(all)) localStorage.setItem(k, v);
      Object.assign(window, { printed: 0 });
      window.print = () => { /** @type {any} */ (window).printed++; };
    }, { 'pip.age': 'kids', 'pip.asked': new Date().toISOString().slice(0, 10), ...kept });
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url()), file = path.join(root, url.pathname);
      if (url.hostname !== 'malign.me' || !fs.existsSync(file) || without && file.endsWith(without)) return route.abort();
      return route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file).slice(1)] || 'text/plain', headers: { 'Content-Security-Policy': CSP } });
    });
    page.on('pageerror', (error) => { if (!/ViewTransition/.test(error.message)) errors.push(error.message); });
    page.on('console', (line) => { if (/Content Security/.test(line.text())) errors.push(line.text()); });
    await page.goto(PAGE);
    return { page, async done() { assert.deepEqual(errors, []); await context.close(); } };
  };
  const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
  const LOOKS = /** @type {[string, object, Record<string, string>][]} */ ([
    ['desktop', {}, {}], ['phone', phone, {}], ['small', { viewport: { width: 320, height: 568 } }, {}],
    ['cream', phone, { 'pip.theme': 'cream', 'pip.christmas': `${new Date().getFullYear()}:off` }], ['arabic', phone, { 'pip.language': 'ar' }], ['german', { viewport: { width: 320, height: 568 } }, { 'pip.language': 'de' }],
  ]);
  await Promise.all([...LOOKS.map(async ([name, options, kept]) => {
    const { page, done } = await visit(options, kept), box = page.locator('#my-book');
    await box.waitFor();
    assert.equal(await page.locator('#my-book-tab').getAttribute('aria-current'), 'true');
    const pages = box.locator('.mb-page'), words = async () => (await pages.allInnerTexts()).join('\n');
    assert.equal(await pages.count(), 8);
    for (const [r, count] of [[0, 6], [1, 4], [2, 3]]) {
      const buttons = box.locator('.mb-row').nth(r).locator('button'), seen = new Set();
      assert.equal(await buttons.count(), count);
      for (let i = 0; i < count; i++) { await buttons.nth(i).click(); assert.equal(await buttons.nth(i).getAttribute('aria-pressed'), 'true'); assert.equal(await box.locator('.mb-row').nth(r).locator('[aria-pressed="true"]').count(), 1); seen.add(await words()); }
      assert.equal(seen.size, count, `${name}: every choice tells something else`);
    }
    await box.locator('.mb-row').nth(0).locator('button').nth(2).click();
    await box.locator('.mb-row').nth(1).locator('button').nth(name === 'cream' ? 1 : name === 'phone' ? 3 : 0).click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: nothing sticks out`);
    if (folder) { await page.waitForTimeout(400); await box.screenshot({ path: path.join(folder, `book-${name}.png`) }); }
    // The sheet is there only while it prints: every PDF ends with the browser's afterprint, and the next one needs its own tap.
    const press = () => page.evaluate(() => /** @type {HTMLElement} */ (document.querySelector('#my-book > .btn.go')).click());
    await box.locator('.btn.go').click();
    assert.equal(await page.evaluate(() => /** @type {any} */ (window).printed), 1);
    // On paper: one sheet, every page inside its eighth, and no word cut off.
    for (const format of ['A4', 'Letter']) {
      await press();
      assert.equal(await page.locator('.mb-sheet').count(), 1);
      const pdf = await page.pdf({ format, landscape: true, printBackground: false, preferCSSPageSize: false });
      assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length, 1, `${name}: one ${format} sheet`);
      if (folder && format === 'A4') fs.writeFileSync(path.join(folder, `book-${name}.pdf`), pdf);
    }
    await press();
    await page.emulateMedia({ media: 'print' });
    await page.setViewportSize({ width: 1123, height: 794 });
    const cut = await page.locator('.mb-sheet .mb-page').evaluateAll((all) => all.filter((one) => one.scrollHeight > one.clientHeight + 1 || one.scrollWidth > one.clientWidth + 1).map((one) => one.textContent));
    assert.deepEqual(cut, [], `${name}: no word is cut off on paper`);
    assert.equal(await page.locator('.mb-sheet .mb-page').count(), 8);
    const at = await page.locator('.mb-sheet .mb-page').evaluateAll((all) => all.map((one) => { const { left, top } = one.getBoundingClientRect(); return `${Math.round(left / innerWidth * 4)}${top > innerHeight / 3 ? 'b' : 't'}`; }));
    assert.deepEqual(at, name === 'arabic' ? ['3t', '3b', '2b', '1b', '0b', '0t', '1t', '2t'] : ['0t', '0b', '1b', '2b', '3b', '3t', '2t', '1t'], `${name}: the pages lie where the folds need them`);
    await page.evaluate(() => dispatchEvent(new Event('afterprint')));
    assert.equal(await page.locator('.mb-sheet').count(), 0);
    assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).filter((key) => /book/.test(key))), []);
    await done();
  }), (async () => { // a server that does not have the script yet
    const { page, done } = await visit({}, {}, 'my-book.js');
    assert.equal(await page.locator('#my-book-tab').isVisible(), false);
    assert.equal(await page.locator('#my-book').isVisible(), false);
    await done();
  })()]);
  await browser.close();
  console.log('The little book tells what was picked and prints on one sheet.');
})().catch((error) => { console.error(error); process.exit(1); });
