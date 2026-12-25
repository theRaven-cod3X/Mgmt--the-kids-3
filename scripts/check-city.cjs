// Optional local check. node scripts/check-city.cjs pictures [390x844]
// Each invocation uses a fresh loopback port and an isolated browser context.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '../tools/dukat-chain/cmd/dukat-wallet/page');
const sizes = ['320x640', '390x844', '568x320', '1280x800'];
const csp = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

// Stand-in saves for the camera, made with the normal placement checks. No testing door in the page.
async function examples() {
  const load = name => import(pathToFileURL(path.join(root, name)));
  const { fresh, restore, build, joined, feast, people, HOMES } = await load('city-rules.js');
  const { folkOf, stir } = await load('folk.js');
  const c = fresh();
  folkOf(c, 137);
  const saves = {};
  const save = name => {
    const text = JSON.stringify(c);
    assert.deepEqual(restore(text), JSON.parse(text), name);
    saves[name] = text;
  };
  save('new');
  const put = (kind, x, y) => {
    for (const g in c.goods) c.goods[g] = 160;
    assert.equal(build(c, kind, x, y), null, `${kind} at ${x},${y}`);
    const i = c.items.at(-1);
    i.left = 0;
    return i;
  };
  const settle = levels => c.items.filter(i => i.kind === 'home').forEach((i, j) => {
    i.level = levels[j % levels.length];
    i.people = HOMES[i.level].people;
    i.mood = 84;
    for (const g in i.larder) i.larder[g] = 18;
  });
  for (const [x, y] of [[54, 44], [51, 49], [54, 49], [51, 52], [54, 52]]) put('home', x, y);
  put('well', 51, 39);
  put('farm', 46, 55);
  put('camp', 26, 39);
  put('quarry', 29, 12);
  for (let x = 51; x < 76; x++) put('road', x, 48);
  c.done = ['farm', 'work', 'village'];
  c.best = 1;
  c.minutes = (7 * 24 + 11) * 60;
  settle([0, 1, 1, 2]);
  assert.ok(people(c) >= 30 && people(c) < 80);
  const bakery = put('bakery', 46, 50);
  put('watch', 47, 41);
  const quay = put('quay', 76, 47);
  assert.ok(joined(c).has(quay.id));
  stir(c);
  save('village');
  for (const [x, y] of [[41, 44], [41, 47], [38, 44], [38, 47]]) put('home', x, y);
  c.minutes = (14 * 24 + 16) * 60;
  c.best = 2;
  settle([1, 2, 4, 3, 5, 2]);
  assert.ok(people(c) >= 80 && people(c) < 160);
  put('pottery', 43, 40);
  put('shrine', 53, 37);
  put('theatre', 57, 41);
  put('smithy', 57, 49);
  put('pasture', 51, 55);
  stir(c);
  save('town');
  assert.equal(feast(c), null);
  save('festival');
  c.party = 0;
  const homes = c.items.filter(i => i.kind === 'home');
  for (const i of homes.slice(0, 3)) { i.mood = 12; i.larder.grain = 0; }
  bakery.hurt = 480;
  c.walkers.push({ kind: 'trouble', from: homes[0].id, trail: [[50, 44], [50, 45], [50, 46], [50, 47], [50, 48]] });
  save('angry');
  c.walkers = []; bakery.hurt = 0;
  settle([1, 2, 4, 3, 5, 2]);
  c.minutes = (14 * 24 + 22) * 60;
  save('night');
  c.minutes = (21 * 24 + 9) * 60;
  save('winter');
  return { saves, quay: quay.id };
}

