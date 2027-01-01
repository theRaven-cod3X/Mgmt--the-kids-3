// Optional QA: node scripts/check-flight.cjs with Playwright and Chromium.
// Route the actual site origins to local files. Never contact a live service.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');

const mars = 'https://malign.io/';
const rocket = mars + '#build'; // past Pip's doorstep, where a language is chosen first
const stops = ['https://malign.me/', 'https://malign.tech/', 'https://gameoflife.digital/#games'];
const routes = [...stops, stops[2]]; // young adults and adults fly to the same games
const rooftop = mars + 'rooftop.html';
const path = (page, age) => page.locator('#paths a[data-key="' + age + '"]');
const LAUNCH = 5400; // five beats of the countdown and the trip out of sight
const href = link => link.evaluate(a => a.href);

// The rocket comes first: there is no way past it to the ages.
async function assemble(page) {
  for (const part of [0, 1, 2]) {
    await page.locator('[data-part="' + part + '"]').press('Enter');
    await page.clock.runFor(550);
  }
  await page.locator('#paint-done').press('Enter');
}
// Six questions before the flight: the countdown counts questions, never seconds, and Skip is always there.
async function questions(page, skip = true) {
  const panel = page.locator('#alignment');
  await panel.waitFor();
  assert.equal(await page.locator('#home-doors').isVisible(), false);
  if (skip) await page.locator('#skip-check').press('Enter');
  else for (let more = 6; more > 0; more--) {
    assert.equal(await panel.locator('.quiz-left').textContent(), String(more));
    assert.equal(await panel.locator('.quiz-said').textContent(), 'Questions to go: ' + more);
    await panel.locator('.quiz-options button').nth(more % 3).press('Enter');
    assert.match(await panel.locator('.quiz-reply').textContent(), /^Pip says “.+”$/);
    await page.clock.fastForward(60000); // nobody is hurried
    assert.equal(await panel.locator('.quiz-next').textContent(), more > 1 ? 'Next question' : 'Start the countdown');
    await panel.locator('.quiz-next').press('Enter');
  }
  assert.equal(await panel.isVisible(), false);
}
async function play(page, age) {
  await page.locator('#paths').waitFor();
  assert.equal(await page.locator('#arcade').isVisible(), false, 'still waiting for an age choice');
  await path(page, age).press('Enter');
  await questions(page, age !== 'kids');
  if (age === 'kids') {
    await page.clock.runFor(100);
    for (const n of ['5','4','3','2','1']) {
      assert.equal(await page.locator('#count').textContent(), n);
      assert.equal(await page.locator('#count').evaluate(el => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), true, 'the countdown is on the screen');
      await page.clock.runFor(800);
    }
    assert.equal(await page.locator('#message').textContent(), 'Lift-off!');
    await page.clock.runFor(1250);
  } else await page.clock.runFor(LAUNCH);
  await page.locator('#arcade[open]').waitFor();
  assert.match(await page.locator('#mission').textContent(), /3 of 4/);
  assert.equal(await page.locator('#lives i:not(.lost)').count(), 3);
}

// The three scenes of the landing, one at a time or skipped, then the landing screen.
async function land(page, skip = false) {
  await page.clock.runFor(1700); // the dive to Earth
  await page.locator('#home-title').waitFor();
  assert.equal(await page.locator('#home-title').textContent(), 'Crash landing!');
  assert.equal(await page.locator('#home-back').isDisabled(), true);
  assert.equal(await page.locator('#home-doors').isVisible(), false);
  if (skip) await page.locator('#home-skip').press('Enter');
  else {
    await page.locator('#home-next').press('Enter');
    assert.equal(await page.locator('#home-title').textContent(), 'Who lit the light?');
    await page.locator('#home-back').press('Enter');
    assert.equal(await page.locator('#home-title').textContent(), 'Crash landing!');
    await page.locator('#home-next').press('Enter');
    await page.locator('#home-next').press('Enter');
    assert.equal(await page.locator('#home-title').textContent(), 'Merry Christmas, Bonnie!');
    await page.locator('#home-next').press('Enter');
  }
  await page.locator('#home-doors').waitFor();
  assert.equal(await page.locator('#home-title').textContent(), 'Welcome to Earth!');
  assert.equal(await page.locator('#home-controls').isVisible(), false);
}

