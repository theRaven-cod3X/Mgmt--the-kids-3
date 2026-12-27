// Plays Lanterntide in a real browser, with a small stand-in for the chain: one press into the world, the walk to the
// gate, the city and back, the menu, the roles, a quarrel, turned views, larger text and quick presses.
// Usage: CHROMIUM_PATH=... node scripts/check-worlds.cjs pictures [390x844]
const assert = require('node:assert/strict'), fs = require('node:fs'), http = require('node:http'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.join(__dirname, '../tools/dukat-chain/cmd/dukat-wallet/page'), sizes = ['320x640', '390x844', '568x320', '1280x800'];
const csp = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
const temple = { x: 2944, y: 3456 }; // the first gate of the planet that grows from the seed "Pip"
const WAYS = { 1: [0, -1], 2: [1, -1], 3: [1, 0], 4: [1, 1], 5: [0, 1], 6: [-1, 1], 7: [-1, 0], 8: [-1, -1] };
const named = (...names) => names.map((name) => ({ name, gift: 'A gift', myth: 'A story', does: 'It strikes', hearts: 6 }));

/** A stand-in for the chain: the real land, one guest who walks on it, and enemies that stand still. */
async function chain() {
  const M = await import(pathToFileURL(path.join(__dirname, '../public/planet-map.js'))), kept = new Map();
  const land = (x, y, step) => { const k = `${x} ${y} ${step}`; if (!kept.has(k)) { const all = M.look('Pip', x, y, 256, step); let r; do r = all.next(); while (!r.done); kept.set(k, r.value); } return kept.get(k); };
  const tile = (x, y) => land(x - x % 256, y - y % 256, 1).tiles[y % 256 * 256 + x % 256];
  const enemy = (dx, dy, more) => ({ kind: 1, x: temple.x + dx, y: temple.y + dy, hearts: 2, level: 1, reach: 1, ...more });
  const fresh = () => ({ number: 1, tide: 0, tick: 0, maxTicks: 6000, ...temple, hearts: 5, wood: 0, stone: 0, beaten: 0, friend: -1, enemies: [enemy(-14, -10), enemy(14, 10, { raised: 2, awake: true }), enemy(12, 12, { kind: 4, beast: 1, hearts: 6 })], finds: [], camps: [], new: 0, land: 0, level: 1, guards: 4, safe: true, camp: 'no', near: null, over: false, slain: [], said: [] });
  let trip = null, begun = 0, proofs = 0;
  const base = { chainId: 'check', height: 9, seed: 'Pip', name: 'Slovjacko', tide: 0, age: 0, ages: ['Highlands', 'Mainland', 'Wetlands', 'Islands', 'Atolls', 'Last peaks'], nextAge: 7e6, beep: 3, mintFee: '0.01 DUKT', landsEach: 4, reached: true, gates: [temple, { x: 5120, y: 9000 }], temples: ['Zeus', 'Hera'],
    species: named('Tortoise', 'Bee', 'Hare', 'Seal', 'Goat', 'Frog', 'Ant', 'Owl', 'Raven'), beasts: named('Lion', 'Hydra', 'Boar', 'Bird', 'Bull', 'Cerberus'), lairs: [], lands: [], animals: [], patrons: [['Mokoš', 'The arm rests one tick less after a strike'], ['Devana', 'Enemies notice you one square later'], ['Veles', 'Six pieces more before the load slows you down'], ['Živa', 'A camp takes a quarter less wood and stone'], ['Bohyňa', 'One more heart on every trip'], ['Vodník', 'Ships have one plank more when they leave from here'], ['Svarog', 'Buildings take a tenth less'], ['Leší', 'Four animals can come home at once']].map(([god, gift]) => ({ god, gift })), patron: 0, labours: [], did: [], formations: named('Line'), shipCost: {}, swears: false, trips: 0 };
  // The bridge of this age, where the chain puts it on this planet (realm/bridge.go), and one that a wallet can help to build.
  const span = { x: 13899, y: 9960, long: 100, east: true }, bridge = { age: 0, span, land: 2486, builders: [{ role: 2, name: 'Bohuš', mine: false }], stands: false }, cost = { wood: 200, ore: 100 };
  const role = (name, more) => ({ name, does: '', cost: {}, swap: {}, ...more });
  const helps = { votes: true, goods: { wood: 360, ore: 40, fish: 30 }, roles: [role('Mayor', { cost, swap: { wood: 320, ore: 40 } }), role('Ferryman', { cost: { fish: 120 }, swap: { wood: 180, fish: 30 } }), role('Puzzle master')] };
  const chance = { state: 'none', again: 0, fee: '0.01 DUKT' }, prices = { campFees: ['0.2 DUKT', '0.4 DUKT', '0.8 DUKT', '1.6 DUKT'], room: 4 };
  const shore = (x, y) => { // the way to the nearest land
    for (let far = 1; far < 500; far++) for (const [n, [a, b]] of Object.entries(WAYS)) if (tile(x + a * far, y + b * far) > 1) return Number(n);
    return 1;
  };
  return { shore, chance, begun: () => begun, wet: ([x, y]) => tile(x, y) < 2, bridge, helps, answer(url, body) {
    const q = url.searchParams, at = url.pathname.slice(4);
    if (at === '/realm' && q.get('address') === 'dukat1chance') return { ...base, ...helps, ...prices, trip: trip?.sealed ? trip : null, setOut: chance, trips: 0 };
    if (at === '/realm') return { ...base, trip, bridge: 0, bridges: [bridge], ...helps, ...(q.get('address') === 'dukat1check' ? { trip: null, goods: { wood: 0, stone: 0 }, swears: true, trips: 1 } : {}) };
    if (at === '/realm/guest') return { address: 'dukat1guest' };
    if (at === '/realm/unseen') return { making: ++proofs % 2 === 1, steps: 120 };
    if (at === '/realm/begin' && body.sealed) return trip = { ...fresh(), x: chance.place.x, y: chance.place.y, land: 0, afloat: true, sealed: true, enemies: [] };
    if (at === '/realm/begin') { begun++; return trip = Object.assign(fresh(), bridge.stands && { x: span.x - 2, y: span.y, bridges: 1, enemies: [] }); }
    if (at === '/realm/map') { const g = land(Number(q.get('x')), Number(q.get('y')), Number(q.get('step'))), text = (a) => Buffer.from(a).toString('base64'); return { tiles: text(g.tiles), heights: text(g.heights) }; }
    if (at === '/realm/land') return { level: 1, habitats: [] };
    if (at === '/realm/weather') return { season: 'autumn', days: ['mist', 'storm', 'sun'] };
    if (at === '/realm/echoes') return { echoes: [] };
    if (at === '/planets') return { endless: true, planets: [{ id: 0, east: 0, south: 0, name: 'Slovjacko', of: 0, tide: 0, found: true }] };
    if (at === '/realm/bridge') return body.added ? { solved: body.added.length === 2 && body.added[0][0] === 5 } : { side: 12, cells: [[4, 5], [5, 4], [6, 5]], missing: 2, target: '.o./o.o/o.o/.o.', steps: 30 };
    if (at === '/chain') return { chainId: 'check' };
    if (at !== '/realm/do' || !trip) return {};
    const w = WAYS[body.act]; trip.tick += body.times || 1; trip.over = body.act === 13; if (trip.over) Object.assign(trip, { wood: 2, stone: 1 });
    for (let i = 0; w && i < (body.times || 1); i++) if (trip.afloat || tile(trip.x + w[0], trip.y + w[1]) > 1 || (trip.bridges && Math.abs(trip.y + w[1] - span.y) < 2 && trip.x + w[0] >= span.x && trip.x + w[0] < span.x + span.long)) { trip.x += w[0]; trip.y += w[1]; }
    const lands = trip.afloat && tile(trip.x, trip.y) > 1; if (lands) trip.afloat = false;
    const now = structuredClone(trip); if (lands) now.said = ['ashore']; if (trip.over) trip = null; return now;
  } };
}

async function check(browser, folder, size) {
  const stand = await chain(), server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost'), name = url.pathname.slice(1), type = mime[path.extname(name)];
    if (name.startsWith('api/')) { let text = ''; for await (const d of req) text += d; res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(stand.answer(url, text ? JSON.parse(text) : {}))); return; }
    if (!type || !/^(rules\/)?[\w-]+\.\w+$/.test(name) || !fs.existsSync(path.join(root, name))) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': type, 'Content-Security-Policy': csp }).end(fs.readFileSync(path.join(root, name)));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const origin = `http://127.0.0.1:${server.address().port}`, [width, height] = size.split('x').map(Number), errors = [];
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: size === '320x640' ? 'reduce' : 'no-preference', colorScheme: size === '390x844' ? 'dark' : 'light' }), page = await context.newPage();
  page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (e) => { if (e.type() === 'error') errors.push(e.text()); }); page.on('request', (r) => { if (!r.url().startsWith(origin)) errors.push(r.url()); });
  const text = (s) => page.locator(s).textContent(), wait = (ms) => page.waitForTimeout(ms), here = () => page.evaluate(() => fetch('/api/realm').then((r) => r.json()).then((r) => [r.trip.x, r.trip.y]));
  const shot = async (name) => {
    await wait(350); await page.screenshot({ path: path.join(folder, `${size}-${name}.png`) });
    const problems = await page.evaluate(() => {
      const wrong = [], open = document.querySelector('dialog[open]');
      if (document.querySelector('script:not([src])')) wrong.push('inline script');
      if (document.documentElement.scrollWidth > innerWidth + 1 || (open && open.scrollWidth > open.clientWidth + 1)) wrong.push('sideways');
      for (const e of (open || document).querySelectorAll('button,a.button')) { const r = e.getBoundingClientRect(); if (!e.getClientRects().length || e.closest('.grid')) continue; if (Math.min(r.width, r.height) < 40) wrong.push(`small ${e.id || e.textContent} ${r.width} x ${r.height}`); if (r.left < -1 || r.right > innerWidth + 1) wrong.push('outside ' + (e.id || e.textContent)); if (!open && document.body.classList.contains('walks') && (r.top < -1 || r.bottom > innerHeight + 1)) wrong.push('below ' + (e.id || e.textContent)); }
      const boxes = document.body.classList.contains('walks') && !open ? ['.pad', '#acts', '#menu', '#under', '.zoom', '#talk', '#goal'].map((s) => [s, document.querySelector(s)]).filter(([, e]) => e && e.getClientRects().length).map(([s, e]) => [s, e.getBoundingClientRect()]) : [];
      for (const [i, [a, p]] of boxes.entries()) for (const [b, q] of boxes.slice(i + 1)) if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 3 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 3) wrong.push(`${a} lies over ${b}`);
      return wrong;
    });
    assert.deepEqual(problems, [], `${size} ${name}`);
  };
  // The three roles, the puzzle, the form, and then a walk over the bridge.
  const threes = async () => {
    await page.addInitScript(() => { localStorage.setItem('dukat-practice-connected', '1'); window.keplr = { enable: async () => {}, experimentalSuggestChain: async () => {}, getKey: async () => ({ bech32Address: 'dukat1guest', pubKey: new Uint8Array(33), name: 'Ana', algo: 'secp256k1' }) }; });
    await page.goto(origin + '/realm.html'); await page.waitForSelector('#bridge:not([hidden])'); await wait(400);
    assert.match(await text('#bridge-state'), /two more members/); assert.match(await text('#bridge-roles'), /Bohuš has this role/);
    await page.locator('#bridge').scrollIntoViewIfNeeded(); await page.locator('#bridge-title').evaluate((n) => n.scrollIntoView()); await shot('bridge');
    await page.click('#bridge-roles button >> nth=0'); await page.waitForSelector('#build[open]'); assert.match(await text('#build-cost'), /320 wood, 40 ore/); await shot('role'); await page.click('#build [data-close]');
    await page.click('text=Solve the puzzle'); await page.waitForSelector('#puzzle[open]'); await shot('puzzle');
    await page.locator('#puzzle-board button').nth(0).click(); await page.click('#puzzle-try'); await page.waitForFunction(() => /Try other squares/.test(document.getElementById('puzzle-news').textContent)); await wait(1000);
    await page.locator('#puzzle-board button').nth(5).click(); await page.locator('#puzzle-board button').nth(6).click(); await page.click('#puzzle-try'); await page.waitForSelector('#build[open]'); assert.equal(await text('#build-title'), 'Be the puzzle master'); await page.click('#build [data-close]');
    await page.click('#bridge-show'); await wait(1200); await shot('site');
    const sheet = await page.locator('#map').boundingBox(); await page.mouse.click(sheet.x + sheet.width / 2, sheet.y + sheet.height / 4);
    await page.waitForFunction(() => /In autumn here: mist today, a storm tomorrow\./.test(document.getElementById('news').textContent)); await shot('weather');
    Object.assign(stand.bridge, { stands: true, builders: ['Ana', 'Bohuš', 'Cyril'].map((name, i) => ({ role: i + 1, name, mine: !i })) }); await page.reload(); await page.waitForSelector('#bridge:not([hidden])'); await page.waitForFunction(() => /Ana, Bohuš and Cyril/.test(document.getElementById('bridge-state').textContent));
    await page.click('#set-out'); await page.waitForSelector('body.walks'); await wait(1500);
    for (const box of ['#story-box', '#soul-box']) if (await page.locator(box).evaluate((d) => d.open).catch(() => false)) await page.locator(box + ' [data-close]').first().click();
    await wait(800); assert.match(await button.textContent(), /Read the stone/); await button.click(); assert.match(await text('#news'), /Ana, Bohuš and Cyril built this bridge/); await shot('stone');
    await page.keyboard.down('ArrowDown'); await page.keyboard.down('ArrowRight'); for (let i = 0, at; i < 160 && !stand.wet([(at = await here())[0] - 4, at[1]]); i++) await wait(100); await page.keyboard.up('ArrowDown'); await page.keyboard.up('ArrowRight');
    const at = await here(); assert.ok(stand.wet(at) && at[1] === 9960, `over water, not at ${at}`); await shot('on-the-bridge');
    for (let i = 0; i < 3; i++) await page.click('#further'); await wait(1200); await shot('bridge-from-above');
  };
  await page.goto(origin + '/realm.html'); await page.evaluate(() => { localStorage.setItem('dukat-world-life', '{"role":"judge"}'); localStorage.setItem('dukat-soul', '{"animal":"ox","plays":true}'); }); await page.reload();
  await page.waitForSelector('#set-out:not([hidden])'); await wait(1500);
  assert.equal(await text('h1'), 'Lanterntide'); await shot('page');
  assert.equal(await text('#beeps-day'), 'Beep today: A storm threw down my best trees. Take two pieces of wood along.');
  await page.dblclick('#set-out'); await page.waitForSelector('#story-box[open]'); await shot('story'); await page.click('#story-box [data-close]');
  assert.equal(stand.begun(), 1, 'two quick presses begin one trip'); await wait(600); await shot('town');
  const button = page.locator('#town-act');
  for (let i = 0; i < 60 && !/quarrel/.test(await button.textContent()); i++) await wait(100);
  await button.click(); await shot('quarrel'); await page.locator('#case-say button').first().click(); assert.ok(await text('#case-end')); await page.click('#case-box [data-close]');
  assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('dukat-world-life'))).judged, 1);
  await page.click('#menu'); await shot('menu'); await page.click('[data-open="role-box"]'); await shot('roles'); await page.click('#role-box [data-close]');
  if (await page.locator('#menu-box').evaluate((d) => d.open)) await page.keyboard.press('Escape');
  await page.keyboard.down('ArrowDown'); await page.keyboard.down('ArrowRight'); // east along the street, which leads down and right
  for (let i = 0; i < 80 && !/Enter K/.test(await button.textContent()); i++) await wait(80);
  await page.keyboard.up('ArrowDown'); await page.keyboard.up('ArrowRight'); await wait(400);
  const left = await here(); assert.ok(left[0] > temple.x + 8 && Math.abs(left[1] - temple.y) < 3, `at the gate, not at ${left}`); await shot('gate');
  await page.keyboard.press('Enter'); await page.waitForURL(/city\.html/); await page.waitForSelector('#walk-out'); await wait(800); await shot('city');
  await page.click('#walk-out'); await page.waitForURL('**/realm.html'); await page.waitForSelector('body.walks'); assert.deepEqual(await here(), left, 'back at the same place');
  assert.match(await text('#news'), /step out of Kocúrkovo/);
  for (let i = 0; i < 4; i++) { await page.click('#right-turn'); await wait(200); if (i === 1) await shot('turned'); }
  await page.click('#further'); await wait(700); await shot('far'); await page.click('#further'); await wait(500); await shot('map'); await page.click('#closer'); await page.click('#closer');
  await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; }); await wait(300); await shot('larger-text'); await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  await page.click('#menu'); await page.click('#to-page'); await page.waitForSelector('#back-in:not([hidden])'); await shot('lands');
  for (let i = 0; i < 6; i++) await page.click('#further'); await wait(900); await shot('fog'); assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('dukat-atlas'))).seed, 'Pip', 'the city and the walk share one map');
  for (let i = 0; i < 6; i++) await page.click('#closer');
  await page.keyboard.press('h'); await page.click('#back-in'); await wait(500); assert.deepEqual(await here(), left, 'a key pressed beside the walk does nothing later'); assert.ok(await page.evaluate(() => document.body.classList.contains('walks')));
  await page.click('#home'); await page.waitForSelector('#end[open]'); assert.match(await text('#end-title'), /You are home/); await shot('home');
  // What is left of wood and stone comes to the city by cart, once.
  assert.match(await text('#end-cart'), /20 timber and 10 stone/); const store = () => page.evaluate(() => { dispatchEvent(new Event('pagehide')); const { goods, polis } = JSON.parse(localStorage.getItem('dukat-city-to-try')); return [Math.floor(goods.timber), Math.floor(goods.stone), polis.log.filter((l) => /A cart from your walk/.test(l.text)).length]; });
  const had = await page.evaluate(() => { const { goods } = JSON.parse(localStorage.getItem('dukat-city-to-try')); return [Math.floor(goods.timber), Math.floor(goods.stone)]; });
  await page.goto(page.url().replace(/realm\.html.*/, 'city.html')); await page.waitForSelector('#dock'); await wait(500); assert.match(await text('#told'), /brings 20 timber and 10 stone/); await shot('cart');
  const got = await store(); assert.ok(got[0] - had[0] >= 19 && got[1] - had[1] >= 9 && got[2] === 1, `${had} ${got}`); await page.reload(); await page.waitForSelector('#dock'); await wait(500); assert.equal((await store())[2], 1, 'the cart is unloaded once');
  await threes();
  // With a wallet: eight patrons in three groups.
  await page.addInitScript(() => { window.keplr = { experimentalSuggestChain: async () => {}, enable: async () => {}, getKey: async () => ({ bech32Address: 'dukat1check', pubKey: new Uint8Array(33), name: 'check' }) }; localStorage.setItem('dukat-practice-connected', '1'); });
  await page.goto(origin + '/realm.html'); await page.waitForSelector('#choose:not([hidden])', { state: 'attached' }); await page.locator('#gods h3').first().evaluate((e) => e.scrollIntoView({ block: 'center' })); await shot('patrons');
  assert.deepEqual(await page.locator('#gods h3').allTextContents(), ['Order', 'Chaos', 'The middle']); assert.equal(await page.locator('#gods input').count(), 8);
  // Chance sets a new wallet down on a raft, and it steers to the shore.
  await page.addInitScript(() => { window.keplr.getKey = async () => ({ bech32Address: 'dukat1chance', pubKey: new Uint8Array(33), name: 'chance' }); });
  await page.reload(); await page.waitForSelector('#chance:not([hidden])'); const chances = async (name) => { await page.locator('#chance').evaluate((e) => e.scrollIntoView({ block: 'center' })); await shot(name); };
  assert.match(await text('#chance-ask'), /1 groš \(0\.01\sDUKT\)/); assert.match(await text('#cost'), /next camp 20 groše \(0\.2\sDUKT\)/); await chances('chance');
  assert.ok(await page.locator('#hide').isHidden(), 'without a map nobody walks unseen'); stand.chance.mayHide = true; await page.waitForSelector('#hide:not([hidden])'); assert.match(await text('#hide-ask'), /unseen for 1 groš/); await chances('may-hide');
  // A hidden way: a place on the small map by the keys and by a touch, a wait for the proof, and an error beside its button.
  const { mayHide, ...before } = stand.chance; Object.assign(stand.chance, { state: 'ready', again: 86000, place: { x: temple.x + 40, y: temple.y + 40 }, unseen: { walks: 0, left: 16, steps: 224, fee: '0.01 DUKT' } });
  await page.waitForSelector('#unseen:not([hidden])'); assert.ok(await page.locator('#chance-go').isHidden(), 'first a hidden walk'); assert.ok(await page.isDisabled('#unseen-go')); await page.focus('#unseen-map');
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('Shift+ArrowUp'); await page.waitForFunction(() => /You go 9 steps to the north\./.test(document.getElementById('unseen-words').textContent)); await page.locator('#unseen').evaluate((e) => e.scrollIntoView({ block: 'center' })); await wait(700); await shot('unseen');
  const small = await page.locator('#unseen-map').boundingBox(); assert.ok(small.width <= width && Math.abs(small.width - small.height) < 2); await page.locator('#unseen-map').click({ position: { x: small.width / 2 + 20, y: small.height / 2 } }); assert.match(await text('#unseen-words'), /to the east|water|snow/); await page.focus('#unseen-map'); for (let i = 0; i < 40; i++) await page.keyboard.press('ArrowLeft'); assert.match(await text('#unseen-words'), /224 steps|water|snow/);
  for (let i = 0; i < 28; i++) await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowUp'); if (await page.isEnabled('#unseen-go')) { await page.dblclick('#unseen-go'); assert.match(await text('#unseen-words'), /works out your proof/); await shot('proving'); await page.waitForSelector('#unseen-wrong:not([hidden])'); assert.ok(await page.isEnabled('#unseen-go')); await shot('not-signed'); } else console.log('that place is under water, so no proof was tried');
  Object.assign(stand.chance, { unseen: { walks: 1, left: 15, steps: 224, fee: '0.01 DUKT' } }); await page.waitForSelector('#chance-go:not([hidden])'); assert.equal(await text('#chance-go'), 'Begin my trip here'); await chances('unseen-again');
  // An own land with a sealed formation, a rival who has challenged its owner, and a rival's land with a seal.
  const goods = { wood: 100, ore: 50, fish: 50, grain: 50 }, own = { number: 100, x: 9300, y: 400, mine: true, hoplites: 1, helpers: 0, defenders: 3, formation: 0, level: 1, buildings: [], costs: [], swaps: [], daily: goods, waiting: goods, trips: 1, height: 5, sealed: true, orders: 2, rival: 4100, settles: 540, opens: 2 };
  Object.assign(stand.helps, { watch: 2, mostHoplites: 10, hopliteCost: { ore: 5, fish: 10, grain: 10 }, buildings: [], formations: [{ name: 'Ring', does: 'They stand evenly around the camp' }, { name: 'Phalanx', does: 'They stand close together' }], lands: [own, { ...own, number: 101, x: 9500, mine: false, orders: 0, rival: 0, opens: 0, dare: 4100 }] });
  await page.waitForSelector('#lands button:text("Open my sealed formation")'); assert.match(await text('#lands'), /A rival has challenged you\. You can open your sealed formation, shield wall, for 9 minutes/); await page.locator('#lands').evaluate((e) => e.scrollIntoView()); await shot('sealed');
  assert.match(await text('#attack-words'), /can open it for 9 minutes/); await page.locator('#attack-words').evaluate((e) => e.scrollIntoView({ block: 'center' })); await shot('sealed-rival');
  await page.click('#lands button:text("Defend it")'); await page.waitForSelector('#drill[open]'); assert.equal(await page.inputValue('#drill-seal'), '2'); assert.ok(await page.isDisabled('#drill .go'), 'nothing is changed yet'); await page.selectOption('#drill-seal', '1'); assert.ok(await page.isEnabled('#drill .go')); await page.locator('#drill-seal').evaluate((e) => e.scrollIntoView({ block: 'center' })); await shot('drill'); await page.click('#drill [data-close]');
  Object.assign(stand.helps, { lands: [] }); await page.waitForFunction(() => !/sealed/i.test(document.getElementById('lands').textContent));
  // A find on the map, one beside the player, and the secret store with its own error beside its button.
  stand.chance.unseen.found = { pieces: 5, taken: 0, signs: [{ x: temple.x + 60, y: temple.y - 20, steps: 60 }, { x: temple.x + 180, y: temple.y + 200, steps: 170 }] }; await page.waitForSelector('#unseen-sign:not([hidden])'); assert.equal(await text('#unseen-sign'), 'Choose the nearest find, 60 steps to the north'); assert.ok(await page.locator('#found').isHidden()); assert.ok(await page.locator('#stash').isHidden());
  await page.click('#unseen-sign'); assert.match(await text('#unseen-words'), /60 steps to the north|water|snow/); await page.locator('#unseen').evaluate((e) => e.scrollIntoView({ block: 'center' })); await shot('finds');
  stand.chance.unseen.found.good = 'wood'; await page.waitForSelector('#found:not([hidden])'); assert.match(await text('#found-words'), /5 wood/); await page.dblclick('#found-take'); await page.waitForSelector('#told[open]'); await page.click('#told-close'); await page.locator('#found').evaluate((e) => e.scrollIntoView({ block: 'center' })); await shot('found');
  stand.chance.store = { goods: { wood: 15, grain: 5 } }; await page.waitForSelector('#stash:not([hidden])'); assert.match(await text('#stash-words'), /^In it are 15 wood, 5 grain\./); assert.ok(await page.locator('#stash-ore').isHidden());
  await page.click('#stash-open'); assert.match(await text('#stash-wrong'), /how much/); await page.fill('#stash-wood', '3'); await wait(5500); assert.equal(await page.inputValue('#stash-wood'), '3', 'a refresh keeps the number'); { const sent = page.waitForRequest((r) => r.url().endsWith('/api/prepare')); await page.click('#stash-open'); assert.deepEqual((await sent).postDataJSON().intent.goods, { wood: 3 }); } await page.waitForSelector('#stash-wrong:not([hidden])'); await page.locator('#stash').evaluate((e) => e.scrollIntoView({ block: 'center' })); await shot('store');
  await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; }); await shot('store-larger'); await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  stand.chance.store = { goods: {}, lost: true }; await page.waitForFunction(() => /begin a new store/.test(document.getElementById('found-take').textContent)); assert.match(await text('#found-words'), /is lost\.$/); assert.ok(await page.locator('#stash-open').isHidden()); await chances('store-elsewhere');
  delete stand.chance.store; delete stand.chance.unseen.found; await page.waitForSelector('#found', { state: 'hidden' });
  const lucia = { operator: 'dukatvaloper1lucia', name: 'Lucia <b>' }; stand.chance.unseen.helpFee = '0.01 DUKT'; stand.chance.unseen.helpers = [lucia]; await page.waitForSelector('#unseen-by:not([hidden])'); assert.ok(await page.locator('#unseen-learns').isHidden()); assert.match(await text('#unseen-go'), /^Go there unseen for 1 groš/);
  await page.selectOption('#unseen-who', lucia.operator); assert.match(await text('#unseen-learns'), /^The computer of Lucia <b> learns where you walk/); assert.match(await text('#unseen-go'), /^Ask for the proof, 2 groše/); await page.focus('#unseen-who'); await page.locator('#unseen-who').evaluate((e) => e.scrollIntoView({ block: 'center' })); await shot('helper'); await wait(5500); assert.equal(await page.locator('#unseen-who').inputValue(), lucia.operator, 'a refresh keeps the choice');
  if (await page.isEnabled('#unseen-go')) { const sent = page.waitForRequest((r) => r.url().endsWith('/api/realm/unseen')); await page.click('#unseen-go'); assert.equal((await sent).postDataJSON().helper, lucia.operator); await page.waitForSelector('#unseen-wrong:not([hidden])'); }
  stand.chance.unseen.wish = { operator: lucia.operator, again: 480 }; stand.chance.unseen.told = lucia.operator; await page.waitForSelector('#wish:not([hidden])'); assert.ok(await page.locator('#unseen').isHidden()); assert.ok(await page.locator('#chance-go').isHidden()); assert.ok(await page.locator('#wish-drop').isHidden()); assert.match(await text('#wish-words'), /in 8 minutes/); assert.match(await text('#chance-words'), /only the computer of Lucia <b> knows it/); await chances('wish');
  stand.chance.unseen.wish.again = 0; await page.waitForSelector('#wish-drop:not([hidden])'); await page.dblclick('#wish-drop'); await page.waitForSelector('#told[open]'); await page.click('#told-close'); await chances('wish-late'); delete stand.chance.unseen.wish; delete stand.chance.unseen.told; await page.waitForSelector('#unseen:not([hidden])');
  delete stand.chance.unseen; delete stand.chance.place; Object.assign(stand.chance, before); await page.waitForSelector('#unseen', { state: 'hidden' });
  stand.chance.state = 'waits'; await page.waitForFunction(() => /next block draws/.test(document.getElementById('chance-words').textContent)); assert.ok(await page.locator('#chance-ask').isHidden());
  Object.assign(stand.chance, { state: 'ready', again: 86000, place: { x: 8523, y: 4987, raft: true } }); await page.waitForSelector('#chance-go:not([hidden])'); assert.match(await text('#chance-words'), /on a raft/); await chances('drawn');
  assert.equal(await page.locator('#start').inputValue(), '-1', 'the new place is chosen at once');
  await page.dblclick('#chance-go'); await page.waitForSelector('body.walks'); assert.match(await text('#news'), /drift on a raft/); await wait(1500); await shot('raft'); assert.match(await text('#goal-words'), /nearest shore is/);
  for (let i = 0; i < 90 && !/step ashore/.test(await text('#news')); i++) { const [dx, dy] = await page.evaluate(async () => { const { trip } = await (await fetch('/api/realm')).json(); return [trip.x, trip.y]; }); const way = stand.shore(dx, dy); await page.evaluate((act) => fetch('/api/realm/do', { method: 'POST', body: JSON.stringify({ address: 'dukat1chance', act, times: 5 }) }), way); await page.keyboard.press('ArrowUp'); await wait(170); }
  await wait(600); await shot('ashore'); for (let i = 0; i < 3; i++) await page.click('#further'); await wait(900); await shot('wide-sight');
  assert.deepEqual(errors, [], size); await context.close(); server.close(); console.log(`${size} is fine`);
}

(async () => {
  const { chromium } = require('playwright'), [folder = 'pictures', only] = process.argv.slice(2); fs.mkdirSync(folder, { recursive: true });
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  try { for (const size of only ? [only] : sizes) await check(browser, folder, size); } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
