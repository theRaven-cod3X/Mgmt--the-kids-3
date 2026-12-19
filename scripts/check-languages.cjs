// Optional local browser check. No real device region, user, backend or external request.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { chromium, firefox, webkit } = require('playwright');

async function visit(browser, base, locale, width, height, slow = false) {
  const page = await browser.newPage({ locale, viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    if (route.request().url().startsWith(base)) return route.continue();
    errors.push('Request outside the local app');
    return route.abort();
  });
  const locate = selector => page.locator(selector);
  const fit = async () => assert.ok(await locate('#view').evaluate(view =>
    view.scrollWidth <= view.clientWidth + 1 && [...view.querySelectorAll('.lingo-tile')].every(tile =>
      tile.scrollWidth <= tile.clientWidth + 1 && tile.getBoundingClientRect().height >= 44)));
  try {
    await page.goto(base + (slow ? '?slow=1' : ''));
    await locate('.film-exit').click();
    await locate('.first-language .language-continue').waitFor();
    assert.equal(await locate('html').getAttribute('lang'), locale.slice(0, 2));
    assert.equal(await locate('.lingo-tile').count() < 4, true);
    assert.equal(await locate('.lingo-dialog').count(), 0);
    await fit();
    const before = await page.evaluate(() => JSON.stringify(localStorage));
    await locate('.lingo-region').click();
    await locate('.lingo-dialog[open] .clay:focus').waitFor();
    await page.keyboard.press('Escape');
    await locate('.lingo-region:focus').waitFor();
    await page.keyboard.press('Enter');
    await locate('.lingo-dialog .primary').click();
    if (locale === 'en-SK') assert.equal(await locate('[data-language=sk]').count(), 1);
    await fit();
    await locate('.lingo-prev').click();
    if (slow) {
      await locate('.gear').click();
      await locate('#nav .lang-menu summary').click();
      assert.ok(await locate('#nav .lang-list button').count() <= 4);
      await locate('#nav .lang-list a[href="#language"]').click();
    } else await locate('.lingo-browse').click();
    await locate('#language-title:focus').waitFor();
    assert.equal(await locate('[data-group] .lingo-icon svg').count(), 13);
    await fit();
    await locate('[data-group="Slavic"]').press('Enter');
    await locate('#language-title:focus').waitFor();
    await fit();
    assert.equal(await locate('[data-language="sk"] bdi[lang="sk"]').first().innerText(), 'Slovenčina');
    await locate('.lingo-prev').click();
    await locate('.lingo-search').fill('zz_unavailable');
    await locate('.lingo-field button').click();
    assert.equal(await locate('.lingo-search:focus').count(), 1);
    assert.equal(await locate('[data-group]:visible').count(), 13);
    await locate('.lingo-search').fill('slovencina');
    assert.equal(await locate('[data-language="sk"]').count(), 1);
    assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), before);
    await locate('[data-language="sk"]').click();
    await locate('#tour-title:focus').waitFor();
    assert.equal(await locate('html').getAttribute('lang'), 'sk');
    assert.equal(await page.evaluate(() => localStorage.getItem('gol.lang')), '"sk"');
    assert.equal(new URL(page.url()).hash, '#home');
    await page.reload();
    await locate('.view-home').waitFor();
    assert.equal(await locate('html').getAttribute('lang'), 'sk');
    assert.equal(await locate('.lingo-dialog,.first-language,#intro:not([hidden])').count(), 0);
    async function settingsIn(title, road) {
      await locate('.gear').click();
      await locate('#nav .tune').click();
      assert.equal(await locate('#settings-title').innerText(), title);
      assert.equal(await locate('.settings-roadmap').innerText(), road);
      assert.equal(await locate('.settings-roadmap').getAttribute('href'),
        'https://raven.' + (slow ? 'seniors.' : '') + 'gameoflife.digital/roadmap.html');
    }
    await settingsIn('Nastavenia', 'Cesta');
    await locate('.setting-links a[href="#language"]').click();
    await locate('[data-group="Semitic"]').click();
    await locate('[data-language=ar]').click();
    assert.equal(await locate('html').getAttribute('dir'), 'rtl');
    await fit();
    await locate('#language-title:focus').waitFor();
    await settingsIn('الإعدادات', 'خارطة الطريق');
    await page.keyboard.press('Escape');
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
}

async function check() {
  const { createServer } = await import('../server/server.js');
  const app = createServer({ dbPath: ':memory:', pipWriter: null });
  await new Promise((resolve, reject) => app.once('error', reject).listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + app.address().port + '/';
  try {
    for (const engine of [chromium, firefox, webkit]) {
      if (engine !== chromium && !process.argv.includes('--all')) continue;
      const browser = await engine.launch(engine === chromium ? {
        executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
        args: ['--disable-background-networking'],
      } : { executablePath: engine.executablePath() });
      try {
        await visit(browser, base, 'en-SK', 320, 568);
        await visit(browser, base, 'ar-EG', 390, 844);
        await visit(browser, base, 'de-AT', 1280, 850, true);
        console.log(engine.name(), 'OK on two phone sizes and a large-text desktop');
      } finally { await browser.close(); }
    }
  } finally { app.close(); }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
