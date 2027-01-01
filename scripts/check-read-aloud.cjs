// "Read it to me", played for real with a pretend voice: which words are said on Pip's pages, and when nothing is said.
// Run: node scripts/check-read-aloud.cjs [folder for pictures]
// It needs Playwright with Chromium. Nothing goes to the network: every other address is refused.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

const pictures = process.argv[2];
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', avif: 'image/avif', jpg: 'image/jpeg' };
const FOLDERS = { 'malign.io': 'crossroads', 'malign.me': 'playground' };

/** Runs in the page: voices of this device and one on a server, which must never speak. @param {{ far: boolean, missing: boolean }} how */
function pretend({ far }) {
  /** @type {any} */ const self = globalThis;
  const voices = [{ lang: 'en-US', localService: false, default: true }, ...(far ? [] : ['en-GB', 'de-DE', 'ar-SA'].map((lang) => ({ lang, localService: true, default: false })))];
  /** @type {any[]} */ let queue = [];
  let busy = 0;
  self.said = [];
  const next = () => {
    if (busy || !queue.length) return;
    const line = queue.shift();
    self.said.push([line.voice.localService ? line.lang : 'SERVER', line.text]);
    line.onstart?.({});
    busy = setTimeout(() => { busy = 0; line.onend?.({}); next(); }, 30);
  };
  Object.defineProperty(self, 'SpeechSynthesisUtterance', { value: class { constructor(/** @type {string} */ text) { this.text = text; } } });
  Object.defineProperty(self, 'speechSynthesis', { value: Object.assign(new EventTarget(), { getVoices: () => voices, speak: (/** @type {any} */ line) => { queue.push(line); setTimeout(next); }, cancel: () => { queue = []; clearTimeout(busy); busy = 0; } }) });
  try { localStorage.setItem('pip.age', 'kids'); localStorage.setItem('pip.asked', new Date().toISOString().slice(0, 10)); } catch { /* the first empty page */ }
}

