// Optional QA: node scripts/check-workshop.cjs with Playwright and Chromium. Local files only.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');

async function openLocal(browser, width, height, origin, home) {
  const phone = width < 860, errors = [];
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: phone, isMobile: phone,
    locale: 'en', reducedMotion: 'reduce', serviceWorkers: 'block' });
  page.setDefaultTimeout(5000);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin === origin && request.method() === 'GET' && /^\/(?:[\w.-]+\.(?:html|css|js|woff2|svg|webp))?$/.test(url.pathname)) {
      // Games 8 to 12 come from the game's folder, as the garden and workshop hosts serve them (deploy/vps-setup.sh @arcade).
      const name = url.pathname.slice(1) || home;
      const file = join(__dirname, '..', /^arcade-(?:falling|beat|mail|comet|seed)\.(?:js|css)$/.test(name) ? 'public' : 'playground', name);
      if (existsSync(file)) return route.fulfill({ path: file });
    }
    errors.push('Unexpected request to ' + url.origin + url.pathname);
    return route.abort();
  });
  await page.goto(origin + '/');
  return { page, phone, errors };
}

async function checkPostcard(browser, width, height, origin) {
  const { page, errors } = await openLocal(browser, width, height, origin, 'ideas.html');
  await page.locator('#make-card').waitFor();
  assert.equal(await page.locator('#sketch [role=gridcell]').count(), 64);
  assert.equal(await page.locator('#sticker-pick input').count(), 12);
  await page.locator('#sketch [role=gridcell]').first().press('Space');
  await page.evaluate(() => {
    const ctx = document.querySelector('#postcard').getContext('2d');
    const draw = ctx.fillText.bind(ctx);
    window.testLines = [];
    ctx.fillText = (...args) => {
      const [text, x, y] = args;
      if (x === 430 && y > 200 && y < 510) window.testLines.push(text);
      return draw(...args);
    };
  });
  const sentence = 'X'.repeat(137) + '✨🪐';
  await page.locator('#idea-words').fill(sentence);
  assert.equal(await page.locator('#word-count').textContent(), '140 / 140');
  await page.locator('#make-card').press('Enter');
  await page.locator('#save-card:focus').waitFor();
  assert.equal(await page.evaluate(() => window.testLines.join('')), sentence);
  assert.equal(await page.locator('#save-card').evaluate(link => link.href.startsWith('blob:')), true);
  await page.locator('#idea-words').fill('A new shape');
  assert.equal(await page.locator('#save-card').getAttribute('href'), null);
  await page.locator('#new-idea').press('Enter');
  assert.equal(await page.locator('#idea-kinds :checked:focus').count(), 1);
  assert.equal(await page.locator('#word-count').textContent(), '0 / 140');
  assert.equal(await page.locator('a[href*="support.html"],a[href*="#donate"],a[href*="gameoflife.digital"]').count(), 0);
  assert.deepEqual(await page.context().storageState(), { cookies: [], origins: [] });
  assert.equal(await page.evaluate(() => sessionStorage.length), 0);
  assert.deepEqual(errors, []);
  await page.close();
}

// The page is cut into views, one at a time (shell.js).
const view = (page, name) => page.locator(`.vn-tabs a[href="#${name}"]`).press('Enter');
// The page's own board is one of them. The game's menu leads there too.
async function openOwnBoard(page, kids) {
  assert.equal(await page.locator('.own-board').isVisible(), false, 'the shared world stands alone at first');
  await page.locator('.sw-menu-key').press('Enter');
  await page.getByRole('link', { name: kids ? 'Your own garden' : 'Practice board', exact: true }).press('Enter');
  await page.locator('.toy-stops').waitFor();
}

