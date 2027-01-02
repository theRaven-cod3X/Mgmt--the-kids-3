// The visitors' board (server/visitors-board.js), opened here only: a real loopback server and accounts, both stores.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as core from '../crossroads/passport-core.js';
import { VISITOR_STAMPS, VISITOR_STARS, factsFrom, readFacts, saysYoung, suggestVisitorName, visitorName } from '../public/visitor-card.js';
import { createServer } from '../server/server.js';
import { createFirestoreClient } from '../server/firestore-rest.js';
import { createFirestoreStore } from '../server/storage/firestore.js';
import { visitorKeyOf } from '../server/storage/visitor-cards.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { memoryFirestore, startFakeFirestore } from './support/fake-firestore.js';
import { pipOptions, pipSignIn } from './support/pip-session.js';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

async function setup(t, kind = 'sqlite', options = {}) {
  let store;
  if (kind === 'sqlite') store = createSqliteStore({ dbPath: ':memory:' });
  else {
    const fake = await startFakeFirestore(memoryFirestore(), { abortCommits: 1 });
    t.after(() => fake.close());
    store = createFirestoreStore({ client: createFirestoreClient({ projectId: 'demo', baseUrl: fake.url + '/v1' }) });
  }
  const { accountSecret, google } = pipOptions();
  const server = createServer({ store, accountSecret, google, requireAccount: true, adminToken: 'a'.repeat(32), pipWriter: null, pipChat: null,
    now: () => new Date('2026-12-30T12:00:00Z'), visitorsOpen: true, ...options });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.address().port, base = origin + '/api';
  async function send(session, path, method = 'GET', body, expected = 200, headers = {}) {
    const r = await fetch(base + path, { method, headers: { origin, ...(body ? { 'content-type': 'application/json' } : {}), ...(session ? { authorization: 'Bearer ' + session } : {}), ...headers }, body: body && JSON.stringify(body) });
    const text = await r.text();
    assert.equal(r.status, expected, `${method} ${path} ${JSON.stringify(body)} said ${r.status} ${text}`);
    return text ? JSON.parse(text) : null;
  }
  return { store, send, origin, signIn: () => pipSignIn(base), put: (session, card, expected = 200) => send(session, '/visitors', 'PUT', { adult: true, ...card }, expected) };
}

test('the board is closed: no address, no page and no link, whatever is sent', async (t) => {
  assert.equal(core.BOARD_OPEN, false);
  const { send, signIn, origin } = await setup(t, 'sqlite', { visitorsOpen: undefined });
  const session = await signIn();
  await send(session, '/visitors', 'GET', undefined, 404);
  await send(session, '/visitors/mine', 'GET', undefined, 404);
  await send(session, '/visitors', 'PUT', { adult: true, name: 'Raven' }, 404);
  await send(session, '/reports', 'POST', { kind: 'name', visitor: 'Raven#1234', reason: 'spam', goodFaith: true }, 404);
  for (const file of ['/visitors.html', '/visitors.js', '/visitors.css', '/visitor-card.js']) assert.equal((await fetch(origin + file)).status, 404, file);
  const grown = core.newPassport({ lang: 'en', age: 'adults', name: [0, 0], animal: 4, element: 'water' });
  assert.equal(core.boardLink(grown, { animal: true }), null);
  // One switch, and nothing on the server's side that could turn it: no setting in the environment.
  assert.match(read('server/server.js'), /visitorsOpen = BOARD_OPEN/);
  assert.doesNotMatch(read('server/server.js').split('if (process.argv[1]')[1], /visitorsOpen/);
  for (const page of ['public/sitemap.xml', 'public/index.html', 'public/stage.js', 'public/sw.js']) assert.doesNotMatch(read(page), /visitors\.html/, page);
});

