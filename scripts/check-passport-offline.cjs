// Optional browser check of Pip's passport without a connection, about half a minute. Needs Playwright, Chromium and openssl.
// Usage: node scripts/check-passport-offline.cjs [folder for pictures]
// A local https server stands in for malign.io, with the headers the real one sends (deploy/vps-setup.sh), so a real
// service worker runs under the real rules. Nothing leaves this computer.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { existsSync, mkdtempSync, readFileSync, rmSync } = require('node:fs');
const https = require('node:https');
const { tmpdir } = require('node:os');
const { extname, join } = require('node:path');
const { chromium } = require('playwright');

const root = join(__dirname, '..', 'crossroads'), site = 'https://malign.io', pictures = process.argv[2];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.avif': 'image/avif' };
const setup = readFileSync(join(__dirname, '../deploy/vps-setup.sh'), 'utf8');
const policy = (who) => setup.match(new RegExp(`header @${who} Content-Security-Policy "([^"]+)"`))[1];

async function run() {
  const temp = mkdtempSync(join(tmpdir(), 'pip-passport-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=malign.io', '-keyout', join(temp, 'key'), '-out', join(temp, 'cert')], { stdio: 'ignore' });
  /** What the site serves in place of its files: a later release. @type {Map<string, string>} */
  const release = new Map();
  let up = true;
  const asked = [], errors = [], sockets = new Set();
  const server = https.createServer({ key: readFileSync(join(temp, 'key')), cert: readFileSync(join(temp, 'cert')) }, (req, res) => {
    const url = new URL(req.url, site), name = url.pathname.replace(/^\/[a-z]{2}\//, '/').slice(1) || 'index.html';
    asked.push(req.method + ' ' + req.url);
    const file = join(root, name), found = /^[\w-]+\.\w+$/.test(name) && existsSync(file);
    const body = found ? release.get(name) ?? readFileSync(file) : 'Not found';
    res.writeHead(found ? 200 : 404, { 'content-type': TYPES[extname(name)] || 'text/plain', 'content-security-policy': policy(name === 'sw.js' ? 'worker' : 'page'),
      'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', 'last-modified': 'Thu, 01 Jan 2026 00:00:00 GMT' });
    res.end(body);
  });
  server.on('connection', (socket) => { if (!up) return socket.destroy(); sockets.add(socket); socket.on('close', () => sockets.delete(socket)); });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const connection = (on) => { up = on; if (!on) for (const socket of sockets) socket.destroy(); };
  const browser = await chromium.launch({
    env: { ...process.env, NO_PROXY: 'malign.io', no_proxy: 'malign.io' }, // malign.io is this computer here
    executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--ignore-certificate-errors', '--no-proxy-server', '--disable-background-networking', `--host-resolver-rules=MAP malign.io:443 127.0.0.1:${server.address().port}, MAP * ~NOTFOUND`],
  });
  const visitor = async (locale = 'en-GB') => {
    const context = await browser.newContext({ locale, viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce', ignoreHTTPSErrors: true, deviceScaleFactor: 2 });
    context.setDefaultTimeout(10000);
    context.on('request', (request) => { if (!request.url().startsWith(site + '/')) errors.push('Off-site request: ' + request.url()); });
    context.on('page', (page) => page.on('pageerror', (error) => errors.push(error.message)));
    return context;
  };
  const caches_ = (page) => page.evaluate(async () => Object.fromEntries(await Promise.all((await caches.keys()).map(async (key) => [key, (await (await caches.open(key)).keys()).map((one) => new URL(one.url).pathname)]))));
  /** Asks the page until it says yes. (waitForFunction does not wait for a promise's answer.) */
  const until = async (page, question, about) => {
    for (const end = Date.now() + 10000; Date.now() < end; await page.waitForTimeout(50)) if (await page.evaluate(question, about)) return;
    assert.fail('Waited ten seconds for: ' + question);
  };
  const copied = (page, language) => until(page, async (words) => navigator.serviceWorker.controller?.state === 'activated' && (!words || !!await caches.match(words)), language && `/words-${language}.js`);
  const offline = async (context, on) => { connection(!on); await context.setOffline(on); };
  const picture = async (page, name) => { if (pictures) await page.screenshot({ path: join(pictures, name + '.png') }); };
  const passport = async (page) => { await page.locator('#passport input.pin').fill('2468'); await page.locator('#passport button.go').click(); await page.locator('.pp-card').waitFor(); };
  /** The journey that makes a passport, on Mars or on the passport page: the wheel, the stars, a name card, the hatch.
   * Answers with the animal the wheel stopped at. */
  const journey = async (steps) => {
    await steps.locator('.pass-cards button').first().click(); // Make my passport
    await steps.locator('input[type="number"]').fill('10');
    await steps.locator('.pass-go').click();
    // Most ages hold a Chinese New Year; the second card is a birthday on that day or later.
    await steps.locator('.pass-who, .pass-day').first().waitFor();
    if (await steps.locator('.pass-day').count()) await steps.locator('.pass-cards button').nth(1).click();
    await steps.locator('.pass-who').waitFor();
    const animal = await steps.locator('.pass-won').innerText();
    await steps.locator('.pass-go').click();
    for (let star = 1; star <= 7; star++) await steps.locator('.pass-star', { hasText: String(star) }).click();
    await steps.locator('.pass-beast').waitFor();
    await steps.locator('.pass-go').click();
    await steps.locator('.pass-cards[data-count="3"] button').first().click();
    await steps.locator('.pass-go').click();
    for (const digit of '24682468') await steps.locator('.pass-keys button', { hasText: digit }).click();
    return animal;
  };
  const marsGames = async (page) => {
    await page.goto(site + '/#crew');
    const mars = page.locator('#passport-panel'), animal = await journey(mars);
    await mars.locator('.pass-book').waitFor();
    return animal;
  };
  const kept = (page) => page.evaluate(() => localStorage.getItem('pip.passport'));
  try {
    // 1. Somebody just passing by keeps no copy.
    let context = await visitor(), page = await context.newPage();
    await page.goto(site + '/');
    await page.goto(site + '/map.html');
    await page.locator('.vn-avatar[aria-haspopup]').waitFor();
    assert.deepEqual(await page.evaluate(async () => [(await navigator.serviceWorker.getRegistrations()).length, (await caches.keys()).length]), [0, 0]);

    // 2. The three passport games on Mars, online. Making the passport brings the copy; then the flight goes on offline.
    const animal = await marsGames(page);
    await copied(page);
    await offline(context, true);
    await page.goto(site + '/passport.html');
    await passport(page);
    assert.equal(await page.locator('.pp-card .animal').innerText(), animal, 'the animal of the wheel');
    await context.close();
    connection(true);
    // And the other way round: one look at the passport page, then the games on Mars with no connection.
    context = await visitor();
    page = await context.newPage();
    await page.goto(site + '/passport.html');
    await copied(page);
    await offline(context, true);
    await marsGames(page);
    await picture(page, 'mars-offline');
    await page.goto(site + '/passport.html');
    await passport(page);
    await context.close();
    connection(true);
    console.log('Passing by keeps nothing, and the three games on Mars and their passport work offline.');

    // 3. One visit to the passport page in Czech, then no connection at all, in a new tab.
    context = await visitor('cs-CZ');
    page = await context.newPage();
    await page.goto(site + '/passport.html');
    await copied(page, 'cs');
    await page.close();
    await offline(context, true);
    const before = asked.length;
    page = await context.newPage();
    await page.goto(site + '/passport.html');
    assert.equal(await page.locator('html').getAttribute('lang'), 'cs');
    await page.waitForFunction(() => globalThis.PIP_PAGE_WORDS);
    assert.notEqual(await page.locator('#passport h2').innerText(), 'Make a passport', 'the page speaks Czech offline');
    await page.locator('#passport button.go').click();
    await journey(page.locator('#passport-make'));
    await page.waitForFunction(() => localStorage.getItem('pip.passport'));
    await picture(page, 'passport-offline');
    // Every page of the passport opens. A hidden star is found on five of them, a tune and the journey's question give stamps.
    for (const name of ['', 'map.html', 'heroes.html', 'music.html', 'roadmap.html']) {
      await page.goto(site + '/' + name);
      await page.locator('.vn-hidden-star').press('Enter');
    }
    await page.goto(site + '/family.html');
    await page.locator('.vn-avatar[aria-haspopup]').waitFor();
    await page.goto(site + '/roadmap.html#next-title');
    for (let tries = 0; tries < 6 && !JSON.parse(await kept(page)).pilots[0].passport.stamps.includes('journey'); tries++) {
      const choices = page.locator('#next-choices button:enabled');
      for (let i = await choices.count() - 1; i >= 0; i--) if (await choices.nth(i).isVisible().catch(() => false)) await choices.nth(i).click().catch(() => {});
    }
    const saved = JSON.parse(await kept(page)).pilots[0].passport;
    assert.deepEqual([...saved.found].sort(), ['heroes', 'index', 'map', 'music', 'roadmap']);
    assert.ok(saved.stamps.includes('journey'), 'the journey’s stamp is earned offline');
    await page.goto(site + '/cs/passport.html?slow=1');
    await passport(page);
    assert.equal(await page.locator('.vn-pp-hidden-row .got').count(), 5);
    assert.equal(asked.length, before, 'the site was not reached once');
    const other = await context.newPage();
    await assert.rejects(other.goto(site + '/rooftop.html'), 'the young adults’ page is not in the copy');
    await other.close();
    console.log('Offline in a new tab: passport made in Czech, seven pages open, five stars and a stamp are kept.');

    // 4. A new release. Online it shows at once; offline afterwards it is the new one, whole, and the passport is still there.
    const [old] = Object.keys(await caches_(page));
    for (const name of ['passport.html', 'map.html']) release.set(name, readFileSync(join(root, name), 'utf8').replace('<body ', '<body data-release="next" '));
    release.set('sw.js', readFileSync(join(root, 'sw.js'), 'utf8').replace(/const VERSION = '[^']+'/, "const VERSION = 'next'"));
    await offline(context, false);
    await page.goto(site + '/passport.html');
    assert.equal(await page.locator('body').getAttribute('data-release'), 'next', 'online, the new page comes on the first visit');
    await until(page, async () => { const keys = await caches.keys(); return keys.length === 1 && keys[0] === 'pip-passport-next'; });
    const now = await caches_(page);
    assert.notEqual(old, 'pip-passport-next');
    assert.ok(now['pip-passport-next'].includes('/words-cs.js'), 'the language came along');
    // The pages themselves still may not send anything.
    assert.equal(await page.evaluate(() => fetch('/passport.html').then(() => 'sent', () => 'refused')), 'refused');
    await offline(context, true);
    await page.goto(site + '/map.html');
    assert.equal(await page.locator('body').getAttribute('data-release'), 'next', 'a page not opened since the release is new as well');
    await page.goto(site + '/passport.html');
    await passport(page);
    console.log('A release reaches a returning visitor online and offline, with the passport kept.');

    // 5. An update that breaks off leaves the old copy working.
    release.set('sw.js', release.get('sw.js').replace("'next'", "'broken'").replace("'alignment.js'", "'missing.js'"));
    await offline(context, false);
    await page.goto(site + '/passport.html');
    for (let tries = 0; tries < 100 && !asked.includes('GET /missing.js'); tries++) await page.waitForTimeout(50);
    assert.ok(asked.includes('GET /missing.js'), 'the update was tried');
    await until(page, async () => !(await navigator.serviceWorker.getRegistration()).installing);
    assert.deepEqual(Object.keys(await caches_(page)), ['pip-passport-next']);
    await offline(context, true);
    await page.goto(site + '/passport.html');
    await passport(page);
    await context.close();
    assert.ok(asked.every((one) => one.startsWith('GET ')), 'nothing was sent');
    assert.ok(!asked.some((one) => /2468|2016/.test(one)));
    assert.deepEqual(errors, []);
    console.log('A broken update leaves the passport working. Nothing was sent and no page had an error.');
  } finally {
    await browser.close();
    server.close();
    rmSync(temp, { recursive: true, force: true });
  }
}
run().catch((error) => { console.error(error); process.exitCode = 1; });
