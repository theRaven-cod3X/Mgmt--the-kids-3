// The DAO and the dukát on Neutron: the Founder's offline plan (scripts/dao-deploy.mjs). The contracts themselves are
// tested in Rust (contracts/, cargo test), with the same numbers as public/economy.js and public/governance.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { exercise } from '../scripts/dao-rehearsal.mjs';
import { CONTRACTS, checkDao, feeFor, genesisPlan, predictAddress, restClient, unsignedTx } from '../scripts/dao-deploy.mjs';
import { convertBits, encode } from '../public/bech32.js';
import { PLAN, genesisPools, planPools } from '../public/economy.js';
import { RULES, STARTING_TRAITS } from '../public/governance.js';

const account = (n) => encode('neutron', /** @type {number[]} */ (convertBits(Array(20).fill(n), 8, 5, true)));
const FOUNDER = account(7);
const codes = Object.fromEntries(CONTRACTS.map((name, i) => [name, { code_id: 100 + i, checksum: String(i + 1).repeat(64) }]));
const plan = (extra = {}) => genesisPlan({ creator: FOUNDER, chainId: 'pion-1', codes, team: account(1), ...extra });

test('addresses are predicted as wasmd and cosmwasm-std compute them', () => {
  // the same vector as contracts/dao-common (instantiate2_address_vector)
  const expected = encode('neutron', /** @type {number[]} */ (convertBits(Buffer.from('5b4d7cddd31c5ef8580e8ba93fb7d9a561b1a17125b9d13be06f03d2d2f76d13', 'hex'), 8, 5, true)));
  assert.equal(predictAddress('11'.repeat(32), Array(20).fill(7), 'dao-timelock-v1', 'neutron'), expected);
  assert.throws(() => predictAddress('XYZ', [], 's', 'neutron'), /checksum/);
});

test('one transaction makes all five, each with the timelock as its wasm admin, in the right order', () => {
  const p = plan({ creationFee: { denom: 'untrn', amount: '1000000' } });
  assert.deepEqual(p.messages.map((m) => m.code_id), ['100', '101', '102', '103', '104']);
  for (const m of p.messages) {
    assert.equal(m['@type'], '/cosmwasm.wasm.v1.MsgInstantiateContract2');
    assert.equal(m.admin, p.addresses.dao_timelock);
    assert.equal(m.sender, FOUNDER);
    assert.equal(m.fix_msg, false);
  }
  const msg = (/** @type {string} */ name) => /** @type {any} */ (p.messages[CONTRACTS.indexOf(name)].msg);
  assert.equal(msg('dao_timelock').assembly, p.addresses.dao_assembly);
  assert.equal(msg('dao_members').timelock, p.addresses.dao_timelock);
  assert.deepEqual(msg('dao_members').initial, [FOUNDER]);
  assert.equal(msg('dukat_token').symbol, 'DUKT');
  assert.equal(msg('dukat_token').vesting, p.addresses.dukat_vesting);
  assert.deepEqual(p.messages[4].funds, [{ denom: 'untrn', amount: '1000000' }], 'only the coin pays the token factory');
  assert.equal(p.addresses.denom, `factory/${p.addresses.dukat_token}/udukat`);
  const pools = genesisPools();
  assert.equal(BigInt(p.addresses.genesis.treasury) + BigInt(p.addresses.genesis.locked), 11_666_667_000_000n);
  assert.equal(p.addresses.genesis.treasury, String(pools.treasury));
  const tx = unsignedTx(p.messages, { gas: 8_000_000, fee: '80000', denom: 'untrn' });
  assert.equal(tx.body.messages.length, 5);
  assert.deepEqual(tx.signatures, []);
});

test('the plan refuses what would break the Charter or the chain', () => {
  assert.throws(() => plan({ creator: 'cosmos1nope' }), /creator/);
  assert.throws(() => plan({ team: encode('cosmos', /** @type {number[]} */ (convertBits(Array(20).fill(1), 8, 5, true))) }), /same chain/);
  assert.throws(() => plan({ foundingUntil: 1 }), /rehearsals/);
  assert.equal(plan({ rehearsal: true, foundingUntil: 1 }).addresses.rehearsal, true);
});