for (const kind of ['sqlite', 'firestore']) {
  test(kind + ': an adult publishes, changes and deletes their own card, and nobody else’s', async (t) => {
    const { send, signIn, put } = await setup(t, kind);
    const raven = await signIn(), other = await signIn();
    assert.deepEqual(await send(raven, '/visitors/mine'), { card: null });
    const { card } = await put(raven, { name: 'Raven', animal: 4, stamps: ['landed', 'builder', 'landed'], stars: 2 });
    assert.deepEqual(card, { name: 'Raven', number: card.number, animal: 4, stamps: ['builder', 'landed'], stars: 2 });
    assert.ok(card.number >= 1000);
    const twin = (await put(other, { name: 'raven', stars: 0 })).card;
    assert.notEqual(twin.number, card.number, 'the same username gets another number');
    assert.deepEqual((await send(null, '/visitors')).cards, [card, twin], 'the fullest first, and nothing but the cards');
    // The number stays with the username. Unticking takes a thing off.
    assert.deepEqual((await put(raven, { name: 'Raven', stars: 1 })).card, { name: 'Raven', number: card.number, stars: 1 });
    const anonymous = (await put(raven, { name: null, stamps: ['dao'] })).card;
    assert.equal(anonymous.name, null);
    assert.deepEqual((await send(raven, '/account/export')).visitorCard, anonymous);
    assert.equal((await send(null, '/visitors')).cards.length, 2, 'one card for each account');
    assert.deepEqual(await send(raven, '/visitors', 'DELETE'), { deleted: true });
    assert.deepEqual((await send(null, '/visitors')).cards, [twin]);
    assert.deepEqual(await send(raven, '/visitors', 'DELETE'), { deleted: true }, 'twice is fine');
    assert.equal((await send(raven, '/account/export')).visitorCard, undefined);
  });

  test(kind + ': erasing all results or the account takes the card off', async (t) => {
    const { send, signIn, put, store } = await setup(t, kind);
    const one = await signIn(), two = await signIn();
    await put(one, { name: 'Raven' }); await put(two, { name: 'Heron' });
    await send(one, '/players', 'DELETE');
    assert.deepEqual((await send(null, '/visitors')).cards.map((c) => c.name), ['Heron']);
    await send(two, '/account', 'DELETE');
    assert.deepEqual((await send(null, '/visitors')).cards, []);
    await assert.rejects(store.saveVisitorCard('gone', { name: 'Ghost' }), 'no card without an account');
  });
}

test('only a signed-in adult on the adults’ site writes, and a card holds nothing else', async (t) => {
  const { send, signIn, put } = await setup(t);
  const session = await signIn(), card = { name: 'Raven' };
  await put(null, card, 401);
  await put('x'.repeat(43), card, 401);
  await send(null, '/visitors', 'DELETE', undefined, 401);
  await send(null, '/visitors/mine', 'GET', undefined, 401);
  for (const origin of ['https://malign.io', 'https://malign.me', 'https://gameoflife.digital']) await send(session, '/visitors', 'PUT', { adult: true, ...card }, 403, { origin });
  await send(session, '/visitors', 'PUT', card, 403);
  await send(session, '/visitors', 'PUT', { ...card, adult: 'yes' }, 403);
  for (const young of [{ ageGroup: '16-17' }, { ageGroup: 'under-13' }, { gate: 'kids' }, { under16: true }, { age: 12 }]) await put(session, { ...card, ...young }, 403);
  for (const more of [{ element: 'water' }, { lang: 'sk' }, { mark: 'ff' }, { madeUp: 'Comet Otter' }, { number: 1 }, { animal: 12 }, { animal: '4' }, { stamps: ['made-up'] }, { stamps: 'landed' }, { stars: 6 }, { stars: -1 }]) await put(session, { ...card, ...more }, 400);
  await put(session, {}, 400);
  await put(session, { name: null }, 400);
  await send(session, '/visitors?name=Raven', 'GET', undefined, 404);
  await send(session, '/visitors', 'POST', { adult: true }, 405);
  assert.deepEqual((await send(null, '/visitors')).cards, []);
});

test('a username is checked: its shape, kindness, the game’s own names, contact details and signs of a child', async (t) => {
  const { put, signIn, send } = await setup(t);
  for (const [name, reason] of [['ab', 'shape'], ['two words', 'shape'], ['me@home.io', 'shape'], ['Admin', 'reserved'], ['Beep', 'reserved'], ['kurva', 'rude'], ['5551234567', 'contact'], ['Anna9yo', 'young'], ['Born2015', 'young'], ['HappyKid', 'young'], ['im12', 'young']]) {
    const said = await put(await signIn(), { name }, 422);
    assert.equal(said.reason, reason, name);
    assert.ok(visitorName(said.suggestion), 'a friendly suggestion that fits');
  }
  // The nickname check reads the first 20 characters only: a name it did not read whole is refused.
  const marks = 'a\u035c\u035c\u035c'.repeat(7) + 'fuck';
  assert.ok(visitorName(marks));
  assert.equal((await put(await signIn(), { name: marks }, 422)).reason, 'long');
  const ok = await signIn();
  for (const name of ['Ľubica', 'น้ำใจ', 'Raven1984', 'Kidderminster', 'Owl18']) assert.equal((await put(ok, { name })).card.name, name.normalize('NFC'));
  assert.equal((await send(null, '/visitors')).cards.length, 1);
});

