// Optional Chromium QA. Run node scripts/check-game-gallery.cjs [screenshot directory].
// Both profiles and all public pages are synthetic. No external traffic or account writes.
const assert = require('node:assert/strict');
const { randomBytes, randomInt } = require('node:crypto');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');
const tellYear = require('./tell-year.cjs');

async function fixtures() {
  const { lessonDrawings } = await import('../public/world-block.js');
  const { fromDigits, createRun, mosaic, endState } = await import('../public/life.js');
  function game(letter, day, seed, name, userId) {
    const { small, big } = lessonDrawings(0, seed);
    const run = createRun(fromDigits(small), fromDigits(big), 3).finish();
    return {
      id: 'L-' + letter.repeat(6), name, userId, createdAt: '2026-01-0' + day, small, big,
      right: run.alive, alive: run.alive, guess: 'lives', generations: run.gen, levels: mosaic(run),
      proof: 'a'.repeat(64), crypto: false, level: 0, size: 32, team: 'blue', parent: null, end: endState(run),
    };
  }
  const owner = (name, board) => ({ name, board, pin: String(randomInt(1000, 10000)) });
  return {
    first: owner('AmberFern', game('A', 4, 215, null, null)),
    second: owner('SilverDune', game('B', 1, 0, null, null)),
    // The two newest games deliberately have the same nickname and different numbers.
    online: [game('C', 6, 112, 'CloudAtlas', '1_000001'), game('D', 5, 0, 'CloudAtlas', '1_000002'),
      game('E', 3, 390, null, null), game('F', 2, 61, 'BlueGrove', '1_000001')],
  };
}

