// A small Firebase Firestore client over the REST API, so the server keeps no dependencies.
// Only this server talks to Firestore: the browser never loads Google code and Firestore's rules deny every browser.
//
// The client speaks in plain objects:
//   get('players/abc', { tx })                                   → { id, data } or null
//   query({ collection, where, orderBy, limit, tx })             → [{ id, data }]
//        where:   [['field', '==' | '<' | '<=' | '>' | '>=' | '!=', value], { or: [[...], [...]] }]
//        orderBy: [['field', 'asc' | 'desc'], ['__name__', 'asc']]
//   commit(writes, { tx })  writes: { path, set, merge, increment: { field: n }, exists } or { path, delete: true, exists }
//   begin() → tx   rollback(tx)
import { createSign } from 'node:crypto';

const TOKEN_URI = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/datastore';

// ---------- values ----------
export function encodeValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(encodeValue) } };
  if (typeof v === 'object') return { mapValue: { fields: encodeFields(v) } };
  throw new TypeError(`Firestore cannot store a ${typeof v}`);
}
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
export const encodeFields = (data = {}) => Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined).map(([k, v]) => [k, encodeValue(v)]));
export const decodeFields = (fields = {}) => Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, decodeValue(v)]));

// ---------- queries and writes ----------
const OPS = { '==': 'EQUAL', '!=': 'NOT_EQUAL', '<': 'LESS_THAN', '<=': 'LESS_THAN_OR_EQUAL', '>': 'GREATER_THAN', '>=': 'GREATER_THAN_OR_EQUAL' };
export function toRestFilter(condition) {
  if (condition.or) return { compositeFilter: { op: 'OR', filters: condition.or.map(toRestFilter) } };
  const [field, op, value] = condition;
  if (!OPS[op]) throw new Error(`Unknown operator ${op}`);
  return { fieldFilter: { field: { fieldPath: field }, op: OPS[op], value: encodeValue(value) } };
}
export function toStructuredQuery({ collection, where = [], orderBy = [], limit }) {
  const query = { from: [{ collectionId: collection }] };
  const filters = where.map(toRestFilter);
  if (filters.length === 1) query.where = filters[0];
  if (filters.length > 1) query.where = { compositeFilter: { op: 'AND', filters } };
  if (orderBy.length) query.orderBy = orderBy.map(([field, dir]) => ({ field: { fieldPath: field }, direction: dir === 'desc' ? 'DESCENDING' : 'ASCENDING' }));
  if (limit) query.limit = limit;
  return query;
}
// set without merge replaces the whole document; with merge only the named fields change. increment adds to numbers
// atomically (a missing field counts as 0), and works with or without set. exists: false means "create, never overwrite".
export function toRestWrite(write, root) {
  const name = `${root}/${write.path}`;
  const precondition = write.exists === undefined ? {} : { currentDocument: { exists: write.exists } };
  if (write.delete) return { delete: name, ...precondition };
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
export function serviceAccountTokens({ credentials, fetch = globalThis.fetch, now = Date.now }) {
  let cached = null;
  return async function token() {
    if (cached && cached.expires - 300_000 > now()) return cached.token;
    const iat = Math.floor(now() / 1000), uri = credentials.token_uri || TOKEN_URI;
    const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const header = { alg: 'RS256', typ: 'JWT', ...(credentials.private_key_id ? { kid: credentials.private_key_id } : {}) };
    const unsigned = `${part(header)}.${part({ iss: credentials.client_email, scope: SCOPE, aud: uri, iat, exp: iat + 3600 })}`;
    const signature = createSign('RSA-SHA256').update(unsigned).sign(credentials.private_key).toString('base64url');
    const res = await fetch(uri, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}` }).toString(), signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw Object.assign(new Error(`Firebase sign-in failed with ${res.status}`), { status: res.status });
    const json = await res.json();
    cached = { token: json.access_token, expires: now() + (Number(json.expires_in) || 3600) * 1000 };
    return cached.token;
  };
}

// ---------- the client ----------
export function createFirestoreClient({ projectId, database = '(default)', credentials = null, emulatorHost = null, baseUrl = null, fetch = globalThis.fetch, now = Date.now, timeoutMs = 10_000 }) {
  const root = `projects/${projectId}/databases/${database}/documents`;
  const api = baseUrl || (emulatorHost ? `http://${emulatorHost}/v1` : 'https://firestore.googleapis.com/v1');
  const token = credentials ? serviceAccountTokens({ credentials, fetch, now }) : async () => 'owner'; // the local emulator accepts any token
  const encodePath = (p) => p.split('/').map(encodeURIComponent).join('/');
  const idOf = (name) => decodeURIComponent(name.slice(name.lastIndexOf('/') + 1));

  async function call(method, suffix, body) {
    const res = await fetch(`${api}/${encodePath(root)}${suffix}`, {
      method, headers: { authorization: `Bearer ${await token()}`, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status === 404 && method === 'GET') return null;
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detail = (json && json.error) || {};
      throw Object.assign(new Error(`Firestore answered ${res.status} ${detail.status || ''}: ${detail.message || ''}`.trim()), { status: res.status, code: detail.status || '' });
    }
    return json;
  }

  return {
    async get(path, { tx } = {}) {
      const json = await call('GET', `/${encodePath(path)}${tx ? `?transaction=${encodeURIComponent(tx)}` : ''}`);
      return json ? { id: idOf(json.name), data: decodeFields(json.fields) } : null;
    },
    async query({ tx, ...query }) {
      const rows = await call('POST', ':runQuery', { structuredQuery: toStructuredQuery(query), ...(tx ? { transaction: tx } : {}) });
      return (Array.isArray(rows) ? rows : []).filter((r) => r.document).map((r) => ({ id: idOf(r.document.name), data: decodeFields(r.document.fields) }));
    },
    async commit(writes, { tx } = {}) {
      if (!writes.length) return;
      await call('POST', ':commit', { writes: writes.map((w) => toRestWrite(w, root)), ...(tx ? { transaction: tx } : {}) });
    },
    async begin() { return (await call('POST', ':beginTransaction', { options: { readWrite: {} } })).transaction; },
    async rollback(tx) { await call('POST', ':rollback', { transaction: tx }); },
    // The database itself, including where it lives (locationId, e.g. eur3).
    async database() {
      const res = await fetch(`${api}/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(database)}`, { headers: { authorization: `Bearer ${await token()}` }, signal: AbortSignal.timeout(timeoutMs) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(new Error(`Firestore answered ${res.status}`), { status: res.status });
      return json;
    },
  };
}
