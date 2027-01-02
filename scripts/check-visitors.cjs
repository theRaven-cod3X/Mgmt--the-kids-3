// Optional browser check: node scripts/check-visitors.cjs with Playwright and Chromium.
// Opens the visitors' board on this computer only: a real local server with a store in memory, and the passport page with
// its switch turned in the browser's copy. The files keep BOARD_OPEN = false, and nothing goes online.
// Pictures of the pages go to the folder in SHOTS, when there is one.
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { readFileSync, existsSync } = require('node:fs');
const { join, resolve, extname } = require('node:path');
const { chromium } = require('playwright');
const tellYear = require('./tell-year.cjs');

const root = resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' };

(async () => {
  const { createServer } = await import('../server/server.js');
  const { createSqliteStore } = await import('../server/storage/sqlite.js');
  const google = { clientId: 'fixture', verify: async (/** @type {unknown} */ sub) => typeof sub === 'string' && sub ? { sub } : null };
  const browser = await chromium.launch();
  try {
    // Each width has its own server: the game allows one address only so many changes a minute.
    await Promise.all([390, 320, 1280].map(async (width) => {
      const server = createServer({ store: createSqliteStore({ dbPath: ':memory:' }), accountSecret: randomBytes(32).toString('hex'), google, requireAccount: true, pipWriter: null, pipChat: null, visitorsOpen: true });
      await new Promise((done) => server.listen(0, '127.0.0.1', () => done(null)));
      const origin = 'http://127.0.0.1:' + server.address().port;
      const session = async () => (await (await fetch(origin + '/api/account/google', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ credential: randomBytes(9).toString('hex') }) })).json()).session;
      const context = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block' });
      const page = await context.newPage(), errors = [], away = [];
      page.on('pageerror', (error) => errors.push(error.message));
      const shot = async (name) => { if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, `${name}-${width}.png`), fullPage: true, animations: 'disabled' }); };
      const button = (name) => page.getByRole('button', { name, exact: true });
      const fits = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'horizontal overflow');

      // malign.io from this folder, with the switch turned in the browser's copy alone.
      await context.route((url) => url.protocol === 'https:', (route) => {
        const url = new URL(route.request().url());
        const file = join(root, 'crossroads', url.pathname);
        if (url.hostname !== 'malign.io' || !existsSync(file) || !extname(file)) { away.push(url.href); return route.fulfill({ contentType: 'text/html', body: '<title>Elsewhere</title>' }); }
        let body = readFileSync(file);
        if (url.pathname === '/passport-core.js') {
          const text = body.toString();
          assert.match(text, /export const BOARD_OPEN = false;/);
          body = Buffer.from(text.replace('BOARD_OPEN = false', 'BOARD_OPEN = true'));
        }
        return route.fulfill({ contentType: TYPES[extname(file)] || 'application/octet-stream', body });
      });
      const passport = async (age) => {
        await page.goto('https://malign.io/passport.html');
        await page.evaluate(async (age) => {
          localStorage.clear();
          const core = await import('/passport-core.js'), keep = await import('/passport-store.js');
          const made = core.addStamp(core.addStamp(core.newPassport({ lang: 'en', age, name: [3, 14], animal: 4, element: 'water' }), 'landed'), 'builder');
          keep.keepPassport(made, await core.lockFor('2468'), undefined, { add: true });
        }, age);
        await page.reload();
        await page.locator('#passport input.pin').fill('2468');
        await button('Open my passport').click();
        await page.getByRole('heading', { name: 'Your passport', exact: true }).waitFor();
      };
      await passport('kids');
      assert.equal(await page.locator('.pp-board').count(), 0, 'a child sees no board');
      await passport('adults');
      await page.locator('.pp-tabs [data-page="grown"]').click();
      await page.locator('.pp-tabs [data-page="grown"]').click();
      await page.locator('.pp-board').first().waitFor();
      await page.getByText('Nothing is sent, unless a grown-up publishes a card').waitFor({ state: 'attached' });
      assert.equal(await page.locator('.pp-board input[type="text"]').count(), 0, 'no username is typed on malign.io');
      await page.getByRole('checkbox', { name: 'My animal' }).check();
      await page.getByRole('checkbox', { name: 'My stamps' }).check();
      await shot('passport');
      await fits();
      away.length = 0;
      await button('Sign in and publish').click();
      await page.waitForURL('https://gameoflife.digital/visitors.html#card-*');
      const hash = new URL(page.url()).hash;
      assert.ok(away.every((url) => !url.includes('card-') || url.includes('#card-')), 'the card stays after the #');

      // The adults' page.
      const requests = [];
      page.on('request', (r) => { if (r.url().includes('/api/')) requests.push(r.method() + ' ' + new URL(r.url()).pathname); });
      await page.goto(origin + '/visitors.html' + hash);
      await page.locator('#age-door').waitFor();
      assert.deepEqual(requests, [], 'nothing is asked before the birth year');
      await tellYear(page);
      assert.equal(new URL(page.url()).hash, '');
      await button('Choose player').click();
      await button('Sign in').waitFor();
      await page.evaluate(async (sessions) => {
        const { store } = await import('./store.js'), { makePin } = await import('./security.js');
        for (const [i, session] of sessions.entries()) Object.assign(store.create(['Teal', 'Ochre'][i], 'ok', 'human', '25-44'), { session, pin: await makePin('1357') });
        store.save();
      }, [await session(), await session()]);
      const enter = async (name) => {
        await page.goto(origin + '/visitors.html');
        await tellYear(page);
        await button('Choose player').click();
        await button(name).click();
        await page.getByLabel('PIN').fill('1357');
        await page.getByLabel('I am 18 or older').check();
        await button('Go on').click();
      };
      await enter('Teal');
      await page.getByLabel('With a username I choose').check();
      assert.ok(await button('Publish my card').isDisabled());
      await page.getByRole('textbox', { name: 'Username' }).fill('HappyKid');
      await button('Publish my card').click();
      await page.getByText('this board is for adults only').waitFor();
      assert.ok(!requests.includes('DELETE /api/visitors'));
      await page.getByRole('textbox', { name: 'Username' }).fill('Raven');
      await shot('edit');
      await fits();
      await button('Publish my card').click();
      await page.getByText('Your card is on the board.').waitFor();
      const label = await page.locator('#visitors-mine b').textContent();
      assert.match(String(label), /^Raven#\d{4}$/);
      await page.locator('#visitors-all').getByText(String(label)).waitFor();
      await shot('published');
      await fits();

      // A second adult, anonymous, brings nothing from a passport; then with a username, and reports the first.
      await enter('Ochre');
      await page.getByText('An anonymous card needs something to show.').waitFor();
      await page.locator('#visitors-all').getByRole('button', { name: 'Report ' + label }).click();
      await page.getByLabel('I report this in good faith').check();
      await button('Send the report').click();
      await page.getByText(/Your report R-\w+ has arrived/).waitFor();

      // The first one deletes the card, with one question before it goes.
      await enter('Teal');
      await button('Delete my card').click();
      await button('Yes, delete it').click();
      await page.getByText('Your card is deleted.').waitFor();
      await page.locator('#visitors-all').getByText('No cards yet.').waitFor();

      // The page speaks the language chosen in the game, and fits in it.
      for (const [code, title, dir] of [['de', 'Die Besuchertafel', 'ltr'], ['fi', 'Vierailijoiden taulu', 'ltr'], ['ar', 'لوحة الزوار', 'rtl']]) {
        await page.evaluate((one) => localStorage.setItem('gol.lang', JSON.stringify(one)), code);
        await page.goto(origin + '/visitors.html');
        await tellYear(page);
        await page.getByRole('heading', { name: title, exact: true }).waitFor();
        assert.equal(await page.evaluate(() => document.documentElement.dir), dir);
        await page.locator('#visitors-mine button').first().click();
        await page.locator('#visitors-mine').getByText('Teal', { exact: true }).click();
        await page.locator('#visitors-mine .pin-input').fill('1357');
        await page.locator('#visitors-mine input[type="checkbox"]').check();
        await page.locator('#visitors-mine button[type="submit"]').click();
        await page.locator('#visitors-mine input[value="named"]').check();
        await page.locator('#visitors-name').fill('Raven');
        const english = await page.evaluate(() => (document.querySelector('#visitors')?.textContent ?? '').match(/\b(?:your|card|the board|username|publish)\b/i)?.[0]);
        assert.equal(english ?? null, null, code + ': still in English');
        await shot('edit-' + code);
        await fits();
      }
      await page.evaluate(() => localStorage.setItem('gol.lang', '"en"'));

      // A young device is sent away, and a young answer at the door opens nothing.
      requests.length = 0;
      await page.goto(origin + '/visitors.html');
      await page.evaluate(() => localStorage.setItem('pip.age', 'teens'));
      await page.goto(origin + '/visitors.html#again').catch(() => {});
      await page.reload().catch(() => {});
      await page.waitForURL('https://malign.io/**');
      assert.deepEqual(requests, []);
      assert.deepEqual(errors, []);
      console.log(`${width} px: publish, refuse, report, delete and the young all as they should be.`);
      await context.close();
      server.close();
    }));
  } finally { await browser.close(); }
})().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });
