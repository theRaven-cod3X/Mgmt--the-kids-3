// Optional local check. node scripts/check-city.cjs pictures [390x844] [craft]
// Each invocation uses a fresh loopback port and an isolated browser context.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '../tools/dukat-chain/cmd/dukat-wallet/page');
const sizes = ['320x640', '390x844', '568x320', '1280x800'];
const csp = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

// The longest news that can stand above a line of the dog or the cat.
const NEWS = { sent: 'Your dog sits down in the middle of the street. Everybody goes home. The city is quiet for a day.', press: 'Stray dog. It sits at a door and looks hungry. It has eaten twice.' };

// Stand-in saves for the camera, made with the normal placement checks. No testing door in the page.
async function examples() {
  const load = name => import(pathToFileURL(path.join(root, name)));
  const { fresh, restore, build, joined, feast, people, holds } = await load('city-rules.js');
  const { folkOf, stir } = await load('folk.js');
  const { judge, polisOf } = await load('polis.js');
  const c = fresh();
  folkOf(c, 137); polisOf(c);
  const saves = {};
  const save = name => {
    const text = JSON.stringify(c);
    assert.deepEqual(restore(text), JSON.parse(text), name);
    saves[name] = text;
  };
  save('new');
  const put = (kind, x, y) => {
    for (const g in c.goods) c.goods[g] = 300;
    assert.equal(build(c, kind, x, y), null, `${kind} at ${x},${y}`);
    const i = c.items.at(-1);
    i.left = 0;
    return i;
  };
  const settle = () => c.items.filter(i => i.kind === 'home').forEach(i => { i.people = holds(c, i); i.mood = 84; });
  for (const [x, y] of [[57, 41], [54, 44], [57, 44], [52, 49], [55, 49], [51, 52], [56, 52]]) put('home', x, y);
  put('orchard', 54, 52);
  put('well', 51, 39);
  put('farm', 45, 66);
  put('camp', 26, 39);
  put('quarry', 29, 12);
  for (let x = 51; x < 76; x++) put('road', x, 48);
  for (let y = 55; y < 96; y++) put('road', 50, y);
  c.done = ['farm', 'work', 'village'];
  c.best = 1;
  c.minutes = (7 * 24 + 11) * 60;
  settle();
  assert.ok(people(c) >= 30 && people(c) < 100, people(c));
  const brewery = put('brewery', 46, 51);
  put('granary', 46, 57);
  const quay = put('quay', 76, 47);
  assert.ok(joined(c).has(quay.id));
  stir(c);
  save('village');
  for (const [x, y] of [[41, 44], [41, 47], [38, 44], [38, 47]]) put('home', x, y);
  put('toll', 49, 80); put('tower', 66, 47);
  for (let y = 38; y < 47; y++) put('wall', 67, y);
  for (let y = 50; y < 60; y++) put('dike', 67, y);
  for (let x = 34; x < 44; x++) put('spikes', x, 52);
  c.minutes = (14 * 24 + 16) * 60;
  c.best = 2;
  settle();
  put('shrine', 53, 36);
  put('masks', 59, 54);
  put('moot', 36, 56);
  put('farm', 51, 66).beast = true;
  stir(c);
  judge(c); c.polis.verdict.bad = ['shut'];
  c.polis.mess = { kind: 'stall', until: c.minutes + 900, fish: 0, seen: false };
  save('town'); c.polis.mess = null;
  c.polis.verdict.read = true;
  assert.equal(feast(c), null);
  save('festival');
  c.party = 0;
  c.polis.trouble = { kind: 'water', day: 16, yield: false };
  c.polis.asks = [{ kind: 'born', x: 60, y: 44 }];
  save('water');
  c.polis.trouble = null; c.polis.asks = [];
  const homes = c.items.filter(i => i.kind === 'home');
  for (const i of homes.slice(0, 3)) i.mood = 12;
  brewery.hurt = 480;
  save('angry');
  brewery.hurt = 0;
  settle();
  c.minutes = (14 * 24 + 22) * 60;
  save('night');
  c.minutes = (21 * 24 + 9) * 60;
  c.polis.flood = c.minutes + 300;
  save('winter');
  // The first set of crafts: everything stands, one step is being learned, one is open, one waits for another.
  const { suggestion } = await load('city-view.js'), { fit } = await load('city-rules.js'), { STEPS, learn, serve: use } = await load('craft.js');
  c.polis.flood = 0; c.minutes = (15 * 24 + 13) * 60; c.known = Object.keys(STEPS);
  for (const kind of ['mill', 'bakehouse', 'sawmill', 'smithy', 'smokehouse', 'academy', 'sports', 'lodge']) { for (const g in c.goods) c.goods[g] = 300; const at = suggestion(c, kind); assert.ok(at, kind); put(kind, ...fit(c, kind, at.x, at.y)); }
  c.known = ['wheel', 'oven', 'graft'];
  for (const g in c.goods) c.goods[g] = 120;
  c.goods.boards = c.goods.tools = 0; c.goods.cakes = 8;
  assert.equal(learn(c, 'saw'), null); c.study.left = 200; use(c, 1, []); assert.ok(c.items.some(i => i.kind === 'academy' && i.open));
  stir(c);
  save('craft');
  // Expeditions: a yard with units at home, a company that has just left, and one that is back.
  const { depart, march, units } = await load('journey.js');
  c.study = undefined; c.known = Object.keys(STEPS); for (const g in c.goods) c.goods[g] = 300;
  for (const kind of ['armoury', 'provisions', 'drill']) { const at = suggestion(c, kind); assert.ok(at, kind); put(kind, ...fit(c, kind, at.x, at.y)); }
  for (const g in c.goods) c.goods[g] = 120;
  for (const i of c.items) if (i.kind === 'home') { i.people = 9; i.mood = 80; }
  c.band = [{ kind: 'scouts' }, { kind: 'guards' }, { kind: 'guards', rest: 900 }]; assert.ok(units(c) >= 4, 'people for four units');
  stir(c); save('journey');
  assert.equal(depart(c, { goal: 'village', units: { scouts: 1, guards: 1 }, spare: 2, order: 'safe' }), null); c.trip.clock = 45; save('march');
  while (c.trip) { c.minutes += 1440; march(c, 1440, []); } save('back');
  // A stronghold: the council wishes something, some wishes came true, and the temple waits for its second part.
  c.best = 3; c.tale = undefined; c.polis.log = c.polis.log.slice(-6); for (const g in c.goods) c.goods[g] = 300;
  const { KINDS } = await load('city-rules.js'), high = suggestion(c, 'temple'); assert.ok(high, 'temple');
  const temple = put('temple', ...fit(c, 'temple', high.x, high.y)); temple.paid = 1; temple.left = KINDS.temple.time * 2 / 3;
  c.goods.boards = 90; c.minutes = Math.floor(c.minutes / 1440) * 1440 + 13 * 60; const day = c.minutes / 1440 | 0;
  c.polis.council = { day, offer: ['bread', 'feast', 'calm'], pick: null, won: ['wells', 'lights', 'bridge', 'winter', 'cakes'].map((id, k) => ({ id, day: day - 9 + k })) };
  c.polis.fair = { held: 4, took: 212, until: 0 };
  stir(c); save('wishes');
  // The twelve animals of the zodiac: eleven are here in the year of the tiger, and the pig comes in the morning.
  const { RACE, spot, yearOf } = await load('guests.js');
  c.polis.council = undefined; c.minutes = (57 * 24 + 6) * 60 - 5; c.polis.guests = { here: RACE.slice(0, 11), next: 1 }; assert.equal(yearOf(c), 'tiger');
  for (const a of [...RACE, 'ring']) assert.ok(spot(c, a), `a place for the ${a}`);
  stir(c); save('zodiac');
  return { saves, quay: quay.id };
}
module.exports = { examples };

