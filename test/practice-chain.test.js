// The practice chain in the back office: one read-only snapshot from a node on this computer. A fake node answers here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Writer, readFields, one } from '../server/cosmos/proto.js';
import { createPracticeChain, createPracticeChainFromEnv, ASSEMBLY, MEMBERS, TIMELOCK } from '../server/practice-chain.js';

const NOW = Date.parse('2026-12-22T19:00:00.000Z'), URL_HERE = 'http://127.0.0.1:26657', YEAR = 365 * 86400;
const b64 = (/** @type {Uint8Array} */ b) => Buffer.from(b).toString('base64');
const amounts = (/** @type {string[]} */ ...list) => list.reduce((w, a, i) => w.string(i + 1, a), new Writer()).finish();
const coin = (/** @type {string} */ amount) => new Writer().message(1, amounts('udukat', amount)).finish();

/** A validator as the chain writes it. @param {string} operator @param {{ jailed?: boolean }} [o] */
const validator = (operator, { jailed = false } = {}) => new Writer().string(1, operator).uint64(3, jailed ? 1 : 0).uint64(4, jailed ? 1 : 3)
  .string(5, '900').message(7, new Writer().string(1, 'Name of ' + operator).finish()).finish();
/** @param {string} operator @param {number} until */
const licence = (operator, until) => new Writer().string(1, operator).uint64(2, until).finish();

/** @param {Record<string, any>} [o] */
function fakeNode({ chainId = 'dukat-workshop-test-1', height = 101, at = NOW - 5000, catchingUp = false, reserve = '10000', answerHeight = height - 1,
  validators = [validator('one')], licences = [licence('one', NOW / 1000 + YEAR)], recall = '', proposals = [], waiting = [] } = {}) {
  /** @type {{ method: string, params: any }[]} */
  const asked = [];
  /** @param {string} contract @param {any} q */
  const smart = (contract, q) => {
    if (contract === MEMBERS) return { weight: 7 };
    if (q.config) return { day_secs: 60 };
    if (q.year) return { spent: '5', ceiling: '100' };
    const rows = contract === ASSEMBLY ? proposals : waiting, page = q.proposals ?? q.list;
    return rows.filter((/** @type {any} */ r) => page.start_after === null || r.id > page.start_after).slice(0, page.limit);
  };
  /** @type {(path: string, data: Buffer) => Uint8Array} */
  const query = (path, data) => {
    switch (path.split('/').at(-1)) {
      case 'SupplyOf': return coin('11665667000000');
      case 'Balance': assert.equal(String(one(readFields(data), 1)), TIMELOCK); return coin('11655567000000');
      case 'Reserve': return amounts(reserve, '40');
      case 'Fee': return amounts('2500');
      case 'TreasuryStake': return amounts('', '300');
      case 'Training': return amounts('8000', '20');
      case 'Licences': { const w = new Writer(); for (const l of licences) w.message(1, l); return w.string(2, recall).finish(); }
      case 'Validators': { const w = new Writer(); for (const v of validators) w.message(1, v); return w.finish(); }
      default: {
        const f = readFields(data);
        return new Writer().bytes(1, Buffer.from(JSON.stringify(smart(String(one(f, 1)), JSON.parse(String(one(f, 2))))))).finish();
      }
    }
  };
  const fetch = async (/** @type {any} */ _url, /** @type {any} */ init) => {
    const { method, params } = JSON.parse(init.body);
    asked.push({ method, params });
    const result = method === 'status' ? { node_info: { network: chainId }, sync_info: { latest_block_height: String(height), latest_block_time: new Date(at).toISOString(), catching_up: catchingUp } }
      : method === 'net_info' ? { n_peers: '2' }
        : { response: { code: 0, height: String(answerHeight), value: b64(query(params.path, Buffer.from(params.data, 'hex'))) } };
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result }));
  };
  return { asked, fetch: /** @type {typeof globalThis.fetch} */ (fetch) };
}
/** @param {ReturnType<typeof fakeNode>} node */
const chainOn = (node, now = () => NOW) => createPracticeChain({ rpcUrl: URL_HERE, fetch: node.fetch, now });
/** @param {Record<string, any>} [o] @returns {Promise<any>} */
const snapshotOf = (o) => chainOn(fakeNode(o)).snapshot();

