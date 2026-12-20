// Optional browser check: node scripts/check-sso.cjs with Playwright and Chromium.
// All assets and both service callbacks are local fixtures. Nothing goes online.
const assert = require('node:assert/strict');
const { randomBytes, randomInt } = require('node:crypto');
const { existsSync } = require('node:fs');
const { delimiter, join, resolve, sep } = require('node:path');
const { chromium } = require('playwright');

const origin = 'https://game.example.invalid';
const assets = resolve(__dirname, '../public');
const players = ['Teal', 'Ochre'].map(name => ({
  name, pin: String(randomInt(1000, 10000)), session: randomBytes(24).toString('hex'),
}));

async function check(browser, width, client) {
  const context = await browser.newContext({ offline: true, serviceWorkers: 'block', viewport: { width, height: 800 } });
  const host = client + '.gameoflife.invalid', callback = 'https://' + host + '/callback';
  const alias = index => (client === 'wiki' ? 'Wiki' : 'Forum') + '0123456789abcd' + index;
  const url = origin + '/sso.html?' + new URLSearchParams({
    client_id: client, redirect_uri: callback, response_type: 'code', scope: 'openid', show_dao: 'true', state: 'fixture',
  });
  const errors = [], actions = [];
  let expired = false;
  try {
    await context.route('**/*', route => {
      const req = route.request(), target = new URL(req.url()), path = target.pathname;
      if (target.origin + path === callback) return route.fulfill({ contentType: 'text/html', body: '<title>Returned</title>' });
      if (target.origin === origin && req.method() === 'GET') {
        if (path === '/seed') return route.fulfill({ contentType: 'text/html', body: '<title>Test</title>' });
        if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<title>Game</title>' });
        if (path === '/api/oidc/client') return route.fulfill({ json: { id: client, host, name: client } });
        const file = resolve(assets, '.' + path);
        if (file.startsWith(assets + sep) && existsSync(file)) return route.fulfill({ path: file });
      }
      if (target.origin === origin && req.method() === 'POST' && ['/api/oidc/preview', '/api/oidc/authorize'].includes(path)) {
        const body = req.postDataJSON();
        const index = players.findIndex(p => req.headers().authorization === 'Bearer ' + p.session);
        if (body.client_id !== client || body.adult !== true || index < 0 ||
            Object.keys(body).some(k => !['adult', 'scope', 'client_id', 'redirect_uri', 'response_type', 'state', 'show_dao'].includes(k))) {
          errors.push('Unexpected request fields or player');
        }
        actions.push([path.split('/').pop(), index, body.show_dao]);
        if (expired) return route.fulfill({ status: 401, json: { error: 'Sign in to the game first.' } });
        return route.fulfill({ json: path.endsWith('preview') ? { alias: alias(index) } : { redirect: callback } });
      }
      errors.push('Unexpected request to ' + path);
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', () => errors.push('Unexpected script error'));
    const button = name => page.getByRole('button', { name, exact: true });
    const pending = () => page.evaluate(() => sessionStorage.getItem('sso.return'));
    const decline = async () => {
      await page.getByRole('link', { name: 'No, go back' }).click();
      await page.waitForURL(callback + '?error=access_denied&state=fixture');
      await page.goto(origin + '/seed');
      assert.equal(await pending(), null, 'a declined request cannot redirect the next game sign-in');
    };
    await page.goto(url);
    await button('Choose player').click();
    await button('Sign in to the game').waitFor();
    assert.equal(await pending(), null, 'an empty player list must not initiate a return');
    await decline();
    await page.evaluate(async players => {
      const { store } = await import('./store.js'), { makePin } = await import('./security.js');
      for (const { name, pin, session } of players) {
        Object.assign(store.create(name, 'ok', 'human', '25-44'), { session, pin: await makePin(pin) });
      }
      store.save();
      const saved = JSON.parse(localStorage.getItem('gol.profiles'));
      saved.push({ ...saved[0], id: 'legacy', name: 'Underage', ageGroup: '16-17' });
      localStorage.setItem('gol.profiles', JSON.stringify(saved));
    }, players);
    const badge = page.getByRole('checkbox');
    const review = async index => {
      await button(players[index].name).click();
      assert.equal(await badge.count(), 0);
      await page.getByLabel('PIN').fill(players[index].pin);
      await page.getByLabel('PIN').press('Enter');
      await page.getByText(alias(index), { exact: true }).waitFor();
      assert.equal(await badge.isChecked(), false, 'badge starts off for every player regardless of the URL');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'horizontal overflow');
    };
    await page.goto(url);
    await button('Choose player').waitFor();
    assert.equal(await button(players[0].name).count(), 0);
    await button('Choose player').click();
    assert.equal(await button('Underage').count(), 0);
    await review(0);
    await badge.check();
    await button('Choose another player').click();
    await review(1);
    assert.deepEqual(actions, [['preview', 0, undefined], ['preview', 1, undefined]]);
    if (client === 'forum') await badge.check();
    await button('Sign in').click();
    await page.waitForURL(callback);
    assert.deepEqual(actions[2], ['authorize', 1, client === 'forum']);
    await page.goto(url);
    await button('Choose player').click();
    await review(1);
    await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('gol.profiles'));
      saved[1].session = null;
      localStorage.setItem('gol.profiles', JSON.stringify(saved));
    });
    await button('Sign in').click();
    await button(players[0].name).waitFor();
    assert.equal(await button(players[1].name).count(), 0, 'a signed-out account must start over');
    assert.equal(await pending(), null);
    await button('Sign in to the game').click();
    await page.waitForURL(origin + '/#players');
    assert.equal(await pending(), url, 'the second player can explicitly start a game sign-in');
    await page.goto(url);
    await button('Choose player').click();
    await review(0);
    await decline();
    // Older local sessions can lack an expiry. The server still has the last word.
    expired = true;
    await page.goto(url);
    await button('Choose player').click();
    await button(players[0].name).click();
    await page.getByLabel('PIN').fill(players[0].pin);
    await page.getByLabel('PIN').press('Enter');
    await button('Sign in to the game').waitFor();
    assert.equal(await badge.count(), 0);
    assert.equal(await pending(), null);
    await decline();
    assert.equal(actions.filter(([step]) => step === 'authorize').length, 1, 'declining grants no code');
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
}

async function main() {
  const executablePath = process.env.CHROMIUM_PATH || (process.env.PATH || '').split(delimiter).map(dir => join(dir, 'chromium')).find(existsSync);
  const browser = await chromium.launch({ executablePath, args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'] });
  try {
    await check(browser, 320, 'forum');
    await check(browser, 1280, 'wiki');
    console.log('Passed offline SSO review, PIN, player switch, separate badge choices and cancellation');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
