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
    // The game comes first: no film and no language screen, the browser's language is already in use.
    await page.goto(base + (slow ? '?slow=1' : ''));
    await locate('#tour-title:focus').waitFor();
    assert.equal(await locate('#intro:not([hidden]), .first-language').count(), 0);
    assert.equal(await locate('html').getAttribute('lang'), locale.slice(0, 2));
    await page.keyboard.press('Escape');
    const before = await page.evaluate(() => JSON.stringify(localStorage));
    // The language menu sits in the top bar and leads to every language.
    await locate('.top .user .lang-menu summary').click();
    assert.ok(await locate('.top .user .lang-list button').count() <= 4);
    await locate('.top .user .lang-menu[open] a[href="#language"], .language-overlay .lingo-browse').click();
    await locate('.language-overlay [data-step="browse"]').waitFor();
    assert.equal(await locate('.language-overlay [data-group] .lingo-icon svg').count(), 13);
    await fit();
    await locate('.language-overlay [data-group="Slavic"]').press('Enter');
    await fit();
    assert.equal(await locate('.language-overlay [data-language="sk"] bdi[lang="sk"]').first().innerText(), 'Slovenčina');
    await locate('.language-overlay .lingo-bar .lingo-prev').click();
    await locate('.language-overlay .lingo-search').fill('zz_unavailable');
    await locate('.language-overlay .lingo-field button').click();
    assert.equal(await locate('.language-overlay .lingo-search:focus').count(), 1);
    assert.equal(await locate('.language-overlay [data-group]:visible').count(), 13);
    await locate('.language-overlay .lingo-search').fill('slovencina');
    assert.equal(await locate('.language-overlay [data-language="sk"]').count(), 1);
    assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), before);
    await locate('.language-overlay [data-language="sk"]').click();
    await locate('.language-overlay').waitFor({ state: 'detached' });
    await locate('html[lang=sk]').waitFor(); // the language arrives first
    assert.equal(await page.evaluate(() => localStorage.getItem('gol.lang')), '"sk"');
    assert.ok(['', '#home'].includes(new URL(page.url()).hash));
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
        'https://' + (slow ? 'crypto.' : 'raven.') + 'gameoflife.digital/roadmap.html');
    }
    await locate('.gear').click();
    const close = locate('#nav .drawer-close');
    await close.focus();
    let reachedRaven = false;
    for (let n = 0; n < 48; n++) {
      await page.keyboard.press('Shift+Tab');
      const current = await page.evaluate(() => {
        const node = document.activeElement;
        const box = node.getBoundingClientRect();
        const middle = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return { close: node.matches('#nav .drawer-close'), inMenu: !!node.closest('#nav'),
          raven: !!node.closest('[aria-label="Raven"]'), visible: node.contains(middle) };
      });
      if (current.close) break;
      assert.ok(current.inMenu && current.visible, 'focused menu item must clear the sticky header');
      reachedRaven ||= current.raven;
    }
    assert.ok(reachedRaven, 'reverse Tab reaches Raven');
    await page.keyboard.press('Escape');
    await locate('.gear:focus').waitFor();
    async function allLanguages() {
      await locate('.top .user .lang-menu summary').click();
      await locate('.top .user .lang-menu[open] a[href="#language"], .language-overlay .lingo-browse').click();
      await locate('.language-overlay [data-step="browse"]').waitFor();
    }
    await allLanguages();
    await page.keyboard.press('Escape');
    await locate('.top .lang-menu summary:focus').waitFor();
    await allLanguages();
    await locate('.lingo-bar .lingo-prev').click();
    await locate('.language-continue').click();
    await locate('.top .lang-menu summary:focus').waitFor();
    assert.ok(['', '#home'].includes(new URL(page.url()).hash));
    await allLanguages();
    await locate('[data-group="Slavic"]').click();
    await locate('[data-language="sk"]').click();
    await locate('.top .lang-menu summary:focus').waitFor();
    assert.equal(await locate('.language-overlay').count(), 0);
    await settingsIn('Nastavenia', 'Cesta');
    await locate('.setting-links a[href="#language"]').click();
    await locate('[data-group="Semitic"]').click();
    await locate('[data-language=ar]').click();
    await locate('html[lang=ar][dir=rtl]').waitFor(); // the language arrives first
    await fit();
    await locate('.top .lang-menu summary:focus').waitFor();
    assert.ok(['', '#home'].includes(new URL(page.url()).hash));
    assert.equal(await locate('.language-overlay').count(), 0);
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
