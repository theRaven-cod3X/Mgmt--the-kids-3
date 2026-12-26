// The countdown in front of gameoflife.digital: which addresses it covers, what stays open, and how it counts.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { createServer } from '../server/server.js';
import { DIGITS, left, OPENS } from '../public/countdown.js';

/** @param {import('node:test').TestContext} t @param {boolean} [countdown] */
async function start(t, countdown) {
  const server = createServer({ dbPath: ':memory:', pipWriter: null, pipChat: null, countdown });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
  t.after(() => server.close());
  const port = /** @type {import('node:net').AddressInfo} */ (server.address()).port;
  /** @param {string} address @param {string} [host] @returns {Promise<{ status?: number, to?: string, kept?: string, text: string }>} */
  return (address, host = 'gameoflife.digital') => new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: address, headers: { host, accept: 'text/html' } }, (reply) => {
      let text = '';
      reply.setEncoding('utf8').on('data', (part) => { text += part; }).on('end', () => resolve({ status: reply.statusCode, to: reply.headers.location, kept: reply.headers['cache-control'], text }));
    }).on('error', reject);
  });
}
const PAGE = readFileSync(new URL('../public/countdown.html', import.meta.url), 'utf8');

test('with the countdown on, visitors get it at every page of the public address', async (t) => {
  const ask = await start(t, true);
  for (const host of ['gameoflife.digital', 'www.gameoflife.digital']) {
    const front = await ask('/', host);
    assert.deepEqual([front.status, front.kept, front.text], [200, 'no-store', PAGE]);
  }
  for (const address of ['/index.html', '/dao.html', '/books.html?slow=1', '/community', '/community/', '/%69ndex.html', '/x/../wiki.html', '/no-such-page', '/chamber.html', '/countdown.html']) {
    const reply = await ask(address);
    assert.deepEqual([reply.status, reply.to, reply.kept, reply.text], [302, '/', 'no-store', ''], address);
  }
});

test('files, the API, the back office and the app’s sign-in stay open behind the countdown', async (t) => {
  const ask = await start(t, true);
  for (const address of ['/countdown.css', '/countdown.js', '/countdown-land.png', '/wolf.svg', '/config.js', '/api/config', '/office.html', '/sso.html']) assert.equal((await ask(address)).status, 200, address);
});

test('the owner sees the whole site on the server itself, and without the switch everybody does', async (t) => {
  const parked = await start(t, true), open = await start(t);
  for (const reply of [await parked('/', 'localhost:8080'), await parked('/dao.html', '127.0.0.1:8080'), await open('/'), await open('/dao.html')]) {
    assert.equal(reply.status, 200);
    assert.notEqual(reply.text, PAGE);
  }
});

test('it counts to midnight in Prague on 25 April 2028 and never below zero', () => {
  const prague = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Prague', dateStyle: 'short', timeStyle: 'medium' });
  assert.equal(prague.format(OPENS), '25/04/2028, 00:00:00');
  assert.equal(Date.parse(/datetime="([^"]+)"/.exec(PAGE)?.[1] || ''), OPENS);
  assert.deepEqual(left(OPENS - 1), [0, 0, 0, 1]);
  assert.deepEqual(left(OPENS - (((2 * 24 + 3) * 60 + 4) * 60 + 5) * 1000), [2, 3, 4, 5]);
  assert.deepEqual([left(OPENS), left(OPENS + 9e9)], [[0, 0, 0, 0], [0, 0, 0, 0]]);
  assert.equal(new Set(DIGITS).size, 10);
  assert.ok(DIGITS.every((digit) => /^[01]{15}$/.test(digit)));
});
