// Opt in with node scripts/check-shared-device.cjs in a QA environment with
// Playwright and Chromium. Synthetic profiles, local assets, no live services.
const assert = require('node:assert/strict');
const { randomBytes, randomInt } = require('node:crypto');
const { existsSync } = require('node:fs');
const { delimiter, join, resolve, sep } = require('node:path');
const { chromium } = require('playwright');

const origin = 'https://shared-device.example.invalid';
const assets = resolve(__dirname, '../public');
const player = (name, id, team, value) => ({
  name, id, team, value, pin: String(randomInt(1000, 10000)), session: randomBytes(24).toString('hex'),
});
const first = player('AmberFern', 'L-AAAAAA', 'green', 'family');
const second = player('SilverDune', 'L-BBBBBB', 'red', 'animals');
const remote = {
  id: 'L-CCCCCC', name: 'CloudAtlas', small: '10'.padEnd(64, '0'), big: '10'.padEnd(256, '0'),
  guess: 'dies', alive: false, right: true, generations: 1, levels: '0'.repeat(1024),
  proof: 'a'.repeat(64), crypto: false, level: 0, size: 32, team: 'blue',
};

async function seed(page) {
  await page.goto(origin + '/seed');
  await page.evaluate(async players => {
    const { store } = await import('./store.js'), { makePin } = await import('./security.js');
    const { createRun, fromDigits, colorOf, mosaic } = await import('./life.js');
    store.setLanguage('en'); store.markCreditsSeen(); localStorage.setItem('gol.toured', '1'); localStorage.setItem('gol.introduced', '["games","gallery","leaderboard","friends","stations"]');
    for (const { name, id, team, pin, session, value } of players) {
      const owner = store.create(name, 'ok', 'human', '25-44');
      Object.assign(owner, {
        pin: await makePin(pin), session, team, value, share: true, profileTypes: ['anonymous'],
        valueAsked: true, walletSkipped: true, humanCheck: { verdict: 'unchecked', proof: null, at: new Date().toISOString() },
      });
      const small = '11'.padEnd(64, '0'), big = '11'.padEnd(256, '0');
      const run = createRun(fromDigits(small), fromDigits(big), colorOf(team)).finish();
      owner.games.push({
        id, team, small, big, at: new Date().toISOString(), guess: 'dies', right: !run.alive,
        generations: run.gen, levels: mosaic(run), size: 32, level: 0, shared: false, deleteToken: null,
      });
    }
    store.save(); store.signOut();
  }, [first, second]);
  await page.goto(origin);
}

