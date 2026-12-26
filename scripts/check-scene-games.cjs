// Optional local browser check. No real accounts, external hosts or services.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { chromium } = require('playwright');

const games = ['stars', 'rocket', 'flight', 'ai', 'music', 'family', 'pairs'];
// Games 8 to 14 have no film setting. They follow the seven on the shelf.
const arcade = ['falling', 'beat', 'mail', 'comet', 'seed'];
const extra = ['flappy', 'zodiac'];
const shelfGames = [...games, ...arcade, ...extra];
const modal = 'dialog.scene-game[open]';

async function films(page, base) {
  for (const kind of ['opening', 'credits', 'finale']) {
    await page.goto(base + (kind === 'opening' ? '' : '#' + kind));
    if (kind === 'opening') {
      // The game comes first; the opening film is one press away on Home.
      await page.locator('#tour-title:focus').waitFor();
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Opening film', exact: true }).click();
    }
    const play = page.locator('.film-game'), next = page.locator('.film-next');
    await play.waitFor();
    const chapters = await page.evaluate(async kind => (await import('./film.js')).chapters(kind), kind);
    for (const [index, chapter] of chapters.entries()) {
      assert.equal(await page.locator('.film-title').textContent(), chapter.title);
      assert.ok(await next.isEnabled(), 'skipping the game must always be possible');
      if (index + 1 < chapters.length) assert.equal(await next.textContent(), 'Next scene');
      await play.press('Enter');
      const dialog = page.locator(modal);
      await dialog.locator('.scene-board button').first().waitFor();
      const id = await dialog.getAttribute('data-game');
      assert.ok(games.includes(id), id);
      assert.ok((await play.textContent()).includes('Play game ' + (games.indexOf(id) + 1)), chapter.title);
      assert.equal(await play.getAttribute('data-game'), id);
      assert.equal(await dialog.locator('.scene-next').textContent(), await next.textContent());
      if (kind === 'opening') assert.equal(id, games[index]);
      if (kind === 'opening' && index === 0) await solve(dialog, id);
      if (index % 2) {
        // Moving on is always possible, even before the first move.
        await dialog.locator('.scene-next').click();
      } else {
        if (index === 0) await page.keyboard.press('Escape');
        else await dialog.locator('.scene-back').click();
        await dialog.waitFor({ state: 'hidden' });
        assert.equal(await page.locator('.film-title').textContent(), chapter.title);
        assert.equal(await play.evaluate(el => el === document.activeElement), true, 'focus returns to the game button');
        if (kind === 'opening' && index === 0) assert.match(await play.textContent(), /✓/);
        await next.click();
      }
    }
    await page.locator(kind === 'opening' ? '.view-home' : '.view-friends').waitFor();
    if (kind === 'opening') assert.equal(await page.locator('#intro:not([hidden]), .first-language').count(), 0);
  }
}

async function solve(dialog, id) {
  const click = (selector, index = 0) => dialog.locator(selector).nth(index).click();
  if (id === 'stars') {
    for (let i = 0; i < 5; i++) await dialog.locator('.lm-star').nth(i).press('Enter');
  } else if (id === 'rocket') {
    for (const part of ['engine', 'cabin', 'nose']) await click('[data-part=' + part + ']');
  } else if (id === 'flight') {
    for (let i = 0; i < 3; i++) await click('[data-route=meteor]');
    await dialog.locator('.sf-landed').waitFor();
    await click('.scene-replay');
    assert.equal(await dialog.locator('.sf-landed').count(), 0);
    for (let i = 0; i < 5; i++) await click('[data-route=clear]');
  } else if (id === 'ai') {
    for (let i = 0; i < 3; i++) {
      assert.equal(await dialog.locator('.sq-answer').count(), 3, 'every question has a middle answer');
      await click('.sq-answer', 2 - i);
      if (i < 2) await click('.sq-next');
    }
  } else if (id === 'music') {
    assert.equal(await dialog.locator('.lm-audio').getAttribute('aria-pressed'), 'false');
    await click('.lm-listen');
    assert.equal(await dialog.locator('.lm-window.lit').count(), 0, 'a still phrase for reduced motion');
    assert.equal(await dialog.locator('.lm-sequence').textContent(), '1324');
    await click('.lm-window', 0);
    await click('.lm-window', 1);
    await click('.lm-listen');
    assert.equal(await dialog.locator('.lm-progress .kept').textContent(), '1', 'a repeat keeps the right notes');
    for (const n of ['3', '2', '4']) await dialog.page().keyboard.press(n);
  } else if (id === 'family') {
    await click('.sq-companion', 1);
    await click('[data-seat="2"]');
    await click('[data-seat="2"]');
    assert.equal(await dialog.locator('.sq-gift').count(), 1, 'a duplicate recipient gets a gentle retry');
    await click('[data-seat="0"]');
    await click('[data-seat="1"]');
    assert.equal(await dialog.locator('.sq-gift').count(), 3);
    await dialog.locator('.sq-balanced').waitFor();
  } else {
    for (const tile of [1, 6, 2, 4, 3, 5]) await click('.lm-tile', tile - 1);
  }
  await dialog.page().locator(modal + '.is-done').waitFor();
}

