// The sign-in screens in a real browser: node scripts/check-sign-in.cjs [folder for pictures]
// Needs Playwright and Chromium. The game's own server runs here with a stand-in for Google and Firebase, so no live
// service, account or key is touched. It cannot show that the real Firebase project works.
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { join } = require('node:path');
const { chromium } = require('playwright');
const tellYear = require('./tell-year.cjs');

const out = process.argv[2];
const secret = () => randomBytes(30).toString('hex');
const uid = secret(), idToken = secret(), googleToken = secret(), pin = '4071';

// Stand-ins for the two scripts that Google serves.
const GIS = `window.google={accounts:{id:{initialize(o){this.o=o},renderButton(box){const b=document.createElement('button');
  b.type='button';b.id='gis';b.textContent='Continue with Google';b.style.cssText='min-height:40px;padding:8px 20px;border-radius:20px';
  b.onclick=()=>this.o.callback({credential:${JSON.stringify(googleToken)}});box.append(b)}}}};`;
const APP = 'export const initializeApp = () => ({});';
const AUTH = `const user = { emailVerified: true, getIdToken: async () => ${JSON.stringify(idToken)} };
export const initializeAuth = () => ({ useDeviceLanguage() {} }), inMemoryPersistence = {}, browserPopupRedirectResolver = {};
export class GoogleAuthProvider { setCustomParameters() {} }
export const signInWithPopup = async () => ({ user }), signInWithEmailAndPassword = signInWithPopup, createUserWithEmailAndPassword = signInWithPopup;
export const sendEmailVerification = async () => {}, sendPasswordResetEmail = sendEmailVerification, signOut = sendEmailVerification;`;

async function start(on) {
  const { createServer } = await import('../server/server.js');
  const { createSqliteStore } = await import('../server/storage/sqlite.js');
  const project = 'pip-the-bot-dbd88';
  const server = createServer({
    store: createSqliteStore({ dbPath: ':memory:' }), pipWriter: null, requireAccount: true, accountSecret: secret(), turnstile: null,
    google: { clientId: 'stand-in', verify: async token => token === googleToken ? { sub: uid } : null },
    firebase: on ? {
      config: { projectId: project, authDomain: project + '.firebaseapp.com', appId: '1:1:web:a', apiKey: secret() },
      verify: async (token, { reserve }) => token === idToken && reserve(uid) ? uid : null, remove: async token => token === idToken,
    } : null,
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { server, base: 'http://127.0.0.1:' + server.address().port };
}

async function visit(browser, base, { width = 390, height = 844, language = 'en', slow = false, theme = '' } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'en', deviceScaleFactor: out ? 2 : 1 });
  const errors = [], asked = [];
  await context.route(url => url.origin !== base, route => {
    const url = route.request().url();
    asked.push(url);
    const body = url.startsWith('https://accounts.google.com/gsi/client') ? GIS : url.endsWith('/firebase-app.js') ? APP : url.endsWith('/firebase-auth.js') ? AUTH : null;
    return body ? route.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body }) : route.abort();
  });
  const page = await context.newPage();
  context.on('page', p => p.on('pageerror', error => errors.push(error.message)));
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(12000);
  await page.goto(base + '/robots.txt');
  await page.evaluate(async ({ pin, language, slow, theme }) => {
    const { store } = await import('/store.js'), { makePin } = await import('/security.js');
    store.setLanguage(language); store.markCreditsSeen();
    localStorage.setItem('gol.toured', '1'); localStorage.setItem('gol.introduced', '["games","gallery","leaderboard","friends","stations"]');
    if (theme) localStorage.setItem('gol.theme', JSON.stringify(theme));
    const owner = store.create('AmberFern', 'ok', 'human', '25-44');
    Object.assign(owner, { pin: await makePin(pin), team: 'green', value: 'family', profileTypes: ['anonymous'], valueAsked: true, walletSkipped: true,
      humanCheck: { verdict: 'unchecked', proof: null, at: new Date().toISOString() } });
    store.save(); store.signOut();
    if (slow) localStorage.setItem('gol.slow', '1');
  }, { pin, language, slow, theme });
  await page.goto(base + (slow ? '/?slow=1' : '/'));
  const go = async route => { await page.evaluate(r => { location.hash = r; }, route); await page.locator('#view.view-' + route).waitFor(); };
  await page.locator('#view').waitFor();
  const choose = await page.evaluate(async () => (await import('/speak.js')).t('Choose player'));
  await page.locator('#view').getByRole('button', { name: choose, exact: true }).first().click();
  await page.locator('.faces .pick').first().click();
  await page.locator('#unlock-pin').fill(pin);
  await page.locator('#view .sw-board').waitFor();
  const account = async () => {
    await go('wallet');
    const box = page.locator('details.keep').first();
    if (!await box.evaluate(b => b.open)) await box.locator('summary').first().click();
  };
  const fits = async name => {
    const wide = await page.evaluate(() => {
      const all = [...document.querySelectorAll('.keep-body *, dialog[open], dialog[open] *')].filter(n => n.getClientRects().length && !n.closest('.sr-only'));
      return all.filter(n => { const r = n.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1 || (n.matches('.key, .btn') && n.scrollWidth > n.clientWidth + 1); }).map(n => n.className || n.tagName);
    });
    assert.deepEqual(wide, [], name + ' does not fit');
  };
  const picture = async (name, target = page) => { if (out) await target.screenshot({ path: join(out, name + '.png') }); };
  return { context, page, errors, asked, go, account, fits, picture };
}

