// Optional browser QA. Serve the checkout's public pages from local fixtures only.
// Run node scripts/check-senate.cjs with Playwright available. PIP_BROWSER can also be firefox or webkit.
const assert = require('node:assert/strict');
const tellYear = require('./tell-year.cjs');
const fs = require('node:fs');
const { resolve, sep } = require('node:path');
const origin = 'https://senate.example.invalid';
const assets = resolve(__dirname, '../public');
const engine = process.env.PIP_BROWSER || 'chromium';
assert(['chromium', 'firefox', 'webkit'].includes(engine));

async function check(browser, width, height, large) {
  const page = await browser.newPage({ viewport:{width,height}, locale:'de-DE', serviceWorkers:'block',
    colorScheme:large ? 'dark' : 'light', reducedMotion:'reduce' });
  page.setDefaultTimeout(10000);
  const el = selector => page.locator(selector);
  const issues = [];
  page.on('pageerror', e => issues.push(e.name));
  await page.route('**/*', route => {
    const req = route.request(), url = new URL(req.url()), file = resolve(assets, '.' + url.pathname);
    if (url.origin === origin && req.method() === 'GET' && file.startsWith(assets + sep) &&
        fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({ path:file });
    if (url.origin === origin && url.pathname === '/favicon.ico') return route.fulfill({status:204});
    // public/flags.js asks once whether the site has pages in this language. Here it has none.
    if (url.origin === origin && /^\/[a-z]{2}\/wolf\.svg$/.test(url.pathname)) return route.fulfill({status:404});
    issues.push('Unexpected request ' + req.method() + ' ' + req.url());
    return route.abort();
  });
  const pick = el('#senate-language');
  const view = large ? '1' : '0';
  const inspect = async (path, lang, size = view) => {
    await page.waitForURL(u => u.pathname === '/' + path + '.html');
    await el('#age-door').waitFor();
    await tellYear(page);
    await pick.waitFor();
    // The page is English until the words of its language have arrived.
    await page.locator('html[lang="' + lang + '"]').waitFor();
    assert.equal(await pick.inputValue(), lang);
    assert.equal(await el('html').getAttribute('lang'), lang);
    assert.equal(await el('html').getAttribute('dir'), lang === 'ar' ? 'rtl' : 'ltr');
    assert.equal(await el('html').evaluate(e => e.classList.contains('slow')), size === '1');
    assert(await page.evaluate(() => [...document.links].every(a => {
      const url = new URL(a.href);
      return !url.searchParams.has('extra') && (!url.searchParams.has('lang') ||
        (url.origin === location.origin && /^\/(senate|senator-[a-z]+)\.html$/.test(url.pathname)));
    })));
    assert(await page.evaluate(() => !localStorage.length && !sessionStorage.length && !document.cookie));
  };

  await page.goto(origin + '/senate.html?extra=sample&slow=' + view);
  await inspect('senate', 'de');
  assert.equal(await el('#senate-language option').count(), 35);
  assert.equal(await el('.s-seats li').count(), 27);
  await pick.selectOption('en');
  await page.reload();
  await inspect('senate', 'en');
  await el('.s-seats [href*="senator-law.html"]').press('Enter');
  await inspect('senator-law', 'en');
  await pick.selectOption('ar');
  // The links change language once the Arabic words have arrived.
  await page.locator('html[lang="ar"]').waitFor();
  await el('.views > summary').press('Enter');
  const opposite = large ? '0' : '1';
  await el('a[data-slow="' + opposite + '"]').press('Enter');
  await inspect('senator-law', 'ar', opposite);
  await el('.views > summary').press('Enter');
  await el('a[data-slow="' + view + '"]').press('Enter');
  await inspect('senator-law', 'ar');
  await page.keyboard.press('ArrowLeft');
  await inspect('senator-politics', 'ar');
  await page.keyboard.press('ArrowRight');
  await inspect('senator-law', 'ar');
  await el('.pip-menu-open').press('Enter');
  await el('.pip-menu [href*="senate.html"]').press('Enter');
  await inspect('senate', 'ar');
  await el('.s-seats [href*="senator-law.html"]').press('Enter');
  await inspect('senator-law', 'ar');
  await el('#senate-main a[href*="dao.html"]').press('Enter');
  await page.locator('#age-door').waitFor();
  await tellYear(page);
  const field = el('#field');
  await field.waitFor();
  assert.equal(await field.inputValue(), 'law');
  const current = el('#seats a[aria-current]');
  await current.press('ArrowRight');
  await page.waitForFunction(() => document.getElementById('field').value === 'politics');
  assert.equal(await current.evaluate(e => e === document.activeElement), true);
  assert.equal(await el('#seats a[tabindex="0"]').count(), 1);
  const count = await field.locator('option').count();
  assert.equal(count, 27);
  for (let index = 0; index < count; index++) {
    const [key] = await field.selectOption({index});
    await page.waitForFunction(k => document.querySelector('#seats [aria-current]')?.hash === '#senate-' + k, key);
    const link = el('#seat a[href*="senator-"]');
    assert.equal(await link.getAttribute('href'), 'senator-' + key + '.html' + (large ? '?slow=1' : ''));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, key);
    assert(await el('#seats a,#field,#seat a').evaluateAll(nodes => nodes.every(node => {
      const box = node.getBoundingClientRect();
      return box.width >= 44 && box.height >= 44 && box.left >= 0 && box.right <= innerWidth;
    })), key);
  }
  await el('#seat a[href*="senator-"]').press('Enter');
  await inspect('senator-future', 'de');
  assert.deepEqual(issues, []);
  await page.close();
  console.log(width + 'px passed. Language, reading size, previous and next, keyboard focus and all 27 field links.');
}

(async () => {
  const type = require('playwright')[engine];
  const executablePath = engine === 'chromium'
    ? process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
    : type.executablePath();
  const browser = await type.launch({ executablePath });
  try {
    await check(browser, 320, 640, true);
    await check(browser, 390, 844, false);
    await check(browser, 1440, 960, false);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
