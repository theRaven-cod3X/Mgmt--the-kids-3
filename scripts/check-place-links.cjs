// Optional browser QA. Run node scripts/check-place-links.cjs with Playwright and Chromium.
// Every origin resolves to local release files. No running server or live domains are needed.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');

const roots = new Map([
  ['malign.io', 'index.html'], ['malign.me', 'kids.html'], ['malign.tech', 'teens.html'],
  ['malign.shop', 'shop.html'], ['shop.malign.me', 'ideas.html'], ['shop.malign.tech', 'ideas.html'],
  ['shop.gameoflife.digital', 'catalogue.html'],
]);
const editions = new Map([
  ['raven.malign.io', 'crossroads'], ['raven.malign.me', 'garden'], ['raven.malign.tech', 'workshop'],
  ['raven.malign.shop', 'ideas'], ['raven.gameoflife.digital', 'adults'], ['crypto.gameoflife.digital', 'seniors'],
]);

function fixture(url) {
  if (url.protocol !== 'https:' || url.port || url.username || url.password ||
      !/^\/(?:[\w-]+\.(?:html|css|js|woff2|svg))?$/.test(url.pathname)) return;
  const host = url.hostname;
  const file = url.pathname.slice(1) || roots.get(host) || 'index.html';
  if (editions.has(host)) return join(__dirname, '../raven', file.endsWith('.html') ? editions.get(host) : 'common', file);
  if (!roots.has(host)) return;
  const dir = host === 'malign.io' ? 'crossroads'
    : host === 'shop.gameoflife.digital' && /^catalogue\.(html|js)$/.test(file) ? 'shop-adults' : 'playground';
  return join(__dirname, '..', dir, file);
}

const stop = (page, name) => page.locator('.vn-places').getByRole('link', { name, exact: true });
const href = a => a.evaluate(link => link.href);
const explore = async page => {
  await page.locator('.vn-explore').press('Enter');
  await page.locator('.vn-places').waitFor();
};
const noAdultLinks = async page => {
  const targets = await page.locator('a[href]').evaluateAll(links => links.map(a => a.hostname));
  assert.ok(!targets.some(host => /(^|\.)gameoflife\.digital$/.test(host)), page.url());
};

async function checkDrawer(page, edition, talk, fragment = '') {
  await explore(page);
  for (const [label, path] of [['Author', 'author.html'], ['Raven map', fragment], ['Roadmap', 'roadmap.html']]) {
    const link = stop(page, label);
    assert.equal(await href(link), edition + path, label + ' at ' + page.url());
    assert.equal(await link.getAttribute('rel'), 'noreferrer');
  }
  if (talk) assert.equal(await href(stop(page, 'Talk corner')), talk);
  else assert.equal(await stop(page, 'Talk corner').count(), 0);
}

async function fly(page, link, label, target) {
  await link.press('Enter');
  assert.ok(await page.locator('body.vn-warping').count());
  assert.equal(await page.locator('.vn-flight-name').textContent(), label);
  await page.clock.runFor(360);
  await page.waitForURL(target);
  assert.equal(page.url(), target);
  assert.equal(await page.locator('body').getAttribute('data-edition'), editions.get(new URL(target).hostname));
  await noAdultLinks(page);
}

// A paused clock makes the distinction between an animated departure and native navigation observable.
async function direct(page, link, target) {
  await Promise.all([page.waitForURL(target), link.press('Enter')]);
  assert.equal(page.url(), target);
}

async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'en', serviceWorkers: 'block' });
    page.setDefaultTimeout(6000);
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const request = route.request(), url = new URL(request.url());
      const file = fixture(url);
      if (request.method() === 'GET' && file && existsSync(file)) return route.fulfill({ path: file });
      errors.push('Unexpected request to ' + url.origin + url.pathname);
      return route.abort();
    });
    await page.clock.install({ time: new Date('2026-12-17T12:00:00Z') });
    await page.clock.pauseAt(new Date('2026-12-17T12:01:00Z'));

    for (const [age, suffix] of [['kids', 'me'], ['teens', 'tech']]) {
      const edition = 'https://raven.malign.' + suffix + '/';
      const talk = 'https://malign.' + suffix + '/' + age + '-talk.html';
      for (const shop of [false, true]) {
        // A forged view cannot turn either youth host into the adult edition.
        const source = 'https://' + (shop ? 'shop.' : '') + 'malign.' + suffix + '/#view-adults';
        await page.goto(source);
        await checkDrawer(page, edition, talk, shop ? '#ideas' : '');
        await noAdultLinks(page);
        for (const who of ['adults', 'seniors']) {
          const choice = page.locator('.vn-view-age[data-age="' + who + '"]');
          assert.equal(await href(choice), 'https://malign.io/#' + who + (shop ? '-shop' : ''));
          assert.equal(await choice.getAttribute('aria-describedby'), 'vn-view-why');
        }
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('.vn-explore:focus').count(), 1);
        await explore(page);
        await stop(page, 'Author').press('Enter');
        assert.equal(await page.locator('body.vn-warping').count(), 1);
        await page.keyboard.press('Escape');
        await page.clock.runFor(700);
        assert.equal(page.url(), source);
        assert.equal(await page.locator('body.vn-warping').count(), 0);
        await explore(page);
        if (shop) await fly(page, stop(page, 'Raven map'), 'Raven map', edition + '#ideas');
        else await fly(page, stop(page, 'Author'), 'About the author', edition + 'author.html');
      }
    }

    const music = 'https://malign.io/music.html';
    const common = 'https://raven.malign.io/';
    await page.goto(music);
    await checkDrawer(page, common, '');
    for (const [age, suffix] of [['kids', 'me'], ['teens', 'tech'], ['adults', 'io'], ['seniors', 'io']]) {
      await page.keyboard.press('Escape');
      await page.locator('.vn-view-open').press('Enter');
      await page.locator('.vn-view-age[data-age="' + age + '"]').press('Enter');
      await page.waitForURL(music + '#view-' + age);
      const talk = suffix === 'io' ? 'https://malign.io/#' + age + '-talk' : 'https://malign.' + suffix + '/' + age + '-talk.html';
      await checkDrawer(page, 'https://raven.malign.' + suffix + '/', talk);
      await noAdultLinks(page);
    }
    await direct(page, stop(page, 'Roadmap'), common + 'roadmap.html');

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(music + '#view-teens');
    await fly(page, page.locator('main a[data-raven-letter]'), 'About the author', 'https://raven.malign.tech/author.html#listen');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('https://malign.shop/');
    await checkDrawer(page, 'https://raven.malign.shop/', '');
    await direct(page, stop(page, 'Raven map'), 'https://raven.malign.shop/');
    for (const [query, edition] of [['', 'raven'], ['?slow=1', 'crypto']]) {
      await page.goto('https://shop.gameoflife.digital/' + query);
      const base = 'https://' + edition + '.gameoflife.digital/';
      await checkDrawer(page, base, '');
      await direct(page, stop(page, 'Author'), base + 'author.html');
    }
    assert.deepEqual(errors, []);
    console.log('Passed youth isolation, view changes, Raven destinations, preserved anchors, Escape, reduced motion and large print.');
  } finally { await browser.close(); }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
