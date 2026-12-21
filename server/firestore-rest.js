// A small Firebase Firestore client over the REST API, so the server keeps no dependencies.
// Only this server talks to Firestore: the browser never loads Google code and Firestore's rules deny every browser.
//
// The client speaks in plain objects:
//   get('players/abc', { tx })                                   → { id, data } or null
//   query({ collection, where, orderBy, startAfter, limit, tx }) → [{ id, data }]
//        where:   [['field', '==' | '<' | '<=' | '>' | '>=' | '!=', value], { or: [[...], [...]] }]
//        orderBy: [['field', 'asc' | 'desc'], ['__name__', 'asc']]
//   commit(writes, { tx })  writes: { path, set, merge, increment: { field: n }, exists } or { path, delete: true, exists }
//   begin() → tx   rollback(tx)
import { createSign } from 'node:crypto';

/** @typedef {import('./types.js').FirestoreValue} FirestoreValue */
/** @typedef {import('./types.js').DocData} DocData */
/** @typedef {import('./types.js').Condition} Condition */
/** @typedef {import('./types.js').FirestoreQuery} FirestoreQuery */
/** @typedef {import('./types.js').FirestoreWrite} FirestoreWrite */
/** @typedef {import('./types.js').ServiceAccount} ServiceAccount */
/** @template [T=DocData] @typedef {import('./types.js').FirestoreDoc<T>} FirestoreDoc */
// A value as Firestore's REST API writes it: one key that names its type.
/**
 * @typedef {{ nullValue: null } | { booleanValue: boolean } | { integerValue: string } | { doubleValue: number | string }
 *   | { stringValue: string } | { timestampValue: string } | { referenceValue: string }
 *   | { arrayValue: { values?: RestValue[] } } | { mapValue: { fields?: RestFields } }} RestValue
 */
/** @typedef {Record<string, RestValue>} RestFields */
/** @typedef {{ name: string, fields?: RestFields }} RestDoc */
/** @typedef {{ fieldFilter: { field: { fieldPath: string }, op: string, value: RestValue } } | { compositeFilter: { op: string, filters: RestFilter[] } }} RestFilter */
/**
 * @typedef {{ from: { collectionId: string }[], where?: RestFilter,
 *   orderBy?: { field: { fieldPath: string }, direction: string }[], startAt?: { values: RestValue[], before: boolean }, limit?: number }} RestQuery
 */
/**
 * @typedef {{ delete?: string, update?: { name: string, fields: RestFields }, currentDocument?: { exists: boolean },
 *   updateMask?: { fieldPaths: string[] }, updateTransforms?: { fieldPath: string, increment: { integerValue: string } | { doubleValue: number } }[] }} RestWrite
 */

const TOKEN_URI = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/datastore';

// ---------- values ----------
/** @param {unknown} v @returns {RestValue} */
export function encodeValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(encodeValue) } };
  if (typeof v === 'object') return { mapValue: { fields: encodeFields(v) } };
  throw new TypeError(`Firestore cannot store a ${typeof v}`);
}
/** @param {RestValue | undefined} v @returns {FirestoreValue} */
export function decodeValue(v) {
  if (!v || 'nullValue' in v) return null;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('referenceValue' in v) return v.referenceValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decodeValue);
  if ('mapValue' in v) return decodeFields(v.mapValue.fields);
  return null;
}
/** @type {(data?: object) => RestFields} */
export const encodeFields = (data = {}) => Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined).map(([k, v]) => [k, encodeValue(v)]));
/** @type {(fields?: RestFields) => DocData} */
export const decodeFields = (fields = {}) => Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, decodeValue(v)]));

