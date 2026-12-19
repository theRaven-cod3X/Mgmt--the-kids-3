// Optional Playwright smoke test. Real game router and disposable in-memory SQLite.
// Run with node scripts/check-arcade-account.cjs. Only loopback traffic.
const assert = require('node:assert/strict');
const { randomBytes, randomInt } = require('node:crypto');
const { existsSync } = require('node:fs');
const { chromium } = require('playwright');

async function unlock(page, origin) {
  const signup = await fetch(origin + '/api/account/password', {
    method: 'POST', body: JSON.stringify({ name: 'Cloud.Fern', password: randomBytes(24).toString('hex'), create: true }),
  });
  assert.equal(signup.status, 201);
  const { session, userId, expiresAt, tag } = await signup.json();
  const pin = String(randomInt(1000, 10000));
  await page.goto(origin + '/seed');
  await page.evaluate(async ({ pin, session, userId, expiresAt, tag }) => {
    const { store } = await import('./store.js'), { makePin } = await import('./security.js');
    store.setLanguage('en'); store.markCreditsSeen(); localStorage.setItem('gol.toured', '1');
    const owner = store.create('AmberFern', 'ok', 'human', '25-44');
    Object.assign(owner, {
      pin: await makePin(pin), session, userId, tag, sessionUntil: expiresAt, team: 'green', value: 'family',
      share: false, profileTypes: ['anonymous'], valueAsked: true, walletSkipped: true,
      humanCheck: { verdict: 'unchecked', proof: null, at: new Date().toISOString() },
    });
    store.save(); store.signOut();
  }, { pin, session, userId, expiresAt, tag });
  await page.goto(origin);
  const view = page.locator('#view');
  await view.getByRole('button', { name: 'Choose player', exact: true }).click();
  await page.locator('.faces .pick').filter({ hasText: 'AmberFern' }).click();
  await page.locator('#unlock-pin').fill(pin).catch(() => { throw Error('Could not enter test PIN'); });
  await view.locator('.picks.wide').waitFor();
  await page.evaluate(() => { location.hash = 'games'; });
  await view.locator('.scene-arcade').click();
  return userId;
}

