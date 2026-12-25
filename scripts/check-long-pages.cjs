// Optional local browser check. node scripts/check-long-pages.cjs [picture folder] [base commit]
// All requests use local files or fixed replies. No running site, account or API is needed.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const tellYear = require('./tell-year.cjs');

const root = path.resolve(__dirname, '..');
const [pictures, base] = process.argv.slice(2);
if (base) assert.match(base, /^[a-f0-9]{7,40}$/);
const origin = 'https://localhost';
const sizes = [[390, 844], [1280, 800], [320, 640], [568, 320], [820, 1024]];
const pages = ['wiki', 'tokenomics', 'forum', 'books'];
const settle = page => page.evaluate(async () => {
  await document.fonts.ready;
  await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
});

async function visit(browser, width, height, before, scripts = true, lang = 'en') {
  const page = await browser.newPage({ viewport: { width, height }, locale: lang, reducedMotion: 'reduce',
    serviceWorkers: 'block', javaScriptEnabled: scripts, colorScheme: lang === 'de' ? 'light' : 'dark' });
  await page.clock.setFixedTime(new Date(lang === 'ar' ? '2026-12-25T12:00Z' : '2026-06-10T12:00Z'));
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(5000);
  await page.route('**/*', route => {
    const url = new URL(route.request().url()), file = url.pathname.replace(/^\/(?:de\/|ar\/)?/, '');
    if (url.origin !== origin || route.request().method() !== 'GET' || !/^[\w.-]+(?:\/[\w.-]+)*$/.test(file))
      return route.abort();
    if (file === 'api/books') return route.fulfill({ json: { books: [] } });
    if (file.startsWith('api/books/reviews/')) return route.fulfill({ json: { count: 0, average: null, reviews: [] } });
    const asset = path.join(root, 'public', file);
    if (!fs.existsSync(asset) || !fs.statSync(asset).isFile()) return route.fulfill({ status: 404 });
    if (!before) return route.fulfill({ path: asset });
    const type = { js: 'text/javascript', html: 'text/html', css: 'text/css', woff2: 'font/woff2', svg: 'image/svg+xml',
      json: 'application/json', png: 'image/png', webp: 'image/webp' }[file.split('.').pop()];
    return route.fulfill({ body: execFileSync('git', ['show', base + ':public/' + file], { cwd: root, maxBuffer: 8 << 20 }), contentType: type });
  });
  const open = async (name, hash = '') => {
    // A new fragment alone would keep the page, and its answered age question, open.
    await page.goto('about:blank');
    await page.goto(origin + (lang === 'en' ? '/' : '/' + lang + '/') + name + '.html' + (lang === 'de' ? '?slow=1' : '') + hash);
    if (scripts) {
      await tellYear(page);
      await page.locator('body[data-year-told] nav[data-views]').waitFor({ state: 'attached' });
      await settle(page);
      if (!before) {
        const html = page.locator('html');
        assert.equal(await html.getAttribute('data-theme'), lang === 'de' ? 'day' : 'night');
        assert.equal(await html.getAttribute('data-xmas') !== null, lang === 'ar');
      }
    }
  };
  const measure = async name => {
    const [total, overflow, firstAction] = await page.evaluate(() => {
      const doc = document.documentElement, books = document.getElementById('books');
      const action = document.querySelector('.reading-map > summary, #browse a, #read-action a');
      return [doc.scrollHeight + (books ? Math.max(0, books.scrollHeight - books.clientHeight) : 0),
        doc.scrollWidth - innerWidth, action?.getBoundingClientRect().bottom];
    });
    console.log(before ? base : 'working', name, lang, width + '×' + height, total + 'px', (total / height).toFixed(2) + ' screens');
    if (!before) {
      assert.ok(overflow <= 1, name + ' overflow');
      assert.ok(firstAction > 0 && firstAction <= height, name + ' first action');
    }
    if (pictures && lang === 'en' && [390, 1280].includes(width))
      await page.screenshot({ path: path.join(pictures, [before ? 'before' : 'after', name, width].join('-') + '.png') });
  };
  try {
    for (const name of pages) {
      await open(name);
      if (!scripts) {
        assert.equal(await page.locator('[data-view][hidden]').count(), 0);
        await page.locator(({ wiki: '#glossary', forum: '#room-future', tokenomics: '#stage-b', books: '#signed-line' })[name]).waitFor();
        continue;
      }
      await measure(name);
      if (before) continue;
      for (const link of await page.locator('nav[data-reading] a').all()) {
        const map = page.locator('.reading-map:not([open]) > summary');
        if (await map.count()) await map.press('Enter');
        await link.press('Enter');
        await settle(page);
        assert.equal(await link.getAttribute('aria-current'), 'true');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, page.url());
      }
    }
    if (!before && scripts) {
      await open('forum', '#room-music');
      const room = page.locator('#room-music .f-topic[open]');
      await room.waitFor();
      assert.equal(await page.locator('[data-entries="rooms"] > li:not([hidden])').count(), 1);
      await room.locator('a[href="#rooms"]').press('Enter');
      await page.locator('.f-jump:not([hidden])').waitFor();
      await page.goBack();
      await room.waitFor();
      await page.goForward();
      await page.locator('.f-jump:not([hidden])').waitFor();
      await open('forum', '#topic-dukat');
      await page.locator('.f-topic[open] #topic-dukat').waitFor();
      await open('wiki', '#field-music');
      await page.locator('tbody:not([hidden]) #field-music').waitFor();
      await open('tokenomics', '#stage-b');
      await page.locator('#stage-b:not([hidden])').waitFor();
      await open('books', '#maya');
      assert.equal(await page.locator('#read-book').inputValue(), 'maya');
      await open('books', '#shelf-children');
      await page.locator('[data-directory] a[href="#pip-pets"]').press('Enter');
      await page.waitForFunction(() => document.getElementById('pip-pets')?.contains(document.activeElement)); // the book takes the focus first
      await page.locator('#pip-pets a[href="#reviews-pip-pets"]').press('Enter');
      await page.locator('#reviews-pip-pets .review-body [role=status]').waitFor();
      await page.goBack();
      await page.locator('#pip-pets a[href="#reviews-pip-pets"]').waitFor();
    }
    assert.deepEqual(errors, []);
  } finally { await page.context().close(); }
}

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || process.env.CHROME_BIN });
  try {
    if (base) for (const [width, height] of sizes.slice(0, 2)) await visit(browser, width, height, true);
    for (const [width, height] of sizes) await visit(browser, width, height, false);
    await visit(browser, 390, 844, false, false);
    for (const lang of ['de', 'ar']) await visit(browser, 390, 844, false, true, lang);
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error.message); process.exitCode = 1; });