// ---------- queries and writes ----------
/** @type {Record<string, string>} */
const OPS = { '==': 'EQUAL', '!=': 'NOT_EQUAL', '<': 'LESS_THAN', '<=': 'LESS_THAN_OR_EQUAL', '>': 'GREATER_THAN', '>=': 'GREATER_THAN_OR_EQUAL' };
/** @param {Condition} condition @returns {RestFilter} */
export function toRestFilter(condition) {
  if (condition.or) return { compositeFilter: { op: 'OR', filters: condition.or.map(toRestFilter) } };
  const [field, op, value] = condition;
  if (!OPS[op]) throw new Error(`Unknown operator ${op}`);
  return { fieldFilter: { field: { fieldPath: field }, op: OPS[op], value: encodeValue(value) } };
}
/** @param {FirestoreQuery} query @param {string} [root] @returns {RestQuery} */
export function toStructuredQuery({ collection, where = [], orderBy = [], startAfter, limit }, root) {
  /** @type {RestQuery} */
  const query = { from: [{ collectionId: collection }] };
  const filters = where.map(toRestFilter);
  if (filters.length === 1) query.where = filters[0];
  if (filters.length > 1) query.where = { compositeFilter: { op: 'AND', filters } };
  if (orderBy.length) query.orderBy = orderBy.map(([field, dir]) => ({ field: { fieldPath: field }, direction: dir === 'desc' ? 'DESCENDING' : 'ASCENDING' }));
  if (startAfter) {
    if (!startAfter.length || startAfter.length !== orderBy.length) throw new Error('Invalid Firestore cursor length.');
    // A reference identifies the boundary even when its document has since been erased.
    const values = startAfter.map((value, i) => {
      if (orderBy[i][0] !== '__name__') return encodeValue(value);
      if (!root || typeof value !== 'string' || !value || value.includes('/')) throw new Error('Invalid Firestore cursor ID.');
      return { referenceValue: `${root}/${collection}/${value}` };
    });
    query.startAt = { values, before: false };
  }
  if (limit) query.limit = limit;
  return query;
}
// set without merge replaces the whole document; with merge only the named fields change. increment adds to numbers
// atomically (a missing field counts as 0), and works with or without set. exists: false means "create, never overwrite".
/** @param {FirestoreWrite} write @param {string} root @returns {RestWrite} */
export function toRestWrite(write, root) {
  const name = `${root}/${write.path}`;
  const precondition = write.exists === undefined ? {} : { currentDocument: { exists: write.exists } };
  if (write.delete) return { delete: name, ...precondition };
  /** @type {RestWrite} */
  const out = { update: { name, fields: encodeFields(write.set || {}) }, ...precondition };
  if (write.merge) out.updateMask = { fieldPaths: Object.keys(write.set || {}) };
  if (write.increment) {
    out.updateTransforms = Object.entries(write.increment).map(([fieldPath, n]) => ({ fieldPath, increment: Number.isInteger(n) ? { integerValue: String(n) } : { doubleValue: n } }));
  }
  return out;
}

