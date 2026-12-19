// Optional QA with Playwright and Chromium. Run with node scripts/check-arcade.cjs.
// No server or real accounts. Every score request must follow an explicit UI action below.
const assert = require('node:assert/strict');
const { randomBytes, randomInt } = require('node:crypto');
const { existsSync } = require('node:fs');
const { delimiter, join, resolve, sep } = require('node:path');
const { chromium } = require('playwright');

const origin = 'https://arcade.example.invalid';
const assets = resolve(__dirname, '../public');
const player = (name, share, min) => ({
  name, share, pin: String(randomInt(min, min + 4000)), session: randomBytes(24).toString('hex'),
});

async function seed(page, players) {
  await page.goto(origin + '/seed');
  await page.evaluate(async list => {
    const { store } = await import('./store.js'), { makePin } = await import('./security.js');
    store.setLanguage('en'); store.markCreditsSeen(); localStorage.setItem('gol.toured', '1');
    for (const { name, pin, session, share } of list) {
      const owner = store.create(name, 'ok', 'human', '25-44');
      Object.assign(owner, {
        pin: await makePin(pin), session, share, team: 'green', valueAsked: true, walletSkipped: true,
        profileTypes: ['anonymous'], humanCheck: { verdict: 'unchecked', proof: null, at: new Date().toISOString() },
      });
    }
    store.save(); store.signOut();
  }, players);
  await page.goto(origin + '/#games');
  await page.locator('.view-games .games-ranks').waitFor();
}

// Keep private fixture data inside the page. A changed storage digest would catch a
// flight replay, date, session copy or other extra fields outside the numeric score arrays.
const storage = page => page.evaluate(async () => {
  const local = { ...localStorage }, profiles = JSON.parse(local['gol.profiles']);
  const scores = profiles.map(p => p.arcade ?? null);
  for (const profile of profiles) delete profile.arcade;
  local['gol.profiles'] = JSON.stringify(profiles);
  const state = JSON.stringify([Object.entries(local).sort(), Object.entries(sessionStorage).sort()]);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(state));
  return { scores, digest: Array.from(new Uint8Array(digest)) };
});

async function unlock(page, owner, switching = false) {
  if (switching) {
    await page.locator('.theme.beep').click();
    await page.locator('#usermenu').getByRole('button', { name: 'Switch player', exact: true }).click();
  } else {
    await page.locator('.view-home').getByRole('button', { name: 'Choose player', exact: true }).click();
  }
  await page.locator('.faces .pick').filter({ hasText: owner.name }).click();
  await page.locator('#unlock-pin').fill(owner.pin);
  await page.locator('.view-play .picks.wide').waitFor();
  await page.locator('.gear').click();
  await page.locator('#nav a[href="#games"]').click();
  await page.locator('.view-games .launch-flappy').waitFor();
}

async function stars(page) {
  const game = page.locator('dialog.scene-game[open][data-game=stars]');
  // One mistake, then all five stars in order.
  for (const n of [1, 0, 1, 2, 3, 4]) await game.locator('.lm-star').nth(n).press('Enter');
  assert.match(await game.locator('.scene-outcome').textContent(), /Score 90$/);
  await game.locator('.scene-back').click();
}

async function flight(page, phone) {
  await page.locator('.launch-flappy').click();
  const game = page.locator('dialog.flappy[open]');
  await game.locator('.flappy-action:focus').waitFor();
  assert.ok(await game.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'flight controls fit without horizontal scrolling');
  if (phone) await game.locator('.flappy-sky').tap();
  else await page.keyboard.press('Space');
  await page.keyboard.press('p');
  await page.locator('.flappy[data-state=paused]').waitFor();
  await page.keyboard.press('p');
  await page.locator('.flappy[data-state=crashed]').waitFor();
  const { replayFlight } = await import('../public/game-scores.js');
  const result = replayFlight([0]);
  assert.equal(Number(await game.locator('.flappy-score').textContent()), result.score, 'the pause did not count as a flight input');
  await game.locator('.flappy-board').click();
  await page.locator('.rank-hub[data-game=flappy][data-scope=local]').waitFor();
  return result;
}

