// The DAO and the dukát on Neutron: the Founder's offline plan (scripts/dao-deploy.mjs). The contracts themselves are
// tested in Rust (contracts/, cargo test), with the same numbers as public/economy.js and public/governance.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONTRACTS, checkDao, genesisPlan, predictAddress, unsignedTx } from '../scripts/dao-deploy.mjs';
import { convertBits, encode } from '../public/bech32.js';
import { genesisPools } from '../public/economy.js';

const account = (n) => encode('neutron', /** @type {number[]} */ (convertBits(Array(20).fill(n), 8, 5, true)));
const FOUNDER = account(7);
const codes = Object.fromEntries(CONTRACTS.map((name, i) => [name, { code_id: 100 + i, checksum: String(i + 1).repeat(64) }]));
const plan = (extra = {}) => genesisPlan({ creator: FOUNDER, chainId: 'pion-1', codes, grab: account(1), take: account(2), give: account(3), ...extra });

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
  assert.equal(msg('dukat_token').symbol, 'DKT');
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
  assert.throws(() => plan({ grab: encode('cosmos', /** @type {number[]} */ (convertBits(Array(20).fill(1), 8, 5, true))) }), /same chain/);
  assert.throws(() => plan({ foundingUntil: 1 }), /rehearsals/);
  assert.equal(plan({ rehearsal: true, foundingUntil: 1 }).addresses.rehearsal, true);
});

test('the chain check catches a wrong admin, a wrong code and a wrong split', async () => {
  const a = plan().addresses;
  const configs = {
    [a.dao_timelock]: { assembly: a.dao_assembly, members: a.dao_members, token: a.dukat_token, vesting: a.dukat_vesting, day_secs: 86400 },
    [a.dao_members]: { timelock: a.dao_timelock, day_secs: 86400 },
    [a.dao_assembly]: { timelock: a.dao_timelock, members: a.dao_members, day_secs: 86400 },
  };
  /** @type {Record<string, string>} */
  const admins = {};
  const balances = { [a.dao_timelock]: a.genesis.treasury, [a.dukat_vesting]: a.genesis.locked };
  const client = {
    contract: async (/** @type {string} */ addr) => ({ code_id: String(100 + CONTRACTS.findIndex((n) => /** @type {any} */ (a)[n] === addr)), admin: admins[addr] ?? a.dao_timelock }),
    code: async (/** @type {string} */ id) => ({ data_hash: codes[CONTRACTS[Number(id) - 100]].checksum.toUpperCase() }),
    smart: async (/** @type {string} */ addr, /** @type {any} */ q) => q.token ? { denom: a.denom, timelock: a.dao_timelock, vesting: a.dukat_vesting } : q.pools ? { denom: a.denom } : configs[addr],
    balance: async (/** @type {string} */ addr) => balances[addr] ?? '0',
  };
  assert.deepEqual(await checkDao(client, a), []);
  admins[a.dao_members] = FOUNDER;
  assert.match((await checkDao(client, a)).join(' '), /dao_members: its wasm admin/);
  delete admins[a.dao_members];
  balances[a.dao_timelock] = '1';
  assert.match((await checkDao(client, a)).join(' '), /51%/);
});

test('the contracts carry the same numbers as the model', () => {
  const common = readFileSync(new URL('../contracts/dao-common/src/lib.rs', import.meta.url), 'utf8');
  assert.match(common, /GENESIS_SUPPLY: u128 = 11_666_667_000_000/);
  assert.match(common, /\("treasury", 5100\), \("grab", 980\), \("take", 2940\), \("give", 980\)/);
  assert.match(common, /FOUNDING_START: u64 = 1_808_611_200/);
  assert.equal(Date.parse('2027-04-25T00:00:00Z') / 1000, 1_808_611_200);
  assert.equal(Date.parse('2030-04-25T00:00:00Z') / 1000, 1_903_305_600);
  assert.match(common, /HANDOVER: u64 = 1_903_305_600/);
});