test('both Rust fixtures match the exact Node plan, voter, clocks and balances', async () => {
  for (const minute of [true, false]) {
    const { client, plan: p } = exercise(minute);
    const a = p.addresses;
    assert.deepEqual(await checkDao(client, a), []);
    const encoded = { ...client, code: async id => ({
      data_hash: Buffer.from((await client.code(id)).data_hash, 'hex').toString('base64'),
    }) };
    assert.deepEqual(await checkDao(encoded, a), []);
    const check = patch => checkDao({ ...client, ...patch }, a).then(errors => errors.join(' '));
    assert.match(await check({ contract: async addr => ({ ...await client.contract(addr), admin: FOUNDER }) }), /dao_members: its wasm admin/);
    assert.match(await check({ contract: async addr => ({ ...await client.contract(addr), creator: account(27) }) }), /creator/);
    assert.match(await check({ contract: async addr => ({ ...await client.contract(addr), code_id: '98' }) }), /code ID/);
    assert.match(await check({ code: async () => ({ data_hash: '0'.repeat(64) }) }), /checksum/);
    assert.match(await check({ balance: async () => '1' }), /80%.*20%/);
    assert.match(await check({ network: async () => ({ ...await client.network(), chainId: 'other' }) }), /network/);
    const failure = await check({ smart: async () => { throw Error('private-detail'); } });
    assert.match(failure, /Incomplete/);
    assert.doesNotMatch(failure, /private-detail/);
  }
});

test('rejects a bad chain plan offline, including substituted roles, dates, fees and code identities', async () => {
  for (const patch of [
    { chainId: 'neutron-1' }, { chainId: '' }, { rehearsal: 'false' }, { rehearsal: true, foundingUntil: -1 },
    { team: FOUNDER }, { registrar: account(1) }, { registrar: FOUNDER },
    { initial: [] }, { initial: [account(1)] }, { initial: [FOUNDER, FOUNDER] }, { initial: [account(4)], registrar: account(4) },
    { symbol: 'bad' }, { uri: 'http://example.org' }, { dailyCap: 1.5 }, { dailyCap: 2 ** 32 },
    { creationFee: { amount: '-1', denom: 'untrn' } }, { creationFee: { amount: '2', denom: 'udukat' } },
    { codes: { ...codes, dao_members: { ...codes.dao_members, code_id: 0 } } },
    { codes: { ...codes, dao_members: { ...codes.dao_members, code_id: Number.MAX_SAFE_INTEGER + 1 } } },
    { codes: { ...codes, dao_members: { ...codes.dao_members, code_id: codes.dao_assembly.code_id } } },
    { codes: { ...codes, dao_members: { ...codes.dao_members, checksum: codes.dukat_token.checksum } } },
    { codes: { ...codes, dao_members: { ...codes.dao_members, checksum: 'invalid' } } },
  ]) assert.throws(() => plan(patch));
  const { plan: p, client } = exercise(true);
  for (const patch of [{ chainId: undefined }, { codeIds: null }, { genesis: { locked: '1', treasury: '1' } },
    { dao_members: 'other' }, { denom: 'fake' }, { beneficiaries: null }]) {
    let calls = 0;
    const err = await checkDao({ ...client, network: async () => { calls++; return client.network(); } },
      { ...p.addresses, ...patch });
    assert.ok(err.length);
    assert.equal(calls, 0, 'a stale or invalid file gets no network request');
  }
  assert.equal(feeFor('100', '0.07'), '7');
  assert.equal(feeFor('10', '0.000000000000000001'), '1');
  for (const bad of ['', 'NaN', '1e5', '-2', '0']) assert.throws(() => feeFor('100', bad));
});

test('a correct total cannot hide a wrong pool, extra migration, voter, clock or issuance setting', async () => {
  for (const [index, edit, expected, query = 0] of [
    [0, x => { x.approved_code = ['new']; }, /Timelock/],
    [0, x => { x.rules.spend_delay_days = 0; }, /Timelock/],
    [1, x => { x.registrar = account(23); }, /Member/],
    [1, x => { x.maturity_days = 1; }, /Member/],
    [1, x => { x.weight = 2; }, /voter/, 1],
    [1, x => { x.by_registrar = true; }, /voter/, 2],
    [2, x => { x.rules.voting_days = 1; }, /Assembly/],
    [2, x => { x.founding_until++; }, /Assembly/],
    [2, x => { x.day_secs = 100; }, /clock/],
    [3, x => { x.pools[0].beneficiary = account(23); }, /team/],
    [3, x => { x.pools[0].name = 'treasury'; }, /team/],
    [3, x => { x.pools[0].total = '0'; }, /team/],
    [3, x => { x.pools[0].claimed = '1'; }, /team/],
    [3, x => { x.pools[0].vested = '1'; }, /team/],
    [3, x => { x.pools[0].seed = '0'; }, /team/],
    [3, x => { x.pools.push({ ...x.pools[0] }); }, /pool count/],
    [3, x => { x.turn++; }, /vesting/],
    [3, x => { x.end++; }, /vesting/],
    [4, x => { x.supply = '1'; }, /Token/],
    [4, x => { x.issue_recipient = account(23); }, /Token/],
    [4, x => { x.next_issue_at--; }, /Token/],
  ]) {
    const { client, fixture, plan: p } = exercise(true);
    edit(fixture.contracts[index].reads[query].answer);
    assert.match((await checkDao(client, p.addresses)).join(' '), expected);
  }
});

