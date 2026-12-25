import test from 'node:test';
import assert from 'node:assert/strict';
import { borders, examples } from '../scripts/check-city.cjs';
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

test('all 16 wall joins reach exactly the occupied edges after each turn, including gate neighbours', t => {
  const { picture: p } = drawing(t), c = borders();
  const box = p.box.bind(p);
  let edges;
  p.box = (u, v, w, d, z, ...args) => {
    if (!z) {
      if (u + w >= 1) edges |= 1;
      if (v + d >= 1) edges |= 2;
      if (u <= 0) edges |= 4;
      if (v <= 0) edges |= 8;
    }
    return box(u, v, w, d, z, ...args);
  };
  for (const turn of [0, 1, 2, 3]) {
    p.view.turn = turn;
    p.set();
    const masks = new Set();
    for (const wall of c.items.filter(i => i.kind === 'wall')) {
      const [u, v] = p.corner(wall.x, wall.y);
      let expected = 0;
      for (const other of c.items) {
        if (!['wall', 'tower', 'toll'].includes(other.kind)) continue;
        const [a, b] = p.corner(other.x, other.y);
        if (Math.abs(a - u) + Math.abs(b - v) !== 1) continue;
        expected |= a > u ? 1 : b > v ? 2 : a < u ? 4 : 8;
      }
      edges = 0;
      p.item(c, wall, u, v, 0);
      assert.equal(edges, expected, `turn ${turn} at ${wall.x},${wall.y}`);
      masks.add(edges);
    }
    assert.equal(masks.size, 16);
  }
});

test('the cached wall and fence follow additions, turns and removals, including same-length edits', t => {
  const { picture: p } = drawing(t);
  const i = { kind: 'wall', x: 45, y: 45, left: 0 };
  const c = { ...borders(), items: [i] };
  p.set();
  p.ground(c);
  let model;
  const drawImage = p.pen.drawImage;
  p.pen.drawImage = (image, ...args) => { model = image; drawImage(image, ...args); };
  const draw = () => { p.item(c, i, 0, 0, 0); return model; };
  for (const kind of ['wall', 'spikes']) {
    i.kind = kind;
    const alone = draw();
    const next = { ...i, x: 46 };
    c.items.push(next);
    const line = draw();
    assert.notEqual(line, alone);
    assert.equal(draw(), line);
    p.view.turn = 1;
    const turned = draw();
    assert.notEqual(turned, line);
    p.view.turn = 0;
    next.x--; next.y++;
    assert.equal(draw(), turned);
    next.kind = 'road';
    assert.equal(draw(), alone);
    next.kind = kind;
    assert.equal(draw(), turned);
    c.items.pop();
    assert.equal(draw(), alone);
  }
});

test('both gates span the road when shut, change shape and reuse the paving and open model', t => {
  const { picture: p } = drawing(t);
  const i = { id: 1, kind: 'toll', x: 46, y: 46, left: 0 };
  const c = { ...borders(), items: [i, ...[-1, 1].map(dx => ({ ...i, kind: 'road', x: i.x + dx }))] };
  let roadTiles = 0, kerbs = 0;
  const patch = p.patch.bind(p), poly = p.poly.bind(p);
  p.patch = (kind, n) => { if (kind === 'road') roadTiles++; return patch(kind, n); };
  p.poly = (points, fill, ...args) => {
    if (fill === '#BFA268' && p.pen === p.floor.getContext('2d')) kerbs++;
    poly(points, fill, ...args);
  };
  p.draw(c);
  assert.equal(roadTiles, 3);
  assert.equal(kerbs, 8, 'two long edges and the two ends of the street');
  const floor = p.key;
  let model;
  const drawImage = p.pen.drawImage;
  p.pen.drawImage = (image, ...args) => { model = image; drawImage(image, ...args); };
  const draw = () => { p.item(c, i, 0, 0, 0); return model; };
  for (const kind of ['toll', 'tower']) {
    i.kind = kind;
    for (const turn of [0, 1, 2, 3]) {
      p.view.turn = turn;
      delete i.shut;
      const open = draw(), still = stillFrame(c, false);
      i.shut = 1;
      assert.equal(draw(), open, 'only boolean true closes a gate');
      i.shut = true;
      assert.notEqual(stillFrame(c, false), still);
      assert.notEqual(draw(), open);
      // Check the actual beam or chain geometry independently of colour and cache IDs.
      const lines = [], face = new Picture(p.canvas);
      face.dpr = 1; face.view.turn = turn; face.view.zoom = 4; face.set();
      const line = face.line.bind(face);
      face.line = (colour, width, ...path) => { lines.push({ width, path }); line(colour, width, ...path); };
      const barrier = () => {
        lines.length = 0;
        face.item(c, i, 0, 0, 0);
        const { path } = lines.sort((a, b) => b.width - a.width)[0];
        return [path.at(-1)[0] - path[0][0], path.at(-1)[1] - path[0][1]];
      };
      const [dx, dy] = barrier();
      assert.ok(Math.abs(dx) > face.step * 0.3);
      assert.equal(Math.sign(dx), turn % 2 ? 1 : -1);
      assert.ok(Math.abs(dy - face.q * Math.abs(dx)) < 1e-6);
      i.shut = false;
      assert.equal(draw(), open);
      const [x, y] = barrier();
      assert.ok(Math.abs(x) < face.step * 0.15);
      if (kind === 'tower') assert.ok(y > face.step * 0.4, 'chain hangs down');
      else assert.ok(y < -face.step * 0.4, 'beam rises');
    }
    p.view.turn = 0;
    i.shut = true;
    p.draw(c);
    assert.equal(p.key, floor);
    assert.equal(roadTiles, 3);
  }
});