// ---------- signing in with a service account ----------
// A short JSON Web Token signed with the service account's private key is traded for an access token, which is reused
// until five minutes before it runs out. The key is read from a file outside the repository (FIREBASE_CREDENTIALS_FILE).
/** @param {{ credentials: ServiceAccount, fetch?: typeof globalThis.fetch, now?: () => number }} options */
export function serviceAccountTokens({ credentials, fetch = globalThis.fetch, now = Date.now }) {
  /** @type {{ token: string, expires: number } | null} */
  let cached = null;
  return async function token() {
    if (cached && cached.expires - 300_000 > now()) return cached.token;
    const iat = Math.floor(now() / 1000), uri = credentials.token_uri || TOKEN_URI;
    const part = (/** @type {object} */ o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const header = { alg: 'RS256', typ: 'JWT', ...(credentials.private_key_id ? { kid: credentials.private_key_id } : {}) };
    const unsigned = `${part(header)}.${part({ iss: credentials.client_email, scope: SCOPE, aud: uri, iat, exp: iat + 3600 })}`;
    const signature = createSign('RSA-SHA256').update(unsigned).sign(credentials.private_key).toString('base64url');
    const res = await fetch(uri, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}` }).toString(), signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw Object.assign(new Error(`Firebase sign-in failed with ${res.status}`), { status: res.status });
    const json = /** @type {{ access_token: string, expires_in?: number | string }} */ (await res.json());
    cached = { token: json.access_token, expires: now() + (Number(json.expires_in) || 3600) * 1000 };
    return cached.token;
  };
}

// ---------- the client ----------
/**
 * @param {{ projectId: string, database?: string, appId?: string, credentials?: ServiceAccount | null, emulatorHost?: string | null, baseUrl?: string | null,
 *   fetch?: typeof globalThis.fetch, now?: () => number, timeoutMs?: number }} options
 */
export function createFirestoreClient({ projectId, database = '(default)', appId, credentials = null, emulatorHost = null, baseUrl = null, fetch = globalThis.fetch, now = Date.now, timeoutMs = 10_000 }) {
  const root = `projects/${projectId}/databases/${database}/documents`;
  const api = baseUrl || (emulatorHost ? `http://${emulatorHost}/v1` : 'https://firestore.googleapis.com/v1');
  const token = credentials ? serviceAccountTokens({ credentials, fetch, now }) : async () => 'owner'; // the local emulator accepts any token
  // Same app header as the Firebase web client. Keep it off the separate OAuth token exchange.
  const headers = async () => ({ authorization: `Bearer ${await token()}`, ...(appId ? { 'x-firebase-gmpid': appId } : {}) });
  const encodePath = (/** @type {string} */ p) => p.split('/').map(encodeURIComponent).join('/');
  const idOf = (/** @type {string} */ name) => decodeURIComponent(name.slice(name.lastIndexOf('/') + 1));

  // Firestore's answer, as parsed JSON: each caller says what shape it expects.
  /** @param {string} method @param {string} suffix @param {unknown} [body] @returns {Promise<unknown>} */
  async function call(method, suffix, body) {
    const res = await fetch(`${api}/${encodePath(root)}${suffix}`, {
      method, headers: { ...await headers(), 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status === 404 && method === 'GET') return null;
    const json = /** @type {{ error?: { status?: string, message?: string } } | null} */ (await res.json().catch(() => ({})));
    if (!res.ok) {
      const detail = (json && json.error) || {};
      throw Object.assign(new Error(`Firestore answered ${res.status} ${detail.status || ''}: ${detail.message || ''}`.trim()), { status: res.status, code: detail.status || '' });
    }
    return json;
  }

  return {
    /** @template [T=DocData] @param {string} path @param {{ tx?: string }} [options] @returns {Promise<FirestoreDoc<T> | null>} */
    async get(path, { tx } = {}) {
      // batchGet accepts the transaction bytes in the body. The Firebase emulator cannot
      // decode a bytes field in the query string of a single-document GET.
      if (tx) {
        const name = `${root}/${path}`;
        const rows = /** @type {{ found?: RestDoc, missing?: string }[]} */ (
          await call('POST', ':batchGet', { documents: [name], transaction: tx }));
        if (Array.isArray(rows) && rows.length === 1) {
          if (rows[0].missing === name) return null;
          const doc = rows[0].found;
          if (doc?.name === name) return { id: idOf(name), data: /** @type {T} */ (decodeFields(doc.fields)) };
        }
        throw new Error('Invalid Firestore transaction read.');
      }
      const json = /** @type {RestDoc | null} */ (await call('GET', `/${encodePath(path)}`));
      return json ? { id: idOf(json.name), data: /** @type {T} */ (decodeFields(json.fields)) } : null;
    },
    /** Count the game database's top-level DAO profiles without transferring the documents. */
    async countProfiles() {
      const rows = /** @type {{result?: {aggregateFields?: {total?: {integerValue?: string}}}, readTime?: string}[] | null} */ (
        await call('POST', ':runAggregationQuery', { structuredAggregationQuery: {
          structuredQuery: { from: [{ collectionId: 'dao_profiles' }] },
          aggregations: [{ alias: 'total', count: {} }],
        } }));
      // A stream may include progress timestamps. A missing or ambiguous total is never zero.
      if (!Array.isArray(rows) || rows.some(row => !row?.result && typeof row?.readTime !== 'string')) {
        throw Error('Invalid Firestore count response.');
      }
      const totals = rows.filter(row => row.result);
      const fields = totals[0]?.result?.aggregateFields, total = fields?.total;
      const n = total?.integerValue;
      // A quorum must never use a partial, rounded or guessed total.
      if (totals.length !== 1 || 'error' in totals[0] || !fields || Object.keys(fields).length !== 1 ||
          !total || Object.keys(total).length !== 1 || typeof n !== 'string' || !/^(?:0|[1-9]\d*)$/.test(n) || !Number.isSafeInteger(Number(n))) {
        throw Error('Invalid Firestore profile count.');
      }
      return Number(n);
    },
    /** @template [T=DocData] @param {FirestoreQuery & { tx?: string }} q @returns {Promise<FirestoreDoc<T>[]>} */
    async query({ tx, ...query }) {
      const rows = /** @type {{ document?: RestDoc, readTime?: string }[] | null} */ (await call('POST', ':runQuery', { structuredQuery: toStructuredQuery(query, root), ...(tx ? { transaction: tx } : {}) }));
      // A broken response must never look like the last page of a player's export.
      if (!Array.isArray(rows)) throw new Error('Invalid Firestore query response.');
      return rows.flatMap(row => {
        const doc = row?.document;
        if (doc === undefined && typeof row?.readTime === 'string') return [];
        if (!doc?.name?.startsWith(`${root}/${query.collection}/`)) throw new Error('Invalid Firestore query result.');
        return [{ id: idOf(doc.name), data: /** @type {T} */ (decodeFields(doc.fields)) }];
      });
    },
    /** @param {FirestoreWrite[]} writes @param {{ tx?: string }} [options] @returns {Promise<void>} */
    async commit(writes, { tx } = {}) {
      if (!writes.length) return;
      await call('POST', ':commit', { writes: writes.map((w) => toRestWrite(w, root)), ...(tx ? { transaction: tx } : {}) });
    },
    /** @returns {Promise<string>} */
    async begin() { return /** @type {{ transaction: string }} */ (await call('POST', ':beginTransaction', { options: { readWrite: {} } })).transaction; },
    /** @param {string} tx */
    async rollback(tx) { await call('POST', ':rollback', { transaction: tx }); },
    // The database itself, including where it lives (locationId, e.g. eur3).
    async database() {
      const res = await fetch(`${api}/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(database)}`, { headers: await headers(), signal: AbortSignal.timeout(timeoutMs) });
      const json = /** @type {{ name?: string, locationId?: string }} */ (await res.json().catch(() => ({})));
      if (!res.ok) throw Object.assign(new Error(`Firestore answered ${res.status}`), { status: res.status });
      return json;
    },
  };
}
