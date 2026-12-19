// Optional local QA with Playwright and Chromium. Run with node scripts/check-zodiac.cjs.
// Both viewports use fresh, offline browser contexts and generated local players.
const assert = require('node:assert/strict');
const { randomInt } = require('node:crypto');
const { existsSync } = require('node:fs');
const { delimiter, join, resolve, sep } = require('node:path');
const { chromium } = require('playwright');

const origin = 'https://zodiac.example.invalid';
const assets = resolve(__dirname, '../public');
const dragon = { animal: 4, sign: 10 };

async function seed(page, players) {
  await page.goto(origin + '/seed');
  await page.evaluate(async players => {
    const { store } = await import('./store.js'), { makePin } = await import('./security.js');
    store.setLanguage('en'); store.markCreditsSeen(); localStorage.setItem('gol.toured', '1');
    for (const { name, pin } of players) {
      const owner = store.create(name, 'ok', 'human', '25-44');
      Object.assign(owner, {
        pin: await makePin(pin), team: 'green', valueAsked: true, walletSkipped: true, profileTypes: ['anonymous'],
        humanCheck: { verdict: 'unchecked', proof: null, at: new Date().toISOString() },
      });
    }
    store.save(); store.signOut();
  }, players);
  await page.goto(origin + '/#games');
  await page.locator('.view-games').waitFor();
}

// Compare all device storage except the single allowed preference. Keep PIN hashes in the page.
const snapshot = page => page.evaluate(async () => {
  const local = { ...localStorage };
  const profiles = JSON.parse(local['gol.profiles']);
  const badges = profiles.map(p => p.zodiac ?? null);
  for (const profile of profiles) delete profile.zodiac;
  local['gol.profiles'] = JSON.stringify(profiles);
  const state = JSON.stringify([Object.entries(local).sort(), Object.entries(sessionStorage).sort()]);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(state));
  return { badges, digest: Array.from(new Uint8Array(digest)) };
});

async function unlock(page, player, switching = false) {
  const action = switching ? 'Switch player' : 'Choose player';
  await page.locator('#view').getByRole('button', { name: action, exact: true }).click();
  await page.locator('.faces .pick').filter({ hasText: player.name }).click();
  const pin = page.locator('#unlock-pin');
  await pin.waitFor();
  assert.equal(await page.locator('.z-mark').count(), 0, 'a PIN is required before showing a saved badge');
  await pin.fill(player.pin);
  await page.locator('.view-play .picks.wide').waitFor();
}

async function beep(page) {
  const mark = page.locator('.view-play .round-head .z-mark');
  const next = page.locator('#hud .arrow.next.ready');
  await page.locator('.picks.wide .pick').filter({ hasText: 'Beep' }).click();
  await next.click();
  for (const size of [8, 16]) {
    const cells = page.locator(`.board.s${size} button.cell`);
    await cells.first().waitFor();
    await mark.waitFor();
    for (const index of [0, 1]) await cells.nth(index).press('Space');
    await page.locator('#hud .playpad').click();
    await next.click();
  }
  await page.locator('.forecast-choice').last().click();
  await page.locator('#hud .forecast-play').click();
  await page.locator('.round-outcome').waitFor();
  await mark.waitFor();
}