async function shelf(page, base) {
  await page.goto(base + '#home');
  await page.locator('.gear').click();
  await page.locator('#nav a[href="#games"]').click();
  await page.locator('.scene-card').first().waitFor();
  assert.deepEqual(await page.locator('.scene-card').evaluateAll(cards => cards.map(c => c.dataset.game)), ['life', ...shelfGames]);
  // Changing categories must leave the same main game and restore all fourteen in their original order.
  const filters = page.locator('.scene-filters button');
  for (const [index, visible] of [[1, arcade], [2, games], [3, extra], [0, shelfGames]]) {
    await filters.nth(index).click();
    assert.equal(await filters.nth(index).getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('.scene-filter:visible').count(), 4);
    assert.deepEqual(await page.locator('.scene-card:visible').evaluateAll(cards => cards.map(c => c.dataset.game)), ['life', ...visible]);
  }
  const life = page.locator('.scene-card[data-game=life]');
  assert.equal(await life.locator('.scene-frame').count(), 5);
  assert.equal(await life.locator('.scene-go').textContent(), 'Play');
  await life.hover();
  assert.ok(await life.locator('.scene-frame').evaluateAll(frames => frames.every(f =>
    getComputedStyle(f).animationName === 'none')), 'the reduced-motion preview stays still');
  assert.equal(await page.locator('.scene-heading').isVisible(), true);
  assert.ok(await page.locator('.scene-shelf').evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'game shelf fits');
  const storage = () => page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
  const before = await storage();
  for (const [index, id] of games.entries()) {
    const card = page.locator('.scene-card[data-game=' + id + ']');
    const dialog = page.locator(modal);
    await card.click();
    await dialog.locator('.scene-board button').first().waitFor();
    assert.equal(await dialog.getAttribute('data-game'), id);
    assert.equal(await dialog.locator('.scene-number').textContent(), 'Game ' + (index + 1) + ' / ' + shelfGames.length);
    assert.deepEqual(await dialog.locator('.scene-trail span').evaluateAll(stops =>
      stops.map(s => s.classList.contains('scene-current'))), shelfGames.map(game => game === id));
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), id + ' fits on a phone');
    await solve(dialog, id);
    await dialog.locator('.scene-replay').click();
    assert.equal(await page.locator(modal + '.is-done').count(), 0);
    if (!index) {
      await dialog.locator('.scene-next').click();
      await page.locator(modal + '[data-game=rocket]').waitFor();
    }
    if (id === 'pairs') {
      // After game 7 the dialog moves on to game 8.
      await dialog.locator('.scene-next').click();
      await page.locator(modal + '[data-game=falling]').waitFor();
    }
    await dialog.locator('.scene-back').click();
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await card.evaluate(node => node === document.activeElement), true, 'focus returns to the game card');
  }
  for (const [offset, id] of arcade.entries()) {
    const card = page.locator('.scene-card[data-game=' + id + ']');
    const dialog = page.locator(modal);
    await card.click();
    await dialog.locator('.arcade-board button').first().waitFor();
    assert.equal(await dialog.getAttribute('data-game'), id);
    assert.equal(await dialog.locator('.scene-number').textContent(), 'Game ' + (8 + offset) + ' / ' + shelfGames.length);
    assert.match(await dialog.locator('.arcade-score').textContent(), /^Score \d+$/);
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), id + ' fits on a phone');
    await dialog.locator('.scene-back').click();
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await card.evaluate(node => node === document.activeElement), true, 'focus returns to the game card');
  }
  for (const [offset, id] of extra.entries()) {
    const card = page.locator('.scene-card[data-game=' + id + ']');
    const dialog = page.locator(modal);
    await card.click();
    await dialog.locator('.extra-stage button').first().waitFor();
    assert.equal(await dialog.locator('.scene-number').textContent(), 'Game ' + (13 + offset) + ' / ' + shelfGames.length);
    // Each opens its own window over the game dialog, and Escape returns to it.
    await dialog.locator('.extra-stage button').first().click();
    const own = page.locator(id === 'flappy' ? 'dialog.flappy[open]' : 'dialog.z-game[open]');
    await own.waitFor();
    await page.keyboard.press('Escape');
    await own.waitFor({ state: 'detached' });
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), id + ' fits on a phone');
    await dialog.locator(id === 'zodiac' ? '.scene-next' : '.scene-back').click();
    await dialog.waitFor({ state: 'hidden' });
  }
  assert.equal(await page.locator('.scene-card.is-done').count(), games.length);
  assert.ok(before === await storage(), 'no answers or activity saved');
  assert.equal((await page.context().cookies()).length, 0);
  await life.press('Enter');
  await page.locator('.view-new').waitFor();
  assert.equal(await page.locator('.practice-board, #year').count(), 0, 'a guest makes a player first');
}

