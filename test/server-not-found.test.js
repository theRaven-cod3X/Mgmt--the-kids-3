// An address with nothing behind it: someone opening it gets the game's own page with the status 404,
// a script gets the short answer it always got, and a page kept for adults looks just as missing.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import { createServer } from '../server/server.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
// Any real page stands in for the not-found page, so the test writes nothing.
const STAND_IN = path.join(ROOT, 'public', 'codes.html');
const browser = { accept: 'text/html,application/xhtml+xml,*/*;q=0.8' };

/** @param {import('node:test').TestContext} t @param {string} [notFoundPage] */
async function start(t, notFoundPage) {
  const server = createServer({ dbPath: ':memory:', pipWriter: null, pipChat: null, notFoundPage });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
  t.after(() => server.close());
  return 'http://127.0.0.1:' + /** @type {import('node:net').AddressInfo} */ (server.address()).port;
}

/**
 * Ask under another host name, which fetch cannot do: pages kept for adults are missing everywhere else.
 * @param {string} site @param {string} address @param {Record<string, string>} headers
 * @returns {Promise<{ status: number, type: string, text: string }>}
 */
const elsewhere = (site, address, headers) => new Promise((resolve, reject) => {
  http.get(site + address, { headers: { ...headers, host: 'example.org' } }, (reply) => {
    let text = '';
    reply.setEncoding('utf8').on('data', (part) => { text += part; }).on('end', () => resolve({ status: reply.statusCode || 0, type: String(reply.headers['content-type']), text }));
  }).on('error', reject);
});

test('someone opening an unknown address gets the not-found page, with 404', async (t) => {
  const site = await start(t, STAND_IN);
  for (const address of ['/no-such-page', '/no/such/folder/', '/no-such-page.html']) {
    const reply = await fetch(site + address, { headers: browser });
    assert.equal(reply.status, 404, address);
    assert.match(reply.headers.get('content-type') || '', /^text\/html/, address);
    assert.equal(reply.headers.get('cache-control'), 'no-store', address);
    assert.match(reply.headers.get('content-security-policy') || '', /script-src 'self'/, address);
    assert.equal(await reply.text(), readFileSync(STAND_IN, 'utf8'), address);
  }
  for (const address of ['/chamber.html', '/with-pip.html', '/support.html']) {
    const kept = await elsewhere(site, address, browser);
    assert.equal(kept.status, 404, address);
    assert.match(kept.type, /^text\/html/, address);
    assert.equal(kept.text, readFileSync(STAND_IN, 'utf8'), address);
  }
  const head = await fetch(site + '/no-such-page', { method: 'HEAD', headers: browser });
  assert.equal(head.status, 404);
  assert.equal(await head.text(), '');
});

test('a script asking for a missing file gets the short answer, never a page', async (t) => {
  const site = await start(t, STAND_IN);
  const file = await fetch(site + '/no-such-file.js', { headers: { accept: '*/*' } });
  assert.equal(file.status, 404);
  assert.equal(await file.text(), 'Not found');
  const kept = await elsewhere(site, '/chamber.js', { accept: '*/*' });
  assert.equal(kept.status, 404);
  assert.deepEqual(JSON.parse(kept.text), { error: 'Not found.' });
  const api = await fetch(site + '/api/no-such-thing', { headers: browser });
  assert.equal(api.status, 404);
  assert.deepEqual(await api.json(), { error: 'Not found.' });
  const post = await fetch(site + '/no-such-page', { method: 'POST', headers: browser });
  assert.equal(post.status, 404);
  assert.equal(await post.text(), 'Not found');
});

test('without a not-found page the plain line stays', async (t) => {
  const site = await start(t, path.join(ROOT, 'public', 'there-is-no-such-file.html'));
  const reply = await fetch(site + '/no-such-page', { headers: browser });
  assert.equal(reply.status, 404);
  assert.equal(await reply.text(), 'Not found');
});

test('a page that exists is not touched', async (t) => {
  const site = await start(t, STAND_IN);
  const reply = await fetch(site + '/', { headers: browser });
  assert.equal(reply.status, 200);
  assert.equal(await reply.text(), readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8'));
});
