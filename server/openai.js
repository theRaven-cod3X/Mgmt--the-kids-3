// Every call the game makes to OpenAI goes through here, so every one is paid from a purse with a monthly limit
// (server/office.js): Pip's voice, or the guardian that checks kids' pictures. A call is made only after its worst
// cost was set aside; with no room left it is not made at all, and the caller hears why (OutOfMoney).
// OpenAI's moderation check is free: it is made without a purse and only counted.

/** @typedef {import('./office.js').Purse} Purse */
/** @typedef {import('./office.js').Office['purse']} PurseKeeper */
/** @typedef {{ purse: Purse, purpose: string, audience?: string | null, images?: number }} CallInfo */
/** @typedef {(path: string, body: Record<string, unknown>, ms: number, info: CallInfo) => Promise<unknown>} OpenAiCall */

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
  /** @param {string} path @param {Record<string, unknown>} body @param {number} ms */
  const post = async (path, body, ms) => {
    const response = await fetchImpl(`https://api.openai.com/v1/${path}`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms),
    });
    if (!response.ok) throw Object.assign(new Error(`OpenAI answered ${response.status}`), { answered: true });
    return response.json();
  };
  return async function call(path, body, ms, info) {
    if (path === 'moderations') {
      if (purse) purse.free(info.purse, info.purpose, String(body.model || 'omni-moderation-latest'), info.audience ?? null);
      return post(path, body, ms);
    }
    if (!purse) return post(path, body, ms);
    const maxOutput = Number(body.max_completion_tokens);
    // A call without a limit on its answer could cost anything, so it is never made.
    if (!Number.isInteger(maxOutput) || maxOutput <= 0) throw new Error('Every call to OpenAI needs max_completion_tokens');
    const { bodyBytes, images } = measure(body);
    const ticket = purse.open(info.purse, { model: String(body.model), bodyBytes, images: Math.max(images, info.images || 0), maxOutput, purpose: info.purpose, audience: info.audience ?? null });
    if (!ticket.ok) throw new OutOfMoney(ticket.why, ticket.until);
    let data;
    try { data = await post(path, body, ms); } catch (error) {
      const e = /** @type {{ answered?: boolean, name?: string }} */ (error);
      purse.close(ticket, { outcome: e.answered ? 'error' : e.name === 'TimeoutError' || e.name === 'AbortError' ? 'timeout' : 'lost' });
      throw error;
    }
    purse.close(ticket, { outcome: 'ok', usage: /** @type {{ usage?: import('./office.js').Usage }} */ (data).usage ?? null });
    return data;
  };
}
