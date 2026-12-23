// Optional browser QA. Turn every letter, then make and change a code on this device.
// No accounts, network services, prints, clipboard or saved files are involved.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { chromium } = require('playwright');

async function fits(page, selector) {
  // On a phone the next letter is still sliding in from the edge: measure where it comes to rest.
  // An animation that is replaced midway may never settle, so the wait has an end.
  await page.evaluate(() => Promise.race([new Promise(done => setTimeout(done, 3000)), Promise.allSettled(document.getAnimations()
    .filter(a => a.effect?.getComputedTiming().endTime !== Infinity).map(a => a.finished))]));
  const clipped = await page.locator(selector).evaluateAll(nodes => nodes.filter(node => {
    const rect = node.getBoundingClientRect();
    return rect.width && (rect.left < -1 || rect.right > innerWidth + 1 || node.scrollWidth > node.clientWidth + 1);
  }).map(node => node.className || node.tagName));
  assert.deepEqual(clipped, [], new URL(page.url()).pathname + ' has clipped controls');
}

// The adults' pages ask for the birth year first (public/age-door.js).
async function openDoor(page) {
  await page.locator('[data-door="year"]').fill('1980');
  await page.locator('[data-door="next"]').click();
  await page.locator('body[data-year-told]').waitFor({ state: 'attached' });
}

async function make(page, start) {
  await page.goto(start);
  await openDoor(page);
  const el = selector => page.locator(selector);
  await el('#tag-books input').first().waitFor({ state: 'attached' });
  assert.equal(await el('#tag-books input').count(), 10);
  const shelf = el('#tag-shelf > summary');
  await shelf.press('Enter');
  await fits(page, '#make, .codes-level, .codes-level-name, .codes-level-price, .tag-shelf');
  const first = el('#tag-books input').first();
  await first.press('ArrowDown');
  const title = await el('#tag-books input:checked + span').textContent();
  assert.equal(await first.isChecked(), false);
  assert.equal(await el('#tag-selection').textContent(), title);
  await page.keyboard.press('Escape');
  assert.equal(await el('#tag-shelf:not([open]) > summary:focus').count(), 1);
  await shelf.press('Enter');
  await el('#tag-use').click();
  assert.equal(await el('#tag-location:focus').count(), 1);
  await el('#tag-location').fill('Library shelf');
  const create = async () => {
    await el('#make [type=submit]').click();
    await el('#made:focus img.codes-qr').waitFor();
    assert.ok((await el('#made').textContent()).includes(title));
    await fits(page, '#made, .codes-qr, .codes-facts, #made .btn');
  };
  const clean = async () => {
    assert.equal(await el('#made').isVisible(), false);
    assert.equal(await el('#made img').count(), 0);
  };
  await create();
  await el('#tag-location').fill('Story corner');
  await clean();
  await create();
  await el('#tag-levels input').nth(1).check();
  await clean();
  await create();
  await shelf.click();
  await first.check();
  await clean();
}

async function read(page, start, slow) {
  await page.goto(start);
  const el = selector => page.locator(selector);
  await openDoor(page);
  const cards = await el('.p-card').evaluateAll(nodes => nodes.map(node => node.pathname));
  assert.equal(new Set(cards).size, 17);
  await fits(page, '.p-card, .p-grid');
  await el('.p-card').first().click();
  await page.waitForURL(url => url.pathname === cards[0]);
  await openDoor(page);
  const menu = el('.pip-menu-open');
  await menu.press('Enter');
  await fits(page, '.pip-menu, .pip-shelf a');
  await page.keyboard.press('ArrowRight');
  assert.equal(await el('.pip-menu:popover-open').count(), 1);
  await page.keyboard.press('Escape');
  assert.equal(await el('.pip-menu-open:focus').count(), 1);
  for (let i = 0; i < cards.length; i++) {
    const current = new URL(page.url());
    assert.equal(current.pathname, cards[i]);
    assert.equal(current.searchParams.has('slow'), slow);
    assert.equal(await el('.p-bar .p-prev').evaluate(a => a.pathname), cards.at(i - 1));
    await fits(page, '.p-bar, .p-bar a, .p-hero, .p-box');
    const next = cards[(i + 1) % cards.length];
    if (i % 2) await el('.p-next').click();
    else await page.keyboard.press('ArrowRight');
    await page.waitForURL(url => url.pathname === next);
    await openDoor(page); // every letter asks again
  }
  await page.goBack();
  assert.equal(new URL(page.url()).pathname, cards.at(-1));
  await openDoor(page);
  await el('.p-all').click();
  await page.waitForURL(url => url.pathname === '/patrons.html');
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
    const base = 'http://localhost:' + game.address().port + '/';
    for (const [width, height, slow] of [[320,568,false],[360,800,true],[390,844,false],[1440,900,false]]) {
      const errors = [];
      const page = await browser.newPage({ locale: 'en', serviceWorkers: 'block', viewport: { width, height },
        reducedMotion: width === 320 ? 'reduce' : 'no-preference', hasTouch: width < 500 });
      page.setDefaultTimeout(7500);
      page.on('pageerror', () => errors.push('Unexpected script error'));
      await page.route('**/*', route => {
        const req = route.request();
        if (req.method() !== 'GET' || !req.url().startsWith(base) || new URL(req.url()).pathname.startsWith('/api/')) {
          errors.push('Unexpected network request');
          return route.abort();
        }
        return route.continue();
      });
      const view = slow ? '?slow=1' : '';
      await make(page, base + 'codes.html' + view);
      await read(page, base + 'patrons.html' + view, slow);
      await page.close();
      assert.deepEqual(errors, []);
    }
    console.log('Passed the local code maker, 17 letters, page turns and return links at four reader sizes.');
  } finally { await browser.close(); game.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
