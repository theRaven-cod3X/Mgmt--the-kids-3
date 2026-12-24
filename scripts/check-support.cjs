// Optional browser QA. All traffic stays on the loopback test server. No identities,
// wallet extensions, external providers, Firestore, payment data or disk databases.
const assert = require('node:assert/strict');
const tellYear = require('./tell-year.cjs');
const { existsSync } = require('node:fs');
const { randomInt } = require('node:crypto');
const { chromium } = require('playwright');

async function visit(page, base, requests, errors) {
  page.setDefaultTimeout(9000);
  page.on('pageerror', () => errors.push('Unexpected script error'));
  await page.addInitScript(() => {
    window.testCopies = [];
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => window.testCopies.push(text) } });
    Object.defineProperty(navigator, 'share', { value: undefined });
  });
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (!req.url().startsWith(base)) {
      errors.push('Unexpected external request');
      return route.abort();
    }
    if (url.pathname.startsWith('/api/')) requests.push(url.pathname);
    if (['/api/pip/openbank', '/api/pip/love-pool', '/api/dao/wallets'].includes(url.pathname)) {
      const headers = await req.allHeaders();
      if (url.search || ['cookie', 'authorization', 'referer', 'x-player-tag'].some(k => k in headers)) {
        errors.push('Unexpected identifying request fields');
      }
    }
    if (url.pathname === '/api/pip/openbank') {
      const body = req.postDataJSON();
      if (Object.keys(body).sort().join() !== 'adult,reveal' || body.adult !== true || body.reveal !== false) {
        errors.push('Unexpected transfer request');
      }
    }
    return route.continue();
  });
}

