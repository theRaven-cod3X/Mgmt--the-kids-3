import test from 'node:test';
import assert from 'node:assert/strict';
import { examples } from '../scripts/check-city.cjs';
import { daylight, nextStep, stillFrame, streets, suggestion } from '../tools/dukat-chain/cmd/dukat-wallet/page/city-view.js';
import { Picture, variant } from '../tools/dukat-chain/cmd/dukat-wallet/page/city-draw.js';
import { KINDS, build, doing, fit, fresh, ground, hinder, pass, restore } from '../tools/dukat-chain/cmd/dukat-wallet/page/city-rules.js';

const day = 1440;
test('the seasons wrap after four weeks, with shorter winter days and continuous light through midnight', () => {
  assert.deepEqual([0, 7, 14, 21, 28].map(d => daylight(d * day).season.name), ['Spring', 'Summer', 'Autumn', 'Winter', 'Spring']);
  assert.ok(daylight(7 * day + 360).dark < daylight(21 * day + 360).dark);
  assert.equal(daylight(day - 1).dark, daylight(day).dark);
  for (let m = 0; m < 28 * day; m += 5) {
    const { dark, warmth } = daylight(m);
    assert.ok(dark >= 0 && dark <= 1 && warmth >= 0 && warmth <= 1);
    assert.equal(daylight(m, false).dark, 0);
    assert.equal(daylight(m, false).warmth, 0);
  }
});

test('the guide previews legal sites without spending, then follows the actual city through the first bakery', () => {
  let c = fresh();
  const built = [];
  for (let turn = 0; turn < 18; turn++) {
    const before = JSON.stringify(c), { kind } = nextStep(c);
    if (!kind) { pass(c, 120); continue; }
    const spot = suggestion(c, kind);
    assert.ok(spot, kind);
    const site = fit(c, kind, spot.x, spot.y);
    assert.equal(hinder(c, kind, ...site), null);
    if (kind === 'farm') assert.equal(ground(site[0] + 2, site[1] + 2).ground, 'soil');
    assert.equal(JSON.stringify(c), before);
    assert.equal(build(c, kind, ...site), null);
    built.push(kind);
    pass(c, 60);
    c = restore(JSON.stringify(c));
    if (kind === 'bakery') break;
  }
  assert.deepEqual(built, ['farm', 'camp', 'quarry', 'home', 'home', 'home', 'home', 'home', 'well', 'bakery']);
  for (const i of c.items.filter(i => i.kind === 'home')) assert.equal(doing(c, i).word, 'thrives');
});

test('a different start can block a suggestion or need more goods', () => {
  const c = fresh(), first = suggestion(c, 'farm');
  build(c, 'home', first.x, first.y);
  const next = suggestion(c, 'farm');
  assert.notDeepEqual(next, first);
  assert.equal(hinder(c, 'farm', ...fit(c, 'farm', next.x, next.y)), null);
  c.goods.lumber = 0;
  assert.match(nextStep(c).text, /15 more lumber/);
});

test('people, damage and feasts are independent, including during a festival', async () => {
  const { saves } = await examples();
  const angry = restore(saves.angry);
  assert.match(nextStep(angry).text, /hungry/);
  assert.equal(streets(angry), '3 angry homes · 1 troublemaker · 1 damaged work');
  angry.party = 60;
  assert.equal(streets(angry), 'Festival · 3 angry homes · 1 troublemaker · 1 damaged work');
  assert.equal(streets(restore(saves.festival)), 'Festival');
  assert.equal(streets(restore(saves.town)), '');
});

test('the still picture ignores elapsed time in full daylight, and notices changes to the street', async () => {
  const { saves } = await examples(), c = restore(saves.town);
  c.minutes = 720;
  const start = stillFrame(c, true);
  c.minutes += 5;
  assert.equal(stillFrame(c, true), start);
  c.minutes = 0;
  assert.notEqual(stillFrame(c, true), start);
  assert.equal(stillFrame(c, false), start);
  for (const change of [() => c.party++, () => c.items[1].mood = 8, () => c.items[1].larder.grain = 0, () => c.items[1].level++, () => c.items[5].post = true]) {
    const before = stillFrame(c, false);
    change();
    assert.notEqual(stillFrame(c, false), before);
  }
});

