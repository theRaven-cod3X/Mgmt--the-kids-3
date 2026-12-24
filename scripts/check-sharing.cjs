// Run with node scripts/check-sharing.cjs in a QA environment with Playwright and
// Chromium. CHROMIUM_PATH can override the browser. No game server or accounts needed.
const assert = require('node:assert/strict');
const { randomBytes, randomInt } = require('node:crypto');
const { existsSync } = require('node:fs');
const { delimiter, join, resolve, sep } = require('node:path');
const { chromium } = require('playwright');

const origin = 'https://game.example.invalid';
const assets = resolve(__dirname, '../public');
const name = 'AmberFern';
const privateWallet = 'local-only-address';
const random = size => randomBytes(size).toString('hex');

// Exercise both drawing rounds, the deliberate prediction and the actual local result.
async function play(page) {
  await page.locator('.sw-menu-key').click();
  await page.getByRole('button', { name: 'Other ways to play', exact: true }).click();
  await page.locator('.pick[data-value="beep"]').click(); // only games against Beep can be shared
  await page.locator('#hud .arrow.next').click();
  for (const size of [8, 16]) {
    const cells = page.locator(`.board.s${size} button.cell`);
    await cells.nth(0).press('Space');
    await cells.nth(1).press('Space');
    await page.locator('#hud .playpad').click();
    await page.locator('#hud .arrow.next.ready').click();
  }
  const confirm = page.locator('#hud .forecast-play');
  assert.equal(await confirm.isDisabled(), true);
  await page.locator('.forecast-choice').last().click();
  assert.equal(await confirm.isEnabled(), true);
  await confirm.click();
  await page.locator('.round-outcome').waitFor();
}

async function invite(page, publishedId) {
  // Use only local sinks. Opening the score is a separate choice and never
  // changes what the QR, clipboard or main Share button contains.
  await page.evaluate(() => {
    window.writes = []; window.shares = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async value => window.writes.push(value),
    } });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async data => window.shares.push(data) });
    location.hash = 'invite';
  });
  const url = 'https://gameoflife.digital/' + (publishedId ? '?invite=' + publishedId : '');
  const source = page.locator('#invite-link');
  await source.waitFor();
  assert.equal(await source.inputValue(), url);
  assert.equal(await page.locator('.ticket-mosaic canvas').count(), publishedId ? 1 : 0);
  assert.equal(await page.locator('.ticket-score p').isVisible(), false);
  assert.equal(await page.evaluate(async url => {
    const { qrSvg } = await import('/qr.js');
    const template = document.createElement('template');
    template.innerHTML = qrSvg(url);
    return document.querySelector('.invite-qr path').getAttribute('d') === template.content.querySelector('path').getAttribute('d');
  }, url), true);
  await page.locator('.ticket-actions button').first().click();
  await page.locator('.ticket-actions button').last().click();
  await page.locator('.ticket-score summary').click();
  await page.locator('.ticket-score button').click();
  const output = await page.evaluate(() => ({ copies: window.writes, shares: window.shares }));
  assert.deepEqual(output.copies, [url]);
  assert.equal(output.shares.length, 2);
  assert.deepEqual(output.shares.map(item => item.url), [url, url]);
  assert.equal(output.shares[0].text, 'Can you beat Beep?');
  assert.match(output.shares[1].text, /My score against Beep/);
  assert.ok(!JSON.stringify(output).includes(name) && !JSON.stringify(output).includes(privateWallet));
}

