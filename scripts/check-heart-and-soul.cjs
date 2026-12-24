// Optional browser check of the heart rhythm round on malign.io/music.html. Only local release files are served.
// Usage: node scripts/check-heart-and-soul.cjs [chromium|firefox|webkit]
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const engines = require('playwright');
const engine = process.argv[2] || 'chromium';
const root = join(__dirname, '..', 'crossroads');
const music = 'https://malign.io/music.html';
const BEAT = 380; // For SAUL, the first tune, in milliseconds

async function run() {
  assert.ok(['chromium', 'firefox', 'webkit'].includes(engine));
  const browser = await engines[engine].launch({ executablePath: process.env.BROWSER_PATH ||
    (engine === 'chromium' && existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined) });
  const errors = [];
  /** @param {object} options */
  async function open(options) {
    const page = await browser.newPage({ locale: 'en-GB', serviceWorkers: 'block', ...options });
    page.setDefaultTimeout(10000);
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url()), path = join(root, url.pathname);
      if (url.origin === 'https://malign.io' && /^\/[\w-]+\.\w+$/.test(url.pathname) && existsSync(path)) return route.fulfill({ path });
      errors.push('Unexpected request to ' + url.href);
      return route.abort();
    });
    return page;
  }
  try {
    const page = await open({ viewport: { width: 320, height: 568 }, hasTouch: true, reducedMotion: 'reduce' });
    const text = sel => page.locator(sel).innerText();
    const press = sel => page.locator(sel).press('Enter');
    const hits = () => page.locator('#tap-beats .hit').count();
    await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') });
    await page.goto(music + '#signal');
    await page.clock.pauseAt(new Date('2026-01-01T10:02:00Z'));

    // Early and late edges of beat 1. The heart never glows once a tap has stopped counting.
    await press('#tap-start');
    await page.clock.runFor(3.5 * BEAT);
    await page.keyboard.press('Space');
    assert.equal(await hits(), 0, 'half a beat early is still the count-in');
    await page.clock.runFor(0.2 * BEAT);
    await page.keyboard.press('Space');
    assert.equal(await hits(), 1, 'a tap a little before beat 1 counts');
    await page.clock.runFor(0.5 * BEAT);
    assert.equal(await page.locator('#tap-heart.glow').count(), 1);
    await page.clock.runFor(0.25 * BEAT);
    assert.equal(await page.locator('#tap-heart.glow').count(), 0, 'the light goes out with the window');
    // A screen reader's press arrives as a click alone.
    await page.clock.runFor(3.55 * BEAT);
    await page.evaluate(() => document.getElementById('tap-heart').click());
    assert.equal(await hits(), 2);
    for (const n of [3, 4]) {
      await page.clock.runFor(4 * BEAT);
      await page.keyboard.press('Space');
      await page.keyboard.press('Space');
      assert.equal(await hits(), n);
    }
    await page.clock.runFor(4 * BEAT);
    assert.match(await text('#tap-said'), /All four beats/);

    // Opening the drawer stops the round.
    await press('#tap-start');
    await page.locator('[aria-expanded]:visible').first().click();
    await page.keyboard.press('Escape');
    assert.equal(await text('#tap-said'), 'Stopped.');

    // No timing at all.
    await press('#tap-free');
    assert.ok(await page.isHidden('#tap-slow') && await page.isHidden('#tap-sound'));
    await press('#tap-start');
    await page.clock.runFor(60000);
    for (let n = 1; n <= 4; n++) { await page.locator('#tap-heart').tap(); assert.equal(await hits(), n); }
    assert.match(await text('#tap-said'), /You set the tempo/);
    await press('#tap-start');
    for (let n = 1; n <= 4; n++) { await page.keyboard.press('Space'); assert.equal(await hits(), n, 'one key, one tap'); }
    await press('#tap-free');
    assert.ok(await page.isVisible('#tap-slow'));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'fits 320 px');
    await page.close();

    // The tune and the round never sound together, and a silent audio device gives the button back.
    const loud = await open({ viewport: { width: 1280, height: 800 } });
    const view = name => loud.locator(`.vn-tabs a[href="#${name}"]`).click(); // the player and the round are two views of the page
    await loud.goto(music + '#signal');
    await view('listen'); await loud.locator('#play').click();
    await loud.locator('#play.busy').waitFor();
    await view('signal'); await loud.locator('#tap-start').click();
    assert.equal(await loud.locator('#play.busy').count(), 0);
    await view('listen'); await loud.locator('#play').click();
    assert.equal(await loud.locator('#tap-start').textContent(), 'Start');
    await view('listen'); await loud.locator('#play').click();
    await loud.evaluate(() => {
      globalThis.AudioContext = class { state = 'suspended'; resume() { return new Promise(() => {}); } close() { this.state = 'closed'; } };
    });
    await view('listen'); await loud.locator('#play').click();
    await view('signal'); await loud.locator('#tap-sound').click();
    await loud.getByText('Sound is unavailable. The round works without it.').waitFor();
    assert.equal(await loud.locator('#tap-sound').getAttribute('aria-pressed'), 'false');
    await view('listen'); await loud.locator('#play').click();
    await loud.getByText('Sound is unavailable. Try Play again.').first().waitFor();
    assert.equal(await loud.locator('#play.busy').count(), 0);
    assert.deepEqual(errors, []);
    console.log(engine, 'passed. Early, late, repeated and screen-reader taps, own pace, drawer, tune or round, no audio device.');
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
