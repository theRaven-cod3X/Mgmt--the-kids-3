// Lantern worlds that signed-in adults share: the server plays each game again, others see only how many like it, three
// reports flag it instead of hiding it, and everything goes with the account. Both stores behave the same.
import test from 'node:test';
import { request } from 'node:http';
import assert from 'node:assert/strict';
import { createServer } from '../server/server.js';
import { nameOf, MOST_WORLDS } from '../server/lantern-api.js';
import { readLanternGame, replayLanterns } from '../server/lantern-replay.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { createFirestoreStore } from '../server/storage/firestore.js';
import { planetName, readyName } from '../public/planet-atlas.js';
import { lampsIn, squaresAsText, startIn } from '../public/world-seed.js';
import { STEPS } from '../public/world-rules.js';
import { memoryFirestore } from './support/fake-firestore.js';
import { playLanterns } from '../tools/dukat-chain/mining/testdata/lantern-game.js';

const TOKEN = 'owner-token-0123456789abcdef', NUMBER = 12346;
const played = playLanterns(NUMBER, 2, 1), GAME = { number: NUMBER, drawings: played.drawings };
const none = { drawn: '', added: '' };
const game = (/** @type {any} */ first, rest = none) => ({ number: NUMBER, drawings: [first, ...Array(5).fill(rest)] });

test('a shared game is played again exactly as the browser played it', async () => {
  const facts = await replayLanterns(/** @type {any} */ (readLanternGame(GAME)));
  assert.deepEqual([facts?.land, facts?.stars, facts?.won], [played.land, played.stars, played.rounds.filter((r) => r.won).length]);
  assert.match(facts?.picture ?? '', /^[0-6]{4096}$/);
});

test('a game that breaks the rules is refused', async () => {
  const lamp = lampsIn(NUMBER, 0)[0], some = [...Array(STEPS[0].ink + 1).keys()];
  for (const wrong of [null, [], {}, { number: NUMBER }, { ...GAME, number: -1 }, { ...GAME, number: 24 ** 6 }, { ...GAME, number: '5' }, { ...GAME, drawings: GAME.drawings.slice(1) }, game(null), game({ drawn: 7, added: '' }),
    game({ drawn: squaresAsText(some), added: '' }), game({ drawn: squaresAsText([64]), added: '' }), game({ drawn: squaresAsText([3, 3]), added: '' }), game({ drawn: squaresAsText([3]) + ' ', added: '' }), game({ drawn: 'AA==', added: '' })]) {
    assert.equal(readLanternGame(wrong), null, JSON.stringify(wrong)?.slice(0, 80));
  }
  const onLamp = readLanternGame(game({ drawn: squaresAsText([lamp]), added: '' }));
  assert.ok(onLamp);
  assert.equal(await replayLanterns(onLamp), null, 'nobody draws on a lantern');
});

