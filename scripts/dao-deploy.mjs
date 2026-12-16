// The DAO and the dukát (DKT) on Neutron, on the Founder's own machine. Like scripts/book-mint.mjs, it holds no key and
// signs nothing: it writes ONE unsigned transaction that makes all five contracts at once, for the Founder to sign
// with his own key and broadcast, and then checks on the chain that what was made is what the Charter wants.
// docs/NEUTRON.md walks through the whole road; contracts/README.md says what each contract enforces.
//
//   node scripts/dao-deploy.mjs plan --creator <founder neutron1…> --chain-id pion-1 --codes codes.json \
//       --grab <neutron1…> --take <neutron1…> --give <neutron1…> [--initial <neutron1…>,<neutron1…>]
//       [--registrar <neutron1…> --daily-cap 50] [--symbol DKT] [--uri https://…] [--rehearsal]
//       [--founding-until <unix seconds, rehearsal only>] [--creation-fee 1000000untrn]
//       [--fee-denom untrn --gas 8000000 --gas-price 0.01] [--out dao-deploy]
//     codes.json: { "dao_timelock": { "code_id": 1, "checksum": "<sha256 hex>" }, "dao_members": …, "dao_assembly": …,
//     "dukat_vesting": …, "dukat_token": … } as `neutrond query wasm code-info <id>` shows them after storing.
//     Writes dao-deploy/addresses.json and dao-deploy/genesis-tx.json (unsigned).
//
//   node scripts/dao-deploy.mjs check --rest https://<a Neutron REST address> --addresses dao-deploy/addresses.json
//     Asks the chain: every contract exists with the expected code, its wasm admin is the timelock, they point at
//     each other, the coin's split is the Charter's. Prints what is wrong, or "All as the Charter wants".
//
// The five addresses are known before anything is sent: each contract is made with MsgInstantiateContract2, whose
// address depends only on the code's checksum, the creator and a salt (wasmd's BuildContractAddressPredictable). So
// every contract can name the others, and the timelock, from its first block, as its own wasm admin.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { addressBytes, convertBits, encode } from '../public/bech32.js';
import { genesisPools } from '../public/economy.js';

/** In the order they are made: the timelock first, so the coins minted last land in contracts that exist. */
export const CONTRACTS = Object.freeze(['dao_timelock', 'dao_members', 'dao_assembly', 'dukat_vesting', 'dukat_token']);
const SALT_VERSION = 'v1';

const sha256 = (/** @type {Uint8Array} */ b) => createHash('sha256').update(b).digest();
/** @param {Uint8Array} b */
const lengthPrefixed = (b) => { const n = Buffer.alloc(8); n.writeBigUInt64BE(BigInt(b.length)); return Buffer.concat([n, b]); };

/**
 * The address MsgInstantiateContract2 will give a contract (fix_msg false), as wasmd and cosmwasm-std's
 * instantiate2_address compute it: sha256(sha256("module") ‖ "wasm\0" ‖ len‖checksum ‖ len‖creator ‖ len‖salt ‖ len‖"").
 * @param {string} checksumHex @param {number[] | Uint8Array} creator the creator's address bytes @param {string} salt
 * @param {string} prefix @returns {string}
 */
export function predictAddress(checksumHex, creator, salt, prefix) {
  if (!/^[0-9a-f]{64}$/.test(checksumHex)) throw new Error('A code checksum is 64 lowercase hex signs.');
  const key = Buffer.concat([Buffer.from('wasm\0'), lengthPrefixed(Buffer.from(checksumHex, 'hex')), lengthPrefixed(Buffer.from(creator)),
    lengthPrefixed(Buffer.from(salt)), lengthPrefixed(Buffer.alloc(0))]);
  const bytes = sha256(Buffer.concat([sha256(Buffer.from('module')), key]));
  return encode(prefix, /** @type {number[]} */ (convertBits(bytes, 8, 5, true)));
}

/** @param {string} name */
export const saltOf = (name) => `game-of-life/${name}/${SALT_VERSION}`;

