// Optional QA: node scripts/check-bazi.cjs [folder] with Playwright and Chromium. Local files only.
// Walks through the Journey of Life (crossroads/bazi.html) on a phone and a desktop with a made-up birth: Pip's
// questions, every screen, keeping it with a password, opening, exporting and deleting it, and what a child is shown.
// With a folder it saves a picture of each screen there.
const { strict: assert } = require('node:assert');
const { existsSync, mkdirSync, readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');

const ROOT = join(__dirname, '..', 'crossroads'), folder = process.argv[2];
const SCREENS = ['Four pillars', 'Five elements', 'Years', 'Months', 'Ten years', 'Sixty years', 'Pip’s roadmap', 'You and Pip', 'Badges', 'Journal', 'Settings'];

async function visit(browser, width, height, age, look = '') {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, reducedMotion: 'reduce', locale: 'en-GB', timezoneId: 'UTC', serviceWorkers: 'block' });
  await context.addInitScript(([kept, theme]) => {
    if (kept && !localStorage.getItem('pip.age')) localStorage.setItem('pip.age', kept);
    if (theme !== 'cream') return;
    localStorage.setItem('pip.christmas', `${new Date().getFullYear()}:off`);
    localStorage.setItem('pip.theme', 'cream');
  }, [age, look]);
  const page = await context.newPage(), errors = [], asked = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url()), file = join(ROOT, url.pathname.slice(1) || 'index.html');
    if (url.origin === 'https://pages.test' && existsSync(file)) return route.fulfill({ path: file });
    asked.push(url.href);
    return route.abort();
  });
  await page.goto('https://pages.test/bazi.html');
  await page.locator('#bazi h2').waitFor();
  if (look === 'cream') assert.ok(await page.evaluate(() => document.body.classList.contains('vn-cream') && !document.body.classList.contains('vn-night')));
  if (look === 'rtl') await page.evaluate(() => { document.documentElement.dir = 'rtl'; });
  const fits = async (name) => {
    const [wide, small] = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, [...document.querySelectorAll('#bazi :is(button, select, summary)')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 43.5).map((e) => e.textContent)]);
    assert.ok(wide <= 0, `${name} at ${width}: ${wide} pixels too wide`);
    assert.deepEqual(small, [], `${name} at ${width}: too small to tap`);
    if (folder) { mkdirSync(folder, { recursive: true }); await page.screenshot({ path: join(folder, `${width}-${age || 'nobody'}${look && '-' + look}-${name.replace(/\W+/g, '-')}.png`) }); }
  };
  const press = (name) => page.locator('#bazi').getByRole('button', { name, exact: true }).click();
  const GROUPS = { Signs: ['Four pillars', 'Five elements'], Time: ['Years', 'Months', 'Ten years', 'Sixty years'], Pip: ['Pip’s roadmap', 'You and Pip'], Mine: ['Badges', 'Journal', 'Settings'] };
  const group = (name) => page.locator('.bz-groups').getByRole('button', { name, exact: true }).click();
  const tab = async (name) => { await group(Object.keys(GROUPS).find((one) => GROUPS[one].includes(name))); await page.locator('.bz-tabs').getByRole('button', { name, exact: true }).click(); };
  return { context, page, fits, press, tab, group, done: async () => { assert.deepEqual(errors, []); assert.deepEqual(asked, [], 'nothing is asked from anywhere else'); await context.close(); } };
}

async function questions({ page, fits, press }) {
  await fits('hello');
  await press('Discover my birth chart');
  await page.getByLabel('Date of birth').fill('1988-07-14');
  await fits('date');
  await press('Next');
  await page.getByLabel('I don’t know it').check();
  assert.equal(await page.getByLabel('Local time of birth').isVisible(), false);
  await page.getByLabel('I know the time').check();
  await page.getByLabel('Local time of birth').fill('14:20');
  await fits('time');
  await press('Next');
  await page.getByLabel('The town where you were born').fill('Lisboa');
  await page.locator('.bz-towns button').first().click();
  assert.equal(await page.locator('#bazi select').inputValue(), 'Europe/Lisbon');
  await fits('place');
  await press('Next');
  assert.equal(await page.getByLabel('The last day of the roadmap').isVisible(), false);
  await page.getByText('Choices about the calculation').click();
  await page.getByLabel('Ten-year cycles').selectOption('forward');
  await fits('wishes');
  await press('Show me');
  await page.getByRole('button', { name: 'See my four pillars' }).waitFor();
  await fits('reveal');
  await press('See my four pillars');
}

