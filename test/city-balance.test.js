// The pace of the practice city: page/balance.js, page/council.js and what Pip proposes. The numbers may change, these results should stay.
import test from 'node:test';
import assert from 'node:assert/strict';
const page = new URL('../tools/dukat-chain/cmd/dukat-wallet/page/', import.meta.url).href;
const [B, R, C, K, P, V, J] = await Promise.all(['balance', 'city-rules', 'craft', 'council', 'polis', 'city-view', 'journey'].map((n) => import(`${page}${n}.js`)));
const { fresh, build, pass, people, read, GOODS, KINDS, LANDS } = R, DAY = 1440;
const put = (c, kind, x, y) => { const had = { ...c.goods }; for (const g of GOODS) c.goods[g] = 9999; assert.equal(build(c, kind, x, y), null, `${kind} ${x},${y}`); Object.assign(c.goods, had); const i = c.items.at(-1); i.left = 0; delete i.paid; return i; };
const city = (best = 3) => { const c = fresh(); c.best = best; c.known = Object.keys(C.STEPS); for (const g of GOODS) c.goods[g] = 300; P.polisOf(c).seed = 7; for (const i of c.items) if (i.kind === 'home') Object.assign(i, { people: 8, mood: 70 }); return c; };

/** A player who does only what Pip says, once an hour. */
function pip(land, days) {
  let c = R.tread(fresh(land)), hungry = 0; P.polisOf(c).seed = 11; const when = {};
  for (let t = 0; t < days * 24 && c.best < 2; t++) {
    for (let k = 0; k < 2; k++) {
      const s = V.nextStep(c); assert.ok(s.text && (s.kind || s.item || s.dialog || /bake/.test(s.text)), s.text);
      if (s.path) { assert.ok(s.path.length); for (const [x, y] of s.path) assert.equal(build(c, 'road', x, y), null, s.text); continue; }
      if (s.kind) { const at = V.suggestion(c, s.kind); assert.ok(at, `${s.kind} has a place`); assert.equal(build(c, s.kind, ...R.fit(c, s.kind, at.x, at.y)), null, s.kind); when[s.kind] ??= c.minutes; continue; }
      if (s.dialog === 'hall-box') { if (c.polis.trouble) P.letCome(c, true); while (c.polis.asks.length) if (P.answer(c, 0, true)) P.answer(c, 0, false); if (c.best && !c.polis.law) P.decree(c, 'mixed'); }
      if (s.dialog === 'study-box') { const id = Object.keys(C.STEPS).find((i) => !C.hindered(c, i)); assert.ok(id); C.learn(c, id); }
      if (/Tap the bakehouse/.test(s.text)) C.bake(c, c.items.find((i) => i.kind === 'bakehouse'), !/bread again/.test(s.text));
    }
    pass(c, 60); if (R.larder(c) <= 0) hungry++;
    if (t % 48 === 0) { c = read(JSON.stringify(c)); assert.ok(c); }
  }
  return { c, hungry, when };
}
test('who only follows Pip reaches a town on every coast, and nobody is ever hungry', () => {
  for (const land of LANDS.keys()) {
    const { c, hungry } = pip(land, 24); assert.equal(c.best, 2, `${LANDS[land].name}: ${people(c)} people, ${c.known?.length} crafts`); assert.equal(hungry, 0, LANDS[land].name);
    const day = c.minutes / DAY; assert.ok(day > 7 && day < 20, `${LANDS[land].name}: a town on day ${day.toFixed(1)}`);
    const met = R.joined(c); for (const i of c.items) if (['farm', 'camp', 'quarry'].includes(i.kind) && !i.left && c.minutes > DAY) assert.ok(met.has(i.id) || V.nextStep(c).path, `${i.kind} has a road`);
  }
  R.tread(fresh());
});

test('a size needs people and crafts, and a size that was reached stays', () => {
  const c = city(1); c.known = []; for (const i of c.items) if (i.kind === 'home') i.people = 60;
  pass(c, 5); assert.equal(c.best, 1); assert.match(C.closed(c, 'masks').why, /90 people and 2 crafts/);
  c.known = ['wheel', 'oven']; pass(c, 5); assert.equal(c.best, 2); c.known = ['wheel']; for (const i of c.items) if (i.kind === 'home') i.people = 1; pass(c, 5); assert.equal(c.best, 2);
});

