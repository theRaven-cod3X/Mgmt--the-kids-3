// Read-only proof of an adult's free testnet grant. The caller must first verify
// the wallet by ADR-036. The operator chooses and trusts the LCD, never the browser.
import { isDeepStrictEqual } from 'node:util';
import { addressBytes, convertBits, decode, withPrefix } from '../public/bech32.js';

const chainId = 'pion-1';
const limit = 10;

/** @typedef {Record<string, string | undefined>} Settings */
/** @param {Settings} env */
export function pipGrantPlan({ PIP_GRANT_FAUCET: faucet, PIP_GRANT_CONTRACT: contract }) {
  const account = addressBytes(faucet);
  const parsed = decode(contract);
  const bytes = parsed && convertBits(parsed.words, 5, 8, false);
  // MsgInstantiateContract2 addresses in docs/NEUTRON.md are 32 bytes. Wallets are 20.
  if (!faucet || account?.prefix !== 'neutron' || !account.bytes.some(Boolean) ||
      !contract || contract !== contract.toLowerCase() || parsed?.hrp !== 'neutron' ||
      bytes?.length !== 32 || !bytes.some(Boolean)) {
    throw new Error('Set PIP_GRANT_FAUCET and PIP_GRANT_CONTRACT to a Neutron test account and token contract.');
  }
  // The offline planner and the verifier must agree on every field.
  /** @param {string} wallet @param {string} day @param {Date} [today] */
  return (wallet, day, today = new Date()) => {
    const user = addressBytes(wallet);
    const recipient = withPrefix(wallet, 'neutron');
    if (!user || !['cosmos', 'neutron'].includes(user.prefix) || !user.bytes.some(Boolean) ||
        !recipient || recipient === faucet || day !== today.toISOString().slice(0, 10)) return null;
    return {
      memo: 'pip-grant/v1/' + day,
      message: { '@type': '/cosmos.bank.v1beta1.MsgSend', from_address: faucet, to_address: recipient,
        amount: [{ amount: '1000000', denom: `factory/${contract}/udukat` }] },
    };
  };
}

/** @typedef {NonNullable<ReturnType<ReturnType<typeof pipGrantPlan>>>} Grant */
/** @typedef {{header: {chain_id: string, height: string, time: string}}} Block */
/** @typedef {{body: {messages: unknown[], memo: string, extension_options?: unknown[], non_critical_extension_options?: unknown[]},
 *   auth_info: {fee: {payer: string, granter: string, amount: {amount: string, denom: string}[]}, tip?: unknown}}} Tx */
/** @typedef {{height: string, txhash: string, code: number, timestamp: string, tx: Tx & {'@type': string},
 *   events: {type: string, attributes: {key: string, value: string}[]}[]}} Receipt */

/** @param {string} timestamp */
function blockTime(timestamp) {
  if (typeof timestamp !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(timestamp)) return NaN;
  const time = Date.parse(timestamp);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 19) === timestamp.slice(0, 19) ? time : NaN;
}

/** @param {string} height */
function positiveHeight(height) {
  const n = typeof height === 'string' && /^[1-9]\d{0,18}$/.test(height) ? BigInt(height) : 0n;
  return n <= 9223372036854775807n ? n : 0n; // CometBFT heights are signed int64.
}

// Validate the whole index response before using it. A broken or mismatched
// row does not establish that the account has no grant.
/** @param {Receipt} receipt @param {Tx} tx */
function checkedRow(receipt, tx) {
  const height = positiveHeight(receipt.height), time = blockTime(receipt.timestamp);
  const embedded = receipt.tx;
  const { body, auth_info: auth } = tx;
  if (!height || !Number.isFinite(time) || !Number.isInteger(receipt.code) || receipt.code < 0 || receipt.code > 0xffffffff ||
      typeof receipt.txhash !== 'string' || !/^[a-fA-F0-9]{64}$/.test(receipt.txhash) ||
      embedded['@type'] !== '/cosmos.tx.v1beta1.Tx' || !isDeepStrictEqual(embedded.body, body) ||
      !isDeepStrictEqual(embedded.auth_info, auth) || typeof body.memo !== 'string' || !Array.isArray(body.messages) ||
      typeof auth.fee.payer !== 'string' || typeof auth.fee.granter !== 'string' || !Array.isArray(auth.fee.amount) ||
      !Array.isArray(receipt.events) || !receipt.events.every(event => typeof event.type === 'string' &&
        (event.type !== 'transfer' || (Array.isArray(event.attributes) &&
          event.attributes.every(a => typeof a.key === 'string' && typeof a.value === 'string'))))) {
    throw new Error('Invalid LCD transaction index');
  }
  return { receipt, tx, height, time };
}

