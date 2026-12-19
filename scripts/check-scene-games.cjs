// Optional local browser check. No real accounts, external hosts or services.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { chromium } = require('playwright');

const games = ['stars', 'rocket', 'flight', 'ai', 'music', 'family', 'pairs'];
const extra = ['falling', 'beat', 'mail', 'comet', 'seed'];
const modal = 'dialog.scene-game[open]';

async function films(page, base) {
  for (const kind of ['opening', 'credits', 'finale']) {
    await page.goto(base + (kind === 'opening' ? '' : '#' + kind));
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
    await page.locator(kind === 'opening' ? '.first-language' : '.view-friends').waitFor();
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
      await click('.sq-answer', i % 2);
      if (i < 2) await click('.sq-next');
    }
  } else if (id === 'music') {
    assert.equal(await dialog.locator('.lm-audio').getAttribute('aria-pressed'), 'false');
    await click('.lm-listen');
    for (const pane of [1, 3, 2, 4]) await click('.lm-window', pane - 1);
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
  assert.deepEqual(await page.locator('.scene-card').evaluateAll(cards => cards.map(c => c.dataset.game)), [...games, ...extra]);
  assert.equal(await page.locator('#hud .next .arrow-label').textContent(), 'The Game of Life');
  const storage = () => page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
  const before = await storage();
  for (const [index, id] of games.entries()) {
    const card = page.locator('.scene-card[data-game=' + id + ']');
    const dialog = page.locator(modal);
    await card.click();
    await dialog.locator('.scene-board button').first().waitFor();
    assert.equal(await dialog.getAttribute('data-game'), id);
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), id + ' fits on a phone');
    await solve(dialog, id);
    await dialog.locator('.scene-replay').click();
    assert.equal(await page.locator(modal + '.is-done').count(), 0);
    if (!index) {
      await dialog.locator('.scene-next').click();
      await page.locator(modal + '[data-game=rocket]').waitFor();
    }
    await dialog.locator(id === 'pairs' ? '.scene-next' : '.scene-back').click();
    await dialog.waitFor({ state: 'hidden' });
  }
  assert.equal(await page.locator('.scene-card.is-done').count(), games.length);
  for (const [i, id] of extra.entries()) {
    const card = page.locator('.scene-card[data-game=' + id + ']');
    const title = await card.locator('.scene-card-title').textContent();
    assert.equal(await card.locator('.scene-card-number').textContent(), 'Game ' + (8 + i));
    await card.focus();
    await page.keyboard.press('Enter');
    const dialog = page.locator('.pa-dialog[open]');
    await dialog.locator('[data-mode=solo]').waitFor();
    assert.equal(await dialog.locator('.pa-title').textContent(), title);
    assert.equal(await dialog.locator('.pa-sound').getAttribute('aria-pressed'), 'false');
    assert.equal(await dialog.getByRole('group', { name: 'Play alone' }).locator('button').count(), 3);
    assert.equal(await dialog.getByRole('group', { name: 'Opponent' }).locator('button').count(), 3);
    const together = dialog.getByRole('group', { name: 'Play together' });
    assert.equal(await together.locator('[data-mode=pass]').count(), 1);
    assert.equal(await together.getByRole('button', { name: 'Duet' }).count(), id === 'beat' ? 1 : 0);
    if (i % 2) await dialog.getByRole('button', { name: 'Back' }).click();
    else await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert.ok(await card.evaluate(node => document.activeElement === node), 'Closing returns to ' + id);
  }
  // The original arcade entry still has a separate shelf and passport.
  await page.locator('.scene-arcade').click();
  await page.locator('.pa-cover[data-game=beat]').click();
  await page.keyboard.press('Escape');
  await page.locator('.pa-cover[data-game=beat]').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.games-passport').click();
  assert.equal(await page.locator('.pa-stamp').count(), 12);
  await page.keyboard.press('Escape');
  await page.locator('.games-passport:focus').waitFor();
  assert.ok(before === await storage(), 'no answers or activity saved');
  assert.equal((await page.context().cookies()).length, 0);
  await page.locator('#hud .arrow.next').click();
  await page.locator('.view-practice #year').waitFor();
  assert.equal(await page.locator('.practice-board').count(), 0, 'side games cannot unlock the adult round');
}

async function timed(page, base) {
  await page.clock.install();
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
        const asset = url.pathname === '/' || /\.(?:js|css|svg|png|woff2|webmanifest)$/.test(url.pathname);
        if (url.origin + '/' === base && asset && !url.search && req.method() === 'GET') return route.continue();
        errors.push('Unexpected request outside the local assets');
        return route.abort();
      });
      page.on('pageerror', e => errors.push(e.message));
      page.setDefaultTimeout(10000);
      if (phone) { await films(page, base); await shelf(page, base); }
      else await timed(page, base);
      assert.deepEqual(errors, []);
      await page.close();
    }
    console.log('Passed scene navigation, pause, replay, all twelve game doors, both quizzes and local privacy checks.');
  } finally { await browser.close(); game.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