// A drawing fixture, independent of placement and save versions. T and B are
// the shut tower and bar, lower case is open. The digits mark building sites.
function borders(width) {
  // Close views of the same four kinds. Keep the two states side by side,
  // with a smaller piece touching the end of each long section.
  if (width) {
    const items = [], short = Math.max(1, width / 2), gap = Math.max(3, short * 2);
    // Flat ground with no trees between either camera and a gate.
    const [cx, cy] = width === 8 ? [47, 49] : width === 1 ? [44, 47] : [43, 48];
    const x = cx - Math.floor(1.5 * width), y = cy - width - Math.floor(gap / 2);
    const put = (kind, a, b, wide, shut = false) => items.push({ id: items.length + 1, kind, x: x + a, y: y + b, wide, shut, left: 0 });
    for (const [kind, b] of [['tower', 0], ['toll', width + gap]]) {
      const wall = kind === 'tower';
      for (const a of [0, 2 * width]) {
        put(kind, a, b, width, a > 0);
        for (const d of [-1, width]) put('road', a + Math.floor(width / 2), b + d, 1);
      }
      put(wall ? 'wall' : 'spikes', width, b, width);
      put(wall ? 'wall' : 'spikes', wall ? width : 2 * width - short, wall ? width : b - short, short);
    }
    return { items, minutes: 720, best: 2, walkers: [], party: 0, centre: [x + width * 1.5, y + width + gap / 2], extent: (5 * width + gap + 2) / 2 };
  }
  const rows = [
    '  .   1  .  ',
    '  .  ^   .  ',
    '##T# ^ ^#B##',
    '# .2 ^ ^ . #',
    '##.  ^^^ .##',
    '  #   #  .  ',
    '4 ###### #  ',
    '  # # # ## 3',
    ' ##   #  #  ',
    '  .  ### .  ',
    '##t##   #b##',
    '  .  ^^  . #',
    '  . # ^  .  ',
  ];
  const kinds = { '.': 'road', '^': 'spikes', '#': 'wall', t: 'tower', b: 'toll', 1: 'spikes', 2: 'wall', 3: 'toll', 4: 'tower' };
  const items = [];
  rows.forEach((row, y) => [...row].forEach((symbol, x) => {
    if (symbol === ' ') return;
    items.push({ id: items.length + 1, wide: 1, kind: kinds[symbol.toLowerCase()], x: 42 + x, y: 40 + y,
      left: /[1-4]/.test(symbol) ? 1 : 0, shut: /[TB]/.test(symbol) });
  }));
  return { items, minutes: 720, best: 2, walkers: [], party: 0, centre: [48, 46.5], extent: 12.5 };
}
module.exports = { examples, borders };

