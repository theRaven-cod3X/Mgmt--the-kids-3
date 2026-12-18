// Run with Playwright and Chromium. Offline fixtures only, no real provider or wallet.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { randomBytes, randomInt } = require('node:crypto');
const { existsSync } = require('node:fs');
const { delimiter, join, resolve, sep } = require('node:path');
const origin = 'https://game.example.invalid';
const assets = resolve(__dirname, '../public');

async function check(browser, mode, width) {
  const context = await browser.newContext({
    serviceWorkers: 'block', offline: true, reducedMotion: 'reduce', locale: 'en', viewport: { width, height: 900 },
  });
  const errors = [], sent = [], gate = Promise.withResolvers();
  const pin = String(randomInt(1000, 10000)), session = randomBytes(24).toString('hex');
  const owner = mode !== 'offline';
  let saved = null;
  try {
    await context.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url()), path = url.pathname;
      if (url.origin === origin) {
        if (path === '/seed') return route.fulfill({ contentType: 'text/html', body: '<title>Fixture</title>' });
        if (path.startsWith('/api/account')) {
          if (!owner || request.headers().authorization !== 'Bearer ' + session) errors.push('wrong session');
          const method = request.method();
          sent.push(method + ' ' + path);
          if (mode === 'expired') return route.fulfill({ status: 401, json: {} });
          if (mode === 'delayed') await gate.promise;
          if (path === '/api/account/profile') return route.fulfill({ json: {
            format: 'violet-night-gaming-profile/v1', game: 'violet-night', sharedGames: 3, correctPredictions: 2,
            originals: 2, continuations: 1, generations: 23, endings: { empty: 3, still: 0, loop: 0, restless: 0 },
            badges: { 'empty-sky': 3 }, crypto: { linked: true, linkedGames: 1, network: 'off-chain', minted: false },
          } });
          if (path === '/api/account/device-summary') {
            if (method === 'PUT') saved = request.postDataJSON();
            if (method === 'DELETE') saved = null;
            return route.fulfill({ json: { summary: saved } });
          }
          if (path === '/api/account/game-details' && method === 'DELETE') return route.fulfill({ json: { changed: 2 } });
          if (path === '/api/account' && method === 'DELETE') return route.fulfill({ json: { erased: 3 } });
          if (path === '/api/account/nft-profile') return route.fulfill({ json: {
            format: 'violet-night-nft-profile/v1', network: 'off-chain', minted: false,
            worlds: [{ id: 'L-XYZ999', measurements: { size: 32, startCells: 4, peakCells: 4, endCells: 4,
              ending: 'still', territory: 4, badges: ['still-life'] },
              metadata: { history: ['a'.repeat(64)],
                attributes: ['Generations', 'Revisions', 'Rank'].map(trait_type => ({ trait_type, value: 1 })) } }],
          } });
        }
        const file = resolve(assets, '.' + (path === '/' ? '/index.html' : path));
        if (request.method() === 'GET' && file.startsWith(assets + sep) && existsSync(file)) return route.fulfill({ path: file });
      }
      errors.push('Unexpected request ' + request.method() + ' ' + path);
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(7500);
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + '/seed');
    await page.evaluate(async ({ pin, session, owner }) => {
      const { store } = await import('./store.js'), { makePin } = await import('./security.js');
      const { encode } = await import('./bech32.js');
      const address = encode('cosmos', Array(32).fill(3));
      store.setLanguage('en'); store.markCreditsSeen(); localStorage.setItem('gol.toured', '1');
      const player = store.create('AmberFern', 'ok', 'human', '25-44');
      Object.assign(player, {
        pin: await makePin(pin), team: 'green', walletSkipped: true, humanCheck: { verdict: 'unchecked', proof: null },
        valueAsked: true, value: 'family', profileTypes: ['anonymous', 'public', 'crypto'],
        games: [{ id: 'L-ABC224', right: true, generations: 4, levels: '0'.repeat(1024), shared: false }],
        ...(owner ? { session, userId: '4_123456', wallet: address, cryptoReady: true, dao: { address }, signedInWith: 'firebase' } : {}),
      });
      store.save(); store.signOut();
    }, { pin, session, owner });
    await page.goto(origin);
    await page.locator('#view').getByRole('button', { name: 'Choose player', exact: true }).click();
    await page.locator('.faces .pick').filter({ hasText: 'AmberFern' }).click();
    await page.locator('#unlock-pin').fill(pin);
    await page.locator('#view.view-play').waitFor();
    await page.evaluate(() => { location.hash = 'players'; });
    const view = page.locator('#view.view-players');
    await view.waitFor();
    const settings = view.locator('.player-privacy');
    const card = name => view.locator('.private-profiles details').filter({ has: page.locator('summary', { hasText: name }) });
    const button = (parent, name) => parent.getByRole('button', { name, exact: true });
    const player = () => page.evaluate(() => JSON.parse(localStorage['gol.profiles'])[0]);
    const confirm = yes => page.once('dialog', d => yes ? d.accept() : d.dismiss());
    const erase = button(view, 'Erase this player and their games');
    const open = name => card(name).locator('summary').click();
    await open('This device');
    assert.match(await card('This device').innerText(), /Generations · 4/);
    assert.deepEqual(sent, []);
    assert.equal(await settings.locator('#share-nickname').isChecked(), false);
    assert.equal(await settings.locator('#link-wallet').isChecked(), false);
    assert.equal(await settings.locator('#share').isDisabled(), !owner);
    if (mode === 'delayed') {
      const started = page.waitForRequest(origin + '/api/account/profile');
      await open('An account'); await started;
      await button(view, 'Switch player').click();
      gate.resolve();
      await page.locator('#view.view-who').waitFor();
      assert.equal(await page.locator('.private-profiles').count(), 0);
    } else if (mode === 'expired') {
      await open('An account');
      await page.waitForFunction(() => JSON.parse(localStorage['gol.profiles'])[0].session === null);
      await erase.click();
      const local = button(view, 'Erase only from this device. Any online data will remain.');
      confirm(false); await local.click(); assert.ok(await player());
      confirm(true); await local.click(); assert.equal(await player(), undefined);
      assert.deepEqual(sent, ['GET /api/account/profile']);
    } else if (mode === 'offline') {
      confirm(false); await erase.click(); assert.ok(await player());
      confirm(true); await erase.click(); assert.equal(await player(), undefined);
      assert.deepEqual(sent, []);
    } else {
      for (const id of ['share', 'share-nickname', 'link-wallet', 'share-answer']) await settings.locator('#' + id).check();
      assert.match(await settings.locator('.sharing-preview').innerText(), /AmberFern/);
      assert.deepEqual(sent, []);
      await open('An account');
      await card('An account').getByText('Generations · 23').waitFor();
      await open('Crypto profile');
      await card('Crypto profile').getByText(/L-XYZ999/).waitFor();
      await open('Private backup');
      const backup = card('Private backup');
      confirm(false); await button(backup, 'Save').click(); assert.equal(saved, null);
      confirm(true); await button(backup, 'Save').click();
      await button(backup, 'Erase').waitFor();
      assert.deepEqual(saved, { games: 1, wins: 1, generations: 4, badges: {} });
      confirm(true); await button(backup, 'Erase').click();
      await button(backup, 'Erase').waitFor({ state: 'hidden' });
      assert.equal(saved, null);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (process.env.PROFILE_SCREENSHOTS) await settings.screenshot({ path: join(process.env.PROFILE_SCREENSHOTS, 'profile-' + width + '.png') });
      const label = 'Remove details from shared games';
      await button(settings, label).click();
      await button(settings.locator('dialog'), 'Cancel').click();
      assert.equal((await player()).linkWallet, true);
      await button(settings, label).click();
      await button(settings.locator('dialog'), label).click();
      await settings.getByText('Details removed. · 2').waitFor();
      const p = await player();
      assert.deepEqual([p.share, p.profileType, p.linkWallet, p.shareValue], [false, 'anonymous', false, false]);
      confirm(true); await erase.click();
      await page.locator('#view.view-home').waitFor();
      assert.equal(await player(), undefined);
      assert.deepEqual(sent, ['GET /api/account/profile', 'GET /api/account/nft-profile', 'GET /api/account/device-summary',
        'PUT /api/account/device-summary', 'DELETE /api/account/device-summary', 'DELETE /api/account/game-details', 'DELETE /api/account']);
    }
    assert.deepEqual(errors, []);
    console.log('Passed', mode, width);
  } finally { gate.resolve(); await context.close(); }
}

async function main() {
  const executablePath = process.env.CHROMIUM_PATH || (process.env.PATH || '').split(delimiter).map(dir => join(dir, 'chromium')).find(existsSync);
  const browser = await chromium.launch({ executablePath, args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'] });
  try {
    for (const mode of ['online', 'offline', 'expired', 'delayed']) await check(browser, mode, 390);
    await check(browser, 'online', 1280);
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