test('people come one by one, only to a full larder, and hunger drives them away', () => {
  const c = city(0); for (const i of c.items) if (i.kind === 'home') i.people = 4; const n = people(c);
  pass(c, B.FOLK.soon); assert.equal(people(c), n + 1, 'a young camp fills quickly'); pass(c, B.FOLK.soon); assert.equal(people(c), n + 2);
  const d = city(1); d.items[1].people = 1; const m = people(d); pass(d, 3 * B.FOLK.every); assert.equal(people(d), m + 3, 'slower in a village');
  c.goods.grain = 0; c.goods.bread = 0.5; assert.equal(R.fed(c), false); const now = people(c); pass(c, DAY); assert.ok(people(c) < now);
});

test('a camp that starved, even to the last person, can begin again with what Pip says', () => {
  const c = fresh(); P.polisOf(c).seed = 5; pass(c, 10 * DAY); assert.equal(people(c), B.FOLK.stay); for (const i of c.items) if (i.kind === 'home') i.people = 0;
  for (let h = 0; h < 12 * 24; h++) { const s = V.nextStep(c); if (s.path) for (const [x, y] of s.path) build(c, 'road', x, y); else if (s.kind) { const at = V.suggestion(c, s.kind); if (at) build(c, s.kind, ...R.fit(c, s.kind, at.x, at.y)); } else if (s.dialog === 'hall-box') while (c.polis.asks.length) P.answer(c, 0, false); pass(c, 60); }
  assert.ok(people(c) >= 30, `${people(c)} people`);
});

test('repairs begin with the village, leave a rest for the builders, and only slow the works down', () => {
  const c = city(1); put(c, 'farm', 45, 63); const need = R.repairs(c); assert.ok(need.timber > B.REPAIRS.work.timber); assert.deepEqual(R.repairs({ ...c, best: 0 }), { timber: 0, stone: 0 });
  c.minutes = DAY + 350; const had = c.goods.stone; pass(c, 10); assert.ok(c.goods.stone < had); assert.equal(c.polis.shabby, false);
  const quick = R.flows(c).grain; c.goods.stone = B.REPAIRS.spare; c.minutes = 2 * DAY + 350; const items = c.items.length; pass(c, 10);
  assert.equal(c.polis.shabby, true); assert.equal(c.goods.stone, B.REPAIRS.spare); assert.equal(c.items.length, items); assert.ok(R.flows(c).grain < quick); assert.ok(read(JSON.stringify(c)));
  c.goods.stone = 300; c.minutes = 3 * DAY + 350; pass(c, 10); assert.equal(c.polis.shabby, false);
});

test('idle hands weigh on every home, but not in a camp', () => {
  const c = city(1); for (const i of c.items) if (i.kind === 'home') i.people = 15; assert.equal(R.bored(c), B.IDLE.most); const h = c.items.find((i) => i.kind === 'home'); assert.ok(R.feels(c, h).some(([w]) => w === 'idle hands'));
  for (const i of c.items) if (i.kind === 'home') i.people = 9; assert.equal(R.bored(c), 0, 'fewer than thirty people');
});

test('each coast is good at something else', () => {
  const rate = (land, kind) => { const c = { ...fresh(land) }; return R.lavish(c, { kind }); };
  assert.equal(rate(0, 'farm'), 1); assert.ok(rate(1, 'amber') > 1 && rate(1, 'bloomery') < 1); assert.ok(rate(2, 'bloomery') > 1 && rate(2, 'farm') < 1); assert.ok(rate(3, 'farm') > 1 && rate(3, 'camp') < 1); assert.equal(rate(2, 'mill'), 1);
  for (const name of Object.keys(B.LANDS)) assert.ok(LANDS.some((l) => l.name === name));
});