// The screens under the landing: one for each place, a toy in each, a tree that counts them, and the full games.
async function tour(page, age) {
  const young = age === 'kids' || age === 'teens';
  const ids = ['life', 'games', 'beat', 'family', 'quiz', 'journey', 'shop', 'books', 'heroes', ...(young ? [] : ['dao']), 'music', 'end'];
  const screens = () => page.locator('.tour-screen').evaluateAll(all => all.map(el => el.id.slice(5)));
  assert.deepEqual(await screens(), ['choose', 'end']);
  assert.equal(await page.locator('.tour-tile').count(), ids.length - 1);
  if (young) assert.equal(await page.locator('#arcade a').evaluateAll(all => all.filter(a => /gameoflife/.test(a.href)).length), 0, 'no way to the adults’ game');
  assert.equal(await page.locator('#tour-end .tour-life a[href^="bazi.html"]').count(), 1, 'Pip offers the Journey of Life to every age');
  await page.locator('#onward').press('Enter');
  await page.locator('#tour-choose-title:focus').waitFor();
  for (const place of [3, 4, 1]) await page.locator('.tour-tile').nth(place).press('Enter');
  await page.locator('.tour-choose .go').press('Enter');
  await page.locator('#tour-family-title:focus').waitFor();
  assert.deepEqual(await screens(), ['family', 'quiz', 'games', 'end']);
  const count = page.locator('.tour-count span');
  assert.equal(await count.textContent(), '0/3');
  await page.locator('#tour-family .tour-toy button').first().press('Enter');
  assert.equal(await count.textContent(), '1/3');
  // The whole quiz: a chapter of seven, then back to the chapters.
  await page.locator('#tour-quiz .quiz-chapters button').nth(2).press('Enter');
  for (let i = 0; i < 7; i++) {
    await page.locator('#tour-quiz .quiz-options button').first().press('Enter');
    await page.locator('#tour-quiz .quiz-next').press('Enter');
  }
  assert.match(await page.locator('#tour-quiz .quiz-chapters button').nth(2).textContent(), /Done/);
  // The Explore sheet opens a preview, and Escape closes only the sheet.
  await page.locator('.tour-explore').press('Enter');
  await page.locator('.tour-menu[open]').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.tour-menu').isVisible(), false);
  assert.equal(await page.locator('#arcade.landed').isVisible(), true, 'the tour stays open');
  await page.locator('.tour-explore').press('Enter');
  await page.locator('.tour-menu .tour-index button', { hasText: 'Music' }).press('Enter');
  await page.locator('#tour-music-title:focus').waitFor();
  // A full game to its end: three hearts, then stars and the scores to beat, or the points for each star.
  await page.locator('#tour-games .wide').press('Enter');
  await page.locator('.tour-game[open]').waitFor();
  assert.equal(await page.locator('.tour-hearts .gone').count(), 0);
  for (let i = 0; i < 40 && !await page.locator('.tour-over h2').isVisible(); i++) await page.clock.runFor(1000);
  assert.equal(await page.locator('.tour-hearts .gone').count(), 3);
  assert.equal(await page.locator('.tour-over .tour-board').count(), young ? 0 : 1, 'only adults see scores to beat');
  assert.equal(await page.locator('.tour-over .tour-goals').count(), young ? 1 : 0);
  await page.keyboard.press('Escape');
  await page.locator('.tour-count').press('Enter');
  assert.equal(await page.locator('.tour-tree .ornament').count(), ids.length - 1);
  assert.equal(await page.locator('.tour-tree .ornament.on').count(), 3, 'family, the quiz and a game');
  await page.locator('.tour-tree .tour-close').press('Enter');
  assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
}