async function walk(browser, width, height, look) {
  const one = await visit(browser, width, height, 'adults', look);
  let asksAi = 0;
  await questions(one);
  assert.match(await one.page.locator('.bz-pillars').innerText(), /戊\s*辰[\s\S]*己\s*未[\s\S]*庚\s*午[\s\S]*壬\s*午/);
  for (const name of SCREENS) {
    await one.tab(name);
    assert.equal(await one.page.locator('#bazi h2').innerText(), name);
    await one.fits(name);
    if (name === 'Months') { // A long screen: the four parts stay in reach, under the site's bar.
      await one.page.evaluate(() => scrollBy(0, 500));
      const [top, bar] = await one.page.evaluate(() => [document.querySelector('.bz-groups').getBoundingClientRect().top, document.querySelector('.vn-top').getBoundingClientRect().bottom]);
      assert.ok(top >= bar - 1 && top < bar + 24, `the parts stand at ${top}, the bar ends at ${bar}`);
    }
    const ask = one.page.locator('a.bz-go'); // The AI's page gets the pillars behind the #, and nothing else.
    if (await ask.count()) assert.match(await ask.getAttribute('href'), /^https:\/\/gameoflife\.digital\/ask-chart\.html#chart=\d+(-\d+){2,3}$/), asksAi++;
    if (name === 'You and Pip') { // Every mission leads to a game.
      const missions = await one.page.locator('.bz-mission').count();
      assert.ok(missions > 0);
      assert.equal(await one.page.locator('.bz-mission a.bz-game[href]').count(), missions);
    }
    if (name === 'Sixty years') { // What a year says opens right under its row.
      const year = one.page.locator('.bz-sixty button').nth(41);
      await year.click();
      const gap = await one.page.evaluate(() => document.querySelector('.bz-told').getBoundingClientRect().top - document.querySelector('.bz-sixty [aria-pressed="true"]').getBoundingClientRect().bottom);
      assert.ok(gap >= 0 && gap < 30, `${gap} pixels away`);
      await one.fits('Sixty years, one open');
    }
  }
  await one.tab('Years');
  await one.press('Print my roadmap');
  await one.fits('print');
  const sheet = await one.page.locator('.bz-poster').innerText();
  assert.doesNotMatch(sheet, /1988|Lisbo|14:20|[甲-癸]/, 'neither the birth nor a sign is on the sheet');
  await one.page.getByLabel('Show the sign of each year').check();
  assert.match(await one.page.locator('.bz-poster').innerText(), /[甲-癸]/);
  if (width === 1200) assert.equal((await one.page.pdf({ format: 'A4', printBackground: true })).toString('latin1').match(/\/Type \/Page\b/g)?.length, 1, 'one sheet of paper');
  assert.equal(asksAi, 1, 'one screen leads to the AI page');
  await one.done();
}

/** A town goes with its own clock and longitude, also for somebody who turns back halfway. */
async function townAgain(browser) {
  const { page, press, context } = await visit(browser, 390, 844, 'adults');
  const town = page.getByLabel('The town where you were born'), at = async () => [await town.inputValue(), await page.locator('#bazi select').inputValue(), await page.locator('#bazi details input').inputValue()];
  const pick = async (typed) => { await town.fill(typed); await page.locator('.bz-towns button').first().click(); };
  const back = async () => { await press('Back'); await press('Next'); await town.waitFor(); };
  await press('Discover my birth chart');
  await page.getByLabel('Date of birth').fill('1988-07-14');
  await press('Next');
  await page.getByLabel('I don’t know it').check();
  await press('Next');
  await pick('lisboa');
  await back();
  assert.deepEqual(await at(), ['', '', ''], 'nothing is half kept');
  await pick('lisboa');
  const lisbon = await at();
  await press('Next');
  await press('Back');
  assert.deepEqual(await at(), lisbon);
  await pick('tokyo');
  assert.equal((await at())[1], 'Asia/Tokyo');
  await back();
  assert.deepEqual(await at(), lisbon, 'the town that was taken over, with its own place');
  await context.close();
}

/** Without a connection the towns are missing, and the short list of cities is there instead. */
async function noTowns(browser) {
  const { page, press, context } = await visit(browser, 390, 844, 'adults');
  await page.route('**/bazi-towns.js', (route) => route.abort());
  await press('Discover my birth chart');
  await page.getByLabel('Date of birth').fill('1988-07-14');
  await press('Next');
  await page.getByLabel('I don’t know it').check();
  await press('Next');
  await page.getByText('The list of towns could not be loaded.').waitFor();
  await page.locator('#bazi select').selectOption('Europe/Lisbon');
  await press('Next');
  await page.getByRole('heading', { name: 'How shall I draw your roadmap?' }).waitFor();
  await context.close();
}

/** From the first question to the chart with the keyboard alone: every stop shows where it is. */
async function keyboard(browser) {
  const { page, done } = await visit(browser, 390, 844, 'adults');
  const reach = async (name) => {
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press('Tab');
      const [text, ring] = await page.evaluate(() => {
        const at = /** @type {HTMLElement} */ (document.activeElement), look = getComputedStyle(at);
        return [at.closest('#bazi') ? (at.labels?.[0]?.innerText || at.innerText || '').trim() : '', look.outlineStyle !== 'none' || look.boxShadow !== 'none'];
      });
      if (text) assert.ok(ring, `${text}: no visible focus`);
      if (text.startsWith(name)) return;
    }
    assert.fail(`${name} is out of reach of the keyboard`);
  };
  const go = async (name) => { await reach(name); await page.keyboard.press('Enter'); };
  await go('Discover my birth chart');
  await reach('Date of birth');
  await page.keyboard.type('14071988');
  await go('Next');
  await reach('I know the time');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await go('Next');
  await page.getByLabel('The town where you were born').waitFor();
  assert.equal(await page.evaluate(() => document.activeElement?.tagName), 'H2', 'each question takes the focus to its heading');
  await done();
}