async function openToy(browser, width, height, kids = false) {
  const { page, phone, errors } = await openLocal(browser, width, height,
    kids ? 'https://malign.tech/garden/' : 'https://malign.tech', kids ? 'kids.html' : 'teens.html');
  await page.locator('.sw-board').waitFor();
  const world = await page.locator('.sw-board').boundingBox();
  await openOwnBoard(page, kids);
  if (width <= height) {
    // The shared world's board comes first: all of it stands above the bottom bar. The page's own board opens from the menu.
    const bottom = await page.locator('.vn-hud').boundingBox();
    assert.ok(world.y + world.height <= bottom.y + 1, `the whole board stands above the bar on ${width}×${height} at ${page.url()} (${world.y + world.height} vs ${bottom.y})`);
    await page.locator('.own-board').evaluate(el => scrollTo(0, el.getBoundingClientRect().top + scrollY - 80));
    const first = page.locator(kids ? '.toy-stops .toy-stop' : '.toy-stops .toy-stop:first-child');
    for (const box of await first.evaluateAll(list => list.map(b => b.getBoundingClientRect().toJSON()))) {
      assert.ok(box.bottom < bottom.y, `Pip's first step on ${width}×${height} at ${page.url()} (${box.bottom} vs ${bottom.y})`);
      assert.ok(box.right <= width, `Pip's first step fits ${width} wide`);
    }
    assert.equal(await first.evaluateAll(list => list.every(b => b.scrollWidth <= b.clientWidth + 1 && b.scrollHeight <= b.clientHeight + 1)), true, 'no cut-off words');
    await view(page, 'how-to-play');
    assert.equal(await page.locator('.welcome:not([hidden])').evaluate(w => [...w.querySelectorAll('*')].every(e => e.getBoundingClientRect().right <= w.getBoundingClientRect().right + 1)), true, 'the welcome fits its card');
    if (kids) {
      // A quick seed brings the board and Wake it up into view together.
      await page.locator('#quick-seeds button').first().click();
      await page.waitForTimeout(400);
      const play = await page.locator('#play').boundingBox();
      assert.ok(play.y >= 0 && play.y + play.height < bottom.y, `Wake it up on ${width}×${height} at ${page.url()} (${play.y + play.height} vs ${bottom.y})`);
      const planted = await page.locator('#board').boundingBox(), top = await page.locator('.vn-top').boundingBox();
      assert.ok(planted.y >= top.y + top.height - 1 && planted.y + planted.height <= bottom.y, `the planted animal is in view on ${width}×${height} at ${page.url()} (${planted.y} to ${planted.y + planted.height})`);
      await page.locator('#clear').click();
      await page.evaluate(() => scrollTo(0, 0));
    }
  }
  assert.equal(await page.locator('a[href*="support.html"],a[href*="#donate"],a[href*="/api/"]').count(), 0);
  const guide = kids ? '#garden-guide' : '#workshop-guide';
  await view(page, 'how-to-play');
  assert.equal(await page.locator(guide + '[open]').isVisible(), true);
  assert.equal(await page.locator('.vn-tabs a:focus[aria-current]').count(), 1);
  await page.locator(guide + ' [data-jump="board"]').press('Enter');
  assert.equal(await page.locator('#board:focus, #board :focus').count(), 1);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  return { page, phone, errors };
}

async function checkGarden(browser, width, height) {
  const { page, errors } = await openToy(browser, width, height, true);
  await page.locator('[data-jump="seeds-title"]').press('Enter');
  assert.equal(await page.locator('#seeds-title:focus').count(), 1);
  await page.locator('#seeds .seed').first().press('Enter');
  assert.equal(await page.locator('#seeds .is-planted:focus').count(), 1);
  await page.locator('.toy-tools [data-jump="board"]').first().press('Enter');
  assert.equal(await page.locator('#board:focus').count(), 1);
  await page.locator('#clear').press('Enter');
  await page.locator('.player-add').press('Enter');
  assert.equal(await page.locator('.player[aria-pressed=true]:focus').count(), 1);
  // The Block is still after one tick. A Blinker runs the first step's six generations.
  await page.locator('.shape').filter({ hasText: 'Blinker' }).press('Enter');
  assert.equal(await page.locator('#board:focus').count(), 1);
  for (let step = 0; step < 6; step++) {
    assert.equal(await page.locator('#step').isEnabled(), true);
    await page.locator('#step').press('Enter');
  }
  assert.equal(await page.locator('#grow:focus').count(), 1);
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#board:focus').count(), 1);
  assert.match(await page.locator('#progress').innerText(), /Step 2\/5/);
  assert.deepEqual(await page.context().storageState(), { cookies: [], origins: [] });
  assert.equal(await page.evaluate(() => sessionStorage.length), 0);
  await view(page, 'worlds');
  await page.locator('#keep').press('Enter');
  await page.reload();
  assert.equal(await page.locator('.vn-tabs a[aria-current]').getAttribute('href'), '#worlds', 'a reload keeps the view');
  await page.locator('#kept .btn.go').press('Enter');
  assert.equal(await page.locator('#board:focus').count(), 1);
  assert.match(await page.locator('#progress').innerText(), /Step 2\/5/);
  await view(page, 'worlds');
  const ask = page.locator('.kept-action summary');
  await ask.press('Enter');
  await page.locator('.kept-action button').first().press('Enter');
  assert.equal(await page.locator('.kept-action summary:focus').count(), 1);
  await ask.press('Enter');
  await page.locator('.kept-action .cancel').press('Enter');
  assert.equal(await page.locator('#keep:focus').count(), 1);
  assert.equal(await page.evaluate(() => localStorage.length), 0);
  assert.deepEqual(errors, []);
  await page.close();
}