function serve(req, res) {
  const name = new URL(req.url, 'http://localhost').pathname.slice(1);
  const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
  const type = mime[path.extname(name)];
  if (req.method !== 'GET' || !type || !/^(rules\/)?[\w-]+\.\w+$/.test(name) || !fs.existsSync(path.join(root, name))) {
    res.writeHead(404).end(); return;
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Security-Policy': csp });
  res.write(fs.readFileSync(path.join(root, name)));
  if (name === 'city.css') res.write('\n:root { font-size: 20px }');
  res.end();
}

// Count actual paint operations including offscreen canvases, and time the entire animation callback.
// A first paint or rebuilding terrain after a camera change has a separate budget.
// Measured on a laptop: 110 to 240 ms alone, up to 430 ms with four sizes side by side.
function instrument(saves) {
  const scene = new URL(location.href).searchParams.get('scene');
  const refill = sessionStorage.getItem('refill'); sessionStorage.removeItem('refill');
  if (refill) localStorage.setItem('dukat-city-to-try', refill);
  if (scene) { localStorage.clear(); localStorage.setItem('dukat-city-to-try', saves[scene]); }
  localStorage.setItem('dukat-city-wishes', JSON.stringify({ motion: true }));
  if (!sessionStorage.getItem('ask')) localStorage.setItem('dukat-soul', '{"animal":null,"plays":false}'); // the question for the birth date has a check of its own
  window.framesDrawn = [];
  let calls = 0, stage = 0, terrain = 0;
  const proto = CanvasRenderingContext2D.prototype;
  for (const key of ['fill', 'stroke', 'drawImage', 'fillRect', 'fillText', 'clearRect']) {
    const paint = proto[key];
    proto[key] = function (...args) {
      calls++;
      if (this.canvas.id === 'stage') stage++;
      if (key === 'fillRect' && !this.canvas.id && this.canvas.width > innerWidth && args[2] >= innerWidth) terrain++; // the ground of a whole window
      return paint.apply(this, args);
    };
  }
  const frame = requestAnimationFrame.bind(window);
  window.requestAnimationFrame = fn => frame(time => {
    const start = performance.now(), before = calls, main = stage, ground = terrain;
    fn(time);
    if (calls > before) window.framesDrawn.push({ ms: performance.now() - start, calls: calls - before, stage: stage - main, cold: terrain > ground });
  });
  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('stage').dispatchEvent(new KeyboardEvent('keydown', { key: 'p' }));
  });
}
async function check(browser, origin, folder, size, { saves, quay }) {
  const [width, height] = size.split('x').map(Number);
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers: 'block' }), page = await context.newPage();
  page.setDefaultTimeout(3500);
  const errors = [], frames = [];
  let count = 0;
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => { if (e.type() === 'error') errors.push(e.text()); });
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin && url.pathname === '/api/realm/scene') { // stands in for a Pip that picks the last line and adds words, which nobody may see
      const asked = route.request().postDataJSON(); assert.equal(asked.written, true);
      return route.fulfill({ json: { move: asked.moves.at(-1).id, words: 'Words of its own.' } });
    }
    if (url.origin === origin) return route.continue();
    errors.push(url.origin); return route.abort();
  });
  await page.addInitScript(instrument, saves);
  const click = selector => page.locator(selector).click();
  const key = name => page.keyboard.press(name);
  const settle = () => page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  const flush = async () => {
    const rows = await page.evaluate(() => window.framesDrawn.splice(0));
    for (const row of rows) {
      // Whole ground, a building or a piece of ground drawn for the first time, and every other frame.
      row.first = !row.cold && row.calls - row.stage > 2000;
      assert.ok(row.ms <= (row.cold ? 500 : row.first ? 120 : 45), `${size} slow frame ${JSON.stringify(row)}`);
      frames.push(row);
    }
    assert.deepEqual(errors, []);
  };
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const shot = async name => {
      // New models are drawn over a few frames. The picture is whole when no frame follows for a while.
      await page.evaluate(async () => {
        for (let had = -1, turns = 0; had !== window.framesDrawn.length && turns < 60; turns++) {
          had = window.framesDrawn.length;
          await new Promise(resolve => setTimeout(resolve, 100));
        }
      });
      await settle();
      // A screenshot leaves an empty style attribute on inputs. The page itself sets none.
      const problems = await page.evaluate(() => {
        const issues = [];
        if (document.querySelector('[style]:not([style=""]),script:not([src])')) issues.push('inline style or script');
        const dialog = document.querySelector('dialog[open]');
        const scope = dialog || document;
        if (getComputedStyle(document.documentElement).fontSize !== '20px') issues.push('small print');
        for (const e of document.querySelectorAll('html,body,main,dialog[open],.card,.notes,.bar,.dock,.tray,.walk,.stores,dialog[open] li,.guide')) {
          if (e.scrollWidth > e.clientWidth + 1) issues.push('sideways ' + (e.id || e.className || e.tagName));
        }
        for (const e of scope.querySelectorAll('button,a,input,summary,#stage,#mini,[role=button]')) {
          const r = e.getBoundingClientRect();
          if (!e.getClientRects().length) continue;
          if (e.tagName === 'BUTTON' && e.scrollHeight > e.clientHeight + 1) issues.push('cut off ' + (e.id || e.textContent));
          if (Math.min(r.width, r.height) < 44) issues.push('small ' + (e.id || e.textContent) + ' ' + r.width + '×' + r.height);
          if (r.left < -1 || r.right > innerWidth + 1) issues.push('outside ' + (e.id || e.textContent));
        }
        return issues;
      });
      assert.deepEqual(problems, [], size + ' ' + name + ' ' + problems.join(', '));
      await page.screenshot({ path: path.join(folder, `${size}-${colorScheme}-${name}.png`) });
      count++;
      await flush();
    };
    for (const scene of Object.keys(saves)) {
      await page.goto(origin + '/city.html?scene=' + scene);
      await page.waitForFunction(() => window.framesDrawn.some(f => f.stage));
      assert.match(await page.getAttribute('#pace', 'aria-label'), /paused/);
      await shot(scene);
      await page.waitForTimeout(110);
      assert.equal(await page.evaluate(() => window.framesDrawn.length), 0, 'idle drawing');
      if (scene === 'new') {
        await click('#hide-tip'); await key('Enter');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'suggest');
        await key('Enter'); await shot('preview');
        await key('Escape'); await click('#suggest'); await key('Enter');
        // Pip shows the whole road next, and one press builds it. A second quick press costs nothing.
        assert.match(await page.textContent('#next'), /road from the field/); await click('#suggest'); await shot('road');
        const plots = () => page.evaluate(() => { dispatchEvent(new Event('pagehide')); const c = JSON.parse(localStorage.getItem('dukat-city-to-try')); return [c.items.filter(i => i.kind === 'road').length, c.goods.stone]; });
        const [bare] = await plots(); await page.evaluate(() => { const b = document.getElementById('do'); b.click(); b.click(); });
        const [laid, stone] = await plots(); assert.ok(laid > bare + 5); await page.waitForTimeout(300); assert.deepEqual(await plots(), [laid, stone]); await shot('road-laid'); await key('Escape');
        await click('#dock button:nth-child(3)'); await shot('food');
        await click('#dock button:nth-child(3)');
        await click('#menu'); await shot('menu'); await click('#again'); await shot('reset'); await key('Escape');
        for (const id of ['set', 'help']) {
          await click('#menu'); await click(`[data-open="${id}-box"]`); await shot(id);
          if (id === 'set') assert.ok(await page.isDisabled('#set-motion'));
          await key('Escape');
        }
      }
      if (scene === 'town') {
        await click('#speech'); await shot('verdict'); await key('Escape');
        assert.ok(!await page.isVisible('#speech'), 'the sign goes once the verdict is read');
        await page.waitForFunction(() => document.activeElement.id === 'hall', null, { timeout: 3000 }); // the keyboard goes on at the city hall
        await click('#fuss'); await shot('mischief'); assert.equal(await page.locator('#strays li').count(), 6);
        await click('#send-dog'); await shot('dog-sent'); assert.match(await page.textContent('#talk-does'), /^Your dog barks once/); assert.equal(await page.textContent('#talk-line'), 'Order is back. You may pet me now.'); assert.ok(!await page.isVisible('#fuss'));
        await click('#menu'); await click('#menu-box [data-open="role-box"]'); await shot('roles'); assert.equal(await page.locator('#roles > li').count(), 5);
        await click('[data-role="judge"]'); assert.match(await page.textContent('#role-word'), /you are the judge/);
        await page.waitForFunction(() => document.activeElement.dataset.role === 'judge'); await shot('role-judge'); await key('Escape');
        await click('#hall'); await page.locator('#next-size').scrollIntoViewIfNeeded(); await shot('both-conditions'); assert.equal(await page.locator('#next-size li').count(), 2, 'people and crafts'); await key('Escape');
        for (const id of ['hall', 'goals', 'stores']) { await click('#' + id); await shot(id); await key('Escape'); }
        await click('#menu'); await click('[data-open="folk-box"]'); await shot('citizens'); await key('Escape');
        await click('#menu'); await click('#menu-box [data-open="list-box"]'); await shot('list'); assert.equal(await page.locator('#list li', { hasText: /^Stray (dog|cat)\. .+ belongs to nobody\./ }).count(), 2); await click('#list [data-item="cat"]'); assert.match(await page.textContent('#talk-does'), /^Stray cat\./); assert.equal(await page.textContent('#talk-name'), 'Pip as the cat'); await shot('stray'); await page.waitForFunction(() => document.getElementById('talk-line').textContent !== '…'); const spoken = await page.textContent('#talk-line'); await click('#talk-more'); await page.waitForFunction(() => document.getElementById('talk-line').textContent !== '…'); { const more = await page.textContent('#talk-line'); assert.notEqual(more, spoken); assert.ok(![spoken, more].includes('Words of its own.')); }
        // no line of the dog or the cat may be cut off, not even below the longest news that stands above it in a city
        assert.deepEqual(await page.evaluate(async (news) => {
          const { line, MOMENTS } = await import('./lines.js'), at = (id) => document.getElementById(id), cut = [], kept = ['talk-does', 'talk-line'].map((id) => at(id).textContent), { height } = at('talk').getBoundingClientRect();
          for (const voice of [2, 3]) for (const [name, moment] of Object.entries(MOMENTS)) if (moment >= 20) for (let n = 1, text; (text = line(voice, moment, n)); n++) {
            at('talk-does').textContent = name === 'played' ? '' : news[name === 'sent' ? 'sent' : 'press']; at('talk-line').textContent = text;
            if (at('talk').scrollHeight > at('talk').clientHeight + 1) cut.push(`${voice} ${name} ${n}: ${at('talk').scrollHeight - at('talk').clientHeight}`);
          }
          ['talk-does', 'talk-line'].forEach((id, i) => { at(id).textContent = kept[i]; }); return height ? cut : ['no card'];
        }, NEWS), []); await click('#talk-off'); assert.ok(!await page.isVisible('#talk')); await click('#menu'); await click('[data-open="story-box"]'); await shot('story'); await key('Escape'); await click('#menu'); await click('#menu-box [data-open="list-box"]');
        await click(`[data-item="${quay}"]`); await shot('quay'); await click('#trade'); await shot('swaps'); await key('Escape');
        await click('#card-off'); await key('q'); await shot('turned'); await key('n');
        // Beyond the last plot there is only open sea, in every direction of the view.
        await page.evaluate(() => { const m = document.getElementById('mini'), r = m.getBoundingClientRect(); m.dispatchEvent(new MouseEvent('click', { clientX: r.left + r.width / 2, clientY: r.bottom - 1 })); });
        await shot('sea');
        const water = await page.evaluate(() => { const c = document.getElementById('stage'); return [...c.getContext('2d').getImageData(c.width / 2, c.height * 0.8, 1, 1).data]; });
        assert.ok(water[2] > water[0] + 40 && water[3] === 255, 'no sea: ' + water);
        await key('Escape'); await page.evaluate(() => { const m = document.getElementById('mini'), r = m.getBoundingClientRect(); m.dispatchEvent(new MouseEvent('click', { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); });
        await key('Escape'); await click('#go-walk'); await shot('walk');
        for (let k = 0; k < 6; k++) await key('ArrowDown');
        await shot('walk-on');
        await click('#walk-look'); await shot('figure'); await click('#looks fieldset:last-child button:nth-of-type(2)');
        assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('dukat-mayor'))).head, 1);
        await page.locator('#looks fieldset:last-child').scrollIntoViewIfNeeded(); await shot('figure-low'); await key('Escape');
        await click('#menu'); await click('#menu-box [data-open="list-box"]'); await click(`[data-item="${quay}"]`);
        assert.equal(await page.textContent('#walk-name'), 'Landing place');
        await shot('walk-quay'); await click('#walk-trade'); await key('Escape'); await click('#walk-end');
        assert.ok(await page.isVisible('#dock')); await key('Escape');
        // Give the city away, visit it as a guest, leave a flower and then a line, go home and put the gift into the own city.
        const before = await page.evaluate(() => localStorage.getItem('dukat-city-to-try'));
        await click('#menu'); await click('[data-open="visit-box"]'); await click('#give-code');
        await page.waitForFunction(() => document.getElementById('give-word').textContent);
        const code = await page.inputValue('#given-code'); assert.match(code, /^dukat-city-1\.[\w-]+\.$/);
        await shot('visits');
        const [file] = await Promise.all([page.waitForEvent('download'), click('#give-file')]);
        assert.equal(fs.readFileSync(await file.path(), 'utf8').trim(), code);
        await page.fill('#got-code', code.slice(0, 300) + 'x.'); await click('#open-code');
        await page.waitForFunction(() => /broken/.test(document.getElementById('got-word').textContent));
        assert.equal(await page.evaluate(() => document.activeElement.id), 'got-code'); await shot('visits-broken');
        await page.setInputFiles('#got-file', { name: 'city.txt', mimeType: 'text/plain', buffer: Buffer.from(code) });
        await page.waitForSelector('#go-home'); await page.waitForTimeout(4400); await shot('guest');
        assert.match(await page.textContent('#walk-name'), /mayor/);
        for (const id of ['menu', 'pace', 'dock', 'stores', 'go-walk', 'walk-end', 'walk-gate', 'walk-trade']) assert.ok(!await page.isVisible('#' + id), id + ' is not for guests');
        await key('Escape'); await key('b'); await key('Delete'); assert.ok(await page.isVisible('#go-home'));
        for (let k = 0; k < 4; k++) await key('ArrowDown');
        await click('#walk-gift'); await shot('gift'); await click('#flowers button:nth-child(4)');
        await page.waitForFunction(() => document.getElementById('gift-code').value); await shot('gift-code');
        const flower = await page.inputValue('#gift-code');
        await page.fill('#line', '<b>Good bread!</b>'); await click('#leave-line');
        await page.waitForFunction((was) => document.getElementById('gift-code').value !== was, flower);
        const gift = await page.inputValue('#gift-code'); await key('Escape'); await shot('gift-left');
        assert.equal(await page.textContent('#walk-said'), '“<b>Good bread!</b>”');
        await click('#guest-bar [data-open="list-box"]'); await shot('places'); await key('Escape');
        await click('#go-home'); assert.ok(await page.isVisible('#dock'));
        const mine = await page.evaluate(() => JSON.parse(localStorage.getItem('dukat-city-to-try')).tag); assert.ok(mine);
        assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('dukat-city-to-try'))).items, JSON.parse(before).items);
        // Two quick presses begin one visit, and the own city is still the own one afterwards.
        await page.evaluate(() => { const b = document.getElementById('open-example'); b.click(); b.click(); });
        await page.waitForSelector('#go-home'); await page.waitForTimeout(300); await click('#go-home');
        const tag = (text) => JSON.parse(text).tag, saved = await page.evaluate(() => { dispatchEvent(new Event('pagehide')); return localStorage.getItem('dukat-city-to-try'); });
        assert.equal(tag(saved), mine, 'the own city was replaced by the visited one');
        await click('#menu'); await click('[data-open="visit-box"]'); await page.fill('#got-code', gift); await click('#open-code');
        await page.waitForSelector('#gifts canvas'); assert.equal(await page.textContent('#gifts .said'), '“<b>Good bread!</b>”');
        await page.waitForTimeout(4400); await page.locator('#gifts').scrollIntoViewIfNeeded(); await shot('gifts');
        await page.locator('#gifts button').first().click(); await shot('gift-home'); await key('Escape');
        // Found a city on every other land, send a boat home and go back. The first city has waited.
        const first = await page.evaluate(() => localStorage.getItem('dukat-city-to-try'));
        for (const [n, name] of [[1, 'Jantarina'], [2, 'Medvedia'], [3, 'Sokolina']]) {
          await click('#menu'); await click('[data-open="city-box"]');
          if (n === 1) await shot('cities');
          await click(`#cities [data-land="${n}"]`); await page.waitForFunction(() => !document.querySelector('dialog[open]'));
          assert.match(await page.textContent('#stage-name'), new RegExp(name)); await page.waitForTimeout(4400); await shot('land-' + name);
          await click('#menu'); await click('[data-open="city-box"]'); await click('#cities [data-land="0"]');
          await page.evaluate((text) => { const c = JSON.parse(text), now = JSON.parse(localStorage.getItem('dukat-city-to-try')); if (now.goods.timber >= c.goods.timber) throw new Error('the ship was free'); sessionStorage.setItem('refill', text); }, first); // the store is full again for the next ship
          await page.goto(origin + '/city.html'); await page.waitForFunction(() => window.framesDrawn.some(f => f.stage));
        }
        await click('#menu'); await click('[data-open="city-box"]'); assert.equal(await page.locator('#cities button').count(), 3);
        await page.selectOption('#cargo', 'beer'); await click('#boat-to button:nth-child(2)');
        assert.match(await page.textContent('#boat-word'), /40 beer to Medvedia/); await click('#boat-to button:nth-child(1)');
        assert.match(await page.textContent('#boat-word'), /tomorrow/); await shot('boats');
        assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('dukat-city-to-try-3')).goods.beer), 40); await key('Escape');
        // A second tab begins the same city anew. The first tab takes that over and does not save its older copy on top.
        const other = await context.newPage(); await other.goto(origin + '/city.html'); await other.waitForSelector('#dock');
        const homes = () => page.evaluate(() => JSON.parse(localStorage.getItem('dukat-city-to-try')).items.length), had = await homes();
        await other.evaluate(() => document.getElementById('replace-city').click()); await other.waitForTimeout(300); const anew = await homes();
        assert.ok(anew < had); await page.evaluate(() => dispatchEvent(new Event('pagehide'))); assert.equal(await homes(), anew, 'an older tab wrote over the newer city');
        await other.close();
      }
      if (scene === 'water') { await click('#hall'); await shot('council'); await page.locator('#show-water').scrollIntoViewIfNeeded(); await shot('council-low'); await key('Escape'); await click('#dock button:nth-child(5)'); await shot('borders'); await click('#dock button:nth-child(5)'); }
      if (scene === 'craft') {
        const pick = async name => { await click('#menu'); await click('#menu-box [data-open="list-box"]'); await page.locator('#list li', { hasText: new RegExp('^' + name) }).first().locator('button').click(); };
        await pick('Academy'); await shot('academy'); assert.match(await page.textContent('#card'), /They learn “Saw”/);
        await click('#research'); await shot('study'); assert.equal(await page.locator('#steps li').count(), 8); assert.equal(await page.locator('#steps .won').count(), 3);
        assert.ok(await page.isDisabled('[data-step="games"] button')); await page.locator('#tools').scrollIntoViewIfNeeded(); await shot('study-low'); await key('Escape');
        await pick('Bakehouse'); await shot('bakehouse'); await click('#bake'); await key('Enter'); await click('#bake'); assert.match(await page.textContent('#bake'), /Bake bread/); await shot('cakes');
        await pick('Sports hall'); await shot('sports'); assert.match(await page.textContent('#card'), /It is closed|are on/);
        await key('Escape'); await click('#hall'); await page.locator('#banquet').scrollIntoViewIfNeeded(); await shot('great-feast'); await key('Escape');
        await click('#dock button:nth-child(3)'); await shot('food-all'); await click('#dock button:nth-child(4)'); await shot('work-all');
        const old = await page.evaluate(() => { const c = JSON.parse(localStorage.getItem('dukat-city-to-try')); return c.items.find(i => i.kind === 'bakehouse').bakes; }); assert.equal(old, 'cakes');
      }
      // On a low screen a family that wants to speak comes before the company, which the menu still shows.
      const company = async () => { if (!await page.isVisible('#afar')) await key('Escape'); if (await page.isVisible('#afar')) return click('#afar'); await click('#menu'); await click('#menu-box [data-open="trip-box"]'); };
      if (scene === 'journey') {
        await click('#menu'); await click('#menu-box [data-open="list-box"]'); await page.locator('#list li', { hasText: /^Training yard/ }).first().locator('button').click(); await shot('yard'); assert.match(await page.textContent('#card'), /Nobody trains now/);
        await click('#set-out'); await shot('trip'); assert.equal(await page.locator('#goals-far button').count(), 4); assert.ok(await page.isDisabled('#depart'));
        await click('[data-pick="village"]'); assert.equal(await page.getAttribute('[data-pick="village"]', 'aria-pressed'), 'true');
        for (const n of [1, 2]) await page.locator('#who > div').nth(n - 1).locator('button').last().click();
        assert.ok(await page.isDisabled('#who > div:nth-child(2) button:last-child'), 'the second guards rest');
        await page.locator('#crew').scrollIntoViewIfNeeded(); await shot('trip-units'); await page.locator('#goals-far').scrollIntoViewIfNeeded(); await shot('trip-goals'); await page.locator('#who').scrollIntoViewIfNeeded(); await shot('trip-who'); await page.locator('#depart').scrollIntoViewIfNeeded(); await shot('trip-send');
        await page.locator('#crew button').first().click(); assert.match(await page.textContent('#unit-word'), /Scouts are training/);
        const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('dukat-city-to-try')));
        const had = (await stored()).goods['travel food']; await page.evaluate(() => { const b = document.querySelector('#depart'); b.click(); b.click(); });
        const now = await stored(); assert.equal(now.trip.goal, 'village'); assert.equal(now.goods['travel food'], had - now.trip.food, 'a double press pays once'); assert.deepEqual(now.trip.units, ['scouts', 'guards']);
        await company(); await shot('trip-away'); assert.ok(await page.isHidden('#trip-plan')); await key('Escape');
      }
      if (scene === 'journey') { // the map of the world: fog, a trip of volunteers, an outpost, and what a building reaches in the city
        const about = () => page.textContent('#field-name'), world = () => page.evaluate(() => JSON.parse(localStorage.getItem('dukat-city-to-try')).world), press = (n) => page.locator('.spot button', { hasText: n }).first().click();
        await click('#out'); await page.waitForTimeout(2500); assert.equal(await about(), 'Your city'); await shot('world'); assert.match(await page.textContent('#world-sum'), /percent seen/);
        for (let i = 0; i < 9; i++) await key('ArrowUp'); assert.equal(await about(), 'Fog'); await press('Send somebody'); await page.waitForTimeout(600); await shot('world-plan'); await press('Not now');
        await click('#world-home'); let found = false;
        for (const [way, n] of [['ArrowRight', 5], ['ArrowUp', 5], ['ArrowLeft', 10], ['ArrowDown', 10], ['ArrowRight', 10], ['ArrowUp', 9]]) for (let i = 0; i < n && !found; i++) { await key(way); found = await page.locator('#field-acts button', { hasText: 'Build an outpost' }).count() > 0; }
        assert.ok(found, 'there is room for an outpost'); await page.waitForTimeout(500); await shot('world-field'); await press('Build an outpost'); await press('Volunteers');
        await page.evaluate(() => { const b = [...document.querySelectorAll('.spot button')].find((e) => e.textContent === 'Send them'); b.click(); b.click(); }); assert.equal((await world()).away.length, 1, 'a double press sends them once'); await page.waitForTimeout(500); await shot('world-away');
        await click('#world-places'); await shot('world-places'); await page.locator('#field-acts button').first().click(); await click('#world-right'); await click('#world-closer'); await page.waitForTimeout(900); await shot('world-near');
        while (await page.isEnabled('#world-farther')) await click('#world-farther'); await page.waitForTimeout(400); await shot('world-whole'); await key('Escape'); assert.ok(!await page.locator('#world-box').evaluate((d) => d.open));
        await click('#menu'); await click('#menu-box [data-open="list-box"]'); await page.locator('#list li', { hasText: /^Well/ }).first().locator('button').click(); await page.waitForTimeout(500); assert.match(await page.textContent('#card'), /reaches the golden ground, with \d+ home/); await shot('reach'); await key('Escape');
      }
      if (scene === 'march') { await company(); await shot('trip-first-day'); await key('Escape'); await click('#menu'); await click('#menu-box [data-open="list-box"]'); await page.locator('#list li', { hasText: /^Training yard/ }).first().locator('button').click(); await shot('leaving'); }
      if (scene === 'back') { await click('#menu'); await click('#menu-box [data-open="trip-box"]'); await page.locator('#trip-tale').scrollIntoViewIfNeeded(); await shot('trip-story'); await key('Escape'); }
      if (scene === 'wishes') { // a grown world on the market square, and the deed of the law
        const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('dukat-city-to-try')));
        await click('#menu'); await click('#menu-box [data-open="mosaic-box"]'); await click('#mosaic-try'); await shot('mosaic'); await page.evaluate(() => { const b = document.querySelector('#mosaic-list button'); b.click(); b.click(); });
        assert.match((await kept()).mosaic.tiles, /^(?=.*[123])[0-3]{676}$/); await page.waitForTimeout(3500); await shot('mosaic-laid');
        await click('#hall'); await page.locator('#laws button').first().click(); assert.ok(await page.isVisible('#deed')); const grain = (await kept()).goods.grain;
        await page.evaluate(() => { const b = document.querySelector('#deed-do'); b.click(); b.click(); }); const now = await kept(); assert.equal(now.polis.deed.law, now.polis.law); assert.ok(Math.abs(grain - 40 - now.goods.grain) < 2, 'a double press gives once'); await page.locator('#deed').scrollIntoViewIfNeeded(); await shot('deed'); await key('Escape');
      }
      if (scene === 'wishes') {
        await click('#hall'); await page.locator('#council').scrollIntoViewIfNeeded(); await shot('wishes-three'); assert.equal(await page.locator('#wishes button').count(), 3);
        await page.locator('#wishes button').first().click(); await page.waitForFunction(() => document.activeElement.id === 'council-title'); await page.locator('#wish-acts').scrollIntoViewIfNeeded(); await shot('wish-picked');
        const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('dukat-city-to-try'))), had = (await kept()).goods.bread;
        await page.evaluate(() => { const b = document.querySelector('#wish-acts button'); b.click(); b.click(); });
        const now = await kept(); assert.equal(now.polis.council.pick.sent, 1, 'a double press sends one cart'); assert.ok(had - now.goods.bread >= 40 && had - now.goods.bread < 80, 'a double press pays once'); assert.ok(await page.locator('#wish-acts button').first().isDisabled()); assert.ok(await page.isVisible('#council-title')); await shot('wish-on-its-way'); await key('Escape');
        const pick = async name => { await click('#menu'); await click('#menu-box [data-open="list-box"]'); await page.locator('#list li', { hasText: new RegExp('^' + name) }).first().locator('button').click(); };
        await click('#menu'); await click('#menu-box [data-open="list-box"]'); await click(`#list [data-item="${now.items.find(i => i.kind === 'market').id}"]`); await page.waitForTimeout(4400); await shot('thanks'); await pick('Great temple'); await shot('temple-foot'); await click('#go-on'); assert.match(await page.textContent('#told'), /boards/);
        await page.evaluate(() => { dispatchEvent(new Event('pagehide')); const c = JSON.parse(localStorage.getItem('dukat-city-to-try')); Object.assign(c.goods, { boards: 300, stone: 300, tools: 60 }); localStorage.setItem('dukat-city-to-try', JSON.stringify(c)); dispatchEvent(new StorageEvent('storage', { key: 'dukat-city-to-try' })); });
        await pick('Great temple'); await page.evaluate(() => { const b = document.getElementById('go-on'); b.click(); b.click(); }); await page.waitForTimeout(300); await shot('temple-walls'); assert.equal((await kept()).goods.boards, 300 - 160, 'a double press pays once');
      }
      if (scene === 'zodiac') {
        const menu = async () => { await click('#menu'); await click('#menu-box [data-open="guests-box"]'); };
        await menu(); assert.equal(await page.locator('#guests > li').count(), 12); assert.equal(await page.locator('#guests .away').count(), 1); assert.match(await page.textContent('#guests-year'), /Year of the tiger/); await shot('guests');
        await page.locator('#race').scrollIntoViewIfNeeded(); await shot('guests-tale'); await key('Escape');
        for (const animal of ['rat', 'ox', 'tiger', 'rabbit', 'dragon', 'snake', 'horse', 'goat', 'monkey', 'rooster', 'dog']) {
          await menu(); await click(`#guests [data-guest="${animal}"]`); await page.waitForTimeout(250); await shot('guest-' + animal);
          assert.match(await page.textContent('#talk-does'), new RegExp('^' + animal, 'i')); assert.ok((await page.textContent('#talk-line')).length > 5); assert.ok(!(await page.textContent('#talk-does')).match(/undefined|NaN/));
        }
        await page.evaluate(() => { sessionStorage.setItem('ask', 'yes'); localStorage.removeItem('dukat-soul'); }); await page.reload(); await page.waitForSelector('#soul-box[open]');
        await key('Escape'); assert.ok(await page.isVisible('#soul-box'), 'the question waits for an answer'); await shot('soul-asks');
        const born = async (d, m, y) => { for (const [k, v] of [['day', d], ['month', m], ['year', y]]) await page.selectOption('#soul-' + k, String(v)); await page.locator('#soul-box .go').click(); };
        await born(30, 2, 1990); assert.match(await page.textContent('#soul-no'), /fit together/); await shot('soul-no');
        await born(26, 1, 1990); assert.match(await page.textContent('#soul-title'), /earth snake/); await shot('soul-animal'); await page.locator('#soul-box .acts').scrollIntoViewIfNeeded(); await shot('soul-choice'); await page.locator('#soul-box .go').click();
        assert.equal(await page.evaluate(() => localStorage.getItem('dukat-soul')), '{"animal":"snake","plays":true,"own":"snake","element":"earth","cat":false}'); assert.ok(!(await page.evaluate(() => JSON.stringify(localStorage))).includes('1990'), 'the date is nowhere');
        await click('#menu'); await click('#menu-box [data-open="look-box"]'); await shot('soul-figure'); await page.locator('.mine').scrollIntoViewIfNeeded(); await shot('soul-look'); await page.locator('.mine button').first().click(); assert.equal(await page.getAttribute('.mine button', 'aria-pressed'), 'false');
        const mine = text => page.locator('.mine button', { hasText: text }).click();
        await mine('Record it on the chain'); await page.waitForFunction(() => /wallet|Keplr/.test(document.querySelector('.record p').textContent) && !document.querySelector('.record button').disabled); await shot('soul-no-wallet');
        await mine('Choose an animal'); assert.equal(await page.locator('.herd button').count(), 12); assert.equal(await page.locator('.herd em').count(), 1); await shot('soul-herd'); await page.locator('.herd button').nth(3).scrollIntoViewIfNeeded(); await page.locator('.herd button').nth(3).click(); await shot('soul-rabbit');
        assert.match(await page.textContent('#soul-box'), /Only with it every home/); await page.locator('#soul-box button', { hasText: 'Play it as a cat' }).click(); assert.match(await page.textContent('.mine'), /You play as the cat/); await page.locator('.mine').scrollIntoViewIfNeeded(); await shot('soul-cat'); await page.locator('#look-box').evaluate(b => { b.scrollTop = 0; }); await shot('soul-cat-figure');
        await mine('Choose an animal'); await page.locator('#soul-box button', { hasText: 'Surprise me' }).click(); const met = await page.textContent('#soul-title'); assert.match(met, /Chance picked|Your spirit animal/); await page.locator('#soul-box button', { hasText: 'Surprise me' }).click(); assert.notEqual(await page.textContent('#soul-title'), met, 'another one each time'); await key('Escape');
        await mine('Type the date again'); const y = new Date().getFullYear() - 10; await born(5, 5, y); assert.match(await page.textContent('#soul-title'), /adults/); await shot('soul-young'); await key('Escape'); assert.ok(await page.isVisible('#soul-box'));
        await page.evaluate(() => sessionStorage.removeItem('ask')); await page.goto(origin + '/city.html?scene=zodiac');
      }
      if (scene === 'angry') assert.match(await page.textContent('#street'), /3 angry homes.*1 work rests/);
      if (scene === 'festival') assert.match(await page.textContent('#street'), /Feast/);
      if (scene === 'winter') assert.match(await page.textContent('#stage-name'), /Winter/);
      await flush();
    }
  }
  // Exercise several warm frames as well as the static scenes.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.focus('#stage'); await key('p');
  await page.waitForFunction(() => window.framesDrawn.filter(f => f.stage && !f.cold).length >= 6);
  await key('p'); await settle(); await flush();
  await context.close();
  const peak = (rows, key) => Math.ceil(Math.max(0, ...rows.map(f => f[key])));
  const first = frames.filter(f => f.first), warm = frames.filter(f => !f.cold && !f.first), cold = frames.filter(f => f.cold);
  console.log(`${size} · ${count} pictures · ${frames.length} draws · peak warm ${peak(warm, 'ms')} ms / ${peak(warm, 'calls')} calls · first look ${peak(first, 'ms')} ms · cold ${peak(cold, 'ms')} ms / ${peak(cold, 'calls')} calls`);
}
async function run() {
  const [folder, requested, only] = process.argv.slice(2);
  const size = requested?.replace('×', 'x');
  assert.ok(folder && (!size || sizes.includes(size)), 'check-city.cjs pictures [' + sizes.join('|') + ']');
  fs.mkdirSync(folder, { recursive: true });
  const fixture = await examples();
  if (only) for (const scene of Object.keys(fixture.saves)) if (!only.split(',').includes(scene)) delete fixture.saves[scene];
  const server = http.createServer(serve);
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await require('playwright').chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
    for (const next of size ? [size] : sizes) await check(browser, 'http://127.0.0.1:' + server.address().port, folder, next, fixture);
  } finally { await browser?.close(); server.close(); }
}
if (require.main === module) run().catch(error => { console.error(error); process.exitCode = 1; });
