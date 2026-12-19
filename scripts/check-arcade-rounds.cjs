// Optional QA: node scripts/check-arcade-rounds.cjs with Playwright and Chromium.
// Exercise the real arcade and translator with a disposable in-memory book. No service calls.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');

async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  const errors = [];
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 }, locale: 'en', serviceWorkers: 'block', reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(5000);
    page.on('pageerror', e => errors.push(e.message));
    const origin = 'https://arcade.invalid';
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === origin && url.pathname === '/') {
        return route.fulfill({ contentType: 'text/html', body: '<!doctype html><link rel="stylesheet" href="arcade.css"><link rel="stylesheet" href="arcade-comet.css"><body></body>' });
      }
      if (url.origin === origin && /^\/[\w-]+\.(?:css|js)$/.test(url.pathname)) {
        return route.fulfill({ path: join(__dirname, '..', 'public', url.pathname.slice(1)) });
      }
      errors.push('Unexpected request');
      return route.abort();
    });
    await page.goto(origin);
    await page.evaluate(async () => {
      const { createArcade } = await import('./arcade.js');
      const { readBook } = await import('./arcade-progress.js');
      const { t } = await import('./i18n.js');
      const comet = (seed, actions) => ({version:1, game:'comet', relaxed:false, seed, actions});
      const completed = comet(1234, [0,0,0,0,0]);
      const book = readBook({
        version: 1,
        pending: {comet: {round:comet(42, [17920]), seconds:12, mode:'solo'}},
        last: {comet: {round:completed, seconds:35, mode:'solo'}},
      });
      const erased = [];
      const account = { id: '1_555555', restore: async () => completed, erase: async game => { erased.push(game); } };
      const invites = [];
      const invite = (...args) => invites.push(args);
      const arcade = createArcade({t, book, account, invite});
      window.fixture = { book, arcade, erased, invites, invite };
      arcade.open();
    });
    const dialog = page.locator('.pa-dialog[open]');
    const click = name => dialog.getByRole('button', { name, exact: true }).click();
    const pending = () => page.evaluate(() => window.fixture.book.pending.comet.round);
    const original = await pending();
    assert.deepEqual(original.actions, [17920]);
    await dialog.locator('[data-game="comet"]').click();
    await dialog.getByText('Your last game').click();
    await click('Play again');
    assert.deepEqual(await pending(), original, 'opening a replay must not discard a paused round');
    await click('Cancel');
    assert.deepEqual(await pending(), original);

    // A completed account restore can also lead to Play again.
    await click('Close');
    await page.evaluate(() => window.fixture.arcade.open());
    await dialog.locator('[data-game="comet"]').click();
    await dialog.locator('.pa-options summary').click();
    await click('Restore');
    await click('Play again');
    assert.deepEqual(await pending(), original);
    await click('Continue');
    assert.deepEqual(await pending(), { ...original, seed: 1234, actions: [] });
    await click('Pause');
    await click('Games');
    await click('Leaderboard');

    // Classic games have no arcade setup page. Both outcomes return to their board.
    const picker = dialog.getByRole('combobox');
    await picker.selectOption('stars');
    await click('Erase');
    await click('Cancel');
    assert.deepEqual(errors, []);
    assert.deepEqual(await page.evaluate(() => window.fixture.erased), []);
    assert.equal(await picker.inputValue(), 'stars');
    await click('Erase');
    await click('Continue');
    assert.equal(await picker.inputValue(), 'stars');
    assert.deepEqual(await page.evaluate(() => window.fixture.erased), ['stars']);

    // Play against a rival, then verify both a device reload and the on-screen replay.
    await picker.selectOption('comet');
    await click('Play');
    await dialog.locator('[data-mode="beep"]').click();
    await click('Continue');
    const target = await page.evaluate(() => window.fixture.book.pending.comet.target);
    assert.ok(Number.isInteger(target) && target > 0);
    for (let shot = 0; shot < 5; shot++) await click('Launch');
    await dialog.locator('.pa-result').waitFor();
    assert.equal(await page.evaluate(async () => {
      const { readBook } = await import('./arcade-progress.js');
      return readBook(JSON.parse(JSON.stringify(window.fixture.book))).last.comet.target;
    }), target);
    await click('Games');
    await dialog.locator('[data-game="comet"]').click();
    await dialog.getByText('Your last game').click();
    assert.equal(await dialog.locator('.pa-result .pa-stat').filter({ hasText:'Beep' }).locator('strong').innerText(), String(target));
    await click('Play again');
    assert.ok((await dialog.locator('.pa-play-info').innerText()).includes('Beep · ' + target));
    for (let shot = 0; shot < 5; shot++) await click('Launch');
    const seed = await page.evaluate(() => window.fixture.book.last.comet.round.seed);
    await click('Invite');
    await dialog.waitFor({state:'detached'});
    assert.deepEqual(await page.evaluate(() => window.fixture.invites), [['comet',seed]], 'only the completed board identity');

    await checkInvitations(page,dialog,click);
    assert.deepEqual(errors, []);
    console.log('Paused rounds, replay, restore, classic erase, rivals and invited solo/pass isolation passed.');
  } finally { await browser.close(); }
}

