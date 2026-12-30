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
      !/^\/(?:makers\/)?(?:[\w-]+\.(?:html|css|js|woff2|svg|jpg|webp|avif|png))?$/.test(url.pathname)) return;
  const host = url.hostname;
  // The muses are the crossroads' files, served in their own folder on malign.me (deploy/vps-setup.sh render_makers_pages).
  if (url.pathname.startsWith('/makers/')) return host === 'malign.me' ? join(__dirname, '../crossroads', url.pathname.slice(8) || 'muses.html') : undefined;
  const file = url.pathname.slice(1) || roots.get(host) || 'index.html';
  if (editions.has(host)) return join(__dirname, '../raven', file.endsWith('.html') ? editions.get(host) : 'common', file);
  if (!roots.has(host)) return;
  // Games 8 to 12 come from the game's folder on the garden and workshop hosts (deploy/vps-setup.sh @arcade).
  if (/^(?:www\.)?malign\.(?:me|tech)$/.test(host) && /^arcade-(?:falling|beat|mail|comet|seed)\.(?:js|css)$/.test(file)) return join(__dirname, '..', 'public', file);
  const dir = host === 'malign.io' ? 'crossroads'
    : host === 'shop.gameoflife.digital' && /^(?:catalogue\.(?:html|js)|dao-cover\.jpg)$/.test(file) ? 'shop-adults' : 'playground';
  return join(__dirname, '..', dir, file);
}

const stop = (page, name) => page.locator('.vn-places').getByRole('link', { name, exact: true });
const href = a => a.evaluate(link => link.href);
const explore = async page => {
  // Phones have More in the bottom bar where wide screens have Explore.
  await page.locator('.vn-explore:visible, .vn-more:visible').first().press('Enter');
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
  assert.equal(await page.locator('.vn-port-end').textContent(), { 'Raven map': '🗺️', 'About the author': '🪶' }[label]);
  await page.clock.runFor(260);
  await page.waitForURL(target);
  assert.equal(page.url(), target);
  assert.equal(await page.locator('body').getAttribute('data-edition'), editions.get(new URL(target).hostname));
  assert.equal(await page.evaluate(() => document.referrer), '', 'no flight referrer');
  await noAdultLinks(page);
}

// A paused clock makes the distinction between an animated departure and native navigation observable.
async function direct(page, link, target) {
  await Promise.all([page.waitForURL(target), link.press('Enter')]);
  assert.equal(page.url(), target);
}

async function readBook(page, book, first, second, age, slow = '') {
  const view = slow + '#view-' + age;
  const url = file => 'https://malign.' + (book === 'muses' ? 'me/makers/' : 'io/') + file + '.html' + view;
  await page.goto(url(book));
  await direct(page, page.locator('.h-card[href*="' + first + '.html"]').first(), url(first));
  assert.equal(await page.locator('body.vn-arriving').count(), 0);
  // A chapter turn must complete immediately even on a paused clock.
  await Promise.all([page.waitForURL(url(second)), page.keyboard.press('ArrowRight')]);
  const animated = !slow && await page.evaluate(() => !!window.navigation?.activation?.from);
  assert.equal(await page.locator('body.vn-read-next').count(), Number(animated));
  assert.equal(await page.locator('body.vn-arriving').count(), 0);
  await explore(page);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Escape');
  assert.equal(page.url(), url(second), 'the drawer owns its arrow keys');
  // Touch navigation must ignore pinching, interaction with controls and vertical scrolling.
  const swipe = (selector, x, y, fingers) => page.locator(selector).first().evaluate((element, [x, y, fingers]) => {
    const start = () => new Touch({ identifier: 1, target: element, clientX: 120, clientY: 120 });
    const init = { bubbles: true, cancelable: true };
    element.dispatchEvent(new TouchEvent('touchstart', { ...init, touches: Array.from({ length: fingers }, start) }));
    const end = new Touch({ identifier: 1, target: element, clientX: x + 120, clientY: y + 120 });
    element.dispatchEvent(new TouchEvent('touchend', { ...init, changedTouches: [end] }));
  }, [x, y, fingers]);
  await swipe('.h-prev', 110, 0, 1);
  await swipe('main', 110, 0, 2);
  await swipe('main', 100, -90, 1);
  assert.equal(page.url(), url(second));
  await Promise.all([page.waitForURL(url(first)), swipe('main', 110, 3, 1)]);
  assert.equal(await page.locator('body.vn-read-prev').count(), Number(animated));
  await page.goBack();
  assert.equal(page.url(), url(second));
  assert.equal(await page.locator('body.vn-arriving').count(), 0);
  await page.reload();
  assert.equal(await page.locator('body.vn-read-next,body.vn-read-prev,body.vn-arriving').count(), 0);
}