/** @param {Receipt} receipt @param {Tx} tx @param {Grant} grant */
function exactTransfer(receipt, { body, auth_info: auth }, { memo, message }) {
  // No batches, contract calls, tips or fees on another wallet.
  if (body.memo !== memo || !isDeepStrictEqual(body.messages, [message]) ||
      !isDeepStrictEqual(body.extension_options ?? [], []) || !isDeepStrictEqual(body.non_critical_extension_options ?? [], [])) return false;
  const fee = auth.fee;
  if (auth.tip != null || (fee.payer !== '' && fee.payer !== message.from_address) || fee.granter !== '' ||
      fee.amount.length > 1 ||
      !fee.amount.every(c => c.denom === 'untrn' && typeof c.amount === 'string' && /^[1-9]\d*$/.test(c.amount))) return false;

  // Fee movements can also be indexed as transfers. Accept one bank event for
  // this recipient and never count an unrelated sender or a fee as the grant.
  const coin = message.amount[0];
  let received = false, paidFee = false;
  for (const event of receipt.events) {
    if (event.type !== 'transfer') continue;
    const attrs = new Map(event.attributes.map(a => [a.key, a.value]));
    if (attrs.size !== event.attributes.length || attrs.get('sender') !== message.from_address || !attrs.get('recipient')) return false;
    if (attrs.get('recipient') === message.to_address) {
      if (received || attrs.get('amount') !== coin.amount + coin.denom) return false;
      received = true;
    } else {
      if (paidFee || !fee.amount.length || attrs.get('amount') !== fee.amount[0].amount + 'untrn') return false;
      paidFee = true;
    }
  }
  return received;
}

/** @param {Settings} env @param {{fetchImpl?: typeof fetch, now?: () => Date}} [options] */
export function createPipGrant(env, { fetchImpl = fetch, now = () => new Date() } = {}) {
  const rest = env.PIP_GRANT_REST_URL;
  if (!rest && !env.PIP_GRANT_FAUCET && !env.PIP_GRANT_CONTRACT) return null;
  // A single, operator-approved HTTPS DNS origin. No userinfo, IP literals,
  // port overrides, paths, query parameters, redirects or ambient credentials.
  if (typeof rest !== 'string' || rest.length > 262 ||
      !/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}\/?$/.test(rest) ||
      /\.(?:localhost|local|internal|lan|home|arpa)\/?$/.test(rest)) {
    throw new Error('PIP_GRANT_REST_URL must be the trusted HTTPS origin of a Neutron pion-1 LCD.');
  }
  const origin = new URL(rest).origin;
  const plan = pipGrantPlan(env);

  /** @param {string} path @param {AbortSignal} signal @returns {Promise<unknown>} */
  async function get(path, signal) {
    const res = await fetchImpl(origin + path, { method: 'GET', redirect: 'error', credentials: 'omit', cache: 'no-store', signal });
    if (res.status !== 200 || res.redirected || !res.body) {
      await res.body?.cancel();
      throw new Error('LCD unavailable');
    }
    const reader = res.body.getReader(), chunks = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 2 * 1024 * 1024) { await reader.cancel(); throw new Error('LCD result too large'); }
      chunks.push(value);
    }
    signal.throwIfAborted();
    const data = /** @type {unknown} */ (JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))));
    if (!data || typeof data !== 'object' || 'error' in data || 'code' in data) throw new Error('LCD error');
    return data;
  }

  return {
    chainId,
    /** @param {string} wallet @param {string} day @returns {Promise<string | null>}
     * @throws When the testnet cannot be checked reliably. */
    async check(wallet, day) {
      try {
        const start = now();
        const grant = plan(wallet, day, start);
        if (!grant) return null;
        const signal = AbortSignal.timeout(8000);
        const latest = /** @type {{block?: Block, sdk_block?: Block}} */ (
          await get('/cosmos/base/tendermint/v1beta1/blocks/latest', signal));
        const header = (latest.sdk_block ?? latest.block)?.header;
        if (!header || header.chain_id !== chainId || (latest.block && latest.sdk_block &&
            (latest.block.header.chain_id !== chainId || latest.block.header.height !== header.height ||
             latest.block.header.time !== header.time))) throw new Error('Invalid LCD chain');
        const height = positiveHeight(header.height);
        const time = blockTime(header.time);
        const checked = now();
        if (height < 2n || !Number.isFinite(time) || time < start.getTime() - 300000 ||
            time > checked.getTime() + 30000) throw new Error('Invalid LCD head');
        if (checked.toISOString().slice(0, 10) !== day || !header.time.startsWith(day)) return null;
        // Ask about the public address only after checking the chain. Cosmos SDK
        // v0.50+ indexes bank events using query. Require a later committed block.
        const { from_address, to_address } = grant.message;
        const params = new URLSearchParams({
          query: `transfer.sender='${from_address}' AND transfer.recipient='${to_address}' AND tx.height<${height}`,
          order_by: 'ORDER_BY_DESC', limit: String(limit),
        });
        const { txs, tx_responses: receipts } = /** @type {{txs: Tx[], tx_responses: Receipt[]}} */ (
          await get('/cosmos/tx/v1beta1/txs?' + params, signal));
        const end = now();
        if (!Array.isArray(txs) || !Array.isArray(receipts) || receipts.length !== txs.length ||
            receipts.length > limit) throw new Error('Invalid LCD transaction list');
        if (end.toISOString().slice(0, 10) !== day) return null;
        const rows = receipts.map((receipt, i) => checkedRow(receipt, txs[i]));
        for (const row of rows) {
          if (row.receipt.code === 0 && row.height < height && row.receipt.timestamp.startsWith(day) &&
              row.time <= Math.min(time, end.getTime()) && exactTransfer(row.receipt, row.tx, grant)) {
            return row.receipt.txhash.toUpperCase();
          }
        }
      } catch {
        // Fetch errors can include the queried address or URL. Never forward the cause.
        throw new Error('Grant verification unavailable.');
      }
      return null;
    },
  };
}
