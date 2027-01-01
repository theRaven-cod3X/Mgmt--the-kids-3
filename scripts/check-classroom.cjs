// The classroom kit, tried for real: the page, what the printer gets, and a second visit without internet.
// Run: node scripts/check-classroom.cjs [folder for pictures and PDF files]
// It needs Playwright with Chromium. Nothing goes to the network: malign.io is a small server on this computer.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const https = require('node:https'), { execFileSync } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');

const root = path.join(__dirname, '..', 'crossroads'), out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'pip-class-'));
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', avif: 'image/avif', jpg: 'image/jpeg' };
const pagesIn = (/** @type {Buffer} */ pdf) => (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length;

(async () => {
  let up = true, old = false, broken = false;
  const keys = fs.mkdtempSync(path.join(os.tmpdir(), 'pip-keys-')); // a worker needs https: a certificate for this run alone
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=malign.io', '-keyout', path.join(keys, 'key'), '-out', path.join(keys, 'cert')], { stdio: 'ignore' });
  const server = https.createServer({ key: fs.readFileSync(path.join(keys, 'key')), cert: fs.readFileSync(path.join(keys, 'cert')) }, (ask, answer) => {
    if (!up) { ask.socket.destroy(); return; }
    const name = new URL(ask.url || '/', 'http://x').pathname, file = path.join(root, name.endsWith('/') ? name + 'index.html' : name);
    if (!fs.existsSync(file)) { answer.writeHead(404).end(); return; }
    if (broken && name === '/classroom.css') { answer.writeHead(503).end(); return; }
    const head = { 'Content-Type': TYPES[path.extname(file).slice(1)] || 'text/plain' };
    // the worker of a visitor who came before there was a kit
    if (old && name === '/sw.js') { answer.writeHead(200, head).end(fs.readFileSync(file, 'utf8').replace(/const VERSION = '[^']*'/, "const VERSION = 'before'").replace("'classroom.html',", '')); return; }
    answer.writeHead(200, head).end(fs.readFileSync(file));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', () => done(null)));
  const site = 'https://malign.io';
  const browser = await chromium.launch({ env: { ...process.env, NO_PROXY: 'malign.io', no_proxy: 'malign.io' }, args: [`--host-resolver-rules=MAP malign.io:443 127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}, MAP * ~NOTFOUND`, '--ignore-certificate-errors', '--no-proxy-server'] });
  const visit = async (/** @type {object} */ options) => {
    const context = await browser.newContext({ ignoreHTTPSErrors: true, locale: 'en-GB', reducedMotion: 'reduce', ...options }), page = await context.newPage(), errors = [];
    page.setDefaultTimeout(6000);
    page.on('pageerror', (error) => { if (!/Transition/.test(error.message)) errors.push(error.message); });
    await context.addInitScript(() => { globalThis.printed = 0; globalThis.print = () => { globalThis.printed++; }; });
    await page.goto(site + '/classroom.html');
    await page.locator('#cl-all').waitFor();
    return { context, page, errors };
  };
  for (const [name, width, height] of /** @type {[string, number, number][]} */ ([['phone', 390, 844], ['small', 320, 568], ['computer', 1280, 800]])) {
    const { context, page, errors } = await visit({ viewport: { width, height } });
    for (let i = 1; i < 6; i++) await page.locator('.cl-lesson summary').nth(i).click(); // the first one is open
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: nothing sticks out`);
    assert.equal(await page.locator('.cl-grids svg').count(), 4 + 6 + 6 + 7);
    await page.locator('.cl-start').scrollIntoViewIfNeeded();
    if (process.argv[2]) await page.screenshot({ path: path.join(out, `classroom-${name}.png`), fullPage: name === 'phone' });
    assert.deepEqual(errors, []);
    await context.close();
  }
  { // what comes out of the printer: a cover, five lessons with a sheet each, and the answers
    const { context, page } = await visit({ viewport: { width: 1280, height: 800 } });
    const print = async (/** @type {string} */ name) => {
      await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
      const pdf = await page.pdf({ preferCSSPageSize: true, path: path.join(out, name) });
      await page.evaluate(() => dispatchEvent(new Event('afterprint')));
      return pagesIn(pdf);
    };
    await page.getByRole('button', { name: 'Print the whole kit' }).click();
    assert.equal(await page.evaluate(() => globalThis.printed), 1);
    assert.equal(await print('pip-in-the-classroom.pdf'), 1 + 5 * 2 + 1);
    assert.equal(await page.locator('.cl-lesson[open]').count(), 1, 'the page is as it was');
    await page.locator('#lesson-3 summary').click();
    await page.locator('#lesson-3 .cl-print').click();
    assert.equal(await print('lesson-3.pdf'), 2);
    assert.equal(await page.locator('.cl-away').count(), 0);
    await context.close();
  }
  { // kept on the device, then the internet is gone
    const { context, page } = await visit({ viewport: { width: 390, height: 844 } });
    assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0, 'no copy before the tap');
    await page.getByRole('button', { name: 'Keep it on this device' }).click();
    await page.getByText('Done. This page now opens on this device without internet.').waitFor();
    up = false;
    server.closeAllConnections();
    await page.goto(site + '/classroom.html');
    await page.locator('.cl-grids svg').first().waitFor();
    assert.equal(await page.locator('h1').innerText(), 'Pip in the classroom');
    await page.goto(site + '/game-night.html');
    await page.getByRole('heading', { name: 'How many of you are playing?' }).waitFor();
    await context.close();
  }
  { // an older copy on the device: nothing is promised until today's has arrived whole
    up = true;
    old = true;
    const { context, page } = await visit({ viewport: { width: 390, height: 844 }, locale: 'de' });
    const keep = page.locator('#cl-keep'), says = page.locator('#cl-said');
    const tap = async () => { await keep.click(); await page.waitForFunction(() => !/** @type {HTMLButtonElement} */ (document.getElementById('cl-keep')).disabled); await page.waitForTimeout(150); return says.innerText(); };
    const kept = () => page.evaluate(async () => [!!await caches.match('/classroom.html'), !!await caches.match('/words-de.js')]);
    const no = /^Dieser Browser/, done = /^Fertig/;
    assert.match(await tap(), no, 'the older copy has no kit');
    old = false;
    broken = true;
    assert.match(await tap(), no, 'half a copy is no copy');
    broken = false;
    assert.match(await tap(), done);
    assert.deepEqual(await kept(), [true, true], 'the page and its language');
    await context.close();
  }
  await browser.close();
  server.close();
  fs.rmSync(keys, { recursive: true });
  console.log('The classroom kit: the page, 12 printed pages, one lesson and the copy without internet are fine.');
})().catch((error) => { console.error(error); process.exit(1); });