async function checkJourney(page) {
  const way = 'https://malign.io/roadmap.html';
  // On a phone or tablet the map is a view of its own. On a wide screen it stays beside every view.
  const toMap = async () => { const tab = page.locator('.vn-tabs a[href="#map"]'); if (await tab.isVisible()) await tab.click(); };
  for (const [width, height] of [[320, 568], [1280, 960]]) {
    await page.setViewportSize({ width, height });
    await page.goto(way + '#view-adults');
    await toMap();
    const marks = page.locator('#map .station');
    assert.equal(await marks.count(), 12);
    const areas = await marks.locator('.hit').evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect()));
    for (const [i, a] of areas.entries()) {
      assert.ok(a.width >= 44 && a.height >= 44, `station ${i + 1} has a usable target at ${width}`);
      for (const b of areas.slice(i + 1)) {
        assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.width - 0.1, 'neighbouring targets remain distinct');
      }
    }
    const ids = await marks.evaluateAll(links => links.map(link => link.id.slice('stop-'.length)));
    for (const id of ids) {
      await page.locator('#stop-' + id).press('Enter');
      const active = page.locator('#stage-' + id + ' details[open] > summary:focus');
      await active.waitFor();
      assert.equal(page.url(), way + '#stage-' + id);
      assert.ok(await active.evaluate(node => {
        const { top, bottom } = node.getBoundingClientRect();
        // A wide screen has its places in the top bar, so nothing covers the foot of the page.
        const foot = document.querySelector('.vn-hud').getBoundingClientRect();
        return top >= document.querySelector('.vn-top').getBoundingClientRect().bottom &&
          bottom <= (foot.height ? foot.top : innerHeight);
      }), id + ' behind a bar at ' + width);
      await page.locator('#stage-' + id + ' .st-return').press('Enter');
      await page.locator('#stop-' + id + ':focus').waitFor();
      assert.equal(page.url(), way + '#stop-' + id);
    }
    await page.goBack();
    await page.locator('#stage-12 summary:focus').waitFor();
    // No age is kept: after a reload the stations stay hidden until the visitor chooses the grown-ups' view again.
    await page.reload();
    await page.locator('#stage-12').waitFor({ state: 'hidden' });
    await page.goto(way + '#view-adults');
    await toMap();
    await page.locator('#stop-12').press('Enter');
    await page.locator('#stage-12 details[open] > summary:focus').waitFor();

    // On a rapid return the browser can focus the SVG link, then receive
    // the next keyboard focus move before its queued hashchange is delivered.
    await page.evaluate(() => {
      const stop = document.getElementById('stop-12');
      stop.addEventListener('focus', () => {
        queueMicrotask(() => document.getElementById('stop-11').focus());
      }, { once: true });
    });
    await page.evaluate(() => {
      addEventListener('hashchange', () => { window.returnedTo = document.activeElement.id; }, { once: true });
    });
    await page.locator('#stage-12 .st-return').press('Enter');
    await page.waitForFunction(() => window.returnedTo !== undefined, null, { polling: 16 });
    assert.equal(await page.evaluate(() => window.returnedTo), 'stop-11', 'a delayed return must leave the next station focused');
  }
}

