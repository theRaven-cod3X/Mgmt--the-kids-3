// Making Pip's passport on Mars, played for real: the passport that fills in above the games, the way back, the animal
// that wakes up star by star, and the cover. Run: node scripts/check-passport-making.cjs [folder for pictures]
// It needs Playwright with Chromium. Nothing goes to the network: every other address is refused.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

const root = path.join(__dirname, '..', 'crossroads'), pictures = process.argv[2];
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', avif: 'image/avif', jpg: 'image/jpeg' };

(async () => {
  const browser = await chromium.launch();
  /** @param {string} name @param {string} age in years @param {{ width: number, height: number }} viewport @param {Record<string, string>} [kept] */
  const play = async (name, age, viewport, kept = {}) => {
    const context = await browser.newContext({ serviceWorkers: 'block', timezoneId: 'UTC', reducedMotion: 'reduce', deviceScaleFactor: pictures ? 2 : 1, viewport }), page = await context.newPage(), errors = [];
    page.setDefaultTimeout(8000);
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url()), file = path.join(root, url.pathname.endsWith('/') ? 'index.html' : url.pathname);
      return url.hostname === 'malign.io' && fs.existsSync(file) ? route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file).slice(1)] || 'text/plain' }) : route.abort();
    });
    page.on('pageerror', (error) => { if (!/ViewTransition/.test(error.message)) errors.push(error.message); });
    await page.clock.setFixedTime(new Date(Date.UTC(2027, 0, 2, 14)));
    await page.goto('https://malign.io/heroes.html');
    await page.evaluate((all) => { for (const [k, v] of Object.entries(all)) localStorage.setItem(k, v); }, kept);
    await page.goto('https://malign.io/#crew');
    if (name === 'german') await page.evaluate(() => { document.body.classList.remove('vn-night', 'vn-xmas'); document.body.classList.add('vn-cream'); }); // the day's look
    const panel = page.locator('#passport-panel'), open = panel.locator('.pass-open'), face = open.locator('.pass-open-face'), called = open.locator('.pass-open-name');
    const go = panel.locator('.pass-go'), links = panel.locator('.pass-tools .text-action'), step = async (/** @type {string} */ what) => {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} ${what}: the page is too wide`);
      if (pictures) await page.screenshot({ path: path.join(pictures, `${name}-${what}.png`) });
    };
    await panel.locator('.pass-cards button').first().click();
    assert.equal(await page.locator('.universe').isVisible(), false, 'nothing below calls for attention');
    await links.first().click(); // back to Pip's passport, and on again
    await panel.locator('.pass-cards button').first().click();
    await panel.locator('input[type=number]').fill(age);
    await go.click();
    // The birthday's side can be changed once the animal is there.
    await panel.locator('.pass-day').waitFor();
    await step('between');
    await panel.locator('.pass-cards button').first().click();
    const first = await panel.locator('.pass-won').innerText();
    assert.equal(await face.innerText(), first);
    await links.click();
    assert.equal(await face.textContent(), '', 'the passport gives the animal back');
    await panel.locator('.pass-cards button').nth(1).click();
    const second = await panel.locator('.pass-won').innerText();
    assert.notEqual(second, first);
    assert.equal(await face.innerText(), second);
    await step('animal');
    await go.click();
    await panel.locator('.pass-star').first().waitFor();
    assert.equal(await links.count(), 1, 'from the stars no way leads back to the age');
    for (let star = 0; star < 7; star++) {
      assert.equal(await panel.locator('.pass-wakes path').count(), star, 'a part of the animal wakes with each star');
      await panel.locator('.pass-star').nth(star).click();
      if (star === 3) await step('stars');
    }
    await panel.locator('.pass-beast').waitFor();
    await step('awake');
    await go.click();
    await panel.locator('.pass-cards[data-count="3"] button').nth(1).click();
    const chosen = await called.innerText();
    assert.match(chosen, /\S \S/);
    await step('name');
    await go.click();
    assert.equal(await called.innerText(), chosen);
    await links.first().click(); // back to the cards: a new hand, and no name yet
    assert.equal(await called.textContent(), '');
    await panel.locator('.pass-cards[data-count="3"] button').first().click();
    const last = await called.innerText();
    await go.click();
    await step('lock');
    for (const digit of '24682468') await panel.locator('.pass-keys button', { hasText: digit }).click();
    await panel.locator('.pass-book').waitFor();
    assert.equal(await open.isVisible(), false, 'the real passport takes its place');
    assert.equal(await panel.locator('.pass-hues button').count(), 5);
    await panel.locator('.pass-hues [data-cover=purple]').click();
    assert.equal(await panel.locator('.pass-book').getAttribute('data-cover'), 'purple');
    await panel.locator('.pass-hues').scrollIntoViewIfNeeded();
    await step('cover');
    const all = await page.evaluate(() => ({ ...localStorage })), { passport } = JSON.parse(all['pip.passport']).pilots[0];
    assert.equal(passport.cover, 'purple');
    assert.equal(all['pip.age'], ['kids', 'teens'].includes(passport.age) ? passport.age : undefined, 'a grown-up’s age group waits for the lift-off');
    assert.doesNotMatch(JSON.stringify(passport), /20[012]\d|19\d\d/, 'no year is kept');
    // Passport control shows the same cover.
    await page.evaluate(async () => (await import('/passport-desk.js')).openDesk(document.body, (await import('/passport-store.js')).keptPassport().passport, new AbortController().signal));
    const mine = page.locator('.pass-booklet[data-cover=purple]');
    assert.ok((await mine.innerText()).includes(last));
    await step('desk');
    assert.deepEqual(errors, []);
    await context.close();
    return passport.age;
  };
  const ages = await Promise.all([play('phone', '35', { width: 390, height: 844 }), play('small', '10', { width: 320, height: 568 }), play('computer', '15', { width: 1280, height: 800 }), play('arabic', '35', { width: 390, height: 844 }, { 'pip.language': 'ar' }), play('german', '35', { width: 320, height: 640 }, { 'pip.language': 'de' })]);
  assert.deepEqual(ages, ['adults', 'kids', 'teens', 'adults', 'adults']);
  await browser.close();
  console.log('The passport fills in while it is made, every step has its way back but never to the age, and the cover is kept.');
})().catch((error) => { console.error(String(error.stack).slice(0, 1500)); process.exit(1); });
