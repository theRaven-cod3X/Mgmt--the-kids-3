// Optional QA with Playwright and Chromium: node scripts/check-scores.cjs (CHROMIUM_PATH=... if needed).
// No server or real accounts. A guest plays from Pip's games and reads the leaderboard of Pip's games.
// Adapted from codex/dao-chamber's check-arcade.cjs to the game shelf on main.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { delimiter, join, resolve, sep } = require('node:path');
const { chromium } = require('playwright');
const tellYear = require('./tell-year.cjs');

const origin = 'https://arcade.example.invalid';
const assets = resolve(__dirname, '../public');

async function check(browser, phone) {
  const context = await browser.newContext({
    locale: 'en', serviceWorkers: 'block', isMobile: phone, hasTouch: phone,
    viewport: phone ? { width: 320, height: 640 } : { width: 1280, height: 800 }, reducedMotion: 'reduce',
  });
  const errors = [], asked = [];
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin || url.search) { errors.push('Unexpected destination ' + url.href); return route.abort(); }
    if (url.pathname.startsWith('/api/scores/')) {
      asked.push(req.method() + ' ' + url.pathname);
      const headers = await req.allHeaders();
      if (headers.cookie || headers.referer || headers.authorization) errors.push('Wrong score request headers');
      return route.fulfill({ json: { players: [{ handle: 'Star A', score: 100 }, { handle: 'Star B', score: 80 }] } });
    }
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'offline' } });
    const file = resolve(assets, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
    if (req.method() === 'GET' && file.startsWith(assets + sep) && existsSync(file)) return route.fulfill({ path: file });
    errors.push('Unexpected request ' + url.pathname);
    return route.abort();
  });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(12000);
  await page.goto(origin + '/');
  await page.evaluate(async () => {
    const { store } = await import('./store.js');
    store.setLanguage('en'); store.markCreditsSeen(); localStorage.setItem('gol.toured', '1'); localStorage.setItem('gol.introduced', '["games","gallery","leaderboard","friends","stations"]'); store.save();
  });
  const before = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  await page.goto(origin + '/#games');

  // Game 1 with one mistake: 90 points.
  await page.locator('.scene-card[data-game=stars]').click();
  const game = page.locator('dialog.scene-game[open]');
  for (const n of [1, 0, 1, 2, 3, 4]) await game.locator('.lm-star').nth(n).press('Enter');
  assert.match(await game.locator('.scene-outcome').textContent(), /Score 90$/);
  await game.locator('.scene-back').click();

  // Flappy Rocket (game 13): one tap, then a crash. The flight is replayed into a score.
  await page.locator('.scene-card[data-game=flappy]').click();
  await page.locator('dialog.scene-game[open] .extra-play').click();
  const sky = page.locator('dialog.flappy[open]');
  await sky.locator('.flappy-action:focus').waitFor();
  if (phone) await sky.locator('.flappy-sky').tap(); else await page.keyboard.press('Space');
  await page.locator('.flappy[data-state=crashed]').waitFor();
  const { replayFlight } = await import('../public/game-scores.js');
  const flight = replayFlight([0]);
  assert.equal(Number(await sky.locator('.flappy-score').textContent()), flight.score);
  await page.keyboard.press('Escape');
  await sky.waitFor({ state: 'hidden' });
  assert.match(await page.locator('dialog.scene-game[open] .scene-outcome').textContent(), new RegExp('Score ' + flight.score + '$'));
  await page.locator('dialog.scene-game[open] .scene-back').click();

  // The leaderboard opens on the latest game, locally, without a request.
  await page.locator('.view-games .game-links a[href="#leaderboard"]').click();
  await tellYear(page);
  const board = page.locator('.view-leaderboard .rank-hub');
  const picker = board.locator('.rank-picker'), rows = board.locator('.rank-table tbody tr');
  await board.waitFor();
  assert.equal(await picker.inputValue(), 'flappy');
  assert.equal(await board.locator('.rank-local').getAttribute('aria-pressed'), 'true');
  assert.equal(await rows.locator('td:last-child').first().textContent(), String(flight.score));
  await picker.selectOption('stars');
  assert.equal(await rows.locator('td:last-child').first().textContent(), '90');
  assert.deepEqual(asked, []);
  assert.ok(await board.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'the board fits without sideways scrolling');
  await page.screenshot({ path: resolve(process.env.SHOTS || '/tmp', 'scores-' + (phone ? 'phone' : 'desktop') + '.png'), fullPage: false });

  // The global board asks once, with no cookie, referrer or sign-in.
  await board.locator('.rank-global').click();
  await rows.filter({ hasText: 'Star B' }).waitFor();
  assert.deepEqual(asked, ['GET /api/scores/stars']);

  // The other boards still work.
  await page.locator('#board-panel-humans').click();
  await page.locator('#board-panel .board-table').waitFor();
  await page.locator('#board-panel-arcade').click();
  await page.locator('.view-leaderboard .rank-hub').waitFor();

  assert.equal(await page.evaluate(() => JSON.stringify({ ...localStorage })), before, 'a guest keeps no scores on the device');
  assert.deepEqual(errors, []);
  await context.close();
  console.log('Passed guest scores and the leaderboard of Pip’s games on ' + (phone ? 'phone' : 'desktop'));
}

async function main() {
  const executablePath = process.env.CHROMIUM_PATH || (process.env.PATH || '').split(delimiter).map(dir => join(dir, 'chromium')).find(existsSync);
  const browser = await chromium.launch({ executablePath,
    args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'] });
  try {
    for (const phone of [true, false]) await check(browser, phone);
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error.message.split('Call log:')[0]); process.exitCode = 1; });
