// Optional Playwright regression for the adult wallet quiz. Isolated local players only.
// No provider, account service, address, signature, submission or outgoing web request.
const assert = require('node:assert/strict');
const { randomInt } = require('node:crypto');
const { existsSync } = require('node:fs');
const { chromium } = require('playwright');

async function visible(control) {
  await control.waitFor();
  assert.ok(await control.evaluate(node => {
    const view = document.getElementById('view'), screen = view.getBoundingClientRect();
    const box = node.getBoundingClientRect();
    return view.scrollWidth <= view.clientWidth + 1 && box.top >= screen.top - 1 &&
      box.bottom <= screen.bottom + 1 && node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
  }), 'control should fit between the header and play controls');
}
const focused = control => control.evaluate(node => document.activeElement === node);

async function check(browser, base, width, height, lang, games) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 720, locale: lang,
    serviceWorkers: 'block', reducedMotion: 'reduce', colorScheme: lang === 'ar' ? 'dark' : 'light' });
  const errors = [], pin = String(randomInt(1000, 10000));
  page.on('pageerror', error => errors.push(error.name));
  page.setDefaultTimeout(15000);
  await page.route('**/*', route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin === base && req.method() === 'GET') {
      if (url.pathname === '/seed') return route.fulfill({ contentType: 'text/html', body: '<title>Fixture</title>' });
      if (url.pathname === '/api/config') return route.fulfill({ json: { accountsRequired: true, turnstileSiteKey: null, googleClientId: null } });
      if (!url.pathname.startsWith('/api/')) return route.continue();
    }
    errors.push('Unexpected request');
    return route.abort();
  });
  const view = page.locator('#view'), question = page.locator('#wallet-question'), input = page.locator('#wallet-custom');
  const label = key => page.evaluate(async k => (await import('./speak.js')).t(k), key);
  const choose = control => games || width >= 720 ? control.press('Enter') : control.tap();
  const options = page.locator('.wallet-choices button');
  const inspect = async () => {
    await visible(question);
    assert.ok(await focused(question) || await focused(view.locator('details.keep[open] > summary')));
    assert.equal(await question.getAttribute('aria-describedby'), 'wallet-progress');
    assert.equal(await input.count(), 0);
    assert.equal(await options.count(), 3);
    const boxes = await options.evaluateAll(nodes => nodes.map(node => {
      const { y, width, height } = node.getBoundingClientRect();
      return { y, width, height };
    }));
    assert.ok(boxes.every(box => box.y === boxes[0].y && box.width >= 44 && box.height >= 44),
      'Yes and No should come into view together with Not sure between them');
    const before = await question.innerText();
    await options.nth(1).evaluate(node => node.scrollIntoView({ block: 'end', behavior: 'instant' }));
    await choose(options.nth(1));
    await visible(page.locator('.wallet-help:not(:empty)'));
    await visible(options.nth(1));
    assert.equal(await options.nth(1).getAttribute('aria-describedby'), 'wallet-help');
    assert.equal(await question.innerText(), before);
    assert.equal(await input.count(), 0);
    return before;
  };
  await page.goto(base + '/seed');
  await page.evaluate(async ({ pin, lang, width }) => {
    const { store } = await import('./store.js'), { makePin } = await import('./security.js');
    store.setLanguage(lang); store.markCreditsSeen(); store.setSlow(width <= 360 || width === 780);
    if (lang === 'ar') store.setTheme('night');
    localStorage.setItem('gol.toured', '1'); localStorage.setItem('gol.introduced', '["games","gallery","leaderboard","friends","stations"]');
    const me = store.create('SampleDemo', 'ok', 'human', '25-44');
    Object.assign(me, { id: 'DEMO-000', pin: await makePin(pin), team: 'blue', walletSkipped: true, valueAsked: true,
      humanCheck: { verdict: 'unchecked', proof: null, at: new Date().toISOString() } });
    store.save(); store.signOut();
  }, { pin, lang, width });
  await page.goto(base + '/#home');
  await page.locator('#view.view-home').waitFor();
  await view.getByRole('button', { name: await label('Choose player'), exact: true }).click();
  await view.locator('.faces .pick').filter({ hasText: 'SampleDemo' }).click();
  await page.locator('#unlock-pin').fill(pin);
  await view.locator('.picks.wide').waitFor();
  await page.evaluate(games => { location.hash = games ? 'games' : 'wallet'; }, games);
  if (games) {
    await choose(view.getByRole('link', { name: await label('Take the quiz'), exact: true }));
    await visible(question);
    assert.ok(await focused(question));
    await page.keyboard.press('Tab');
    assert.ok(await focused(options.first()));
    await visible(options.first());
    await page.keyboard.press('Shift+Tab');
    await visible(page.locator('details.keep > summary').last());
    assert.ok(await focused(page.locator('details.keep > summary').last()));
    await choose(options.last());
    await visible(page.locator('.keep[open] [data-wallet-focus]'));
    assert.equal(await input.count(), 0);
    assert.equal(await options.count(), 0);
  } else {
    await choose(view.locator('details.keep > summary').last());
    const first = await inspect();
    await choose(options.last());
    await choose(view.locator('.keep[open] .keep-body .actions button').last());
    assert.equal(await question.innerText(), first);
    const seen = new Set();
    for (let n = 0; n < 4; n++) {
      seen.add(await inspect());
      await choose(options.first());
    }
    assert.equal(seen.size, 4);
    await visible(page.locator('.keep[open] [data-wallet-focus]'));
    await input.waitFor();
    assert.equal(await input.getAttribute('dir'), 'ltr');
    const use = view.getByRole('button', { name: await label('Use this address'), exact: true });
    const error = page.locator('#wallet-custom-error');
    for (const edit of ['example', '']) {
      await choose(use);
      await visible(input); await visible(error);
      assert.ok(await focused(input));
      assert.equal(await input.getAttribute('aria-invalid'), 'true');
      assert.match(await input.getAttribute('aria-describedby'), /\bwallet-custom-error\b/);
      await input.fill(edit);
      assert.ok(await error.isHidden());
      assert.equal(await input.getAttribute('aria-invalid'), null);
      assert.equal(await input.getAttribute('aria-describedby'), 'wallet-custom-help');
    }
  }
  if (width >= 1024 && lang === 'en') {
    const labels = view.locator('.level-name');
    assert.equal(await labels.count(), 3);
    assert.ok(await labels.evaluateAll(nodes => nodes.every(node =>
      node.offsetHeight <= parseFloat(getComputedStyle(node).lineHeight) + 1)), 'the desktop labels fit on one line');
  }
  await choose(page.locator('#hud .arrow.next'));
  await page.locator('#view.view-play').waitFor();
  assert.ok(await page.evaluate(async games => {
    const me = (await import('./store.js')).store.current();
    return !me.wallet && !me.session && !me.share && !!me.cryptoReady === !games;
  }, games));
  assert.deepEqual(errors, []);
  await page.close();
  console.log(width, lang, games ? 'Games shortcut, keyboard and skip passed.' : 'Questions, help, pause, restart, field and skip passed.');
}

async function run() {
  const { createServer } = await import('../server/server.js');
  const game = createServer({ dbPath: ':memory:', pipWriter: null, pipChat: null });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP localhost 127.0.0.1, MAP * ~NOTFOUND'],
  });
  try {
    await new Promise((resolve, reject) => game.once('error', reject).listen(0, '127.0.0.1', resolve));
    const base = 'http://localhost:' + game.address().port;
    for (const [w, h, lang] of [[320, 568, 'nl'], [390, 844, 'en'], [360, 740, 'ar'], [780, 360, 'tl'], [1440, 960, 'en']]) {
      for (const games of [true, false]) await check(browser, base, w, h, lang, games);
    }
  } finally { await browser.close(); game.closeAllConnections(); game.close(); }
}
run().catch(error => {
  console.error(error.name, error.stack?.split('\n').filter(line => line.includes('check-wallet-steps.cjs:')));
  process.exitCode = 1;
});
