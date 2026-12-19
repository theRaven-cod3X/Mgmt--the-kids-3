// Optional browser QA. Serve the real youth and Mars pages from this checkout, with no external requests.
// Run with node scripts/check-garden.cjs and a local Playwright + Chromium installation.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');
// Same exact files Caddy shares with the two boards, never the adult entry point.
const arcadeAsset = /^\/arcade(?:(?:-(?:falling|beat|mail|comet|seed))?\.(?:css|js)|-(?:rules|art|classics|progress)\.js)$/;

const sites = {
  'malign.me': ['playground', 'kids.html'],
  'malign.tech': ['playground', 'teens.html'],
  'malign.io': ['crossroads', 'index.html'],
};

async function check(board, audience) {
  const page = await board.newPage({ viewport: {width: 390, height: 844}, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
  page.setDefaultTimeout(5000);
  const errors = [];
  let oldRoutes = false;
  page.on('console', message => { if (/content security policy/i.test(message.text())) errors.push(message.text()); });
  page.on('pageerror', err => errors.push(err.message));
  await page.route('**/*', route => {
    const req = route.request(), url = new URL(req.url()), dir = sites[url.hostname];
    if (dir && req.method() === 'GET' && /^\/(?:[\w.-]+\.(?:html|css|js|woff2|svg))?$/.test(url.pathname)) {
      if (oldRoutes && (arcadeAsset.test(url.pathname) || url.pathname === '/youth-arcade.js')) return route.fulfill({ status: 404 });
      const base = dir[0] === 'playground' && arcadeAsset.test(url.pathname) ? 'public' : dir[0];
      const file = join(__dirname, '..', base, url.pathname.slice(1) || dir[1]);
      if (existsSync(file)) {
        const headers = base === 'playground' && file.endsWith('.html') ? {
          'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        } : {};
        return route.fulfill({ path: file, headers });
      }
    }
    errors.push('Unexpected request to ' + url.origin + url.pathname);
    return route.abort();
  });
  const kids = audience === 'kids', host = kids ? 'malign.me' : 'malign.tech';
  const visit = () => page.goto('https://' + host + '/#view-adults');
  const games = page.locator('.vn-hud button').nth(1);
  const play = page.locator('#play');
  const text = sel => page.locator(sel).textContent();
  const storage = () => page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]);
  const focus = sel => page.waitForFunction(s => document.activeElement.matches(s), sel);
  await visit();
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [[320,568], [568,320], [1280,800], [390,844]]) {
    await page.setViewportSize({width, height});
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))));
    const hud = await page.locator('.vn-hud').boundingBox();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, audience + ' at ' + width);
    const button = await play.boundingBox();
    assert.ok(button.y + button.height <= hud.y, audience + ' controls covered at ' + width);
  }
  assert.equal(await page.locator('.play-sound[aria-pressed=false]').count(), 2);
  for (const b of await page.locator('.play-sound').all()) {
    await b.tap();
    assert.equal(await b.getAttribute('aria-pressed'), 'true');
    await b.tap();
  }
  await play.tap();
  await games.tap();
  assert.equal(await text('#play'), 'Wake it up');
  assert.equal(await page.locator('.play-menu[open]').count(), 1);
  assert.match(await page.locator('.play-menu a').last().getAttribute('href'), new RegExp('family.html#view-' + audience + '$'));
  await page.keyboard.press('Escape');
  await focus('.vn-hud button:nth-child(2)');
  await page.locator('.vn-explore').tap();
  assert.equal(await page.locator('a[href*="gameoflife.digital"]').count(), 0);
  await page.locator('.play-settings .vn-view-open').click();
  assert.equal(await page.locator('.vn-view-age.locked').count(), 2);
  await page.keyboard.press('Escape');
  await focus('.vn-explore');
  await page.locator('.vn-explore').click();
  await page.locator('.play-settings .vn-credits-open').click();
  await page.locator('.vn-credits-close').click();
  await focus('.vn-explore');
  assert.deepEqual(await storage(), [0,0,'']);
  // A local arcade score survives closing the dialog, but never a page reload.
  const shelf = page.locator('[data-arcade="games"]'), scores = page.locator('[data-arcade="scores"]');
  const closeArcade = page.locator('.pa-dialog [aria-label="Close"]');
  const music = page.locator('.play-sound[aria-label="Music"]');
  await music.tap();
  await games.tap();
  await shelf.tap();
  assert.equal(await music.getAttribute('aria-pressed'), 'false');
  const ids = ['falling', 'beat', 'mail', 'comet', 'seed'];
  assert.deepEqual(await page.locator('.pa-cover').evaluateAll(cards => cards.map(c => c.dataset.game)), ids);
  await page.locator('.pa-cover[data-game="falling"]').tap();
  await page.locator('[data-mode="solo"]').tap();
  await page.locator('.fg-flip').press('Enter');
  await page.locator('.fg-lane').first().press('Enter');
  await page.locator('.pa-pause').tap();
  await closeArcade.tap();
  await focus('.vn-hud button:nth-child(2)');
  await games.tap();
  await shelf.tap();
  await page.locator('.pa-cover[data-game="falling"]').tap();
  await page.locator('.pa-go.pa-wide').tap();
  assert.match(await text('.fg-stats'), /1\/24/);
  await page.evaluate(() => {
    for (let i=1; i<24; i++) document.querySelector('.fg-lane[aria-disabled=false]')?.click();
  });
  const result = await text('.pa-total');
  await closeArcade.tap();
  await games.tap();
  await scores.tap();
  assert.equal(await text('.pa-row summary strong'), result);
  assert.deepEqual(await page.locator('.pa-select option').evaluateAll(options => options.map(o => o.value)), ids);
  assert.equal(await page.locator('.pa-dialog input, .pa-dialog [data-source], .pa-dialog a, .pa-options').count(), 0);
  assert.deepEqual(await storage(), [0,0,'']);
  await page.reload();
  await games.tap();
  await scores.tap();
  assert.equal(await page.locator('.pa-row').count(), 0);
  await closeArcade.tap();
  // An older Caddy allowlist must not prevent planting or opening the original menu.
  oldRoutes = true;
  await page.reload();
  await page.locator('#step').tap();
  await games.tap();
  assert.equal(await shelf.count(), 0);
  assert.equal(await page.locator('.play-menu a').count(), 2);
  oldRoutes = false;
  await page.reload();
  if (kids) {
    // All six steps are playable with no setup. Focus follows the active control at the transition.
    for (let i=1; i<=6; i++) await page.locator('#step').press('Enter');
    assert.equal(await text('#generation-no'), 'Step 6 of 6');
    await focus('#grow');
    await page.keyboard.press('Enter');
    await focus('#board');
    assert.equal(await text('#garden-no'), 'Garden 2 of 5');
    assert.equal(await text('#generation-no'), 'Step 0 of 12');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    assert.match(await text('#square-says'), /Row 9, square 10/);
    await games.tap();
    await page.locator('.play-menu > button').first().tap();
    await page.locator('.seed').first().tap();
    await focus('#board');
    assert.equal(await page.locator('details[open]').count(), 0);
    await page.locator('#step').tap();
    assert.equal(await page.locator('.sticker-slot.is-grown').count(), 1);
    await page.locator('#worlds summary').tap();
    assert.deepEqual(await storage(), [0,0,'']);
    await page.locator('#keep').tap();
    assert.deepEqual(await storage(), [1,0,'']);
    await page.reload();
    await page.locator('#worlds summary').tap();
    await page.locator('.kept-world .go').tap();
    assert.equal(await text('#garden-no'), 'Garden 2 of 5');
    await page.locator('#worlds summary').tap();
    await page.locator('.kept-world .cancel').tap();
    assert.equal(await page.locator('.kept-world').count(), 0);
    await page.locator('#clear').tap();
    // A block settles immediately. Finish all five sizes without a wall-clock wait.
    for (let n=1; n<=5; n++) {
      assert.equal(await text('#garden-no'), 'Garden ' + n + ' of 5');
      if (n === 1) {
        await page.locator('#patterns summary').tap();
        await page.locator('.shape').filter({ hasText: 'Block' }).tap();
      }
      await page.locator('#step').press('Enter');
      if (n < 5) await page.locator('#grow').press('Enter');
    }
    await focus('#finish');
    await page.keyboard.press('Enter');
    await focus('#keep');
    assert.equal(await page.locator('#worlds[open]').count(), 1);
  } else {
    await games.tap();
    await page.locator('.play-menu > button').nth(1).tap();
    await page.locator('#puzzles[open]').waitFor();
    await page.locator('.vn-hud button').first().tap();
    await focus('#board .square');
    await page.setViewportSize({width: 667, height: 375});
    const last = page.locator('#board .square').last();
    await last.focus();
    await page.locator('.vn-hud button').first().tap();
    await focus('#board .square:last-child');
    const cell = await last.boundingBox(), hud = await page.locator('.vn-hud').boundingBox();
    assert.ok(cell.y + cell.height <= hud.y);
    assert.deepEqual(await storage(), [0,0,'']);
  }
  await games.tap();
  await page.locator('.play-menu a').first().tap();
  await page.waitForURL('https://malign.io/#' + audience + '-flight');
  await page.locator('#play[aria-pressed=true]').waitFor();
  assert.equal(await page.locator('#arcade').isVisible(), false);
  assert.equal(await page.locator('a[href*="gameoflife.digital"]').count(), 0);
  await page.locator('#paths .waiting').tap();
  await page.locator('#arcade[open]').waitFor();
  assert.equal(new URL(await page.locator('#open-stop').getAttribute('href')).hostname, host);
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  try {
    for (const age of ['kids','teens']) await check(browser, age);
    console.log('Garden, workshop, menu, keyboard, audio, local saves and youth flight paths passed.');
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