async function scenarios(page, phone, first, second, plan, release) {
  const board = page.locator('.view-leaderboard .rank-hub');
  const picker = board.locator('.rank-picker'), local = board.locator('.rank-local'), global = board.locator('.rank-global');
  const rows = board.locator('.rank-table tbody tr'), empty = board.locator('.rank-empty');
  const share = board.locator('.rank-share'), remove = board.locator('.rank-remove');
  const confirm = board.locator('dialog.rank-confirm[open]');
  const visit = () => page.locator('.view-games .games-ranks').click();
  const home = () => page.locator('a.brand').click();

  const guest = await storage(page);
  await page.locator('.scene-card[data-game=stars]').click();
  await stars(page);
  await visit();
  assert.equal(await picker.inputValue(), 'stars');
  assert.equal(await local.getAttribute('aria-pressed'), 'true');
  assert.equal(await rows.locator('td:last-child').textContent(), '90');
  assert.equal(await share.count(), 0);
  assert.deepEqual(await storage(page), guest);

  // Release a slow flight board after switching games and retrying an unavailable board.
  await picker.selectOption('flappy');
  await empty.waitFor();
  const url = origin + '/api/scores/flappy';
  const pending = page.waitForRequest(url), delivered = page.waitForResponse(url);
  plan('GET flappy', { delay: true, players: [{ handle: 'Old Rocket', score: 300 }] });
  await global.click();
  await pending;
  plan('GET stars', { status: 503 });
  await picker.selectOption('stars');
  await empty.filter({ hasText: 'unavailable' }).waitFor();
  plan('GET stars', { players: [
    { handle: 'Star A', score: 100 }, { handle: 'Star B', score: 100 }, { handle: 'Star C', score: 80 },
  ] });
  await board.getByRole('button', { name: 'Try again' }).click();
  await rows.nth(2).waitFor();
  release.resolve();
  await (await delivered).finished();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await picker.inputValue(), 'stars');
  assert.deepEqual(await rows.locator('td:first-child').allTextContents(), ['1', '1', '3']);
  assert.deepEqual(await rows.locator('bdi').allTextContents(), ['Star A', 'Star B', 'Star C']);
  await local.click();
  assert.equal(await rows.locator('td:last-child').textContent(), '90');
  await home();
  await page.locator('.view-home .guides a[href="#games"]').click();
  await visit();
  await picker.selectOption('stars');
  await empty.waitFor();
  assert.deepEqual(await storage(page), guest, 'Home clears guest scores without persisting them');
  await home();

  await unlock(page, first);
  const before = await storage(page);
  const { distance, level, score } = await flight(page, phone);
  const saved = { ...before, scores: [{ flappy: [score] }, null] };
  assert.deepEqual(await storage(page), saved);
  assert.deepEqual((await rows.locator('td').allTextContents()).slice(-3), [distance + ' km', String(level), String(score)]);
  assert.ok(await board.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'the table scrolls within the board');
  await rows.locator('.rank-latest').waitFor();
  await share.click();
  await confirm.locator('button:focus').filter({ hasText: 'Keep private' }).waitFor();
  assert.ok(await confirm.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'the confirmation fits the viewport');
  assert.match(await confirm.textContent(), /flight moves are sent for verification/);
  await page.keyboard.press('Enter');
  await confirm.waitFor({ state: 'hidden' });
  await share.click();
  plan('POST flappy');
  await confirm.getByRole('button', { name: 'Share', exact: true }).click();
  await board.locator('.rank-notice').filter({ hasText: 'Score shared.' }).waitFor();
  plan('GET flappy', { players: [{ handle: 'Sky Duck', score }] });
  await global.click();
  await rows.filter({ hasText: 'Sky Duck' }).waitFor();
  await remove.click();
  await confirm.locator('button:focus').filter({ hasText: 'Cancel' }).waitFor();
  await page.keyboard.press('Escape');
  await remove.click();
  plan('DELETE flappy');
  plan('GET flappy', { players: [] });
  await confirm.getByRole('button', { name: 'Remove my score' }).click();
  await board.locator('.rank-notice').filter({ hasText: 'Score removed.' }).waitFor();
  await empty.waitFor();
  await local.click();
  assert.deepEqual(await storage(page), saved, 'unsharing leaves the local result intact');

  await unlock(page, second, true);
  await visit();
  await picker.selectOption('flappy');
  await empty.waitFor();
  assert.equal(await share.count(), 0);
  await picker.selectOption('stars');
  await board.locator('.rank-play').click();
  await stars(page);
  assert.equal(await rows.locator('td:last-child').textContent(), '90');
  assert.equal(await share.count(), 0, 'sharing is disabled on this profile');
  assert.deepEqual((await storage(page)).scores, [{ flappy: [score] }, { stars: [90] }]);
  await unlock(page, first, true);
  await visit();
  await picker.selectOption('flappy');
  assert.equal(await rows.locator('td:last-child').textContent(), String(score));
  assert.equal(await share.count(), 0, 'replay inputs are forgotten when switching players');
  await picker.selectOption('stars');
  await empty.waitFor();
}