test('the practice chain: one snapshot, every answer from the same block, and nothing sent', async () => {
  const node = fakeNode({ proposals: [{ id: 1, title: 'A tree', kind: { text: {} }, status: { voting: { round: 1 } }, rounds: [{ yes: 3, no: 1, abstain: 0, opens: 10, closes: 20 }] }],
    waiting: [{ id: 1, proposal_id: 1, ready_at: 30, done: false }, { id: 2, proposal_id: 2, ready_at: 30, done: true }] });
  /** @type {any} */
  const s = await chainOn(node).snapshot();
  assert.equal(s.height, '100');
  assert.deepEqual(s.warnings, []);
  assert.equal(s.supply, '11665667000000');
  assert.deepEqual(s.treasury, { balance: '11655567000000', staked: '300', spent: '5', ceiling: '100' });
  assert.deepEqual(s.reserve, { balance: '10000', owed: '40' });
  assert.deepEqual(s.training, { balance: '8000', promised: '20' });
  assert.deepEqual(s.network, { working: 1, isNetwork: false, peers: 2 });
  assert.deepEqual(s.validators, [{ name: 'Name of one', operator: 'one', stake: '900', working: true, jailed: false, licensedUntil: NOW / 1000 + YEAR }]);
  assert.equal(s.assembly.members, 7);
  assert.equal(s.assembly.quickDays, true);
  assert.deepEqual(s.assembly.proposals, [{ id: 1, title: 'A tree', kind: 'text', status: 'voting', yes: 3, no: 1, abstain: 0, opens: 10, closes: 20 }]);
  assert.deepEqual(s.timelock.waiting, [{ proposalId: 1, readyAt: 30 }], 'what is done no longer waits');
  assert.deepEqual([...new Set(node.asked.map((a) => a.method))].sort(), ['abci_query', 'net_info', 'status'], 'only questions');
  assert.ok(node.asked.filter((a) => a.method === 'abci_query').every((a) => a.params.height === '100'));
});

test('the practice chain: it warns when blocks stop, a validator is jailed or unlicensed, or the reserve is empty', async () => {
  assert.match((await snapshotOf({ at: NOW - 61_000 })).warnings.join(), /No new block/);
  assert.match((await snapshotOf({ at: NOW - 61_000, catchingUp: true })).warnings.join(), /^The node is still catching up[^,]*, so these numbers are old\.$/);
  const jailed = await snapshotOf({ validators: [validator('one', { jailed: true })] });
  assert.deepEqual(jailed.warnings, ['Name of one is jailed and signs no blocks.']);
  assert.equal(jailed.network.working, 0);
  assert.match((await snapshotOf({ licences: [] })).warnings.join(), /no valid licence/);
  assert.match((await snapshotOf({ licences: [licence('one', NOW / 1000 - 60)] })).warnings.join(), /no valid licence/);
  assert.match((await snapshotOf({ reserve: '' })).warnings.join(), /reserve is empty/);
  assert.match((await snapshotOf({ recall: 'one' })).warnings.join(), /recall/);
  const four = ['a', 'b', 'c', 'd'];
  assert.equal((await snapshotOf({ validators: four.map((v) => validator(v)), licences: four.map((v) => licence(v, NOW / 1000 + YEAR)) })).network.isNetwork, true);
});

test('the practice chain: the last ten proposals, across pages', async () => {
  const s = await snapshotOf({ proposals: Array.from({ length: 34 }, (_, i) => ({ id: i + 1, title: 'P' + (i + 1), status: 'queued', rounds: [] })) });
  assert.deepEqual(s.assembly.proposals.map((/** @type {any} */ p) => p.id), [25, 26, 27, 28, 29, 30, 31, 32, 33, 34]);
  assert.equal(s.assembly.more, false);
  assert.equal(s.assembly.proposals[0].yes, null);
});

test('the practice chain: only a workshop on this computer, and no answer from another block', async () => {
  for (const rpcUrl of ['https://127.0.0.1:26657', 'http://example.com:26657', 'http://127.0.0.1.example.com', 'http://a:b@127.0.0.1:26657', 'http://127.0.0.1:26657/x', 'nonsense']) {
    assert.throws(() => createPracticeChain({ rpcUrl }), /this computer/, rpcUrl);
  }
  assert.equal(createPracticeChainFromEnv({}), null);
  assert.ok(createPracticeChainFromEnv({ DUKAT_RPC_URL: URL_HERE }));
  await assert.rejects(snapshotOf({ chainId: 'dukat-1' }), /workshop/);
  await assert.rejects(snapshotOf({ answerHeight: 99 }), /could not answer/);
  assert.deepEqual(await snapshotOf({ height: 1 }), { chainId: 'dukat-workshop-test-1', started: false });
});

test('the practice chain: a snapshot is kept for five seconds, a failure is not kept', async () => {
  const node = fakeNode();
  let now = NOW, broken = true;
  const chain = createPracticeChain({ rpcUrl: URL_HERE, now: () => now, fetch: async (u, i) => { if (broken) throw new Error('refused'); return node.fetch(u, i); } });
  await assert.rejects(chain.snapshot(), /refused/);
  broken = false;
  await chain.snapshot();
  const asked = node.asked.length;
  await chain.snapshot();
  assert.equal(node.asked.length, asked);
  now += 5000;
  await chain.snapshot();
  assert.equal(node.asked.length, asked * 2);
});
