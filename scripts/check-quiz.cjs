// Pip's AI alignment quiz, played for real: malign.io is served from this folder under its own address.
// Run: node scripts/check-quiz.cjs [folder for pictures]
// It needs Playwright with Chromium. Nothing goes to the network: every other address is refused.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

const root = path.join(__dirname, '..', 'crossroads'), pictures = process.argv[2];
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', avif: 'image/avif', jpg: 'image/jpeg' };
const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self'; style-src-attr 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const NAMES = ['Misaligned', 'Aligned', 'Maligned'];

/** @param {import('playwright').Browser} browser @param {{ name: string, width: number, height: number, locale?: string, lean: number }} visit lean: 0 left, 1 middle, 2 right */
async function play(browser, { name, width, height, locale = 'en', lean }) {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width, height }, locale, reducedMotion: 'reduce', isMobile: width < 900, hasTouch: width < 900, deviceScaleFactor: pictures ? 2 : 1 });
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(8000);
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url()), file = path.join(root, url.pathname === '/' ? 'index.html' : url.pathname);
    if (url.hostname !== 'malign.io') return route.abort();
    if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file).slice(1)] || 'text/plain', headers: { 'Content-Security-Policy': CSP } });
  });
  page.on('pageerror', (error) => { if (!/ViewTransition/.test(error.message)) errors.push(error.message); });
  page.on('console', (line) => { if (/Content Security/.test(line.text())) errors.push(line.text()); });
  const shot = async (what) => { if (pictures) { await page.waitForTimeout(900); await page.screenshot({ path: path.join(pictures, `${name}-${what}.png`) }); } };
  await page.goto('https://malign.io/heroes.html');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('pip.age', 'kids'); });
  await page.goto('https://malign.io/#kids');
  await page.locator('#paths [data-key=kids]').click();
  const kept = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));

  /** Answer every question and see where the smiley ends. @param {string} box @param {number} count */
  async function round(box, count) {
    const stands = () => page.locator(`${box} .quiz-line`).evaluate((line) => {
      const face = line.querySelector('.quiz-face').getBoundingClientRect(), all = line.getBoundingClientRect();
      return { at: Math.round(((face.x + face.width / 2 - all.x - face.width / 2) / (all.width - face.width) * 2 - 1) * 100) / 100 || 0, here: line.querySelector('[aria-current] b').textContent };
    });
    assert.deepEqual(await stands(), { at: 0, here: 'Aligned' }, `${name}: a round starts in the middle`);
    for (let i = 0; i < count; i++) {
      assert.equal(await page.locator(`${box} .quiz-options button`).count(), 3);
      if (i === 1) await shot(`${box.slice(1)}-question`);
      await page.locator(`${box} .quiz-options button`).nth((lean - i % 3 + 3) % 3).click();
      await page.waitForTimeout(750); // the smiley glides
      assert.ok(Math.abs((await stands()).at - (lean - 1) * (i + 1) / count) < .03, `${name}: answer ${i + 1} moves the smiley one step`);
      await page.locator(`${box} .quiz-next`).click();
    }
    assert.equal((await stands()).here, NAMES[lean], name);
    assert.equal(await page.locator(`${box} h3.quiz-question`).textContent(), NAMES[lean]);
    assert.ok(await page.locator('#arcade').evaluate((el) => el.scrollWidth <= el.clientWidth), `${name}: nothing is wider than the screen`);
    await shot(`${box.slice(1)}-end`);
  }
  const before = await kept();
  await page.locator('#check .quiz-line').waitFor();
  await round('#check', 6);
  assert.equal(await kept(), before, `${name}: no answer is kept`);
  await page.locator('#check .quiz-ways button').first().click(); // Play again
  assert.equal(await page.locator('#check .quiz-line [aria-current] b').textContent(), 'Aligned');
  await page.locator('#skip-check').click();
  await page.waitForTimeout(400);
  if (await page.locator('#open-stop').isVisible()) await page.locator('#open-stop').click();
  for (let i = 0; i < 9 && !await page.locator('#tour-end').isVisible(); i++) { if (await page.locator('#home-skip').isVisible()) await page.locator('#home-skip').click(); await page.waitForTimeout(300); }
  await page.locator('.tour-tile').nth(4).click();
  await page.locator('.tour-choose .go').click();
  await page.locator('#tour-quiz').evaluate((el) => el.scrollIntoView());
  await shot('tour');
  await page.locator('#tour-quiz .quiz-whole').click();
  await round('#tour-quiz', 12);
  await page.locator('#tour-quiz .quiz-ways .go').click();
  assert.equal(await page.locator('#tour-quiz .quiz-chapters button').count(), 6, 'back to the chapters');
  const english = await page.evaluate(() => [.../** @type {any} */ (globalThis).pipWordsMissing || []]);
  const quiz = ['questions.js', 'alignment.js'].map((file) => fs.readFileSync(path.join(root, file), 'utf8')).join('');
  if (locale !== 'en') assert.deepEqual(english.filter((text) => quiz.includes(text)), [], `${name}: still in English`);
  assert.deepEqual(errors, [], name);
  await context.close();
}

(async () => {
  const browser = await chromium.launch();
  await Promise.all([
    { name: 'phone', width: 375, height: 740, lean: 2 }, { name: 'computer', width: 1280, height: 800, lean: 0 },
    { name: 'small-phone', width: 320, height: 568, lean: 1, locale: 'de' }, { name: 'sideways', width: 740, height: 360, lean: 0, locale: 'cs' },
    { name: 'arabic', width: 375, height: 740, lean: 2, locale: 'ar' },
  ].map((visit) => play(browser, visit)));
  await browser.close();
  console.log('The quiz plays to its end on five screens: the smiley goes left, stays and goes right, and nothing is kept.');
})().catch((error) => { console.error(error); process.exit(1); });
