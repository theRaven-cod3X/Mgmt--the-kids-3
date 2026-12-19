// Optional QA: node scripts/check-flight.cjs with Playwright and Chromium.
// Route the actual site origins to local files. Never contact a live service.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');

const mars = 'https://malign.io/';
const stops = ['https://malign.me/', 'https://malign.tech/', 'https://gameoflife.digital/', 'https://gameoflife.digital/?slow=1'];
const path = (page, age) => page.locator('#paths a[data-key="' + age + '"]');
const href = link => link.evaluate(a => a.href);

async function play(page, age, destination) {
  await page.locator('#play').press('Enter');
  assert.equal(await page.locator('#play').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#arcade').isVisible(), false, 'still waiting for an age choice');
  await path(page, age).press('Enter');
  if (age === 'kids') {
    for (const n of ['3','2','1']) {
      assert.equal(await page.locator('#count').textContent(), n);
      await page.clock.runFor(500);
    }
    await page.clock.runFor(850);
  } else await page.clock.runFor(2350);
  await page.locator('#arcade[open]').waitFor();
  assert.equal(await href(page.locator('#open-stop')), destination);
  assert.equal(await page.locator('#lives i:not(.lost)').count(), 3);
  assert.equal(await page.locator('#flight-level').textContent(), 'Level 1');
  assert.equal(await page.locator('#flight-distance').textContent(), '0 km');
  assert.equal(await page.locator('#visit-best').isVisible(), false);
}

async function quiz(page, skip = false) {
  const panel = page.locator('#alignment');
  await panel.waitFor();
  assert.equal(await page.locator('#again').isVisible(), false);
  assert.equal(await page.locator('#survivor').evaluate(el => el.style.opacity), '0');
  if (skip) await page.locator('#skip-check').press('Enter');
  else {
    for (const [i, title] of [/job/, /Beep|AI plays/, /peace/].entries()) {
      assert.equal(await page.locator('#stage-number').textContent(), (i+1) + ' of 3');
      assert.match(await page.locator('#check-question').textContent(), title);
      await panel.locator('#options button').nth(i).press('Enter');
      await page.locator('#reply').waitFor();
      await page.locator('#next-check').press('Enter');
    }
  }
  assert.equal(await panel.isVisible(), false);
  assert.equal(await page.locator('#reply').textContent(), '');
}

async function calmWin(page) {
  assert.equal(await page.locator('#flap').isVisible(), false);
  assert.match(await page.locator('#flight-points').textContent(), /Step by step.*No score/);
  for (let turn = 1; turn <= 7; turn++) {
    assert.equal(await page.locator('#flight-level').textContent(), 'Level ' + turn);
    assert.equal(await page.locator('#flight-distance').textContent(), (turn - 1) * 100 + ' km');
    // Choose from the spoken instruction alone.
    const clue = await page.locator('#radio').textContent();
    assert.ok(clue.includes('Meteor ' + turn + ' of 7'), clue);
    assert.match(clue, /is (high|low)/);
    await page.getByRole('button', { name: clue.includes('is high') ? 'Fly low' : 'Fly high' }).press('Enter');
  }
  await quiz(page);
  assert.equal(await page.locator('#passed').textContent(), '7 / 7');
  assert.equal(await page.locator('#flight-level').textContent(), 'Level 7');
  assert.equal(await page.locator('#flight-distance').textContent(), '700 km');
  assert.equal(await page.locator('#visit-best').isVisible(), false);
  assert.match(await page.locator('#flight-points').textContent(), /No score/);
  assert.equal(await page.locator('#lives .lost').count(), 0);
  assert.match(await page.locator('#radio').textContent(), /thank you/i);
}

async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  const errors = [];
  async function check(options, task) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true,
      locale: 'en', serviceWorkers: 'block', ...options });
    page.setDefaultTimeout(5000);
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const request = route.request(), url = new URL(request.url());
      const main = url.origin === 'https://malign.io';
      const youth = url.origin === 'https://malign.me' || url.origin === 'https://malign.tech';
      if ((main || youth) && request.method() === 'GET' && /^\/(?:[\w.-]+\.(?:html|css|js|woff2|svg))?$/.test(url.pathname)) {
        const home = main ? 'index.html' : url.hostname === 'malign.me' ? 'kids.html' : 'teens.html';
        const file = join(__dirname, '..', main ? 'crossroads' : 'playground', url.pathname.slice(1) || home);
        if (existsSync(file)) return route.fulfill({ path: file });
      }
      if (request.isNavigationRequest() && stops.slice(2).includes(url.href)) {
        return route.fulfill({ contentType: 'text/html', body: '<title>Adult destination</title>' });
      }
      errors.push('Unexpected request to ' + url.origin + url.pathname);
      return route.abort();
    });
    try {
      if (options.javaScriptEnabled !== false) {
        await page.clock.install({ time: new Date('2026-12-17T12:00:00Z') });
        await page.clock.pauseAt(new Date('2026-12-17T12:01:00Z'));
      }
      await page.goto(mars);
      await task(page);
    } finally { await page.close(); }
  }
  try {
    await check({ reducedMotion: 'reduce' }, async page => {
      await page.goto(mars + '#seniors');
      await page.locator('.vn-larger .path-name').first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      for (const width of [320, 390, 401, 430, 431, 911, 1024, 1280]) {
        await page.setViewportSize({ width, height: 740 });
        const fit = await page.locator('.path-name').evaluateAll(names => names.length === 4 && names.every(name => {
          const text = document.createRange();
          text.selectNodeContents(name);
          const box = text.getBoundingClientRect(), slot = name.getBoundingClientRect();
          return box.left >= slot.left - 1 && box.right <= slot.right + 1;
        }));
        assert.ok(fit, 'each enlarged flight label fits its space at ' + width);
      }
    });
    await check({ javaScriptEnabled: false }, async page => {
      const plain = page.locator('noscript .plain');
      assert.deepEqual(await plain.locator('a').evaluateAll(links => links.map(a => a.href)), stops);
      assert.equal(await plain.locator('a:visible').count(), 2);
      await plain.locator('summary').press('Enter');
      assert.equal(await plain.locator('a:visible').count(), 4);
    });
    await check({}, async page => {
      assert.deepEqual(await page.locator('#paths a').evaluateAll(links => links.map(a => a.href)), stops);
      await page.clock.runFor(2600);
      assert.equal(await page.locator('#build .set').count(), 3);
      for (let part = 1; part <= 3; part++) {
        await page.locator('#build').tap();
        await page.clock.runFor(550);
        assert.equal(await page.locator('#build .set').count(), part);
      }
      await play(page, 'kids', stops[0] + '#landed-0');
      await page.locator('#flap').tap();
      await page.clock.runFor(240);
      await page.locator('#pause').tap();
      assert.equal(await page.locator('#pause').textContent(), 'Resume');
      const pose = () => page.locator('#runner').getAttribute('transform');
      const paused = await pose();
      const km = () => page.locator('#flight-distance').textContent();
      const held = await km();
      assert.ok(parseInt(held, 10) > 0);
      await page.clock.fastForward(9000);
      assert.equal(await pose(), paused);
      assert.equal(await km(), held);
      await page.locator('#pause').press('Enter');
      for (let crashes = 1; crashes <= 3; crashes++) {
        await page.clock.runFor(crashes === 1 ? 1650 : 2300);
        assert.equal(await page.locator('#lives .lost').count(), crashes);
      }
      await quiz(page);
      await page.clock.runFor(2400);
      assert.match(await page.locator('#radio').textContent(), /Pip is safe/);
      assert.equal(await page.locator('#survivor').evaluate(el => getComputedStyle(el).opacity), '1');
      const best = () => page.locator('#best-flight').textContent();
      const crash = parseInt(await km(), 10);
      assert.ok(crash > 0 && crash < 700);
      const first = 'Level ' + (1 + Math.floor(crash / 100)) + ' · ' + crash + ' km · ' + crash * 10 + ' points';
      assert.equal(await best(), first);
      assert.equal(await page.locator('#open-stop').getAttribute('aria-describedby'), 'flight-meter visit-best');
      await page.locator('#again').tap();
      assert.equal(await km(), '0 km');
      assert.equal(await best(), first);
      assert.equal(await page.locator('#flight-points').isVisible(), false);
      assert.equal(await page.locator('#lives .lost').count(), 0);
      assert.equal(await page.locator('#passed').textContent(), '0 / 7');
      // One boost every 44 animation frames clears the first course.
      for (let i = 0; i < 23; i++) {
        await page.keyboard.press('Space');
        await page.clock.runFor(704);
      }
      await quiz(page,true);
      await page.clock.runFor(1600);
      assert.equal(await page.locator('#passed').textContent(), '7 / 7');
      assert.match(await page.locator('#radio').textContent(), /thank you/i);
      const points = 7000 + await page.locator('#lives i:not(.lost)').count();
      assert.equal(await best(), 'Level 7 · 700 km · ' + points + ' points', 'skipping the quiz does not change a completed flight');
      assert.equal(await page.locator('#flight-points').textContent(), points + ' points');
      assert.equal(await href(page.locator('#open-stop')), stops[0] + '#landed-0');
      await page.locator('#again').tap();
      await page.locator('#steady').tap();
      await calmWin(page);
      assert.equal(await best(), '', 'step-by-step flights have no score table');
      await page.locator('#return').tap();
      await page.reload();
      await play(page, 'kids', stops[0] + '#landed-0');
      assert.equal(await best(), '', 'the visit ends on reload');
      assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
      await page.locator('#open-stop').tap();
      await page.locator('body.kids.has-shell').waitFor();
      assert.equal(page.url(), stops[0], 'the welcome marker is consumed');
    });
    console.log('Script-free routes, assembly, pause, three crashes, rescue, retry and touch flight passed.');

    await check({ viewport: { width: 1280, height: 820 } }, async page => {
      await play(page, 'seniors', stops[3]);
      await calmWin(page);
      await page.locator('#open-stop').press('Enter');
      await page.waitForURL(stops[3]);
    });
    await check({ reducedMotion: 'reduce' }, async page => {
      await play(page, 'teens', stops[1] + '#landed-0');
      await calmWin(page);
      await page.keyboard.press('Escape');
      await page.locator('#arcade').waitFor({ state: 'hidden' });
      assert.equal(await page.evaluate(() => document.activeElement.dataset.key), 'teens');
      await page.goto(mars + '#kids');
      await path(page, 'adults').press('Enter');
      await page.waitForURL(mars + '#adults');
      assert.equal(await page.locator('#arcade').isVisible(), false);
      await play(page, 'adults', stops[2]);
      await page.locator('#open-stop').press('Enter');
      await page.waitForURL(stops[2]);
    });
    await check({}, async page => {
      await path(page, 'kids').click();
      await page.locator('#cancel').click();
      await page.clock.runFor(3000);
      assert.equal(page.url(), mars);
      await path(page, 'teens').click();
      assert.equal(await href(page.locator('#skip')), stops[1] + '#landed-0');
      await page.locator('#play').click();
      await page.locator('#steady').click();
      await calmWin(page);
      await page.locator('#return').click();
      await path(page, 'teens').click();
      await page.locator('#skip').click();
      await page.locator('body.teens.has-shell').waitFor();
      assert.equal(page.url(), stops[1]);
    });
    await check({}, async page => {
      await page.goto(mars + '#adults-shop');
      await page.reload();
      await page.clock.runFor(2300);
      assert.equal(page.url(), mars + '#adults-shop', 'a preferred path never starts a flight');
      assert.equal(await href(path(page, 'teens')), 'https://shop.malign.tech/');
      assert.equal(await href(path(page, 'seniors')), 'https://shop.gameoflife.digital/?slow=1');
      await play(page, 'kids', 'https://shop.malign.me/#landed-0');
      await page.locator('#return').click();
      await page.goto(mars);
      await path(page, 'kids').click();
      await page.clock.runFor(2600);
      await page.locator('body.kids.has-shell').waitFor();
      await page.goBack();
      await page.locator('#paths .path').first().waitFor();
      assert.equal(await page.locator('#landing').isVisible(), false);
      assert.equal(await page.locator('#play').getAttribute('aria-pressed'), 'false');
    });
    await check({ reducedMotion: 'reduce' }, async page => {
      await page.goto(mars + '#kids');
      await page.locator('.family-link').tap();
      await page.locator('#give-heart').waitFor();
      assert.equal(page.url(), mars + 'family.html#view-kids');
      assert.equal(await page.locator('a[href*="gameoflife.digital"]').count(), 0);
      for (let i=0; i<3; i++) await page.locator('#give-heart').tap();
      await page.locator('#family-board.balanced').waitFor();
      assert.equal(await page.locator('#entries li').count(), 3);
      await page.locator('#undo-heart').tap();
      assert.equal(await page.locator('#entries li').count(), 2);
      await page.locator('#switch-group').tap();
      assert.equal(await page.locator('#entries li').count(), 0);
      await page.locator('#give-heart').tap();
      assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
      await page.locator('#back-mars').tap();
      await page.waitForURL(mars + '#kids');
      await page.goBack();
      await page.locator('#give-heart').waitFor();
      assert.equal(await page.locator('#entries li').count(), 0);
    });
    assert.deepEqual(errors, []);
    console.log('Seniors, reduced motion, step-by-step flight, age gate, cancel and skip passed.');
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
