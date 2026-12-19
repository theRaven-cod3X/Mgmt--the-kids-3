// Test doubles for Firestore, because tests must run offline and without a Google account.
//   memoryFirestore()           the client interface (get, query, commit, begin, rollback) over an in-memory map,
//                               following Firestore's rules: missing fields drop out of filters and orderBy, commits are all or nothing.
//   startFakeFirestore(memory)  an HTTP server that speaks the parts of the Firestore REST API the real client uses,
//                               plus a token endpoint that checks the service account's signed JSON Web Token.
import http from 'node:http';
import { createVerify } from 'node:crypto';
import { decodeFields, decodeValue, encodeFields } from '../../server/firestore-rest.js';

const fail = (code, status) => Object.assign(new Error(code), { code, status });

function compare(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
}
const fieldOf = (doc, field) => (field === '__name__' ? doc.id : doc.data[field]);
function matches(doc, condition) {
  if (condition.or) return condition.or.some((c) => matches(doc, c));
  const [field, op, value] = condition;
  const actual = fieldOf(doc, field);
  if (actual === undefined) return false;
  const c = compare(actual, value), sameType = typeof actual === typeof value;
  return { '==': sameType && c === 0, '!=': actual !== null && !(sameType && c === 0), '<': sameType && c < 0, '<=': sameType && c <= 0, '>': sameType && c > 0, '>=': sameType && c >= 0 }[op];
}

export function memoryFirestore() {
  const docs = new Map();
  let tx = 0;
  const copy = (data) => JSON.parse(JSON.stringify(data));
  return {
    docs,
    async get(path) { return docs.has(path) ? { id: path.split('/').pop(), data: copy(docs.get(path)) } : null; },
    async countProfiles() { return [...docs.keys()].filter(path => /^dao_profiles\/[^/]+$/.test(path)).length; },
    async query({ collection, where = [], orderBy = [], startAfter, limit }) {
      let rows = [...docs].filter(([path]) => path.split('/').length === 2 && path.startsWith(collection + '/')).map(([path, data]) => ({ id: path.split('/').pop(), data: copy(data) }));
      rows = rows.filter((doc) => where.every((c) => matches(doc, c)));
      rows = rows.filter((doc) => orderBy.every(([field]) => fieldOf(doc, field) !== undefined));
      const order = [...orderBy, ...(orderBy.some(([f]) => f === '__name__') ? [] : [['__name__', (orderBy.at(-1) || [])[1] || 'asc']])];
      const compareRow = (a, b) => {
        for (const [field, dir] of order) {
          const c = compare(fieldOf(a, field), fieldOf(b, field));
          if (c) return dir === 'desc' ? -c : c;
        }
        return 0;
      };
      if (startAfter) {
        const boundary = { data: Object.fromEntries(order.map(([field], i) => [field, startAfter[i]])) };
        boundary.id = boundary.data.__name__;
        rows = rows.filter(doc => compareRow(doc, boundary) > 0);
      }
      rows.sort(compareRow);
      return limit ? rows.slice(0, limit) : rows;
    },
    async commit(writes) {
      for (const w of writes) {
        if (w.exists === false && docs.has(w.path)) throw fail('ALREADY_EXISTS', 409);
        if (w.exists === true && !docs.has(w.path)) throw fail('NOT_FOUND', 404);
      }
      for (const w of writes) {
        if (w.delete) { docs.delete(w.path); continue; }
        const data = w.merge || !w.set ? { ...(docs.get(w.path) || {}), ...copy(w.set || {}) } : copy(w.set);
        for (const [field, n] of Object.entries(w.increment || {})) data[field] = (typeof data[field] === 'number' ? data[field] : 0) + n;
        docs.set(w.path, data);
      }
    },
    async begin() { return `tx-${++tx}`; },
    async rollback() {},
  };
}

// ---------- the REST server ----------
const fromFilter = (f) => {
  if (f.compositeFilter) {
    const parts = f.compositeFilter.filters.map(fromFilter);
    return f.compositeFilter.op === 'OR' ? [{ or: parts.map((p) => (p.length === 1 ? p[0] : p)) }] : parts.flat();
  }
  const ops = { EQUAL: '==', NOT_EQUAL: '!=', LESS_THAN: '<', LESS_THAN_OR_EQUAL: '<=', GREATER_THAN: '>', GREATER_THAN_OR_EQUAL: '>=' };
  return [[f.fieldFilter.field.fieldPath, ops[f.fieldFilter.op], decodeValue(f.fieldFilter.value)]];
};

