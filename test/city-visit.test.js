// Visits to a friend's city: what a code gives away, what gets in, and what never does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
const load = (name) => import('../tools/dukat-chain/cmd/dukat-wallet/page/' + name);
const { examples } = createRequire(import.meta.url)('../scripts/check-city.cjs');
const seal = (kind, value) => `dukat-${kind}-1.${deflateRawSync(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url')}.`;
const unseal = (code) => JSON.parse(inflateRawSync(Buffer.from(code.split('.')[1], 'base64url')).toString());

test('A city comes through its code as a guest sees it, and gives nothing else away', async () => {
  const { give, open } = await load('visit.js'), { plain, anyLook } = await load('mayor.js'), { restore, what, SIZE, doing } = await load('city-rules.js');
  const { saves } = await examples(), look = anyLook(() => 0.7);
  for (const [name, text] of Object.entries(saves)) {
    const mine = restore(text);
    mine.folk.log.push({ at: 1, text: 'SECRET' }); mine.polis.log.push({ day: 1, text: 'SECRET' }); mine.gifts = [{ n: 1, x: 60, y: 60, look: plain(), line: 'SECRET' }, { n: 2, x: 61, y: 60, look: plain(), flower: 1 }];
    const code = await give(mine, look), got = await open(`Hello!\n${code.replace(/(.{60})/g, '$1\n')}\nSee you`);
    assert.ok(code.length < 1500, `${name} is short enough for a message, ${code.length}`);
    assert.doesNotMatch(inflateRawSync(Buffer.from(code.split('.')[1], 'base64url')).toString(), /SECRET|goods|log|\bname/);
    assert.equal(got.why, undefined, name);
    const { city } = got.city;
    assert.deepEqual(got.city.look, look);
    assert.equal(city.items.length, mine.items.length);
    for (const i of mine.items) {
      const o = what(city, i.x, i.y);
      assert.deepEqual([o.kind, o.x, o.y, o.left > 0, Boolean(o.beast), Boolean(o.shut)], [i.kind, i.x, i.y, i.left > 0, Boolean(i.beast), Boolean(i.shut)]);
      if (i.kind === 'home') assert.equal(doing(city, o).word, doing(mine, i).word);
      assert.deepEqual(o.over || [], (i.over || []).filter(([, , kind]) => kind === 'road').sort((a, b) => a[1] * SIZE + a[0] - b[1] * SIZE - b[0]));
    }
    assert.deepEqual(city.folk.all.map((c) => c.id), mine.folk.all.map((c) => c.id));
    assert.deepEqual(city.gifts.map((g) => [g.flower, g.line]), [[1, undefined]], 'flowers are seen, lines are not');
    assert.deepEqual(restore(JSON.stringify(city)).items, city.items, 'and it is a sound city by the rules of a save');
  }
});

test('One wrong number, one more word or one house on another refuses the whole code', async () => {
  const { give, open, EXAMPLE } = await load('visit.js'), { plain } = await load('mayor.js'), { fresh } = await load('city-rules.js');
  assert.ok((await open(EXAMPLE)).city, 'the example opens');
  const mine = fresh(), good = unseal(await give(mine, plain()));
  assert.ok((await open(seal('city', good))).city);
  const bad = {
    'a word more': { ...good, name: 'x' }, 'a word for a number': { ...good, d: '<img src=x onerror=alert(1)>' }, 'no figure': { ...good, m: undefined }, 'an unknown look': { ...good, m: [99, 0, 0, 0, 0, 0, 0] },
    'a stage too high': { ...good, b: 4 }, 'half a day': { ...good, d: 1.5 }, 'below zero': { ...good, s: -1 }, 'an unknown building': { ...good, i: { ...good.i, castle: [1] } }, 'a second market': { ...good, i: { ...good.i, market: [5000] } },
    'a text as a place': { ...good, i: { road: ['5000'] } }, 'outside': { ...good, i: { road: [96 * 96 * 2] } }, 'on the sea': { ...good, i: { road: [96 * 96 - 1] } }, 'twice in one place': { ...good, i: { road: [good.i.road[0], good.i.road[0]] } },
    'on the market': { ...good, i: { home: [44 * 96 + 44] } }, 'too many people': { ...good, i: { home: [good.i.home[0] % 9216 + 9216 * 44] } }, 'a toll that is closed': { ...good, i: { toll: [50 * 96 + 60 + 9216 * 2] } }, 'an ox in a well': { ...good, i: { well: [60 * 96 + 60 + 9216 * 2] } },
    'an unknown citizen': { ...good, f: [[10, good.i.home[0] % 9216]] }, 'a citizen in the street': { ...good, f: [[0, good.i.road[0]]] }, 'a citizen twice': { ...good, f: [[0, good.i.home[0] % 9216], [0, good.i.home[1] % 9216]] },
    'an unknown flower': { ...good, w: [[4, 5000]] }, 'too many flowers': { ...good, w: Array(25).fill([0, 50 * 96 + 60]) }, 'a list': [], 'nothing': 'null', 'no JSON': '{', 'a prototype': '{"__proto__":{"t":1}}',
  };
  for (const [name, value] of Object.entries(bad)) { const got = await open(seal('city', value)); assert.match(got.why || '', /broken/, name); assert.equal(got.city, undefined); }
  for (const text of ['', '   ', 'hello', EXAMPLE.slice(0, -1), EXAMPLE.replace('city-1', 'city-2'), EXAMPLE.slice(0, 200) + 'AAAA' + EXAMPLE.slice(210), 'x'.repeat(70000), null]) assert.ok((await open(text)).why, String(text).slice(0, 30));
  // A few thousand signs that would grow to a hundred megabytes stop at the limit.
  const bomb = seal('city', '[' + ' '.repeat(4e7) + ']'), before = performance.now();
  assert.ok(bomb.length < 60000); assert.match((await open(bomb)).why, /broken/); assert.ok(performance.now() - before < 1000, 'and soon');
});