async function check(browser, base, width) {
  const { first, second, online } = await fixtures();
  const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce', locale: 'en', serviceWorkers: 'block',
    hasTouch: width < 600, isMobile: width < 600 });
  const errors = [];
  let empty = true, retry = true, detailReads = 0, pending;
  try {
    await context.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url()), path = url.pathname;
      if (url.origin === base && req.method() === 'GET') {
        if (path === '/seed') return route.fulfill({ contentType: 'text/html', body: '<title>Fixture</title>' });
        if (path === '/api/mosaics') {
          const cursor = url.searchParams.get('before');
          if (url.search !== (cursor ? '?paging=2&before=more' : '?paging=2')) errors.push('Unexpected gallery filters sent to the server');
          if (cursor && retry) { retry = false; return route.fulfill({ status: 503, json: {} }); }
          if (empty) return route.fulfill({ json: { mosaics: [], next: null } });
          if (pending) await pending.promise;
          const rows = cursor ? online.slice(2) : online.slice(0, 2);
          return route.fulfill({ json: { mosaics: rows.map(({ end, ...row }) => row), next: cursor ? null : 'more' } });
        }
        const match = online.find(row => path === '/api/mosaics/' + row.id);
        if (match) { detailReads++; return route.fulfill({ json: match }); }
        if (path === '/api/config') return route.fulfill({ json: { accountsRequired: true, turnstileSiteKey: null, googleClientId: null } });
        if (!path.startsWith('/api/')) return route.continue();
      }
      errors.push('Unexpected request ' + req.method() + ' ' + path);
      return route.abort();
    });
    const page = await context.newPage();
    page.on('pageerror', err => errors.push(err.message));
    page.setDefaultTimeout(15000);
    const view = page.locator('#view');
    const button = name => view.getByRole('button', { name, exact: true });
    const visit = async route => {
      await page.evaluate(hash => { location.hash = hash; }, route);
      await page.locator('#view.view-' + route).waitFor();
    };
    const snapshot = async name => {
      await page.evaluate(() => document.fonts.ready);
      assert.ok(await view.evaluate(v => v.scrollWidth <= v.clientWidth + 1), name + ' overflow');
      if (process.argv[2]) await page.screenshot({ path: join(process.argv[2], 'gallery-' + name + '-' + width + '.png') });
    };
    const unlock = async ({ name, pin }) => {
      await button('Choose player').click();
      await view.locator('.faces .pick').filter({ hasText: name }).click();
      await page.locator('#unlock-pin').fill(pin);
      await view.locator('.sw-board').waitFor();
    };
    const tile = row => view.locator('.tile-open[aria-label*="' + row.id + '"]');
    // Keep an actual response in flight until the keyboard is on a tile. The
    // locator resolves again after rendering, so replacing the node is fine.
    const retainFocus = async (url, start, target, loaded) => {
      pending = Promise.withResolvers();
      try {
        await Promise.all([page.waitForRequest(base + '/api/mosaics?paging=2' + url), start()]);
        await target.focus();
        assert.ok(await target.evaluate(node => node === document.activeElement));
      } finally {
        pending.resolve();
        pending = null;
      }
      await loaded.waitFor();
      assert.ok(await target.evaluate(node => node === document.activeElement), 'New gallery rows moved keyboard focus');
    };
    const scope = key => view.locator('button[data-scope="' + key + '"]').click();
    const order = async expected => {
      const ids = await view.locator('.tile-open').evaluateAll(nodes => nodes.map(n => n.getAttribute('aria-label').match(/L-[A-Z2-9]{6}/)?.[0]));
      assert.deepEqual(ids, expected.map(row => row.id));
    };
    const friends = () => page.evaluate(async () => (await import('./store.js')).store.current()?.friendNumbers || []);
    await page.goto(base + '/seed');
    await page.evaluate(async profiles => {
      const { store } = await import('./store.js'), { makePin } = await import('./security.js');
      store.setLanguage('en'); store.markCreditsSeen(); localStorage.setItem('gol.toured', '1'); localStorage.setItem('gol.introduced', '["games","gallery","leaderboard","friends","stations"]');
      for (const { name, pin, board } of profiles) {
        const owner = store.create(name, 'ok', 'human', '25-44');
        Object.assign(owner, {
          pin: await makePin(pin), team: 'blue', walletSkipped: true, valueAsked: true,
          humanCheck: { verdict: 'unchecked', proof: null, at: new Date().toISOString() },
        });
        const { id, small, big, levels, right, generations, guess, team, level, size } = board;
        owner.games.push({ id, small, big, levels, right, generations, guess, team, level, size,
          at: board.createdAt + 'T12:00:00Z', shared: false, deleteToken: null });
      }
      store.save(); store.signOut();
    }, [first, second]);

    const checkDrawer = async unlocked => {
      const menu = page.locator('#user .gear');
      await menu.press('Enter');
      const drawer = page.locator('#nav.open');
      await drawer.waitFor();
      if (width <= 720) {
        const shortcuts = drawer.locator('.drawer-jumps');
        assert.equal(await shortcuts.getByRole('button', { name: 'DAO', exact: true }).count(), unlocked ? 1 : 0);
        await shortcuts.getByRole('button', { name: 'Settings', exact: true }).press('Enter');
        assert.equal(await drawer.locator('h2:focus').innerText(), 'Settings');
      }
      for (const href of ['dao.html', 'forum.html#room-games', 'wiki.html#charter', 'https://shop.gameoflife.digital/', '#players']) {
        assert.equal(await drawer.locator('a[href="' + href + '"]').count(), unlocked ? 1 : 0, href);
      }
      for (const href of ['https://raven.gameoflife.digital/author.html', 'https://malign.io/#adults']) {
        assert.equal(await drawer.locator('a[href="' + href + '"]').getAttribute('rel'), 'noreferrer');
      }
      await page.keyboard.press('Escape');
      assert.ok(await menu.evaluate(node => node === document.activeElement));
    };
    await page.goto(base + '/#games');
    const hub = view.locator('.games-sky');
    await hub.getByText('Choose player', { exact: true }).waitFor();
    await checkDrawer(false);
    await hub.getByText('New player', { exact: true }).waitFor();
    assert.equal(await hub.locator('[href="#wallet"], [href*="forum.html"]').count(), 0);
    await hub.locator('[href="#gallery"]').click();
    await tellYear(page);
    const add = view.locator('.gallery .gallery-add');
    await add.waitFor();
    await view.getByText('No games here yet.', { exact: true }).waitFor();
    await order([]);
    await snapshot('empty');
    await add.click();
    await page.locator('.view-who').getByText('New player', { exact: true }).waitFor();
    assert.equal(await page.locator('.practice-board, #year').count(), 0, 'a guest chooses a player first');
    await visit('home');
    await unlock(first);
    // Review the first drawing without changing the saved result, or scoring the round twice.
    await page.locator('#hud .arrow.next').click();
    await view.locator('.shared-world[data-mode=half]').waitFor();
    await view.locator('.sw-board').click();
    await page.locator('#hud .arrow.next').click();
    await view.locator('.shared-world[data-mode=result]').waitFor();
    const round = async () => ({
      board: await view.locator('.sw-board').evaluate(canvas => canvas.toDataURL()),
      score: await view.locator('.sw-rounds, .sw-key, .sw-life').allTextContents(),
    });
    const finished = await round();
    await view.locator('.sw-replay summary').click();
    const review = view.locator('.sw-replay input');
    await review.press('End');
    await view.locator('.sw-replay span', { hasText: 'Generation 6 of 6' }).waitFor();
    assert.deepEqual(await round(), finished);
    await review.press('Home');
    await view.locator('.sw-replay span', { hasText: 'Generation 0 of 6' }).waitFor();
    await view.locator('.sw-replay summary').click();
    await page.waitForFunction(() => !document.querySelector('.sw-replay').open);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.deepEqual(await round(), finished);
    // A previous sign-in can expire between unlocking the local player and opening Games.
    await page.evaluate(async session => {
      const { store } = await import('./store.js');
      Object.assign(store.current(), { session, sessionUntil: new Date(Date.now() - 60000).toISOString() });
      store.save();
    }, randomBytes(24).toString('hex'));
    await visit('games');
    await hub.locator('[href="#players"]').waitFor();
    await hub.locator('[href="forum.html#room-games"]').waitFor();
    await checkDrawer(true);
    await snapshot('hub');
    await hub.getByText('Sign in or register', { exact: true }).click();
    await page.locator('#view.view-wallet details.keep[open] [data-key="password"]').click();
    await view.locator('#account-name').waitFor();
    await button('Make an account').waitFor();

    empty = false;
    const [friend, sameName, anonymous, older] = online;
    await retainFocus('', () => visit('gallery'), tile(first.board), tile(friend));
    await order([friend, sameName, first.board]);
    await add.waitFor();
    assert.equal(await tile(second.board).count(), 0);
    await button('Show more').click();
    await button('Try again').waitFor();
    await order([friend, sameName, first.board]);
    await button('Try again').click();
    await tile(older).waitFor();
    await order([friend, sameName, first.board, anonymous, older]);
    const sort = view.locator('select.gallery-sort');
    await sort.selectOption('oldest');
    await order([older, anonymous, first.board, sameName, friend]);
    await sort.selectOption('generations');
    // With 24-generation boards, D, A, E and F all run the full 24 and fall back to newest
    // first; the newest game, C, stops at 21 and so comes last.
    await order([sameName, first.board, anonymous, older, friend]);
    await sort.selectOption('newest');
    await scope('mine');
    await order([first.board]);
    await scope('all');
    await view.evaluate(v => { v.scrollTop = 0; });
    await snapshot('all');
    await tile(anonymous).click();
    const details = view.locator('.detail');
    await details.waitFor();
    assert.equal(await details.getByText('Add a friend').count(), 0);
    await details.getByRole('button', { name: 'Close', exact: true }).click();
    await view.locator('.tile-open:focus').waitFor();
    assert.ok(await tile(anonymous).evaluate(tile => tile === document.activeElement));
    await tile(friend).click();
    await details.getByText('Add a friend', { exact: true }).click();
    assert.deepEqual(await friends(), [friend.userId]);
    await details.getByRole('button', { name: 'Close', exact: true }).click();
    await view.locator('.tile-open:focus').waitFor();
    assert.ok(await tile(friend).evaluate(tile => tile === document.activeElement));
    await scope('friends');
    await order([friend, older]);
    await snapshot('friends');
    await scope('others');
    await order([sameName, anonymous]);
    await scope('all');
    await button('This device').click();
    await order([first.board]);

    // The saved number must survive a lock, but never affect another player.
    await visit('home');
    await unlock(second);
    assert.deepEqual(await friends(), []);
    await visit('gallery');
    await tile(second.board).waitFor();
    await tile(friend).waitFor();
    assert.equal(await tile(first.board).count(), 0);
    const replay = view.locator('.tile-play[aria-label*="' + sameName.id + '"]');
    await retainFocus('&before=more', () => button('Show more').press('Enter'), replay, tile(older));
    await scope('friends');
    await order([]);
    await visit('home');
    await unlock(first);
    assert.deepEqual(await friends(), [friend.userId]);
    await visit('players');
    await view.getByRole('button', { name: 'Friends', exact: true }).click();
    await view.getByRole('button', { name: /Remove friend/ }).click();
    assert.deepEqual(await friends(), []);

    // An invite cannot reveal a profile, fetch a game automatically or add a friend.
    const before = detailReads;
    await retainFocus('', async () => {
      await page.goto(base + '/?invite=' + older.id + '#gallery');
      await tellYear(page);
      await scope('friends');
    }, view.locator('.gallery-hint button'), view.locator('[data-scope="all"] span', { hasText: '2' }));
    await scope('all');
    await tile(friend).waitFor();
    const invitation = button('Game from an invitation');
    assert.equal(await invitation.count(), 0);
    await visit('home');
    await unlock(first);
    await visit('gallery');
    await invitation.waitFor();
    assert.equal(detailReads, before);
    await invitation.click();
    await details.getByText(older.id, { exact: true }).waitFor();
    assert.equal(detailReads, before + 1);
    assert.deepEqual(await friends(), []);
    assert.deepEqual(errors, []);
    console.log(width, 'passed. Guest practice, adult links, keyboard focus, retry, sorting, private friends, profile handoff and invites.');
  } finally { await context.close(); }
}

async function main() {
  const { createServer } = await import('../server/server.js');
  const app = createServer({ dbPath: ':memory:', pipWriter: null, pipChat: null, ballotJournal: null });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined) });
  try {
    await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + app.address().port;
    for (const width of [390, 1366]) await check(browser, base, width);
  } finally { await browser.close(); app.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