async function checkInvitations(page, dialog, click) {
  const {simulate} = await import('../public/arcade-comet.js');
  const shots = () => dialog.locator('.comet-count [aria-current=step]').innerText();
  const launch = async n => { for (let i=0; i<n; i++) await click('Launch'); };
  const noAccount = async () => {
    assert.equal(await dialog.locator('.pa-best,.pa-invite,.pa-tabs,.pa-options,.pa-pending').count(),0);
    assert.doesNotMatch(await dialog.innerText(), /Personal best|Save privately|Share score|Leaderboard|Passport|Your last game/);
  };
  assert.equal(await page.evaluate(async () => {
    const profile = await import('./arcade-profile.js');
    const {store} = await import('./store.js');
    const {createArcade} = await import('./arcade.js');
    const fixture = window.fixture;
    fixture.arcade.dispose();
    fixture.profile = profile;
    const host = store.create('Test pilot','ok','human','25-44');
    host.arcade = fixture.book;
    store.save();
    const lockedOut = !profile.launchInvitedRound('comet',123,false);
    store.signOut();
    fixture.guest = () => profile.launchArcade('games',()=>{},undefined,undefined,fixture.invite);
    fixture.youth = createArcade({youth:true,invite:fixture.invite});
    fixture.youth.open();
    return lockedOut;
  }),true);
  await dialog.locator('[data-game=comet]').click();
  assert.equal(await dialog.locator('.pa-invite').count(),0,'no youth invites');
  await page.evaluate(()=>{window.fixture.youth.dispose();window.fixture.guest();});
  await dialog.locator('[data-game=comet]').click();
  await click('Invite');
  assert.deepEqual(await page.evaluate(()=>window.fixture.invites.slice(1)),[['comet']],'setup passes no previous seed');

  // Leave an ordinary guest round unfinished. An invitation must neither resume
  // it nor move it to the passport when an invited guest reaches the end.
  await page.evaluate(()=>window.fixture.guest());
  await dialog.locator('[data-game=comet]').click();
  await dialog.locator('[data-mode=solo]').click();
  await launch(1);
  await click('Pause');
  await click('Close');
  const snapshot = () => page.evaluate(()=>JSON.stringify([localStorage,sessionStorage,window.fixture.book,window.fixture.invites]));
  const before = await snapshot();
  const open = (game,seed,pass) => page.evaluate(args=>window.fixture.profile.launchInvitedRound(...args),[game,seed,pass]);
  for (const bad of [['stars',1,false],['ai',1,true],['comet',-1,false],['comet',2**32,true],['comet',1.25,false],['comet',0,1]]) {
    assert.equal(await open(...bad),false);
  }
  assert.equal(await dialog.count(),0);
  for (const game of ['falling','beat','seed','mail']) {
    assert.equal(await open(game,0,false),true);
    await dialog.locator('.pa-stage > *').first().waitFor();
    await noAccount();
    await page.evaluate(()=>window.fixture.profile.closeArcade());
  }
  for (const [seed,pass] of [[0,false],[0xffffffff,true]]) {
    assert.equal(await open('comet',seed,pass),true);
    assert.equal(await shots(),'1');
    const board = await dialog.locator('.comet-field').innerText();
    if (pass) assert.match(await dialog.locator('.pa-play-info').innerText(),/Player 1/);
    await launch(1);
    await click('Pause');
    await noAccount();
    await dialog.locator('.pa-go').click();
    assert.equal(await shots(),'2');
    await launch(4);
    if (pass) {
      await dialog.getByText('Pass the device',{exact:true}).waitFor();
      await noAccount();
      await click('Play');
      assert.match(await dialog.locator('.pa-play-info').innerText(),/Player 2/);
      assert.equal(await shots(),'1');
      assert.equal(await dialog.locator('.comet-field').innerText(),board);
      await launch(5);
    }
    await dialog.locator('.pa-result').waitFor();
    await noAccount();
    // Five default shots (power 70, aim 0) score against the exact invited course.
    const expected = String(simulate(seed,Array(5).fill(70*201+100),false).score);
    if (pass) assert.deepEqual(await dialog.locator('.pa-result .pa-stat strong').allInnerTexts(),[expected,expected]);
    else assert.equal(await dialog.locator('.pa-total').innerText(),expected);
    await click('Play again');
    assert.equal(await shots(),'1');
    assert.equal(await dialog.locator('.comet-field').innerText(),board);
    await page.keyboard.press('Escape');
    await dialog.locator('.pa-bar').getByRole('button',{name:'Close'}).click();
  }
  assert.equal(before===await snapshot(),true,'no writes to storage or the owner book');
  await page.evaluate(()=>window.fixture.guest());
  await dialog.locator('[data-game=comet]').click();
  assert.equal(await dialog.getByText('Your last game').count(),0);
  await dialog.locator('.pa-go').click();
  assert.equal(await shots(),'2','the original guest round is untouched');
  await page.evaluate(()=>window.fixture.profile.closeArcade());
}

run().catch(error => { console.error(error); process.exitCode = 1; });