async function check(browser, width, height) {
  const { page, phone, errors } = await openToy(browser, width, height);
  await view(page, 'puzzles');
  // Voice control finds a button by the words on it, so each station's spoken name is its visible one.
  assert.equal(await page.getByRole('button', { name: '01 Rat', exact: true }).count(), 1);
  const { stationOn } = await import('../playground/season.js'); // Pip moved on to the Horse on 25 December 2026
  const pip = stationOn();
  assert.equal(await page.getByRole('button', { name: `${String(pip.at).padStart(2, '0')} ${pip.animal} Pip is here`, exact: true }).count(), 1);
  await page.locator('#stations .station').nth(1).press('Enter');
  assert.equal(await page.locator('#goal-title:focus').count(), 1);
  assert.equal(await page.locator('#station-task').textContent(), await page.locator('#goal-task').textContent());
  await page.locator('#goal [data-jump="board"]').press('Enter');
  assert.equal(await page.locator('#board :focus').count(), 1);
  await page.locator('#station-now').press('Enter');
  assert.equal(await page.locator('#goal-title:focus').count(), 1);
  await view(page, 'experiment');
  await page.locator('[data-jump="patterns-title"]').press('Enter');
  assert.equal(await page.locator('#patterns-title:focus').count(), 1);
  const frame = page.locator('#board-window'), zoom = page.locator('#board-zoom');
  const map = page.locator('#board-map');
  const squares = page.getByRole('gridcell');
  const state = () => page.evaluate(() => [document.querySelector('#generation').textContent,
    ...Array.from(document.querySelectorAll('.square.on'), cell => cell.dataset.i)]);
  const fits = () => frame.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight);
  const scroll = () => frame.evaluate(el => [el.scrollLeft, el.scrollTop]);
  // The marker follows the viewport, including after a keyboard jump or a touch pan.
  const markerMatches = () => page.waitForFunction(() => {
    const el = document.getElementById('board-window'), mark = document.getElementById('board-area').style;
    const near = (value, fraction) => Math.abs(parseFloat(value) / 100 - fraction) < 0.001;
    return near(mark.left, el.scrollLeft / el.scrollWidth) && near(mark.top, el.scrollTop / el.scrollHeight)
      && near(mark.width, el.clientWidth / el.scrollWidth) && near(mark.height, el.clientHeight / el.scrollHeight);
  });
  const visible = cell => cell.evaluate(el => {
    const box = el.closest('#board-window').getBoundingClientRect(), rect = el.getBoundingClientRect();
    return rect.left >= box.left && rect.right <= box.right && rect.top >= box.top && rect.bottom <= box.bottom;
  });
  await page.locator('.shape').filter({ hasText: 'Glider' }).click();
  await page.locator('#step').click();
  const before = await state();
  assert.equal(before[0], '1');
  assert.equal(await squares.count(), 256);
  assert.ok(await fits());
  assert.ok(await map.isHidden());
  await zoom.evaluate(el => el.scrollIntoView());
  if (phone) await zoom.tap(); else await zoom.press('Enter');
  assert.ok(await page.getByRole('button', { name: 'Fit board' }).isVisible());
  assert.ok(await squares.evaluateAll(cells => cells.every(cell => cell.clientWidth >= 44 && cell.clientHeight >= 44)));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.ok((await scroll()).every(n => n > 0), 'first zoom shows the centre');
  assert.ok(await map.isVisible());
  await markerMatches();
  if (phone) {
    // Use real browser touch scrolling. Swiping across cells must not draw on them.
    const cdp = await page.context().newCDPSession(page);
    const box = await frame.boundingBox(), [x, y] = await scroll();
    for (let i = 0; i <= 8; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart',
        touchPoints: [{ x: box.x + box.width / 2 + 40 - 10 * i, y: box.y + box.height / 2 + 40 - 10 * i }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForFunction(([x, y]) => {
      const el = document.querySelector('#board-window');
      return el.scrollLeft > x && el.scrollTop > y;
    }, [x, y]);
  }
  assert.deepEqual(await state(), before);
  await zoom.focus();
  for (const key of ['Tab', 'ArrowLeft', 'ArrowUp']) await page.keyboard.press(key);
  const corner = squares.last();
  assert.ok(await corner.evaluate(cell => cell === document.activeElement));
  assert.ok(await visible(corner), 'keyboard reveals the wrapped corner');
  await markerMatches();
  await page.keyboard.press('Space');
  assert.match(await corner.getAttribute('aria-label'), /Row 16, square 16: alive/);
  const after = await state();
  await zoom.press('Enter');
  assert.ok(await fits());
  assert.ok(await map.isHidden());
  assert.deepEqual(await state(), after);
  await zoom.press('Enter');
  assert.ok(await visible(corner), 'return to the same part of the board');
  if (phone) await corner.tap(); else await corner.click();
  assert.match(await corner.getAttribute('aria-label'), /square 16: empty/);
  // After a run: what the world does, the way back to the drawing, and a puzzle that still counts the start.
  const fact = page.locator('#world-fact'), rewind = page.locator('#rewind');
  await page.locator('.shape').filter({ hasText: 'Blinker' }).press('Enter');
  assert.ok(await rewind.isHidden(), 'nothing to go back to before the first step');
  await page.locator('#step').press('Enter');
  assert.match(await fact.innerText(), /^A loop: it repeats\. Generations in one round: 2\.$/);
  await rewind.press('Enter');
  assert.equal(await page.locator('#play:focus').count(), 1);
  assert.equal(await page.locator('#generation').textContent(), '0');
  assert.equal(await page.locator('.square.on').count(), 3);
  assert.equal(await fact.textContent(), '');
  await view(page, 'puzzles');
  await page.locator('#pip-puzzle').press('Enter');
  assert.match(await page.locator('#goal-title:focus').innerText(), new RegExp('^Station ' + String(pip.at).padStart(2, '0')));
  await page.locator('#stations .station').nth(5).press('Enter'); // the Snake's puzzle is solved below
  if (width >= 1024) {
    const [goal, board] = [await page.locator('#goal').boundingBox(), await page.locator('#board-window').boundingBox()];
    assert.ok(goal.x >= board.x + board.width, 'the puzzle stands beside the board on a wide screen');
  }
  assert.ok(await page.locator('#next-puzzle').isHidden());
  await page.locator('#clear').press('Enter');
  for (const i of [0, 1, 16]) await squares.nth(i).press('Space');
  await page.locator('#step').press('Enter');
  assert.match(await fact.innerText(), /^A still life/);
  await page.locator('#check').press('Enter');
  assert.match(await page.locator('#goal-said').innerText(), /^Solved!/, 'the start counts after the board has moved on');
  assert.equal(await page.locator('#goal .go:visible').count(), 1, 'one green button in the puzzle');
  await page.locator('#next-puzzle').press('Enter');
  assert.match(await page.locator('#goal-title:focus').innerText(), /^Station 07/);
  assert.ok(await page.locator('#next-puzzle').isHidden());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(await page.context().storageState(), { cookies: [], origins: [] });
  assert.equal(await page.evaluate(() => sessionStorage.length), 0);
  assert.deepEqual(errors, []);
  await page.close();
}

async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  try {
    for (const [width, height] of [[320, 568], [390, 844], [728, 390], [1200, 900]]) {
      await checkGarden(browser, width, height);
      await check(browser, width, height);
    }
    await checkPostcard(browser, 320, 568, 'https://shop.malign.me');
    await checkPostcard(browser, 1280, 900, 'https://shop.malign.tech');
    console.log('Garden and workshop passed at four sizes, plus local postcards on both youth shops.');
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