async function keeping(browser) {
  const one = await visit(browser, 390, 844, 'adults'), { page, press, tab } = one;
  await questions(one);
  await tab('Settings');
  await press('Keep my journey on this device');
  await page.getByLabel('A password of your own').fill('secret-word');
  await page.getByLabel('The same again').fill('secret-word');
  await press('Lock and keep it');
  await page.getByText('Your journey is kept on this device').waitFor();
  await tab('Journal');
  await page.locator('#bazi textarea').fill('A small note');
  await press('Keep this note');
  await page.getByText('Kept, and locked with your password.').waitFor();
  assert.doesNotMatch(await page.evaluate(() => localStorage.getItem('pip.journey')), /1988|Lisbon|note/);
  await page.reload();
  await press('Open my kept journey');
  await page.getByLabel('Your password').fill('another-word');
  await press('Open');
  await page.getByText('That password does not open this journey.').waitFor();
  await page.getByLabel('Your password').fill('secret-word');
  await press('Open');
  await page.getByRole('heading', { name: 'Four pillars' }).waitFor();
  await tab('Journal');
  assert.equal(await page.locator('#bazi textarea').inputValue(), 'A small note');
  await tab('Settings');
  const file = page.waitForEvent('download');
  await press('Save a copy as a file');
  assert.equal((await file).suggestedFilename(), 'journey-of-life.json');
  await press('Delete my kept journey');
  await press('Yes, delete it');
  assert.equal(await page.evaluate(() => localStorage.getItem('pip.journey')), null);
  // A birthday under 18 is dropped, also on a grown-up's device.
  await press('Discover my birth chart');
  await page.getByLabel('Date of birth').fill('2015-05-05');
  await press('Next');
  await page.getByRole('heading', { name: 'That birthday is not a grown-up’s' }).waitFor();
  await press('Back');
  assert.equal(await page.getByLabel('Date of birth').inputValue(), '');
  await one.done();
}

