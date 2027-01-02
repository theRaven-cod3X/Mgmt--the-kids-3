// The full games on malign.tech/games/, in a real browser: the old addresses lead there, the page that names every game
// has no dead link, a balanced family stamps the passport on malign.io, and a pilot's games open without a connection.
// Run: node scripts/check-games.cjs [folder for pictures]. It needs Playwright with Chromium. Only Pip's own sites
// answer, served from this folder the way deploy/vps-setup.sh does it.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

const root = path.join(__dirname, '..'), pictures = process.argv[2];
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', webp: 'image/webp', avif: 'image/avif', jpg: 'image/jpeg', png: 'image/png' };
const PAGE = "default-src 'self'; img-src 'self' data:; style-src 'self'; style-src-attr 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const GAMES = ['family', 'game-night', 'party'];
const listed = new Set(/@games path (.+)/.exec(fs.readFileSync(path.join(root, 'deploy/vps-setup.sh'), 'utf8'))?.[1].split(' '));

/** What the server answers. @param {URL} url */
function answer(url) {
  const at = url.pathname.replace(/^\/[a-z]{2}\//, '/'), host = url.hostname;
  const old = host === 'malign.io' && /^\/(games|family|game-night|party)\.html$/.exec(at);
  if (old) return { to: 'https://malign.tech/games/' + (old[1] === 'games' ? '' : old[1] + '.html') };
  let file = '';
  if (host === 'malign.io') file = 'crossroads' + (at === '/' ? '/index.html' : at);
  else if (host === 'malign.me') file = at.startsWith('/makers/') ? 'crossroads' + at.slice(7) : 'playground' + (at === '/' ? '/garden-moved.html' : at);
  else if (host === 'malign.tech' && at === '/games/') file = 'crossroads/games.html';
  else if (host === 'malign.tech' && at.startsWith('/games/')) file = listed.has(at) || at === '/games/sw.js' || /^\/games\/words-[a-z]{2}\.js$/.test(at) ? 'crossroads' + at.slice(6) : '';
  else if (host === 'malign.tech') file = at === '/' ? 'playground/teens.html' : at === '/garden/' ? 'playground/kids.html' : 'playground' + at.replace(/^\/garden(?=\/)/, '');
  if (file.startsWith('playground/arcade-')) file = file.replace('playground', 'public');
  return { file: file && fs.existsSync(path.join(root, file)) ? path.join(root, file) : '' };
}

(async () => {
  const browser = await chromium.launch(), errors = [];
  const device = async (options = {}) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: pictures ? 2 : 1, reducedMotion: 'reduce', locale: 'en-GB', serviceWorkers: 'block', ...options }), net = { off: false };
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (net.off) return route.abort();
      const { to, file } = answer(url);
      // The server answers with a 302 (test/domain-routes.test.js); Playwright does not see where that leads, so a page goes on instead.
      if (to) return route.fulfill({ contentType: 'text/html', body: `<script>location.replace('${to}' + location.hash)</script>` });
      if (!file) { errors.push('not served: ' + url.origin + url.pathname); return route.fulfill({ status: 404, body: '' }); }
      const worker = file.endsWith('sw.js');
      return route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file).slice(1)] || 'text/plain',
        headers: { 'Content-Security-Policy': worker ? "default-src 'none'; connect-src 'self'" : PAGE, ...(worker ? { 'Service-Worker-Allowed': '/' } : {}) } });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', (error) => { if (!/Transition/.test(error.message)) errors.push(error.message); });
    page.on('console', (line) => { if (/Content Security/.test(line.text())) errors.push(line.text()); });
    return { context, page, net };
  };
  const pilot = async (page, age) => {
    await page.goto('https://malign.io/map.html');
    await page.evaluate(async (age) => {
      const core = await import('/passport-core.js'), store = await import('/passport-store.js');
      store.keepAge(age);
      store.keepPassport(core.newPassport({ lang: 'en', age, name: [4, 7], animal: 4, element: 'water' }), await core.lockFor('4821'));
    }, age);
  };
  const settled = (page) => page.waitForFunction(() => location.hostname === 'malign.tech' && document.querySelector('.vn-traveller') && !/pip-age|pass-/.test(location.hash));

  // 1. The page of all games, at every width, in every look.
  await Promise.all([[390, 844], [320, 640], [1280, 900]].map(async ([width, height]) => {
    const { context, page } = await device({ viewport: { width, height } });
    await page.goto('https://malign.io/games.html');
    await page.waitForURL('https://malign.tech/games/**');
    for (const [hash, code] of [['', 'en'], ['#view-kids', 'fi'], ['#view-teens', 'de'], ['#view-adults', 'ar']]) {
      await page.goto('about:blank');
      await page.goto(`https://malign.tech/${code}/games/${hash}`);
      await page.waitForFunction(() => document.body.classList.contains('has-shell') && location.hash.length < 20);
      if (code !== 'en') await page.waitForFunction(() => document.querySelector('h1')?.textContent !== 'Pip’s games');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width} ${code}: nothing sticks out`);
      assert.equal(await page.locator('.m-stops a[data-teens]').first().getAttribute('href'), `https://malign.tech/${hash === '#view-teens' ? '' : 'garden/'}#game-falling`);
      assert.equal(await page.locator('.m-stops [data-grown]').isVisible(), hash === '#view-adults', 'the grown-ups’ game shows for grown-ups only');
      if (pictures) await page.screenshot({ path: path.join(pictures, `games-${width}-${code}.png`), fullPage: true });
    }
    await context.close();
  }));
  // Every link on it opens a page that is there.
  const html = fs.readFileSync(path.join(root, 'crossroads/games.html'), 'utf8');
  for (const [, href] of html.matchAll(/(?:href|data-teens)="([^"]+)"/g)) {
    const url = new URL(href, 'https://malign.tech/games/');
    if (url.hostname.startsWith('raven.')) continue;
    const first = answer(url), { file } = first.to ? answer(new URL(first.to)) : first;
    assert.ok(file, href);
    const id = /^#(?!build|view-|game-)(.+)/.exec(url.hash)?.[1];
    if (id) assert.ok(fs.readFileSync(file, 'utf8').includes(`id="${id}"`), href);
  }

  // 2. A balanced family is a stamp, taken home to malign.io.
  {
    const { context, page } = await device();
    await pilot(page, 'kids');
    await page.goto('https://malign.io/family.html#view-kids');
    await settled(page);
    assert.equal(new URL(page.url()).pathname, '/games/family.html');
    if (pictures) await page.screenshot({ path: path.join(pictures, 'family.png') });
    for (let step = 0; step < 60 && !await page.locator('#next-round').isVisible(); step++) {
      const wish = page.locator('#wishes button:enabled');
      // The pair that Pip picked, and every wish that can be done.
      if (await wish.count()) { await wish.first().click(); continue; }
      await page.locator('#give-heart').click();
    }
    assert.match(await page.locator('.pass-earned').innerText(), /Balanced Family/);
    assert.equal(await page.evaluate(() => localStorage.getItem('pip.marks')), '#marks-000000001-4-7');
    await page.locator('#back-mars').click();
    await page.waitForURL((url) => url.hostname === 'malign.io' && url.pathname === '/');
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('pip.passport') || '{}').pilots[0].passport.stamps), ['family']);
    await context.close();
  }

  // 3. Without a connection: a pilot who opened one game has them all. A visitor without a passport keeps no copy.
  {
    const { context, page, net } = await device({ serviceWorkers: 'allow' });
    await pilot(page, 'teens');
    await page.goto('https://malign.tech/games/');
    await settled(page);
    // waitForFunction does not wait for a promise's answer, so the question is asked again and again.
    for (let i = 0; !await page.evaluate(async () => navigator.serviceWorker.controller?.state === 'activated' && !!await caches.match('/games/')); i++) { assert.ok(i < 100, 'the copy arrives'); await page.waitForTimeout(100); }
    net.off = true;
    for (const name of ['', ...GAMES.map((game) => game + '.html')]) {
      await page.goto('https://malign.tech/games/' + name);
      await page.waitForFunction(() => document.body.classList.contains('has-shell') && document.querySelector('h1'));
    }
    await context.close();
    const guest = await device({ serviceWorkers: 'allow' });
    await guest.page.goto('https://malign.tech/games/');
    await guest.page.waitForFunction(() => document.body.classList.contains('has-shell') && !location.hash);
    await guest.page.waitForTimeout(500);
    assert.deepEqual(await guest.page.evaluate(() => caches.keys()), []);
    assert.equal(guest.page.url(), 'https://malign.tech/games/', 'a visitor without a profile may stay and play');
    await guest.context.close();
  }

  // 4. The garden and the workshop name the page of all games, and the party and the game night start there.
  {
    const { context, page } = await device();
    await pilot(page, 'teens');
    for (const from of ['https://malign.tech/', 'https://malign.tech/garden/']) {
      await page.goto('about:blank');
      await page.goto(from);
      await settled(page);
      await page.waitForTimeout(800); // the garden first looks for older worlds at malign.me and comes straight back
      await settled(page);
      await page.locator('nav.vn-tabs a[href="#games"]').first().click();
      if (pictures) await page.locator('.pip-games').screenshot({ path: path.join(pictures, from.includes('garden') ? 'garden.png' : 'workshop.png') });
      await page.locator('.pip-games a.btn').click();
      await page.waitForURL('https://malign.tech/games/**');
    }
    await page.goto('https://malign.io/party.html');
    await settled(page);
    await page.locator('.candle').first().click();
    await page.goto('https://malign.io/game-night.html');
    await settled(page);
    await page.locator('#game-night button').first().click();
    if (pictures) await page.screenshot({ path: path.join(pictures, 'game-night.png') });
    await context.close();
  }
  assert.deepEqual([...new Set(errors)], []);
  await browser.close();
  console.log('The games’ folder is fine: old addresses, all links, the stamp, the copy without a connection.');
})().catch((error) => { console.error(error); process.exit(1); });
