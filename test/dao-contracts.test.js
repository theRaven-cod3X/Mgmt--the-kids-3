// The back office's read-only view of the DAO's contracts (server/dao-contracts.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDaoContracts, createDaoContractsFromEnv, parseDaoAddresses } from '../server/dao-contracts.js';
import { dkt, officeView } from '../public/office-view.js';

const A = {
  chainId: 'pion-1',
  dao_timelock: 'neutron1qqqsyqcyq5rqwzqfpg9scrgwpugpzysnzs23v9ccrydpk8qarc0s8jevwd',
  dao_members: 'neutron1quyqjzstpsxsurcszyfpx9q4zct3sxg6rvwp68slyqsjygeyy5nqrqu4fa',
  dao_assembly: 'neutron1pc83qygjzv2p29shrqv35xcur50p7gppyg3jgffxyu5zj23t9sks6ezdfj',
  dukat_token: 'neutron1z5tpwxqergd3c8g7ruszzg3rysjjvfeg9y4zktpd9chnqvfjxv6qya6sfx',
  dukat_vesting: 'neutron1rsw3u8eqyy3zxfp9ycnjs2f29vkz6t30xqcnyve5x5mrwwpe8gas04ecae',
};
A.denom = `factory/${A.dukat_token}/udukat`;
const REWARDS = 'neutron1f48y75z32ff4g42k2av9jkjmt3w4uhmqv93xxer9venks6t2ddkqcpuqa6';
const HEIGHT = '4242';
const AT = '2027-05-01T12:00:00Z';
const atSecs = Date.parse(AT) / 1000;

/** A pretend chain REST API. `change` edits the answers before each test. */
function fakeChain(change = (/** @type {any} */ s) => s) {
  const state = change({
    chainId: 'pion-1',
    rewardsState: { reserve: '100000000000', contributors: '5000000', promised: '0', total_bonded: '3000000000000', active_operators: 4, year: 0, paid_this_year: '0', yearly_need: '150000000000', runway_years: 0 },
    admins: { dukat_rewards: A.dao_timelock, dao_timelock: A.dao_timelock, dao_members: A.dao_timelock, dao_assembly: A.dao_timelock, dukat_token: A.dao_timelock, dukat_vesting: A.dao_timelock },
    token: { denom: A.denom, symbol: 'DUKT', supply: '11666667000000', genesis: atSecs - 86_400, inflation: '0', issue_recipient: null, years_settled: 0, next_issue_at: atSecs + 364 * 86_400, timelock: A.dao_timelock, vesting: A.dukat_vesting },
    year: { year: 0, start_balance: '9333333600000', spent: '0', ceiling: '1487500042500' },
    queued: [{ id: 1, proposal_id: 3, kind: 'ordinary', actions: [{ set_inflation: {} }], queued_at: atSecs - 10, ready_at: atSecs - 5, done: false }],
    proposals: [{ id: 3, kind: 'ordinary', title: 'Name the reward reserve', status: { adopted: {} }, created: atSecs - 99, endorsements: 2, endorsements_needed: 2 }],
    pausedUntil: null,
    heightOf: () => HEIGHT,
  });
  /** @type {string[]} */
  const seen = [];
  const json = (body, height = HEIGHT) => new Response(JSON.stringify(body), { status: 200, headers: { 'x-cosmos-block-height': height } });
  /** @param {string} url @param {RequestInit} init */
  const fetch = async (url, init) => {
    const u = new URL(url);
    seen.push(u.pathname);
    if (u.pathname.endsWith('/node_info')) return json({ default_node_info: { network: state.chainId } });
    if (u.pathname.endsWith('/blocks/latest')) return json({ sdk_block: { header: { chain_id: state.chainId, height: HEIGHT, time: AT } } });
    assert.equal(/** @type {Record<string,string>} */ (init.headers)['x-cosmos-block-height'], HEIGHT, 'every later query pins the block');
    const h = state.heightOf(u.pathname);
    const m = /^\/cosmwasm\/wasm\/v1\/contract\/([a-z0-9]+)(?:\/smart\/(.+))?$/.exec(u.pathname);
    if (u.pathname.startsWith('/cosmos/bank/')) {
      const owner = u.pathname.split('/')[5];
      return json({ balance: { denom: u.searchParams.get('denom'), amount: owner === A.dao_timelock ? '9333333600000' : '2333333400000' } }, h);
    }
    if (!m) return new Response('{}', { status: 404 });
    const name = m[1] === REWARDS ? 'dukat_rewards' : Object.keys(A).find((k) => A[k] === m[1]);
    if (!m[2]) return json({ contract_info: { code_id: '7', admin: state.admins[name], label: name } }, h);
    const q = JSON.parse(Buffer.from(decodeURIComponent(m[2]), 'base64').toString());
    const answer = {
      dukat_token: () => state.token,
      dao_timelock: () => (q.config ? { assembly: A.dao_assembly, members: A.dao_members, token: A.dukat_token, vesting: A.dukat_vesting }
        : q.year ? state.year : state.queued),
      dao_members: () => (q.config ? { timelock: A.dao_timelock, founder: 'neutron1founder', registrar: null, daily_cap: 50, paused_until: state.pausedUntil } : { weight: 12 }),
      dao_assembly: () => (q.config ? { timelock: A.dao_timelock, members: A.dao_members, founding: true, founding_until: 1_903_305_600 } : state.proposals),
      dukat_rewards: () => (q.config ? { timelock: A.dao_timelock, denom: A.denom, apr: '0.05', yearly_budget: '150000000000' } : state.rewardsState),
      dukat_vesting: () => ({ start: atSecs, end: 1_903_305_600, pools: [{ name: 'team', total: '2333333400000', vested: '0', claimed: '0' }] }),
    }[name]();
    return json({ data: answer }, h);
  };
  return { fetch, seen };
}