async function children(browser) {
  for (const age of ['kids', 'teens', '']) {
    const one = await visit(browser, 390, 844, age), { page, press } = one;
    assert.equal(await page.getByRole('button', { name: 'Discover my birth chart' }).count(), 0, age);
    await press('Pick an animal');
    await one.fits('animals');
    await press('Rat');
    const names = [];
    for (const part of await page.locator('.bz-groups button').allInnerTexts()) { await one.group(part); names.push(...await page.locator('.bz-tabs button').allInnerTexts()); }
    assert.ok(names.includes('Years') && names.includes('Badges'));
    for (const name of names) {
      assert.ok(!['Four pillars', 'Ten years', 'Journal'].includes(name), name);
      await one.tab(name);
      assert.equal(await page.locator('#bazi :is(input[type="date"]:visible, input[type="time"], input[type="password"], textarea)').count(), 0, name);
      const ways = await page.locator('#bazi a.bz-game').evaluateAll((all) => all.map((a) => a.href));
      if (name === 'Years') assert.ok(ways.length > 0);
      for (const way of ways) assert.doesNotMatch(way, age === 'teens' ? /gameoflife/ : /gameoflife|malign\.tech\/#/, name);
    }
    assert.equal(await page.evaluate(() => localStorage.getItem('pip.journey')), null);
    await one.done();
  }
}

/** Every screen in one of the other languages on the smallest phone: nothing stays in English and nothing runs out of the page. */
async function language(browser, code) {
  const words = JSON.parse(readFileSync(join(__dirname, 'page-words', code + '.json'), 'utf8')), said = (name) => words[name] || name;
  const context = await browser.newContext({ viewport: { width: 320, height: 640 }, reducedMotion: 'reduce', locale: 'en-GB', timezoneId: 'UTC', serviceWorkers: 'block' });
  await context.addInitScript(() => { localStorage.setItem('pip.age', 'adults'); });
  const page = await context.newPage(), errors = [], wrong = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) => { const file = join(ROOT, new URL(route.request().url()).pathname.replace(`/${code}/`, '/').slice(1)); return existsSync(file) ? route.fulfill({ path: file }) : route.abort(); });
  await page.goto(`https://pages.test/${code}/bazi.html`);
  await page.locator('#bazi h2').getByText(said('Every journey begins somewhere'), { exact: true }).waitFor();
  const look = async (name) => {
    await page.waitForTimeout(60);
    const out = await page.evaluate(() => [...document.querySelectorAll('#bazi *')].filter((e) => { const box = e.getBoundingClientRect(); return e.checkVisibility() && !e.closest('svg') && box.width > 1 && (box.right > innerWidth + 1 || box.left < -1); }).map((e) => e.className + ' ' + (e.textContent || '').slice(0, 40)));
    if (out.length || await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) wrong.push(`${name} too wide: ${out.slice(0, 3)}`);
    // A long word cut off inside its own button, and Latin sentences in the page's own part.
    const cut = await page.evaluate(() => [...document.querySelectorAll('#bazi :is(button, a, p, h2, h3, li, label, summary, td, th)')].filter((e) => e.checkVisibility() && e.clientWidth && e.scrollWidth > e.clientWidth + 1).map((e) => (e.textContent || '').slice(0, 40)));
    if (cut.length) wrong.push(`${name} cut: ${cut.slice(0, 3).join(' / ')}`);
    if (folder) await page.screenshot({ path: join(folder, `${code}-${name.replace(/\W+/g, '-')}.png`), fullPage: true });
  };
  if (folder) mkdirSync(folder, { recursive: true });
  const press = (name) => page.locator('#bazi').getByRole('button', { name: said(name), exact: true }).first().click();
  await look('hello');
  await press('Discover my birth chart');
  await page.locator('#bazi input[type="date"]').fill('1988-07-14'); await look('date'); await press('Next');
  await page.locator('#bazi input[type="radio"]').nth(1).check(); await page.locator('#bazi input[type="time"]').fill('14:20'); await look('time'); await press('Next');
  await page.locator('#bazi input[type="search"]').fill('lisbo'); await page.locator('.bz-towns button').first().click(); await page.evaluate(() => { document.querySelector('#bazi details').open = true; }); await look('place'); await press('Next');
  await page.locator('#bazi details summary').click(); await look('wishes'); await press('Show me');
  await page.getByRole('button', { name: said('See my four pillars') }).waitFor(); await look('reveal'); await press('See my four pillars');
  for (let part = 0; part < 4; part++) {
    await page.locator('.bz-groups button').nth(part).click();
    for (let i = 0, many = await page.locator('.bz-tabs button').count(); i < Math.max(many, 1); i++) {
      if (many) await page.locator('.bz-tabs button').nth(i).click();
      await page.evaluate(() => { for (const more of document.querySelectorAll('#bazi details')) more.open = true; });
      await look(`${part}${i}`);
    }
  }
  await press('Keep my journey on this device'); await look('keep'); await press('Back');
  await page.locator('.bz-groups button').nth(1).click(); await page.locator('.bz-tabs button').first().click(); await press('Print my roadmap'); await page.locator('.bz-check input').check(); await look('print');
  const missing = await page.evaluate(() => [...globalThis.pipWordsMissing || []].filter((text) => text !== 'Raven'));
  await context.close();
  return [...errors, ...wrong, ...missing.map((text) => 'in English: ' + text)].map((what) => `${code}: ${what}`);
}

async function languages(browser) {
  const codes = readdirSync(join(__dirname, 'page-words')).map((file) => file.slice(0, -5)).filter((code) => code !== 'en'), found = [];
  await Promise.all([0, 1, 2, 3].map(async () => { for (let code = codes.shift(); code; code = codes.shift()) found.push(...await language(browser, code)); }));
  assert.equal(found.join('\n'), '');
}

(async () => {
  const browser = await chromium.launch();
  await Promise.all([walk(browser, 390, 844, ''), walk(browser, 1200, 900, ''), walk(browser, 320, 640, 'cream'), walk(browser, 360, 740, 'rtl'), keyboard(browser), keeping(browser), noTowns(browser), townAgain(browser), children(browser)]);
  await languages(browser);
  await browser.close();
  console.log('The Journey of Life works on a phone, a desktop, by day, right to left, by keyboard and in every language.');
})().catch((e) => { console.error(e); process.exit(1); });
