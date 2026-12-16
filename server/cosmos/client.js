// Talks to a Cosmos chain through its public REST API (the "LCD", e.g. https://…-api.…:443): accounts, gas estimates,
// broadcasting, transaction lookups and CosmWasm contract queries. Works with any Cosmos SDK chain, testnet or mainnet.
import { setTimeout as sleep } from 'node:timers/promises';
import { publicKeyOf, signCosmos } from './keys.js';
import { addressFromPublicKey } from '../dao.js';
import { authInfo, signDoc, txBody, txHash, txRaw } from './tx.js';

// What the chain's REST API answers, as far as this client reads it.
/** @typedef {{ account_number?: string, sequence?: string }} BaseAccount */
/** @typedef {BaseAccount & { base_account?: BaseAccount, base_vesting_account?: { base_account?: BaseAccount } }} RestAccount */
/** @typedef {{ txhash: string, height: string, code?: number, raw_log?: string }} TxResponse */
/** @typedef {import('./tx.js').Msg} Msg */

/** @param {{ restUrl: string, chainId: string, fetch?: typeof globalThis.fetch, timeoutMs?: number }} options */
export function createChainClient({ restUrl, chainId, fetch = globalThis.fetch, timeoutMs = 15_000 }) {
  const base = String(restUrl).replace(/\/+$/, '');
  // The parsed answer: each caller says what shape it expects.
  /** @param {string} path @param {unknown} [body] @returns {Promise<unknown>} */
  async function call(path, body) {
    const res = await fetch(base + path, body === undefined ? { signal: AbortSignal.timeout(timeoutMs) }
      : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
    const json = /** @type {{ message?: string, code?: number }} */ (await res.json().catch(() => ({})));
    if (!res.ok) throw Object.assign(new Error(json.message || `The chain answered ${res.status}`), { status: res.status, code: json.code });
    return json;
  }
  return {
    chainId,
    // { accountNumber, sequence }, or null for an address the chain has never seen (it has never received tokens).
    /** @param {string} address @returns {Promise<{ accountNumber: bigint, sequence: bigint } | null>} */
    async account(address) {
      try {
        const { account } = /** @type {{ account: RestAccount }} */ (await call(`/cosmos/auth/v1beta1/accounts/${address}`));
        const a = account.base_account || (account.base_vesting_account && account.base_vesting_account.base_account) || account;
        return { accountNumber: BigInt(a.account_number || 0), sequence: BigInt(a.sequence || 0) };
      } catch (error) { const e = /** @type {{ status?: number, code?: number }} */ (error); if (e.status === 404 || e.code === 5) return null; throw error; }
    },
    /** @param {Uint8Array} bytes @returns {Promise<number>} */
    async simulate(bytes) { const r = /** @type {{ gas_info: { gas_used: string } }} */ (await call('/cosmos/tx/v1beta1/simulate', { tx_bytes: Buffer.from(bytes).toString('base64') })); return Number(r.gas_info.gas_used); },
    /** @param {Uint8Array} bytes @returns {Promise<{ txHash: string, code: number, log: string }>} */
    async broadcast(bytes) {
      const { tx_response: r } = /** @type {{ tx_response: TxResponse }} */ (await call('/cosmos/tx/v1beta1/txs', { tx_bytes: Buffer.from(bytes).toString('base64'), mode: 'BROADCAST_MODE_SYNC' }));
      return { txHash: r.txhash, code: r.code || 0, log: r.raw_log || '' };
    },
    /** @param {string} hash @returns {Promise<{ height: number, code: number, log: string } | null>} */
    async tx(hash) {
      try { const { tx_response: r } = /** @type {{ tx_response: TxResponse }} */ (await call(`/cosmos/tx/v1beta1/txs/${hash}`)); return { height: Number(r.height), code: r.code || 0, log: r.raw_log || '' }; }
      catch (error) { const e = /** @type {{ status?: number, code?: number }} */ (error); if (e.status === 404 || e.code === 5) return null; throw error; }
    },
    // Every authz permission one account gave another (any message type), as the chain lists them.
    /** @param {string} granter @param {string} grantee @returns {Promise<{ authorization: Record<string, unknown>, expiration?: string | null }[]>} */
    async grants(granter, grantee) {
      const r = /** @type {{ grants?: { authorization: Record<string, unknown>, expiration?: string | null }[] }} */ (
        await call(`/cosmos/authz/v1beta1/grants?granter=${encodeURIComponent(granter)}&grantee=${encodeURIComponent(grantee)}`));
      return r.grants || [];
    },
    // A CosmWasm contract's answer to a query: whatever JSON the contract gives back.
    /** @param {string} contract @param {unknown} query @returns {Promise<unknown>} */
    async smart(contract, query) {
      const r = /** @type {{ data: unknown }} */ (await call(`/cosmwasm/wasm/v1/contract/${contract}/smart/${encodeURIComponent(Buffer.from(JSON.stringify(query)).toString('base64'))}`));
      return r.data;
    },
  };
}

// Signs and sends for one account. Gas is estimated by simulating first, then padded; the fee is gas times gasPrice.
/** @typedef {ReturnType<typeof createChainClient>} ChainClient */
/**
 * @param {{ client: ChainClient, privateKey: Uint8Array, prefix?: string, denom: string, gasPrice: number, gasAdjustment?: number,
 *   pollMs?: number, polls?: number }} options
 */
export function createSigner({ client, privateKey, prefix = 'cosmos', denom, gasPrice, gasAdjustment = 1.4, pollMs = 3000, polls = 20 }) {
  const publicKey = publicKeyOf(privateKey);
  const address = addressFromPublicKey(publicKey, prefix);
  /** @param {Msg[]} messages @param {string} [memo] @returns {Promise<{ txHash: string, height: number | null }>} */
  async function send(messages, memo = '') {
    const account = await client.account(address);
    if (!account) throw new Error(`The operator account ${address} has no tokens yet. Send it a little ${denom} for fees.`);
    const bodyBytes = txBody({ messages, memo });
    const draft = authInfo({ publicKey, sequence: account.sequence, fee: { amount: [], gasLimit: 0 } });
    const gasUsed = await client.simulate(txRaw({ bodyBytes, authInfoBytes: draft, signatures: [Buffer.alloc(0)] }));
    const gasLimit = Math.ceil(gasUsed * gasAdjustment);
    const authInfoBytes = authInfo({ publicKey, sequence: account.sequence, fee: { amount: [{ denom, amount: String(Math.ceil(gasLimit * gasPrice)) }], gasLimit } });
    const signature = signCosmos(privateKey, signDoc({ bodyBytes, authInfoBytes, chainId: client.chainId, accountNumber: account.accountNumber }));
    const bytes = txRaw({ bodyBytes, authInfoBytes, signatures: [signature] });
    const sent = await client.broadcast(bytes);
    if (sent.code) throw new Error(`The chain refused the transaction (code ${sent.code}): ${sent.log}`);
    const hash = sent.txHash || txHash(bytes);
    for (let i = 0; i < polls; i++) { // wait until it is in a block
      await sleep(pollMs);
      const found = await client.tx(hash).catch(() => null);
      if (found) { if (found.code) throw new Error(`The transaction failed in block ${found.height} (code ${found.code}): ${found.log}`); return { txHash: hash, height: found.height }; }
    }
    return { txHash: hash, height: null }; // accepted, not yet seen in a block
  }
  return { address, publicKey, send };
}
/** @typedef {ReturnType<typeof createSigner>} Signer */
