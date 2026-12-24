// Optional local QA with Playwright and Chromium. Each viewport starts with a fresh browser profile.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { chromium } = require('playwright');

async function arrival(page, base) {
  // The game comes first: Home's guide points at Play, with no film and no language screen in front of it.
  await page.goto(base);
  await page.locator('#tour-title:focus').waitFor();
  assert.equal(await page.locator('#intro:not([hidden]), .first-language').count(), 0);
  // In calm mode the very first measurement must use Home's padding, even
  // if the language screen was narrower a frame earlier.
  const play = await page.locator('.home-sky .btn.go').boundingBox();
  const ring = await page.locator('.tour-ring').boundingBox();
  assert.ok(play && ring && ring.x < play.x && ring.y < play.y &&
    ring.x + ring.width > play.x + play.width && ring.y + ring.height > play.y + play.height);
  assert.equal(await page.locator('.home-words h1 + .pl-land').count(), 1);
  assert.equal(await page.locator('.guides a[href]').count(), 14);
  assert.deepEqual(await page.locator('.guides .guide-head').allTextContents(), ['Play', 'My worlds', 'Community', 'DAO', 'Learn']);
  await page.keyboard.press('Escape');
  // The opening film waits one press away on Home.
  await page.getByRole('button', { name: 'Opening film', exact: true }).click();
  assert.equal(await page.locator('#intro .film-sound').getAttribute('aria-pressed'), 'false');
  assert.equal(await page.locator('.film-steps .film-step').count(), 5);
  assert.equal(await page.locator('.film-steps .now').count(), 1);
  assert.equal(await page.locator('.film-next').getAttribute('aria-description'), 'Pip the Bot is coming.');
  await page.locator('#intro .film-exit').click();
  await page.locator('#intro').waitFor({ state: 'hidden' });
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
  assert.equal(await page.locator('.home-words h1 + .pl-land').count(), 1);
  assert.equal(await page.locator('.tour-card, #intro:not([hidden])').count(), 0);
  await page.locator('.home-players button').first().click();
  // There is no practice round: a guest chooses or makes a player first.
  await page.locator('.view-who').getByText('New player', { exact: true }).waitFor();
  assert.equal(await page.locator('.practice-board, #year').count(), 0);
  await page.goBack();
  await page.locator('.view-home').waitFor();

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

  // How to play is the short film in eight scenes; the little book keeps its own address.
  await page.locator('.guides a[href="#learn"]').click();
  await page.locator('.view-learn .explainer-dot').nth(7).waitFor();
  assert.equal(await page.locator('.practice-host, .pp-gate').count(), 0, 'no practice board');
  await page.goto(base + '#howto');
  await page.locator('[data-chapter=play]').waitFor();
  await chapters(page);
  await page.evaluate(() => localStorage.setItem('gol.introduced', '["games","gallery","leaderboard","friends","stations"]')); // their first-visit cards have a check of their own
  await page.goto(base + '#stations');
  const stamps = page.locator('.station-jump');
  await stamps.first().waitFor();
  assert.equal(await stamps.count(), 12);
  for (let i = 0; i < 12; i++) {
    const stamp = stamps.nth(i);
    const target = await stamp.getAttribute('aria-controls');
    await stamp.press('Enter');
    const card = page.locator('#' + target);
    assert.ok(await card.isVisible());
    assert.equal(await page.locator('.station:visible').count(), 1, 'one station at a time');
    assert.equal(await page.locator('.station-jump[aria-pressed="true"]').getAttribute('aria-controls'), target);
    assert.ok(await stamp.evaluate(node => document.activeElement === node));
  }
  await page.goto(base + '?slow=1#finale');
  await page.locator('.film-heroes').click();
  await page.locator('.hero-row').first().click();
  const link = await page.locator('dialog[open] .hero-site').getAttribute('href');
  assert.match(link, /\?slow=1#view-adults$/);
  await page.locator('.hero-all').click();
}

async function chapters(page) {
  const { BOOK } = await import('../public/book.js');
  const menu = page.locator('.book-index summary'), items = page.locator('.book-chapter');
  await menu.focus();
  await page.keyboard.press('Enter');
  assert.equal(await items.count(), BOOK.length);
  await items.first().focus();
  await page.keyboard.press('Escape');
  await page.locator('.book-index:not([open]) summary:focus').waitFor();
  for (const [i, chapter] of BOOK.entries()) {
    await menu.click();
    assert.ok((await items.nth(i).boundingBox()).height >= 44);
    await items.nth(i).click();
    await page.locator('#chapter-title:focus').waitFor();
    assert.equal(await page.locator('.book-page').getAttribute('data-chapter'), chapter.id);
    assert.equal(await page.locator('.book-chapter[aria-current] .book-number').textContent(), String(i + 1));
    assert.ok(await page.locator('#view').evaluate(view => view.scrollWidth <= view.clientWidth + 1));
    if (chapter.id === 'road') {
      assert.equal(await page.locator('.road-journey a').first().getAttribute('href'),
        'https://raven.gameoflife.digital/roadmap.html');
    }
  }
  await page.locator('#hud .arrow.prev').click();
  await page.locator('[data-chapter=friends]').waitFor();
  await page.locator('#hud .arrow.next').click();
  await page.locator('[data-chapter=thanks]').waitFor();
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
    for (const check of [arrival, timed]) {
      const phone = check === arrival, errors = [];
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
    console.log('Passed first arrival, guide replay, book chapters, sticker navigation, manual and timed credits, history and seven dedications.');
  } finally { await browser.close(); game.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
