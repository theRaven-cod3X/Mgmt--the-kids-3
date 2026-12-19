// Exercise the transport independently of accounts, game state or a database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createWebServer } from '../server/web-server.js';
import { bodyOf, send } from '../server/http-json.js';

async function start(t) {
  const server = createWebServer({
    firebaseEnabled: false,
    appPage(_req, res, url) {
      if (url.pathname !== '/app/return') return false;
      res.end('Return to the app');
      return true;
    },
    async api(req, res, url) {
      if (url.pathname === '/api/error') throw new Error('test handler message');
      if (url.pathname !== '/api/echo') return send(res, 200, { path: url.pathname });
      const body = await bodyOf(req, res);
      if (body) send(res, 200, body);
    },
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  return (path, options) => fetch(base + path, options);
}

test('the app return, API and OpenID discovery take their own routes and inherit shared headers', async t => {
  const visit = await start(t);
  const app = await visit('/app/return');
  assert.equal(await app.text(), 'Return to the app');
  assert.equal(app.headers.get('x-frame-options'), 'DENY');
  for (const path of ['/api/fixture', '/.well-known/openid-configuration']) {
    const reply = await visit(path);
    assert.deepEqual(await reply.json(), { path });
    assert.equal(reply.headers.get('cache-control'), 'no-store');
    assert.equal(reply.headers.get('referrer-policy'), 'no-referrer');
  }
  const failed = await visit('/api/error');
  assert.equal(failed.status, 500);
  assert.deepEqual(await failed.json(), { error: 'Something went wrong.' });
  assert.equal(failed.headers.get('cache-control'), 'no-store');
  const missing = await visit('/missing-page');
  assert.equal(missing.status, 404);
  assert.equal(missing.headers.get('cache-control'), 'no-cache');
});

test('the body reader accepts only objects and counts UTF-8 bytes at the request limit', async t => {
  const visit = await start(t);
  const echo = body => visit('/api/echo', { method: 'POST', body, headers: { 'content-type': 'application/json' } });
  for (const body of ['[]', 'null', 'true', '1', '"hello"', '{']) {
    const response = await echo(body);
    assert.equal(response.status, 400);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { error: 'Could not read the request.' });
  }
  const value = 'á'.repeat((64_000 - Buffer.byteLength(JSON.stringify({ value: '' }))) / 2);
  const exact = JSON.stringify({ value });
  assert.equal(Buffer.byteLength(exact), 64_000);
  assert.deepEqual(await (await echo(exact)).json(), { value });
  const overflow = await echo(exact + ' ');
  assert.equal(overflow.status, 413);
  assert.deepEqual(await overflow.json(), { error: 'That is too much for one request.' });
  assert.deepEqual(await (await echo('')).json(), {});
});

test('weak validators and HEAD use the exact reading mode of the static document', async t => {
  const visit = await start(t);
  const ordinary = await visit('/wiki.html', { method: 'HEAD' });
  assert.equal(ordinary.status, 200);
  assert.equal(ordinary.headers.get('cache-control'), 'no-cache');
  assert.equal(await ordinary.text(), '');
  const normalTag = ordinary.headers.get('etag');
  assert.ok(normalTag);
  const slow = await visit('/wiki.html?slow=1', { headers: { 'if-none-match': normalTag } });
  assert.equal(slow.status, 200);
  assert.match(await slow.text(), /<html lang="en" class="slow calm">/);
  const slowTag = slow.headers.get('etag');
  assert.ok(slowTag);
  assert.notEqual(slowTag, normalTag);
  const cached = await visit('/wiki.html?slow=1', { headers: { 'if-none-match': normalTag + ', W/' + slowTag } });
  assert.equal(cached.status, 304);
  assert.equal(cached.headers.get('etag'), slowTag);
  assert.equal(cached.headers.get('cache-control'), 'no-cache');
  assert.equal(await cached.text(), '');
});