async function calmWin(page, age) {
  assert.equal(await page.locator('#flap').isVisible(), false);
  for (let turn = 1; turn <= 7; turn++) {
    // Choose from the spoken instruction alone.
    const clue = await page.locator('#radio').textContent();
    assert.ok(clue.includes('Meteor ' + turn + ' of 7'), clue);
    assert.match(clue, /is (high|low)/);
    await page.getByRole('button', { name: clue.includes('is high') ? 'Fly low' : 'Fly high' }).press('Enter');
  }
  await land(page);
  await tour(page, age);
  assert.equal(await page.locator('#passed').textContent(), '7 / 7');
  assert.equal(await page.locator('#lives .lost').count(), 0);
  assert.match(await page.locator('#radio').textContent(), /thank you/i);
  assert.match(await page.locator('#mission').textContent(), /4 of 4/);
  assert.equal(await page.locator('.journey [aria-current=step] b').textContent(), '4');
}

async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  const errors = [];
  async function check({ start, languages, ...options }, task) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true,
      locale: 'en', serviceWorkers: 'block', ...options });
    page.setDefaultTimeout(5000);
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const request = route.request(), url = new URL(request.url());
      const main = url.origin === 'https://malign.io';
      // The web server takes a language off an address before it looks for the file; an older one answers 404.
      const spoken = /^\/(?:en|de|sk|ar)(?=\/)/;
      if (spoken.test(url.pathname) && languages === false) return route.fulfill({ status: 404, body: '' });
      if (languages) url.pathname = url.pathname.replace(spoken, '');
      const youth = url.origin === 'https://malign.me' || url.origin === 'https://malign.tech';
      if ((main || youth) && request.method() === 'GET' && /^\/(?:[\w.-]+\.(?:html|css|js|woff2|svg|avif))?$/.test(url.pathname)) {
        const home = main ? 'index.html' : url.hostname === 'malign.me' ? 'kids.html' : 'teens.html';
        const file = join(__dirname, '..', main ? 'crossroads' : 'playground', url.pathname.slice(1) || home);
        if (existsSync(file)) return route.fulfill({ path: file });
      }
      // As Caddy does on the garden and workshop: games 8 to 12 are the game's own ten files.
      if (youth && request.method() === 'GET' && /^\/arcade-(?:falling|beat|mail|comet|seed)\.(?:js|css)$/.test(url.pathname)) {
        return route.fulfill({ path: join(__dirname, '..', 'public', url.pathname.slice(1)) });
      }
      if (request.isNavigationRequest() && [stops[2], 'https://gameoflife.digital/?slow=1#games'].includes(url.href+'#games')) {
        return route.fulfill({ contentType: 'text/html', body: '<title>Adult destination</title>' });
      }
      errors.push('Unexpected request to ' + url.origin + url.pathname);
      return route.abort();
    });
    try {
      if (options.javaScriptEnabled !== false) {
        await page.clock.install({ time: new Date('2026-12-17T12:00:00Z') });
        await page.clock.pauseAt(new Date('2026-12-17T12:01:00Z'));
      }
      await page.goto(start ?? rocket);
      await task(page);
    } finally { await page.close(); }
  }
  try {
    await check({ javaScriptEnabled: false, start: mars }, async page => {
      const plain = page.locator('noscript .plain');
      assert.deepEqual(await plain.locator('a').evaluateAll(links => links.map(a => a.href)), [stops[0], stops[1], rooftop, stops[2]]);
      assert.equal(await plain.locator('a:visible').count(), 2);
      await plain.locator('summary').press('Enter');
      assert.equal(await plain.locator('a:visible').count(), 4);
    });
    await check({}, async page => {
      assert.deepEqual(await page.locator('#paths a').evaluateAll(links => links.map(a => a.href)), routes);
      await page.clock.runFor(2600);
      // Build, choose an age, fly, land: the rocket comes first and no timer moves on without the builder.
      assert.equal(await page.locator('#workshop').isVisible(), true, 'the rocket first');
      assert.equal(await page.evaluate(() => scrollY), 0, '#build is also the row of parts: the page still opens at its top');
      assert.equal(await page.locator('.journey [aria-current=step] b').textContent(), '1');
      assert.equal(await page.locator('#paths').isVisible(), false, 'wait for the builder');
      assert.equal(await page.locator('#build button:disabled').count(), 0);
      await page.locator('[data-part="2"]').tap();
      assert.match(await page.locator('#built').textContent(), /fins/);
      for (let part = 0; part < 3; part++) {
        await page.locator('[data-part="'+part+'"]').tap();
        await page.clock.runFor(550);
        assert.equal(await page.locator('#build button:disabled').count(), part+1);
      }
      await page.locator('#crew-title:focus').waitFor();
      assert.equal(await page.locator('#crew-title').textContent(), 'Rocket ready! How old are you?');
      assert.equal(await page.locator('.journey [aria-current=step] b').textContent(), '2');
      await play(page, 'kids');
      await page.locator('#flap').tap();
      await page.clock.runFor(240);
      await page.locator('#pause').tap();
      assert.equal(await page.locator('#pause').textContent(), 'Resume');
      const pose = () => page.locator('#runner').getAttribute('transform');
      const paused = await pose();
      await page.clock.fastForward(9000);
      assert.equal(await pose(), paused);
      await page.locator('#pause').press('Enter');
      for (let crashes = 1; crashes <= 3; crashes++) {
        await page.clock.runFor(crashes === 1 ? 1650 : 2300);
        assert.equal(await page.locator('#lives .lost').count(), crashes);
      }
      await land(page);
      assert.match(await page.locator('#radio').textContent(), /Pip is safe/);
      assert.equal(await href(page.locator('#door-game')), stops[0] + '#landed-0');
      assert.equal(await page.locator('a[href*="gameoflife.digital"]:visible').count(), 0, 'no door from the children\u2019s landing to the adults\u2019 game');
      await page.locator('#again').tap();
      assert.equal(await page.locator('#lives .lost').count(), 0);
      assert.equal(await page.locator('#passed').textContent(), '0 / 7');
      // One boost every 44 animation frames clears the first course.
      for (let i = 0; i < 30 && await page.locator('#passed').textContent() !== '7 / 7'; i++) {
        await page.keyboard.press('Space');
        await page.clock.runFor(704);
      }
      await land(page,true);
      assert.equal(await page.locator('#passed').textContent(), '7 / 7');
      assert.match(await page.locator('#radio').textContent(), /thank you/i);
      assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
      const caught = Number((await page.locator('#caught').textContent()).replace(/\D/g, ''));
      assert.ok(caught > 0, 'presents were caught on the way');
      assert.match(await page.locator('#home-more').textContent(), new RegExp(': ' + caught + '$'));
      await page.locator('#door-game').tap();
      await page.locator('body.kids.has-shell').waitFor();
      assert.equal(page.url(), stops[0], 'the welcome marker is consumed');
    });
    console.log('Script-free routes, assembly, pause, three crashes, rescue, retry and touch flight passed.');

    await check({ viewport: { width: 1280, height: 820 } }, async page => {
      await page.goto(mars + '?slow=1#build'); // Bigger and slower, carried here by the game's own link
      await assemble(page);
      await play(page, 'adults');
      await calmWin(page, 'adults');
      assert.equal(await href(page.locator('#door-second')), 'https://gameoflife.digital/?slow=1#leaderboard');
      await page.locator('#door-games').press('Enter');
      await page.waitForURL('https://gameoflife.digital/?slow=1#games');
    });
    // Young adults fly like adults, and their second door is Pip's rooftop, with its first times.
    await check({ reducedMotion: 'reduce' }, async page => {
      await assemble(page);
      await play(page, 'youngadults');
      await calmWin(page, 'youngadults');
      assert.equal(await href(page.locator('#door-second')), rooftop);
      await page.goto(rooftop);
      assert.equal(await page.locator('#play').isVisible(), true);
      assert.equal(await page.locator('#first-times').isVisible(), false, 'one view at a time');
      await page.locator('.vn-tabs a[href="#first-times"]').press('Enter');
      const firsts = page.locator('#first-times details');
      await firsts.nth(0).locator('summary').press('Enter');
      await firsts.nth(1).locator('summary').press('Enter');
      assert.equal(await page.locator('#first-times details[open]').count(), 1, 'one card open at a time');
      assert.equal(await page.locator('a[href*="wallet"], a[href*="dao"]').count(), 0);
    });
    await check({ reducedMotion: 'reduce' }, async page => {
      await page.locator('#workshop').waitFor();
      assert.equal(await page.locator('.vn-choose').isVisible(), false, 'no age before the rocket');
      await assemble(page);
      await page.locator('#paths').waitFor();
      await page.locator('#rebuild').press('Enter');
      await page.locator('#plan:focus').waitFor();
      assert.equal(await page.locator('#build button:disabled').count(), 0);
      await assemble(page);
      await play(page, 'teens');
      await calmWin(page, 'teens');
      await page.keyboard.press('Escape');
      await page.locator('#arcade').waitFor({ state: 'hidden' });
      assert.equal(await page.evaluate(() => document.activeElement.dataset.key), 'teens');
      await page.goto(mars + '#kids');
      await page.locator('#paths [href="#adults"]').first().waitFor();
      assert.equal(await page.locator('a[href*="gameoflife.digital"]').count(), 0);
      await path(page, 'adults').press('Enter');
      await page.waitForURL(mars + '#adults');
      assert.equal(await page.locator('#arcade').isVisible(), false);
      await play(page, 'adults');
      await page.locator('#open-stop').press('Enter');
      assert.equal(await page.locator('#home-title').textContent(), 'Crash landing!', 'Skip flight leads to the landing');
      assert.equal(await page.locator('#open-stop').isVisible(), false);
      await page.locator('#home-skip').press('Enter');
      await page.locator('#door-games').press('Enter');
      await page.waitForURL(stops[2]);
    });
    await check({}, async page => {
      await assemble(page);
      await page.locator('#paths').waitFor();
      assert.equal(await page.locator('#crew-title').textContent(), 'Rocket ready! How old are you?');
      await path(page, 'kids').click();
      await page.locator('#alignment').waitFor();
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#paths').isVisible(), true, 'Escape at the questions returns to the ages');
      await path(page, 'kids').click();
      await questions(page);
      await page.locator('#cancel').click();
      await page.clock.runFor(3000);
      assert.equal(page.url(), mars + '#crew', 'changing the age adds no history');
      assert.equal(await page.locator('#paths').isVisible(), true);
      await path(page, 'teens').click();
      await questions(page);
      await page.clock.runFor(LAUNCH);
      await page.locator('#steady').click();
      await calmWin(page, 'teens');
      await page.locator('#replay').click();
      assert.equal(await page.locator('#home-title').textContent(), 'Crash landing!', 'the landing can be watched again');
      await page.locator('#home-skip').click();
      await page.locator('#door-menu').click();
      await page.locator('.tour-menu > .tour-btn').click(); // the site's own menu
      await page.locator('#arcade').waitFor({ state: 'hidden' });
      await page.clock.runFor(200);
      assert.equal(page.url(), mars + '#teens');
      await page.locator('.vn-more[aria-expanded=true], .vn-explore[aria-expanded=true]').first().waitFor();
      await page.goto(rocket);
      await page.reload(); // only the part after # changed
      await assemble(page);
      await path(page, 'teens').click();
      await questions(page);
      await page.clock.runFor(1600);
      await page.locator('#skip').click();
      assert.equal(await page.locator('#home-title').textContent(), 'Crash landing!', 'skipping the countdown leads to the landing');
      await page.clock.runFor(6000);
      assert.equal(await page.locator('#mission').textContent(), '4 of 4 · Landed', 'the cancelled launch opens no game later');
      await page.locator('#home-skip').click();
      await page.locator('#door-game').click();
      await page.locator('body.teens.has-shell').waitFor();
      assert.equal(page.url(), stops[1]);
    });
    await check({}, async page => {
      await page.goto(mars + '#adults-shop');
      await page.reload();
      await page.clock.runFor(2300);
      assert.equal(page.url(), mars + '#adults-shop', 'a preferred path never starts a flight');
      assert.equal(await href(path(page, 'teens')), 'https://shop.malign.tech/');
      assert.equal(await href(path(page, 'adults')), 'https://shop.gameoflife.digital/');
      await play(page, 'kids'); // a visit with a destination is played too
      await page.locator('#open-stop').click();
      await page.locator('#home-skip').click();
      assert.equal(await href(page.locator('#door-game')), 'https://shop.malign.me/#landed-0');
      await page.locator('#return').click();
      await page.goto(rocket);
      await page.reload(); // only the part after # changed
      await assemble(page);
      await page.locator('#paths').waitFor();
      assert.equal(await path(page, 'kids').locator('.path-place').isVisible(), true);
      assert.match(await path(page, 'kids').locator('.path-place').textContent(), /Pip’s garden/);
    });
    // Small screens, upright and sideways: the way past the countdown is clear of the bottom bar and the number clear of
    // the ship, and every button of the landing screen is in sight without a scroll.
    for (const viewport of [{ width: 320, height: 568 }, { width: 375, height: 667 }, { width: 667, height: 375 }]) await check({ viewport }, async page => {
      await assemble(page);
      await path(page, 'adults').press('Enter');
      assert.ok(await page.locator('#skip-check').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight), 'the question fits ' + viewport.width + ' by ' + viewport.height);
      await questions(page);
      const box = selector => page.locator(selector).evaluate(el => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      for (let beat = 0; beat < 5; beat++) {
        await page.clock.runFor(700);
        assert.ok((await box('#countdown')).bottom <= (await box('#rocket')).top + 2, 'the number stands above the ship');
        await page.clock.runFor(100);
      }
      const skip = await box('#skip');
      assert.ok(await page.evaluate(({ x, bottom }) => document.elementFromPoint(x, bottom - 4)?.closest('#skip'), skip), 'nothing covers Skip flight');
      await page.clock.runFor(1400);
      await page.locator('#steady').click();
      for (let turn = 0; turn < 7; turn++) await page.locator((await page.locator('#radio').textContent()).includes('is high') ? '#down' : '#up').click();
      await page.clock.runFor(1700);
      await page.locator('#home-skip').click();
      await page.locator('#home-doors').waitFor();
      assert.ok(await page.locator('#arcade').evaluate(() => (document.getElementById('deck')?.lastElementChild?.getBoundingClientRect().bottom ?? 0) <= innerHeight + 1), 'the landing screen fits ' + viewport.width + ' by ' + viewport.height);
    });
    // Pip's doorstep: hello first, then the language. Its address keeps the language on the whole journey.
    await check({ start: mars, languages: true, locale: 'sk' }, async page => {
      const hello = page.locator('#how-are-you');
      assert.equal(await hello.textContent(), 'Ahoj! Ako sa máš?');
      assert.equal(await page.locator('#workshop').isVisible(), false);
      assert.equal(await page.locator('#doorstep-languages input').count(), 35);
      // Every hello takes the same room, so the list never moves under a finger.
      assert.equal(await page.evaluate(async () => {
        const { GREETINGS } = await import('/doorstep.js'), ask = document.getElementById('how-are-you'), list = document.getElementById('doorstep-play');
        const before = ask.textContent, tops = Object.values(GREETINGS).map(hello => { ask.textContent = hello; return Math.round(list.getBoundingClientRect().top); });
        ask.textContent = before;
        return new Set(tops).size;
      }), 1, 'Play stays where it is');
      assert.deepEqual(await page.locator('#doorstep-languages label').evaluateAll(all => all.slice(0, 2).map(b => b.dataset.language)), ['sk', 'en']);
      await page.clock.runFor(5000);
      assert.equal(await hello.textContent(), 'Ahoj! Ako sa máš?', 'one hello, in the visitor’s own language');
      const flag = page.locator('#doorstep-flag');
      await flag.tap();
      const play = page.locator('#doorstep-play');
      await page.locator('[data-language=ar]').tap();
      assert.equal(await hello.getAttribute('dir'), 'rtl');
      assert.equal(await play.textContent(), 'العب');
      await flag.tap();
      await page.locator('[data-language=ar] input').press('ArrowDown'); // the arrows go through the list, Tab goes to Play
      assert.equal(await page.locator('#doorstep-languages :checked').count(), 1);
      await page.locator('[data-language=de]').tap();
      assert.equal(await play.textContent(), 'Spielen');
      await page.clock.runFor(5000);
      assert.equal(page.url(), mars, 'a tap only marks the language');
      assert.equal(await page.evaluate(() => localStorage.length), 0, 'nothing is kept before Play');
      await play.tap();
      await page.waitForURL(mars + 'de/');
      await page.locator('html[lang=de]').waitFor({ state: 'attached' });
      await page.locator('#workshop').waitFor();
      assert.equal(await page.locator('#doorstep').isVisible(), false);
      await assemble(page);
      assert.equal(page.url(), mars + 'de/#crew');
      await path(page, 'kids').press('Enter');
      await page.locator('#skip-check').press('Enter');
      await page.locator('#skip').press('Enter');
      await page.locator('#home-skip').press('Enter');
      await page.locator('#door-game').press('Enter');
      await page.waitForURL('https://malign.me/de/');
      await page.locator('html[lang=de]').waitFor({ state: 'attached' });
      await page.goto(mars + 'en/#game');
      await page.locator('#paths').waitFor();
      assert.equal(await page.locator('html').getAttribute('lang'), 'en', 'the address speaks before the kept choice');
      await page.locator('.vn-flag').click();
      await page.locator('.vn-language-dialog [lang=sk]').click();
      await page.waitForURL(mars + 'sk/#game');
    });
    await check({ start: mars, languages: false }, async page => {
      await page.locator('#doorstep-flag').tap();
      await page.locator('[data-language=sk]').tap();
      await page.locator('#doorstep-play').tap();
      await page.waitForURL(rocket);
      await page.locator('html[lang=sk]').waitFor({ state: 'attached' });
      await page.locator('#workshop').waitFor(); // an older server keeps plain addresses
    });
    await check({ reducedMotion: 'reduce' }, async page => {
      await page.goto(mars + '#kids');
      await page.locator('.family-link').tap();
      await page.locator('#give-heart').waitFor();
      assert.equal(page.url(), mars + 'family.html#view-kids');
      assert.equal(await page.locator('a[href*="gameoflife.digital"]').count(), 0);
      const hearts = () => page.locator('.tag p').evaluateAll(rows => rows.map(row => row.children.length)); // Dad, the little one, Mom
      const waiting = page.locator('#wishes button');
      assert.deepEqual(await hearts(), [2, 0, 1]);
      // One heart and its wish: level, and won only when the wish is done.
      await page.locator('#give-heart').tap();
      assert.deepEqual(await hearts(), [1, 1, 1]);
      assert.equal(await page.locator('#family-board.balanced').count(), 0);
      await waiting.tap();
      await page.locator('#family-board.balanced').waitFor();
      await page.locator('#next-round').tap();
      // The second round: a wish to do and no heart, until a parent gives one.
      assert.deepEqual(await hearts(), [1, 0, 2]);
      assert.equal(await waiting.isDisabled(), true);
      await page.locator('#give-heart').tap();
      assert.equal(await waiting.first().isDisabled(), false);
      await page.locator('#undo-heart').tap();
      assert.deepEqual(await hearts(), [1, 0, 2]);
      await page.locator('#switch-group').tap();
      assert.equal(await page.locator('#family-board.has-pet').count(), 1);
      await page.locator('#undo-heart').tap();
      assert.equal(await page.locator('#family-board.has-pet').count(), 0);
      await page.locator('#give-heart').tap();
      await page.locator('#start-again').tap();
      assert.deepEqual(await hearts(), [1, 0, 2]);
      assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
      await page.locator('#back-mars').tap();
      await page.waitForURL(mars + '#kids');
      await page.goBack();
      await page.locator('#give-heart').waitFor();
      assert.equal(await page.locator('#undo-heart').isDisabled(), true);
    });
    assert.deepEqual(errors, []);
    console.log('Bigger and slower, reduced motion, step-by-step flight, age gate, cancel and skip passed.');
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