test('the temple grows in three parts, each is paid when it begins, and it blesses only when it stands', () => {
  const c = city(), at = V.suggestion(c, 'temple'); for (const g of GOODS) c.goods[g] = 600; assert.equal(build(c, 'temple', ...R.fit(c, 'temple', at.x, at.y)), null);
  const t = c.items.at(-1); assert.equal(c.goods.stone, 600 - B.TEMPLE[0].cost.stone); assert.match(R.goOn(c, t), /still at work/);
  for (let part = 1; part < 3; part++) {
    pass(c, KINDS.temple.time); assert.ok(R.waits(t)); assert.equal(R.stands(c, 'temple'), false); assert.ok(read(JSON.stringify(c)));
    c.goods.boards = 0; assert.match(R.goOn(c, t), /boards/); for (const g of GOODS) c.goods[g] = 600; assert.equal(R.goOn(c, t), null); assert.match(R.goOn(c, t), /still at work/); assert.equal(t.paid, part + 1);
  }
  pass(c, KINDS.temple.time); assert.equal(R.stands(c, 'temple'), true); assert.equal(R.waits(t), false);
  const old = city(); put(old, 'temple', t.x, t.y).left = 1500; pass(old, 2 * DAY); assert.equal(R.stands(old, 'temple'), true, 'one that was begun before needs nothing more');
});

test('a trouble that nobody prepared for weighs on homes for about a day', () => {
  const c = city(1); c.polis.trouble = { kind: 'quarrel', day: P.today(c), yield: false }; c.minutes = 355; pass(c, 5);
  const h = c.items.filter((i) => i.kind === 'home'); assert.ok(h.every((i) => i.sad >= 25)); pass(c, 2 * DAY); assert.ok(h.every((i) => !i.sad));
  c.goods.grain = 1000; P.TROUBLES.raiders.come(c, false); assert.ok(c.goods.grain <= 1000 - B.WEIGHS.most);
});

test('each law has something of its own', () => {
  const c = city(1); P.decree(c, 'stoic'); put(c, 'well', 52, 49); P.TROUBLES.quarrel.come(c, false); assert.ok(R.feels(c, c.items[1]).some(([w]) => w === 'a trouble well met'));
  const d = city(1), before = d.goods.timber; P.decree(d, 'cynic'); R.clear(d, d.items[1]); assert.ok(d.goods.timber >= Math.min(before + KINDS.home.cost.timber, R.room(d)));
  const e = city(1); P.decree(e, 'mixed'); assert.match(P.decree(e, 'stoic'), /7 days/); e.minutes += 7 * DAY; assert.equal(P.decree(e, 'stoic'), null);
});

test('a larger city needs more barrels for a feast', () => {
  const c = city(); assert.equal(R.banquet(c).beer, 40); for (const i of c.items) if (i.kind === 'home') i.people = 40; assert.equal(R.banquet(c).beer, 80); assert.equal(R.banquet(c, true).cakes, 60);
});