test('border sites, portraits and the two lamp types draw across seasons without changing the city', t => {
  const { picture: p, canvas } = drawing(t), c = borders();
  for (const kind of ['spikes', 'wall', 'toll', 'tower']) {
    const face = new Picture(canvas());
    face.portrait(kind);
    const finished = c.items.find(i => i.kind === kind && !i.left);
    const site = c.items.find(i => i.kind === kind && i.left);
    assert.ok(site && finished);
    const styles = new Set(), shapes = new Set();
    for (const season of [0, 7, 14, 21]) {
      c.minutes = season * day + 720;
      for (const item of [finished, site]) {
        const colours = [], points = [];
        const portrait = new Picture(canvas()), poly = portrait.poly.bind(portrait);
        portrait.poly = (path, fill, ...args) => {
          colours.push(fill); points.push(path);
          poly(path, fill, ...args);
        };
        portrait.portrait(kind, 1, c, item);
        if (season === 21) assert.ok(colours.includes('#F5FBFF'), kind);
        if (item === finished) styles.add(colours.join());
        if (!season) shapes.add(JSON.stringify(points));
      }
    }
    assert.equal(styles.size, 4, kind);
    assert.equal(shapes.size, 2, kind);
  }
  c.minutes = 21 * day;
  const before = structuredClone(c);
  for (const kind of ['tower', 'toll']) {
    const face = new Picture(canvas()), item = c.items.find(i => i.kind === kind && !i.left);
    face.canvas.width = face.canvas.height = 160;
    const lights = [], draw = face.pen.drawImage;
    face.pen.drawImage = (image, x, y, w, h) => {
      if (image === face.glow) lights.push([x + w / 2, y + h / 2]);
      draw(image, x, y, w, h);
    };
    face.portrait(kind, 1, c, item);
    assert.equal(lights.length, 1);
    assert.ok(lights[0].every(n => n > 0 && n < 160), 'lamp inside portrait');
  }
  let lamps = 0;
  const drawImage = p.pen.drawImage;
  p.pen.drawImage = (image, ...args) => { if (image === p.glow) lamps++; drawImage(image, ...args); };
  for (const turn of [0, 1, 2, 3]) {
    p.view.turn = turn;
    p.draw(c, null, [], null, { night: false });
    assert.equal(lamps, 0);
    p.draw(c);
    assert.equal(lamps, 4);
    lamps = 0;
    p.map(canvas(), c);
  }
  assert.deepEqual(c, before);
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

test('border footprints add detail at plot scale, reuse one canvas and simplify at a distance', t => {
  const { picture: p, count } = drawing(t);
  const c = { ...borders(), items: [] };
  const costs = new Map(), scales = new Set();
  const build = p.build.bind(p);
  p.build = (...args) => { scales.add(p.tw / p.step); build(...args); };
  for (const zoom of [4, 0]) {
    p.view.zoom = zoom;
    p.set();
    p.ground(c);
    for (const kind of ['wall', 'spikes', 'toll', 'tower']) {
      const i = { kind, id: 1, x: 42, y: 42, shut: true, left: 0 };
      c.items = [i];
      let previous = 0;
      for (const wide of [1, 2, 4, 8]) {
        const before = stillFrame(c, false);
        i.wide = wide;
        if (wide > 1) assert.notEqual(stillFrame(c, false), before);
        const start = count(), models = p.models.size;
        p.item(c, i, 0, 0, 0);
        const cold = count() - start, key = kind + wide;
        assert.equal(p.models.size, models + 1);
        p.item(c, i, 0, 0, 0);
        assert.equal(count() - start - cold, 1, 'one blit for the entire footprint');
        if (p.near) {
          assert.ok(cold > previous, key + ' has more detail');
          costs.set(key, cold);
          previous = cold;
        } else assert.ok(cold < costs.get(key), key + ' uses fewer strokes from far away');
      }
    }
  }
  assert.deepEqual([...scales], [1], 'the model unit stays one plot');
  t.diagnostic('8 plots · ' + [...costs].filter(([key]) => key.endsWith('8')).map(([key, n]) => key.slice(0, -1) + ' ' + n).join(' / '));
});

test('each shared interval has the same contact point on both sides, even after turning', t => {
  const { picture: p } = drawing(t);
  const large = { kind: 'wall', wide: 8, x: 40, y: 40 };
  const small = [1, 2, 4, 1].map((wide, j) => ({ kind: 'wall', wide, x: 48, y: 40 + [0, 1, 3, 7][j] }));
  const c = { ...borders(), items: [large, ...small] };
  const build = p.build.bind(p);
  let contacts;
  p.build = (...args) => { contacts = args.at(-1).edges; build(...args); };
  const points = (i, side) => {
    const [u, v] = p.corner(i.x, i.y, i.wide);
    p.item(c, i, u, v, 0);
    return contacts[side].map(offset => side % 2 ? u + offset : v + offset);
  };
  for (const kind of ['spikes', 'wall']) {
    for (const i of c.items) i.kind = kind;
    if (kind === 'wall') { small[0].kind = 'tower'; small[3].kind = 'toll'; }
    for (const turn of [0, 1, 2, 3]) {
      p.view.turn = turn;
      p.set();
      const actual = points(large, turn);
      const expected = small.flatMap(i => points(i, (turn + 2) % 4)).sort((a, b) => a - b);
      assert.equal(actual.length, 4);
      assert.deepEqual(actual, expected);
    }
  }
  p.ground(c);
  let model;
  const drawImage = p.pen.drawImage;
  p.pen.drawImage = (image, ...args) => { model = image; drawImage(image, ...args); };
  p.item(c, large, 0, 0, 0);
  const full = model;
  c.items.pop();
  p.item(c, large, 0, 0, 0);
  assert.notEqual(model, full, 'losing the final neighbour changes the model even with the side still occupied');
});

test('gate courts are paved to their full width and a road on the final edge plot turns the barrier', t => {
  const { picture: p } = drawing(t);
  p.canvas.width = p.canvas.height = 720;
  const patch = p.patch.bind(p), line = p.line.bind(p);
  let paved, widest, path;
  p.patch = (kind, n) => { if (kind === 'road') paved++; return patch(kind, n); };
  p.line = (colour, width, ...points) => {
    if (p.pen !== p.floor.getContext('2d') && width > widest) { widest = width; path = points; }
    line(colour, width, ...points);
  };
  p.view.zoom = 4;
  for (const kind of ['tower', 'toll']) for (const wide of [1, 2, 4, 8]) {
    const i = { kind, wide, x: 44, y: 44, shut: true };
    const c = { ...borders(), items: [i, { kind: 'road', x: 44 + wide, y: 43 + wide }] };
    p.view.x = p.view.y = 44 + wide / 2;
    paved = widest = 0;
    p.draw(c);
    assert.equal(paved, wide * wide + 1);
    assert.ok(widest >= 6, 'high contrast outline at maximum zoom');
    assert.ok(path[0][0] > path.at(-1)[0], 'barrier crosses the road');
    i.shut = false;
    widest = 0;
    p.draw(c);
    assert.ok(widest >= 6);
    assert.ok(Math.abs(path.at(-1)[0] - path[0][0]) < p.step * 0.15);
    assert.equal(paved, wide * wide + 1, 'opening reuses the floor');
  }
});

test('all four close views draw work sites, menu portraits and cached scenes at every slant', t => {
  const { picture: p, canvas, count } = drawing(t);
  for (const wide of [1, 2, 4, 8]) {
    const city = borders(wide), before = structuredClone(city);
    [p.view.x, p.view.y] = city.centre;
    for (const kind of ['wall', 'spikes', 'tower', 'toll']) {
      const i = city.items.find(i => i.kind === kind && i.wide === wide);
      assert.ok(i);
      for (const left of [0, 1]) for (const shut of [true, false]) {
        const portrait = new Picture(canvas()), points = [];
        portrait.canvas.width = portrait.canvas.height = 160;
        const poly = portrait.poly.bind(portrait), line = portrait.line.bind(portrait);
        portrait.poly = (path, ...args) => { points.push(...path); poly(path, ...args); };
        portrait.line = (colour, width, ...path) => { points.push(...path); line(colour, width, ...path); };
        portrait.portrait(kind, 1, city, { ...i, left, shut });
        assert.ok(portrait.step * wide <= 160 && portrait.step * wide >= 70);
        assert.ok(points.every(([x, y]) => x >= 0 && x <= 160 && y >= 0 && y <= 160), kind + wide);
      }
    }
    for (const turn of [0, 1, 2, 3]) for (const tilt of [0, 1, 2]) {
      Object.assign(p.view, { turn, tilt });
      p.draw(city);
      const mid = count();
      p.draw(city);
      assert.ok(count() - mid < 1500);
    }
    assert.deepEqual(city, before);
  }
});
