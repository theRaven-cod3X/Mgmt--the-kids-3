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
//   node scripts/dao-deploy.mjs verify-plan <same independently reviewed inputs> --out <existing plan> --wasm-dir <build>
//       [--network-review <two-observer report>]
//     Read-only, offline. Compare both exact files and all five named Wasm artifacts before any signing.
//
//   node scripts/dao-deploy.mjs check --rest https://<a Neutron REST address> --addresses dao-deploy/addresses.json
//     Initial-state checks only. The operator must independently verify the endpoint and approved inputs.
//
// The five addresses are known before anything is sent: each contract is made with MsgInstantiateContract2, whose
// address depends only on the code's checksum, the creator and a salt (wasmd's BuildContractAddressPredictable). So
// every contract can name the others, and the timelock, from its first block, as its own wasm admin.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { addressBytes, convertBits, encode } from '../public/bech32.js';
import { isDeepStrictEqual } from 'node:util';
import { checkInitialState, restClient, endpoint } from './dao-state.mjs';
import { readNetworkReport, reviewPlanNetwork } from './dao-network-review.mjs';
import { CONTRACTS, TRIAL_CHAIN, feeFor } from './dao-trial.mjs';
export { restClient, CONTRACTS, TRIAL_CHAIN, feeFor };
import { genesisPools } from '../public/economy.js';

const SALT_VERSION = 'v1';
/** The contracts still make the coin with this symbol (contracts/dao-common/src/msg.rs). The plan's name is DUKT
 * (COIN in public/economy.js); the two change together with the split, in the contracts step. */
const CONTRACT_SYMBOL = 'DKT';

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
 *   denom: string, founder: string, rehearsal: boolean, checksums: Record<string, string>, chainId: string,
 *   codeIds: Record<string, string>, beneficiaries: {grab: string, take: string, give: string},
 *   initial: string[], registrar: string | null, dailyCap: number, foundingUntil: number, symbol: string,
 *   genesis: { treasury: string, locked: string } }} Addresses
 */

/**
 * The five contracts' addresses and instantiate messages.
 * @param {PlanOptions} o
 */
