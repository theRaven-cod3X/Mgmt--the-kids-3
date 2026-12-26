// The community page's view of the practice chain: closed until the owner opens it, and never whose a world is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../server/server.js';
import { createCommunity } from '../server/community.js';
import { createPracticeChain } from '../server/practice-chain.js';
import { Writer } from '../server/cosmos/proto.js';
import { convertBits, encode } from '../public/bech32.js';
import { worldOfWeek, codeOf } from '../public/world-seed.js';

const OWNER = encode('dukat', /** @type {number[]} */ (convertBits(new Uint8Array(20).fill(7), 8, 5, true))); // nobody's address
const YEAR = 365 * 86400, AT = '2026-12-26T18:00:00.000Z';
const world = { id: 'ab'.repeat(32), owner: OWNER, side: 512, generations: 20000, players: 2, growing: true, lanterns: { world: worldOfWeek(2), won: 4, rounds: 6, land: 31, stars: 11 } };
const snapshot = async () => ({ chainId: 'dukat-workshop-t-1', started: true, height: '100', at: AT, blockAge: 4, network: { working: 1, isNetwork: false, peers: 0 },
  supply: '1', treasury: { balance: '7' }, warnings: ['private to the office'],
  validators: [{ name: 'One', operator: 'dukatvaloper1x', stake: '900', working: true, jailed: false, licensedUntil: Date.parse(AT) / 1000 + YEAR }] });
const practice = { snapshot, worlds: async () => ({ worlds: [world], more: false }) };

test('the community page: closed unless opened, and silent when the node is', async () => {
  assert.deepEqual(await createCommunity({ practice, open: false }).status(), { state: 'none' });
  assert.deepEqual(await createCommunity({ practice: null, open: true }).status(), { state: 'none' });
  assert.deepEqual(await createCommunity({ practice: { ...practice, snapshot: async () => { throw new Error('secret'); } }, open: true }).status(), { state: 'silent' });
  assert.deepEqual(await createCommunity({ practice: { ...practice, snapshot: async () => ({ chainId: 'dukat-workshop-t-1', started: false }) }, open: true }).status(), { state: 'silent' });
});

test('the community page: blocks, validators and worlds, without owners or office numbers', async () => {
  const answer = await createCommunity({ practice, open: true }).status(), text = JSON.stringify(answer);
  for (const hidden of [OWNER, 'dukatvaloper', 'treasury', 'warnings', 'owner']) assert.ok(!text.includes(hidden), hidden);
  assert.deepEqual(answer.validators, [{ name: 'One', stake: '900', working: true, jailed: false, licensed: true }]);
  assert.deepEqual(answer.worlds, [{ id: world.id, side: 512, generations: 20000, players: 2, growing: true, lanterns: { code: codeOf(worldOfWeek(2)), won: 4, rounds: 6, land: 31, stars: 11 } }]);
});

test('the community page: the routes, and the worlds of one named address', async (t) => {
  const server = createServer({ dbPath: ':memory:', pipWriter: null, pipChat: null, practiceChain: practice, communityChain: true });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + /** @type {import('node:net').AddressInfo} */ (server.address()).port + '/api/community/chain';
  const get = async (/** @type {string} */ path) => { const r = await fetch(base + path); return { status: r.status, body: await r.json() }; };
  assert.equal((await get('')).body.state, 'running');
  assert.deepEqual((await get('/worlds?owner=' + OWNER)).body, { ids: [world.id] });
  assert.equal((await get('/worlds?owner=' + OWNER.slice(0, -1) + 'q')).status, 400);
  assert.equal((await get('/worlds')).status, 400);
  assert.equal((await fetch(base, { method: 'POST', body: '{}' })).status, 404);
});

test('the practice chain lists its worlds, page after page', async () => {
  const round = (/** @type {boolean} */ won) => new Writer().uint64(1, 9).uint64(4, won ? 1 : 0).finish();
  const game = new Writer().uint64(2, 77).message(5, round(true)).message(5, round(false)).uint64(6, 28).uint64(7, 5).finish();
  const rows = Array.from({ length: 101 }, (_, i) => { const id = String(i).padStart(4, '0'), w = new Writer().string(1, id).string(2, OWNER).uint64(3, i ? 0 : 5).uint64(4, 24);
    return { id, bytes: (i ? w : w.uint64(16, 1024).message(17, game)).finish() }; });
  /** @type {string[]} */
  const paths = [];
  const fetch = /** @type {any} */ (async (/** @type {any} */ _, /** @type {any} */ init) => {
    const { method, params } = JSON.parse(init.body);
    if (method === 'status') return Response.json({ result: { node_info: { network: 'dukat-workshop-t-1' }, sync_info: { latest_block_height: '9', latest_block_time: AT } } });
    paths.push(params.path);
    const after = Buffer.from(params.data, 'hex').subarray(2).toString(), w = new Writer();
    for (const r of rows.filter((x) => x.id > after).slice(0, 100)) w.message(1, r.bytes);
    return Response.json({ result: { response: { code: 0, height: '8', value: w.finish().toString('base64') } } });
  });
  const { worlds, more } = await createPracticeChain({ rpcUrl: 'http://127.0.0.1:26657', fetch }).worlds();
  assert.equal(worlds.length, 101);
  assert.equal(more, false);
  assert.deepEqual(paths, Array(2).fill('/pip.mining.v1.Query/Worlds'));
  assert.deepEqual(worlds[0], { id: '0000', owner: OWNER, side: 1024, generations: 24, players: 0, growing: false, lanterns: { world: 77, won: 1, rounds: 2, land: 28, stars: 5 } });
  assert.equal(worlds[1].side, 32);
  assert.equal(worlds[1].lanterns, null);
});