/**
 * @typedef {{ code_id: number, checksum: string }} Code
 * @typedef {{ creator: string, chainId: string, codes: Record<string, Code>, grab: string, take: string, give: string,
 *   initial?: string[], registrar?: string | null, dailyCap?: number, symbol?: string, uri?: string, rehearsal?: boolean,
 *   foundingUntil?: number | null, creationFee?: { denom: string, amount: string } | null }} PlanOptions
 */

/**
 * @typedef {{ dao_timelock: string, dao_members: string, dao_assembly: string, dukat_vesting: string, dukat_token: string,
 *   denom: string, founder: string, rehearsal: boolean, checksums: Record<string, string>,
 *   genesis: { treasury: string, locked: string } }} Addresses
 */

/**
 * The five contracts' addresses and instantiate messages.
 * @param {PlanOptions} o
 */
export function genesisPlan(o) {
  const creator = addressBytes(o.creator);
  if (!creator) throw new Error('--creator is the Founder\'s own account address on the chain.');
  const prefix = creator.prefix;
  for (const k of ['grab', 'take', 'give']) {
    const a = addressBytes(/** @type {Record<string, unknown>} */ (o)[k]);
    if (!a || a.prefix !== prefix) throw new Error(`--${k} is an account address on the same chain (${prefix}1…).`);
  }
  const initial = o.initial?.length ? o.initial : [o.creator];
  for (const m of initial) if (addressBytes(m)?.prefix !== prefix) throw new Error(`Not an account on this chain: ${m}`);
  if (o.registrar && addressBytes(o.registrar)?.prefix !== prefix) throw new Error('--registrar is an account address on the same chain.');
  if (!o.rehearsal && o.foundingUntil) throw new Error('--founding-until is for rehearsals: the founding term ends on 25 April 2030.');
  /** @type {Record<string, string>} */
  const at = {};
  for (const name of CONTRACTS) {
    const code = o.codes[name];
    if (!code || !Number.isInteger(code.code_id)) throw new Error(`codes.json has no code_id for ${name}.`);
    at[name] = predictAddress(code.checksum, creator.bytes, saltOf(name), prefix);
  }
  const rehearsal = !!o.rehearsal;
  /** @type {Record<string, unknown>} */
  const msgs = {
    dao_timelock: { assembly: at.dao_assembly, members: at.dao_members, token: at.dukat_token, vesting: at.dukat_vesting, rules: null, rehearsal },
    dao_members: { timelock: at.dao_timelock, founder: o.creator, initial, registrar: o.registrar || null, daily_cap: o.dailyCap ?? 50, maturity_days: null, rehearsal },
    dao_assembly: { members: at.dao_members, timelock: at.dao_timelock, founder: o.creator, rules: null, founding_until: o.foundingUntil ?? null, rehearsal },
    dukat_vesting: { token: at.dukat_token, grab: o.grab, take: o.take, give: o.give, start: null, end: null, rehearsal },
    dukat_token: { timelock: at.dao_timelock, vesting: at.dukat_vesting, symbol: o.symbol || 'DKT', uri: o.uri || null, inflation: null, rehearsal },
  };
  const labels = { dao_timelock: 'timelock', dao_members: 'members', dao_assembly: 'assembly', dukat_vesting: 'founder vesting', dukat_token: 'dukat (DKT)' };
  const messages = CONTRACTS.map((name) => ({
    '@type': '/cosmwasm.wasm.v1.MsgInstantiateContract2',
    sender: o.creator,
    admin: at.dao_timelock,
    code_id: String(o.codes[name].code_id),
    label: `Game of Life DAO: ${/** @type {Record<string, string>} */ (labels)[name]}`,
    msg: msgs[name],
    funds: name === 'dukat_token' && o.creationFee ? [o.creationFee] : [],
    salt: Buffer.from(saltOf(name)).toString('base64'),
    fix_msg: false,
  }));
  const pools = genesisPools();
  return {
    chainId: o.chainId,
    addresses: /** @type {Addresses} */ (/** @type {unknown} */ ({ ...at, denom: `factory/${at.dukat_token}/udukat`, founder: o.creator, rehearsal,
      checksums: Object.fromEntries(CONTRACTS.map((n) => [n, o.codes[n].checksum])),
      genesis: { treasury: String(pools.treasury), locked: String(pools.grab + pools.take + pools.give) } })),
    messages,
  };
}