async function check(browser, scenario) {
  const full = scenario === 'quota', delayed = scenario === 'leave', expired = scenario === 'expired';
  const sharing = scenario !== 'private', named = sharing && scenario !== 'alias';
  const context = await browser.newContext({
    serviceWorkers: 'block', offline: true, reducedMotion: 'reduce', locale: 'en',
    viewport: named ? { width: 390, height: 844 } : { width: 1280, height: 900 },
  });
  const errors = [], sent = [], approvals = [];
  let summaries = 0, requests = 0;
  const pin = String(randomInt(1000, 10000)), session = random(24), approval = random(16);
  const gate = Promise.withResolvers();
  const { createRun, fromDigits, colorOf, mosaic, newGameId } = await import('../public/life.js');
  const id = newGameId();
  try {
    await context.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url()), path = url.pathname;
      if (url.origin === origin) {
        if (path === '/seed') return route.fulfill({ contentType: 'text/html', body: '<title>Local fixture</title>' });
        if (path === '/api/config' && request.method() === 'GET') return route.fulfill({ json: {} }); // which ways to sign in are on
        if (scenario === 'worlds' && path === '/api/chain') return route.fulfill({ json: { enabled: false, milestone: 'alpha' } });
        if (scenario === 'worlds' && path === '/api/account/profile') {
          if (request.headers().authorization !== 'Bearer ' + session) errors.push('wrong session');
          summaries++;
          return route.fulfill({ json: {
            format: 'violet-night-gaming-profile/v1', game: 'violet-night', sharedGames: 2, originals: 2,
            continuations: 0, generations: 2, correctPredictions: 1, badges: { 'still-life': 2 },
            endings: { empty: 0, still: 2, loop: 0, restless: 0 },
            crypto: { linked: true, linkedGames: 1, network: 'off-chain', minted: false },
          } });
        }
        if (scenario === 'worlds' && path === '/api/account/worlds') {
          if (request.headers().authorization !== 'Bearer ' + session) errors.push('wrong session');
          requests++;
          const facts = { schema: 1, ending: 'still', generations: 1, period: 1, startCells: 4, endCells: 4,
            peakCells: 4, peakAt: 0, territory: 4, territoryShare: 0, symmetry: 'mirror', badges: ['still-life'], patterns: {} };
          return route.fulfill({ json: { worlds: [{ id, facts, root: id }, { id: 'L-XYZ999', facts, root: null }] } });
        }
        if (path === '/api/nickname/check' && request.method() === 'POST') {
          approvals.push(request.postDataJSON());
          if (delayed) await gate.promise;
          return route.fulfill({ json: { ok: true, name, token: approval } });
        }
        if (path === '/api/mosaics' && request.method() === 'POST') {
          if (request.headers().authorization !== 'Bearer ' + session) errors.push('wrong session');
          const body = request.postDataJSON();
          sent.push(body);
          if (expired) return route.fulfill({ status: 401, json: { error: 'Session expired' } });
          const run = createRun(fromDigits(body.small), fromDigits(body.big), colorOf(body.team)).finish();
          return route.fulfill({ json: {
            id, guess: body.guess, alive: run.alive, right: run.alive === (body.guess === 'lives'),
            generations: run.gen, levels: mosaic(run), proof: random(32), deleteToken: random(16),
            crypto: false, name: body.name || null, team: body.team,
          } });
        }
        const file = resolve(assets, '.' + (path === '/' ? '/index.html' : path));
        if (request.method() === 'GET' && file.startsWith(assets + sep) && existsSync(file)) return route.fulfill({ path: file });
      }
      errors.push('Unexpected request ' + request.method() + ' ' + path);
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + '/seed');
    await page.evaluate(async ({ pin, session, name, privateWallet, sharing, named, cryptoReady }) => {
      const { store } = await import('./store.js'), { makePin } = await import('./security.js');
      store.setLanguage('en'); store.markCreditsSeen(); localStorage.setItem('gol.toured', '1'); localStorage.setItem('gol.introduced', '["games","gallery","leaderboard","friends","stations"]');
      const player = store.create(name, 'ok', 'human', '25-44');
      Object.assign(player, {
        pin: await makePin(pin), session, team: 'green', wallet: privateWallet, walletCustom: true, cryptoReady,
        humanCheck: { verdict: 'unchecked', proof: null, at: new Date().toISOString() },
        valueAsked: true, value: 'family', shareValue: named, ...(sharing ? { share: true } : {}),
        profileTypes: [named ? 'public' : 'anonymous'],
      });
      store.save(); store.signOut();
    }, { pin, session, name, privateWallet, sharing, named, cryptoReady: scenario === 'worlds' });

    await page.goto(origin);
    await page.locator('#view').getByRole('button', { name: 'Choose player', exact: true }).click();
    await page.locator('.faces .pick').filter({ hasText: name }).click();
    await page.locator('#unlock-pin').fill(pin);
    await page.locator('#view.view-play').waitFor();
    if (scenario === 'worlds') {
      await page.evaluate(() => { location.hash = 'wallet'; });
      const folder = page.locator('details.keep').filter({ has: page.locator('.shared-worlds') });
      await folder.locator(':scope > summary').click();
      const pane = page.locator('.shared-worlds');
      const collection = pane.locator(':scope > summary');
      assert.equal(summaries, 0);
      assert.equal(requests, 0);
      await collection.click();
      await pane.locator('.collection-totals').waitFor();
      assert.equal(summaries, 1);
      assert.equal(requests, 0);
      await pane.locator('.collection-details > summary').click();
      await pane.getByText('Nothing was minted.', { exact: false }).waitFor();
      assert.equal(requests, 1);
      assert.ok(!(await pane.innerText()).includes(privateWallet));
      await pane.getByRole('button', { name: 'Next' }).click();
      assert.match(await pane.innerText(), /L-XYZ999/);
      assert.doesNotMatch(await pane.innerText(), /minted/);
      await collection.click();
      await pane.locator('.collection-totals').waitFor({ state: 'detached' });
      await pane.locator('.world-facts').waitFor({ state: 'detached' });
      assert.deepEqual(errors, []);
      console.log('Passed private shared worlds');
      return;
    }
    if (full) await page.evaluate(() => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'gol.profiles') {
          Storage.prototype.setItem = write;
          throw new DOMException('Full', 'QuotaExceededError');
        }
        return write.call(this, key, value);
      };
    });
    await play(page);
    const open = page.locator('.share-open');
    if (full) {
      const warning = page.locator('.save-warning');
      await warning.waitFor();
      assert.match(await warning.innerText(), /could not save/i);
      assert.equal(await page.locator('.connection-note').isVisible(), false, 'save warnings take priority');
      const header = await page.locator('#user').boundingBox();
      const bounds = await warning.boundingBox();
      assert.ok(header && bounds && bounds.y >= header.y + header.height - 1, 'keep player controls above the notice');
      assert.equal(await open.count(), 0);
      assert.equal(await page.evaluate(() => JSON.parse(localStorage['gol.profiles'])[0].games.length), 0);
      await warning.getByRole('button', { name: 'Try again' }).click();
      await warning.waitFor({ state: 'hidden' });
      await open.waitFor();
      assert.match(await page.locator('#view').innerText(), /mosaic saved on this device/i);
    }
    const result = () => page.evaluate(() => JSON.parse(localStorage['gol.profiles'])[0].games[0]);
    const game = await result();
    assert.equal(game.shared, false);
    assert.equal(game.guess, 'dies');
    assert.equal(approvals.length + sent.length, 0, 'finishing must stay local');
    if (!sharing) assert.equal(await open.count(), 0);
    else if (!full) {
      await open.click();
      const dialog = page.locator('.share-review');
      const text = await dialog.innerText();
      assert.equal(text.includes(name), named);
      assert.equal(text.includes('25-44'), named);
      assert.equal(text.includes('Family'), named);
      assert.ok(!text.includes(privateWallet));
      await dialog.getByRole('button', { name: 'Keep private' }).click();
      await dialog.waitFor({ state: 'detached' });
      assert.equal(approvals.length + sent.length, 0, 'cancelling must stay local');
      await open.click();
      const started = delayed && page.waitForRequest(origin + '/api/nickname/check');
      await dialog.locator('.primary').click();
      if (delayed) {
        await started;
        await page.locator('a.brand').click();
        await page.locator('#view.view-home').waitFor();
        const response = page.waitForResponse(origin + '/api/nickname/check');
        gate.resolve();
        await (await response).finished();
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        assert.equal((await result()).shared, false);
      } else if (expired) {
        await page.locator('.result-share [role=status]').filter({ hasText: 'Your session ended.' }).waitFor();
        assert.deepEqual(await result(), game);
        assert.equal(await page.evaluate(() => JSON.parse(localStorage['gol.profiles'])[0].session), null);
        assert.equal(await open.count(), 0);
      } else {
        await page.waitForFunction(id => JSON.parse(localStorage['gol.profiles'])[0].games[0].id === id, id);
        assert.equal((await result()).shared, true);
        assert.equal(await open.count(), 0);
        const body = sent[0];
        assert.deepEqual(Object.keys(body).sort(), ['small', 'big', 'guess', 'language', 'team', ...(named ? ['public', 'name', 'nameToken', 'answers'] : [])].sort());
        for (const key of ['small', 'big', 'guess', 'team']) assert.equal(body[key], game[key], key);
        assert.equal(body.language, 'en');
        if (named) {
          assert.ok(body.public && body.name === name && body.nameToken === approval);
          assert.deepEqual(body.answers, { value: 'family', ageGroup: '25-44' });
        }
      }
    }
    if (['public', 'private'].includes(scenario)) await invite(page, sharing ? id : null);
    assert.equal(sent.length, !sharing || delayed || full ? 0 : 1);
    assert.deepEqual(approvals, named && !full ? [{ name }] : []);
    assert.deepEqual(errors, []);
    console.log('Passed', scenario);
  } finally { gate.resolve(); await context.close(); }
}

async function main() {
  const executablePath = process.env.CHROMIUM_PATH || (process.env.PATH || '').split(delimiter).map(dir => join(dir, 'chromium')).find(existsSync);
  const browser = await chromium.launch({ executablePath, args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'] });
  try {
    for (const scenario of ['worlds', 'private', 'public', 'alias', 'leave', 'expired', 'quota']) await check(browser, scenario);
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