test('the addresses file: five distinct contracts on one chain and the token’s own denom', () => {
  assert.equal(parseDaoAddresses(A).denom, A.denom);
  assert.throws(() => parseDaoAddresses({ ...A, dao_members: A.dao_timelock }), /distinct/);
  assert.throws(() => parseDaoAddresses({ ...A, denom: 'untrn' }), /denom/);
  assert.throws(() => parseDaoAddresses({ ...A, dukat_token: 'cosmos1nope' }), /dukat_token/);
  assert.throws(() => parseDaoAddresses({ ...A, chainId: 'pion 1' }), /chainId/);
});

test('a healthy testnet: one block, every check passes, amounts stay exact strings', async () => {
  const chain = fakeChain();
  const s = await createDaoContracts({ addresses: parseDaoAddresses(A), restUrl: 'https://rest.example', fetch: chain.fetch }).snapshot();
  assert.deepEqual(s.warnings, []);
  assert.equal(s.height, HEIGHT);
  assert.equal(s.testnet, true);
  assert.equal(s.treasury.balance, '9333333600000');
  assert.equal(s.token.supply, '11666667000000');
  assert.deepEqual(s.timelock.queued[0], { id: 1, proposalId: 3, kind: 'ordinary', actions: ['set_inflation'], queuedAt: atSecs - 10, readyAt: atSecs - 5, done: false, ready: true });
  assert.equal(s.assembly.proposals[0].status, 'adopted');
  assert.equal(s.members.count, 12);
});

