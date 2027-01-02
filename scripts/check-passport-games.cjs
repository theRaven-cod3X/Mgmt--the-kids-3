// The passport joins all games, in a real browser: a game in the garden stamps the passport on malign.io, a world hangs in
// Pip's cabin, the lanterns light up, and the passport moves to another device as a locked file.
// Run: node scripts/check-passport-games.cjs [folder for pictures]. It needs Playwright with Chromium, and every address
// but Pip's own sites, which are served from this folder, is refused.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

const root = path.join(__dirname, '..'), pictures = process.argv[2];
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', webp: 'image/webp', avif: 'image/avif', jpg: 'image/jpeg' };
const STAMPS = ['builder', 'animal', 'pilot', 'thinker', 'flyer', 'landed', 'life', 'games', 'beat', 'family', 'quiz', 'journey', 'shop', 'books', 'heroes', 'music', 'words'];
const world = '00000000000000000000018002400240018000000000060006000000000000000'.slice(0, 64);

(async () => {
  const browser = await chromium.launch(), errors = [];
  const device = async (options = {}) => {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: pictures ? 2 : 1, acceptDownloads: true, ...options }), asked = [];
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url());
      url.pathname = url.pathname.replace(/^\/[a-z]{2}\//, '/'); // the server takes the language off
      asked.push(route.request().url());
      const garden = url.hostname === 'malign.tech' && url.pathname.startsWith('/garden/'), folder = { 'malign.io': 'crossroads', 'malign.tech': 'playground', 'malign.me': 'playground' }[url.hostname];
      if (!folder) return route.abort();
      const at = garden ? url.pathname.slice(7) : url.pathname, file = path.join(root, folder, at === '/' ? garden ? 'kids.html' : folder === 'playground' ? url.hostname === 'malign.me' ? 'garden-moved.html' : 'teens.html' : 'index.html' : at);
      return fs.existsSync(file) ? route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file).slice(1)] || 'text/plain' }) : route.fulfill({ status: 404, body: '' });
    });
    await context.addInitScript(() => { window.buzzed = []; Object.defineProperty(navigator, 'vibrate', { value: (/** @type {unknown} */ p) => window.buzzed.push(p) }); });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    return { context, page, asked };
  };
  const shot = async (page, name, on) => { if (!pictures) return; await page.waitForTimeout(500); await (on || page).screenshot({ path: path.join(pictures, name + '.png') }); };
  const pin = async (page) => { await page.locator('#passport input.pin').fill('4821'); await page.locator('#passport button.go').click(); };
  const turn = (page, to) => page.locator(`.pp-tabs [data-page="${to}"]`).click();
  const kept = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('pip.passport') || '{"pilots":[]}').pilots);
  const give = async (page, over) => {
    await page.goto('https://malign.io/passport.html');
    await page.evaluate(async (more) => {
      const core = await import('/passport-core.js'), store = await import('/passport-store.js');
      localStorage.clear();
      store.keepAge(more.age);
      store.keepPassport({ ...core.newPassport({ lang: 'en', age: more.age, name: [4, 7], animal: 4, element: 'water' }), ...more }, await core.lockFor('4821'));
    }, over);
  };

  // 1. A game in the garden, then the way home.
  const one = await device(), { page } = one;
  await give(page, { age: 'kids', stamps: ['pilot', 'builder'], met: [1, 7], gifts: [0, 3, 5] });
  await page.goto('https://malign.tech/garden/', { waitUntil: 'commit' }).catch(() => {});
  const settled = () => page.waitForFunction(() => localStorage.getItem('pip.garden.moved') && document.querySelector('.vn-traveller') && !/pass-|worlds-/.test(location.hash), null, { timeout: 15000 });
  await settled();
  await page.waitForTimeout(800); // the garden looks for older worlds at malign.me and comes straight back
  await settled();
  const played = (mark) => page.evaluate((detail) => document.dispatchEvent(new CustomEvent('pip-played', { detail })), mark);
  await page.locator('h1').first().click(); // a tap: phones buzz only after one
  await played('comet');
  assert.match(await page.locator('.pass-earned').innerText(), /New stamp in your passport:\s*Comet Curling/);
  await shot(page, 'garden-stamp');
  assert.deepEqual(await page.evaluate(() => window.buzzed), [[30, 40, 60]]);
  await page.waitForSelector('.pass-notes', { state: 'detached' });
  await played('comet');
  await played('spy');
  assert.equal(await page.locator('.pass-earned').count(), 0, 'once is enough');
  await played('world');
  assert.equal(await page.evaluate(() => localStorage.getItem('pip.marks')), '#marks-001000100-4-7');
  // The garden's own button: finish the first step, and its picture is ready to hang.
  await page.waitForSelector('.pass-notes', { state: 'detached' });
  assert.equal(await page.locator('#hang-world').isVisible(), false);
  await page.locator('a[href="#garden"]').first().click();
  await page.locator('#seeds button').first().click();
  await page.locator('#play').click();
  await page.locator('#hang-world').waitFor({ timeout: 25000 });
  assert.match(await page.locator('#hang-world').getAttribute('href'), /^https:\/\/malign\.io\/passport\.html#hang-[0-9a-f]{64}$/);
  assert.equal(await page.evaluate(() => localStorage.getItem('pip.marks')), '#marks-101000100-4-7', 'a finished step is the garden’s stamp');
  one.asked.length = 0;
  // A tab of another pilot, left open: its games are nobody's.
  await page.evaluate(() => { const [pass, marks] = ['pip.pass', 'pip.marks'].map((key) => localStorage.getItem(key));
    localStorage.setItem('pip.pass', '#pass-' + btoa(JSON.stringify({ age: 'kids', name: [5, 8] })).replace(/=/g, ''));
    document.dispatchEvent(new CustomEvent('pip-played', { detail: 'seed' }));
    if (localStorage.getItem('pip.marks') !== marks) throw new Error('A stamp for the wrong pilot.');
    localStorage.setItem('pip.pass', pass); });
  await page.evaluate(() => { history.replaceState(null, '', '/de/garden/'); const a = document.createElement('a'); a.href = 'https://malign.io/passport.html'; a.id = 'way'; a.textContent = 'x'; document.body.prepend(a); a.click(); });
  await page.waitForURL('https://malign.io/de/passport.html');
  let [mine] = await kept(page);
  assert.deepEqual([mine.passport.away, mine.passport.stamps], [['garden', 'comet'], ['builder', 'pilot', 'life', 'words']]);
  for (const url of one.asked) assert.doesNotMatch(url.split('#')[0], /marks|101000100/, 'no server sees the marks');

  await page.evaluate(() => localStorage.setItem('pip.language', 'en')); // back to English for the rest
  // 2. A world from the garden, the cabin and the lanterns.
  await page.goto('about:blank');
  await page.goto('https://malign.io/passport.html#hang-' + world);
  await page.getByText('Your picture hangs in the cabin now.').waitFor();
  assert.equal(new URL(page.url()).hash, '');
  await pin(page);
  await page.locator('.cb-room').waitFor();
  assert.equal(await page.locator('.cb-lamp').count(), 12);
  assert.equal(await page.locator('.cb-lamp.lit').count(), 4);
  assert.equal(await page.locator('.vn-lights .got').count(), 4);
  assert.equal(await page.locator('.vn-lights a[href*="stations-title"]').count(), 0, 'kids are not sent to the workshop');
  await page.locator('.cb-lane').click();
  await shot(page, 'cabin-phone');
  await shot(page, 'lights-phone', page.locator('.vn-lights'));
  await page.setViewportSize({ width: 320, height: 640 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 320), 'nothing runs over the side');
  await shot(page, 'cabin-320');
  await page.setViewportSize({ width: 390, height: 844 });

  // 3. To a new phone.
  await turn(page, 'grown');
  await page.getByRole('button', { name: 'Move to a new phone' }).click();
  const fields = page.locator('.pp-field input');
  await fields.nth(0).fill('short'); await page.getByRole('button', { name: 'Save the locked file' }).click();
  await page.getByText('Please use at least 8 characters.').waitFor();
  await fields.nth(0).fill('blue river stone'); await fields.nth(1).fill('blue river stone');
  await shot(page, 'move-save');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save the locked file' }).click()]);
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pip-')), 'pip-passport.json');
  await download.saveAs(file);
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /kids|comet|worlds/);
  const two = await device();
  await two.page.goto('https://malign.io/passport.html');
  await two.page.getByRole('button', { name: 'I have a saved passport' }).click();
  await two.page.locator('input[type=file]').setInputFiles(file);
  await two.page.locator('input[type=password]').fill('wrong password');
  await two.page.getByRole('button', { name: 'Open my passport' }).click();
  await two.page.getByText('That file and password do not open a passport.').waitFor();
  assert.deepEqual(await kept(two.page), []);
  await two.page.locator('input[type=password]').fill('blue river stone');
  await shot(two.page, 'move-open');
  await two.page.getByRole('button', { name: 'Open my passport' }).click();
  await two.page.getByText('Your passport is here now. Open it with your PIN.').waitFor();
  await pin(two.page);
  await turn(two.page, 'cabin');
  await two.page.locator('.cb-room').waitFor();
  assert.deepEqual((await kept(two.page))[0].passport, (await kept(page))[0].passport);

  // 4. A picture comes down again, and nothing else does.
  await two.page.locator('.pp-cabin summary').click();
  await two.page.getByRole('button', { name: 'Take it down' }).click();
  assert.deepEqual((await kept(two.page))[0].passport.worlds, []);
  await two.page.locator('.cb-room').waitFor();
  assert.equal(await two.page.locator('.cb-worlds').count(), 0);

  // 5. All twelve lights, and the cabin in calm mode.
  const three = await device({ reducedMotion: 'reduce', viewport: { width: 1280, height: 900 } });
  await give(three.page, { age: 'teens', stamps: STAMPS, away: ['garden', 'workshop', 'falling', 'mail', 'comet', 'seed'], met: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], gifts: [0, 1, 2, 3, 4, 5, 6], worlds: [world, world.replace('18', '3c'), world.replace('24', 'e7'), world.replace('06', 'aa')] });
  await three.page.reload();
  await pin(three.page);
  await turn(three.page, 'cabin');
  await three.page.locator('.vn-lights.full').waitFor();
  assert.equal(await three.page.locator('.cb-lamp.lit').count(), 12);
  assert.equal(await three.page.evaluate(() => getComputedStyle(document.querySelector('.cb-walk')).animationName), 'none');
  await three.page.locator('.cb-lane').click();
  assert.deepEqual(await three.page.evaluate(() => window.buzzed), [], 'no buzz in calm mode');
  await shot(three.page, 'cabin-full-desktop');
  await shot(three.page, 'cabin-full', three.page.locator('.cb-room'));
  await shot(three.page, 'lights-full', three.page.locator('.vn-lights'));
  assert.deepEqual(errors, []);
  console.log('A game in the garden stamps the passport, a world hangs in the cabin, the lanterns light up and the passport moves in a locked file.');
  await browser.close();
})().catch((error) => { console.error(error); process.exit(1); });
