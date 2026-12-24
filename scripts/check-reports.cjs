// Optional browser check of the reports in the back office: three people report a world, the owner removes it with a
// reason, shows it again, and keeps his place after an answer that was lost.
// The game's own server runs on loopback with databases in memory and a wallet made for the run. Nothing leaves the machine.
//   node scripts/check-reports.cjs [folder for pictures]
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const path = require('node:path');
const { chromium } = require('playwright');
const tellYear = require('./tell-year.cjs');
const pictures = process.argv[2];

async function run() {
  const { createServer } = await import('../server/server.js');
  const { createOffice } = await import('../server/office.js');
  const { createSqliteStore } = await import('../server/storage/sqlite.js');
  const { publicKeyFor, addressOf, personalHash, signHash } = await import('../server/eth.js');
  const key = randomBytes(32), address = addressOf(publicKeyFor(key));
  const store = createSqliteStore({ dbPath: ':memory:' });
  const server = createServer({ store, pipWriter: null, pipChat: null, nicknames: undefined, trustProxy: true,
    officeDomain: 'gameoflife.digital', owners: [address], office: createOffice({ dbPath: ':memory:' }) });
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  /** @type {string[]} */
  const errors = [];
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(null)));
    const origin = 'http://127.0.0.1:' + server.address().port;
    /** @param {string} where @param {object} body @param {string} [ip] whose report it is */
    const post = async (where, body, ip) => (await fetch(origin + '/api' + where, { method: 'POST', headers: ip ? { 'x-forwarded-for': ip } : {}, body: JSON.stringify(body) })).json();
    const glider = '01000000' + '00100000' + '11100000' + '0'.repeat(40);
    const drawing = Array.from({ length: 256 }, (_, i) => ((i % 16) * (Math.floor(i / 16) + 1)) % 5 === 1 ? '1' : '0').join('');
    for (const [name, viewport, theme] of [['reports-phone', { width: 390, height: 844 }, 'dark'], ['reports-small', { width: 320, height: 640 }, 'light'], ['reports-computer', { width: 1280, height: 860 }, 'dark']]) {
      const world = await post('/mosaics', { small: glider, big: drawing, guess: 'lives', tag: 'a'.repeat(16) });
for (const ip of ['203.0.113.1', '203.0.113.2', '203.0.113.3']) await post('/reports', { kind: 'world', id: world.id, reason: 'hateful', note: 'It spells a bad word.', goodFaith: true }, ip);
      const status = async () => (await fetch(origin + '/api/mosaics/' + world.id)).status;
      assert.equal(await status(), 451, 'three people hide it');

      const context = await browser.newContext({ viewport, colorScheme: theme, locale: 'en-GB', serviceWorkers: 'block', reducedMotion: 'reduce', deviceScaleFactor: 2 });
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.exposeFunction('testSign', (hex) => '0x' + signHash(personalHash(Buffer.from(hex.slice(2), 'hex').toString('utf8')), key).toString('hex'));
      await page.addInitScript((account) => { window.ethereum = { request: async ({ method, params }) => method === 'eth_requestAccounts' ? [account] : window.testSign(params[0]) }; }, address);
      await page.goto(origin + '/office.html');
      await tellYear(page);
      await page.locator('#metamask').click();
      const card = page.locator('#reports .review-card').filter({ hasText: world.id }), focused = () => page.evaluate(() => document.activeElement?.id || document.activeElement?.textContent);
      await card.waitFor();
      assert.match(await card.innerText(), /Hidden until you decide[^]*3 people/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing is wider than the screen');
      if (pictures) await page.locator('#reports').screenshot({ path: path.join(pictures, name + '.png') });

      const remove = card.getByRole('button', { name: 'Remove: World ' + world.id });
      await remove.click();
      assert.equal(await status(), 451);
      assert.match(await card.locator('[role=alert]').innerText(), /Write a reason/);
      await page.keyboard.type('Hateful words drawn in cells.'); // the keyboard is already in the reason
      await page.route('**/api/office/reports', (route) => route.abort(), { times: 1 });
      await remove.click();
      await page.getByRole('button', { name: 'Reload the reports' }).click();
      await card.locator('textarea').fill('Hateful words drawn in cells.');
      await remove.click();
      await page.locator('#reports-status').getByText('removed').waitFor();
      assert.equal(await focused(), 'reports-waiting');
      await page.locator('#reports summary').click();
      assert.match(await card.innerText(), /Hateful words drawn in cells/);
      await card.getByRole('button', { name: 'Show again: World ' + world.id }).click();
      await page.locator('#reports-status').getByText('kept').waitFor();
      assert.equal(await status(), 200, 'shown to everyone again');
      await context.close();
    }
    assert.deepEqual(errors, []);
    console.log('Reports: hidden by three people, seen, removed with a reason, and shown again. Passed.');
  } finally { await browser.close(); await new Promise((resolve) => server.close(() => resolve(null))); }
}
run().catch((error) => { console.error(error); process.exitCode = 1; });