/**
 * One unsigned transaction in the JSON the chain's CLI signs (`neutrond tx sign file.json …`).
 * @param {unknown[]} messages @param {{ gas: number, fee: string, denom: string }} f
 */
export const unsignedTx = (messages, { gas, fee, denom }) => ({
  body: { messages, memo: 'game-of-life/dao genesis', timeout_height: '0', extension_options: [], non_critical_extension_options: [] },
  auth_info: { signer_infos: [], fee: { amount: [{ denom, amount: fee }], gas_limit: String(gas), payer: '', granter: '' } },
  signatures: [],
});

/**
 * What is wrong on the chain, as a list of sentences (empty: all as the Charter wants).
 * @param {{ contract: (addr: string) => Promise<{ code_id: string, admin: string }>, code: (id: string) => Promise<{ data_hash: string }>,
 *   smart: (addr: string, query: unknown) => Promise<any>, balance: (addr: string, denom: string) => Promise<string> }} client
 * @param {Addresses} a
 */
export async function checkDao(client, a) {
  /** @type {string[]} */
  const wrong = [];
  for (const name of CONTRACTS) {
    const addr = /** @type {Record<string, string>} */ (/** @type {unknown} */ (a))[name];
    try {
      const info = await client.contract(addr);
      if (info.admin !== a.dao_timelock) wrong.push(`${name}: its wasm admin is ${info.admin || 'nobody'}, not the timelock.`);
      const code = await client.code(info.code_id);
      if (String(code.data_hash).toLowerCase() !== a.checksums[name]) wrong.push(`${name}: its code is not the checksum you built.`);
    } catch (e) {
      wrong.push(`${name}: not found at ${addr} (${/** @type {Error} */ (e).message}).`);
    }
  }
  if (wrong.length) return wrong;
  const tl = await client.smart(a.dao_timelock, { config: {} });
  if (tl.assembly !== a.dao_assembly || tl.members !== a.dao_members || tl.token !== a.dukat_token || tl.vesting !== a.dukat_vesting) wrong.push('The timelock points at other contracts.');
  const mb = await client.smart(a.dao_members, { config: {} });
  if (mb.timelock !== a.dao_timelock) wrong.push('The member list\'s admin is not the timelock.');
  const as = await client.smart(a.dao_assembly, { config: {} });
  if (as.timelock !== a.dao_timelock || as.members !== a.dao_members) wrong.push('The Assembly points at other contracts.');
  const tk = await client.smart(a.dukat_token, { token: {} });
  if (tk.denom !== a.denom) wrong.push(`The coin is ${tk.denom}, not ${a.denom}.`);
  if (tk.timelock !== a.dao_timelock || tk.vesting !== a.dukat_vesting) wrong.push('The coin points at other contracts.');
  if (await client.balance(a.dao_timelock, a.denom) !== a.genesis.treasury) wrong.push('The treasury does not hold the Charter\'s 51%.');
  if (await client.balance(a.dukat_vesting, a.denom) !== a.genesis.locked) wrong.push('The vesting contract does not hold the Founder\'s 49%.');
  const vs = await client.smart(a.dukat_vesting, { pools: {} });
  if (vs.denom !== a.denom) wrong.push('The vesting contract locks another coin.');
  for (const [name, d] of [['timelock', tl], ['members', mb], ['assembly', as]]) {
    if ((d.day_secs === 60) !== !!a.rehearsal) wrong.push(`The ${name} ${d.day_secs === 60 ? 'is' : 'is not'} in rehearsal mode.`);
  }
  return wrong;
}