export function genesisPlan(o) {
  if (o.chainId !== TRIAL_CHAIN) throw Error('This review is limited to the approved Neutron trial network.');
  const creator = addressBytes(o.creator);
  if (!creator || creator.prefix !== 'neutron') throw Error('--creator needs a Neutron account.');
  const prefix = creator.prefix;
  const roles = [o.creator, o.grab, o.take, o.give];
  if (o.registrar != null) roles.push(o.registrar);
  if (!roles.every(a => addressBytes(a)?.prefix === prefix)) throw Error('Every role requires an account on the same chain.');
  if (new Set(roles).size !== roles.length) throw Error('Use different accounts for the creator, pools and registrar.');
  const initial = o.initial === undefined ? [o.creator] : o.initial;
  if (!Array.isArray(initial) || !initial.length || !initial.every(m => addressBytes(m)?.prefix === prefix) ||
      new Set(initial).size !== initial.length || initial.some(a => roles.slice(1).includes(a))) {
    throw Error('Use distinct initial Neutron voters, separate from vesting and registrar accounts.');
  }
  if (o.dailyCap !== undefined && (!Number.isSafeInteger(o.dailyCap) || o.dailyCap < 1 || o.dailyCap > 0xffffffff)) throw Error('Invalid registrar limit.');
  if (o.rehearsal !== undefined && typeof o.rehearsal !== 'boolean') throw Error('Invalid rehearsal mode.');
  if (!o.rehearsal && o.foundingUntil != null) throw Error('--founding-until is for rehearsals only.');
  if (o.foundingUntil != null && (!Number.isSafeInteger(o.foundingUntil) || o.foundingUntil <= 0)) throw Error('Invalid handover time.');
  if (o.symbol !== undefined && (typeof o.symbol !== 'string' || !/^[A-Z]{2,8}$/.test(o.symbol))) throw Error('Invalid token symbol.');
  if (o.uri !== undefined && (typeof o.uri !== 'string' || Buffer.byteLength(o.uri) > 300 || !endpoint(o.uri))) throw Error('Invalid metadata URI.');
  if (o.creationFee != null && (o.creationFee.denom !== 'untrn' || typeof o.creationFee.amount !== 'string' ||
      !/^[1-9]\d{0,38}$/.test(o.creationFee.amount) || BigInt(o.creationFee.amount) >= (1n << 128n))) throw Error('Invalid creation fee.');
  if (!o.codes || Object.keys(o.codes).length !== CONTRACTS.length) throw Error('Provide exactly five code entries.');
  /** @type {Record<string, string>} */
  const at = {};
  const ids = new Set(), hashes = new Set();
  for (const name of CONTRACTS) {
    const code = o.codes[name];
    if (!code || !Number.isSafeInteger(code.code_id) || code.code_id < 1 || ids.has(code.code_id)) throw Error('Expected five different positive code IDs.');
    if (typeof code.checksum !== 'string' || hashes.has(code.checksum)) throw Error('Expected five different code checksums.');
    ids.add(code.code_id);
    hashes.add(code.checksum);
    at[name] = predictAddress(code.checksum, creator.bytes, saltOf(name), prefix);
  }
  const rehearsal = !!o.rehearsal;
  /** @type {Record<string, unknown>} */
  const msgs = {
    dao_timelock: { assembly: at.dao_assembly, members: at.dao_members, token: at.dukat_token, vesting: at.dukat_vesting, rules: null, rehearsal },
    dao_members: { timelock: at.dao_timelock, founder: o.creator, initial: [...initial], registrar: o.registrar || null, daily_cap: o.dailyCap ?? 50, maturity_days: null, rehearsal },
    dao_assembly: { members: at.dao_members, timelock: at.dao_timelock, founder: o.creator, rules: null, founding_until: o.foundingUntil ?? null, rehearsal },
    dukat_vesting: { token: at.dukat_token, grab: o.grab, take: o.take, give: o.give, start: null, end: null, rehearsal },
    dukat_token: { timelock: at.dao_timelock, vesting: at.dukat_vesting, symbol: o.symbol ?? CONTRACT_SYMBOL, uri: o.uri || null, inflation: null, rehearsal },
  };
  const labels = { dao_timelock: 'timelock', dao_members: 'members', dao_assembly: 'assembly', dukat_vesting: 'founder vesting', dukat_token: 'dukat (DKT)' };
  const messages = CONTRACTS.map((name) => ({
    '@type': '/cosmwasm.wasm.v1.MsgInstantiateContract2',
    sender: o.creator,
    admin: at.dao_timelock,
    code_id: String(o.codes[name].code_id),
    label: `Game of Life DAO: ${/** @type {Record<string, string>} */ (labels)[name]}`,
    msg: msgs[name],
    funds: name === 'dukat_token' && o.creationFee ? [{ amount: o.creationFee.amount, denom: o.creationFee.denom }] : [],
    salt: Buffer.from(saltOf(name)).toString('base64'),
    fix_msg: false,
  }));
  const pools = genesisPools();
  return {
    chainId: o.chainId,
    addresses: /** @type {Addresses} */ (/** @type {unknown} */ ({ ...at, denom: `factory/${at.dukat_token}/udukat`, founder: o.creator, rehearsal,
      chainId: o.chainId, codeIds: Object.fromEntries(CONTRACTS.map(n => [n, String(o.codes[n].code_id)])),
      beneficiaries: { grab: o.grab, take: o.take, give: o.give }, initial: [...initial], registrar: o.registrar ?? null,
      dailyCap: o.dailyCap ?? 50, foundingUntil: o.foundingUntil ?? 1_903_305_600, symbol: o.symbol ?? CONTRACT_SYMBOL,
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

/** Rebuild the public plan before letting any saved field reach a network request.
 * @param {Addresses} a */
function matchesPlan(a) {
  const codes = Object.fromEntries(CONTRACTS.map(k => [k, { code_id: Number(a.codeIds[k]), checksum: a.checksums[k] }]));
  const plan = genesisPlan({ codes, creator: a.founder, chainId: a.chainId, grab: a.beneficiaries.grab,
    take: a.beneficiaries.take, give: a.beneficiaries.give, initial: a.initial, registrar: a.registrar,
    dailyCap: a.dailyCap, foundingUntil: a.rehearsal ? a.foundingUntil : null, rehearsal: a.rehearsal, symbol: a.symbol });
  return isDeepStrictEqual(plan.addresses, a);
}

/** @param {import('./dao-state.mjs').Reader} client @param {Addresses} a @returns {Promise<string[]>} */
export async function checkDao(client, a) {
  try {
    if (!matchesPlan(a)) return ['Saved plan disagrees with the five-contract genesis. Rebuild and compare it offline.'];
  } catch { return ['Invalid or obsolete plan. Rebuild it with the reviewed testnet tool.']; }
  try {
    const header = await client.network();
    if (header.chainId !== TRIAL_CHAIN || !Number.isSafeInteger(header.at) || !/^[1-9]\d{0,19}$/.test(header.height)) return ['The network does not match the reviewed trial chain.'];
    const wrong = [];
    for (const name of CONTRACTS) {
      const info = await client.contract(a[name]);
      if (info.admin !== a.dao_timelock) wrong.push(name + ': its wasm admin is not the timelock.');
      if (info.creator !== a.founder) wrong.push(name + ': unexpected creator.');
      if (info.code_id !== a.codeIds[name]) { wrong.push(name + ': unexpected code ID.'); continue; }
      const hash = (await client.code(a.codeIds[name])).data_hash;
      const expected = a.checksums[name];
      if (typeof hash !== 'string' || (hash.toLowerCase() !== expected && hash !== Buffer.from(expected, 'hex').toString('base64'))) {
        wrong.push(name + ': unexpected checksum.');
      }
    }
    return wrong.length ? wrong : await checkInitialState(client, a, header.at);
  } catch {
    return ['Incomplete network or contract response. No initial state verified.'];
  }
}

/** @param {string[]} argv @param {string[]} allowed */
function options(argv, allowed) {
  /** @type {Record<string, string>} */
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i].slice(2);
    if (!argv[i].startsWith('--') || !allowed.includes(key) || Object.hasOwn(o, key)) throw Error();
    if (key === 'rehearsal') o[key] = 'yes';
    else {
      const value = argv[++i];
      if (!value || value.startsWith('--')) throw Error();
      o[key] = value;
    }
  }
  return o;
}

/** Only regular files are evidence. Do not read a pipe or device as a plan or build.
 * @param {string} file */
function readEvidence(file) {
  if (!statSync(file).isFile()) throw Error();
  return readFileSync(file);
}

/** genesisPlan already validates the five names, roles, IDs and checksum values.
 * No valid code entry contains spaces in a string. Comparing its compact JSON
 * catches duplicate keys or rounded numbers that JSON.parse would otherwise hide.
 * @param {string} source @param {Record<string, Code>} codes
 * @param {{file:string, bytes:Buffer}[]} files @param {string} [wasmDir] */
function verifyPlan(source, codes, files, wasmDir) {
  if (source.replace(/[ \t\r\n]/g, '') !== JSON.stringify(codes) ||
      CONTRACTS.some(name => Object.keys(codes[name]).length !== 2)) throw Error();
  const issues = [];
  if (wasmDir) {
    for (const name of CONTRACTS) {
      const bytes = readEvidence(path.join(wasmDir, name + '.wasm'));
      if (sha256(bytes).toString('hex') !== codes[name].checksum) issues.push(name + ': Wasm checksum differs.');
    }
  }
  for (const { file, bytes } of files) {
    if (!readEvidence(file).equals(bytes)) issues.push(path.basename(file) + ' differs from the reviewed inputs.');
  }
  return issues;
}

async function run() {
  const [command, ...argv] = process.argv.slice(2);
  const verify = command === 'verify-plan';
  if (command === 'plan' || verify) {
    const o = options(argv, ['creator', 'chain-id', 'codes', 'grab', 'take', 'give', 'initial', 'registrar', 'daily-cap',
      'symbol', 'uri', 'rehearsal', 'founding-until', 'creation-fee', 'fee-denom', 'gas', 'gas-price', 'out',
      ...(verify ? ['wasm-dir', 'network-review'] : [])]);
    if (verify && (!o.out || !o['wasm-dir'])) throw Error();
    const fee = o['creation-fee'] ? /^([1-9]\d{0,38})(untrn)$/.exec(o['creation-fee']) : null;
    if (o['creation-fee'] && !fee) throw Error();
    for (const option of ['daily-cap', 'founding-until']) if (o[option] && !/^[1-9]\d*$/.test(o[option])) throw Error();
    const source = verify ? readEvidence(o.codes).toString('utf8') : readFileSync(o.codes, 'utf8');
    /** @type {Record<string, Code>} */
    const codes = JSON.parse(source);
    const plan = genesisPlan({
      creator: o.creator, chainId: o['chain-id'], codes, grab: o.grab, take: o.take, give: o.give,
      initial: o.initial?.split(','), registrar: o.registrar ?? null, dailyCap: o['daily-cap'] ? Number(o['daily-cap']) : undefined,
      symbol: o.symbol, uri: o.uri, rehearsal: o.rehearsal === 'yes', foundingUntil: o['founding-until'] ? Number(o['founding-until']) : null,
      creationFee: fee ? { denom: fee[2], amount: fee[1] } : null,
    });
    const gas = o.gas ?? '8000000', denom = o['fee-denom'] ?? 'untrn';
    if (denom !== 'untrn') throw Error();
    const price = o['gas-price'] ?? '0.01';
    const tx = unsignedTx(plan.messages, { gas: Number(gas), fee: feeFor(gas, price), denom });
    const out = o.out ?? 'dao-deploy';
    const files = Object.entries({ 'addresses.json': plan.addresses, 'genesis-tx.json': tx }).map(([name, value]) => ({
      file: path.join(out, name), bytes: Buffer.from(JSON.stringify(value, null, 2) + '\n'),
    }));
    if (verify) {
      // When binding network evidence, one bounded build read serves both checks.
      const issues = verifyPlan(source, codes, files, o['network-review'] ? undefined : o['wasm-dir']);
      if (o['network-review']) {
        const fees = { denomination: denom, gas, price, creation: fee?.[1] ?? '0' };
        const networkIssues = reviewPlanNetwork(readNetworkReport(o['network-review']),
          { checksums: plan.addresses.checksums, fees }, new Date(), o['wasm-dir']);
        issues.push(...networkIssues.map(issue => 'Network review: ' + issue + '.'));
      }
      if (issues.length) {
        for (const issue of issues) console.error(issue);
        process.exitCode = 1;
      } else {
        console.log('Offline match for five Wasm checksums and both unsigned files. No signing, network check or approval.');
        if (o['network-review']) console.log('The two recorded observations also agree with the exact builds and fee terms.');
      }
      return;
    }
    mkdirSync(out, { mode: 0o700 });
    for (const { file, bytes } of files) writeFileSync(file, bytes, { flag: 'wx', mode: 0o600 });
    console.log('Prepared a private unsigned testnet plan. Check the five contracts, network and beneficiaries independently.');
    console.log(plan.addresses.rehearsal ? 'Rehearsal clock, 60 seconds per day.' : 'Standard clock, 86400 seconds per day.');
    return;
  }
  if (command === 'check') {
    const o = options(argv, ['rest', 'addresses']);
    const wrong = await checkDao(restClient(o.rest), JSON.parse(readFileSync(o.addresses, 'utf8')));
    if (wrong.length) {
      for (const finding of wrong) console.error(finding);
      process.exitCode = 1;
    } else console.log('Initial testnet checks passed at one height. Independent verification and release approval remain separate.');
    return;
  }
  throw Error();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { await run(); }
  catch {
    console.error('Incomplete DAO review. Check plan, verify-plan or check inputs against docs/NEUTRON.md.');
    process.exitCode = 2;
  }
}
