// Every call the game makes to OpenAI goes through here, so every one is paid from a purse with a monthly limit
// (server/office.js): Pip's voice, or the guardian that checks kids' pictures. A call is made only after its worst
// cost was set aside; with no room left it is not made at all, and the caller hears why (OutOfMoney).
// OpenAI's free moderation check also observes the purse limits.

/** @typedef {import('./office.js').Purse} Purse */
/** @typedef {import('./office.js').Office['purse']} PurseKeeper */
/** @typedef {{ purse: Purse, purpose: string, audience?: string | null, images?: number }} CallInfo */
/** @typedef {(path: string, body: Record<string, unknown>, ms: number, info: CallInfo, signal?: AbortSignal) => Promise<unknown>} OpenAiCall */

// Thrown when a purse has no room for a call. until: the day it has money again (YYYY-MM-DD), or null if the model has no price.
export class OutOfMoney extends Error {
  /** @param {'month' | 'day' | 'price'} why @param {string | null} until */
  constructor(why, until) { super(`No money left for this call (${why})`); this.name = 'OutOfMoney'; this.why = why; this.until = until; }
}

/** The size of a request with its pictures left out, and how many pictures it holds. @param {unknown} body */
export function measure(body) {
  let images = 0;
  const text = JSON.stringify(body, (key, value) => {
    if (key === 'url' && typeof value === 'string' && value.startsWith('data:image/')) { images++; return ''; }
    return value;
  });
  return { bodyBytes: Buffer.byteLength(text, 'utf8'), images };
}

/**
 * @param {{ apiKey: string, fetchImpl?: typeof fetch, purse?: PurseKeeper | null }} options
 *   purse null: nothing is counted (tests only; the server always passes its office's purse)
 * @returns {OpenAiCall}
 */
export function createOpenAiCall({ apiKey, fetchImpl = fetch, purse = null }) {
  /** @param {string} path @param {Record<string, unknown>} body @param {number} ms @param {AbortSignal} [signal] */
  const post = async (path, body, ms, signal) => {
    const deadline = AbortSignal.timeout(ms);
    const response = await fetchImpl(`https://api.openai.com/v1/${path}`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` }, body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
    });
    if (!response.ok) throw Object.assign(new Error(`OpenAI answered ${response.status}`), { rejected: response.status >= 400 && response.status < 500 });
    return response.json();
  };
  return async function call(path, body, ms, info, signal) {
    // A cancelled turn must never open another ticket. Calls already sent
    // still follow the normal conservative accounting for interrupted work.
    signal?.throwIfAborted();
    if (!purse) {
      if (fetchImpl === fetch) throw new Error('OpenAI requires a purse');
      return post(path, body, ms, signal); // injected test transport
    }
    if (path === 'moderations') {
      const refused = purse.free(info.purse, info.purpose, String(body.model), info.audience ?? null);
      if (refused) throw new OutOfMoney(refused.why, refused.until);
      return post(path, body, ms, signal);
    }
    // The reservation covers one bounded chat completion. Other products and multiple answers need their own estimates.
    if (path !== 'chat/completions' || (body.n !== undefined && body.n !== 1)) throw new OutOfMoney('price', null);
    const maxOutput = body.max_completion_tokens;
    if (typeof maxOutput !== 'number' || !Number.isSafeInteger(maxOutput) || maxOutput <= 0) throw new Error('Every call to OpenAI needs max_completion_tokens');
    const { bodyBytes, images } = measure(body);
    const ticket = purse.open(info.purse, { model: String(body.model), bodyBytes, images: Math.max(images, info.images ?? 0), maxOutput, purpose: info.purpose, audience: info.audience ?? null });
    if (!ticket.ok) throw new OutOfMoney(ticket.why, ticket.until);
    let data;
    try { data = await post(path, body, ms, signal); } catch (error) {
      const e = /** @type {{ rejected?: boolean, name?: string } | null} */ (error);
      purse.close(ticket, { outcome: e?.rejected ? 'error' : e?.name === 'TimeoutError' || e?.name === 'AbortError' ? 'timeout' : 'lost' });
      throw error;
    }
    purse.close(ticket, { outcome: 'ok', usage: /** @type {{ usage?: import('./office.js').Usage } | null} */ (data)?.usage ?? null });
    return data;
  };
}
