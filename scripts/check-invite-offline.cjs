// Optional browser QA. Run with node scripts/check-invite-offline.cjs.
// Install the real game shell, then keep the browser and the server disconnected.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { chromium } = require('playwright');

async function ticket(page, mode) {
  await page.locator('[data-invite-mode="' + mode + '"]').click();
  await page.locator('.iv-qr svg').waitFor();
  const field = page.locator('#invite-link');
  assert.ok(await field.evaluate(node => node.readOnly));
  const value = await field.inputValue();
  await page.locator('.iv-back').click();
  return value;
}

async function play(page, seed) {
  await page.locator('#invite-play').click();
  const dialog = page.locator('.pa-dialog[open]');
  const targets = [];
  for (let shot = 1; shot <= 5; shot++) {
    await dialog.locator('.comet-count [aria-current=step]').filter({ hasText: String(shot) }).waitFor();
    targets.push(await dialog.locator('.comet-field').innerText());
    await dialog.getByRole('button', { name: 'Launch', exact: true }).click();
  }
  const { simulate } = await import('../public/arcade-comet.js');
  // The starting controls are 70 power, straight ahead. Check the actual board
  // against the invitation as well as against the other player's five targets.
  const expected = simulate(seed, Array(5).fill(70 * 201 + 100), false);
  assert.equal(await dialog.locator('.pa-result .pa-total').innerText(), String(expected.score));
  assert.doesNotMatch(await dialog.innerText(), /Save privately|Share score|Leaderboard|Personal best/);
  await dialog.locator('.pa-bar').getByRole('button', { name: 'Close' }).click();
  await dialog.waitFor({ state: 'detached' });
  return targets;
}

async function check(context, origin, disconnect) {
  const { readInvitation, publicLink, offlineCode } = await import('../public/invite-code.js');
  const page = await context.newPage();
  await page.goto(origin + '/#invite');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  disconnect();
  await context.setOffline(true);
  assert.ok((await page.reload()).fromServiceWorker());
  await page.locator('html.device-offline').waitFor({ state: 'attached' });
  const games = page.locator('#invite-game');
  await games.selectOption('life');
  await page.locator('.iv-art .scene-badge svg path').waitFor();
  await games.selectOption('comet');
  const link = await ticket(page, 'public');
  const { kind, board } = readInvitation(link);
  assert.equal(kind, 'public');
  assert.equal(board.game, 'comet');
  assert.equal(link, publicLink(board));
  const code = await ticket(page, 'offline');
  assert.equal(code, offlineCode(board));
  // The static print sheet must work from the same closed cache as the game.
  await page.locator('[data-invite-mode="offline"]').click();
  const printLink = page.locator('a[href="/invite-cards.html"]');
  await printLink.waitFor();
  const sheet = await context.newPage();
  assert.ok((await sheet.goto(origin + await printLink.getAttribute('href'))).fromServiceWorker());
  assert.equal(await sheet.locator('script').count(), 0);
  assert.equal(await sheet.locator('article .qr svg').count(), 6);
  assert.equal(await sheet.evaluate(() => document.styleSheets[0]?.cssRules.length > 0), true);
  const codes = await sheet.locator('article code').allTextContents();
  assert.deepEqual(codes.map(code => readInvitation(code).board.game), ['falling', 'beat', 'mail', 'comet', 'seed', 'pip']);
  await sheet.close();
  await page.locator('.iv-back').click();

  // A fresh tab uses only the fragment of the generated URL. Never follow
  // the production hostname or an arbitrary address pasted as a code.
  async function open(url) {
    const tab = await context.newPage();
    await tab.setViewportSize({ width: 1240, height: 860 });
    const response = await tab.goto(origin + '/' + new URL(url).hash);
    assert.ok(response.fromServiceWorker());
    await tab.locator('#invite-play').waitFor();
    assert.equal(new URL(tab.url()).hash, '#invite');
    return tab;
  }
  const recipient = await open(link);
  const targets = await play(recipient, board.seed);
  await recipient.close();
  await page.locator('#invite-join').click();
  const input = page.locator('#invite-input');
  await input.fill('https://invalid.example/' + new URL(link).hash);
  await page.locator('#invite-open').click();
  assert.equal(await input.getAttribute('aria-invalid'), 'true');
  assert.equal(await page.locator('#invite-play').count(), 0);
  assert.equal(page.url(), origin + '/#invite');
  await input.fill(code.toLowerCase());
  await input.press('Enter');
  assert.deepEqual(await play(page, board.seed), targets);
  console.log('Offline public link and typed code played the same five targets. Foreign URL rejected.');

  await page.getByRole('button', { name: 'Share Pip', exact: true }).click();
  assert.equal(await games.inputValue(), 'pip');
  const pip = await open(await ticket(page, 'public'));
  await pip.locator('#invite-play').click();
  const { PIP_FAQ } = await import('../public/pip-chat.js');
  for (const { question, answer } of PIP_FAQ) {
    await pip.locator('#view').getByRole('button', { name: question, exact: true }).click();
    assert.equal(await pip.locator('.iv-speech').innerText(), answer);
  }
  await pip.close();

  await games.selectOption('life');
  const practice = await ticket(page, 'public');
  for (const age of [10, 16, 25]) {
    const tab = await open(practice);
    await tab.locator('#invite-play').click();
    const year = tab.locator('#year');
    await year.waitFor();
    assert.equal(await tab.locator('.practice-board').count(), 0);
    await year.fill(String(new Date().getFullYear() - age));
    await tab.locator('.arrow.next').click();
    if (age < 18) {
      await tab.locator('.view-pip').waitFor();
      await tab.evaluate(hash => { location.hash = hash; }, new URL(link).hash);
      await tab.waitForURL(origin + '/#pip');
      assert.equal(await tab.locator('#invite-play, #invite-game, .practice-board, #nav a').count(), 0);
    } else {
      await tab.locator('.practice-board').waitFor();
      assert.equal(await tab.locator('.practice-cell').count(), 64);
    }
    await tab.close();
  }
  console.log('Share Pip, prepared answers and age-gated practice passed offline.');
}

async function main() {
  const { createServer } = await import('../server/server.js');
  const app = createServer({ dbPath: ':memory:', pipWriter: null, pipChat: null });
  const errors = [];
  let disconnected = false;
  const [serve] = app.listeners('request');
  app.removeListener('request', serve);
  app.on('request', (req, res) => {
    if (disconnected) return req.socket.destroy();
    return serve(req, res);
  });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP localhost 127.0.0.1, MAP * ~NOTFOUND'],
  });
  try {
    await new Promise((resolve, reject) => app.once('error', reject).listen(0, '127.0.0.1', resolve));
    const origin = 'http://localhost:' + app.address().port;
    const context = await browser.newContext({
      locale: 'en', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
    });
    context.setDefaultTimeout(10000);
    context.on('page', tab => tab.on('pageerror', () => errors.push('Browser error')));
    context.on('request', request => {
      const url = new URL(request.url());
      if (url.origin !== origin) errors.push('Unexpected off-site request');
      if (url.pathname.startsWith('/api/') && url.pathname !== '/api/config') errors.push('Unexpected game API request');
      if (request.method() !== 'GET') errors.push('Unexpected write');
    });
    await check(context, origin, () => { disconnected = true; });
    await context.close();
    assert.deepEqual(errors, []);
    console.log('No external traffic, invite requests or writes.');
  } finally { await browser.close(); app.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