async function scenarios(page, first, second) {
  const card = page.locator('.view-games .z-card'), dialog = page.locator('dialog.z-game[open]');
  const year = dialog.locator('input.z-year'), month = dialog.locator('select.z-month'), day = dialog.locator('select.z-day');
  const next = dialog.locator('button.z-find'), wear = dialog.locator('button.z-wear');
  const close = dialog.locator('button.z-close'), life = page.locator('.scene-card[data-game=life]');
  const brand = page.locator('a.brand'), mark = page.locator('.round-head .z-mark');
  const shelf = async () => {
    await page.locator('.gear').click();
    await page.locator('#nav a[href="#games"]').click();
    await card.waitFor();
  };
  const fits = async () => {
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
      el.getBoundingClientRect().width <= innerWidth && el.getBoundingClientRect().height <= innerHeight),
    'the whole dialog fits the viewport without sideways scrolling');
  };
  const result = async name => {
    await dialog.locator('.z-result').waitFor();
    assert.equal(await dialog.locator('.z-name').textContent(), name);
    assert.equal(await year.count(), 0, 'the picker is discarded on reveal');
    await fits();
  };

  // An unclaimed device gets a temporary badge. A year straddles two lunar years.
  await card.waitFor();
  const locked = await snapshot(page);
  await card.press('Enter');
  assert.equal(await year.getAttribute('autocomplete'), 'off');
  await fits();
  await year.fill('2e03');
  await next.click();
  await dialog.locator('.z-error:not(:empty)').waitFor();
  for (const [i, name] of ['Rabbit', 'Dragon'].entries()) {
    if (i) await dialog.locator('.z-restart').click();
    if (i) assert.equal(await year.inputValue(), '');
    await year.fill(i ? '２０２４' : '٢٠٢٤');
    await year.press('Enter');
    const choices = dialog.locator('.z-choice');
    assert.equal(await choices.count(), 2);
    assert.match(await choices.nth(i).textContent(), i ? /On or after February 10/ : /Before February 10/);
    await choices.nth(i).click();
    await result(name);
  }
  const answers = dialog.locator('.z-answers button');
  assert.equal(await answers.count(), 3);
  await answers.filter({ hasNotText: 'Snake' }).first().click();
  await dialog.locator('.z-feedback').filter({ hasText: 'Try again' }).waitFor();
  for (const name of ['Snake', 'Horse', 'Goat']) await answers.filter({ hasText: name }).click();
  await dialog.locator('.z-replay').click();
  assert.equal(await answers.count(), 3);
  await wear.click();
  await page.keyboard.press('Escape');
  await page.locator('.z-card:focus').waitFor();
  assert.deepEqual(await snapshot(page), locked, 'a guest badge and quiz must stay in memory');
  await life.click();
  await page.locator('.view-practice #year').fill('1990');
  assert.equal(await page.locator('.practice-board').count(), 0, 'a zodiac choice cannot bypass the age gate');
  await page.locator('#hud .arrow.next').click();
  await page.locator('.practice-board').waitFor();
  assert.match(await page.locator('.practice-heading .z-mark').getAttribute('aria-label'), /Dragon/);
  await brand.click();
  await page.locator('.view-home .guides a[href="#games"]').click();
  await card.waitFor();
  assert.equal(await card.locator('.z-mark').count(), 0, 'Home clears the temporary badge');
  await brand.click();

  // A local adult deliberately wears only the two indices, never a date.
  await unlock(page, first);
  assert.equal(await mark.count(), 0);
  await shelf();
  const unlocked = await snapshot(page);
  await card.click();
  await year.fill('2000');
  await month.selectOption('2');
  await next.click();
  await dialog.locator('.z-error:not(:empty)').waitFor();
  await day.selectOption('30');
  await next.click();
  assert.match(await dialog.locator('.z-error').textContent(), /real date/);
  await day.selectOption('5');
  await next.click();
  await result('Dragon · Aquarius');
  assert.deepEqual(await snapshot(page), unlocked, 'the result alone must not save a preference');
  await wear.click();
  assert.deepEqual(await snapshot(page), { ...unlocked, badges: [dragon, null] });
  await wear.click();
  assert.deepEqual(await snapshot(page), unlocked);
  await wear.click();
  await close.click();
  await life.click();
  assert.match(await mark.getAttribute('aria-label'), /Dragon · Aquarius/);
  await beep(page);
  assert.deepEqual(await page.evaluate(async () => (await import('./store.js')).store.current().zodiac), dragon);
  await page.goto(origin + '/#stations');
  const station = page.locator('.station').filter({ has: page.locator('.z-mark') });
  await station.waitFor();
  assert.match(await station.locator('h2').innerText(), /^Dragon/);
  await page.locator('.view-stations .z-card').click();
  await wear.click();
  assert.equal(await station.count(), 0);
  await wear.click();
  await station.waitFor();
  await close.click();
  await page.locator('.theme.beep').click();
  await page.locator('#usermenu a[href="#players"]').click();
  await page.locator('.view-players .z-card').click();
  await result('Dragon · Aquarius');
  await close.click();

  // A shared device never lends the first player's badge to the next player.
  await unlock(page, second, true);
  assert.equal(await mark.count(), 0);
  await shelf();
  assert.equal(await card.locator('.z-mark').count(), 0);
  await card.click();
  assert.equal(await year.inputValue(), '');
  await year.fill('2024');
  await page.reload();
  await card.waitFor();
  assert.equal(await dialog.count(), 0);
  assert.equal(await card.locator('.z-mark').count(), 0);
  await brand.click();
  await unlock(page, first);
  assert.match(await mark.getAttribute('aria-label'), /Dragon · Aquarius/);
  await shelf();
  await card.click();
  await result('Dragon · Aquarius');
  await wear.click();
  await close.click();
  assert.deepEqual((await snapshot(page)).badges, [null, null]);
}

async function check(browser, phone) {
  const context = await browser.newContext({
    locale: 'en', offline: true, serviceWorkers: 'block', isMobile: phone, hasTouch: phone,
    viewport: phone ? { width: 320, height: 640 } : { width: 1280, height: 800 },
    reducedMotion: phone ? 'reduce' : 'no-preference',
  });
  const errors = [];
  try {
    await context.route('**/*', route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin === origin && req.method() === 'GET' && !url.search) {
        if (url.pathname === '/seed') return route.fulfill({ contentType: 'text/html', body: '<title>Fixture</title>' });
        const file = resolve(assets, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
        if (file.startsWith(assets + sep) && existsSync(file)) return route.fulfill({ path: file });
      }
      errors.push('Unexpected request outside the offline assets');
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', e => errors.push(e.name));
    const first = { name: 'AmberFern', pin: String(randomInt(1000, 5000)) };
    const second = { name: 'SilverDune', pin: String(randomInt(5000, 10000)) };
    await seed(page, [first, second]);
    await scenarios(page, first, second);
    assert.deepEqual(errors, []);
    assert.equal((await context.cookies()).length, 0);
    console.log('Passed offline zodiac, shared-device and Beep checks on ' + (phone ? 'phone' : 'desktop'));
  } finally { await context.close(); }
}

async function main() {
  const executablePath = process.env.CHROMIUM_PATH || (process.env.PATH || '').split(delimiter).map(dir => join(dir, 'chromium')).find(existsSync);
  const browser = await chromium.launch({ executablePath,
    args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'] });
  try {
    for (const phone of [true, false]) await check(browser, phone);
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error.message.split('Call log:')[0]); process.exitCode = 1; });