async function timed(page, base) {
  await page.goto(base + '#games');
  const life = page.locator('.scene-card[data-game=life]');
  await life.hover();
  // Each hovered frame follows the previous one, with a single board visible at a time.
  await page.waitForFunction(() => document.querySelectorAll('.scene-frame').length === 5 &&
    [...document.querySelectorAll('.scene-frame')].map(f => getComputedStyle(f).opacity).join('') === '00001');
  await page.mouse.move(0, 0);
  assert.equal(await life.locator('.scene-frame').evaluateAll(frames =>
    frames.map(f => getComputedStyle(f).opacity).join('')), '10000');
  await page.clock.install();
  const melody = page.locator(modal + '[data-game=music]');
  await page.locator('.scene-card[data-game=music]').click();
  await melody.locator('.lm-listen').click();
  assert.equal(await melody.locator('.lm-window[aria-disabled=true]').count(), 4);
  await page.keyboard.press('1');
  assert.equal(await melody.locator('.lm-progress .kept').count(), 0, 'the windows wait while Pip plays');
  await page.clock.runFor(2700);
  assert.match(await melody.locator('.lm-status').textContent(), /^Your turn/);
  for (const n of ['1', '3', '2', '4']) await page.keyboard.press(n);
  assert.equal(await melody.locator('.lm-progress .kept').count(), 4);
  await page.keyboard.press('Escape');
  await page.goto(base + '#credits');
  await page.locator('.film-game').click();
  const title = await page.locator('.film-title').textContent();
  await page.clock.fastForward(120000);
  assert.equal(await page.locator('.film-title').textContent(), title, 'the film clock paused during a game');
  await page.locator(modal + ' .scene-next').click();
  await page.locator('.film-count').filter({ hasText: /^2 \/ / }).waitFor();
  await page.locator('.film-game').click();
  await page.goto(base + '#home');
  await page.locator('.view-home').waitFor();
  assert.equal(await page.locator(modal).count(), 0);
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
    for (const phone of [true, false]) {
      const errors = [];
      const page = await browser.newPage({ locale: 'en', serviceWorkers: 'block', reducedMotion: phone ? 'reduce' : 'no-preference',
        viewport: phone ? { width: 320, height: 640 } : { width: 1280, height: 800 } });
      await page.route('**/*', route => {
        const req = route.request(), url = new URL(req.url());
        // Chromium labels the SVG sprite and favicon as 'other'. No queries, APIs or data posts.
        const asset = url.pathname === '/' || /\.(?:js|css|svg|png|webp|avif|woff2|webmanifest)$/.test(url.pathname);
        if (url.origin + '/' === base && asset && !url.search && req.method() === 'GET') return route.continue();
        errors.push('Unexpected request outside the local assets');
        return route.abort();
      });
      page.on('pageerror', e => errors.push(e.message));
      page.setDefaultTimeout(10000);
      // The sections' first-visit cards have a check of their own (check-intros.cjs).
      await page.addInitScript(() => localStorage.setItem('gol.introduced', '["games","gallery","leaderboard","friends","stations"]'));
      if (phone) { await films(page, base); await shelf(page, base); }
      else await timed(page, base);
      assert.deepEqual(errors, []);
      await page.close();
    }
    console.log('Passed scene navigation, pause, replay, all seven games, games 8 to 14 on the shelf, both quizzes and local privacy checks.');
  } finally { await browser.close(); game.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
