// Optional QA with Playwright and Chromium: node scripts/check-pip-match.cjs [FOLDER FOR PICTURES]
// Plays a whole match against Pip at four sizes and in German: the small board alone, Pip's answer on the bigger one, the
// room he needs, the three answers, the points on both sides, and the match in the gallery. Nothing leaves the page.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { join, resolve, sep } = require('node:path');
const { chromium } = require('playwright');

const origin = 'https://match.example.invalid', assets = resolve(__dirname, '../public');

async function check(browser, width, height, language = 'en') {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', locale: language, serviceWorkers: 'block', hasTouch: width < 600, isMobile: width < 600 });
  const errors = [];
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url()), file = resolve(assets, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
    if (url.origin === origin && url.pathname === '/seed') return route.fulfill({ contentType: 'text/html', body: '<title>Fixture</title>' });
    if (url.origin === origin && url.pathname.startsWith('/api/') && route.request().method() === 'GET') return route.fulfill({ status: 503, json: {} });
    if (url.origin === origin && file.startsWith(assets + sep) && existsSync(file)) return route.fulfill({ path: file });
    errors.push('Unexpected request ' + route.request().method() + ' ' + url.href);
    return route.abort();
  });
  const page = await context.newPage(), view = page.locator('#view');
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(8000);
  const picture = async (name) => {
    assert.ok(await view.evaluate((v) => v.scrollWidth <= v.clientWidth + 1), `${name} is too wide at ${width} x ${height}`);
    if (process.argv[2]) await page.screenshot({ path: join(process.argv[2], `match-${name}-${language}-${width}x${height}.png`) });
  };
  await page.goto(origin + '/seed');
  await page.evaluate(async (lang) => {
    const { store } = await import('./store.js'), { makePin } = await import('./security.js');
    store.setLanguage(lang); store.markCreditsSeen(); localStorage.setItem('gol.toured', '1'); localStorage.setItem('gol.introduced', '["games","gallery","leaderboard","friends","stations"]');
    const me = store.create('AmberFern', 'ok', 'human', '25-44');
    Object.assign(me, { pin: await makePin('4826'), team: 'blue', walletSkipped: true, valueAsked: true, humanCheck: { verdict: 'unchecked', proof: null, at: new Date().toISOString() } });
    store.save();
  }, language);
  await page.goto(origin + '/');
  await view.locator('h1').first().waitFor();
  const words = await page.evaluate(async () => { const { t } = await import('./i18n.js'); return Object.fromEntries(['Choose player', 'Other ways to play', 'Clear', 'Far fewer', 'About as many', 'Clearly more'].map((k) => [k, t(k)])); });
  await view.getByRole('button', { name: words['Choose player'] }).first().click();
  await view.locator('.faces .pick').first().click();
  await page.locator('#unlock-pin').fill('4826');
  await page.locator('.sw-menu-key').first().click();
  await page.getByRole('button', { name: words['Other ways to play'] }).first().click();
  await view.locator('.picks').waitFor();
  await page.locator('#hud .arrow.next').click();
  // The small board: too many squares are refused in words, and a drawing runs alone.
  await view.locator('.board.s8').waitFor();
  await page.evaluate(() => { for (const c of [...document.querySelectorAll('.board.s8 .cell')].slice(0, 40)) c.click(); });
  await page.locator('#hud .playpad').click();
  assert.match(await view.locator('.hint.dead').textContent(), /32/);
  await picture('room');
  await view.getByRole('button', { name: words.Clear }).click();
  await page.evaluate(() => { for (const i of [10, 11, 17, 18, 26]) document.querySelectorAll('.board.s8 .cell')[i].click(); });
  await page.locator('#hud .playpad').click();
  await view.locator('p.hint').waitFor();
  assert.equal(await view.locator('.board.s8 .c4').count(), 0, 'Pip does not draw on the small board');
  await picture('small');
  await page.locator('#hud .arrow.next').click();
  await view.locator('.board.s16').waitFor();
  await page.evaluate(() => { for (const i of [85, 86, 100, 101, 117, 90, 91, 92]) document.querySelectorAll('.board.s16 .cell')[i].click(); });
  await page.locator('#hud .playpad').click();
  await view.locator('p.hint').waitFor();
  assert.equal(await view.locator('.board.s16 .cell.c4').count(), 13, 'as many squares as the player drew on both boards');
  await picture('answer');
  await page.locator('#hud .arrow.next').click();
  const choices = view.locator('.forecast-choice');
  assert.deepEqual(await choices.allTextContents(), [words['Far fewer'], words['About as many'], words['Clearly more']]);
  await choices.nth(2).click();
  assert.equal(await choices.nth(2).getAttribute('aria-pressed'), 'true');
  await picture('prophecy');
  await page.locator('#hud .forecast-play').click();
  await view.locator('.match-sides.living').waitFor();
  await page.locator('#hud .arrow.next').click();
  await view.locator('.match-points').waitFor();
  await picture('result');
  const rows = await view.locator('.match-points tbody tr').evaluateAll((all) => all.map((tr) => [...tr.querySelectorAll('td')].map((td) => Number(td.textContent))));
  const sum = (k) => rows.reduce((n, row) => n + row[k], 0), line = (await view.locator('.scoreline').textContent()).match(/\d+/g).map(Number);
  assert.deepEqual(line, [sum(0), sum(1)], 'the table adds up to the score');
  await page.evaluate(() => { location.hash = '#gallery'; });
  await view.locator('.tile-open').first().click();
  await view.locator('.stats', { hasText: words['Clearly more'] }).first().waitFor();
  await picture('gallery');
  assert.deepEqual(errors, []);
  await context.close();
}

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  try {
    await Promise.all([[1280, 800], [390, 844], [320, 640], [568, 320], [390, 844, 'de']].map(([w, h, l]) => check(browser, w, h, l)));
    console.log('A match against Pip works at four sizes and in German.');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