test('it says plainly where the chain breaks the Charter or the plan', async () => {
  const chain = fakeChain((s) => ({ ...s, chainId: 'neutron-1',
    admins: { ...s.admins, dukat_token: 'neutron1someoneelse' },
    token: { ...s.token, inflation: '0.06', timelock: 'neutron1other' },
    year: { ...s.year, spent: '1487500042501' }, pausedUntil: atSecs + 60 }));
  const s = await createDaoContracts({ addresses: parseDaoAddresses(A), restUrl: 'https://rest.example', fetch: chain.fetch }).snapshot();
  const all = s.warnings.join('\n');
  assert.match(all, /serves neutron-1, but the contracts were planned for pion-1/);
  assert.match(all, /not the approved testnet/);
  assert.match(all, /dukat_token: its admin is neutron1someoneelse, not the timelock/);
  assert.match(all, /outside the Charter’s 0% to 5%/);
  assert.match(all, /someone other than the timelock/);
  assert.match(all, /more this year than its ceiling/);
  assert.match(all, /paused/);
});

test('an answer from another block is refused, and a failed read is not cached', async () => {
  let bad = true;
  const chain = fakeChain((s) => ({ ...s, heightOf: () => (bad ? '4243' : HEIGHT) }));
  let t = 0;
  const c = createDaoContracts({ addresses: parseDaoAddresses(A), restUrl: 'https://rest.example', fetch: chain.fetch, now: () => t });
  await assert.rejects(c.snapshot(), /another block/);
  bad = false;
  const first = await c.snapshot();
  t = 30_000;
  assert.equal(await c.snapshot(), first, 'cached for a minute');
  t = 61_000;
  assert.notEqual(await c.snapshot(), first);
});

test('configuration: nothing without a file, HTTPS only, no credentials in the address', () => {
  assert.equal(createDaoContractsFromEnv({}), null);
  const readFile = () => JSON.stringify(A);
  assert.throws(() => createDaoContractsFromEnv({ DAO_ADDRESSES_FILE: '/x' }, { readFile }), /DAO_REST_URL/);
  assert.throws(() => createDaoContractsFromEnv({ DAO_ADDRESSES_FILE: '/x', DAO_REST_URL: 'http://rest.example' }, { readFile }), /HTTPS/);
  assert.throws(() => createDaoContractsFromEnv({ DAO_ADDRESSES_FILE: '/x', DAO_REST_URL: 'https://u:p@rest.example' }, { readFile }), /credentials/);
  assert.ok(createDaoContractsFromEnv({ DAO_ADDRESSES_FILE: '/x', DAO_REST_URL: 'https://rest.example/' }, { readFile }));
});

test('the office shows contracts to the owner and viewers, and dukáty exactly', () => {
  assert.equal(officeView('owner')?.contracts, true);
  assert.equal(officeView('viewer')?.contracts, true);
  assert.equal(officeView('funder')?.contracts, false);
  assert.equal(officeView('member')?.contracts, false);
  assert.equal(dkt('5950000170000'), '5,950,000.17 DUKT');
  assert.equal(dkt('1'), '0.000001 DUKT');
  assert.equal(dkt('0'), '0 DUKT');
  assert.equal(dkt('99999999999999999999999'), '99,999,999,999,999,999.999999 DUKT');
  assert.equal(dkt(null), '—');
  assert.equal(dkt('-5'), '—');
});

test('the rewards contract, once made: its reserve, stake and runway, and a warning when the reserve runs low', async () => {
  const chain = fakeChain();
  assert.throws(() => parseDaoAddresses({ ...A, dukat_rewards: A.dao_timelock }), /sixth contract/);
  const addresses = parseDaoAddresses({ ...A, dukat_rewards: REWARDS });
  const s = await createDaoContracts({ addresses, restUrl: 'https://rest.example', fetch: chain.fetch }).snapshot();
  assert.equal(s.rewards.apr, '0.05');
  assert.equal(s.rewards.totalBonded, '3000000000000');
  assert.equal(s.rewards.runwayYears, 0);
  assert.match(s.warnings.join('\n'), /less than two years/);
  const none = await createDaoContracts({ addresses: parseDaoAddresses(A), restUrl: 'https://rest.example', fetch: fakeChain().fetch }).snapshot();
  assert.equal(none.rewards, null);
});
