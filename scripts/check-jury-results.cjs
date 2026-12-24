// Optional Playwright regression for the local world jury and ordinary Assembly example.
// Only a synthetic local player with the quiz finished and the wallet skipped.
const assert = require('node:assert/strict');
const { randomInt } = require('node:crypto');
const { existsSync } = require('node:fs');
const engine = process.env.PIP_BROWSER || 'chromium';
assert.ok(['chromium', 'firefox', 'webkit'].includes(engine));
const driver = require('playwright')[engine];

async function roundTrip(browser, origin, width, height, lang) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 720, locale: lang,
    serviceWorkers: 'block', reducedMotion: 'reduce', colorScheme: lang === 'ar' ? 'dark' : 'light' });
  const errors = [], pin = String(randomInt(1000, 10000));
  page.on('pageerror', e => errors.push(e.name));
  page.setDefaultTimeout(15000);
  await page.route('**/*', route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin === origin && req.method() === 'GET') {
      if (url.pathname === '/seed') return route.fulfill({ contentType: 'text/html', body: '<title>Fixture</title>' });
      if (url.pathname === '/api/config') return route.fulfill({ json: { accountsRequired: true, turnstileSiteKey: null, googleClientId: null } });
      if (!url.pathname.startsWith('/api/')) return route.continue();
    }
    errors.push('Unexpected request');
    return route.abort();
  });
  const find = s => page.locator(s), next = find('#hud .arrow.next'), view = find('#view');
  const activate = el => width < 720 ? el.tap() : el.press('Enter');
  const focused = el => el.evaluate(node => node === document.activeElement);
  async function tabTo(selector, key = 'Tab') {
    await page.keyboard.press(key);
    const visible = await view.evaluate(async (panel, selector) => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const el = document.activeElement;
      if (!el.matches(selector)) return false;
      const r = el.getBoundingClientRect(), frame = panel.getBoundingClientRect();
      return r.top >= frame.top - 1 && r.bottom <= frame.bottom + 1 &&
        el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    }, selector);
    assert.ok(visible, [width, height, lang, key, selector].join(' '));
  }
  async function checkResult(scoreOnly = false) {
    await find(scoreOnly ? '.jury-end h2' : '.jury-decision dd').waitFor();
    assert.ok(await focused(find('#jury-title')));
    // Check geometry before any locator action can scroll to the answer for us.
    const missing = await view.evaluate(async (panel, final) => {
      await document.fonts.ready;
      const frame = panel.getBoundingClientRect();
      const selectors = final ? ['.jury-private', '.jury-end h2'] : ['.jury-private', '.jury-answer', '.jury-score'];
      return selectors.filter(selector => {
        const node = panel.querySelector(selector);
        if (!node?.textContent.trim()) return true;
        const r = node.getBoundingClientRect();
        return r.height === 0 || r.top < frame.top - 1 || r.bottom > frame.bottom + 1 ||
          r.left < frame.left - 1 || r.right > frame.right + 1 || panel.scrollWidth > panel.clientWidth + 1 ||
          !node.contains(document.elementFromPoint(r.left + r.width / 4, r.top + r.height / 2));
      });
    }, scoreOnly);
    assert.deepEqual(missing, [], [width, height, lang, ...missing].join(' '));
    const title = await find('.top .brand .status').evaluate(el =>
      [el, el.closest('.brand')].every(node => getComputedStyle(node).overflow === 'visible') &&
      el.textContent.trim().length > 0 && el.getBoundingClientRect().height > 0);
    assert.ok(title, [width, height, lang, 'jury title'].join(' '));
    assert.ok(await next.evaluate(button => button.getBoundingClientRect().height >= 44));
  }

  await page.goto(origin + '/seed');
  await page.evaluate(async ({ pin, lang, large }) => {
    const { store } = await import('./store.js'), { makePin } = await import('./security.js');
    store.setLanguage(lang); store.markCreditsSeen(); store.setSlow(large);
    if (lang === 'ar') store.setTheme('night');
    localStorage.setItem('gol.toured', '1'); localStorage.setItem('gol.introduced', '["games","gallery","leaderboard","friends","stations"]');
    const me = store.create('SampleDemo', 'ok', 'human', '25-44');
    Object.assign(me, { id: 'DEMO-000', pin: await makePin(pin), team: 'blue', walletSkipped: true, cryptoReady: true,
      valueAsked: true, humanCheck: { verdict: 'unchecked', proof: null, at: new Date().toISOString() } });
    store.save(); store.signOut();
  }, { pin, lang, large: width < 800 });
  await page.goto(origin + '/#home');
  await find('#view.view-home').waitFor();
  const label = await page.evaluate(async () => (await import('./speak.js')).t('Choose player'));
  await view.getByRole('button', { name: label, exact: true }).click();
  await view.locator('.faces .pick').filter({ hasText: 'SampleDemo' }).click();
  await find('#unlock-pin').fill(pin);
  await view.locator('.sw-board').waitFor();
  await page.evaluate(() => { location.hash = 'places'; });
  const start = find('.view-places .jury-open').first(), appeal = find('.jury-appeal');
  await activate(start);
  async function play() {
    for (let i = 0; i < 3; i++) {
      const radio = find('.jury-choices input').nth(i);
      if (width < 720) await find('.jury-choices label').nth(i).tap();
      else await radio.press('Space');
      assert.ok(await radio.isChecked());
      await activate(next);
      await checkResult();
      await activate(next);
    }
  }
  await play();
  await checkResult(true);
  const score = await find('.jury-end h2').innerText();
  const intact = await find('.jury-rank dd').evaluateAll(nodes => nodes.length === 3 &&
    nodes.every(el => el.getBoundingClientRect().height <= parseFloat(getComputedStyle(el).lineHeight) + 1));
  assert.ok(intact, [width, height, lang, 'rank'].join(' '));
  await tabTo('.jury-history summary');
  await tabTo('.jury-souvenir summary');
  await tabTo('.jury-history summary', 'Shift+Tab');
  await activate(appeal);
  await play();
  await appeal.waitFor();
  assert.ok(await focused(appeal));
  assert.equal(await find('.jury-end h2').innerText(), score);
  await activate(next);
  // The return page restores focus on its next animation frame.
  await find('.view-places .jury-open:focus').waitFor();
  assert.ok(await focused(start));
  assert.deepEqual(errors, []);
  await page.close();
  console.log(width, height, lang, 'six practice decisions, written score and return passed');
}