(async () => {
  const browser = await chromium.launch();
  const visit = async (/** @type {string} */ address, { far = false, missing = false, ...options } = {}) => {
    const context = await browser.newContext({ serviceWorkers: 'block', locale: 'en-GB', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, ...options }), page = await context.newPage(), errors = [];
    page.setDefaultTimeout(8000);
    await context.addInitScript(pretend, { far, missing });
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url()), file = path.join(__dirname, '..', FOLDERS[url.hostname] || 'none', url.pathname.endsWith('/') ? 'index.html' : url.pathname);
      if (!FOLDERS[url.hostname]) return route.abort();
      return !(missing && /read-aloud/.test(file)) && fs.existsSync(file) ? route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file).slice(1)] || 'text/plain' }) : route.fulfill({ status: 404, body: '' });
    });
    page.on('pageerror', (error) => { if (!/Transition/.test(error.message)) errors.push(error.message); });
    await page.goto(address);
    await page.waitForTimeout(700);
    const button = page.locator('.vn-read');
    const said = async (wait = 1500) => { await page.waitForTimeout(wait); return page.evaluate(() => globalThis.said.splice(0)); };
    const done = async () => { assert.deepEqual(errors, []); await context.close(); };
    return { page, button, said, done };
  };
  const words = (/** @type {string[][]} */ lines) => lines.map(([, text]) => text);

  const family = async () => {
    const { page, button, said, done } = await visit('https://malign.io/family.html');
    const before = await page.evaluate(() => JSON.stringify(localStorage));
    assert.deepEqual(await said(200), [], 'nothing is said without a tap');
    await button.click();
    const first = await said();
    assert.ok(words(first).includes('Make the seesaw level. Everyone needs a heart.'), 'the question');
    assert.ok(!words(first).some((text) => /Credits|Passport|PIP the Bot/.test(text)), 'not the bars');
    assert.deepEqual(await said(700), [], 'a screen is read once');
    await page.locator('#give-heart').click();
    assert.equal(words(await said())[0], 'The seesaw is level.', 'the new words are read');
    await button.click();
    await page.locator('#undo-heart').click();
    assert.deepEqual(await said(), [], 'quiet again');
    assert.equal(await page.locator('.vn-reading').count(), 0);
    assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), before, 'nothing is kept');
    await done();
  };
  const languages = async () => {
    for (const [locale, title] of [['de', /[A-Za-zäöüß]/], ['ar', /\p{Script=Arabic}/u]]) {
      const { button, said, done } = await visit('https://malign.io/map.html', { locale });
      await button.click();
      const lines = await said();
      assert.ok(lines.length > 3 && lines.every(([lang]) => lang.startsWith(locale)), locale);
      assert.match(lines[0][1], title);
      await done();
    }
    const { button, done } = await visit('https://malign.io/map.html', { locale: 'fi' });
    assert.equal(await button.isVisible(), false, 'no button where the device has no voice for the language');
    await done();
  };
  const without = async () => {
    for (const how of [{ far: true }, { missing: true }]) { // a voice on a server only; a server that does not know the file
      const { page, button, done } = await visit('https://malign.me/kids.html', how);
      assert.equal(await button.isVisible(), false);
      assert.ok(await page.locator('.vn-flag').isVisible(), 'the bar is there');
      await done();
    }
  };
  const small = async () => {
    for (const [width, height] of [[320, 640], [844, 390], [1280, 800]]) {
      const { page, button, done } = await visit('https://malign.me/kids.html', { viewport: { width, height } });
      assert.ok(await button.isVisible());
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.vn-bar > *')].every((one) => one.getBoundingClientRect().right <= innerWidth)), `${width}: nothing sticks out`);
      await done();
    }
  };
  const menu = async () => { // the open menu makes the top bar inert, so the button comes along
    for (const theme of ['night', 'cream']) {
      const { page, button, said, done } = await visit('https://malign.me/kids.html', { viewport: { width: 320, height: 640 } });
      await page.evaluate((word) => localStorage.setItem('pip.theme', word), theme);
      await page.reload();
      await page.waitForTimeout(600);
      const clear = () => button.evaluate((one) => { // the icon stands out from what is behind it
        let behind = one;
        while (behind.parentElement && /^(rgba\(.*, 0\)|transparent)$/.test(getComputedStyle(behind).backgroundColor)) behind = behind.parentElement;
        const light = (/** @type {string} */ colour) => { const c = document.createElement('canvas').getContext('2d'); if (!c) return 0; c.fillStyle = colour; c.fillRect(0, 0, 1, 1); const [r, g, b] = c.getImageData(0, 0, 1, 1).data; return r * .3 + g * .6 + b * .1; };
        return Math.abs(light(getComputedStyle(one).color) - light(getComputedStyle(behind).backgroundColor));
      });
      assert.ok(await clear() > 100, `${theme}: seen in the top bar`);
      await page.locator('.vn-hud .vn-more').click();
      await page.waitForTimeout(400);
      assert.ok(await button.evaluate((one) => !!one.closest('.vn-view-head')), 'in the menu');
      assert.ok(await clear() > 100, `${theme}: seen in the menu`);
      await button.click();
      assert.ok(words(await said()).includes('Menu'));
      if (pictures) await page.screenshot({ path: path.join(pictures, `read-aloud-menu-${theme}.png`) });
      await button.click();
      await page.locator('#vn-view .vn-view-close').click();
      await page.waitForTimeout(100);
      assert.ok(await button.evaluate((one) => !!one.closest('.vn-bar')), 'and back');
      if (pictures) await page.screenshot({ path: path.join(pictures, `read-aloud-bar-${theme}.png`) });
      await done();
    }
  };
  const mars = async (/** @type {object} */ size = {}, name = 'read-aloud-tour') => { // from the first screen to the landing tour, which is a dialog
    const { page, button, said, done } = await visit('https://malign.io/#kids', { reducedMotion: 'reduce', ...size });
    await page.locator('#paths [data-key=kids]').click();
    const quiz = page.locator('#skip-check'), skip = page.locator('#skip');
    await quiz.or(skip).first().waitFor();
    if (await quiz.isVisible()) await quiz.click();
    await page.waitForTimeout(500);
    if (await page.locator('#open-stop').isVisible()) await page.locator('#open-stop').click();
    for (let i = 0; i < 6 && !await page.locator('.tour-tile').first().isVisible(); i++) { if (await page.locator('#home-skip').isVisible()) await page.locator('#home-skip').click(); await page.waitForTimeout(400); }
    await page.locator('.tour-tile').first().waitFor();
    assert.equal(await button.evaluate((one) => one.parentElement?.className), 'tour-bar', 'the button is there when the places are chosen');
    for (const place of ['Game of Life', 'Pip’s games']) await page.locator('.tour-tile', { hasText: place }).first().click();
    await page.locator('.tour-choose .go').click();
    await page.locator('#tour-life').scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    assert.equal(await button.evaluate((one) => one.parentElement?.className), 'tour-bar', 'the button came along');
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.tour-bar > button')].every((one) => one.getBoundingClientRect().right <= innerWidth && one.getBoundingClientRect().left >= 0)), 'the bar has room');
    await button.click();
    assert.ok(words(await said(2500)).includes('Draw squares and watch them live, move and grow.'));
    if (pictures) await page.screenshot({ path: path.join(pictures, name + '.png') });
    await page.locator('#tour-games').evaluate((one) => one.scrollIntoView({ behavior: 'instant' }));
    assert.ok(words(await said(2500)).includes('Try a game here, then play it in full.'), 'the next screen is read when it comes');
    await done();
  };
  await Promise.all([family(), languages(), without(), small(), menu(), mars(), mars({ viewport: { width: 320, height: 640 } }, 'read-aloud-tour-small'), mars({ viewport: { width: 1280, height: 800 } }, 'read-aloud-tour-wide')]);
  if (pictures) {
    const { page, button, done } = await visit('https://malign.me/kids.html');
    await button.click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(pictures, 'read-aloud-garden.png') });
    await done();
  }
  await browser.close();
  console.log('Read it to me: the words, the languages, no voice, small screens and the tour are fine.');
})().catch((error) => { console.error(error); process.exit(1); });