/** Through the Firebase window with the stand-in. */
async function window18(v, name) {
  const [popup] = await Promise.all([v.context.waitForEvent('page'), v.page.locator('.key-panel:not([hidden]) .btn.primary').click()]);
  await popup.setViewportSize({ width: 390, height: 844 }).catch(() => {});
  await popup.getByRole('button', { name: 'I am 18 or older' }).click();
  await popup.getByRole('button', { name: 'Continue with Google' }).waitFor();
  assert.doesNotMatch(await popup.locator('body').innerText(), /phone|text message/i);
  if (name) await v.picture(name, popup);
  await popup.getByRole('button', { name: 'Continue with Google' }).click();
}

async function journey(browser, base) {
  const v = await visit(browser, base), { page } = v;
  const key = k => page.locator(`.key[data-key="${k}"]`);
  await v.account();
  await key('firebase').waitFor();
  assert.equal(await page.locator('.key[aria-pressed="true"]').count(), 0, 'nothing is chosen for a new player');
  assert.deepEqual(v.asked, [], 'no outside script before a key is picked');
  await v.fits('two doors');
  await page.locator('.key-title').scrollIntoViewIfNeeded(); await page.locator('details.keep').first().evaluate(n => n.scrollIntoView());
  await v.picture('1-phone-choose');
  await key('google').click(); await page.locator('#gis').waitFor();
  await key('firebase').click();
  await page.locator('.key-panel:not([hidden]) .btn.primary').scrollIntoViewIfNeeded();
  assert.ok(!await page.locator('#gis').isVisible());
  await v.picture('2-phone-email-or-google');

  // Blocked window, then too many tries: each says what to do.
  await page.evaluate(() => { window.realOpen = window.open; window.open = () => null; });
  await page.locator('.key-panel:not([hidden]) .btn.primary').click();
  await page.getByText('The sign-in window was blocked.').waitFor();
  await page.evaluate(() => { window.open = window.realOpen; });
  for (const [status, words] of [[429, 'Too many tries.'], [404, 'switched off right now'], [401, 'cancelled or failed']]) {
    await page.route('**/api/account/firebase', r => r.fulfill({ status, json: { error: 'x' } }), { times: 1 });
    await window18(v); await page.getByText(words).waitFor();
  }
  // Closed by the player: quiet, and ready for another try.
  const [closed] = await Promise.all([v.context.waitForEvent('page'), page.locator('.key-panel:not([hidden]) .btn.primary').click()]);
  await closed.getByRole('button', { name: 'Close window' }).click();
  await page.waitForFunction(() => !document.querySelector('.key-panel:not([hidden]) .btn.primary').hasAttribute('disabled'));

  await window18(v, '3-window-methods');
  await page.locator('.key-new').waitFor(); await v.fits('new account');
  await page.locator('details.keep').first().evaluate(n => n.scrollIntoView());
  await v.picture('4-phone-new-account');
  const focused = () => page.evaluate(() => document.activeElement?.className);
  assert.equal(await focused(), 'hint', 'after signing in, focus is on the line about the account');
  const number = async () => page.evaluate(async () => (await import('/store.js')).store.current().userId);
  const mine = await number();
  await page.locator('.keep-body .btn.clay').first().click();
  await key('firebase').waitFor();
  assert.equal(await key('firebase').getAttribute('aria-pressed'), 'true', 'the last key is chosen again');
  assert.equal(await page.locator('.door-last').count(), 1);
  assert.equal(await focused(), 'key-title', 'after signing out, focus is on the keys');
  await page.locator('details.keep').first().evaluate(n => n.scrollIntoView());
  await v.picture('5-phone-last-time');
  // The other key opens another account, and coming back opens the first one, without the note.
  await key('google').click(); await page.locator('#gis').click(); await page.locator('.key-new').waitFor();
  assert.notEqual(await number(), mine);
  await page.locator('.keep-body .btn.clay').first().click();
  await key('firebase').click(); await window18(v); await page.locator('.unlocked').waitFor();
  assert.equal(await number(), mine);
  assert.equal(await page.locator('.key-new').count(), 0);

  // Erasing leads on to the sign-in that Firebase keeps.
  await v.go('players');
  await page.getByRole('button', { name: 'My data', exact: true }).click();
  await page.getByRole('button', { name: 'Erase this player and their games' }).click();
  const next = page.locator('dialog[open]');
  await next.waitFor(); await v.fits('one more step'); await v.picture('6-phone-one-more-step');
  assert.equal(await page.evaluate(async () => (await import('/store.js')).store.list().length), 0);
  const [last] = await Promise.all([v.context.waitForEvent('page'), next.getByRole('link', { name: 'Delete Firebase sign-in' }).click()]);
  await last.getByRole('button', { name: 'I am 18 or older' }).click();
  await last.getByRole('button', { name: 'Continue with Google' }).click();
  await last.getByRole('button', { name: 'Delete my Firebase sign-in' }).click();
  await last.getByRole('heading', { name: 'Firebase sign-in deleted' }).waitFor();
  assert.equal(await page.locator('dialog[open]').count(), 0);
  assert.deepEqual(v.errors, []);
  await v.context.close();
}

