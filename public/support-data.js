// Support pages have no player, session, analytics, wallet connection or billing client.
import { API_URL, WALLETS_SHA256 } from './config.js';
import { giftsCounted, monthlyCosts } from './support-costs.js';

const chains = /** @type {Record<string, string>} */ ({
  cosmos: 'Cosmos', ethereum: 'Ethereum', bnb: 'BNB Chain', solana: 'Solana', bitcoin: 'Bitcoin', tron: 'Tron',
});

/** @param {unknown} value @returns {value is Record<string,unknown>} */
const object = value => !!value && typeof value === 'object' && !Array.isArray(value);

/** Only the server can check the original file bytes and proofs of control.
 * Refuse a stale client, a different release's pin or an unapproved vault.
 * @param {unknown} data @param {unknown} pin */
export function fundraiserRows(data, pin) {
  /** @type {{chain:string, address:string}[]} */
  const rows = [];
  if (typeof pin !== 'string' || !/^[a-f\d]{64}$/i.test(pin) || !object(data) || data.sha256 !== pin.toLowerCase() ||
      data.format !== 'violent-night-wallets/v1' || !Array.isArray(data.wallets) || data.wallets.length > 200) return rows;
  for (const w of data.wallets) {
    if (!object(w) || w.vault !== 'founder' || w.role !== 'fundraiser' || typeof w.chain !== 'string' ||
        !Object.hasOwn(chains, w.chain) || typeof w.address !== 'string' || !/^[A-Za-z0-9]{20,128}$/.test(w.address)) continue;
    rows.push({ chain: chains[w.chain], address: w.address });
  }
  return rows;
}

/** @param {'/dao/wallets' | '/pip/love-pool' | '/pip/openbank'} path @param {AbortSignal} signal @param {boolean} [reveal] @returns {Promise<unknown>} */
async function read(path, signal, reveal) {
  const post = path === '/pip/openbank' ? { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ adult: true, reveal: reveal === true }) } : {};
  const request = new AbortController();
  const cancel = () => request.abort();
  if (signal.aborted) throw new Error('Closed.');
  signal.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(cancel, 8000);
  try {
    const response = await fetch(API_URL + path, { ...post, signal: request.signal, cache: 'no-store',
      credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
    if (!response.ok) throw new Error('No public details.');
    return await response.json();
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}

/** @param {AbortSignal} signal */
export async function fundraiserWallets(signal) {
  if (!WALLETS_SHA256) return [];
  return fundraiserRows(await read('/dao/wallets', signal), WALLETS_SHA256);
}

/** @param {AbortSignal} signal @param {boolean} [reveal] */
export async function bankTransfer(signal, reveal = false) {
  const data = await read('/pip/openbank', signal, reveal);
  if (!object(data) || data.available !== true) return null;
  if (!reveal) return { available: true };
  if (typeof data.recipient !== 'string' || !data.recipient || data.recipient.length > 70 ||
      typeof data.account !== 'string' || !/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(data.account)) return null;
  return { available: true, recipient: data.recipient, account: data.account };
}

/** @param {AbortSignal} signal */
export async function poolStatus(signal) {
  const data = await read('/pip/love-pool', signal);
  if (!object(data)) return null;
  const { month, state, quarter, voiceUsd, maxVoiceUsd, maxTotalUsd, costs, gifts } = data;
  if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
      typeof state !== 'string' || !['open', 'day', 'month', 'offline'].includes(state) ||
      (quarter !== null && typeof quarter !== 'number') ||
      !(state === 'offline' ? quarter === null : typeof quarter === 'number' && Number.isInteger(quarter) &&
        quarter <= 4 && (state === 'month' ? quarter === 0 : quarter > 0)) ||
      typeof voiceUsd !== 'number' || !Number.isFinite(voiceUsd) || voiceUsd < 0 ||
      maxVoiceUsd !== 20 || voiceUsd > maxVoiceUsd || maxTotalUsd !== 40 || !object(costs)) return null;
  try {
    const { lastVerified: date, monthlyEurCents: monthly } = monthlyCosts(costs);
    // An older server sends no gifts: show them as not counted yet.
    const given = gifts === undefined ? giftsCounted({ month: null, eurCents: null }) : giftsCounted(gifts);
    return { month, state, quarter, voiceUsd, maxTotalUsd, date, monthly, gifts: given };
  } catch {
    return null;
  }
}