function serve(req, res) {
  const name = new URL(req.url, 'http://localhost').pathname.slice(1);
  const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
  const type = mime[path.extname(name)];
  if (req.method !== 'GET' || !type || !/^[\w-]+\.\w+$/.test(name) || !fs.existsSync(path.join(root, name))) {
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
  localStorage.setItem('dukat-city-to-try', saves[scene]);
  localStorage.setItem('dukat-city-wishes', JSON.stringify({ motion: true }));
  window.framesDrawn = [];
  let calls = 0, stage = 0, terrain = 0;
  const proto = CanvasRenderingContext2D.prototype;
  for (const key of ['fill', 'stroke', 'drawImage', 'fillRect', 'fillText', 'clearRect']) {
    const paint = proto[key];
    proto[key] = function (...args) {
      calls++;
      if (this.canvas.id === 'stage') stage++;
      if (key === 'drawImage' && !this.canvas.id && this.canvas.width >= innerWidth) terrain++;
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
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  page.setDefaultTimeout(3500);
  const errors = [], frames = [];
  let count = 0;
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => { if (e.type() === 'error') errors.push(e.text()); });
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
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
      assert.ok(row.ms <= (row.cold ? 500 : 45), `${size} slow frame ${JSON.stringify(row)}`);
      frames.push(row);
    }
    assert.deepEqual(errors, []);
  };
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const shot = async name => {
      await page.waitForTimeout(60); // The city caps paint at one frame per 45 ms.
      await settle();
      // A screenshot leaves an empty style attribute on inputs. The page itself sets none.
      const problems = await page.evaluate(() => {
        const issues = [];
        if (document.querySelector('[style]:not([style=""]),script:not([src])')) issues.push('inline style or script');
        const dialog = document.querySelector('dialog[open]');
        const scope = dialog || document;
        if (getComputedStyle(document.documentElement).fontSize !== '20px') issues.push('small print');
        for (const e of document.querySelectorAll('html,body,main,dialog[open],.card,.notes,.bar,.dock,.tray,.stores,dialog[open] li,.guide')) {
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
        assert.match(await page.textContent('#next'), /lumber/);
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
        for (const id of ['hall', 'goals', 'stores']) { await click('#' + id); await shot(id); await key('Escape'); }
        await click('#menu'); await click('[data-open="folk-box"]'); await shot('citizens'); await key('Escape');
        await click('#menu'); await click('[data-open="list-box"]'); await shot('list');
        await click(`[data-item="${quay}"]`); await shot('quay'); await click('#trade'); await shot('swaps'); await key('Escape');
        await click('#card-off'); await key('q'); await shot('turned'); await key('n');
      }
      if (scene === 'angry') assert.match(await page.textContent('#street'), /3 angry homes.*1 damaged/);
      if (scene === 'festival') assert.match(await page.textContent('#street'), /Festival/);
      if (scene === 'winter') assert.match(await page.textContent('#stage-name'), /Winter/);
      await flush();
    }
    if (colorScheme === 'light') {
      // Draw directly so the normal save reader never has to accept a sample
      // with unregistered buildings. Use one camera and cache for both turns.
      for (const width of [undefined, 1, 2, 4, 8]) {
        const views = await page.evaluate(async city => {
          const { Picture, ZOOMS } = await import('./city-draw.js');
          const { PLOTS } = await import('./city-rules.js');
          const canvas = document.createElement('canvas');
          canvas.width = innerWidth; canvas.height = innerHeight;
          const picture = new Picture(canvas);
          const step = Math.min(innerWidth / (city.extent + 0.5), innerHeight / (city.extent / 2 + 2.2));
          picture.dpr = step * PLOTS / ZOOMS.at(-1);
          const [x, y] = city.centre, images = [];
          for (const turn of [0, 1]) {
            // Reserve space above the group for the watch rooms.
            Object.assign(picture.view, { x: x - 0.8, y: y + (turn ? 0.8 : -0.8), turn, zoom: ZOOMS.length - 1 });
            await new Promise((resolve, reject) => requestAnimationFrame(() => {
              try { picture.draw(city); resolve(); } catch (error) { reject(error); }
            }));
            images.push(canvas.toDataURL().split(',')[1]);
          }
          return images;
        }, borders(width));
        views.forEach((data, turn) => {
          const label = width ? `borders-${width}plots` : 'borders';
          fs.writeFileSync(path.join(folder, `${size}-light-${label}-${turn}.png`), Buffer.from(data, 'base64'));
          count++;
        });
        await flush();
      }
    }
  }
  // Exercise several warm frames as well as the static scenes.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.focus('#stage'); await key('p');
  await page.waitForFunction(() => window.framesDrawn.filter(f => f.stage && !f.cold).length >= 6);
  await key('p'); await settle(); await flush();
  await page.close();
  const peak = (rows, key) => Math.ceil(Math.max(0, ...rows.map(f => f[key])));
  const warm = frames.filter(f => !f.cold), cold = frames.filter(f => f.cold);
  console.log(`${size} · ${count} pictures · ${frames.length} draws · peak warm ${peak(warm, 'ms')} ms / ${peak(warm, 'calls')} calls · cold ${peak(cold, 'ms')} ms / ${peak(cold, 'calls')} calls`);
}
async function run() {
  const [folder, requested] = process.argv.slice(2);
  const size = requested?.replace('×', 'x');
  assert.ok(folder && (!size || sizes.includes(size)), 'check-city.cjs pictures [' + sizes.join('|') + ']');
  fs.mkdirSync(folder, { recursive: true });
  const fixture = await examples();
  const server = http.createServer(serve);
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await require('playwright').chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
    for (const next of size ? [size] : sizes) await check(browser, 'http://127.0.0.1:' + server.address().port, folder, next, fixture);
  } finally { await browser?.close(); server.close(); }
}
if (require.main === module) run().catch(error => { console.error(error); process.exitCode = 1; });