async function check(browser) {
  const context = await browser.newContext({
    serviceWorkers: 'block', offline: true, reducedMotion: 'reduce', locale: 'en', viewport: { width: 390, height: 844 },
  });
  const errors = [], release = Promise.withResolvers();
  let offerRemote = false;
  try {
    await context.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url()), path = url.pathname;
      if (url.origin === origin && req.method() === 'GET') {
        if (path === '/seed') return route.fulfill({ contentType: 'text/html', body: '<title>Fixture</title>' });
        if (offerRemote && path === '/api/mosaics') return route.fulfill({ json: { mosaics: [remote], next: null } });
        if (offerRemote && path === '/api/mosaics/' + remote.id) {
          await release.promise;
          return route.fulfill({ json: { ...remote, end: '0'.repeat(1024) } });
        }
        if (['/api/mosaics', '/api/leaderboard', '/api/world'].includes(path)) return route.abort();
        // The page asks for one picture to learn whether this server knows addresses with a language (public/flags.js).
        if (/^\/[a-z]{2}\/wolf\.svg$/.test(path)) return route.fulfill({ status: 404, body: '' });
        const file = resolve(assets, '.' + (path === '/' ? '/index.html' : path));
        if (file.startsWith(assets + sep) && existsSync(file)) return route.fulfill({ path: file });
      }
      errors.push('Unexpected request ' + req.method() + ' ' + path);
      return route.abort();
    });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(15000);
    const view = page.locator('#view');
    const button = name => view.getByRole('button', { name, exact: true });
    const visit = async route => {
      await page.evaluate(route => { location.hash = route; }, route);
      await page.locator('#view.view-' + route).waitFor();
    };
    const unlock = async ({ name, pin }) => {
      await button('Choose player').click();
      await page.locator('.faces .pick').filter({ hasText: name }).click();
      await page.locator('#unlock-pin').fill(pin);
      await view.locator('.sw-board').waitFor();
    };
    const next = () => page.locator('#hud .arrow.next').click();
    const choose = async rival => {
      await view.locator('.sw-menu-key, .picks.wide').first().waitFor();
      if (await view.locator('.sw-menu-key').isVisible()) { // the other opponents are in the main game's own menu
        await view.locator('.sw-menu-key').click();
        await page.getByRole('button', { name: 'Other ways to play', exact: true }).click();
      }
      await view.locator('.picks.wide .pick').filter({ hasText: rival }).click();
      await next();
      await view.locator('.gallery').waitFor();
    };
    const tile = id => view.locator('.gallery button:not(.tile-play)[aria-label*="' + id + '"]');
    const privateTo = async (owner, locked) => {
      await tile(owner.id).waitFor();
      const markup = await view.innerHTML(); // includes accessible names as well as visible text
      assert.ok(!markup.includes(locked.id) && !markup.includes(locked.name), 'locked profile exposed in ' + page.url());
    };
    await seed(page);
    await unlock(first);
    await visit('gallery');
    await privateTo(first, second); // server unavailable
    await button('This device').click();
    await privateTo(first, second);
    assert.equal(await view.locator('.tile-open').count(), 1);
    await visit('leaderboard');
    await button('Teams').click();
    await view.locator('.team-row.mine').waitFor();
    assert.deepEqual(await view.locator('.team-score').allTextContents(), ['Won 0, lost 0', 'Won 1, lost 0', 'Won 0, lost 0']);
    await button('Humans').click();
    await view.locator('.board-table tbody tr').first().waitFor();
    await view.locator('.value-row').first().waitFor();
    assert.equal(await view.locator('.board-table tbody tr').count(), 1);
    assert.deepEqual(await view.locator('.value-row').allTextContents(), ['Family1']);
    await visit('play');
    await choose('A human');
    await privateTo(first, second);
    await page.locator('#hud .arrow.prev').click();
    await choose('A bigger world');
    await privateTo(first, second);
    await tile(first.id).click();

    // Both drawings contain enough cells to share. Only the unshared parent blocks this result.
    for (const board of ['.board.s16 button.cell', '.zoom-canvas']) {
      await view.locator(board).first().press('Control+Home');
      for (const key of ['Space', 'ArrowRight', 'Space']) await page.keyboard.press(key);
      await page.locator('#hud .playpad').click();
      await page.locator('#hud .arrow.next.ready').click();
    }
    await view.locator('.forecast-choice').last().click();
    // Pause before a short-lived pattern can finish. Picking a language must never
    // settle the game by leaving #play, even when the choice is outside the quick list.
    await page.locator('#hud .forecast-play').evaluate(play => {
      play.click();
      document.querySelector('#hud .playpad').click();
    });
    await view.getByText('Paused', { exact: true }).waitFor();
    const before = await page.evaluate(async () => (await import('./store.js')).store.current().games.length);
    await page.locator('.top .user .lang-menu summary').click();
    await page.locator('.top .user .lang-menu[open] a[href="#language"], .language-overlay .lingo-browse').click();
    await view.locator('dialog[open] [data-group="Slavic"]').click();
    await view.locator('dialog[open] [data-language="sk"]').click();
    await page.locator('html[lang=sk]').waitFor(); // the language arrives first
    assert.equal(new URL(page.url()).hash, '#play');
    assert.equal(await view.locator('.run-stats').count(), 1);
    await page.locator('.top .user .lang-menu summary').click();
    await page.locator('.top .user .lang-menu[open] button[lang="en"], .language-overlay [data-language="en"]').click();
    await view.getByText('Paused', { exact: true }).waitFor();
    assert.equal(await page.evaluate(async () => (await import('./store.js')).store.current().games.length), before);
    // Resume and open a language group before the next timer tick. The world may
    // finish normally behind the dialog, without dismissing or refocusing it.
    await page.evaluate(() => {
      document.querySelector('#hud .playpad').click();
      document.querySelector('.top .user .lang-menu summary').click();
      document.querySelector('.top .user .lang-menu[open] a[href="#language"], .language-overlay .lingo-browse').click();
      document.querySelector('.language-overlay [data-group="Slavic"]').click();
    });
    await view.locator('.round-outcome').waitFor();
    await view.locator('.language-overlay[open] #language-title:focus').waitFor();
    assert.equal(await view.locator('.language-overlay [data-language="sk"]').count(), 1);
    await page.keyboard.press('Escape');
    await page.locator('.top .lang-menu summary:focus').waitFor();
    assert.equal(await view.locator('.share-open').count(), 0);
    const result = await page.evaluate(async () => {
      const { store } = await import('./store.js'), { eligible, publication } = await import('./share.js');
      const me = store.current(), [child, parent] = me.games;
      const api = { saveGame: () => { throw Error('Attempted to publish a private continuation'); } };
      const { state } = await publication(me, child, 'en', () => true, api).confirm();
      return { parent: child.parent, cells: (child.small + child.big).split('1').length - 1,
        original: eligible(me, parent), continuation: eligible(me, child), state };
    });
    assert.deepEqual(result, { parent: first.id, cells: 4, original: true, continuation: false, state: 'cancelled' });

    // History is capped. Once a private parent drops out, the child still has its mosaic,
    // but no starting board. The network guard above rejects any lookup of that parent ID.
    await next();
    const childId = await page.evaluate(async () => {
      const { store } = await import('./store.js'), me = store.current();
      me.games.pop(); store.save();
      return me.games[0].id;
    });
    await visit('gallery');
    await tile(childId).click();
    const detailView = view.locator('.detail');
    await detailView.waitFor();
    assert.deepEqual(await detailView.locator('figcaption').allTextContents(), ['Mosaic']);
    assert.deepEqual(errors, []);

    // A public board requested by the first player must not start a game for the second.
    await visit('play');
    offerRemote = true;
    await choose('A bigger world');
    const detail = origin + '/api/mosaics/' + remote.id;
    const requested = page.waitForRequest(detail);
    await tile(remote.id).click();
    await requested;
    await page.locator('a.brand').click();
    await unlock(second);
    const received = page.waitForResponse(detail);
    release.resolve();
    await (await received).finished();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await view.locator('.sw-board').isVisible(), true, 'stale world crossed a player switch');
    await visit('gallery');
    // A previous player's device-only filter does not follow them across a lock.
    await tile(remote.id).waitFor();
    await privateTo(second, first);
    assert.equal(await view.locator('.tile-open').count(), 2);
    await button('This device').click();
    await privateTo(second, first);
    assert.equal(await view.locator('.tile-open').count(), 1);
    assert.deepEqual(errors, []);
    console.log('Passed shared-device isolation, private continuations and delayed world handoff');
  } finally { release.resolve(); await context.close(); }
}

async function main() {
  const executablePath = process.env.CHROMIUM_PATH || (process.env.PATH || '').split(delimiter).map(dir => join(dir, 'chromium')).find(existsSync);
  const browser = await chromium.launch({ executablePath, args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'] });
  try { await check(browser); } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