export async function startFakeFirestore(memory, { projectId = 'demo', publicKey = null, abortCommits = 0, locationId = 'eur3' } = {}) {
  const root = `projects/${projectId}/databases/(default)/documents`;
  const seen = { tokens: 0, commits: 0, aborted: 0, requests: [] };
  let toAbort = abortCommits;
  const pathOf = (name) => name.slice(root.length + 1);
  const json = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const text = Buffer.concat(chunks).toString();
    const url = new URL(req.url, 'http://x');
    seen.requests.push({ method: req.method, path: decodeURIComponent(url.pathname), body: text });
    try {
      if (url.pathname === '/token') { // the service account's signed token must check out against its public key
        const assertion = new URLSearchParams(text).get('assertion') || '';
        const [h, p, s] = assertion.split('.');
        const claims = JSON.parse(Buffer.from(p || '', 'base64url').toString() || '{}');
        const ok = publicKey && createVerify('RSA-SHA256').update(`${h}.${p}`).verify(publicKey, Buffer.from(s || '', 'base64url'));
        if (!ok || claims.scope !== 'https://www.googleapis.com/auth/datastore' || claims.exp - claims.iat !== 3600) return json(res, 401, { error: 'invalid_grant' });
        seen.tokens++;
        return json(res, 200, { access_token: 'fake-access-token', expires_in: 3600, token_type: 'Bearer' });
      }
      if (req.headers.authorization !== (publicKey ? 'Bearer fake-access-token' : 'Bearer owner')) return json(res, 401, { error: { code: 401, status: 'UNAUTHENTICATED' } });
      if (req.method === 'GET' && decodeURIComponent(url.pathname) === `/v1/projects/${projectId}/databases/(default)`) return json(res, 200, { name: `projects/${projectId}/databases/(default)`, locationId });
      const prefix = `/v1/${root}`;
      const at = decodeURIComponent(url.pathname);
      if (!at.startsWith(prefix)) return json(res, 404, { error: { status: 'NOT_FOUND' } });
      const rest = at.slice(prefix.length), body = text ? JSON.parse(text) : {};
      if (req.method === 'GET') {
        const doc = await memory.get(rest.slice(1));
        return doc ? json(res, 200, { name: `${root}/${rest.slice(1)}`, fields: encodeFields(doc.data) }) : json(res, 404, { error: { code: 404, status: 'NOT_FOUND' } });
      }
      if (rest === ':beginTransaction') return json(res, 200, { transaction: Buffer.from(await memory.begin()).toString('base64') });
      if (rest === ':rollback') return json(res, 200, {});
      if (rest === ':batchGet') {
        if (!body.transaction || body.documents?.length !== 1) return json(res, 400, {});
        const [name] = body.documents;
        const doc = await memory.get(pathOf(name));
        return json(res, 200, [doc ? { found: { name, fields: encodeFields(doc.data) } } : { missing: name }]);
      }
      if (rest === ':runAggregationQuery') {
        const q = body.structuredAggregationQuery;
        if (q?.structuredQuery?.from?.[0]?.collectionId !== 'dao_profiles' ||
            q.aggregations?.[0]?.alias !== 'total' || !q.aggregations[0].count) return json(res, 400, {});
        const integerValue = String(await memory.countProfiles());
        return json(res, 200, [{ result: { aggregateFields: { total: { integerValue } } } }]);
      }
      if (rest === ':runQuery') {
        const q = body.structuredQuery;
        const collection = q.from[0].collectionId;
        const startAfter = q.startAt?.values.map((value, i) => {
          if (q.startAt.before !== false) throw new Error('Expected an exclusive start.');
          if (q.orderBy[i].field.fieldPath !== '__name__') return decodeValue(value);
          const prefix = `${root}/${collection}/`;
          if (!value.referenceValue?.startsWith(prefix)) throw new Error('Expected a document reference.');
          return value.referenceValue.slice(prefix.length);
        });
        const rows = await memory.query({
          collection, startAfter, where: q.where ? fromFilter(q.where) : [],
          orderBy: (q.orderBy || []).map((o) => [o.field.fieldPath, o.direction === 'DESCENDING' ? 'desc' : 'asc']), limit: q.limit,
        });
        return json(res, 200, rows.length ? rows.map((r) => ({ document: { name: `${root}/${q.from[0].collectionId}/${r.id}`, fields: encodeFields(r.data) }, readTime: 'now' })) : [{ readTime: 'now' }]);
      }
      if (rest === ':commit') {
        if (body.transaction && toAbort > 0) { toAbort--; seen.aborted++; return json(res, 409, { error: { code: 409, status: 'ABORTED', message: 'Too much contention' } }); }
        const writes = body.writes.map((w) => {
          const exists = w.currentDocument ? w.currentDocument.exists : undefined;
          if (w.delete) return { path: pathOf(w.delete), delete: true, exists };
          let set = decodeFields(w.update.fields);
          if (w.updateMask) set = Object.fromEntries(w.updateMask.fieldPaths.map((f) => [f, set[f] === undefined ? null : set[f]]));
          const increment = w.updateTransforms ? Object.fromEntries(w.updateTransforms.map((t) => [t.fieldPath, Number(t.increment.integerValue ?? t.increment.doubleValue)])) : undefined;
          return { path: pathOf(w.update.name), set, merge: !!w.updateMask, increment, exists };
        });
        try { await memory.commit(writes); } catch (error) { return json(res, error.status || 500, { error: { status: error.code } }); }
        seen.commits++;
        return json(res, 200, { writeResults: writes.map(() => ({})), commitTime: 'now' });
      }
      return json(res, 404, { error: { status: 'NOT_FOUND' } });
    } catch (error) { json(res, 500, { error: { status: 'INTERNAL', message: error.message } }); }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, seen, close: () => new Promise((resolve) => server.close(resolve)) };
}
