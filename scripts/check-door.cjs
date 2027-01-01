// Pip's door, played for real: malign.io is served from this folder under its own address.
// Run: node scripts/check-door.cjs [folder for pictures]
// It needs Playwright with Chromium. Nothing goes to the network: every other address is refused.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

const root = path.join(__dirname, '..', 'crossroads'), pictures = process.argv[2];
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', avif: 'image/avif', jpg: 'image/jpeg' };
const PASSPORT = { v: 1, lang: 'en', age: 'kids', animal: 4, element: 'water', name: [4, 7], look: 'night', cover: 'purple', stamps: ['builder', 'animal', 'pilot'] };
const pilot = (knock) => ({ 'pip.age': 'kids', 'pip.passport': JSON.stringify({ pilots: [{ passport: { ...PASSPORT, knock }, salt: 'a'.repeat(32), lock: 'b'.repeat(64) }], flying: 0 }) });
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };

(async () => {
  const browser = await chromium.launch();
  /** The first screen on a device of its own, with a clock that only the check moves. */
  const arrive = async (kept, options) => {
    const context = await browser.newContext({ serviceWorkers: 'block', timezoneId: 'UTC', ...options }), page = await context.newPage(), errors = [], asked = [];
    page.setDefaultTimeout(8000);
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url()), file = path.join(root, url.pathname.endsWith('/') ? 'index.html' : url.pathname);
      asked.push(url.href);
      if (url.hostname !== 'malign.io') return route.abort();
      return fs.existsSync(file) ? route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file).slice(1)] || 'text/plain' }) : route.fulfill({ status: 404, body: '' });
    });
    page.on('pageerror', (error) => { if (!/ViewTransition/.test(error.message)) errors.push(error.message); });
    // The sounds are counted, not heard.
    await page.addInitScript(() => { window.raps = 0; const start = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (at) { if (this.frequency.value < 150) window.raps++; return start.call(this, at); }; });
    await page.clock.install({ time: new Date(Date.UTC(2026, 11, 31, 14)) });
    await page.goto('https://malign.io/heroes.html');
    await page.evaluate((all) => { for (const [k, v] of Object.entries(all)) localStorage.setItem(k, v); }, kept);
    await page.goto('https://malign.io/');
    const row = page.locator('.door-row:visible'), bubble = page.locator('.doorstep:visible .bubble');
    await row.locator('.door-knock').waitFor();
    const lamps = () => page.locator('#knock-lamps path').evaluateAll((all) => all.reduce((sum, lamp, i) => sum | (lamp.classList.contains('on') ? 1 << i : 0), 0));
    const done = async () => { assert.deepEqual(errors, []); assert.deepEqual(asked.filter((url) => !url.startsWith('https://malign.io/')), []); await context.close(); };
    const shot = async (name) => { if (pictures) { await page.waitForTimeout(500); await page.screenshot({ path: path.join(pictures, name + '.png') }); } };
    return { page, row, bubble, lamps, done, shot };
  };
  const store = (page) => page.evaluate(() => ({ local: { ...localStorage }, tab: { ...sessionStorage } }));

  const newcomer = async () => { // a visitor without a passport, on a phone
    const { page, row, bubble, lamps, done, shot } = await arrive({}, PHONE);
    assert.equal(await lamps(), 0);
    await page.waitForTimeout(600); // the screen has arrived
    for (const [weather, words] of [['sun', /Sunshine/], ['cloud', /Clouds/], ['rain', /umbrella/], ['stars', /stars/]]) {
      const one = row.locator(`[data-weather=${weather}]`), at = async () => Object.values(await row.boundingBox() || {}).map(Math.round), before = await at();
      await one.tap();
      assert.match(await bubble.innerText(), words);
      assert.equal(await page.evaluate(() => document.body.dataset.weather), weather);
      assert.equal(await row.locator('[aria-pressed=true]').count(), 1);
      assert.deepEqual(await at(), before, 'nothing moves under the finger');
      await shot('door-' + weather);
    }
    await page.clock.runFor(6000);
    assert.match(await bubble.innerText(), /stars/, 'the answer stays');
    const flag = page.locator('#doorstep-flag'), more = page.locator('#doorstep-more');
    assert.equal(await more.isVisible(), false, 'the languages wait behind the flag');
    await flag.tap();
    assert.equal(await page.locator('#doorstep-languages input').count(), 35);
    await page.locator('[data-language=de]').tap();
    assert.equal(await more.isVisible(), false, 'a tap chooses and folds them away');
    assert.equal(await flag.innerText(), 'Deutsch');
    assert.equal(await page.locator('#doorstep-play').innerText(), 'Spielen');
    await flag.focus();
    await page.keyboard.press('Enter');
    await page.locator('#doorstep-languages input:checked').focus();
    await page.keyboard.press('ArrowDown');
    assert.equal(await more.isVisible(), true, 'the arrow keys go through the list');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    assert.equal(await more.isVisible(), false);
    assert.equal(await flag.innerText(), 'Deutsch');
    assert.equal(await bubble.innerText(), 'Auf zu den Sternen!');
    assert.equal(await row.locator('.door-knock').getAttribute('aria-label'), 'An Pips Tür klopfen');
    await row.locator('[data-weather=stars]').tap();
    assert.equal(await bubble.innerText(), 'Hallo! Wie geht’s dir?', 'the same picture again takes the answer back');
    assert.deepEqual(await store(page), { local: {}, tab: {} }, 'a feeling is never kept');
    await page.clock.pauseAt(new Date(Date.UTC(2026, 11, 31, 15)));
    // Knock, knock, (a rest), knock: the taps are rounded to the beat.
    const door = row.locator('.door-knock');
    await door.tap();
    await page.clock.runFor(200);
    await door.tap();
    await page.clock.runFor(530);
    await door.tap();
    const mine = await page.evaluate(() => window.raps);
    assert.equal(mine, 3);
    await page.clock.runFor(1300);
    assert.equal(await lamps(), 0b1011);
    assert.equal(await bubble.innerText(), 'Unser Klopfzeichen!');
    await shot('door-knock');
    await page.clock.runFor(2600);
    assert.equal(await page.evaluate(() => window.raps), 6, 'Pip knocks the same back');
    assert.deepEqual(await store(page), { local: {}, tab: {} }, 'without a passport nothing is kept');
    await done();
  };
  const known = async () => { // a pilot whom Pip knows, on a computer, who knocks on the house itself and by keyboard
    const { page, row, bubble, lamps, done, shot } = await arrive(pilot(0b10010001), { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    assert.match(await bubble.innerText(), /Welcome back/);
    assert.equal(await lamps(), 0b10010001, 'Pip shows the knock they share');
    await page.clock.runFor(5000);
    assert.equal(await page.evaluate(() => window.raps), 0, 'no sound before a tap');
    const roof = await page.locator('#house > path').nth(1).boundingBox();
    await page.mouse.click(roof.x + roof.width / 2, roof.y + roof.height * .3);
    assert.equal(await lamps(), 1, 'the house is a door too');
    await page.clock.runFor(5000);
    await page.clock.pauseAt(new Date(Date.UTC(2026, 11, 31, 15)));
    await row.locator('.door-knock').focus();
    await page.keyboard.press('Space');
    await page.clock.runFor(480);
    await page.keyboard.press('Enter');
    await page.clock.runFor(1600);
    assert.match(await bubble.innerText(), /secret knock/);
    await page.clock.runFor(3000);
    assert.equal(JSON.parse((await store(page)).local['pip.passport']).pilots[0].passport.knock, 0b101);
    await row.locator('[data-weather=rain]').click();
    await shot('door-known');
    await row.locator('[data-weather=rain]').click();
    assert.match(await bubble.innerText(), /Welcome back/);
    // The goodbye gives it back.
    await page.evaluate(async () => (await import('/goodbye.js')).openGoodbye(document.body, { played: [true, false, true, true], stamps: [], gifts: [], still: false, signal: new AbortController().signal }));
    assert.equal(await page.locator('.bye-knock i.on').count(), 2);
    const raps = await page.evaluate(() => window.raps);
    await page.locator('.bye-glass').evaluate((one) => one.click());
    await page.clock.runFor(4000);
    assert.equal(await page.evaluate(() => window.raps) - raps, 2, 'and knocks it on the window');
    await done();
  };
  const german = async () => { // the greeting comes back in the page's own language
    const { page, row, bubble, done } = await arrive({ ...pilot(0), 'pip.language': 'de' }, { ...PHONE, reducedMotion: 'reduce' });
    const hello = await bubble.innerText();
    assert.doesNotMatch(hello, /Welcome/);
    await row.locator('[data-weather=cloud]').tap();
    assert.equal(await bubble.innerText(), 'Wolken sind auch gut!');
    await row.locator('[data-weather=cloud]').tap();
    await page.clock.runFor(300);
    assert.equal(await bubble.innerText(), hello);
    // An answer that was still showing does not leave the next greeting in English.
    await row.locator('[data-weather=rain]').tap();
    await page.locator('#welcome-build').tap();
    await page.locator('#workshop').waitFor();
    await page.goBack();
    await bubble.waitFor();
    await page.clock.runFor(300);
    assert.equal(await bubble.innerText(), hello);
    await done();
  };
  const fits = (/** @type {{ width: number, height: number }} */ viewport) => async () => { // every answer in every language, on one line
    const { page, row, done, shot } = await arrive({}, { viewport, reducedMotion: 'reduce' });
    await page.evaluate(() => document.fonts.ready);
    const wide = await page.evaluate(async () => {
      const { DOOR_LANGUAGES, WEATHERS, answerTo } = await import('/door-words.js'), bubble = document.getElementById('how-are-you'), list = document.getElementById('doorstep-play'), was = bubble.textContent, bad = [], tops = new Set();
      for (const code of DOOR_LANGUAGES) for (const what of [...WEATHERS, 'knock']) { bubble.textContent = answerTo(code, what); bubble.lang = code; tops.add(Math.round(list.getBoundingClientRect().top)); if (bubble.scrollWidth > bubble.clientWidth + 1) bad.push(`${code} ${what} ${bubble.scrollWidth - bubble.clientWidth}`); }
      bubble.textContent = was;
      if (tops.size !== 1) bad.push(`Play moves: ${[...tops]}`);
      if (list.getBoundingClientRect().bottom > innerHeight - 64) bad.push('Play is not on the first screen');
      if (document.documentElement.scrollWidth > innerWidth) bad.push('the page is too wide');
      return bad;
    });
    assert.deepEqual(wide, [], `${viewport.width}`);
    for (const box of await row.locator('button').evaluateAll((all) => all.map((one) => { const { width, height } = one.getBoundingClientRect(); return Math.min(width, height); }))) assert.ok(box >= 43.9, `a finger's size: ${box}`);
    await row.locator('[data-weather=rain]').click();
    await shot(`door-${viewport.width}`);
    await done();
  };
  await Promise.all([newcomer, known, german, fits({ width: 320, height: 568 }), fits({ width: 740, height: 360 })].map((one) => one()));
  await browser.close();
  console.log('Pip’s door answers the weather and the knock, keeps no feeling, and every answer fits.');
})().catch((error) => { console.error(String(error.stack).slice(0, 1500)); process.exit(1); });