async function support(page, base, requests) {
  const part = selector => page.locator(selector);
  const response = await page.goto(base + 'support.html?lang=en&slow=1&adult=1#adult');
  assert.match(response.headers()['content-security-policy'], /script-src|default-src/);
  assert.equal(await part('html.slow').count(), 1);
  assert.equal(await part('#cup-language option').count(), 35);
  await part('#cup-language:not([hidden])').waitFor({ state: 'attached' });
  await part('[data-door="year"]').fill('1990');
  await part('[data-door="next"]').evaluate(button => button.click());
  assert.equal(await part('.cup-room').count(), 0, 'neither URL data nor a script click grants entry');
  assert.deepEqual(requests, []);
  assert.equal(await part('body[data-year-told]').count(), 0);
  assert.deepEqual(await part('.views-age:not([data-slow])').evaluateAll(nodes => nodes.map(n => n.href)),
    ['https://shop.malign.me/', 'https://shop.malign.tech/', 'https://malign.io/rooftop.html']);
  await tellYear(page);
  await part('.cup-heading h1:focus').waitFor();
  await part('.pool-status[data-state=offline]').waitFor();
  assert.deepEqual(requests, ['/api/pip/love-pool']);
  assert.equal(await part('.cup-ledger > div').count(), 8);
  assert.equal(await part('.cup-bean').count(), 3);
  // A visitor can go from the pause notice straight to any free answer.
  await part('.cup-pool .ask-title').press('Enter');
  const topics = part('.cup-pool .ask-read');
  assert.equal(await topics.count(), 13);
  for (const q of await topics.all()) {
    await q.locator('summary').press('Enter');
    assert.ok((await q.locator('p:visible').innerText()).length > 8);
  }
  await page.keyboard.press('Escape');
  assert.equal(await part('.cup-pool .ask-title:focus').count(), 1);
  assert.deepEqual(requests, ['/api/pip/love-pool']);
  const fresh = page.waitForResponse(r => r.url().endsWith('/api/pip/love-pool'));
  await part('.pool-refresh').press('Enter');
  assert.equal((await fresh).status(), 200);
  await part('.pool-refresh:not([aria-disabled]):focus').waitFor();
  assert.deepEqual(requests, ['/api/pip/love-pool', '/api/pip/love-pool']);
  assert.equal(await part('.cup-methods section').count(), 0);
  assert.match(await part('.cup-gifts').textContent(), /20%.*80%/);
  assert.match(await part('.pool-limits').textContent(), /20.*40/);
  await part('.cup-foot .cup-copy button').click();
  await part('button.cup-bean').click();
  assert.deepEqual(await page.evaluate(() => window.testCopies),
    ['https://gameoflife.digital/support.html', 'https://gameoflife.digital/']);
  await part('#cup-language').selectOption('sk');
  await page.locator('html[lang=sk]').waitFor(); // the language arrives first
  await part('.pool-status').waitFor();
  assert.equal(await part('.cup-heading h1:visible').textContent(), 'Pozvi Pipa na kávu');
  assert.equal(await part('.views [data-slow="1"]').getAttribute('href'), '?slow=1&lang=sk');
  await part('#cup-language').selectOption('ar');
  await page.locator('html[lang=ar]').waitFor();
  await part('.pool-status').waitFor();
  assert.equal(await part('html').getAttribute('dir'), 'rtl');
  const bank = page.waitForResponse(r => r.url().endsWith('/api/pip/openbank'));
  await part('.gift-options summary').click();
  assert.equal((await bank).status(), 200);
  assert.equal(await part('.cup-methods [role=status]').count(), 2);
  assert.equal(await part('.cup-methods :is(button,code)').count(), 0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await part('.gift-options summary').click();
  await part('.cup-methods section').first().waitFor({ state: 'detached' });
  assert.equal(requests.filter(path => path === '/api/pip/openbank').length, 1);
  assert.ok(requests.every(path => ['/api/pip/love-pool', '/api/pip/openbank'].includes(path)));
  assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
  await part('#age-door').waitFor();
  assert.equal(await part('.cup-room').count(), 0);
  await page.reload();
  await part('#age-door').waitFor();
  assert.equal(await part('.cup-room').count(), 0);
}

// Exercise the status controls without a wallet, identity provider or paid call.
// Only the two browser methods of the local test fixture see the invented session.
async function allowance(page) {
  const l = selector => page.locator('.pipchat ' + selector);
  for (const limit of [1, 3, 5]) {
    await page.evaluate(async limit => {
      const { store } = await import('/store.js'), { api } = await import('/api.js');
      store.current().session = 'local-display-test';
      window.liveTurns = 0;
      api.pipCredits = async () => ({ day: new Date().toISOString().slice(0, 10), active: true,
        enabled: true, remaining: limit, limit, granted: limit === 5, canGrant: limit < 5 });
      api.pipChat = async () => {
        window.liveTurns++;
        return { reply: 'A sample from the local test.', remaining: limit - window.liveTurns };
      };
    }, limit);
    await page.locator('#pipbot').click();
    await l('.chat-today').waitFor();
    assert.match(await l('.chat-today').textContent(), new RegExp(limit + '.*UTC'));
    assert.equal(await l('.chat-balance summary').count(), limit === 5 ? 0 : 1);
    if (limit < 5) {
      await l('.chat-balance summary').press('Enter');
      await l('.chat-balance details[open]').getByText(/five in total/).waitFor();
      await l('.chat-balance summary').press('Enter');
    }
    const input = l('.chat-form input');
    for (let i = limit; i > 0; i--) {
      await input.fill('How does a game work here?');
      await input.press('Enter');
      await l('.chat-today').filter({ hasText: new RegExp((i - 1) + '.*UTC') }).waitFor();
    }
    await l('.ask-title').click();
    await l('.ask-topic[data-topic=teams]').click();
    await l('.chat-list').getByText(/Each win against Beep/).first().waitFor();
    assert.equal(await page.evaluate(() => window.liveTurns), limit);
    assert.ok(await page.locator('.pipchat').evaluate(box => box.scrollWidth <= box.clientWidth + 1));
    await page.keyboard.press('Escape');
    await page.locator('#pipbot:focus').waitFor();
    await page.evaluate(async () => { (await import('/store.js')).store.current().session = null; });
  }
}

async function unlocked(page, base, requests) {
  const l = selector => page.locator(selector);
  const pin = String(randomInt(1000, 10000));
  await page.goto(base);
  await page.evaluate(async pin => {
    const { store } = await import('/store.js'), { makePin } = await import('/security.js');
    store.setLanguage('en');
    store.markCreditsSeen();
    localStorage.setItem('gol.toured', '1');
    const me = store.create('Maple', 'ok', 'human', '25-44');
    Object.assign(me, { pin: await makePin(pin), team: 'blue', walletSkipped: true, valueAsked: true,
      humanCheck: { verdict: 'unchecked', proof: null, at: new Date().toISOString() } });
    store.save();
    store.signOut();
  }, pin);
  await page.goto(base + '#donate');
  await page.reload();
  await l('.home-again').waitFor();
  assert.equal(await l('.cup-room').count(), 0);
  await l('.home-players button:first-child').click();
  await l('.faces .pick').first().click();
  await l('#unlock-pin').fill(pin);
  await l('.view-play').waitFor();
  await l('#pipbot').click();
  await l('.pipchat .chat-form input').fill('A draft');
  await l('.pipchat .ask-title').click();
  assert.equal(await l('.pipchat .ask-topic').count(), 13);
  await page.keyboard.press('Escape');
  await l('.pipchat .ask-title:focus').waitFor();
  await l('.pipchat .ask-title').click();
  await l('.pipchat .ask-topic[data-topic=privacy]').click();
  await l('.pipchat .chat-list').getByText(/reviewed questions and answers/).waitFor();
  assert.equal(await l('.pipchat .chat-form input').inputValue(), 'A draft');
  await page.keyboard.press('Escape');
  await l('#pipbot:focus').waitFor();
  await page.evaluate(() => { location.hash = 'inbox'; });
  await l('.chat-page .ask-title').click();
  await l('.chat-page .ask-topic[data-topic=pool]').click();
  await l('.chat-page .chat-list').getByText(/shared monthly budget/).waitFor();
  assert.equal(requests.some(p => p.startsWith('/api/pip/') || p === '/api/dao/wallets'), false);
  await l('.chat-page .ask-door[href="#donate"]').click();
  await l('.cup-room .pool-status').waitFor();
  assert.equal(await l('.cup-foot a').getAttribute('href'), 'support.html?lang=en');
  assert.equal(await l('.cup-beans a[href="#invite"]').count(), 1);
  const before = requests.length;
  await allowance(page);
  assert.equal(requests.slice(before).some(path => path.startsWith('/api/pip/')), false);
  await page.evaluate(() => { location.hash = 'home'; });
  await l('.home-again').waitFor();
  await page.goBack();
  await l('.view-home').waitFor();
  assert.equal(await l('.cup-room, .pipchat, .chat-page').count(), 0);
}

async function run() {
  const { createServer } = await import('../server/server.js');
  const game = createServer({ dbPath: ':memory:', pipWriter: null, pipChat: null });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP localhost 127.0.0.1, MAP * ~NOTFOUND'],
  });
  try {
    await new Promise((resolve, reject) => game.once('error', reject).listen(0, '127.0.0.1', resolve));
    const base = 'http://localhost:' + game.address().port + '/';
    for (const width of [320, 1280]) {
      for (const check of [support, unlocked]) {
        const errors = [], requests = [];
        const page = await browser.newPage({ locale: 'en', serviceWorkers: 'block', reducedMotion: 'reduce',
          viewport: { width, height: width < 400 ? 640 : 900 } });
        await visit(page, base, requests, errors);
        await check(page, base, requests);
        assert.deepEqual(errors, []);
        await page.close();
      }
    }
    console.log('Passed standalone age gate, gift requests, sharing, RTL, free chat, drafts, allowances, inbox and handoff on phone and desktop.');
  } finally { await browser.close(); game.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