async function check(browser, phone) {
  const context = await browser.newContext({
    locale: 'en', serviceWorkers: 'block', offline: true, isMobile: phone, hasTouch: phone,
    viewport: phone ? { width: 320, height: 640 } : { width: 1280, height: 800 },
    reducedMotion: phone ? 'reduce' : 'no-preference',
  });
  const first = player('AmberFern', true, 1000), second = player('SilverDune', false, 5000);
  const errors = [], queue = [], release = Promise.withResolvers();
  const plan = (key, reply = {}) => queue.push({ key, ...reply });
  try {
    await context.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url()), method = req.method();
      const reject = message => { errors.push(message); return route.abort(); };
      if (url.origin !== origin || url.search) return reject('Unexpected destination');
      if (url.pathname.startsWith('/api/scores/')) {
        const reply = queue.shift();
        if (!reply || reply.key !== method + ' ' + url.pathname.slice('/api/scores/'.length)) {
          return reject('Unrequested or out-of-order score operation');
        }
        const headers = await req.allHeaders();
        const auth = method === 'GET' ? undefined : 'Bearer ' + first.session;
        if (headers.cookie || headers.referer || headers.authorization !== auth) return reject('Wrong score request headers');
        if (method === 'POST') {
          if (JSON.stringify(req.postDataJSON()) !== JSON.stringify({ flaps: [0] })) return reject('Unexpected flight payload');
          return route.fulfill({ json: { improved: true } });
        }
        if (req.postData() !== null) return reject('Unexpected request body');
        if (method === 'DELETE') return route.fulfill({ status: 204 });
        if (reply.delay) await release.promise;
        return route.fulfill({ status: reply.status || 200, json: { players: reply.players } });
      }
      if (method === 'GET') {
        if (url.pathname === '/seed') return route.fulfill({ contentType: 'text/html', body: '<title>Fixture</title>' });
        const file = resolve(assets, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
        if (file.startsWith(assets + sep) && existsSync(file)) return route.fulfill({ path: file });
      }
      return reject('Unexpected request outside the offline assets');
    });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.name));
    page.setDefaultTimeout(12000);
    await seed(page, [first, second]);
    await scenarios(page, phone, first, second, plan, release);
    assert.deepEqual(errors, []);
    assert.equal(queue.length, 0, 'all expected requests were observed');
    assert.equal((await context.cookies()).length, 0);
    console.log('Passed offline arcade scoring, sharing and player isolation on ' + (phone ? 'phone' : 'desktop'));
  } finally { release.resolve(); await context.close(); }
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
