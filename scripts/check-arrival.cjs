// Optional local QA with Playwright and Chromium. Each viewport starts with a fresh browser profile.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { chromium } = require('playwright');

async function arrival(page, base) {
  await page.goto(base);
  assert.equal(await page.locator('#intro .film-sound').getAttribute('aria-pressed'), 'false');
  await page.locator('#intro .film-exit').click();
  await page.locator('.first-language .language-continue').click();
  await page.locator('#tour-title:focus').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.home-tour').click();
  const { width, height } = page.viewportSize();
  for (let i = 1; i <= 4; i++) {
    assert.equal(await page.locator('#tour-count').textContent(), i + ' / 4');
    const card = await page.locator('.tour-card').boundingBox();
    assert.ok(card.x >= 0 && card.y >= 0 && card.x + card.width <= width && card.y + card.height <= height);
    await page.locator('.tour-row .primary').click();
  }
  await page.locator('.home-tour:focus').waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('gol.toured')), null, 'drawing guide remains available');
  await page.reload();
  await page.locator('.home-again').waitFor();
  assert.equal(await page.locator('.tour-card, #intro:not([hidden])').count(), 0);

  await page.locator('.guides a[href="#credits"]').click();
  await page.locator('.film-exit').click();
  await page.locator('.view-home').waitFor();
  await page.locator('.guides a[href="#credits"]').click();
  await page.locator('.film-script summary').first().click();
  await page.locator('.film-jump').last().click();
  assert.equal(await page.locator('.film-next').textContent(), 'Unsung Heroes');
  await page.locator('.film-next').click();
  await page.locator('.view-friends').waitFor();
  await page.goBack();
  await page.locator('.view-home').waitFor();

  await page.goto(base + '?slow=1#finale');
  await page.locator('.film-heroes').click();
  await page.locator('.hero-row').first().click();
  const link = await page.locator('dialog[open] .hero-site').getAttribute('href');
  assert.match(link, /#view-seniors$/);
  await page.locator('.hero-all').click();
}

async function navigation(page, base) {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(base + '?slow=1#howto');
  await page.locator('.view-manual').waitFor();
  assert.equal(await page.title(), 'How to play · Violet Night');
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('#skip-view:focus').count(), 1);
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#view:focus').count(), 1);
  assert.equal(new URL(page.url()).hash, '#howto');
  await page.locator('.gear').press('Enter');
  const drawer = page.locator('#nav.open');
  assert.equal(await drawer.locator('[aria-current=page]').getAttribute('href'), '#howto');
  assert.equal(await drawer.locator('a[href^="community.html"]').getAttribute('href'), 'community.html?slow=1');
  assert.equal(await drawer.locator('a[href^="community.html"]').getAttribute('data-tip'), (await import('../public/handbook.js')).handbookText('nav.community'));
  assert.equal(await drawer.locator('.nav-age').count(), 4);
  assert.ok(await drawer.locator('.nav-ages').evaluate(n => n.getBoundingClientRect().bottom <= innerHeight));
  assert.ok(await drawer.evaluate(n => n.scrollWidth <= n.clientWidth + 1));
  await drawer.locator('.lang-menu summary').press('Enter');
  await page.keyboard.press('Escape');
  await drawer.locator('summary:focus').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.gear:focus').waitFor();
  assert.ok(await page.locator('#tip').isHidden());
  await page.keyboard.press('Enter');
  await drawer.locator('.tune').press('Enter');
  await page.locator('#slow-toggle').focus();
  assert.match(await page.locator('#slow-toggle').getAttribute('aria-describedby'), /\bslow-note\b/);
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('#slow-toggle').getAttribute('aria-describedby'), 'slow-note');
  await page.keyboard.press('Escape');
  await page.goto(base + '?slow=1#pip');
  await page.locator('.view-pip').waitFor();
  assert.equal(await page.locator('#nav a, .gear, #skip-view:visible').count(), 0);
}

async function timed(page, base) {
  await page.clock.install();
  for (const kind of ['credits', 'finale']) {
    await page.goto(base + '#' + kind);
    await page.locator('.view-' + kind + ' .film').waitFor();
    assert.equal(await page.locator('.tour-card, #intro:not([hidden])').count(), 0);
    // Advance one chapter per frame. A single time jump would exercise just one animation callback.
    const chapters = await page.evaluate(async kind => (await import('./film.js')).chapters(kind), kind);
    for (const { title, seconds } of chapters) {
      assert.equal(await page.locator('.film-title').textContent(), title);
      await page.clock.fastForward(seconds * 1000 + 100);
    }
    await page.locator('.view-friends').waitFor();
    assert.equal(new URL(page.url()).hash, '#friends');
    await page.clock.fastForward(3500);
    assert.equal(await page.locator('dialog.hero-reader[open]').count(), 0);
  }
  const { HEROES } = await import('../crossroads/heroes.js');
  const names = HEROES.map(hero => hero.who);
  const rows = page.locator('.hero-row'), reader = page.locator('dialog.hero-reader');
  assert.equal(await rows.count(), 7);
  await rows.first().click();
  await page.clock.fastForward(10000); // reading a name never starts the slideshow
  const wishes = new Set();
  for (const [i, name] of names.entries()) {
    if (i) await reader.locator('.hero-next').click();
    assert.equal(await reader.locator('.hero-name').textContent(), name);
    assert.equal(await reader.locator('.hero-site').getAttribute('href'), 'https://malign.io/hero-' + HEROES[i].key + '.html#view-adults');
    wishes.add(await reader.locator('.hero-wish p').innerText());
  }
  assert.ok(wishes.size === names.length && !wishes.has(''));
  await reader.locator('.hero-prev').click();
  assert.equal(await reader.locator('.hero-name').textContent(), names.at(-2));
  await reader.locator('.hero-all').click();
  await reader.waitFor({ state: 'hidden' });
  await rows.nth(2).click();
  await reader.locator('.hero-watch').click();
  await page.clock.fastForward(9000);
  assert.equal(await reader.locator('.hero-name').textContent(), names[3]);
  await page.keyboard.press('ArrowLeft');
  await page.clock.fastForward(9000);
  assert.equal(await reader.locator('.hero-name').textContent(), names[2]);
  await page.keyboard.press('Escape');
  await reader.waitFor({ state: 'hidden' });
  assert.equal(await rows.nth(2).evaluate(row => document.activeElement === row), true);
}

async function run() {
  const { createServer } = await import('../server/server.js');
  const game = createServer({ dbPath: ':memory:', pipWriter: null, pipChat: null });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP localhost 127.0.0.1, MAP * ~NOTFOUND'],
  });
  try {
    await new Promise((resolve, reject) => game.once('error', reject).listen(0, '127.0.0.1', resolve));
    const base = 'http://localhost:' + game.address().port + '/';
    for (const check of [arrival, navigation, timed]) {
      const phone = check !== timed, errors = [];
      const page = await browser.newPage({ locale: 'en', serviceWorkers: 'block',
        reducedMotion: phone ? 'reduce' : 'no-preference', viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 } });
      await page.route('**/*', route => {
        if (route.request().url().startsWith(base)) return route.continue();
        errors.push('Unexpected request outside the local app');
        return route.abort();
      });
      page.on('pageerror', e => errors.push(e.message));
      page.setDefaultTimeout(10000);
      await check(page, base);
      assert.deepEqual(errors, []);
      await page.close();
    }
    console.log('Passed first arrival, guide replay, keyboard navigation, manual and timed credits, history and seven dedications.');
  } finally { await browser.close(); game.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