async function run() {
  const { createServer } = await import('../server/server.js');
  const game = createServer({ dbPath: ':memory:', pipWriter: null, pipChat: null });
  const browser = await driver.launch(engine === 'chromium' ? {
    executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP localhost 127.0.0.1, MAP * ~NOTFOUND'],
  } : { executablePath: driver.executablePath() });
  try {
    await new Promise((resolve, reject) => game.once('error', reject).listen(0, '127.0.0.1', resolve));
    const origin = 'http://localhost:' + game.address().port;
    for (const [w, h, lang] of [
      [320, 568, 'en'], [320, 568, 'de'], [360, 740, 'ar'], [480, 320, 'el'], [480, 320, 'ms'],
      [320, 480, 'de'], [320, 480, 'nl'], [320, 480, 'ms'], [320, 480, 'id'],
      [568, 320, 'en'], [568, 320, 'de'], [660, 340, 'id'], [768, 320, 'sw'], [768, 320, 'tl'],
      [768, 320, 'zh'], [780, 360, 'nl'], [1440, 940, 'en'],
    ]) await roundTrip(browser, origin, w, h, lang);
  } finally { await browser.close(); game.closeAllConnections(); game.close(); }
}
run().catch(e => {
  if (e.code === 'ERR_ASSERTION' && /^\d+ \d+ \w+ /.test(e.message)) console.error(e.message.split('\n')[0]);
  console.error(e.name, e.stack?.split('\n').filter(line => line.includes('check-jury-results.cjs:')));
  process.exitCode = 1;
});