const dawn = (c, day) => { c.minutes = day * DAY + 355; const news = pass(c, 5); return news; };
test('the council of a stronghold names three wishes; one is picked, thanked in public, and nothing runs out', () => {
  const small = city(2); dawn(small, 3); assert.equal(K.councilOf(small), null);
  const c = city(); assert.ok(dawn(c, 3).some((n) => /three wishes/.test(n))); const k = K.councilOf(c); assert.equal(new Set(k.offer).size, 3);
  assert.ok(k.offer.some((id) => K.WANTED[id].side === 'stoic') && k.offer.some((id) => K.WANTED[id].side === 'cynic')); assert.match(K.pickWish(c, 'nothing'), /does not wish/);
  k.offer = ['bread', 'lights', 'calm']; assert.equal(K.pickWish(c, 'bread'), null); assert.deepEqual(K.asked(c, 'bread'), { bread: 40 });
  dawn(c, 30); assert.equal(k.pick.id, 'bread', 'it waits as long as it takes'); c.goods.bread = 39; assert.match(K.give(c), /1 more bread/);
  for (let load = 1; load <= B.LOADS.of; load++) {
    c.goods.bread = 100; assert.equal(K.give(c), null); assert.equal(c.goods.bread, 60); assert.match(K.give(c), load < B.LOADS.of ? /on its way/ : /nothing/, 'a double press sends one cart'); assert.equal(c.goods.bread, 60);
    if (load < B.LOADS.of) { assert.deepEqual(K.progress(c), { far: load, need: 4, ready: false }); assert.ok(read(JSON.stringify(c))); c.minutes += B.LOADS.every; assert.equal(K.progress(c).ready, true); }
  }
  assert.deepEqual(k.won.map((w) => w.id), ['bread']); assert.match(c.polis.log.at(-1).text, /a banner stands/); assert.equal(K.pause(c), 1, 'it has met seven days ago and more'); assert.ok(read(JSON.stringify(c)));
  dawn(c, 38); assert.equal(k.offer.length, 3); k.won.push({ id: 'lights', day: 38 }); k.offer = []; dawn(c, 40); assert.equal(k.offer.length, 0); assert.equal(K.pause(c), 5); dawn(c, 45); assert.equal(k.offer.length, 3); assert.ok(!k.offer.includes('bread'), 'not the same again');
});
test('every wish can come true, and none asks for what a city cannot have', () => {
  for (const [id, w] of Object.entries(K.WANTED)) {
    assert.ok(K.SIGNS[w.sign] && ['stoic', 'cynic'].includes(w.side) && w.text.endsWith('.'), id); assert.equal(Boolean(w.gives) + Boolean(w.days) + Boolean(w.far), 1, id);
    for (const g of Object.keys(w.gives || {})) assert.ok(GOODS.includes(g));
  }
  const c = city(); dawn(c, 3); const k = K.councilOf(c), pick = (id) => { k.offer = [id]; assert.equal(K.pickWish(c, id), null); };
  const days = (n, f = () => {}) => { for (let d = 0; d < n; d++) { const b = c.goods; for (const g of GOODS) b[g] = 300; f(); pass(c, DAY); } };
  pick('feast'); for (const g of GOODS) c.goods[g] = 300; R.feast(c, true); pass(c, DAY); assert.deepEqual(K.progress(c), { far: 1, need: 3 }); assert.ok(read(JSON.stringify(c))); days(2); assert.equal(k.won.at(-1).id, 'feast');
  pick('feast'); days(3, () => { if (!c.party) assert.equal(R.feast(c), null); }); assert.equal(k.won.length, 2, 'three small feasts do as well');
  pick('wells'); put(c, 'well', 52, 49); pass(c, DAY); assert.deepEqual(K.progress(c), { far: 0, need: 4 }); put(c, 'well', 55, 45); days(4); assert.equal(k.won.at(-1).id, 'wells');
  pick('calm'); for (const i of c.items) if (i.kind === 'home') i.mood = 20; c.minutes = 9 * DAY + 715; pass(c, 5); assert.equal(k.pick.run, 0); for (let d = 0; d < 4; d++) { c.minutes = (10 + d) * DAY + 715; for (const i of c.items) if (i.kind === 'home') i.mood = 90; pass(c, 5); } assert.equal(k.won.at(-1).id, 'calm');
  assert.ok(J.UNITS);
});
test('who only follows Pip builds the temple within the hour and fulfils three wishes by day 60', async () => {
  const T = await import(new URL('../scripts/try-city.mjs', import.meta.url).href), { first, wishes, hungry, full } = T.play(2, 60); R.tread(fresh());
  assert.ok(first.temple > 25 && first.temple < 40, `temple on day ${first.temple}`); assert.ok(wishes >= 3, `${wishes} wishes`); assert.equal(hungry, 0); assert.ok((full.grain || 0) < 40, `grain is full ${full.grain} percent of the time`);
});
test('a market day takes the spare grain for one day and leaves a decoration, and nothing else changes', async () => {
  const F = await import(`${page}fair.js`), c = city(1), day = 7 + B.FAIR.day, had = Object.keys(c.goods).length; c.goods.grain = 300;
  const keep = R.room(c) * B.FAIR.keep, dawnOf = (d) => { c.minutes = (d - 1) * DAY + 355; return pass(c, 5); }; const day0 = [...Array(9)].map((_, k) => k + 8).find((d) => { const x = structuredClone(c); x.minutes = (d - 1) * DAY + 355; return pass(x, 5).some((n) => /Market day/.test(n)); });
  assert.ok(day0, 'one of seven days'); assert.ok(dawnOf(day0).some((n) => /Market day/.test(n))); assert.ok(read(JSON.stringify(c))); assert.ok(day);
  const news = pass(c, DAY + 60); assert.ok(news.some((n) => /took \d+ grain and left a crown of ears/.test(n)), news.join()); assert.ok(c.goods.grain <= keep + 1 && c.goods.grain > 0); assert.equal(c.polis.fair.held, 1); assert.equal(Object.keys(c.goods).length, had);
  const poor = city(1); poor.goods.grain = 100; poor.minutes = (day0 - 1) * DAY + 355; pass(poor, 2 * DAY); assert.equal(poor.polis.fair, undefined, 'nothing to spare, nothing lost');
  assert.equal(new Set([0, 1, 2, 3].map(F.giftOf)).size, 4);
  for (const f of [(d) => d.polis.fair = 1, (d) => d.polis.fair.held = -1, (d) => d.polis.fair.took = 'x', (d) => delete d.polis.fair.until]) { const d = JSON.parse(JSON.stringify(c)); f(d); assert.equal(read(JSON.stringify(d)), null, String(f)); }
});
test('two smithies are enough for a city of 300, and the stores can say so', () => {
  const c = city(); c.goods.tools = 10; let id = 900; for (let k = 0; k < 24; k++) c.items.push({ id: id++, kind: ['farm', 'camp', 'quarry', 'farm'][k % 4], x: 60, y: 60, left: 0 }); for (let k = 0; k < 2; k++) c.items.push({ id: id++, kind: 'smithy', x: 50, y: 50, left: 0 });
  for (const i of c.items) if (i.kind === 'home') i.people = 100; const { made, worn } = R.toolsOf(c); assert.ok(made > worn + 5, `${made} made, ${worn} worn`); assert.ok(worn > 10); c.goods.tools = B.ENOUGH.tools; assert.equal(R.toolsOf(c).rest, true);
});
test('a raid that nobody prepared for costs fifteen mood', () => {
  const c = city(1); for (const i of c.items) if (i.kind === 'home') i.people = 4; pass(c, 3 * DAY); const homes = c.items.filter((i) => i.kind === 'home'); c.polis.trouble = { kind: 'raiders', day: P.today(c), yield: false }; c.minutes += 355 - c.minutes % DAY + (c.minutes % DAY > 355 ? DAY : 0); c.polis.trouble.day = P.today(c);
  const was = homes.map((h) => h.mood); pass(c, 5); assert.ok(homes.every((h, k) => was[k] - h.mood >= 5), 'felt at once'); const low = homes.map((h) => h.mood);
  for (let t = 0; t < 96; t++) { pass(c, 15); homes.forEach((h, k) => { low[k] = Math.min(low[k], h.mood); }); } assert.ok(homes.every((h, k) => was[k] - low[k] >= 14.5), homes.map((h, k) => was[k] - low[k]).join());
});
test('in the first five minutes there is always something to do within 25 seconds', async () => {
  const T = await import(new URL('../scripts/try-city.mjs', import.meta.url).href), PER = 15; // minutes of the city in a second, at the calm pace
  for (const land of LANDS.keys()) {
    const c = R.tread(fresh(land)); P.polisOf(c).seed = 11; let last = 0;
    for (let m = 0; m < 300 * PER; m += 5) { const s = V.nextStep(c); if (m - last >= 4 * PER && !(s.wait && !s.kind)) { last = m; T.follow(c, s, 'mixed'); } assert.ok(m - last <= 25 * PER, `${LANDS[land].name}: ${Math.round((m - last) / PER)} seconds with “${s.text}”`); pass(c, 5); }
  }
  R.tread(fresh());
});
test('the tip about a trouble goes once the player has answered, either way', () => {
  for (const does of [(c) => P.letCome(c, true), (c) => P.prepared(c)]) {
    const c = city(1); put(c, 'farm', 45, 63); for (let x = 50, y = 55; y < 66; y++) build(c, 'road', x, y); c.polis.trouble = { kind: 'raiders', day: P.today(c) + 1, yield: false };
    const tip = /Two people have advice/, first = V.nextStep(c).text; if (tip.test(first)) { does(c); assert.doesNotMatch(V.nextStep(c).text, tip); assert.ok(read(JSON.stringify(c))); } else assert.fail(first);
  }
});
test('after the temple there are at least eight things to do in every five days', async () => {
  const T = await import(new URL('../scripts/try-city.mjs', import.meta.url).href), days = {}; let last = '';
  T.play(0, 60, 'mixed', null, false, (c, hour) => { if (hour < 40 * 24) return; const now = JSON.stringify([c.polis.did, c.party > 0, c.polis.trouble?.yield, c.polis.asks.length, c.band?.length, c.drill?.kind, c.next, K.councilOf(c)?.pick?.sent, K.councilOf(c)?.won.length, c.trips]); if (now !== last) { const k = Math.floor(hour / 120); days[k] = (days[k] || 0) + 1; last = now; } });
  R.tread(fresh()); assert.deepEqual(Object.keys(days).length, 4); assert.ok(Object.values(days).every((n) => n >= 8), JSON.stringify(days));
});
test('a strange council or temple in a saved city is refused', () => {
  const c = city(); dawn(c, 3); K.pickWish(c, K.councilOf(c).offer[0]); assert.ok(read(JSON.stringify(c)));
  for (const f of [(d) => d.polis.council = 1, (d) => d.polis.council.offer = ['toString'], (d) => d.polis.council.pick = { id: 'gold' }, (d) => d.polis.council.won = [{ id: 'bread' }], (d) => d.polis.council.pick.run = -1, (d) => d.polis.council.pick.sent = 4, (d) => d.polis.council.pick.next = 'x', (d) => d.polis.tried = ['x'.repeat(30)], (d) => d.polis.rest = 'x', (d) => d.polis.did = { stroll: 'x' }, (d) => d.polis.shabby = 'yes', (d) => d.polis.proud = 'x', (d) => d.items[1].paid = 1]) { const d = JSON.parse(JSON.stringify(c)); f(d); assert.equal(read(JSON.stringify(d)), null, String(f)); }
});
test('wood and stone from a walk reach the city once a day, once for each trip, and never more than there is room', async () => {
  const H = await import(`${page}haul.js`), kept = {}; globalThis.localStorage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = String(v); } };
  try {
    assert.equal(H.load(0, 0), null); assert.equal(H.load(-1, 2), null); assert.equal(H.load(1.5, 2), null); assert.deepEqual(H.load(2, 1), { timber: 20, stone: 10 }); assert.deepEqual(H.load(5, 9), { timber: 50, stone: 10 }); assert.deepEqual(H.load(99, 9), { timber: B.HAUL.most, stone: 0 });
    const c = city(1); c.goods.timber = c.goods.stone = 50; assert.equal(H.unload(c), null); H.send('a', 2, 1);
    assert.match(H.unload(c), /20 timber and 10 stone/); assert.equal(c.goods.timber, 70); assert.equal(H.unload(c), null); H.send('a', 2, 1); c.minutes += DAY; assert.equal(H.unload(c), null, 'the same trip counts once');
    H.send('b', 3, 0); H.send('c', 1, 0); assert.match(H.unload(c), /30 timber/); H.send('d', 1, 0); assert.equal(H.unload(c), null, 'one cart a day'); c.minutes += DAY; c.goods.timber = R.room(c); assert.match(H.unload(c), /store is full/); assert.ok(read(JSON.stringify(c)));
    for (const bad of ['x', '7', '{"trip":1}', '{"trip":"z","wood":1e9,"stone":0}', '{"trip":"z","wood":"9","stone":0}']) { kept['dukat-city-cart'] = bad; c.minutes += DAY; assert.equal(H.unload(c), null, bad); }
  } finally { delete globalThis.localStorage; }
});