async function check(browser, origin) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'en',
  });
  const errors = [], calls = [];
  page.setDefaultTimeout(10000);
  page.on('pageerror', () => errors.push('Browser error'));
  await page.route('**/*', route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin) {
      errors.push('Unexpected off-site request');
      return route.abort();
    }
    if (url.pathname === '/seed') return route.fulfill({ contentType: 'text/html', body: '<title>Fixture</title>' });
    if (url.pathname.startsWith('/api/arcade')) calls.push(req.method() + ' ' + url.pathname);
    return route.continue();
  });
  const userId = await unlock(page, origin);
  const dialog = page.locator('.pa-dialog[open]');
  const click = name => dialog.getByRole('button', { name, exact: true }).click();
  const comet = () => dialog.locator('[data-game="comet"]').click();
  const options = async () => { await click('Games'); await comet(); await dialog.locator('.pa-options summary').click(); };
  const status = text => dialog.locator('.pa-status').filter({ hasText: text }).waitFor();
  const row = dialog.locator('.pa-rows summary');
  const empty = () => dialog.locator('.pa-rows').getByText('No games yet.').waitFor();
  const expectCalls = (...expected) => assert.deepEqual(calls.splice(0), expected);

  await comet();
  await dialog.locator('[data-mode="daily"]').click();
  for (let shot = 0; shot < 5; shot++) await click('Launch');
  const score = await dialog.locator('.pa-total').innerText();
  assert.match(score, /^\d+$/);
  await click('Save privately');
  expectCalls();
  await click('Continue');
  await status('Private backup');
  expectCalls('PUT /api/arcade/save');

  await click('Leaderboard');
  assert.equal(await row.locator('strong').innerText(), score);
  expectCalls();
  await click('The world');
  await empty();
  expectCalls('GET /api/arcade');

  await options();
  await click('Restore');
  assert.equal(await dialog.locator('.pa-total').innerText(), score);
  expectCalls('GET /api/arcade/save');
  await click('Share score');
  assert.equal(await dialog.locator('.pa-question .pa-id').innerText(), userId);
  await click('Cancel');
  await click('Share score');
  expectCalls();
  await click('Continue');
  assert.equal(await row.locator('.pa-id').innerText(), 'You · ' + userId);
  assert.equal(await row.locator('strong').innerText(), score);
  expectCalls('POST /api/arcade/share', 'GET /api/arcade');

  await click('Remove score');
  expectCalls();
  await click('Continue');
  await empty();
  expectCalls('DELETE /api/arcade/share', 'GET /api/arcade');
  await options();
  await click('Restore');
  assert.equal(await dialog.locator('.pa-total').innerText(), score);
  expectCalls('GET /api/arcade/save');
  await options();
  await click('Erase');
  expectCalls();
  await click('Continue');
  await status('Done');
  expectCalls('DELETE /api/arcade/save');
  await dialog.locator('.pa-options summary').click();
  await click('Restore');
  await status('No games yet.');
  expectCalls('GET /api/arcade/save');

  // Compare today's score with another consenting adult in a separate account.
  const signup = await fetch(origin + '/api/account/password', {
    method:'POST', body: JSON.stringify({name:'Comet.Fern', password:randomBytes(24).toString('hex'), create:true}),
  });
  assert.equal(signup.status, 201);
  const friend = await signup.json();
  const { challengeDay, GAMES } = await import('../public/arcade-rules.js');
  const seed = challengeDay();
  const result = await fetch(origin + '/api/arcade/share', {
    method:'POST', headers:{'content-type':'application/json', origin, authorization:'Bearer ' + friend.session},
    body:JSON.stringify({adult:true, publish:true, round:{
      version:1, game:'comet', seed, relaxed:false, actions:GAMES.comet.bot(seed,false,false),
    }}),
  });
  assert.equal(result.status, 200);
  const target = (await result.json()).score;
  await click('Leaderboard');
  await click('Friends');
  const playerNumber = dialog.locator('.pa-friends input');
  await playerNumber.fill('not-a-number');
  await playerNumber.press('Enter');
  assert.equal(await playerNumber.getAttribute('aria-invalid'), 'true');
  expectCalls();
  await playerNumber.fill(friend.userId);
  await playerNumber.press('Enter');
  assert.equal(await row.locator('.pa-id').innerText(), friend.userId);
  expectCalls('GET /api/arcade');
  await row.click();
  await click('Challenge a friend');
  await dialog.locator('.pa-play-info').getByText('Opponent · ' + target).waitFor();
  for (let shot = 0; shot < 5; shot++) await click('Launch');
  await dialog.locator('.pa-verdict').waitFor();
  assert.equal(await dialog.locator('.pa-result .pa-stat').first().locator('strong').innerText(), String(target));
  assert.equal(await page.evaluate(async () => {
    const { store } = await import('./store.js');
    return store.current().arcade.last.comet.round.seed;
  }), seed);
  expectCalls();
  await click('Games');
  await comet();

  // Cancelling keeps the owner in place. Confirming must lock before the first shot.
  const locked = () => page.evaluate(async () => !(await import('./store.js')).store.current());
  await click('Pass the device');
  await click('Cancel');
  assert.equal(await locked(), false);
  await click('Pass the device');
  await dialog.locator('.pa-question .pa-go').click();
  const turn = player => dialog.locator('.pa-play-info').getByText(player).waitFor();
  await turn('Player 1');
  assert.equal(await locked(), true);
  for (let shot = 0; shot < 5; shot++) await click('Launch');
  await click('Play');
  await turn('Player 2');
  await click('Pause');
  assert.equal(await dialog.getByText('Save privately').count(), 0);
  await click('Close');
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await locked(), true);

  // Reopening the shelf as a guest must not reveal the owner's backup or local score.
  await page.locator('#view .scene-arcade').click();
  await comet();
  assert.equal(await dialog.getByText(/Restore|Private backup|Your last game/).count(), 0);
  await click('Leaderboard');
  await empty();
  expectCalls();
  assert.deepEqual(errors, []);
  console.log('Daily Comet, private backup, restore, public ranking, withdrawal, erasure, friend challenge and guest handoff passed');
}

async function main() {
  const { createServer } = await import('../server/server.js');
  const app = createServer({ dbPath: ':memory:', pipWriter: null, requireAccount: true, accountSecret: randomBytes(32).toString('hex') });
  const executablePath = process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  const browser = await chromium.launch({ executablePath, args: ['--disable-background-networking', '--no-proxy-server'] });
  try {
    await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
    await check(browser, 'http://127.0.0.1:' + app.address().port);
  } finally {
    app.close();
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