/** A client for a Cosmos REST (LCD) address. @param {string} rest */
export function restClient(rest) {
  const base = rest.replace(/\/+$/, '');
  const get = async (/** @type {string} */ p) => {
    const res = await fetch(base + p, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  };
  return {
    contract: async (/** @type {string} */ addr) => (await get(`/cosmwasm/wasm/v1/contract/${addr}`)).contract_info,
    code: async (/** @type {string} */ id) => (await get(`/cosmwasm/wasm/v1/code/${id}`)).code_info,
    smart: async (/** @type {string} */ addr, /** @type {unknown} */ q) => (await get(`/cosmwasm/wasm/v1/contract/${addr}/smart/${Buffer.from(JSON.stringify(q)).toString('base64')}`)).data,
    balance: async (/** @type {string} */ addr, /** @type {string} */ denom) => (await get(`/cosmos/bank/v1beta1/balances/${addr}/by_denom?denom=${encodeURIComponent(denom)}`)).balance?.amount ?? '0',
  };
}

/** @param {string[]} argv */
function options(argv) {
  /** @type {Record<string, string>} */
  const o = {};
  for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a.startsWith('--')) o[a.slice(2)] = argv[i + 1]?.startsWith('--') || i + 1 >= argv.length ? 'yes' : argv[++i]; }
  return o;
}
/** @param {string} text @returns {never} */
const fail = (text) => { console.error(text); process.exit(2); };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command] = process.argv.slice(2);
  const o = options(process.argv.slice(3));
  if (command === 'plan') {
    for (const need of ['creator', 'chain-id', 'codes', 'grab', 'take', 'give']) if (!o[need]) fail(`plan needs --${need}. See the top of this file.`);
    const fee = o['creation-fee'] ? /^(\d+)([a-z][a-z0-9/]*)$/.exec(o['creation-fee']) : null;
    if (o['creation-fee'] && !fee) fail('--creation-fee is an amount and a denom, such as 1000000untrn (the token factory\'s denom_creation_fee).');
    let plan;
    try {
      plan = genesisPlan({
        creator: o.creator, chainId: o['chain-id'], codes: JSON.parse(readFileSync(o.codes, 'utf8')), grab: o.grab, take: o.take, give: o.give,
        initial: o.initial ? o.initial.split(',') : undefined, registrar: o.registrar || null, dailyCap: o['daily-cap'] ? Number(o['daily-cap']) : undefined,
        symbol: o.symbol, uri: o.uri, rehearsal: o.rehearsal === 'yes', foundingUntil: o['founding-until'] ? Number(o['founding-until']) : null,
        creationFee: fee ? { denom: fee[2], amount: fee[1] } : null,
      });
    } catch (e) { fail(/** @type {Error} */ (e).message); }
    const gas = Number(o.gas || 8_000_000), price = Number(o['gas-price'] || 0.01), denom = o['fee-denom'] || 'untrn';
    const out = o.out || 'dao-deploy';
    mkdirSync(out, { recursive: true, mode: 0o700 });
    writeFileSync(path.join(out, 'addresses.json'), `${JSON.stringify(plan.addresses, null, 2)}\n`);
    writeFileSync(path.join(out, 'genesis-tx.json'), `${JSON.stringify(unsignedTx(plan.messages, { gas, fee: String(Math.ceil(gas * price)), denom }), null, 2)}\n`, { mode: 0o600 });
    console.log('The DAO will be at:');
    for (const name of CONTRACTS) console.log(`  ${name.padEnd(14)} ${/** @type {Record<string, unknown>} */ (/** @type {unknown} */ (plan.addresses))[name]}`);
    console.log(`  coin           ${plan.addresses.denom}${plan.addresses.rehearsal ? '   (REHEARSAL: a Charter day lasts a minute)' : ''}`);
    console.log(`\nSign and send it with the Founder's key (one transaction makes all five, or none):`);
    console.log(`  neutrond tx sign ${out}/genesis-tx.json --from founder --chain-id ${plan.chainId} --node <rpc> > ${out}/signed.json`);
    console.log(`  neutrond tx broadcast ${out}/signed.json --node <rpc>`);
    console.log(`Then: node scripts/dao-deploy.mjs check --rest <rest> --addresses ${out}/addresses.json`);
  } else if (command === 'check') {
    if (!o.rest || !/^https:\/\//.test(o.rest) || !o.addresses) fail('check needs --rest https://… and --addresses dao-deploy/addresses.json');
    const wrong = await checkDao(restClient(o.rest), JSON.parse(readFileSync(o.addresses, 'utf8')));
    if (wrong.length) { for (const w of wrong) console.log(`✗ ${w}`); process.exit(1); }
    console.log('✓ All as the Charter wants: five contracts, the timelock their admin, the coin split 51/49.');
  } else {
    fail('node scripts/dao-deploy.mjs plan|check … (see the top of this file)');
  }
}