for (const [name, makeStore] of /** @type {[string, () => import('../server/types.js').Store][]} */ ([['SQLite', () => createSqliteStore({ dbPath: ':memory:' })], ['Firestore', () => createFirestoreStore({ client: memoryFirestore() })]])) {
  test(`sharing, liking, flagging and erasing (${name})`, async (t) => {
    const store = makeStore();
    const server = createServer({ store, pipWriter: null, adminToken: TOKEN, trustProxy: true, communityWorlds: true, requireAccount: true, accountSecret: 'a'.repeat(64), google: { clientId: 'x', verify: async (/** @type {any} */ sub) => ({ sub }) } });
    await new Promise((resolve) => server.listen(0, () => resolve(undefined)));
    t.after(() => server.close());
    const base = `http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}/api`;
    const call = async (/** @type {string} */ method, /** @type {string} */ path, /** @type {{ session?: string, body?: unknown, ip?: string, admin?: boolean }} */ { session, body, ip, admin } = {}) => {
      const r = await fetch(base + path, { method, headers: { ...(session ? { authorization: `Bearer ${session}` } : {}), ...(ip ? { 'x-forwarded-for': ip } : {}), ...(admin ? { 'x-admin-token': TOKEN } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
      return { status: r.status, body: await r.json() };
    };
    const enter = async (/** @type {string} */ who) => (await call('POST', '/account/google', { body: { credential: who } })).body;
    const W = '/community/worlds', ann = await enter('ann'), ben = await enter('ben');
    const list = async () => (await call('GET', W)).body.worlds;

    // Only a signed-in adult shares, and only a real game.
    assert.equal((await call('POST', W, { body: GAME })).status, 401);
    assert.equal((await call('POST', W, { session: ann.session, body: { ...GAME, ageGroup: '13-15' } })).status, 403);
    assert.equal((await call('POST', W, { session: ann.session, body: { number: 1 } })).status, 400);
    assert.equal((await call('POST', W, { session: ann.session, body: game({ drawn: squaresAsText([lampsIn(NUMBER, 0)[0]]), added: '' }) })).status, 400);
    assert.deepEqual(await list(), []);
    const shared = await call('POST', W, { session: ann.session, body: { ...GAME, stars: 18, land: 100, likes: 999 } }), id = shared.body.id;
    assert.equal(shared.status, 201);
    assert.equal(id, nameOf(/** @type {any} */ (readLanternGame(GAME))));
    assert.deepEqual([shared.body.stars, shared.body.land, shared.body.likes, shared.body.sensitive], [played.stars, played.land, 0, false], 'the browser decides nothing');
    assert.equal((await call('POST', W, { session: ann.session, body: GAME })).status, 200, 'the same world, not a second one');
    assert.equal((await call('POST', W, { session: ben.session, body: GAME })).status, 409);
    const text = JSON.stringify(await list());
    for (const secret of [ann.tag, ann.userId, 'tag', 'createdAt', GAME.drawings[5].drawn]) assert.ok(!text.includes(secret), secret);

    // Its maker names it. A name for adults is a made-up one for whoever has not asked, and on every other site.
    let turn = 0;
    const name = (/** @type {string} */ session, /** @type {any} */ body) => call('PUT', `${W}/${id}/name`, { session, ip: `198.51.100.${++turn}`, body: { adult: true, ...body } });
    const seen = async (query = '') => { const [w] = (await call('GET', W + query)).body.worlds; return w.ownName ?? w.name; }, standIn = readyName(id);
    assert.equal(planetName(standIn), standIn, 'the made-up name keeps the rule for names');
    assert.equal(await seen(), standIn);
    assert.equal((await name(ben.session, { name: 'Mine now' })).status, 404);
    for (const wrong of ['x', 'a'.repeat(25), '<b>bold</b>', 'www.example.com', '+421 900 123 456', '0900 123 456', 7, null]) assert.equal((await name(ann.session, { name: wrong })).status, 400, String(wrong));
    assert.deepEqual([(await name(ann.session, { name: '  Čierny   les ' })).body.name, await seen()], ['Čierny les', 'Čierny les']);
    assert.equal((await name(ann.session, { name: 'Wild Night', adultName: true })).body.adultName, true);
    assert.deepEqual([await seen(), await seen('?sensitive=1')], [standIn, 'Wild Night']);
    assert.ok(!JSON.stringify(await list()).includes('Wild Night'), 'the answer does not hold what it leaves out');
    const young = await new Promise((resolve) => { request(base + W + '?sensitive=1', { headers: { host: 'malign.me' } }, (r) => { let all = ''; r.on('data', (d) => { all += d; }).on('end', () => resolve(all)); }).end(); });
    assert.ok(!String(young).includes('Wild Night'), 'never on another site');
    assert.equal((await name(ann.session, { name: 'Fuck Island', adultName: false })).body.adultName, true, 'a rude name is 18+ by itself');
    assert.equal(await seen(), standIn);
    assert.equal((await call('GET', `${W}/mine`, { session: ann.session })).body.worlds[0].ownName, 'Fuck Island');
    assert.deepEqual([(await name(ann.session, { name: '' })).body.named, await seen('?sensitive=1')], [false, standIn]);
    await name(ann.session, { name: 'Lipovo' });

    // One like for each account.
    assert.equal((await call('PUT', `${W}/${id}/like`, { body: { adult: true } })).status, 401);
    for (const [session, likes] of [[ben.session, 1], [ben.session, 1], [ann.session, 2]]) assert.deepEqual((await call('PUT', `${W}/${id}/like`, { session, body: { adult: true } })).body, { likes });
    assert.deepEqual((await call('DELETE', `${W}/${id}/like`, { session: ann.session })).body, { likes: 1 });
    assert.deepEqual((await call('DELETE', `${W}/${id}/like`, { session: ann.session })).body, { likes: 1 });
    assert.equal((await call('PUT', `${W}/W-AAAAAAAA/like`, { session: ben.session, body: { adult: true } })).status, 404);
    assert.deepEqual((await call('GET', `${W}/mine`, { session: ben.session })).body, { worlds: [], liked: [id] });
    assert.deepEqual((await call('GET', `${W}/mine`, { session: ann.session })).body.worlds.map((/** @type {any} */ w) => w.id), [id]);
    assert.equal((await call('GET', `${W}/mine`)).status, 401);

    // Three people report it: it is flagged, and still there.
    const report = (/** @type {string} */ ip) => call('POST', '/reports', { ip, body: { kind: 'world', id, reason: 'sexual', goodFaith: true } });
    const receipt = (await report('203.0.113.1')).body;
    await report('203.0.113.2');
    assert.equal((await list())[0].sensitive, false);
    assert.equal((await report('203.0.113.3')).status, 201);
    assert.deepEqual((await list()).map((/** @type {any} */ w) => [w.id, w.sensitive]), [[id, true]]);
    assert.deepEqual([await seen(), await seen('?sensitive=1')], [standIn, 'Lipovo'], 'a flagged world goes by its made-up name');
    const decide = (/** @type {string} */ decision, target = id) => call('POST', '/reports/decisions', { admin: true, body: { kind: 'world', target, decision, statement: 'Seen.' } });
    assert.equal((await decide('flag')).body.state, 'flagged');
    assert.equal((await call('GET', '/reports/' + receipt.ref)).body.status, 'kept', 'the world stays');
    assert.equal((await list())[0].sensitive, true);
    assert.equal((await decide('flag', 'L-ABCDEF')).status, 400, 'only lantern worlds are flagged');
    assert.equal((await decide('keep')).body.state, 'kept');
    assert.equal((await list())[0].sensitive, false);
    // Only the owner takes one away, and its maker can see that.
    await decide('remove');
    assert.deepEqual(await list(), []);
    assert.equal((await call('GET', `${W}/mine`, { session: ann.session })).body.worlds[0].removed, true);
    assert.equal((await call('PUT', `${W}/${id}/like`, { session: ann.session, body: { adult: true } })).status, 404);
    assert.equal((await report('203.0.113.9')).status, 404);
    await decide('keep');

    // A copy of everything, taking a world back, and erasing the account.
    const copy = (await call('GET', '/account/export', { session: ann.session })).body;
    assert.deepEqual([copy.lanternWorlds[0].id, copy.lanternLikes], [id, []]);
    assert.equal((await call('DELETE', `${W}/${id}`, { session: ben.session })).status, 404, 'not Ben’s');
    assert.equal((await call('DELETE', `${W}/${id}`, { session: ann.session })).status, 200);
    assert.deepEqual((await call('GET', `${W}/mine`, { session: ben.session })).body.liked, [], 'its likes went with it');
    await call('POST', W, { session: ann.session, body: GAME });
    await call('PUT', `${W}/${id}/like`, { session: ben.session, body: { adult: true } });
    await call('DELETE', '/account', { session: ben.session });
    assert.equal((await list())[0].likes, 0);
    await call('DELETE', '/account', { session: ann.session });
    assert.deepEqual(await list(), []);
    for (const path of [`${W}/${id}/like/x`, `${W}/L-ABCDEF`, `${W}/${id}/hate`]) assert.equal((await call('DELETE', path)).status, 404, path);
  });

  test(`the stores list, count and forget lantern worlds alike (${name})`, async () => {
    const store = makeStore(), row = (/** @type {number} */ n, tag = 'a'.repeat(16)) => ({ id: 'W-AAAAAAA' + 'ABCDEFGH'[n], tag, name: null, adultName: false, number: n, land: 30, stars: n, won: 3, picture: '0'.repeat(4096), createdAt: `2026-12-2${n}T10:00:00.000Z`, likes: 0 });
    for (const w of [row(1), row(2), row(3, 'b'.repeat(16))]) assert.equal(await store.saveLantern(w), true);
    assert.equal(await store.saveLantern(row(1, 'c'.repeat(16))), false);
    assert.equal(await store.likeLantern(row(1).id, 'b'.repeat(16), true), 1);
    assert.equal(await store.likeLantern(row(1).id, 'c'.repeat(16), true), 2);
    assert.equal(await store.likeLantern(row(3).id, 'a'.repeat(16), true), 1);
    const numbers = (/** @type {{ number: number }[]} */ list) => list.map((w) => w.number);
    assert.deepEqual([numbers(await store.listLanterns('new', 2)), numbers(await store.listLanterns('likes', 9)), numbers(await store.lanternsOf('a'.repeat(16)))], [[3, 2], [1, 3, 2], [2, 1]]);
    assert.deepEqual(await store.getLantern(row(1).id), { ...row(1), likes: 2 });
    assert.equal(await store.nameLantern(row(1).id, 'b'.repeat(16), 'Stolen', false), null);
    assert.deepEqual(await store.nameLantern(row(1).id, 'a'.repeat(16), 'Jasovo', true), { ...row(1), name: 'Jasovo', adultName: true, likes: 2 });
    await store.erasePlayer('a'.repeat(16), { keepArcade: true });
    assert.equal((await store.lanternsOf('a'.repeat(16))).length, 2, 'a tag alone erases no shared world');
    await store.erasePlayer('a'.repeat(16), { keepNumber: true });
    assert.deepEqual((await store.listLanterns('new', 9)).map((w) => [w.number, w.likes]), [[3, 0]]);
    assert.deepEqual([await store.lanternLikesOf('b'.repeat(16)), await store.lanternLikesOf('c'.repeat(16))], [[], []]);
    await store.close();
  });
}

test('nothing is shared until the owner opens it', async (t) => {
  const server = createServer({ dbPath: ':memory:', pipWriter: null });
  await new Promise((resolve) => server.listen(0, () => resolve(undefined)));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}/api`;
  assert.equal((await fetch(base + '/community/worlds')).status, 404);
  assert.equal((await (await fetch(base + '/config')).json()).sharedWorlds, undefined);
});

test('the first board alone is not a finished game, and an account has room for some worlds only', () => {
  assert.equal(readLanternGame({ number: NUMBER, drawings: [{ drawn: squaresAsText([...startIn(NUMBER).keys()].filter((i) => startIn(NUMBER)[i])), added: '' }] }), null);
  assert.ok(MOST_WORLDS >= 10 && MOST_WORLDS <= 100);
});
