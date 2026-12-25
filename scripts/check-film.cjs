// Run with node scripts/check-film.cjs [folder] in a QA environment with Playwright and Chromium. CHROMIUM_PATH can
// override the browser. Plays the main game to its last board and makes the film of it, as an MP4 and as a GIF. The
// folder gets both films and pictures of the window. No game server or accounts needed.
const assert = require('node:assert/strict');
const { existsSync, mkdirSync, readFileSync } = require('node:fs');
const { join, resolve, sep } = require('node:path');
const { chromium } = require('playwright');

const origin = 'https://game.example.invalid', assets = resolve(__dirname, '../public'), folder = process.argv[2];
if (folder) mkdirSync(folder, { recursive: true });

/** @param {import('playwright').Browser} browser @param {{ name: string, size: [number, number], language: string, gif?: boolean, rounds: number }} how */
async function check(browser, { name, size: [width, height], language, gif = false, rounds }) {
  const context = await browser.newContext({ serviceWorkers: 'block', offline: true, reducedMotion: 'reduce', locale: 'en', viewport: { width, height }, acceptDownloads: true });
  const errors = [];
  try {
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url()), path = url.pathname;
      if (url.protocol === 'blob:' || url.protocol === 'data:') return route.continue();
      if (url.origin === origin && route.request().method() === 'GET') {
        if (path === '/seed') return route.fulfill({ contentType: 'text/html', body: '<title>Local fixture</title>' });
        if (path === '/api/config') return route.fulfill({ json: {} });
        const file = resolve(assets, '.' + (path === '/' ? '/index.html' : path));
        if (file.startsWith(assets + sep) && existsSync(file)) return route.fulfill({ path: file });
      }
      errors.push('Unexpected request ' + route.request().method() + ' ' + path);
      return route.abort();
    });
    if (gif) await context.addInitScript(() => { delete window.MediaRecorder; }); // as in a browser that can't write films
    await context.addInitScript(() => {
      window.sent = [];
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: (data) => !!data.files });
      Object.defineProperty(navigator, 'share', { configurable: true, value: async (data) => window.sent.push(data.files[0].name + ' ' + data.files[0].type) });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(origin + '/seed');
    await page.evaluate(async (language) => {
      const { store } = await import('./store.js'), { makePin } = await import('./security.js');
      store.setLanguage(language); store.markCreditsSeen(); localStorage.setItem('gol.toured', '1'); localStorage.setItem('gol.introduced', '["games","gallery","leaderboard","friends","stations"]');
      Object.assign(store.create('AmberFern', 'ok', 'human', '25-44'), { pin: await makePin('4821'), team: 'green', wallet: 'local-only-address', walletCustom: true, humanCheck: { verdict: 'unchecked', proof: null, at: new Date().toISOString() }, valueAsked: true, value: 'family', shareValue: false, profileTypes: ['anonymous'] });
      store.save(); store.signOut();
    }, language);
    await page.goto(origin);
    await page.locator('#view .btn').first().waitFor();
    await page.locator('#view .btn').filter({ hasText: language === 'en' ? 'Choose player' : language === 'de' ? 'Spieler wählen' : 'اختيار لاعب' }).click();
    await page.locator('.faces .pick').filter({ hasText: 'AmberFern' }).click();
    await page.locator('#unlock-pin').fill('4821');
    const board = page.locator('.sw-board'), next = page.locator('#hud .arrow.next'), film = page.locator('.sw-film');
    await board.waitFor();
    for (let round = 1; round <= rounds; round++) {
      await page.waitForFunction(() => document.querySelector('.sw-side, .shared-page'));
      assert.equal(await film.count(), 0, 'no film before a round is over');
      if (round === 1) for (const [x, y] of [[3, 2], [4, 3], [2, 4], [3, 4], [4, 4]]) {
        const box = await board.boundingBox();
        await page.mouse.click(box.x + (x + 0.5) * box.width / 8, box.y + (y + 0.5) * box.height / 8);
      }
      await next.click(); // the rival draws, and the first half runs
      await page.locator('.sw-play h3').filter({ hasText: language === 'en' ? 'Half-time' : /./ }).first().waitFor();
      await page.waitForFunction(() => !document.querySelector('#hud .arrow.next')?.disabled);
      await next.click(); // on to the end of the round
      await film.waitFor();
      if (round < rounds) await next.click();
    }
    await film.click();
    const dialog = page.locator('.world-film');
    await dialog.locator('progress').waitFor();
    if (folder) await page.screenshot({ path: join(folder, name + '-making.png') });
    const shown = dialog.locator(gif ? 'img' : 'video'), began = Date.now();
    await shown.waitFor({ timeout: 90000 });
    const took = Date.now() - began;
    const facts = await shown.evaluate(async (one) => {
      if (one instanceof HTMLImageElement) { await one.decode(); return { width: one.naturalWidth, height: one.naturalHeight, length: 0, plays: true }; }
      if (one.readyState < 2) await new Promise((done, fail) => { one.onloadeddata = done; one.onerror = () => fail(new Error('the film does not play')); });
      if (!Number.isFinite(one.duration)) { one.currentTime = 1e6; await new Promise((done) => { one.ondurationchange = done; }); }
      return { width: one.videoWidth, height: one.videoHeight, length: one.duration, plays: !one.paused };
    });
    assert.equal(facts.width, gif ? 480 : 720); assert.equal(facts.height, facts.width);
    if (!gif) {
      assert.ok(facts.length > 3 && facts.length < (rounds === 6 ? 21 : 11.5), `${facts.length} seconds`);
      assert.equal(facts.plays, false, 'nothing moves by itself for somebody who asked for calm');
    }
    const save = dialog.locator('a.primary');
    const [download] = await Promise.all([page.waitForEvent('download'), save.click()]);
    assert.equal(download.suggestedFilename(), gif ? 'my-world.gif' : 'my-world.mp4');
    const bytes = readFileSync(await download.path());
    assert.equal(gif ? bytes.subarray(0, 6).toString() : bytes.subarray(4, 8).toString(), gif ? 'GIF89a' : 'ftyp');
    if (folder) { await download.saveAs(join(folder, name + (gif ? '.gif' : '.mp4'))); await page.screenshot({ path: join(folder, name + '-ready.png') }); }
    await dialog.locator('button').last().click();
    assert.deepEqual(await page.evaluate(() => window.sent), [gif ? 'my-world.gif image/gif' : 'my-world.mp4 video/mp4']);
    const room = await dialog.evaluate((one) => ({ wide: one.scrollWidth - one.clientWidth, right: one.getBoundingClientRect().right - innerWidth, left: one.getBoundingClientRect().left }));
    assert.ok(room.wide <= 1 && room.right <= 0 && room.left >= 0, 'the window fits');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    await film.waitFor(); // and the result is still there
    // Closing it while the film is being made stops the work.
    await film.click(); await dialog.locator('progress').waitFor(); await dialog.locator('button').first().click();
    await dialog.waitFor({ state: 'detached' });
    assert.deepEqual(errors, [], 'nothing is asked of anybody');
    console.log(`Passed ${name}: ${rounds} rounds, ${(bytes.length / 1e6).toFixed(1)} MB, ${gif ? '' : facts.length.toFixed(1) + ' s long, '}made in ${(took / 1000).toFixed(1)} s`);
  } catch (error) {
    if (folder && context.pages()[0]) await context.pages()[0].screenshot({ path: join(folder, name + '-failed.png') });
    throw error;
  } finally { await context.close(); }
}

(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) });
  try {
    const only = process.env.ONLY; // one of the names below
    for (const how of [
      { name: 'desktop', size: [1280, 900], language: 'en', rounds: 6 }, { name: 'gif', size: [390, 844], language: 'en', gif: true, rounds: 6 },
      { name: 'small-arabic', size: [320, 640], language: 'ar', rounds: 1 }, { name: 'flat-german', size: [568, 320], language: 'de', rounds: 2 },
    ]) if (!only || how.name === only) await check(browser, how);
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
