// Optional Playwright smoke check for the free DAO book. Reads only the game's public files.
// Run from a checkout with Playwright available. No account, wallet or connected service.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const tellYear = require('./tell-year.cjs');
const root = path.resolve(__dirname, '../public');
const { createServer } = require('node:http');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'dao/editions.json'), 'utf8'));
const alias = '/dao/the-dao-book.pdf';
const [latest] = manifest.editions;

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ||
    (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined) });
  const errors = [], release = Promise.withResolvers();
  let requests = 0;
  // A browser download can bypass a page route. Only serve the public PDFs on loopback.
  const allowed = new Set([alias, ...manifest.editions.map(e => '/dao/' + e.file)]);
  const server = createServer((req, res) => {
    if (req.method !== 'GET' || !allowed.has(req.url)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': 'application/pdf', 'Cache-Control': 'no-store' });
    fs.createReadStream(path.join(root, req.url)).pipe(res);
  });
  try {
    await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
    const origin = 'http://127.0.0.1:' + server.address().port;
    const page = await browser.newPage({ viewport: { width: 320, height: 568 }, locale: 'en-GB',
      serviceWorkers: 'block', reducedMotion: 'reduce', acceptDownloads: true });
    page.setDefaultTimeout(10000);
    page.on('pageerror', e => errors.push(e.name));
    await page.route('**/*', route => {
      const request = route.request(), url = new URL(request.url());
      if (url.origin !== origin || request.method() !== 'GET' || url.pathname.startsWith('/api/')) {
        errors.push('Unexpected request');
        return route.abort();
      }
      if (allowed.has(url.pathname)) return route.continue();
      if (url.pathname === '/dao/editions.json') {
        requests++;
        // A non-OK response with a plausible body, then a list missing the named edition.
        if (requests === 1) return route.fulfill({ status: 503, json: manifest });
        if (requests === 2) return route.fulfill({ json: { ...manifest, editions: manifest.editions.slice(1) } });
        return release.promise.then(() => route.fulfill({ json: manifest }));
      }
      const file = path.resolve(root, '.' + url.pathname);
      if (file.startsWith(root + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({ path: file });
      return route.fulfill({ status: 404 });
    });
    const card = page.locator('#dao'), first = card.locator('.dao-pdf a[download]');
    const open = card.getByRole('link', { name: 'Open PDF', exact: true });
    const retry = card.getByRole('button', { name: 'Reload editions' });
    const archive = card.locator('details:not(.reviews) > summary');
    const focused = el => el.evaluate(node => node === document.activeElement);
    const file = el => el.evaluate(node => new URL(node.href).pathname);
    const checkDownload = async (control, name) => {
      const [download] = await Promise.all([page.waitForEvent('download'), control.press('Enter')]);
      assert.equal(download.suggestedFilename(), name);
      assert(fs.readFileSync(await download.path()).equals(fs.readFileSync(path.join(root, 'dao', name))));
      await download.delete();
    };
    await page.goto(origin + '/books.html?lang=en&slow=1#dao');
    await page.locator('#age-door').waitFor();
    assert.equal(await retry.isVisible(), false, 'the birth-year question comes first');
    await tellYear(page);
    await retry.waitFor();
    assert.equal(await file(first), alias);
    assert.equal(await file(open), alias);
    assert.equal(await archive.isVisible(), false);
    await page.keyboard.press('Tab');
    assert(await focused(first));
    await checkDownload(first, 'the-dao-book.pdf');
    await page.keyboard.press('Tab');
    assert(await focused(open));
    await page.keyboard.press('Tab');
    assert(await focused(retry));
    await retry.press('Enter');
    await page.waitForSelector('#dao-book-status.bad');
    assert.equal(await file(first), alias);
    assert(await focused(retry));
    await retry.press('Enter');
    await retry.press('Enter');
    assert.equal(await retry.getAttribute('aria-disabled'), 'true');
    assert.equal(await file(first), alias);
    release.resolve();
    await archive.waitFor();
    assert(await focused(archive));
    assert.equal(requests, 3);
    assert.equal(await file(first), '/dao/' + latest.file);
    assert.equal(await file(open), '/dao/' + latest.file);
    assert.equal(await card.locator('time:visible').getAttribute('datetime'), latest.date);
    await checkDownload(first, latest.file);
    await archive.press('Enter');
    const history = card.locator('.editions a');
    assert.deepEqual(await history.evaluateAll(links => links.map(a => a.download)), manifest.editions.map(e => e.file));
    await checkDownload(history.last(), manifest.editions.at(-1).file);
    assert.equal(await page.locator('#nft-get').isVisible(), false);
    assert.equal(await page.locator('#read-pass').inputValue(), '');
    assert.equal(await page.evaluate(() => document.getElementById('books').scrollWidth <= document.getElementById('books').clientWidth), true);
    assert.deepEqual(errors, []);
    console.log('The free PDF, retry, fallback, current download and historical downloads passed.');
  } finally { release.resolve(); await browser.close(); server.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
