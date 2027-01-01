// Optional browser check of the passport's two homes, about half a minute. Needs Playwright, Chromium and openssl.
// Usage: node scripts/check-passport-move.cjs [folder for pictures]
// A local https server stands in for malign.io and malign.me with the headers and the forwards of deploy/vps-setup.sh, so
// each site has its own storage and its own worker, as on the internet. Nothing leaves this computer.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { existsSync, mkdtempSync, readFileSync, rmSync } = require('node:fs');
const https = require('node:https');
const { tmpdir } = require('node:os');
const { extname, join } = require('node:path');
const { chromium } = require('playwright');

const root = join(__dirname, '..'), pictures = process.argv[2], MARS = 'https://malign.io', HOME = 'https://malign.me/makers';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.avif': 'image/avif', '.webp': 'image/webp' };
const setup = readFileSync(join(root, 'deploy/vps-setup.sh'), 'utf8');
const policy = (who) => setup.match(new RegExp(`header @${who} Content-Security-Policy "([^"]+)"`))[1];
const allowed = setup.match(/\t@makers path (.+)\n/)[1].split(' ').map((one) => new RegExp('^' + one.replace(/\./g, '\\.').replace('*', '[\\w-]+') + '$'));

async function run() {
  const temp = mkdtempSync(join(tmpdir(), 'pip-move-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=malign.io', '-keyout', join(temp, 'key'), '-out', join(temp, 'cert')], { stdio: 'ignore' });
  let moved = false, up = true;
  const errors = [], asked = [], sockets = new Set();
  const server = https.createServer({ key: readFileSync(join(temp, 'key')), cert: readFileSync(join(temp, 'cert')) }, (req, res) => {
    const host = req.headers.host.replace(/:\d+$/, ''), url = new URL(req.url, 'https://' + host), path = url.pathname.replace(/^\/[a-z]{2}(?=\/)/, '');
    asked.push(host + req.url);
    const go = (to) => { res.writeHead(302, { location: to, 'referrer-policy': 'no-referrer' }); res.end(); };
    const home = /^\/(passport|music|artists|heroes|hero-[a-z]+)\.html$/.exec(path), mars = /^\/makers\/(index|family|map|roadmap|rooftop|community)\.html$/.exec(path);
    if (moved && host === 'malign.io' && home) return go(`${HOME}/${home[1]}.html?${url.searchParams.get('slow') === '1' ? 'slow=1&' : ''}from=mars`);
    if (host === 'malign.me' && mars) return go(`${MARS}/${mars[1]}.html`);
    const worker = /\/sw\.js$/.test(path);
    const file = host === 'malign.io' ? join(root, 'crossroads', path === '/' ? 'index.html' : path)
      : moved && (worker && path === '/makers/sw.js' || allowed.some((one) => one.test(path))) ? join(root, 'crossroads', path.slice(8)) : join(root, 'playground', path === '/' ? 'garden-moved.html' : path);
    const found = existsSync(file) && !path.includes('..');
    res.writeHead(found ? 200 : 404, { 'content-type': TYPES[extname(file)] || 'text/plain', 'content-security-policy': policy(worker ? 'worker' : 'page'), 'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff', ...(worker && host === 'malign.me' ? { 'service-worker-allowed': '/' } : {}) });
    return res.end(found ? readFileSync(file) : 'Not found');
  });
  server.on('connection', (socket) => { if (!up) return socket.destroy(); sockets.add(socket); return socket.on('close', () => sockets.delete(socket)); });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const at = `127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({
    env: { ...process.env, NO_PROXY: 'malign.io,malign.me', no_proxy: 'malign.io,malign.me' },
    args: ['--ignore-certificate-errors', '--no-proxy-server', '--disable-background-networking', `--host-resolver-rules=MAP malign.io:443 ${at}, MAP malign.me:443 ${at}, MAP * ~NOTFOUND`],
  });
  const device = async (options = {}) => {
    const context = await browser.newContext({ locale: 'en-GB', viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce', ignoreHTTPSErrors: true, deviceScaleFactor: 2, ...options });
    context.setDefaultTimeout(10000);
    context.on('page', (page) => page.on('pageerror', (error) => errors.push(page.url() + ' ' + error.message)));
    return { context, page: await context.newPage() };
  };
  const offline = async (context, on) => { up = !on; if (on) for (const socket of sockets) socket.destroy(); await context.setOffline(on); };
  const keptHere = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('pip.passport') || 'null')?.pilots || []);
  /** What a site keeps, asked on a page that never travels. */
  const kept = async (context, site) => {
    const page = await context.newPage();
    await page.goto(site === MARS ? MARS + '/age-answer.js' : HOME + '/wolf.svg');
    const all = await page.evaluate(() => ({ ...localStorage }));
    await page.close();
    return all;
  };
  const arrive = (page, address) => page.waitForURL((url) => url.href === address);
  const open = async (page) => {
    await page.locator('#passport .pin').fill('2468');
    await page.locator('#passport button.go').click();
    await page.locator('.pp-card').waitFor();
  };
  const picture = async (page, name) => { if (pictures) await page.screenshot({ path: join(pictures, name + '.png') }); };
  /** A passport as Mars's introduction leaves it, with a real PIN. */
  const pilot = (page, over = {}, add = false) => page.evaluate(async ([more, extra]) => {
    const core = await import('/passport-core.js'), store = await import('/passport-store.js');
    const passport = core.addStamp(core.newPassport({ lang: 'en', age: 'adults', name: [4, 7], animal: 4, element: 'water', ...more }), 'builder');
    store.keepPassport(passport, await core.lockFor('2468'), undefined, { add: extra });
    store.keepAge(passport.age);
  }, [over, add]);
  try {
    // 1. The release is out and the server's rules are still the old ones: everything stays on malign.io and works.
    let { context, page } = await device();
    await page.goto(MARS + '/map.html');
    await pilot(page);
    await page.goto(MARS + '/passport.html');
    await open(page);
    assert.equal(page.url(), MARS + '/passport.html');
    for (const name of ['music', 'artists', 'heroes', 'hero-cz']) { await page.goto(`${MARS}/${name}.html`); assert.equal(page.url(), `${MARS}/${name}.html`); }
    console.log('Before the server script runs, the passport and its neighbours open on malign.io as they did.');

    // 2. The rules are in: the old address leads to the new home, and the passport is there with its PIN and its stamps.
    moved = true;
    await page.goto(MARS + '/map.html');
    await page.goto(MARS + '/passport.html');
    await arrive(page, HOME + '/passport.html');
    await open(page);
    assert.deepEqual((await keptHere(page))[0].passport.stamps, ['builder']);
    await picture(page, 'passport-at-home');
    await page.goBack();
    await arrive(page, MARS + '/map.html'); // Back leaves the trip out
    console.log('The saved passport opens at malign.me/makers/ with its PIN, and Back goes back to Mars.');

    // A picture from the garden (playground/kids.js) arrives at the old address and hangs in the cabin at the new home.
    await page.goto(MARS + '/passport.html#hang-' + '0'.repeat(60) + '1f3c');
    await page.getByText('Your picture hangs in the cabin now.').waitFor();
    assert.deepEqual([page.url(), (await keptHere(page))[0].passport.worlds.length], [HOME + '/passport.html', 1]);
    await page.goto(MARS + '/map.html');

    // 3. A star on the music page, and a new cover, are on Mars after a tap on a link that leads there.
    await page.goto(MARS + '/music.html#listen');
    await page.waitForURL((url) => url.href.startsWith(HOME + '/music.html') && !url.search);
    await page.locator('.vn-hidden-star').press('Enter');
    await page.evaluate(async () => (await import('/makers/passport-store.js')).coverKept('green'));
    await page.evaluate(() => { const link = document.createElement('a'); link.id = 'to-mars'; link.href = 'https://malign.io/family.html'; link.textContent = 'x'; document.querySelector('main').prepend(link); });
    await page.locator('#to-mars').click();
    await arrive(page, MARS + '/family.html');
    let [mars] = await keptHere(page);
    assert.deepEqual([mars.passport.found, mars.passport.cover], [['music'], 'green']);
    // And a stamp earned on Mars is at home after the way back.
    await page.evaluate(() => document.dispatchEvent(new CustomEvent('pip-played', { detail: 'family' })));
    await page.locator('.vn-avatar').click();
    await page.locator('.vn-passport-dialog .vn-pp-go').first().click();
    await arrive(page, HOME + '/passport.html');
    await open(page);
    assert.deepEqual((await keptHere(page))[0].passport.stamps, ['builder', 'family']);
    console.log('Stamps, stars and the cover are the same on both sites.');

    // 4. Offline at the new home, in German too, and from Mars.
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
    await offline(context, true);
    for (const address of ['/passport.html', '/music.html', '/heroes.html']) { await page.goto(HOME + address); await page.locator('main h1').waitFor(); }
    await page.goto('https://malign.me/de/makers/passport.html');
    await open(page);
    await offline(context, false);
    console.log('The passport opens offline at its new home.');

    // 5. Forget me forgets on both sites, whichever page comes next.
    await page.goto(HOME + '/passport.html');
    await open(page);
    await page.locator('#passport button.leave').click();
    await page.locator('#passport button.leave').click();
    await page.waitForFunction(() => !localStorage.getItem('pip.passport') && !document.querySelector('.pin') && location.pathname === '/makers/passport.html' && document.querySelector('#passport h2'));
    for (const site of [MARS, HOME]) { const all = await kept(context, site); assert.ok(!('pip.passport' in all) && !('pip.age' in all), site + JSON.stringify(Object.keys(all))); }
    await context.close();
    console.log('Forget me on the new page forgets on malign.io as well.');

    // The goodbye on Mars forgets at home as well, at once.
    ({ context, page } = await device());
    await page.goto(MARS + '/map.html');
    await pilot(page);
    await page.goto(MARS + '/passport.html');
    await arrive(page, HOME + '/passport.html');
    await open(page);
    await page.goto(MARS + '/map.html');
    assert.ok('pip.passport' in await kept(context, HOME));
    await page.evaluate(async () => (await import('/goodbye.js')).openGoodbye(document.body, { played: [], stamps: [], gifts: [], still: true, signal: new AbortController().signal }));
    await page.getByRole('button', { name: 'Leave and forget me' }).click();
    await page.getByRole('button', { name: 'Yes, forget me' }).click();
    await arrive(page, HOME + '/passport.html');
    for (const site of [MARS, HOME]) { const all = await kept(context, site); assert.ok(!('pip.passport' in all) && !('pip.age' in all), site + JSON.stringify(Object.keys(all))); }
    await context.close();
    console.log('Leaving from the goodbye on malign.io forgets on malign.me as well.');

    // So does a visitor who has an age group and no passport, once the two sites have met.
    ({ context, page } = await device());
    await page.goto(MARS + '/map.html');
    await page.evaluate(async () => (await import('/passport-store.js')).keepAge('kids'));
    await page.goto(MARS + '/passport.html');
    await arrive(page, HOME + '/passport.html');
    assert.equal((await kept(context, HOME))['pip.age'], 'kids');
    await page.goto(MARS + '/map.html');
    await page.evaluate(async () => (await import('/goodbye.js')).openGoodbye(document.body, { played: [], stamps: [], gifts: [], still: true, signal: new AbortController().signal }));
    await page.getByRole('button', { name: 'Leave and forget me' }).click();
    await page.getByRole('button', { name: 'Yes, forget me' }).click();
    await arrive(page, HOME + '/passport.html');
    for (const site of [MARS, HOME]) { const all = await kept(context, site); assert.ok(!('pip.age' in all), site + JSON.stringify(Object.keys(all))); }
    await context.close();
    console.log('A visitor with an age group and no passport is forgotten on both sites too.');

    // The way to the family's home print, opened on Mars, ends in the house at home with everybody in it.
    ({ context, page } = await device());
    await page.goto(MARS + '/map.html');
    await pilot(page);
    await pilot(page, { name: [1, 2], animal: 8, age: 'kids' }, true);
    await page.reload();
    await page.locator('.vn-avatar').click();
    await page.getByRole('link', { name: 'Our home print' }).click();
    await page.locator('.hp-pilot').nth(1).waitFor();
    assert.ok(page.url().startsWith(HOME + '/passport.html'), page.url());
    const taken = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save our picture' }).click();
    assert.equal((await taken).suggestedFilename(), 'pip-home.png');
    await context.close();
    console.log('The home print opens from Mars and saves its picture at home.');

    // 6. A new passport made at home, by a teenager in Czech on a wide screen, is known on Mars. A reader without one keeps nothing.
    ({ context, page } = await device({ viewport: { width: 1280, height: 800 }, locale: 'cs-CZ' }));
    await page.goto(HOME + '/heroes.html');
    await page.locator('.vn-top').waitFor();
    await arrive(page, HOME + '/heroes.html');
    await page.waitForTimeout(800);
    assert.deepEqual(Object.keys(await kept(context, MARS)), []);
    assert.ok(!Object.keys(await kept(context, HOME)).some((key) => /passport|age|trip$/.test(key)));
    await picture(page, 'heroes-at-home');
    await page.evaluate(async () => { const core = await import('/makers/passport-core.js'), store = await import('/makers/passport-store.js');
      store.keepPassport(core.newPassport({ lang: 'cs', age: 'teens', name: [1, 2] }), await core.lockFor('1357')); store.keepAge('teens'); });
    await page.reload();
    await page.locator('.vn-brand').click();
    await page.waitForURL((url) => url.hostname === 'malign.io' && !url.pathname.includes('trip'));
    [mars] = await keptHere(page);
    assert.equal(mars?.passport.age, 'teens');
    assert.equal((await kept(context, MARS))['pip.age'], 'teens');
    console.log('A passport made at the new home is known on Mars; a visitor without one leaves nothing behind.');
    await context.close();
    for (const one of asked) assert.doesNotMatch(one, /(?:ask|box|go)-|water|pilots/, 'nothing of the trip reaches a server');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
    rmSync(temp, { recursive: true, force: true });
  }
}
run().catch((error) => { console.error(error); process.exit(1); });