async function checkRaven(page) {
  // The return action must bring the selected link back into view even on a
  // large-print trail taller than the viewport. No choice is stored.
  await page.setViewportSize({ width: 320, height: 480 });
  for (const host of editions.keys()) {
    const base = 'https://' + host + '/';
    await page.goto(base + 'roadmap.html');
    const last = page.locator('.stations a').last();
    await last.press('Enter');
    await page.locator('.story article:last-of-type h2:focus').waitFor();
    await page.locator('.jump').press('Enter');
    assert.ok(await last.evaluate(a => {
      const r = a.getBoundingClientRect();
      return a === document.activeElement && r.top >= 0 && r.bottom <= innerHeight;
    }));
    await last.press('ArrowRight');
    assert.ok(page.url().endsWith('#stage-01'));
    await page.goBack();
    await page.locator('.stations a:last-child[aria-current=step]').waitFor();
    await page.goto(base + 'author.html');
    for (const id of ['letter', 'listen', 'dedications', 'last-line']) {
      await page.locator('.bookmark a[href="#' + id + '"]').press('Enter');
      await page.locator('#' + id + ':focus').waitFor();
      assert.equal(page.url(), base + 'author.html#' + id);
      // The browser moves focus before it dispatches the native hashchange event.
      await page.locator('a[data-sibling]:not([href$="#' + id + '"])').first().waitFor({ state: 'detached' });
      assert.equal(await page.locator('a[data-sibling]').evaluateAll(links => links.every(a => a.hash === location.hash)), true);
      assert.equal(await page.locator('.sound[aria-pressed=true]').count(), 0);
    }
    await page.locator('.closing .to-chapters').press('Enter');
    await page.locator('#chapters:focus').waitFor();
    await page.goBack();
    assert.equal(page.url(), base + 'author.html#last-line');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  }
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
        assert.equal(await page.locator('.vn-view-age').count(), 4);
        assert.equal(await href(page.locator('.vn-view-age[data-age="youngadults"]')), 'https://malign.io/#youngadults' + (shop ? '-shop' : ''));
        const choice = page.locator('.vn-view-age[data-age="adults"]');
        assert.equal(await href(choice), 'https://malign.io/#adults' + (shop ? '-shop' : ''));
        assert.equal(await choice.getAttribute('aria-describedby'), 'vn-view-why');
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('.vn-explore:focus, .vn-more:focus').count(), 1);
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

    // A one-use origin picture must disappear. Back and refresh keep the
    // display preference and the link to the garden without flying again.
    await page.goto('https://malign.me/');
    await page.clock.runFor(450);
    await explore(page);
    await stop(page, 'Music').press('Enter');
    assert.equal(await page.locator('.vn-port-start').textContent(), '🌱');
    assert.equal(await page.locator('.vn-port-end').textContent(), '🎵');
    const landed = page.waitForURL(u => u.hostname === 'malign.io' && u.pathname === '/music.html');
    await page.clock.runFor(260);
    await landed;
    await page.waitForURL('https://malign.io/music.html#view-kids');
    assert.equal(await page.locator('.vn-flight-from').textContent(), 'From the garden');
    assert.equal(await page.locator('.vn-port-start').textContent(), '🌱');
    assert.equal(await page.locator('.vn-port-end').textContent(), '🎵');
    assert.equal(await page.evaluate(() => document.referrer), '');
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('body.vn-arriving').count(), 0);
    await page.reload();
    assert.equal(await page.locator('body.vn-arriving').count(), 0);
    assert.equal(await href(page.locator('.vn-crumbs a').last()), 'https://malign.me/');
    await page.goBack();
    assert.equal(page.url(), 'https://malign.me/');
    await explore(page);
    await stop(page, 'Music').press('Enter');
    await page.keyboard.press('Tab');
    await page.clock.runFor(300);
    assert.equal(page.url(), 'https://malign.me/', 'a second action cancels a pending flight');

    await readBook(page, 'heroes', 'hero-tesla', 'hero-musk', 'kids');
    await readBook(page, 'heroes', 'hero-tesla', 'hero-musk', 'adults', '?slow=1');
    await readBook(page, 'muses', 'muse-conway', 'muse-ghost', 'teens');
    const music = 'https://malign.io/music.html';
    const common = 'https://raven.malign.io/';
    await page.goto(music);
    await checkDrawer(page, common, '');
    for (const [age, suffix] of [['kids', 'me'], ['teens', 'tech'], ['youngadults', 'io'], ['adults', 'io']]) {
      await page.keyboard.press('Escape');
      await page.locator('.vn-choose').press('Enter');
      await page.locator('.vn-view-age[data-age="' + age + '"]').press('Enter');
      await page.waitForURL(music + '#view-' + age);
      const talk = suffix === 'io' ? 'https://malign.io/#' + age + '-talk' : 'https://malign.' + suffix + '/' + age + '-talk.html';
      await checkDrawer(page, 'https://raven.malign.' + suffix + '/', talk);
      await noAdultLinks(page);
    }
    // Bigger and slower, from the game's own link: the size goes along, and every link opens at once.
    await page.goto(music + '?slow=1#view-adults');
    await checkDrawer(page, common, 'https://malign.io/?slow=1#adults-talk');
    await noAdultLinks(page);
    await direct(page, stop(page, 'Roadmap'), common + 'roadmap.html');

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(music + '#view-teens');
    await page.locator('.vn-tabs a[href="#explore"]').click();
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
    await checkJourney(page);
    await checkRaven(page);
    assert.deepEqual(errors, []);
    console.log('Passed twelve station return trips, youth isolation, Raven destinations, page turns, swipe, history, private flights, anchors, Escape and calm reading.');
  } finally { await browser.close(); }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