async function sizes(browser, base, views) {
  await Promise.all(views.map(async ([name, options]) => {
    const v = await visit(browser, base, options);
    await v.account();
    await v.page.locator('.key[data-key="firebase"]').click();
    await v.fits(name);
    await v.page.locator('details.keep').first().evaluate(n => n.scrollIntoView());
    await v.picture(name);
    assert.deepEqual(v.errors, []);
    await v.context.close();
  }));
}

// With Firebase off the screen is as it was: three keys, Google first.
async function off(browser) {
  const { server, base } = await start(false);
  const v = await visit(browser, base);
  await v.account(); await v.page.locator('#gis').waitFor();
  assert.equal(await v.page.locator('.key').count(), 3);
  assert.equal(await v.page.locator('.door').count(), 0);
  await v.page.locator('details.keep').first().evaluate(n => n.scrollIntoView());
  await v.picture('off');
  await v.context.close(); server.close();
}

// The page the Android app opens in the phone's browser.
async function appPage(browser, base) {
  const v = await visit(browser, base);
  await v.page.goto(base + '/app-sign-in.html?state=' + 'a'.repeat(20) + '&challenge=' + 'b'.repeat(43));
  await v.page.getByRole('button', { name: 'I am 18 or older' }).click();
  await v.page.locator('#gis').waitFor();
  await v.page.getByRole('heading', { name: 'Email or Google' }).waitFor();
  if (out) await v.page.locator('#app-card').screenshot({ path: join(out, 'app-page.png') });
  assert.deepEqual(v.errors, []);
  await v.context.close();
}

// The chamber is drawn before the server says that Firebase is on: the warning still has to come.
async function chamber(browser, base) {
  const v = await visit(browser, base);
  await v.page.goto(base + '/chamber.html#account');
  await tellYear(v.page);
  await v.page.getByText('Firebase opens a separate account.').waitFor();
  assert.ok(await v.page.locator('#firebase-login').isEnabled());
  assert.deepEqual(v.errors, []);
  await v.context.close();
}

(async () => {
  const browser = await chromium.launch(), { server, base } = await start(true);
  try {
    const wide = { width: 1280, height: 900 };
    const jobs = await Promise.allSettled([journey(browser, base), off(browser), appPage(browser, base), chamber(browser, base)]);
    jobs.push(...await Promise.allSettled([sizes(browser, base, [
      ['desktop', wide], ['320', { width: 320, height: 640 }], ['landscape-large', { width: 568, height: 320, slow: true }], ['arabic', { language: 'ar' }],
    ]), sizes(browser, base, [['german-320', { width: 320, height: 640, language: 'de' }], ['large-320', { width: 320, height: 640, slow: true }]])]));
    for (const job of jobs) if (job.status === 'rejected') { console.error(job.reason); process.exitCode = 1; }
    if (!process.exitCode) console.log('Sign-in screens: all checks passed.');
  } finally { await browser.close(); server.close(); }
})();