test('a second opinion on usernames is asked where it is switched on, and its no counts', async (t) => {
  const asked = [], { createNicknameGate } = await import('../server/nickname.js');
  const { put, signIn } = await setup(t, 'sqlite', { nicknames: createNicknameGate({ ai: async (name) => { asked.push(name); return { ok: name !== 'Sneaky', suggestion: null }; } }) });
  const session = await signIn();
  await put(session, { name: 'Sneaky' }, 422);
  await put(session, { name: 'Raven' });
  await put(session, { name: 'Anna9yo' }, 422);
  await put(session, { name: null, stars: 1 });
  assert.deepEqual(asked, ['Sneaky', 'Raven'], 'only a username that passed the rules leaves the server');
});

test('twenty changes a day, and deleting still works after them', async (t) => {
  const { put, signIn, send } = await setup(t);
  const session = await signIn();
  for (let i = 0; i < 20; i++) await put(session, { name: 'Raven', stars: i % 5 });
  await put(session, { name: 'Raven' }, 429);
  await send(session, '/visitors', 'DELETE');
  assert.deepEqual((await send(null, '/visitors')).cards, []);
});

test('a username can be reported, and one the owner removed is neither shown nor taken again', async (t) => {
  const { put, signIn, send } = await setup(t);
  const session = await signIn(), { card } = await put(session, { name: 'Raven' });
  const { card: nobody } = await put(await signIn(), { name: null, stars: 1 });
  const notice = (visitor) => ({ kind: 'name', visitor, reason: 'personal-data', goodFaith: true });
  assert.match((await send(null, '/reports', 'POST', notice('Raven#' + card.number), 201)).ref, /^R-/);
  for (const wrong of ['Raven#1', 'Raven', 'Visitor#' + nobody.number, 7]) await send(null, '/reports', 'POST', notice(wrong), 404);
  await send(null, '/reports/decisions', 'POST', { kind: 'name', target: 'Raven', decision: 'remove', statement: 'A real name.' }, 200, { 'x-admin-token': 'a'.repeat(32) });
  assert.deepEqual((await send(null, '/visitors')).cards, [nobody]);
  assert.equal((await put(await signIn(), { name: 'RAVEN' }, 422)).reason, 'reported');
});

test('a card named Visitor and an anonymous one never share a number', () => {
  assert.equal(visitorKeyOf('Visitor', 1234), visitorKeyOf(null, 1234));
  assert.notEqual(visitorKeyOf('Raven', 1234), visitorKeyOf(null, 1234));
});

for (const kind of ['sqlite', 'firestore']) test(kind + ': hidden cards do not push the others off the board', async (t) => {
  const { put, signIn, send, store } = await setup(t, kind);
  const { card } = await put(await signIn(), { name: 'Raven' });
  const many = Array.from({ length: 450 }, (_, i) => ({ name: 'Sneaky', number: 1000 + i, stars: 5 }));
  const real = store.visitorCards, asked = [];
  store.visitorCards = async (limit) => { asked.push(limit); return [...many, ...await real.call(store, limit)].slice(0, limit); };
  await send(null, '/reports/decisions', 'POST', { kind: 'name', target: 'Sneaky', decision: 'remove', statement: 'Rude.' }, 200, { 'x-admin-token': 'a'.repeat(32) });
  assert.deepEqual((await send(null, '/visitors')).cards, [card]);
  assert.ok(asked.length < 6, 'and it stops when there are no more cards');
});

