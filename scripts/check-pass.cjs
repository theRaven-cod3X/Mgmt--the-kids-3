// The boarding pass, flown for real: malign.io, the garden and the workshop are served from this folder under their own
// addresses, so that each has its own storage, as on the internet. Run: node scripts/check-pass.cjs [folder for pictures]
// It needs Playwright with Chromium. Nothing goes to the network: every other address is refused.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

const root = path.join(__dirname, '..'), pictures = process.argv[2];
const SITES = { 'malign.io': ['crossroads', 'index.html'], 'malign.me': ['playground', 'garden-moved.html'], 'malign.tech': ['playground', 'teens.html'] };
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', webp: 'image/webp', avif: 'image/avif', jpg: 'image/jpeg' };
const PASSPORT = { v: 1, lang: 'cs', age: 'adults', animal: 4, element: 'water', name: [4, 7], look: 'night', stamps: ['pilot'] };

(async () => {
  const browser = await chromium.launch();
  /** A device of its own, with what malign.io keeps on it. */
  const device = async (kept, options = {}) => {
    const context = await browser.newContext({ serviceWorkers: 'block', ...options }), asked = [], errors = [];
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url()), site = SITES[url.hostname];
      asked.push(route.request().url());
      if (!site) return route.abort();
      // The garden is a folder of malign.tech (deploy/vps-setup.sh, render_garden).
      const garden = url.hostname === 'malign.tech' && url.pathname.startsWith('/garden/'), at = garden ? url.pathname.slice(7) : url.pathname;
      const file = path.join(root, site[0], at === '/' ? garden ? 'kids.html' : site[1] : at);
      if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file).slice(1)] || 'text/plain' });
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    const mars = async (now) => {
      await page.goto('https://malign.io/passport.html');
      await page.evaluate((all) => { localStorage.clear(); for (const [k, v] of Object.entries(all)) localStorage.setItem(k, v); }, now);
    };
    await mars(kept);
    asked.length = 0;
    return { context, page, asked, errors, mars };
  };
  const passport = (over = {}) => JSON.stringify({ pilots: [{ passport: { ...PASSPORT, ...over }, salt: 'a'.repeat(32), lock: 'b'.repeat(64) }], flying: 0 });
  const land = async ({ page }, to) => {
    await page.goto('about:blank'); // a real arrival, not a step inside the open page
    await page.goto(to, { waitUntil: 'commit' }).catch(() => {});
    const settled = () => page.waitForFunction(() => localStorage.getItem('pip.asked') && !localStorage.getItem('pip.place') && !/pip-age|pass-|worlds-/.test(location.hash) && (!location.pathname.startsWith('/garden/') || localStorage.getItem('pip.garden.moved')) && document.querySelector('.vn-avatar'), null, { timeout: 10000 });
    await settled();
    // The garden's first visit also looks for older worlds at malign.me and comes straight back (garden-move.js).
    if (to.includes('/garden/')) { await page.waitForTimeout(700); await settled(); }
    return page.evaluate(() => ({ host: location.host, hash: location.hash, kept: { ...localStorage }, pilot: [...document.querySelectorAll('.vn-traveller')].find((one) => one.checkVisibility())?.textContent ?? null, face: document.querySelector('.vn-avatar')?.textContent }));
  };

  for (const [host, age] of [['malign.tech/garden', 'kids'], ['malign.tech', 'teens']]) {
    const one = await device({ 'pip.age': age, 'pip.passport': passport() });
    let now = await land(one, `https://${host}/#landed-0`);
    assert.equal(now.host, 'malign.tech');
    assert.equal(now.pilot, 'Starry Squirrel', host);
    assert.equal(now.face, '🐉');
    assert.equal(now.kept['pip.age'], age, 'the device’s age group, not the passport’s');
    const pass = JSON.parse(Buffer.from(now.kept['pip.pass'].slice(6), 'base64url').toString());
    assert.deepEqual(pass, { age, animal: 4, name: [4, 7] }, 'nothing else crosses over');
    assert.ok(!Object.keys(now.kept).includes('pip.passport'));
    // What a server would see: addresses without the part after the #, and never anything of the passport.
    for (const url of one.asked) assert.doesNotMatch(url.split('#')[0], /pass-|Squirrel|water|landed/, url);
    if (pictures) {
      await one.page.waitForTimeout(3000);
      for (const [width, height] of [[1280, 720], [768, 1024], [420, 900], [390, 844], [320, 640]]) {
        await one.page.setViewportSize({ width, height });
        await one.page.waitForTimeout(300);
        await one.page.screenshot({ path: path.join(pictures, `${host.replace('/', '-')}-${width}.png`) });
        await one.page.evaluate(() => document.body.classList.replace('vn-night', 'vn-cream') && document.body.classList.remove('vn-xmas'));
        await one.page.screenshot({ path: path.join(pictures, `${host.replace('/', '-')}-${width}-cream.png`) });
        await one.page.evaluate(() => document.body.classList.replace('vn-cream', 'vn-night') && document.body.classList.add('vn-xmas'));
      }
    }
    // The same day: no question, the name stays.
    one.asked.length = 0;
    now = await land(one, `https://${host}/#games`);
    assert.equal(now.pilot, 'Starry Squirrel');
    assert.ok(!one.asked.some((url) => url.includes('age-answer')), 'asked once a day');
    // Offline the site still knows its pilot.
    await one.context.setOffline(true);
    now = await land(one, `https://${host}/`);
    assert.equal(now.pilot, 'Starry Squirrel', 'offline');
    await one.context.setOffline(false);
    // Forgotten on malign.io, then a flight from Mars: the name and the animal are gone here too.
    await one.mars({ 'pip.age': age });
    now = await land(one, `https://${host}/#landed-0`);
    assert.equal(now.pilot, null, 'forgotten');
    assert.equal(now.face, '🪪');
    assert.ok(!('pip.pass' in now.kept));
    // A passport without an animal, and a made-up link with text in it.
    await one.mars({ 'pip.age': age, 'pip.passport': passport({ animal: null, element: null }) });
    now = await land(one, `https://${host}/#landed-0`);
    assert.equal(now.pilot, 'Starry Squirrel');
    assert.equal(now.face, '🛸');
    const sly = Buffer.from(JSON.stringify({ age, animal: '<img>', name: 'Anna Example' })).toString('base64url');
    now = await land(one, `https://${host}/#pass-${sly}`);
    assert.equal(now.pilot, null, 'no text rides along');
    assert.deepEqual(one.errors, [], host);
    await one.context.close();
  }
  console.log('The boarding pass lands in the garden and the workshop with the age group, the animal and the made-up name alone.');
  await browser.close();
})().catch((error) => { console.error(error); process.exit(1); });
