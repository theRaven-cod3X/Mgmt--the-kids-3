// Protections for going public: request limits per visitor, a budget for big worlds, the admin token,
// and the daily cap on ChatGPT nickname checks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, visitorKey } from '../server/server.js';
import { createNicknameGate } from '../server/nickname.js';

const start = async (options = {}) => {
  const server = createServer({ dbPath: ':memory:', pipWriter: null, ...options });
  await new Promise((resolve) => server.listen(0, resolve));
  return { server, base: `http://localhost:${server.address().port}/api` };
};
const square = (n, cells = []) => { const g = '0'.repeat(n * n).split(''); for (const [x, y] of cells) g[y * n + x] = '1'; return g.join(''); };

test('a visitor is an IPv4 address or an IPv6 /64 network', () => {
  assert.equal(visitorKey('203.0.113.7'), '203.0.113.7');
  assert.equal(visitorKey('::ffff:203.0.113.7'), '203.0.113.7');
  assert.equal(visitorKey('2001:db8:1:2:aaaa:bbbb:cccc:dddd'), '2001:db8:1:2::/64');
  assert.equal(visitorKey('2001:0db8:0001:0002::1'), '2001:db8:1:2::/64', 'same network, written short');
  assert.equal(visitorKey('2001:db8::1'), '2001:db8:0:0::/64');
});

test('every response carries isolation headers, and the admin token is compared whole', async () => {
  const { server, base } = await start({ adminToken: 'a-long-enough-admin-token-123' });
  try {
    const res = await fetch(`${base}/world`);
    assert.equal(res.headers.get('cross-origin-opener-policy'), 'same-origin-allow-popups', 'Google sign-in needs its popup to answer');
    assert.equal(res.headers.get('cross-origin-resource-policy'), 'same-origin');
    for (const token of ['', 'a-long-enough-admin-token-12', 'a-long-enough-admin-token-1234', 'A-long-enough-admin-token-123']) {
      assert.equal((await fetch(`${base}/stats`, { headers: { 'x-admin-token': token } })).status, 403, `refused: ${token || 'empty'}`);
    }
    assert.equal((await fetch(`${base}/stats`, { headers: { 'x-admin-token': 'a-long-enough-admin-token-123' } })).status, 200);
  } finally { server.close(); }
});

test('one visitor can make only so many API calls a minute', async () => {
  const { server, base } = await start();
  try {
    const codes = [];
    for (let i = 0; i < 305; i++) codes.push((await fetch(`${base}/chain`)).status);
    assert.equal(codes.filter((c) => c === 200).length, 300);
    assert.equal(codes.at(-1), 429);
  } finally { server.close(); }
});

test('big worlds cost more: a visitor can grow only a few a minute', async () => {
  const { server, base } = await start();
  try {
    const post = (body) => fetch(`${base}/mosaics`, { method: 'POST', body: JSON.stringify(body) });
    const seed = await (await post({ small: square(8, [[0, 0], [1, 0], [0, 1], [1, 1]]), big: square(16), guess: 'lives', team: 'blue' })).json();
    const grow = () => post({ parent: seed.id, small: square(16, [[2, 2], [3, 2], [4, 2]]), big: square(32), guess: 'lives', team: 'green' });
    const codes = [];
    for (let i = 0; i < 8; i++) codes.push((await grow()).status);
    // 1 for the seed, then 1 + 3 for each 64 x 64 world: 7 fit in 30, the 8th does not.
    assert.deepEqual(codes, [201, 201, 201, 201, 201, 201, 201, 429]);
  } finally { server.close(); }
});

test('ChatGPT is asked about nicknames only so many times a day', async () => {
  let asked = 0, day = '2026-12-13T10:00:00Z';
  const gate = createNicknameGate({ ai: async () => { asked++; return { ok: true }; }, secret: 's', dailyCap: 2, now: () => new Date(day) });
  for (const name of ['Ada', 'Bob', 'Cid']) assert.equal((await gate.check(name)).ok, true);
  assert.equal(asked, 2, 'the third name is decided by the rules alone');
  assert.equal((await gate.check('Cid')).checkedBy, 'rules');
  day = '2026-12-14T00:01:00Z';
  await gate.check('Dee');
  assert.equal(asked, 3, 'a new day, a new allowance');
});

test('the Android app may call the API from its own origin; other sites may not', async () => {
  const { server, base } = await start();
  try {
    const app = await fetch(`${base}/world`, { headers: { origin: 'http://tauri.localhost' } });
    assert.equal(app.headers.get('access-control-allow-origin'), 'http://tauri.localhost');
    const pre = await fetch(`${base}/mosaics`, { method: 'OPTIONS', headers: { origin: 'tauri://localhost', 'access-control-request-method': 'POST' } });
    assert.equal(pre.status, 204);
    assert.match(pre.headers.get('access-control-allow-headers'), /x-player-tag/);
    assert.doesNotMatch(pre.headers.get('access-control-allow-headers'), /x-admin-token/, 'the admin token is never sent from the app');
    const other = await fetch(`${base}/world`, { headers: { origin: 'https://evil.example' } });
    assert.equal(other.headers.get('access-control-allow-origin'), null);
  } finally { server.close(); }
});

test('the web app can be installed: a manifest, and a service worker that is always checked', async () => {
  const { server, base } = await start();
  try {
    const site = base.replace(/\/api$/, '');
    const manifest = await fetch(`${site}/manifest.webmanifest`);
    assert.equal(manifest.headers.get('content-type'), 'application/manifest+json');
    const m = await manifest.json();
    assert.equal(m.display, 'standalone');
    for (const icon of m.icons) assert.equal((await fetch(`${site}/${icon.src}`)).status, 200, icon.src);
    const sw = await fetch(`${site}/sw.js`);
    assert.equal(sw.headers.get('cache-control'), 'no-cache');
    // Every file the worker keeps for offline play exists.
    const shell = (await sw.text()).match(/const SHELL = \[([\s\S]*?)\];/)[1].match(/'([^']+)'/g).map((s) => s.slice(1, -1));
    for (const file of shell) assert.equal((await fetch(`${site}/${file === './' ? '' : file}`)).status, 200, file);
  } finally { server.close(); }
});
