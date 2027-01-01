// Pip's goodbye, played for real: malign.io is served from this folder under its own address.
// Run: node scripts/check-goodbye.cjs [folder for pictures]
// It needs Playwright with Chromium. Nothing goes to the network: every other address is refused.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

const root = path.join(__dirname, '..', 'crossroads'), pictures = process.argv[2];
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', avif: 'image/avif', jpg: 'image/jpeg' };
// As the server sends it (deploy/vps-setup.sh): the picture must be made without blob: images.
const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self'; style-src-attr 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const PASSPORT = { v: 1, lang: 'en', age: 'kids', animal: 4, element: 'water', name: [4, 7], look: 'night', cover: 'purple', mark: 'ffff000000000000', met: [4], stamps: ['builder', 'animal', 'pilot'] };
const pilot = (/** @type {object} */ over, /** @type {string} */ salt) => ({ passport: { ...PASSPORT, ...over }, salt: salt.repeat(32), lock: 'b'.repeat(64) });

(async () => {
  const browser = await chromium.launch();
  /** Land on Earth on a device of its own. */
  const land = async (kept, options = {}, hour = 14) => {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, timezoneId: 'UTC', ...options }), page = await context.newPage(), errors = [], asked = [];
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url()), file = path.join(root, url.pathname === '/' ? 'index.html' : url.pathname);
      asked.push(url.href);
      if (url.hostname !== 'malign.io') return route.abort();
      if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file).slice(1)] || 'text/plain', headers: { 'Content-Security-Policy': CSP } });
    });
    page.on('pageerror', (error) => { if (!/ViewTransition/.test(error.message)) errors.push(error.message); }); // a page change cut short by the next one
    page.on('console', (line) => { if (/Content Security/.test(line.text())) errors.push(line.text()); });
    await page.clock.install({ time: new Date(Date.UTC(2026, 11, 31, hour)) });
    await page.goto('https://malign.io/heroes.html');
    await page.evaluate((all) => { localStorage.clear(); for (const [k, v] of Object.entries(all)) localStorage.setItem(k, v); }, kept);
    await page.goto('https://malign.io/#kids');
    await page.locator('#paths [data-key=kids]').click();
    const quiz = page.locator('#skip-check'), skip = page.locator('#skip');
    await quiz.or(skip).first().waitFor();
    if (await quiz.isVisible()) await quiz.click();
    if (!await page.locator('#arcade').isVisible()) await skip.click({ timeout: 2000 }).catch(() => {}); // with less motion the flight is open already
    await page.clock.runFor(500);
    if (await page.locator('#open-stop').isVisible()) await page.locator('#open-stop').click();
    for (let i = 0; i < 6 && !await page.locator('#tour-end').isVisible(); i++) { if (await page.locator('#home-skip').isVisible()) await page.locator('#home-skip').click(); await page.clock.runFor(300); }
    return { context, page, errors, asked };
  };
  const shot = async (page, name) => { if (pictures) { await page.clock.runFor(4000); await page.screenshot({ path: path.join(pictures, name + '.png') }); } };
  const open = async (page) => { await page.locator('#tour-end').getByRole('button', { name: 'Say goodbye' }).click(); await page.locator('.tour-bye').waitFor(); };
  const kept = (page) => page.evaluate(() => ({ age: localStorage.getItem('pip.age'), book: JSON.parse(localStorage.getItem('pip.passport') || 'null') }));

  { // a pilot with a passport, in the afternoon: hold, save, change one's mind, leave
    const { context, page, errors, asked } = await land({ 'pip.age': 'kids', 'pip.passport': JSON.stringify({ pilots: [pilot({}, 'a')], flying: 0 }) }, { deviceScaleFactor: 2 });
    assert.equal(await page.locator('.tour-bye').count(), 0, 'nobody is asked to say goodbye');
    await open(page);
    assert.match(await page.locator('.bye-said').innerText(), /^Goodbye! Thank you/);
    const three = await page.locator('.bye-acts button').evaluateAll((all) => all.map((one) => [one.textContent, Math.round(one.getBoundingClientRect().width), Math.round(one.getBoundingClientRect().height)]));
    assert.deepEqual(three.map(([word]) => word), ['Keep playing', 'Save my picture', 'Leave and forget me']);
    assert.equal(new Set(three.map(([, wide, high]) => `${wide} ${high}`)).size, 1, 'three buttons of one size');
    const glass = page.locator('.bye-glass'), on = () => glass.locator('g.on').count();
    await shot(page, 'goodbye-start');
    await glass.scrollIntoViewIfNeeded();
    await glass.hover();
    await page.mouse.down();
    await page.clock.runFor(800);
    await page.mouse.up();
    const some = await on();
    assert.ok(some > 1 && some < 10, `rings while holding: ${some}`);
    await page.clock.runFor(2000);
    assert.equal(await on(), some, 'letting go stops the rings and loses none');
    await page.mouse.down();
    await page.clock.runFor(3000);
    await page.mouse.up();
    assert.equal(await on(), 10);
    assert.match(await glass.getAttribute('aria-label'), /print is ready/);
    await shot(page, 'goodbye-print');
    const saved = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save my picture' }).click();
    const file = await saved;
    assert.equal(file.suggestedFilename(), 'pip-goodbye.png');
    const data = fs.readFileSync(await file.path());
    assert.equal(data.subarray(1, 4).toString(), 'PNG');
    if (pictures) fs.writeFileSync(path.join(pictures, 'saved-picture.png'), data);
    await page.getByRole('button', { name: 'Leave and forget me' }).click();
    await page.getByRole('button', { name: 'Keep my passport' }).click();
    assert.equal((await kept(page)).book.pilots.length, 1);
    await page.getByRole('button', { name: 'Leave and forget me' }).click();
    await shot(page, 'goodbye-sure');
    await page.getByRole('button', { name: 'Yes, forget me' }).click();
    assert.deepEqual(await kept(page), { age: null, book: null });
    await page.locator('.tour-bye').getByRole('button', { name: 'Back to Mars' }).click();
    await page.locator('#doorstep').waitFor();
    assert.deepEqual(errors, []);
    assert.deepEqual(asked.filter((url) => !/^https:\/\/malign\.io\//.test(url) && !/^(data|blob):/.test(url)), []);
    await context.close();
  }
  { // the other pilots of a family stay
    const { context, page } = await land({ 'pip.age': 'kids', 'pip.passport': JSON.stringify({ pilots: [pilot({}, 'a'), pilot({ name: [1, 2] }, 'c')], flying: 0 }) });
    await open(page);
    await page.getByRole('button', { name: 'Leave and forget me' }).click();
    await page.getByRole('button', { name: 'Yes, forget me' }).click();
    const left = await kept(page);
    assert.equal(left.age, 'kids');
    assert.deepEqual(left.book.pilots.map(({ salt }) => salt[0]), ['c']);
    await context.close();
  }
  { // where the two sites have met, malign.me hears of it at once
    const { context, page, asked } = await land({ 'pip.age': 'kids', 'pip.passport': JSON.stringify({ pilots: [pilot({}, 'a')], flying: 0 }),
      'pip.trip': JSON.stringify({ mine: { open: 'x', shut: {} }, theirs: 'y', seat: 0, last: 0, gone: [], word: '', to: '', round: 0, print: '' }) });
    await open(page);
    await page.getByRole('button', { name: 'Leave and forget me' }).click();
    const away = page.waitForRequest(/^https:\/\/malign\.me\/makers\/passport-trip\.html/);
    await page.getByRole('button', { name: 'Yes, forget me' }).click();
    await away;
    assert.ok(asked.length);
    await context.close();
  }
  // without a passport, in the evening, on phones, by day colours, with less motion and with the keyboard
  for (const [name, options] of /** @type {[string, object][]} */ ([['phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }], ['small', { viewport: { width: 320, height: 568 }, reducedMotion: 'reduce' }], ['sideways', { viewport: { width: 740, height: 360 } }]])) {
    const { context, page, errors } = await land({ 'pip.age': 'kids' }, options, 20);
    await page.locator('.tour-tile').first().click();
    await page.locator('.tour-choose .go').click();
    await page.locator('#tour-life canvas').first().click();
    await open(page);
    assert.match(await page.locator('.bye-said').innerText(), /^Good night!/);
    await shot(page, `goodbye-${name}`);
    assert.ok(await page.locator('.tour-bye').evaluate((one) => one.scrollWidth <= one.clientWidth), `${name}: nothing sticks out`);
    const glass = page.locator('.bye-glass');
    await glass.focus();
    if (name === 'phone') await glass.evaluate((one) => /** @type {HTMLElement} */ (one).click()); // as a screen reader does
    else { await page.keyboard.down('Space'); await page.clock.runFor(name === 'small' ? 10 : 3000); await page.keyboard.up('Space'); }
    assert.equal(await glass.locator('g.on').count(), 10, name);
    await shot(page, `goodbye-${name}-print`);
    await page.getByRole('button', { name: 'Leave and forget me' }).click();
    assert.match(await page.locator('.bye-said').innerText(), /age group/);
    await shot(page, `goodbye-${name}-sure`);
    await page.getByRole('button', { name: 'Keep playing' }).click();
    await page.keyboard.press('Escape');
    await page.locator('.tour-bye').waitFor({ state: 'detached' });
    assert.ok(await page.locator('#arcade').evaluate((one) => /** @type {HTMLDialogElement} */ (one).open), 'the landing stays');
    assert.deepEqual(errors, []);
    await context.close();
  }
  await browser.close();
  console.log('The goodbye opens only when asked, grows, saves and forgets.');
})().catch((error) => { console.error(error); process.exit(1); });
