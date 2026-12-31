// Family game night, played for real from the first question to the shared picture.
// Run: node scripts/check-game-night.cjs [folder for pictures]
// It needs Playwright with Chromium. Nothing goes to the network: every other address is refused.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

const root = path.join(__dirname, '..', 'crossroads'), pictures = process.argv[2];
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', avif: 'image/avif', jpg: 'image/jpeg' };
const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self'; style-src-attr 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

(async () => {
  const browser = await chromium.launch(), seen = new Set();
  const evening = async (/** @type {number} */ players, /** @type {object} */ options, /** @type {string} */ name) => {
    const context = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'reduce', deviceScaleFactor: 2, locale: 'en-GB', ...options }), page = await context.newPage(), errors = [], shown = new Set();
    page.setDefaultTimeout(8000);
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url()), file = path.join(root, url.pathname);
      if (url.hostname !== 'malign.io') { errors.push(url.href); return route.abort(); }
      return fs.existsSync(file) ? route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file).slice(1)] || 'text/plain', headers: { 'Content-Security-Policy': CSP } }) : route.fulfill({ status: 404, body: '' });
    });
    page.on('pageerror', (error) => { if (!/Transition/.test(error.message)) errors.push(error.message); });
    page.on('console', (line) => { if (/Content Security/.test(line.text())) errors.push(line.text()); });
    await page.goto('https://malign.io/game-night.html');
    const stage = page.locator('#game-night'), press = (/** @type {string} */ words) => stage.getByRole('button', { name: words, exact: true }).click();
    const shot = async (/** @type {string} */ what) => {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} ${what}: nothing sticks out`);
      if (pictures && !shown.has(what)) { shown.add(what); await stage.evaluate((one) => { scrollTo({ top: one.getBoundingClientRect().top + scrollY - 80, behavior: 'instant' }); }); await page.screenshot({ path: path.join(pictures, `${name}-${what}.png`) }); }
    };
    const { friends } = { friends: (/** @type {boolean[]} */ lit, /** @type {number} */ at) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((x) => [at % 4 + x, Math.floor(at / 4) + y, x || y])).filter(([x, y, other]) => other && x >= 0 && x < 4 && y >= 0 && y < 4 && lit[y * 4 + x]).length };
    /** @type {Record<string, () => Promise<void>>} */
    const answer = {
      'Animal charades': async () => { const before = await stage.locator('.gn-card').innerText(); await press('Another animal'); assert.notEqual(await stage.locator('.gn-card').innerText(), before); await press('They got it!'); },
      'Copy the stars': async () => {
        const cells = stage.locator('.gn-cell'), lit = await cells.evaluateAll((all) => all.flatMap((one, i) => one.classList.contains('lit') ? [i] : []));
        assert.equal(lit.length, 4);
        await press('I am ready');
        assert.equal(await stage.locator('.gn-cell.lit').count(), 0, 'the stars hide');
        await cells.nth([...Array(16).keys()].find((at) => !lit.includes(at)) ?? 0).click();
        assert.match(await stage.locator('.gn-says').innerText(), /^Not that one/);
        await cells.nth(lit[0]).click();
        await press('Show me again');
        assert.equal(await stage.locator('.gn-cell.lit').count(), 4);
        await press('I am ready');
        assert.equal(await stage.locator('.gn-cell.lit').count(), 1, 'what was found stays');
        for (const at of lit.slice(1)) await cells.nth(at).click();
      },
      'One is different': async () => {
        const all = await stage.locator('.gn-cell').allInnerTexts(), odd = all.findIndex((one) => all.filter((other) => other === one).length === 1);
        await stage.locator('.gn-cell').nth((odd + 1) % 12).click();
        assert.match(await stage.locator('.gn-says').innerText(), /twin/);
        await stage.locator('.gn-cell').nth(odd).click();
      },
      'How many stars?': async () => press(String((await stage.locator('.gn-sky span').allInnerTexts()).filter((one) => one.trim()).length)),
      'Wake the square': async () => {
        const board = await stage.locator('.gn-cell').evaluateAll((all) => all.map((one) => [one.classList.contains('lit'), one.textContent === '?']));
        const right = board.findIndex(([, mark], at) => mark && friends(board.map(([on]) => on), at) === 3), wrong = board.findIndex(([, mark], at) => mark && at !== right);
        await stage.locator('.gn-cell').nth(wrong).click();
        assert.match(await stage.locator('.gn-says').innerText(), /exactly three/);
        await stage.locator('.gn-cell').nth(right).click();
      },
      'Clap it back': async () => { await press('Let me hear it'); await press('We did it!'); },
    };
    await shot('1-how-many');
    await press(String(players));
    for (let round = 0; round < 2; round++) {
      assert.equal(await stage.locator('.gn-games li').count(), 3);
      if (!round) await shot('2-three-games');
      await press('Start');
      for (let turn = 0; turn < players * 3; turn++) {
        await stage.getByRole('heading', { name: 'Pass the phone to' }).waitFor();
        if (turn === players * 2) await shot('4-pass');
        await press('That is me');
        const game = await stage.locator('h2').innerText();
        seen.add(game);
        await shot('3-' + game.replace(/\W+/g, '-').toLowerCase());
        await answer[game]();
      }
      await stage.getByRole('heading', { name: 'You made it together!' }).waitFor();
      assert.equal(await stage.locator('.gn-picture rect[fill="#26305f"]').count(), 0, 'the whole picture is lit');
      if (!round) await shot('5-together');
      const saved = page.waitForEvent('download');
      await press('Save our picture');
      const data = fs.readFileSync(await (await saved).path());
      assert.equal(data.subarray(1, 4).toString(), 'PNG');
      if (pictures) fs.writeFileSync(path.join(pictures, name + '-saved.png'), data);
      await press('Play again');
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(await page.evaluate(() => [Object.keys(localStorage), sessionStorage.length]), [[], 0], 'nothing is kept');
    await context.close();
  };
  await Promise.all([evening(4, { viewport: { width: 390, height: 844 } }, 'phone'), evening(2, { viewport: { width: 320, height: 568 } }, 'small'), evening(6, { viewport: { width: 1280, height: 800 } }, 'computer'), evening(3, { viewport: { width: 844, height: 390 } }, 'sideways')]);
  assert.equal(seen.size, 6, 'all six games were played');
  await browser.close();
  console.log('Family game night: four evenings for two of every table, six games and the picture are fine.');
})().catch((error) => { console.error(error); process.exit(1); });