test('A guest leaves one flower or one line, and it stands in the right city only', async () => {
  const { give, open, wrap, accept, giftsOf, seen, clean, LIMITS } = await load('visit.js'), { plain } = await load('mayor.js'), { fresh, build } = await load('city-rules.js');
  const mine = fresh(), other = fresh(), code = await give(mine, plain()), { city } = (await open(code)).city;
  const gift = { n: 7, x: 60, y: 60, look: plain(), line: 'Ďakujem! Your bread <b>is</b> good 🌻' };
  const { gift: got } = await open(await wrap(city, gift));
  assert.equal(accept(other, got), 'This gift is for another city.');
  assert.equal(accept(mine, got), null);
  assert.deepEqual(giftsOf(mine), [gift], 'the line comes as it was written, as plain text');
  assert.equal(accept(mine, (await open(await wrap(city, { ...gift, line: undefined, flower: 2 }))).gift), null);
  assert.equal(giftsOf(mine).length, 1, 'whoever thinks again changes the gift');
  assert.equal(seen(mine).length, 1);
  assert.equal(build(mine, 'well', 60, 60, true) ?? null, null); assert.equal(seen(mine).length, 0, 'a building hides it');
  for (let n = 100; giftsOf(mine).length < LIMITS.gifts; n++) assert.equal(accept(mine, { ...got, n }), null);
  assert.match(accept(mine, { ...got, n: 999 }), /Take one away/);
  const raw = unseal(await wrap(city, gift));
  for (const [name, value] of Object.entries({ both: { ...raw, f: 1 }, none: { ...raw, l: undefined }, long: { ...raw, l: 'x'.repeat(81) }, empty: { ...raw, l: '' }, 'turned text': { ...raw, l: 'abc\u202Ecba' }, 'a new row': { ...raw, l: 'a\nb' }, 'an object': { ...raw, l: { a: 1 } }, outside: { ...raw, p: 96 * 96 }, more: { ...raw, html: 'x' } })) assert.ok((await open(seal('gift', value))).why, name);
  assert.equal(accept(mine, (await open(seal('gift', { ...raw, p: 96 * 96 - 1 }))).gift), 'Nothing can stand in the sea.');
  assert.equal(clean('  a\u200B\u202E  b\n c\u0000 '), 'a b c'); assert.equal([...clean('é'.repeat(100))].length, 80); assert.equal(clean('a' + '\u0336'.repeat(9)), 'a\u0336\u0336');
  // A save that somebody has changed is read as strictly.
  mine.gifts = [{ ...gift, line: 'x'.repeat(500) }, { ...gift, extra: 1 }, 5, null]; assert.deepEqual(giftsOf(mine), [gift]);
});

test('Everything in a visited city has a word for the guest, and the mayor waits on free ground', async () => {
  const { hello, host, keepsake, open, EXAMPLE, FLOWERS } = await load('visit.js'), { KINDS } = await load('city-rules.js'), { free } = await load('mayor.js');
  const { city } = (await open(EXAMPLE)).city, at = host(city);
  assert.ok(free(city, Math.floor(at.x), Math.floor(at.y)));
  for (const kind of ['market', 'home', ...Object.keys(KINDS)]) if (!KINDS[kind]?.line) assert.ok(hello(city, { id: 0, kind, x: 60, y: 60, left: 0, people: 5, mood: 70 }).text, kind);
  for (const i of city.items) if (!KINDS[i.kind]?.line) assert.doesNotMatch(hello(city, i).text, /, mayor|the mayor\./, 'a guest is not their mayor');
  for (const g of [...FLOWERS.map((_, flower) => ({ flower })), { line: 'x' }]) assert.ok(Math.max(...keepsake(g).tops()) >= 8);
});

test('A visit leads to the right land, and a place in its sea is refused there', async () => {
  const { give, open } = await load('visit.js'), { plain } = await load('mayor.js'), { fresh, landIn, landOf, SIZE } = await load('city-rules.js');
  const code = await give(fresh(3), plain()), got = await open(code), raw = unseal(code);
  assert.equal(landIn(got.city.city), 3);
  const place = landOf(0).findIndex((l, i) => l.ground === 'grass' && landOf(3)[i].ground === 'sea');
  assert.ok((await open(seal('city', { ...raw, l: undefined, i: { road: [place] } }))).city, 'dry on the first land');
  assert.ok((await open(seal('city', { ...raw, i: { road: [place] } }))).why, 'but not on this one');
  for (const l of [0, 4, -1, '1']) assert.ok((await open(seal('city', { ...raw, l }))).why, String(l));
  assert.equal(SIZE, 96);
});