// Record canvas operations, including the offscreen pieces. Keep the tests independent of browsers and native packages.
function drawing(t) {
  let calls = 0;
  const check = (...args) => {
    for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) assert.fail('invalid drawing coordinate');
  };
  const paint = (...args) => { calls++; check(...args); };
  const gradient = () => ({ addColorStop: check });
  const canvas = () => {
    const pen = { beginPath: check, closePath: check, moveTo: check, lineTo: check, quadraticCurveTo: check, ellipse: check, arc: check,
      reset: check, translate: check, rotate: check, scale: check, clip: check, rect: check, fillText: paint, fill: paint, stroke: paint,
      fillRect: paint, clearRect: paint, drawImage: paint, createLinearGradient: gradient, createRadialGradient: gradient };
    return { width: 390, height: 780, getContext: () => pen };
  };
  const old = globalThis.document;
  globalThis.document = { createElement: canvas };
  t.after(() => { if (old) globalThis.document = old; else delete globalThis.document; });
  const picture = new Picture(canvas());
  picture.dpr = 1;
  return { picture, canvas, count: () => calls };
}

test('all building portraits and scenes draw finite coordinates, with reusable ground and models', async t => {
  const { saves } = await examples();
  const { picture, canvas, count } = drawing(t);
  for (const kind of ['market', ...Object.keys(KINDS)]) new Picture(canvas()).portrait(kind);
  for (const [name, text] of Object.entries(saves)) {
    const c = restore(text), p = picture;
    const before = JSON.stringify(c);
    const draw = () => p.draw(c, null, c.walkers.map(w => ({ ...w, coat: '#BB5544', x: w.trail.at(-1)[0] + 0.5, y: w.trail.at(-1)[1] + 0.5 })), null, { night: true, motion: false });
    const start = count();
    draw();
    const cold = count() - start, models = [...p.models.values()], tiles = [...p.patches.values()];
    const mid = count();
    draw();
    const warm = count() - mid;
    t.diagnostic(`${name} · ${cold} then ${warm} paint calls`);
    assert.ok(warm > 0 && warm < 1500);
    assert.equal(p.models.size, models.length);
    assert.equal(p.patches.size, tiles.length);
    assert.ok([...p.models.values()].every((m, j) => m === models[j]));
    assert.ok([...p.patches.values()].every((m, j) => m === tiles[j]));
    assert.equal(JSON.stringify(c), before);
    if (name === 'new') assert.ok(warm * 5 < cold);
    p.map(canvas(), c);
  }
});

test('the same location and saved seed give the same materials, and other seeds vary', () => {
  const i = fresh().items[1], choices = new Set();
  for (let seed = 0; seed < 100; seed++) {
    const c = { folk: { seed } };
    choices.add(variant(c, i));
    assert.equal(variant(c, i), variant(structuredClone(c), { ...i, level: 4 }));
  }
  assert.equal(choices.size, 4);
});

test('changing time does not rebuild the land until a new season, and turning the map reuses the pieces', async t => {
  const { picture: p, count } = drawing(t);
  const c = restore((await examples()).saves.new);
  const draw = (motion = false) => p.draw(c, null, [], null, { motion, time: 1, night: true, effects: [{ x: 52, y: 45, kind: 'gold', at: 0 }] });
  draw();
  const floor = p.key, models = p.models, tiles = p.patches;
  const before = count();
  draw();
  const warm = count() - before;
  const repeated = count();
  p.draw(c, null, [], null, { motion: false, time: 9, night: true });
  assert.equal(count() - repeated, warm, 'no moving effects');
  c.minutes = 23 * 60;
  draw(true);
  assert.equal(p.key, floor);
  p.view.turn++;
  draw();
  assert.notEqual(p.key, floor);
  assert.equal(p.models, models);
  assert.equal(p.patches, tiles);
  c.minutes = 21 * day;
  draw();
  assert.notEqual(p.models, models);
  assert.notEqual(p.patches, tiles);
  const winter = p.models;
  c.best++;
  draw();
  assert.notEqual(p.models, winter);
});