test('the link from the passport carries ticked known values after the #, never a name, and nothing for the young', () => {
  const grown = { ...core.newPassport({ lang: 'sk', age: 'adults', name: [3, 14], animal: 4, element: 'water' }), stamps: ['landed'], found: ['map'] };
  const link = (passport, show) => core.boardLink(passport, show, true);
  for (const age of ['kids', 'teens']) assert.equal(link({ ...grown, age }, { animal: true, stamps: true, stars: true }), null);
  const url = new URL(link(grown, { animal: true, stamps: true, stars: true }));
  assert.equal(url.origin + url.pathname + url.search, 'https://gameoflife.digital/visitors.html');
  assert.deepEqual(factsFrom(url.hash), { animal: 4, stamps: ['landed'], stars: 1 });
  assert.deepEqual(factsFrom(new URL(link(grown, {})).hash), {});
  const all = Buffer.from(url.hash.slice(6), 'base64url').toString();
  for (const never of ['water', 'adults', 'sk', core.nameWords([3, 14]), 'mark']) assert.equal(all.includes(never), false, never);
  for (const bad of ['', '#card-', '#card-!!', '#card-' + Buffer.from('{"name":"Raven"}').toString('base64url'), '#card-' + Buffer.from('[]').toString('base64url')]) assert.equal(factsFrom(bad), null, bad);
});

test('the page’s copy of the passport’s rules says the same as the passport', () => {
  const art = read('crossroads/passport-badges.js').match(/STAMP_ART = Object\.freeze\(\{ (.*?) \}\);/)?.[1];
  assert.deepEqual(Object.keys(VISITOR_STAMPS), [...core.STAMPS]);
  assert.ok(art && read('public/visitor-card.js').includes(art), 'the same pictures and names');
  assert.equal(VISITOR_STARS, core.HIDDEN.length);
  for (const name of ['ab', 'a'.repeat(17), 'two words', 'me@home.io', 'Ľubica', 'हिमानी', 'a\u0301\u0301\u0301\u0301bc', ' Raven7 ', null, 5]) assert.equal(visitorName(name), core.boardName(name), String(name));
  assert.equal(readFacts({ name: 'Raven' }), null);
  assert.equal(saysYoung('Raven2008', 2026), false);
  assert.equal(saysYoung('Raven2009', 2026), true);
  for (let i = 0; i < 50; i++) assert.ok(visitorName(suggestVisitorName()));
});

test('the page asks for the birth year first, sends a young device away and writes only after Publish', () => {
  const html = read('public/visitors.html'), js = read('public/visitors.js');
  assert.match(html, /id="age-door"/);
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.match(js, /adultAnswer\.addEventListener\('click'/);
  assert.match(js, /if \(age === 'kids' \|\| age === 'teens'\)[^\n]*location\.replace\('https:\/\/malign\.io\/'\)/);
  assert.doesNotMatch(js, /innerHTML|html:|localStorage\.setItem/);
});

test('every sentence of the page and its line in the privacy notice is there in every language', async () => {
  const { inEveryLanguage } = await import('../public/i18n.js');
  const js = read('public/visitors.js'), html = read('public/visitors.html'), notice = read('public/app.js').match(/plain\('(On the visitors’ board for adults, [^']+)'\)/)?.[1];
  assert.ok(notice, 'the About page says what the board keeps');
  const said = [...js.matchAll(/'((?:[A-Z{])[^'\n]*[^'\n])'/g)].map((m) => m[1]).filter((text) => /[a-z]{2}/.test(text) && !/^(?:PUT|POST|GET|DELETE|Bearer |Visitor$)/.test(text));
  const shown = [...html.slice(html.indexOf('id="visitors"')).matchAll(/data-say>([^<]+)</g)].map((m) => m[1]);
  assert.ok(said.length > 45 && shown.length === 8, `${said.length} and ${shown.length} sentences`);
  const languages = Object.keys(inEveryLanguage('Play')).length;
  for (const text of [notice, ...said, ...shown, ...Object.values(VISITOR_STAMPS).map(([, name]) => name)]) {
    const all = inEveryLanguage(text);
    assert.equal(Object.keys(all).length, languages, text);
    for (const gap of text.match(/\{\w+\}/g) ?? []) for (const one of Object.values(all)) assert.ok(one.includes(gap), one);
  }
});

test('the passport tells grown-ups about the board only when it is open', () => {
  const page = read('crossroads/passport.js');
  assert.match(page, /BOARD_OPEN \? 'Nothing is sent, unless a grown-up publishes a card on the visitors’ board\.[^']+' : 'Nothing is sent\./);
  assert.match(read('crossroads/passport-desk.js'), /BOARD_OPEN \? 'Choose what your card shows\.[^']+' : 'Nothing is shared yet/);
});