test('the REST reader confirms the node, header and the same queried block without following redirects', async t => {
  for (const bad of ['http://example.org', 'https://example.org/?q=data', 'https://example.org/#x', 'https://sample@example.org']) {
    assert.throws(() => restClient(bad));
  }
  let height = '77', chainId = 'pion-1';
  const client = restClient('https://example.org/');
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(opts.redirect, 'error');
    if (url.endsWith('node_info')) return Response.json({ default_node_info: { network: 'pion-1' } });
    if (url.endsWith('blocks/latest')) return Response.json({ block: { header: { time: '2027-01-15T00:00:00Z', height: '77', chain_id: chainId } } });
    assert.equal(opts.headers['x-cosmos-block-height'], '77');
    return Response.json({ data: { ok: true }, balance: { denom: 'udukat', amount: '1' } }, { headers: { 'x-cosmos-block-height': height } });
  });
  await assert.rejects(client.code('1'));
  assert.equal((await client.network()).height, '77');
  assert.deepEqual(await client.smart('a', { config: {} }), { ok: true });
  assert.equal(await client.balance('a', 'udukat'), '1');
  await assert.rejects(client.balance('a', 'other'));
  height = '78';
  await assert.rejects(client.smart('a', { config: {} }));
  chainId = 'other';
  await assert.rejects(client.network());
});

test('the planner writes one private, unsigned pair and never overwrites an earlier plan', t => {
  const parent = mkdtempSync(join(tmpdir(), 'trial-'));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const file = join(parent, 'codes.json'), dest = join(parent, 'review');
  writeFileSync(file, JSON.stringify(codes));
  const run = (...extra) => spawnSync(process.execPath, ['scripts/dao-deploy.mjs', 'plan', '--chain-id', 'pion-1',
    '--creator', FOUNDER, '--team', account(1), '--codes', file,
    '--out', dest, '--rehearsal', ...extra], { encoding: 'utf8' });
  for (const args of [['--rehearsal'], ['--creator', account(4)], ['--daily-cap', '-1'], ['--gas', '0'], ['--typo'], ['false']]) {
    assert.equal(run(...args).status, 2);
  }
  const created = run('--gas-price', '0.07', '--gas', '100');
  assert.equal(created.status, 0);
  assert.ok(!created.stdout.includes(FOUNDER));
  const read = name => readFileSync(join(dest, name), 'utf8');
  const before = read('genesis-tx.json');
  const tx = JSON.parse(before);
  assert.equal(tx.auth_info.fee.amount[0].amount, '7');
  assert.deepEqual(tx.signatures, []);
  assert.equal(JSON.parse(read('addresses.json')).chainId, 'pion-1');
  if (process.platform !== 'win32') {
    for (const name of ['', 'genesis-tx.json', 'addresses.json']) assert.equal(statSync(join(dest, name)).mode & 0o077, 0);
  }
  assert.equal(run().status, 2);
  assert.equal(read('genesis-tx.json'), before);
});

test('the contracts carry the same numbers as the model', () => {
  const common = readFileSync(new URL('../contracts/dao-common/src/lib.rs', import.meta.url), 'utf8');
  assert.match(common, /GENESIS_SUPPLY: u128 = 11_666_667_000_000/);
  assert.match(common, /\("treasury", 8000\), \("team", 2000\)/);
  const plan = planPools(), rust = (/** @type {string} */ name) => BigInt((common.match(new RegExp(`const ${name}: u\\d+ = ([\\d_]+)`))?.[1] ?? '').replaceAll('_', ''));
  assert.equal(rust('SEED'), plan.seed);
  assert.equal(rust('SEED_START'), BigInt(PLAN.opens / 1000));
  assert.match(common, /FOUNDING_START: u64 = 1_808_611_200/);
  assert.equal(Date.parse('2027-04-25T00:00:00Z') / 1000, 1_808_611_200);
  assert.equal(Date.parse('2030-04-25T00:00:00Z') / 1000, 1_903_305_600);
  assert.match(common, /HANDOVER: u64 = 1_903_305_600/);
  assert.match(common, new RegExp(`JuryRules \\{ seats: ${RULES.jurySize}, days: ${RULES.juryDays}, share: Decimal::percent\\(${RULES.verdictShare * 100}\\)`));
  assert.match(common, new RegExp(`STARTING_KINDS.*\\["${STARTING_TRAITS.join('", "')}"\\]`));
});
