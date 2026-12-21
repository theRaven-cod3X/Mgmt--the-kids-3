// The one thing the air-gapped machine cannot know: an account's number and its next sequence on the chain. Run this
// on the ONLINE computer; it asks the chain's REST address for public data only and writes account.json, which you
// carry to the offline machine for tools/offline/neutron-sign.sh. No key, word or signature is read or sent.
//
//   node scripts/neutron-account.mjs --rest https://<the testnet's REST address> --address neutron1… --chain-id pion-1 --out account.json
//
// It checks that the REST address really serves --chain-id (so a transaction is never signed for the wrong chain).
import { parseArgs } from 'node:util';
import { existsSync, writeFileSync } from 'node:fs';
import { addressBytes } from '../public/bech32.js';

/** @param {unknown} data @returns {{ account_number: string, sequence: string } | null} */
export function accountOf(data) {
  // account_info (SDK 0.47+) answers { info: {…} }; accounts/{address} answers { account: {…} }, where a vesting
  // account nests its base_account (sometimes twice).
  /** @param {unknown} a @returns {Record<string, unknown> | null} */
  const base = (a) => {
    if (!a || typeof a !== 'object') return null;
    const o = /** @type {Record<string, unknown>} */ (a);
    if (o.account_number !== undefined) return o;
    return base(o.base_account ?? o.base_vesting_account);
  };
  const d = /** @type {Record<string, unknown>} */ (data ?? {});
  const a = base(d.info) ?? base(d.account);
  if (!a) return null;
  const number = String(a.account_number ?? ''), sequence = String(a.sequence ?? '0');
  return /^\d+$/.test(number) && /^\d+$/.test(sequence) ? { account_number: number, sequence } : null;
}

/** @param {string} chainId @param {string} address @param {{ account_number: string, sequence: string }} account */
export const accountFile = (chainId, address, account) => ({ chain_id: chainId, address, ...account });

async function main() {
  const { values: o } = parseArgs({ options: {
    rest: { type: 'string' }, address: { type: 'string' }, 'chain-id': { type: 'string' }, out: { type: 'string', default: 'account.json' },
    force: { type: 'boolean', default: false }, help: { type: 'boolean', default: false },
  } });
  if (o.help || !o.rest || !o.address || !o['chain-id']) {
    console.log('node scripts/neutron-account.mjs --rest https://… --address neutron1… --chain-id pion-1 [--out account.json] [--force]');
    process.exit(o.help ? 0 : 2);
  }
  const rest = o.rest.replace(/\/+$/, '');
  if (!/^https:\/\/[^\s/]+/.test(rest)) throw new Error('--rest must be an https:// address.');
  const parsed = addressBytes(o.address);
  if (!parsed || parsed.prefix !== 'neutron') throw new Error('--address must be a valid neutron1… address.');
  const chainId = o['chain-id'];
  if (!/^[a-z0-9-]{1,48}$/.test(chainId)) throw new Error('--chain-id looks wrong (for example pion-1).');
  if (existsSync(o.out) && !o.force) throw new Error(`${o.out} exists; add --force to replace it.`);

  /** @param {string} p */
  const get = async (p) => {
    const r = await fetch(rest + p, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
    return { status: r.status, body: r.ok ? await r.json() : null };
  };
  const info = await get('/cosmos/base/tendermint/v1beta1/node_info');
  const node = /** @type {{ default_node_info?: { network?: unknown } } | null} */ (info.body);
  const network = node?.default_node_info?.network;
  if (network !== chainId) throw new Error(`The REST address serves chain "${network ?? 'unknown'}", not ${chainId}. Nothing written.`);
  let res = await get(`/cosmos/auth/v1beta1/account_info/${o.address}`);
  let account = accountOf(res.body);
  if (!account) { res = await get(`/cosmos/auth/v1beta1/accounts/${o.address}`); account = accountOf(res.body); }
  if (!account) throw new Error(`The chain does not know ${o.address} yet (HTTP ${res.status}). Send it coins from the faucet first: an account exists once it has received something.`);
  writeFileSync(o.out, JSON.stringify(accountFile(chainId, o.address, account), null, 2) + '\n');
  console.log(`${o.out}: ${o.address} on ${chainId}, account ${account.account_number}, next sequence ${account.sequence}.`);
  if (chainId === 'neutron-1') console.log('NOTE: neutron-1 is Neutron\'s mainnet.');
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
