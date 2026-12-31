// Optional browser check of Pip on the home screen and of the speakers' page, about fifteen seconds. Needs Playwright and Chromium.
// Usage: node scripts/check-install.cjs [folder for pictures]
// A local server stands in for the sites, with their content rules; Chromium itself says whether it would install each app.
const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const http = require('node:http');
const { extname, join } = require('node:path');
const { chromium } = require('playwright');

const root = join(__dirname, '..'), pictures = process.argv[2];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const policy = readFileSync(join(root, 'deploy/vps-setup.sh'), 'utf8').match(/header @page Content-Security-Policy "([^"]+)"/)[1];
/** One site: its folder, and the addresses that stand for another file. */
const site = (folder, names) => new Promise((done) => {
  const server = http.createServer((req, res) => {
    let path = new URL(req.url, 'http://localhost').pathname;
    path = names[path] ?? path.replace(/^\/(?:garden|makers)\//, '/');
    const own = join(root, folder, path), file = existsSync(own) ? own : join(root, 'public', path), found = existsSync(file) && extname(file);
    res.writeHead(found ? 200 : 404, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'content-security-policy': policy, 'x-content-type-options': 'nosniff' });
    res.end(found ? readFileSync(file) : '');
  });
  server.listen(0, '127.0.0.1', () => done({ server, at: `http://localhost:${server.address().port}` }));
});

(async () => {
  const io = await site('crossroads', { '/': '/index.html' }), tech = await site('playground', { '/': '/teens.html', '/garden/': '/kids.html' });
  const home = `http://malign.me:${new URL(io.at).port}`, errors = []; // the passport's own address, on this computer
  const browser = await chromium.launch({ args: ['--no-proxy-server', '--host-resolver-rules=MAP malign.me 127.0.0.1', `--unsafely-treat-insecure-origin-as-secure=${home}`] });
  const visit = async (address, options = {}) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce', deviceScaleFactor: 2, ...options });
    context.setDefaultTimeout(8000);
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(`${address}: ${error.message}`));
    page.on('console', (line) => { if (/Content.Security|Refused/i.test(line.text())) errors.push(`${address}: ${line.text()}`); });
    await page.goto(address);
    return { context, page };
  };
  const picture = async (page, name) => { if (pictures) await page.screenshot({ path: join(pictures, name + '.png') }); };
  const menu = async (page) => { await page.locator('.vn-stopbar .vn-more:visible').first().click(); await page.locator('.vn-install').scrollIntoViewIfNeeded(); };

  for (const [app, address] of [['mars', io.at + '/'], ['garden', tech.at + '/garden/'], ['workshop', tech.at + '/'], ['passport', home + '/makers/passport.html']]) {
    // A search engine's reader is not sent to malign.io to look for a passport, and malign.io is not here.
    const { context, page } = await visit(address, app === 'passport' ? { userAgent: 'Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile preview' } : {});
    await page.locator('link[rel=manifest]').waitFor({ state: 'attached' });
    const chrome = await context.newCDPSession(page), { url, data, errors: wrong } = await chrome.send('Page.getAppManifest');
    assert.ok(url.endsWith(`${app}.webmanifest`), url);
    assert.ok(data, `${app}: the browser read the manifest`);
    assert.deepEqual(wrong, [], app);
    const { installabilityErrors } = await chrome.send('Page.getInstallabilityErrors');
    assert.deepEqual(installabilityErrors.filter(({ errorId }) => errorId !== 'in-incognito'), [], `${app} can be installed`);
    // The browser's own offer does not come in a test, so this event stands in for it.
    await page.evaluate(() => { const offer = new Event('beforeinstallprompt', { cancelable: true }); Object.assign(offer, { prompt: () => { window.asked = true; }, userChoice: Promise.resolve({ outcome: 'accepted' }) }); dispatchEvent(offer); window.held = offer.defaultPrevented; });
    assert.equal(await page.evaluate(() => window.held), true, 'no banner of the browser');
    await menu(page);
    await picture(page, `menu-${app}`);
    // The keyboard's outline sits inside the button, where no stepped shape can cut it away.
    await page.keyboard.press('Tab');
    await page.locator('.vn-install button').focus();
    assert.ok(await page.locator('.vn-install button').evaluate((button) => parseFloat(getComputedStyle(button).outlineOffset) < 0), `${app}: the keyboard's outline can be seen`);
    await page.getByRole('button', { name: 'Put Pip on the home screen' }).click();
    assert.equal(await page.evaluate(() => window.asked), true);
    assert.equal(await page.locator('.vn-install').isHidden(), true, 'asked once');
    await context.close();
  }

  const phone = await visit(io.at + '/', { locale: 'de-DE', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' });
  await phone.page.getByText('Zum Home-Bildschirm').waitFor({ state: 'attached' });
  await menu(phone.page);
  await picture(phone.page, 'menu-iphone-german');
  await phone.context.close();

  const { context, page } = await visit(io.at + '/check-words.html', { permissions: ['clipboard-read', 'clipboard-write'] });
  await page.selectOption('#language', 'cs');
  await page.locator('#sentences li').nth(1).locator('button').click();
  await page.locator('#better-2').fill('Lepší věta');
  await picture(page, 'speakers-page');
  await page.locator('#copy').click();
  const notes = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(notes, /^Pip’s words in Čeština \(cs\)\. Round .+\n\n2\. .+\n {3}Now: .+\n {3}Better: Lepší věta$/);
  await page.selectOption('#part', '1');
  assert.equal(await page.locator('#sentences li.odd').count(), 0);
  await page.selectOption('#part', '0');
  assert.equal(await page.locator('#better-2').inputValue(), 'Lepší věta', 'a note stays while the page is open');
  await page.setViewportSize({ width: 320, height: 640 });
  await page.selectOption('#language', 'ar');
  await page.locator('#sentences b[lang=ar]').first().waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 320);
  assert.equal(await page.locator('#notes').isHidden(), true, 'every language has its own notes');
  // A language that does not load leaves no parts to choose, so nobody marks another language's words under its name.
  await page.route('**/check-words-de.js', (route) => route.abort());
  await page.selectOption('#language', 'de');
  await page.getByText('This language did not load.').waitFor();
  assert.equal(await page.locator('#part').isDisabled(), true);
  assert.equal(await page.locator('#sentences li').count(), 0);
  await page.selectOption('#language', 'cs');
  await page.locator('#sentences b[lang=cs]').first().waitFor();
  assert.equal(await page.locator('#part').isDisabled(), false);
  await context.close();
  assert.deepEqual(errors, []);
  await browser.close();
  io.server.close(); tech.server.close();
  console.log('Pip can go on the home screen from Mars, the passport, the garden and the workshop, and the speakers’ page works.');
})().catch((error) => { console.error(error); process.exit(1); });
