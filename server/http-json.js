// JSON transport only. Each endpoint still checks the requested operation,
// the caller's eligibility and the expected fields.
/** @typedef {import('node:http').IncomingMessage} ServerRequest */
/** @typedef {import('node:http').ServerResponse} ServerReply */
/** @typedef {Record<string, unknown>} Body */

const MAX_BODY = 64_000; // bytes; a classic game is under 1,000, the biggest continued world about 22,000

/** @param {ServerReply} res @param {number} status @param {unknown} [body] */
export function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(body === undefined ? '' : JSON.stringify(body));
}

// Read through modest overflows so a 413 can reach the sender. Cut off a stream
// that keeps going without retaining any more of the request in memory.
class BodyTooLarge extends Error {}

/** @param {ServerRequest} req @returns {Promise<unknown>} */
function readBody(req) {
  return new Promise((resolve, reject) => {
    /** @type {Buffer[]} */
    const chunks = [];
    let size = 0;
    req.on('data', (/** @type {Buffer} */ chunk) => {
      size += chunk.length;
      if (size <= MAX_BODY) chunks.push(chunk);
      else if (size > 20 * MAX_BODY) { reject(new BodyTooLarge()); req.destroy(); }
    });
    req.on('end', () => {
      if (size > MAX_BODY) return reject(new BodyTooLarge());
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
      catch { reject(new Error('bad json')); }
    });
    req.on('error', reject);
  });
}

/** @param {unknown} value @returns {value is Body} */
function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** @param {ServerRequest} req @param {ServerReply} res @returns {Promise<Body | null>} */
export async function bodyOf(req, res) {
  try {
    const body = await readBody(req);
    if (isObject(body)) return body;
  } catch (error) {
    if (error instanceof BodyTooLarge) {
      send(res, 413, { error: 'That is too much for one request.' });
      return null;
    }
  }
  send(res, 400, { error: 'Could not read the request.' });
  return null;
}
